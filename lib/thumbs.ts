// Thumbnail address for a product gallery photo (made by scripts/thumbs.mjs before each build), or the photo itself
// when no thumbnail exists yet. Server only: checks the file at build time.
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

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

/** srcSet and sizes for a blog photo, so phones download a 700-pixel copy (scripts/thumbs.mjs) and larger screens the
    photo itself. Empty when there is no copy yet. `sizes` says how wide the photo is shown. */
export async function phoneImage(src: string, sizes: string): Promise<{ srcSet?: string; sizes?: string }> {
  if (!src.startsWith("/")) return {};
  const rel = thumbRel(src).replace(/^thumbs\//, "thumbs/phone/");
  if (!existsSync(path.join(process.cwd(), "public", rel))) return {};
  const { width } = await sharp(path.join(process.cwd(), "public", decodeURI(src))).metadata().catch(() => ({ width: 0 }));
  if (!width || width <= 700) return {};
  return { srcSet: `/${rel.split("/").map(encodeURIComponent).join("/")} 700w, ${encodeURI(decodeURI(src))} ${width}w`, sizes };
}
