// Content blocks: the extra block types shared by every kind of page, and the conversion between how each
// page stores its content and the blocks shown in the dashboard editor (components/admin/editor).
import type { Article, ArticleBlock } from "@/data/blog-articles/types";
import { htmlToMd, mdToHtml } from "./richText";

export type Align = "center" | "right";
/** Blocks every page can use besides its own ones. Text uses the marks in lib/richText.ts. */
export type Extra =
  | { x: "tip"; text: string }
  | { x: "quote"; text: string; cite?: string }
  | { x: "details"; summary: string; text: string }
  | { x: "gallery"; images: { src: string; alt: string }[]; columns: number }
  | { x: "media"; src: string; alt: string; text: string; right?: boolean }
  | { x: "video"; url: string; caption?: string }
  | { x: "button"; text: string; href: string; outline?: boolean; newTab?: boolean; align?: Align }
  | { x: "separator" }
  | { x: "spacer"; size: number }
  | { x: "html"; code: string };

/** How a page stores its blocks: blog posts, custom pages and categories use "article", products use "product". */
export type Format = "article" | "product";
export type BlockType = "paragraph" | "heading" | "list" | "image" | "table" | "calc" | Extra["x"];

/** A block while it is being edited. Text is HTML with only strong, em, a and br. */
export type EBlock = {
  id: string;
  type: BlockType;
  html?: string;
  level?: number;
  align?: Align;
  ordered?: boolean;
  items?: string[];
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  caption?: string;
  head?: string[];
  rows?: string[][];
  cite?: string;
  summary?: string;
  images?: { src: string; alt: string }[];
  columns?: number;
  right?: boolean;
  url?: string;
  href?: string;
  outline?: boolean;
  newTab?: boolean;
  size?: number;
  code?: string;
  /** Categories: this block starts a new section even though it has no heading. */
  start?: boolean;
  /** What was loaded, and what the block looked like then: unedited blocks are saved exactly as they were. */
  native?: unknown;
  sig?: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const newId = () => "b" + Math.random().toString(36).slice(2, 10);
/** A block's content, for telling whether it changed since it was loaded (toNative keeps unchanged blocks as they were). */
export const signature = (b: EBlock) => JSON.stringify(b, (k, v) => (k === "id" || k === "native" || k === "sig" ? undefined : v));
/** Leaves out empty settings. */
const tidy = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false && v !== "")) as T;

function read(format: Format, n: Any): Omit<EBlock, "id"> {
  const x: Extra | undefined = n.extra;
  if (x) {
    switch (x.x) {
      case "tip": return { type: "tip", html: mdToHtml(x.text) };
      case "quote": return { type: "quote", html: mdToHtml(x.text), cite: x.cite };
      case "details": return { type: "details", summary: x.summary, html: mdToHtml(x.text) };
      case "media": return { type: "media", src: x.src, alt: x.alt, html: mdToHtml(x.text), right: x.right };
      case "button": return { type: "button", html: mdToHtml(x.text), href: x.href, outline: x.outline, newTab: x.newTab, align: x.align };
      default: {
        const { x: type, ...rest } = x;
        return { type, ...rest };
      }
    }
  }
  if (format === "product") {
    if (n.t === "h2" || n.t === "h3" || n.t === "h4") return { type: "heading", level: Number(n.t[1]), html: n.html, align: n.align };
    if (n.t === "ul" || n.t === "ol") return { type: "list", ordered: n.t === "ol", items: n.items };
    if (n.t === "img") return { type: "image", src: n.src, alt: n.alt || "", caption: n.caption };
    if (n.t === "table") return { type: "table", head: n.head, rows: n.rows };
    return { type: "paragraph", html: n.html || "", align: n.align };
  }
  const start = n.start || undefined;
  for (const level of [2, 3, 4]) if (`h${level}` in n) return { type: "heading", level, html: mdToHtml(n[`h${level}`]), align: n.align, start };
  if ("ul" in n) return { type: "list", ordered: false, items: n.ul.map(mdToHtml), start };
  if ("ol" in n) return { type: "list", ordered: true, items: n.ol.map(mdToHtml), start };
  if ("table" in n) return { type: "table", head: n.table.head.map(mdToHtml), rows: n.table.rows.map((r: string[]) => r.map(mdToHtml)), start };
  if ("tip" in n) return { type: "tip", html: mdToHtml(n.tip), start };
  if ("img" in n) return { type: "image", ...n.img, start };
  if ("calc" in n) return { type: "calc", start };
  return { type: "paragraph", html: mdToHtml(n.p ?? ""), align: n.align, start };
}

function write(format: Format, b: EBlock): Any {
  const html = b.html || "";
  const start = b.start;
  switch (b.type) {
    case "quote": return tidy({ extra: tidy({ x: "quote", text: htmlToMd(html), cite: b.cite }), start });
    case "details": return tidy({ extra: { x: "details", summary: b.summary || "", text: htmlToMd(html) }, start });
    case "media": return tidy({ extra: { ...tidy({ x: "media", src: b.src, right: b.right }), alt: b.alt || "", text: htmlToMd(html) }, start });
    case "button": return tidy({ extra: { ...tidy({ x: "button", outline: b.outline, newTab: b.newTab, align: b.align }), text: htmlToMd(html), href: b.href || "" }, start });
    case "gallery": return tidy({ extra: { x: "gallery", images: b.images || [], columns: b.columns || 3 }, start });
    case "video": return tidy({ extra: tidy({ x: "video", url: b.url || "", caption: b.caption }), start });
    case "separator": return tidy({ extra: { x: "separator" }, start });
    case "spacer": return tidy({ extra: { x: "spacer", size: b.size || 40 }, start });
    case "html": return tidy({ extra: { x: "html", code: b.code || "" }, start });
  }
  if (format === "product") {
    switch (b.type) {
      case "heading": return tidy({ t: `h${b.level || 2}`, html, align: b.align });
      case "list": return { t: b.ordered ? "ol" : "ul", items: b.items || [] };
      case "image": return { ...tidy({ t: "img", src: b.src, caption: b.caption }), alt: b.alt || "" };
      case "table": return { t: "table", head: b.head || [], rows: b.rows || [] };
      case "tip": return { extra: { x: "tip", text: htmlToMd(html) } };
      default: return { ...tidy({ t: "p", align: b.align }), html };
    }
  }
  switch (b.type) {
    case "heading": return tidy({ [`h${b.level || 2}`]: htmlToMd(html), align: b.align, start });
    case "list": return tidy({ [b.ordered ? "ol" : "ul"]: (b.items || []).map(htmlToMd), start });
    case "image": return tidy({ img: { src: b.src || "", alt: b.alt || "", width: b.width || 780, height: b.height || 520, ...tidy({ caption: b.caption }) }, start });
    case "table": return tidy({ table: { head: (b.head || []).map(htmlToMd), rows: (b.rows || []).map((r) => r.map(htmlToMd)) }, start });
    case "tip": return tidy({ tip: htmlToMd(html), start });
    case "calc": return tidy({ calc: "gsm", start });
    default: return { ...tidy({ align: b.align, start }), p: htmlToMd(html) };
  }
}

export function fromNative(format: Format, list: unknown[]): EBlock[] {
  return list.map((native) => {
    const b: EBlock = { id: newId(), ...read(format, native) };
    return { ...b, native, sig: signature(b) };
  });
}

const blank = (b: EBlock) =>
  (["paragraph", "heading"].includes(b.type) && !b.html?.replace(/<br>|&nbsp;|\s/g, "")) ||
  (["image", "media"].includes(b.type) && !b.src) || (b.type === "gallery" && !b.images?.length) || (b.type === "video" && !b.url) || (b.type === "html" && !b.code?.trim());

/** Blocks as they are stored. Empty blocks the editor added are left out; product extras are marked with t: "extra". */
export function toNative(format: Format, blocks: EBlock[]): unknown[] {
  return blocks.flatMap((b) => {
    if (b.native !== undefined && b.sig === signature(b)) return [b.native];
    if (blank(b)) return [];
    const n = write(format, b.type === "list" ? { ...b, items: (b.items || []).filter((i) => i.trim()) } : b);
    return [format === "product" && n.extra ? { t: "extra", extra: n.extra } : n];
  });
}

// ---- Categories ---------------------------------------------------------------------------------

type Section = { title: string; paragraphs?: string[]; bullets?: [string, string][]; list?: string[]; table?: { head: string[]; rows: string[][] }; after?: string[]; img?: { src: string; alt: string } };

/** A category's original content (title, intro and sections) as blocks, in the order it is shown on the page. */
export function categoryBlocks(c: { contentTitle: string; contentIntro: string | string[]; contentImg?: { src: string; alt: string }; sections: Section[] }): Article {
  // Category text only used links, so any other mark in it is plain text.
  const keep = (s: string) => s.replace(/\\(?=[\\*_[\]])|\*\*|__/g, (m) => m.replace(/./g, "\\$&"));
  const p = (s: string): ArticleBlock => ({ p: keep(s) });
  const img = (i: { src: string; alt: string }): ArticleBlock => ({ img: { ...i, width: 708, height: 616 } });
  const out: Article = [];
  if (c.contentImg) out.push(img(c.contentImg));
  out.push({ h2: keep(c.contentTitle) }, ...[c.contentIntro].flat().map(p));
  for (const s of c.sections) {
    const paragraphs = s.paragraphs ?? [];
    const part: Article = [];
    if (s.img) part.push(img(s.img));
    if (s.title) part.push({ h3: keep(s.title) });
    part.push(...(s.after ? paragraphs : paragraphs.slice(0, 1)).map(p));
    if (s.bullets) part.push({ ul: s.bullets.map(([lead, text]) => `**${keep(lead)}** ${keep(text)}`) });
    if (s.list) part.push({ ul: s.list.map(keep) });
    if (s.table) part.push({ table: { head: s.table.head.map(keep), rows: s.table.rows.map((r) => r.map(keep)) } });
    part.push(...(s.after ?? paragraphs.slice(1)).map(p));
    if (part.length && !("h3" in part[0])) part[0] = { ...part[0], start: true };
    out.push(...part);
  }
  return out;
}

/** Splits category blocks into sections: the opening part, then one per subheading (h3) or `start` block. */
export function categorySections(blocks: Article): { intro: Article; sections: Article[] } {
  const groups: Article[] = [[]];
  for (const b of blocks) {
    const open = groups[groups.length - 1];
    const photoOnly = groups.length > 1 && open.length === 1 && "img" in open[0]; // a photo above its subheading
    if (b.start || ("h3" in b && !photoOnly)) groups.push([b]);
    else open.push(b);
  }
  return { intro: groups[0], sections: groups.slice(1) };
}
