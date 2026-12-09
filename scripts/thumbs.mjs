// Small copies of product gallery photos for the thumbnail strip (public/thumbs/), so a product page does not download
// every full-size gallery photo just to show 90-pixel thumbnails. Runs before every build ("prebuild" in package.json),
// so photos added in the dashboard get a thumbnail on the next deploy. Only missing or outdated thumbnails are made.
// lib/thumbs.ts uses a thumbnail when it exists and the original photo otherwise.
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "thumbs");
const WIDTH = 200; // about twice the largest thumbnail size on screen

/** Same rule as lib/thumbs.ts: /images/a b.webp → /thumbs/images/a b.webp */
const thumbRel = (src) => `thumbs/${decodeURI(src).replace(/^\/+/, "").replace(/\.[a-z0-9]+$/i, "")}.webp`;

async function gallerySources() {
  const products = JSON.parse(await fs.readFile(path.join(ROOT, "data/products.json"), "utf8"));
  const list = (Array.isArray(products) ? products : Object.values(products)).flatMap((p) => p.gallery || []);
  // The Magnetic Closure Boxes page keeps its gallery in components/magnetic/markup.ts.
  const markup = await fs.readFile(path.join(ROOT, "components/magnetic/markup.ts"), "utf8");
  const thumbs = markup.match(/class=\\?"thumbs\\?">([\s\S]*?)<\/div>/);
  if (thumbs) for (const m of thumbs[1].matchAll(/src=\\?"([^"\\]+)\\?"/g)) list.push(m[1]);
  return [...new Set(list.filter((s) => typeof s === "string" && s.startsWith("/") && /\.(webp|png|jpe?g|avif)$/i.test(s)))];
}

const started = Date.now();
let made = 0, kept = 0, failed = 0;
for (const src of await gallerySources()) {
  const from = path.join(ROOT, "public", decodeURI(src));
  const to = path.join(ROOT, "public", thumbRel(src));
  try {
    const [a, b] = await Promise.all([fs.stat(from), fs.stat(to).catch(() => null)]);
    if (b && b.mtimeMs >= a.mtimeMs) { kept++; continue; }
    await fs.mkdir(path.dirname(to), { recursive: true });
    await sharp(from).rotate().resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 78 }).toFile(to);
    made++;
  } catch (e) {
    failed++;
    console.warn(`thumbs: skipped ${src} (${e.message})`);
  }
}
console.log(`thumbs: ${made} made, ${kept} up to date${failed ? `, ${failed} skipped` : ""} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
await fs.mkdir(OUT, { recursive: true });
