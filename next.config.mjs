import { readFileSync } from "node:fs";

// Redirects added in the dashboard.
const saved = JSON.parse(readFileSync(new URL("./data/redirects.json", import.meta.url), "utf8"));
// The admin page is included when PL_ADMIN=1 (`npm run admin` locally) and in every Vercel production build,
// because Vercel does not pass the PL_ADMIN variable to the build. The dashboard still needs a login, and
// app/admin/api/route.ts answers 404 unless PL_ADMIN=1 is set when the site runs.
const admin = process.env.PL_ADMIN === "1" || process.env.VERCEL_ENV === "production";

// Turnstile's public site key. The names in Vercel use mixed capitals, so both spellings work. Site keys have 24
// characters and secret keys 35, so if the two values were swapped, the secret is never published.
const turnstileKey = (process.env.TURNSTILE_SITE_KEY || process.env.Turnstile_SITE_KEY || "").trim();
const turnstileKeyOk = turnstileKey.length <= 30;
if (!turnstileKeyOk) console.error("Turnstile is off: the site key is too long and may be the secret key. Check both values in Vercel.");

// ---- Security headers (sent with every response) ----------------------------------------------------------------
// Content-Security-Policy is in two parts:
// - CSP_ENFORCED only blocks things the site never does: being framed by other sites, plugins (<object>/<embed>)
//   and <base> tags. It cannot break a feature.
// - CSP_REPORT_ONLY is the full list of allowed sources. Browsers do not block anything it does not allow; they report
//   it to /api/csp-report/, which writes a "CSP report" line to the Vercel logs. After a week or two with no
//   unexpected reports, it can be renamed to Content-Security-Policy to enforce it.
// When a new outside service is added (an analytics snippet in the dashboard, an embed, a font), add its domain below.
// Inline scripts stay allowed: Next.js and the dashboard snippets (Microsoft Clarity, Google Analytics) rely on them.
// Expected report: "script-src eval" on the /tools/ calculators. The zod library in public/toolkit/pack-tools.js tests
// once whether eval is allowed and works without it, so do not add 'unsafe-eval' for it.
const CSP_ENFORCED = ["frame-ancestors 'self'", "object-src 'none'", "base-uri 'self'"].join("; ");
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // Turnstile, reCAPTCHA, Microsoft Clarity, Google Analytics 4, Zoho SalesIQ chat and Vercel's preview toolbar.
  // The design editor (/design-packaging-online/) uses Google Fonts, Vercel Blob uploads (vercel.com, blob.vercel-storage.com)
  // and, once per visitor, a page on its old address that hands over saved designs (editor/src/lib/handoff.ts).
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.google.com https://www.gstatic.com https://*.clarity.ms https://c.bing.com https://*.googletagmanager.com https://*.zohopublic.com https://*.zohocdn.com https://vercel.live",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.zohopublic.com https://*.zohocdn.com",
  "font-src 'self' data: https://fonts.gstatic.com https://*.zohopublic.com https://*.zohocdn.com",
  // Editors can use images and videos from any https address in the block editor.
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' blob: data: https://challenges.cloudflare.com https://www.google.com https://*.clarity.ms https://c.bing.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.zohopublic.com https://*.zohocdn.com wss://*.zohopublic.com https://vercel.live https://vercel.com https://*.blob.vercel-storage.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "frame-src 'self' https://editor.packlegacy.com https://challenges.cloudflare.com https://www.google.com https://recaptcha.google.com https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://*.zohopublic.com https://*.zohocdn.com https://vercel.live",
  "worker-src 'self' blob:",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "report-uri /api/csp-report/",
  "report-to csp",
].join("; ");
const CSP_HEADERS = [
  { key: "Content-Security-Policy", value: CSP_ENFORCED },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
  { key: "Reporting-Endpoints", value: 'csp="/api/csp-report/"' },
];
// These answer with their own, stricter Content-Security-Policy (lib/packlegacy-mcp/web-routes.ts and the dashboard's
// file downloads in lib/admin/enquiries.ts, and the design editor's API). A header set here would replace it, so CSP_HEADERS skip them.
const OWN_CSP = ["storage-handoff\\.html", "admin/api", "design-packaging-online/api", "tools/box-and-insert-planner", "tools/box-size-planner", "tools/packaging-artwork-checker"];
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Browser features the site never uses. Clipboard and fullscreen (video embeds) stay allowed.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=()" },
  // Two years. includeSubDomains is left out until every packlegacy.com subdomain is confirmed to work over HTTPS
  // (browsers remember it, so it is hard to undo).
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

// The design editor's old address, editor.packlegacy.com, is a second domain of this site. Everything on it redirects (301)
// to /design-packaging-online/ except /storage-handoff.html, which hands over designs saved in visitors' browsers there
// (editor/src/lib/handoff.ts) and may therefore be framed by packlegacy.com.
const OLD_EDITOR = [{ type: "host", value: "editor.packlegacy.com" }];
const oldEditorRedirects = [
  { source: "/", destination: "/design-packaging-online/" },
  { source: "/:path((?!storage-handoff\\.html$).+)", destination: "/design-packaging-online/:path" },
].map((r) => ({ source: r.source, has: OLD_EDITOR, destination: `https://packlegacy.com${r.destination}`, statusCode: 301 }));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Everything in `env` is public: it is copied into the browser code. Never add a secret here (see lib/turnstile.ts and lib/recaptcha.ts).
  env: {
    TURNSTILE_SITE_KEY: turnstileKeyOk ? turnstileKey : "",
    RECAPTCHA_SITE_KEY: (process.env.RECAPTCHA_SITE_KEY || "").trim(),
  },
  pageExtensions: ["tsx", "ts", "jsx", "js", ...(admin ? ["admin.tsx", "admin.ts"] : [])],
  // Every page URL ends with "/" (e.g. /about-us/). Links without it redirect (308) to the "/" version.
  // Files such as /robots.txt, /llms.txt and /sitemap_index.xml are served without a slash.
  trailingSlash: true,
  // Put the CSS inside each page instead of 5 separate files, so a phone can paint without waiting for them (PageSpeed: render-blocking requests).
  experimental: { inlineCss: true },
  // MCP server (lib/packlegacy-mcp): the artwork checker loads sharp by path inside a worker thread,
  // so make sure sharp and its native binaries ship with the routes that use it.
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: {
    "/mcp": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*", "./node_modules/detect-libc/**/*", "./node_modules/semver/**/*"],
    "/api/packaging-tools": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*", "./node_modules/detect-libc/**/*", "./node_modules/semver/**/*"],
  },
  // The site lives at https://packlegacy.com (lib/site.ts). Send www to it in Vercel → Settings → Domains,
  // not here: a host redirect here loops forever if Vercel's domain settings redirect the other way.
  async redirects() {
    return [
      ...oldEditorRedirects,
      ...saved,
      // Packaging Inserts is a category page now; its packlegacy.com address was under /product/.
      { source: "/product/packaging-inserts/", destination: "/packaging-inserts/", permanent: true },
      // The sitemap opens only at /sitemap_index.xml (as on the old WordPress/Yoast site).
      { source: "/sitemap.xml", destination: "/sitemap_index.xml", statusCode: 301 },
    ];
  },
  // The compact toolkit (the Chrome extension's pages, as plain files in public/toolkit) opens at /toolkit/.
  async rewrites() {
    return {
      afterFiles: [
        { source: "/toolkit/", destination: "/toolkit/index.html" },
        // The packaging design editor: plain files built from editor/ by scripts/editor.mjs. Its API is a normal route.
        { source: "/design-packaging-online/", destination: "/design-packaging-online/index.html" },
        { source: "/design-packaging-online/admin/", destination: "/design-packaging-online/admin.html" },
      ],
      // Any other address below it opens the editor too, as it did on editor.packlegacy.com. Missing files still give a 404.
      fallback: [{ source: "/design-packaging-online/:path([^.]+)", destination: "/design-packaging-online/index.html" }],
    };
  },
  // Until the live site sets ALLOW_INDEXING=true (see lib/site.ts), tell search engines not to index anything.
  async headers() {
    const noindex = process.env.ALLOW_INDEXING === "true" ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/:path*", headers: [...SECURITY_HEADERS, ...noindex] },
      { source: `/:path((?!(?:${OWN_CSP.join("|")})(?:/|$)).*)`, headers: CSP_HEADERS },
      { source: "/storage-handoff.html", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors https://packlegacy.com" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // Dieline templates (lib/dielines.ts): shown in the browser by default, saved to the device when the link ends
      // with ?download=1 (the popup's Download PDF button). The saved name is the file's own name, or the one the link gives.
      { source: "/pages/dielines/:path*", headers: [{ key: "Content-Type", value: "application/pdf" }, { key: "Content-Disposition", value: "inline" }] },
      { source: "/pages/dielines/:path*", has: [{ type: "query", key: "download" }], headers: [{ key: "Content-Disposition", value: "attachment" }] },
      // Font files never change under the same name (styles/fonts.css): cache them for a year.
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Build files and fonts are not pages: keep them out of search results (Search Console listed them as "crawled, not
      // indexed"). Google still loads them to render the pages, so do not block them in robots.txt. /favicon.ico is left
      // out on purpose, so the site icon can still show in search results.
      ...["/_next/static/:path*", "/fonts/:path*"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
      // The design editor's build files have a new name whenever they change. Its admin and API stay out of search results.
      { source: "/design-packaging-online/assets/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Robots-Tag", value: "noindex" }] },
      ...["/design-packaging-online/admin/", "/design-packaging-online/admin.html", "/design-packaging-online/api/:path*"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      // Images: cache for a day, so browsers and Googlebot stop re-checking them on every visit. Not longer, because the
      // admin's "Replace file" keeps the same file name; a replaced image shows everywhere within 24 hours.
      ...["/images/:path*", "/thumbs/:path*", "/uploads/:path*"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      })),
    ];
  },
};

export default nextConfig;
