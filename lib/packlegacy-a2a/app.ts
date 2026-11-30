// A2A protocol handling, copied from the standalone A2A server. Differences: the advertised address, and the wording
// of the card, guide heading and limit message. It uses Node request objects; adapter.ts connects it to Next.js routes.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AgentCard, Message, A2A_PROTOCOL_VERSION } from '@a2a-js/sdk';
import { DefaultRequestHandler, InMemoryTaskStore, JsonRpcTransportHandler, ServerCallContext } from '@a2a-js/sdk/server';
import * as errors from '@a2a-js/sdk/errors';
import { z } from 'zod';
import { info, productSearch } from './content';
import type { ContentProvider } from './content';
import type { Config } from './config';
import { outcome, validateQuote } from './quote';
import type { QuoteGateway } from './quote';

const registry = {
  search_products: ['Product search', 'Search indexed packaging products and categories.', 'Find magnetic closure boxes.'],
  get_packaging_information: ['Packaging information', 'Retrieve sourced packaging pages and owner policies.', 'What design help is available?'],
  submit_quote_request: ['Enquiry submission', 'Send a customer-requested sales enquiry or free design request.', 'Send an enquiry with my name, email and phone.'],
} as const;
type Action = keyof typeof registry;
const modes = ['text/plain', 'application/json'];
const object = z.record(z.string(), z.unknown());
const command = z.strictObject({ schema_version: z.literal('1'), action: z.enum(registryKeys()), arguments: object });
function registryKeys() { return Object.keys(registry) as Action[]; }
const identifier = z.string().min(1).max(240).regex(/^[^\s\x00-\x1f\x7f]+$/);
const part = z.object({
  text: z.string().min(1).optional(), data: object.optional(), raw: z.string().min(1).optional(),
  url: z.string().min(1).optional(), filename: z.string().optional(), mediaType: z.string().optional(),
}).passthrough().refine(p => ['text','data','raw','url'].filter(k => Object.hasOwn(p,k)).length === 1);
const request = z.object({
  message: z.object({
    messageId: identifier, contextId: identifier.optional(), taskId: identifier.optional(),
    role: z.literal('ROLE_USER'), parts: z.array(part).min(1).max(12),
    referenceTaskIds: z.array(identifier).max(20).optional(),
  }).passthrough(),
  configuration: z.object({
    acceptedOutputModes: z.array(z.string()).max(20).optional(),
    taskPushNotificationConfig: z.unknown().optional(), returnImmediately: z.boolean().optional(),
  }).passthrough().optional(),
}).passthrough();
const envelope = z.object({ jsonrpc: z.literal('2.0'), method: z.string().min(1),
  id: z.union([z.string(), z.number(), z.null()]).optional() }).passthrough();
type Id = string | number | null;
const issue = (id: Id, error: unknown) => ({ jsonrpc: '2.0', id, error: errors.toJsonRpcError(error) });
const malformed = (message: string, envelopeCode = -32602) => new errors.JsonRpcRequestMalformedError({ message, envelopeCode });
const ordinaryLimit = 64 * 1024;
const envelopeLimit = 3 * 1024 * 1024;

export type WriteLimiter = (request: IncomingMessage, signal: AbortSignal) => boolean | Promise<boolean>;
export interface AppDependencies {
  content: ContentProvider;
  quote: QuoteGateway;
  guide: string;
  agentsGuide?: string;
  allowWrite?: WriteLimiter;
}
function abortable<T>(work: Promise<T>, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
function reply(res: ServerResponse, code: number, body?: unknown, type = 'application/json; charset=utf-8', head = false) {
  res.statusCode = code;
  if (body === undefined) return res.end();
  res.setHeader('Content-Type', type);
  const content = typeof body === 'string' ? body : JSON.stringify(body);
  res.setHeader('Content-Length', Buffer.byteLength(content));
  res.end(head ? undefined : content);
}
function readBody(req: IncomingMessage, signal: AbortSignal) {
  return new Promise<Buffer>((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    const finish = (error?: Error) => {
      signal.removeEventListener('abort', abort);
      req.off('data', data).off('end', end).off('error', finish);
      if (error) {
        req.pause();
        reject(error);
      } else resolve(Buffer.concat(chunks, size));
    };
    const data = (chunk: Buffer) => {
      size += chunk.length;
      if (size > envelopeLimit) return finish(new RangeError());
      chunks.push(chunk);
    };
    const end = () => finish();
    const abort = () => finish(new Error('Request cancelled'));
    req.on('data', data).once('end', end).once('error', finish);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}

function textCommand(text: string) {
  const query = text.trim().slice(0, 500);
  if (/\b(?:how many|minimum|moq|policy|one (?:custom )?box|free design|design (?:help|support)|required details)\b/i.test(query)) {
    return { action: 'get_packaging_information', arguments: { operation: 'business_rules' } };
  }
  if (/\b(?:price|pricing|cost)\b/i.test(query)) return { action: 'get_packaging_information', arguments: { operation: 'pricing' } };
  if (/^(?:find|search(?: for)?|show(?: me)?)\s+/i.test(query)) {
    return { action: 'search_products', arguments: { query: query.replace(/^(?:find|search(?: for)?|show(?: me)?)\s+/i, '') } };
  }
  return { action: 'get_packaging_information', arguments: { operation: 'search', query } };
}

async function information(provider: ContentProvider, args: unknown, signal: AbortSignal) {
  const parsed = info.safeParse(args);
  if (!parsed.success) throw malformed('Invalid information operation or argument bounds.');
  const a = parsed.data;
  switch (a.operation) {
    case 'search': return provider.searchContent(a, signal);
    case 'read_page': return provider.readPage(a, signal);
    case 'get_product': return provider.getProduct(a, signal);
    case 'list_pages': return provider.listPages(a, signal);
    case 'coverage': return provider.getCoverage(signal);
    case 'business_rules': return provider.getBusinessRules(signal);
    case 'pricing': return provider.getPricingInformation(signal);
    case 'guide': return provider.getGuide(a, signal);
  }
}

export function createApp(cfg: Config, dependencies: AppDependencies) {
  const card = AgentCard.fromJSON({
    name: 'Pack Legacy',
    description: 'Packaging information and sales enquiries. ' +
      'Content comes from a dated snapshot of the public website. ' +
      (cfg.quoteMode === 'http' && cfg.quotePath ? 'Customer-requested enquiries are sent to the sales team.' : 'Enquiry sending is currently off.'),
    version: '1.0.0',
    supportedInterfaces: [{ url: cfg.base + '/a2a/', protocolBinding: 'JSONRPC', protocolVersion: '1.0' }],
    capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false },
    provider: { organization: 'Pack Legacy', url: cfg.site }, documentationUrl: cfg.base + '/a2a.md',
    defaultInputModes: modes, defaultOutputModes: modes,
    skills: registryKeys().map(id => {
      const [name, description, example] = registry[id];
      return { id, name, description, examples: [example], tags: ['packaging', id],
        inputModes: id === 'submit_quote_request' ? [...modes, 'application/pdf', 'image/png', 'image/jpeg'] : modes,
        outputModes: modes };
    }),
  });
  const cardWire = { ...(AgentCard.toJSON(card) as object), capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false } };
  const tasks = new InMemoryTaskStore();
  const transport = (send: DefaultRequestHandler['sendMessage']) => {
    const handler = new DefaultRequestHandler(card, tasks, { async execute() {}, async cancelTask() {} });
    handler.sendMessage = send;
    return new JsonRpcTransportHandler(handler);
  };

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const path = (req.url ?? '').split('?')[0];
    const head = req.method === 'HEAD';
    const get = req.method === 'GET' || head;
    const cors = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (cors) {
      if (!cfg.origins.includes(cors)) return reply(res,403,{ error: 'Origin not allowed.' });
      res.setHeader('Access-Control-Allow-Origin', cors);
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, A2A-Version');
    }
    const discovery = path === '/.well-known/agent-card.json';
    const docs = path === '/a2a.md';
    const agentsGuide = path === '/agents.md' ? dependencies.agentsGuide : undefined;
    if (!discovery && !docs && agentsGuide === undefined && path !== '/a2a') return reply(res,404,{ error: 'Route not found.' });
    if (req.method === 'OPTIONS') return reply(res,204);
    if (get && discovery) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      return reply(res,200,cardWire,undefined,head);
    }
    if (get && agentsGuide !== undefined) return reply(res,200,agentsGuide,'text/markdown; charset=utf-8',head);
    if (get && docs) return reply(res,200, '# Pack Legacy A2A\n\nEndpoint: ' + cfg.base + '/a2a/\n\nEnquiry sending: ' + (cfg.quoteMode === 'http' && cfg.quotePath ? 'on' : 'off') + '.\n\n' + dependencies.guide, 'text/markdown; charset=utf-8',head);
    if (path !== '/a2a' || req.method !== 'POST') {
      res.setHeader('Allow', path === '/a2a' ? 'POST, OPTIONS' : 'GET, HEAD, OPTIONS');
      res.setHeader('Link', '</a2a.md>; rel="help"');
      return reply(res,405,{ error: 'Method not supported.' },undefined,head);
    }
    const disconnected = new AbortController();
    res.once('close', () => { if (!res.writableEnded) disconnected.abort(); });
    let id: Id = null;
    const correlation = randomUUID();
    const started = performance.now();
    try {
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
        return reply(res,415,issue(id,new errors.JsonRpcContentTypeNotSupportedError()));
      }
      const body = await readBody(req, AbortSignal.any([disconnected.signal, AbortSignal.timeout(10000)]));
      let wire: unknown;
      try { wire = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(body)); }
      catch { return reply(res,200,issue(id,malformed('Invalid JSON.',-32700))); }
      if (Array.isArray(wire)) {
        if (body.length > ordinaryLimit) throw new RangeError();
        if (!wire.length) return reply(res,200,issue(null,malformed('Empty batch.',-32600)));
        const entries = wire.flatMap(raw => {
          const e = envelope.safeParse(raw);
          if (!e.success) return [issue(null,malformed('Invalid request.',-32600))];
          return e.data.id === undefined ? [] : [issue(e.data.id,malformed('Batch execution is unsupported.',-32600))];
        });
        return entries.length ? reply(res,200,entries) : reply(res,204);
      }
      const e = envelope.safeParse(wire);
      if (!e.success) return reply(res,200,issue(null,malformed('Invalid request.',-32600)));
      id = e.data.id ?? null;
      if (e.data.id === undefined) return reply(res,204);
      if (req.headers['a2a-version'] !== A2A_PROTOCOL_VERSION) throw new errors.JsonRpcVersionNotSupportedError({ message: 'Send A2A-Version: 1.0.' });
      const signal = AbortSignal.any([disconnected.signal, AbortSignal.timeout(27000)]);
      let run: DefaultRequestHandler['sendMessage'] = async () => { throw malformed('Invalid message.'); };
      if (e.data.method === 'SendMessage') {
        const parsed = request.safeParse(e.data.params);
        if (!parsed.success) throw malformed('Invalid message structure, sender, parts or configuration.');
        const { message, configuration } = parsed.data;
        if (configuration?.taskPushNotificationConfig != null) throw new errors.JsonRpcPushNotificationNotSupportedError();
        const accepted = configuration?.acceptedOutputModes?.length ? configuration.acceptedOutputModes : modes;
        const textOutput = accepted.includes('text/plain') || accepted.includes('*/*');
        const jsonOutput = accepted.includes('application/json') || accepted.includes('*/*');
        if (!textOutput && !jsonOutput) throw new errors.JsonRpcContentTypeNotSupportedError();
        if (message.taskId || message.referenceTaskIds?.length) throw new errors.JsonRpcTaskNotFoundError();
        const texts = message.parts.flatMap(p => p.text === undefined ? [] : [p.text]);
        const commands = message.parts.filter(p => p.data !== undefined);
        const files = message.parts.filter(p => p.raw !== undefined);
        if (message.parts.some(p => p.url !== undefined)) throw new errors.JsonRpcContentTypeNotSupportedError({ message: 'Use inline artwork. URL files are unsupported.' });
        if (commands.length > 1 || files.length > 1) throw malformed('Use one command and at most one inline artwork file.');
        const c = command.safeParse(commands[0]?.data);
        if (commands.length && !c.success) throw malformed('Invalid Pack Legacy application command.');
        const quoted = c.success && c.data.action === 'submit_quote_request';
        const inline = files[0] && { filename: files[0].filename, mime_type: files[0].mediaType, file_base64: files[0].raw };
        if (inline && !quoted) throw malformed('Inline artwork requires submit_quote_request.');
        if (body.length > ordinaryLimit && (!quoted || !inline && typeof (c.data.arguments.artwork as {file_base64?:unknown} | null)?.file_base64 !== 'string')) throw new RangeError();
        if (!commands.length && !texts.join(' ').trim()) throw malformed('Provide a command or nonempty text.');
        const text = texts.join(' ').trim();
        if (!commands.length && text.length > 500) throw malformed('Text requests are limited to 500 characters.');
        const validation = quoted ? validateQuote(c.data.arguments, inline) : undefined;
        if (body.length > ordinaryLimit && !validation?.input?.artwork) throw new RangeError();
        run = async sdk => {
          const chosen = c.success ? c.data : textCommand(text);
          let action = chosen.action;
          let result: { status: string; [key: string]: unknown };
          if (validation) {
            if (!validation.input) result = { ...validation, submitted: false };
            else if (dependencies.allowWrite && !await abortable(Promise.resolve(dependencies.allowWrite(req, signal)),signal)) {
              result = { ...outcome('submission_not_sent', 'The limit for enquiries through this service has been reached, so nothing was sent. Use https://packlegacy.com/get-a-quote/ or email sales@packlegacy.com.'), status: 'rate_limited' };
            } else result = await abortable(dependencies.quote.submit(validation.input, signal),signal);
          } else if (!c.success && /\b(?:send|submit|contact|call me|email me|request a quote)\b/i.test(text)) {
            action = 'submit_quote_request';
            result = { status: 'structured_action_required', submitted: false,
              reason: 'When the customer asks to send, reuse known contacts and ask only for missing name, email or phone. Send the structured enquiry action.' };
          } else {
            try {
              if (action === 'search_products') {
                const a = productSearch.safeParse(chosen.arguments);
                if (!a.success) throw malformed('Invalid product search query or limit.');
                result = await abortable(Promise.resolve(dependencies.content.searchProducts(a.data, signal)),signal);
              } else result = await abortable(information(dependencies.content, chosen.arguments, signal),signal);
            } catch (error) {
              if (errors.isJsonRpcError(error)) throw error;
              result = { status: 'content_unavailable', reason: 'Indexed information is unavailable. Try later or request a sales enquiry.' };
            }
          }
          const data = { schema_version: '1', action, status: result.status, result };
          const explanation = String(result.reason ?? result.explanation ?? (
            result.status === 'needs_contact_details' ? 'Supply only the missing or invalid contact fields.' : 'Packaging information result: ' + result.status + '.'));
          console.info(JSON.stringify({ correlation, action, status: result.status, duration_ms: Math.round(performance.now() - started) }));
          return Message.fromJSON({ role: 'ROLE_AGENT', messageId: randomUUID(),
            contextId: sdk.message?.contextId || randomUUID(),
            parts: [...(textOutput ? [{ text: jsonOutput ? explanation : explanation + '\n' + JSON.stringify(data) }] : []),
              ...(jsonOutput ? [{ data, mediaType: 'application/json' }] : [])] });
        };
      } else if (body.length > ordinaryLimit) throw new RangeError();
      if (['SendStreamingMessage','SubscribeToTask'].includes(e.data.method)) throw new errors.JsonRpcUnsupportedOperationError();
      if (['CreateTaskPushNotificationConfig','GetTaskPushNotificationConfig','ListTaskPushNotificationConfigs','DeleteTaskPushNotificationConfig'].includes(e.data.method)) {
        throw new errors.JsonRpcPushNotificationNotSupportedError();
      }
      if (e.data.method === 'GetExtendedAgentCard') throw new errors.JsonRpcExtendedAgentCardNotConfiguredError();
      const ctx = new ServerCallContext();
      const result = await transport(run).handle({ ...e.data, id: id ?? correlation }, ctx);
      if (Symbol.asyncIterator in result) throw new errors.JsonRpcUnsupportedOperationError();
      return reply(res,200,{ ...result, id });
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof RangeError) {
        res.setHeader('Connection','close');
        return reply(res,413,issue(id,malformed('Request body exceeds the allowed limit.')));
      }
      return reply(res,200,issue(id,errors.isJsonRpcError(error) ? error : malformed('Request could not be completed.',-32603)));
    }
  };
}
