// Thumbnail address for a product gallery photo (made by scripts/thumbs.mjs before each build), or the photo itself
// when no thumbnail exists yet. Server only: checks the file at build time.
import { existsSync } from "node:fs";
import path from "node:path";

const thumbRel = (src: string) => `thumbs/${decodeURI(src).replace(/^\/+/, "").replace(/\.[a-z0-9]+$/i, "")}.webp`;

export function thumbFor(src: string): string {
  if (!src.startsWith("/")) return src;
  const rel = thumbRel(src);
  return existsSync(path.join(process.cwd(), "public", rel)) ? "/" + rel.split("/").map(encodeURIComponent).join("/") : src;
}

/** The Magnetic Closure Boxes page's gallery markup: thumbnails show small copies, data-full keeps the full photo. */
export function thumbGalleryMarkup(html: string): string {
  return html.replace(/(<div class="thumbs">)([\s\S]*?)(<\/div>)/, (_, open, inner, close) =>
    open + inner.replace(/<button([^>]*)><img src="([^"]+)"/g, (_m: string, attrs: string, src: string) => `<button${attrs} data-full="${src}"><img src="${thumbFor(src)}" loading="lazy"`) + close);
}
