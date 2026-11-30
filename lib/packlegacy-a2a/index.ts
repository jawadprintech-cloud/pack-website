// Pack Legacy's A2A server, running inside the website:
//   /a2a/                          requests (POST)
//   /.well-known/agent-card.json   Agent Card
//   /a2a.md and /agents.md         guides
import { takeA2aQuoteSlot } from '@/lib/enquiries';
import { nextRoute } from './adapter';
import { createApp } from './app';
import { config } from './config';
import type { ContentProvider } from './content';
import { A2A_GUIDE, AGENTS_GUIDE } from './guides';
import { DisabledQuoteGateway, HttpQuoteGateway } from './quote';
import { websiteContent } from './snapshot';

/** Loads the website content the first time a request needs it. */
const content = new Proxy({} as ContentProvider, {
  get(_target, name) {
    const provider = websiteContent();
    const value = Reflect.get(provider, name, provider);
    return typeof value === 'function' ? value.bind(provider) : value;
  },
});

let app: ReturnType<typeof createApp> | undefined;
function handler() {
  if (!app) {
    const cfg = config();
    const on = cfg.quoteMode === 'http' && !!cfg.quotePath;
    app = createApp(cfg, {
      content,
      quote: on ? new HttpQuoteGateway(cfg.site, cfg.quotePath, cfg.quoteTimeout) : new DisabledQuoteGateway(),
      guide: A2A_GUIDE,
      agentsGuide: AGENTS_GUIDE,
      // Nothing is sent while sending is off, so it shouldn't use up the limit.
      allowWrite: () => !on || takeA2aQuoteSlot(),
    });
  }
  return app;
}

export const a2aRoute = (path: '/a2a' | '/a2a.md' | '/agents.md' | '/.well-known/agent-card.json') => nextRoute(handler, path);
