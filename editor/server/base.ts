/** Where the editor lives on the site (same as `base` in vite.config.ts). */
export const BASE_PATH = "/design-packaging-online";

/** Turns a site address into the editor's own: /design-packaging-online/api/catalog/ becomes /api/catalog. */
export function stripBase(url: URL): URL {
  let p = url.pathname;
  if (p === BASE_PATH || p.startsWith(`${BASE_PATH}/`)) p = p.slice(BASE_PATH.length) || "/";
  if (p.startsWith("/api/")) p = p.replace(/\/+$/, "");
  url.pathname = p;
  return url;
}
