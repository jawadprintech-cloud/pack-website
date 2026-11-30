// Snapshot checks, search and reading, copied from the standalone A2A server. Differences: no fixture or file loading,
// and rules and guides come from rules.ts. The pages come from the MCP server's website snapshot (snapshot.ts).
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { origin } from './config';
import { guides, rules } from './rules';

export const kinds = ['product','category','material','guide','faq','policy','pricing','discovery','page'] as const;
const kind = z.enum(kinds);
const section = z.strictObject({ id: z.string().min(1).max(120), title: z.string().max(500), text: z.string().max(100000) });
const page = z.strictObject({
  id: z.string().min(1).max(240), url: z.url(), kind, title: z.string().min(1).max(500),
  sections: z.array(section).min(1).max(100),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Page = z.infer<typeof page>;
export const sha = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function makePage(value: Omit<Page, 'sha256'>): Page {
  return { ...value, sha256: sha([value.url, value.kind, value.title, value.sections.map(s => [s.id, s.title, s.text])]) };
}
const snapshotSchema = z.strictObject({
  version: z.literal(1), mode: z.enum(['fixture', 'website', 'imported']),
  source: z.string().refine(value => { try { return origin(value) === value; } catch { return false; } }),
  captured_at: z.iso.datetime(), refreshed_at: z.iso.datetime(), source_version: z.string().max(200).optional(),
  pages: z.array(page).min(1).max(1000), discovered: z.number().int().nonnegative(),
  failures: z.array(z.strictObject({ url: z.url(), reason: z.string().max(200) })).max(1500),
  excluded: z.number().int().nonnegative(), limits: z.array(z.string().max(300)).max(40),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export const revision = (pages: Page[]) => sha(pages.map(p => [p.id, p.sha256]));
export function parseSnapshot(raw: unknown): Snapshot {
  const snapshot = snapshotSchema.parse(raw);
  const urls = new Set<string>();
  const ids = new Set<string>();
  for (const p of snapshot.pages) {
    const url = new URL(p.url);
    if (url.origin !== snapshot.source || url.username || url.password || url.search || url.hash ||
        ids.has(p.id) || urls.has(p.url) || new Set(p.sections.map(s => s.id)).size !== p.sections.length ||
        makePage(p).sha256 !== p.sha256) throw new Error('Invalid page identity or revision');
    ids.add(p.id);
    urls.add(p.url);
  }
  if (snapshot.discovered < snapshot.pages.length || revision(snapshot.pages) !== snapshot.revision ||
      snapshot.mode === 'imported' && !snapshot.source_version) throw new Error('Invalid snapshot coverage or revision');
  return snapshot;
}
const query = z.string().trim().min(1).max(500);
const limit = z.number().int().min(1).max(50).default(10);
const offset = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0);
const id = z.string().trim().min(1).max(240);
const read = {
  offset, view: z.enum(['outline','content']).default('content'), section_id: id.optional(),
  max_chars: z.number().int().min(500).max(20000).default(8000),
  expected_source_sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
};
export const productSearch = z.strictObject({ query, limit });
export const info = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('search'), query, limit, kind: kind.optional() }),
  z.strictObject({ operation: z.literal('read_page'), page_id: id, ...read }),
  z.strictObject({ operation: z.literal('get_product'), product_id: id, ...read }),
  z.strictObject({ operation: z.literal('list_pages'), kind: kind.optional(), offset, limit: z.number().int().min(1).max(100).default(20) }),
  z.strictObject({ operation: z.literal('business_rules') }),
  z.strictObject({ operation: z.literal('pricing') }),
  z.strictObject({ operation: z.literal('guide'), guide_id: z.enum(['quote_requirements','materials_finishes']) }),
  z.strictObject({ operation: z.literal('coverage') }),
]);
type Info = z.infer<typeof info>;
type Op<T extends Info['operation']> = Extract<Info, {operation:T}>;
type Result = { status: string; [key: string]: unknown };
type ReadArgs = Op<'read_page'> | Op<'get_product'>;
type MaybeAsync = Result | Promise<Result>;
export interface ContentProvider {
  searchProducts(args: z.infer<typeof productSearch>, signal?: AbortSignal): MaybeAsync;
  getProduct(args: Op<'get_product'>, signal?: AbortSignal): MaybeAsync;
  searchContent(args: Op<'search'>, signal?: AbortSignal): MaybeAsync;
  readPage(args: Op<'read_page'>, signal?: AbortSignal): MaybeAsync;
  listPages(args: Op<'list_pages'>, signal?: AbortSignal): MaybeAsync;
  getCoverage(signal?: AbortSignal): MaybeAsync;
  getBusinessRules(signal?: AbortSignal): MaybeAsync;
  getPricingInformation(signal?: AbortSignal): MaybeAsync;
  getGuide(args: Op<'guide'>, signal?: AbortSignal): MaybeAsync;
}
const isProduct = (p: Page) => p.kind === 'product' || p.kind === 'category';
const summary = (p: Page) => ({ id: p.id, title: p.title, kind: p.kind, url: p.url, source_sha256: p.sha256 });
const recovery = { next_action: 'submit_quote_request', explanation: 'Sales can follow up when the customer requests an enquiry.' };

export class SnapshotContentProvider implements ContentProvider {
  private readonly snapshot: Snapshot;
  private readonly refreshFailure: string | null;
  constructor(snapshot: Snapshot, refreshFailure: string | null = null) {
    this.snapshot = snapshot;
    this.refreshFailure = refreshFailure;
  }
  get meta() {
    const s = this.snapshot;
    const age = Date.now() - Date.parse(s.captured_at);
    return { source_mode: s.mode, source_url: s.source, captured_at: s.captured_at, refreshed_at: s.refreshed_at,
      revision: s.revision, freshness: s.mode === 'fixture' ? 'synthetic' : age > 7 * 86400000 || this.refreshFailure ? 'dated_snapshot' : 'recent_snapshot',
      coverage_limits: s.limits };
  }
  private result(status: string, fields: Record<string, unknown> = {}) { return { status, ...this.meta, ...fields }; }
  private search(query: string, limit: number, pages: Page[]) {
    const tokens = [...new Set((query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(x => x.length > 1))];
    const ranked = pages.map(p => {
      const title = p.title.toLowerCase();
      const sectionHits = p.sections.map(s => {
        const text = s.text.toLowerCase();
        const position = tokens.reduce((best, t) => {
          const index = text.indexOf(t);
          return index < 0 ? best : Math.min(best, index);
        }, Infinity);
        const score = tokens.filter(t => text.includes(t)).length;
        const start = Number.isFinite(position) ? Math.max(0, position - 80) : 0;
        return { s, score, start };
      }).sort((a,b) => b.score - a.score);
      const best = sectionHits[0];
      const score = tokens.filter(t => title.includes(t)).length * 4 + best.score;
      return { score, entry: { ...summary(p), section_id: best.s.id,
        excerpt: best.s.text.slice(best.start, best.start + 350), excerpt_offset: best.start } };
    }).filter(x => x.score > 0).sort((a,b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
    return this.result(ranked.length ? 'ok' : 'no_matches', {
      matches: ranked.slice(0, limit).map(x => x.entry), owner_rules: rules,
      ...(ranked.length ? {} : { ...recovery, alternatives: pages.slice(0,3).map(summary) }),
    });
  }
  searchProducts({ query, limit }: z.infer<typeof productSearch>) { return this.search(query, limit, this.snapshot.pages.filter(isProduct)); }
  searchContent({ query, limit, kind }: Op<'search'>) { return this.search(query, limit, this.snapshot.pages.filter(p => !kind || p.kind === kind)); }
  readPage(args: Op<'read_page'>) { return this.read(args, this.snapshot.pages.find(p => p.id === args.page_id)); }
  getProduct(args: Op<'get_product'>) { return this.read(args, this.snapshot.pages.find(p => isProduct(p) && p.id === args.product_id)); }
  private read(args: ReadArgs, p?: Page) {
    if (!p) return this.result('page_unavailable', recovery);
    const fields = { page: summary(p), owner_rules: rules };
    if (args.expected_source_sha256 && args.expected_source_sha256 !== p.sha256) {
      return this.result('source_changed', { ...fields, explanation: 'Restart at offset zero with the new page revision.' });
    }
    if (args.offset > 0 && !args.expected_source_sha256) return this.result('revision_required', fields);
    const sections = p.sections.filter(s => !args.section_id || s.id === args.section_id);
    if (!sections.length) return this.result('section_unavailable', { ...fields, sections: p.sections.map(s => s.id) });
    if (args.view === 'outline') return this.result('ok', {
      ...fields, sections: sections.map(({ id, title, text }) => ({ id,title,characters:text.length })),
    });
    const whole = args.section_id ? sections[0].text : sections.map(s => s.title + '\n' + s.text).join('\n\n');
    const end = Math.min(whole.length, args.offset + args.max_chars);
    const next_read = end < whole.length ? {
      schema_version: '1', action: 'get_packaging_information',
      arguments: { ...args, offset: end, expected_source_sha256: p.sha256 },
    } : null;
    return this.result('ok', { ...fields, text: whole.slice(args.offset,end), offset: args.offset, total_chars: whole.length, next_read });
  }
  listPages({ kind, offset, limit }: Op<'list_pages'>) {
    const pages = this.snapshot.pages.filter(p => !kind || p.kind === kind);
    return this.result('ok', { pages: pages.slice(offset, offset + limit).map(summary), total: pages.length,
      next_offset: offset + limit < pages.length ? offset + limit : null });
  }
  getCoverage() {
    const s = this.snapshot;
    return this.result('ok', { discovered: s.discovered, indexed: s.pages.length, excluded: s.excluded,
      failed: s.failures.length, failures: s.failures, last_refresh_failure: this.refreshFailure, source_version: s.source_version ?? null });
  }
  getBusinessRules() { return this.result('ok', { owner_rules: rules }); }
  getPricingInformation() {
    const pages = this.snapshot.pages.filter(p => p.kind === 'pricing');
    return this.result(pages.length ? 'ok' : 'pricing_unavailable', { pricing_pages: pages.map(summary),
      guidance: 'Any published starting prices are indicative. Sales can provide pricing for your enquiry.', final_price: null, ...recovery });
  }
  getGuide({ guide_id }: Op<'guide'>) { return this.result('ok', { guide_id, guidance: guides[guide_id], attribution: rules.source, ...recovery }); }
}
