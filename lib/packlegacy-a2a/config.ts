// Settings for the A2A server. They follow the MCP server's, so both use the same website and quote form.
//   PACKLEGACY_A2A_QUOTES=off   stops A2A from sending enquiries (set it in Vercel, then redeploy)
import { configuredQuoteEndpoint, configuredSiteUrl } from '@/lib/packlegacy-mcp/config';

const loopback = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

export function origin(value: string) {
  const url = new URL(value);
  if (url.origin !== value.replace(/\/$/, '') ||
      !(url.protocol === 'https:' || url.protocol === 'http:' && loopback(url.hostname))) {
    throw new Error('Expected an HTTPS or loopback HTTP origin');
  }
  return url.origin;
}

export function config() {
  const site = origin(configuredSiteUrl());
  return {
    /** A2A runs inside the website, so its public address is the website's. */
    base: site,
    site,
    quoteMode: process.env.PACKLEGACY_A2A_QUOTES?.trim().toLowerCase() === 'off' ? 'disabled' : 'http',
    quotePath: configuredQuoteEndpoint(),
    quoteTimeout: 15000,
    /** Browsers may call A2A only from the website itself. AI agents don't send an Origin header, so they aren't limited. */
    origins: [site],
  };
}
export type Config = ReturnType<typeof config>;
