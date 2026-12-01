// Enquiry validation and sending, copied from the standalone A2A server. Differences: enquiries are sent with the signed
// header that passes the security check, marked as coming from A2A, and confirmed by the reference /api/quote/ returns. Reserved
// test email addresses are refused.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { bounded } from './bounds';
import { origin } from './config';
import { internalQuoteFetch } from '@/lib/captchaServer';

/** Shown as "How they found us" in the enquiry email and the dashboard. */
export const A2A_SOURCE = 'AI assistant (A2A)';
export const uploadLimit = 2 * 1024 * 1024;
const controls = /[\x00-\x1f\x7f-\x9f]/;
const single = (min: number, max: number) => z.string().refine(v => !controls.test(v)).pipe(z.string().trim().min(min).max(max));
const optional = (max: number) => single(0, max).nullish();
const publicPath = /^\/(?:(?:product|category|product-category)\/)?[a-z0-9]+(?:-[a-z0-9]+)*\/$/;
const reserved = /\/(?:admin|api|account|my-account|cart|checkout|tools?|wp-admin|wp-json|login|mcp|a2a)\//;
export const isPublicPath = (path: string) => publicPath.test(path) && !reserved.test(path);

const reservedEmail = /(?:@|\.)(?:example\.(?:com|net|org)|[^@.]+\.(?:test|example|invalid|localhost)|test|example|invalid|localhost)$/i;

const contact = z.object({
  name: single(2, 120),
  // Reserved test domains are refused, so an example copied from the guide never reaches the sales team.
  email: single(3, 254).pipe(z.email()).refine(v => !reservedEmail.test(v)),
  phone: single(7, 40).refine(v => v.replace(/\D/g, '').length >= 7),
});
const number = z.union([z.number().min(0.001).max(10000), z.literal('')]).nullish();
const artwork = z.strictObject({
  filename: single(1, 160).refine(v => !/[\\/]/.test(v)),
  mime_type: z.enum(['application/pdf', 'image/png', 'image/jpeg']).nullish(),
  file_base64: z.string().min(4).max(4 * Math.ceil(uploadLimit / 3)),
});
const quote = contact.extend({
  product_id: optional(240).refine(v => !v || isPublicPath(v)),
  product: optional(240), company: optional(160), material: optional(160), finish: optional(240),
  quantity: z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER), z.literal('')]).nullish(),
  dimensions: z.strictObject({
    length: number, width: number, height: number, unit: z.enum(['mm', 'cm', 'in', 'inches', '']).nullish(),
  }).nullish(),
  notes: z.string().refine(v => !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(v)).pipe(z.string().trim().max(3000)).nullish(),
  design_support: z.boolean().nullish(),
  design: z.enum(['Design support', 'Download templates', 'Upload my artwork', '']).nullish(),
  artwork: artwork.nullish(),
  submission_id: z.uuid().nullish(),
}).strict();

type Artwork = { filename: string; mime: string; bytes: Uint8Array<ArrayBuffer> };
export type QuoteInput = {
  contacts: z.infer<typeof contact>;
  fields: Record<string, string>;
  artwork?: Artwork;
};

const signatures = [
  { extension: /\.pdf$/i, mime: 'application/pdf', bytes: Buffer.from('%PDF-') },
  { extension: /\.png$/i, mime: 'image/png', bytes: Buffer.from('89504e470d0a1a0a', 'hex') },
  { extension: /\.jpe?g$/i, mime: 'image/jpeg', bytes: Buffer.from('ffd8ff', 'hex') },
];

export function validateQuote(args: Record<string, unknown>, inline?: unknown) {
  const checked = contact.safeParse(args);
  if (!checked.success) return { status: 'needs_contact_details', fields: checked.error.issues.map(x => String(x.path[0])) } as const;
  if (inline !== undefined && args.artwork != null) return { status: 'invalid_optional_details', fields: ['artwork'], reason: 'Use one artwork encoding.' } as const;
  const parsed = quote.safeParse(inline === undefined ? args : { ...args, artwork: inline });
  if (!parsed.success) {
    const allowed = new Set(Object.keys(quote.shape));
    const fields = [...new Set(parsed.error.issues.map(x => allowed.has(String(x.path[0])) ? x.path.join('.') : 'arguments'))];
    return { status: 'invalid_optional_details', fields, reason: 'Correct or omit invalid optional fields. Unknown keys are unsupported.' } as const;
  }
  const v = parsed.data;
  let file: Artwork | undefined;
  if (v.artwork) {
    const { filename, mime_type, file_base64 } = v.artwork;
    const format = signatures.find(x => x.extension.test(filename));
    const bytes = Buffer.from(file_base64, 'base64');
    if (!format || mime_type && mime_type !== format.mime || bytes.length > uploadLimit ||
        bytes.toString('base64') !== file_base64 || !bytes.subarray(0, format.bytes.length).equals(format.bytes)) {
      return { status: 'invalid_optional_details', fields: ['artwork'], reason: 'Use canonical base64 with a matching PDF, PNG or JPEG filename, MIME and signature, up to 2 MiB.' } as const;
    }
    file = { filename, mime: format.mime, bytes: new Uint8Array(bytes) };
  }
  const { length, width, height, unit } = v.dimensions ?? {};
  const design = v.design_support ? 'Design support' : v.design || (file ? 'Upload my artwork' : '');
  const notes = [
    v.notes, v.product && 'Packaging requested: ' + v.product, v.company && 'Company: ' + v.company,
    !unit && [length, width, height].some(x => typeof x === 'number') && 'Dimension unit not supplied.',
    v.design_support && v.design && v.design !== design && 'Additional design preference: ' + v.design,
  ].filter(Boolean).join('\n');
  if (notes.length > 3000) return { status: 'invalid_optional_details', fields: ['notes'], reason: 'Combined notes exceed 3000 characters.' } as const;
  const input: QuoteInput = {
    contacts: checked.data,
    fields: {
      id: v.submission_id ?? randomUUID(), page: v.product_id || '/get-a-quote/', website: '', source: A2A_SOURCE,
      material: v.material ?? '', quantity: String(v.quantity ?? ''), finish: v.finish ?? '',
      length: String(length ?? ''), width: String(width ?? ''), height: String(height ?? ''),
      unit: unit === 'in' ? 'inches' : unit ?? '', notes, details: notes, ...(design ? { design } : {}),
    },
    artwork: file,
  };
  return { input };
}

const states = {
  accepted_by_website: true, website_rejected: false, submission_not_sent: false, submission_unknown: null,
} as const;
export function outcome(status: keyof typeof states, reason: string, reference: string | null = null) {
  return {
    status, submitted: states[status], reason, reference,
    storage_confirmation: 'not_reported', sales_notification_delivery: 'not_reported',
    final_price: null, order_created: false, artwork_production_approved: false,
    automatic_retry: false, duplicate_prevention_verified: false,
  };
}
export interface QuoteGateway {
  submit(input: QuoteInput, signal?: AbortSignal): Promise<ReturnType<typeof outcome>>;
}
export class DisabledQuoteGateway implements QuoteGateway {
  async submit() { return outcome('submission_not_sent', 'Website form dispatch is disabled or unconfigured.'); }
}
export class HttpQuoteGateway implements QuoteGateway {
  private readonly target: URL;
  private readonly timeout: number;
  constructor(site: string, endpoint: string, timeout = 15000) {
    this.timeout = timeout;
    const siteOrigin = origin(site);
    this.target = new URL(endpoint, siteOrigin);
    if (this.target.origin !== siteOrigin || this.target.username || this.target.password ||
        /[?#\\]/.test(endpoint) || !/^\/[a-zA-Z0-9/_-]+$/.test(this.target.pathname)) throw new Error('Invalid quote endpoint');
    if (!Number.isInteger(timeout) || timeout < 1 || timeout > 25000) throw new Error('Invalid quote timeout');
  }
  async submit(input: QuoteInput, cancel?: AbortSignal) {
    if (cancel?.aborted) return outcome('submission_not_sent', 'Cancelled before dispatch.');
    const signal = AbortSignal.any([AbortSignal.timeout(this.timeout), ...(cancel ? [cancel] : [])]);
    const body = new FormData();
    for (const [key, value] of Object.entries({ ...input.contacts, ...input.fields })) body.set(key, value);
    if (input.artwork) {
      const { bytes, mime, filename } = input.artwork;
      body.set('artwork', new Blob([bytes], { type: mime }), filename);
    }
    const unknown = () => outcome('submission_unknown', 'Website receipt could not be confirmed. No automatic retry was made.');
    try {
      if (signal.aborted) return outcome('submission_not_sent', 'Cancelled before dispatch.');
      const response = await internalQuoteFetch(this.target, { method: 'POST', redirect: 'manual', body, signal });
      if (response.status >= 300 && response.status < 400 || response.status >= 500) {
        await response.body?.cancel();
        return unknown();
      }
      if (response.status >= 400) {
        await response.body?.cancel();
        return outcome('website_rejected', 'The website rejected the enquiry.');
      }
      const bytes = await bounded(response.body, 65536);
      if (!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) return unknown();
      const data = JSON.parse(bytes.toString('utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) return unknown();
      if (data.success === false || data.ok === false || data.status === 'error' || data.error) {
        return outcome('website_rejected', 'The website reported rejection.');
      }
      const reference = typeof data.reference === 'string' && data.reference.length <= 160 && !controls.test(data.reference) ?
        data.reference.trim() || null : null;
      // /api/quote/ confirms an enquiry with a reference (see app/api/quote/route.ts).
      if (!reference) return unknown();
      return outcome('accepted_by_website', 'The website accepted the enquiry. Sales receipt is unverified.', reference);
    } catch {
      return unknown();
    }
  }
}
