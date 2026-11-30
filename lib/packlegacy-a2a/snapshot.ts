// Turns the MCP server's website snapshot into A2A's format, so there is only one copy of the content to refresh.
import bundled from '@/lib/packlegacy-mcp/knowledge/website-content.json';
import { PRICING_DOCUMENT } from '@/lib/packlegacy-mcp/documents.generated';
import { makePage, parseSnapshot, revision, SnapshotContentProvider, type Page } from './content';

/** The MCP kinds A2A doesn't have. The others are the same in both. */
const KINDS: Record<string, Page['kind']> = { blog: 'guide', document: 'discovery' };

const PRICING_ID = '/pricing.md';

function build() {
  const source = bundled.source_origin;
  const pages = bundled.pages.filter((p) => p.id !== PRICING_ID).map((p) =>
    makePage({
      id: p.id,
      url: p.url,
      kind: p.id === '/faqs/' ? 'faq' : KINDS[p.kind] ?? (p.kind as Page['kind']),
      title: p.title.slice(0, 500),
      sections: p.sections.map((s) => ({ id: s.id, title: s.title.slice(0, 500), text: s.content })),
    })
  );
  // A2A's pricing answers link to pages of kind "pricing". The website snapshot can include pricing.md too, as another
  // kind, so that copy is left out above: A2A refuses duplicate pages.
  pages.push(
    makePage({
      id: PRICING_ID,
      url: source + PRICING_ID,
      kind: 'pricing',
      title: PRICING_DOCUMENT.title,
      sections: [{ id: 'pricing', title: PRICING_DOCUMENT.title, text: PRICING_DOCUMENT.content }],
    })
  );
  // parseSnapshot checks every page, so a bad snapshot is refused instead of giving wrong answers.
  return new SnapshotContentProvider(
    parseSnapshot({
      version: 1,
      mode: 'website',
      source,
      captured_at: bundled.generated_at,
      refreshed_at: bundled.generated_at,
      pages,
      discovered: Math.max(pages.length, bundled.discovery.discovered_paths.length + 1),
      failures: (bundled.failures as { url: string; reason: string }[]).map((f) => ({ url: f.url, reason: f.reason.slice(0, 200) })),
      excluded: bundled.discovery.excluded.length,
      limits: ['Text of public packlegacy.com pages, plus pricing.md. Images are not included. Check the capture date.'],
      revision: revision(pages),
    })
  );
}

let provider: SnapshotContentProvider | undefined;
/** Built on first use, so opening the Agent Card or a guide doesn't need it. */
export const websiteContent = () => (provider ??= build());
