// Loads and saves content for the block editor (components/admin/editor): posts, products, categories and custom pages.
import path from "node:path";
import { parseFragment } from "parse5";
import type { Article } from "@/data/blog-articles/types";
import { categoryBlocks, type Extra, type Format } from "@/lib/blocks";
import { parseInline, safeHref, type Inline } from "@/lib/richText";
import * as site from "./site";
import * as src from "./source";
import { AdminError, ROOT, exists, hashOf, readText, writeFile } from "./store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Rec = Record<string, Any>;
export type EditorData = { format: Format; title: string; blocks: unknown[]; meta: Rec; hash: string };

const { POSTS, OVERVIEWS, ARTICLES, CATEGORIES, POST_CATEGORIES } = site;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Category text edited beside the blocks. Specifications and product lists keep their own screen. */
const CATEGORY_META = ["name", "updated", "intro", "strong", "takeaway", "gridTitle", "gridIntro", "whyTitle", "whyIntro", "whyBullets", "moqLabel", "faqs"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const POST_META = ["date", "category", "image", "excerpt"];

const articleFile = (slug: string) => {
  if (!SLUG.test(slug)) throw new AdminError("Not found", 404);
  return `data/blog-articles/${slug}.ts`;
};
const same = (a: string, b: string) => {
  if (a !== b) throw new AdminError("This was changed somewhere else since you opened it. Copy your changes, reload and try again.", 409);
};
const pick = (o: Rec, keys: string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function loadPost(slug: string) {
  const file = articleFile(slug);
  const [posts, overviews, hasArticle] = await Promise.all([readText(POSTS), readText(OVERVIEWS), exists(path.join(ROOT, file))]);
  const entry = src.readEntry(POSTS, posts, "blogPosts", slug);
  if (!entry) throw new AdminError("Not found", 404);
  const overview = src.readEntry(OVERVIEWS, overviews, "blogOverviews", slug);
  const article = hasArticle ? await readText(file) : "";
  const blocks = article ? (src.readValue(file, article, "article") as unknown[]) : [];
  const meta: Rec = { ...pick(entry.value as Rec, POST_META), overview: overview?.value ?? "" };
  return { file, posts, overviews, article, hasOverview: !!overview, title: (entry.value as Rec).title as string, meta, blocks, hash: hashOf(JSON.stringify([article, entry.code, overview?.code])) };
}
async function loadCategory(slug: string) {
  const text = await readText(CATEGORIES);
  const entry = src.readEntry(CATEGORIES, text, "categories", slug);
  if (!entry) throw new AdminError("Not found", 404);
  const c = entry.value as Rec;
  const blocks: unknown[] = c.blocks ?? categoryBlocks(c as Any);
  return { text, title: c.h1 as string, meta: pick(c, CATEGORY_META), blocks, hash: hashOf(entry.code) };
}
const listKey = (kind: string) => (kind === "product" ? "description" : "blocks");

export async function load(kind: string, slug: string): Promise<EditorData> {
  if (kind === "post") {
    const { title, meta, blocks, hash } = await loadPost(slug);
    return { format: "article", title, meta, blocks, hash };
  }
  if (kind === "category") {
    const { title, meta, blocks, hash } = await loadCategory(slug);
    return { format: "article", title, meta, blocks, hash };
  }
  const { record, hash } = await site.getRecord(kind, slug);
  const { [listKey(kind)]: blocks, title, ...meta } = record as Rec;
  return { format: kind === "product" ? "product" : "article", title, blocks: blocks as unknown[], meta, hash };
}

/** Saves the page and returns its slug and new version, so editing can continue. */
export async function save(kind: string, slug: string, hash: string, doc: { title: string; blocks: unknown[]; meta: Rec }) {
  const { title, blocks, meta } = doc || {};
  if (typeof title !== "string" || !title.trim()) throw new AdminError("Add a title first");
  if (!Array.isArray(blocks) || !meta || typeof meta !== "object") throw new AdminError("The content could not be read");
  let next = slug;

  if (kind === "post") {
    const old = await loadPost(slug);
    same(old.hash, hash);
    checkBlocks("article", blocks, old.blocks);
    checkMeta(meta, old.meta, [...POST_META, "overview"]);
    if (!POST_CATEGORIES.includes(meta.category)) throw new AdminError("Unknown blog category");
    if (!DATE.test(meta.date) || Number.isNaN(Date.parse(meta.date))) throw new AdminError("Choose a valid date");
    if (!imageOk(meta.image)) throw new AdminError("Choose a featured image");
    // Work out every file before writing any of them.
    const writes: [string, string][] = [];
    if (!old.article) {
      writes.push([old.file, src.newArticle(blocks)], [ARTICLES, src.addArticle(ARTICLES, await readText(ARTICLES), slug)]);
    } else if (!equal(blocks, old.blocks)) writes.push([old.file, src.replaceList(old.file, old.article, "article", blocks)]);
    const overviews = meta.overview === old.meta.overview ? old.overviews
      : old.hasOverview ? src.replaceEntry(OVERVIEWS, old.overviews, "blogOverviews", slug, meta.overview)
      : src.insertFirst(OVERVIEWS, old.overviews, "blogOverviews", `${JSON.stringify(slug)}: ${JSON.stringify(meta.overview)}`);
    if (overviews !== old.overviews) writes.push([OVERVIEWS, overviews]);
    const posts = src.updateEntry(POSTS, old.posts, "blogPosts", slug, changed({ title: title.trim(), ...pick(meta, POST_META) }, { title: old.title, ...old.meta }));
    if (posts !== old.posts) writes.push([POSTS, posts]);
    for (const [file, text] of writes) await writeFile(file, text);
  } else if (kind === "category") {
    const old = await loadCategory(slug);
    same(old.hash, hash);
    checkBlocks("article", blocks, old.blocks);
    checkMeta(meta, old.meta, CATEGORY_META);
    if (!String(meta.name || "").trim()) throw new AdminError("Name is required");
    const changes = changed({ h1: title.trim(), ...pick(meta, CATEGORY_META) }, { h1: old.title, ...old.meta });
    // From the first content change on, the page shows `blocks`; the old sections are emptied so there is only one copy.
    if (!equal(blocks, old.blocks)) Object.assign(changes, { blocks, contentIntro: "", sections: [] });
    // `updated` is the sitemap's <lastmod>. A content change sets it to today unless the date was changed by hand.
    if ("updated" in changes && (!DATE.test(changes.updated) || Number.isNaN(Date.parse(changes.updated)))) throw new AdminError("Choose a valid date");
    if (Object.keys(changes).some((k) => k !== "updated") && !("updated" in changes)) changes.updated = new Date().toISOString().slice(0, 10);
    const text = src.updateEntry(CATEGORIES, old.text, "categories", slug, changes);
    if (text !== old.text) await writeFile(CATEGORIES, text);
  } else {
    const { record } = await site.getRecord(kind, slug);
    const key = listKey(kind);
    checkBlocks(kind === "product" ? "product" : "article", blocks, record[key] as unknown[]);
    const merged = { ...record, ...meta, title: title.trim(), [key]: blocks } as Any;
    await site.saveRecord(kind, slug, hash, merged);
    next = merged.slug;
  }
  return { slug: next, hash: (await load(kind, next)).hash };
}

const changed = (next: Rec, old: Rec) => Object.fromEntries(Object.entries(next).filter(([k, v]) => !equal(v, old[k])));

/** Settings must keep the type they were loaded with. */
function checkMeta(meta: Rec, old: Rec, allowed: string[]) {
  const shape = (v: unknown): string => (Array.isArray(v) ? "list" : v === null ? "nothing" : typeof v);
  for (const [k, v] of Object.entries(meta)) {
    if (!allowed.includes(k) || !(k in old)) throw new AdminError(`"${k}" cannot be changed here`);
    if (shape(v) !== shape(old[k])) throw new AdminError(`"${k}" is not valid`);
  }
  if (meta.faqs && !meta.faqs.every((f: Any) => typeof f?.q === "string" && typeof f?.a === "string")) throw new AdminError("Each FAQ needs a question and an answer");
  if (meta.intro && !meta.intro.every((s: unknown) => typeof s === "string")) throw new AdminError("The introduction is not valid");
  if (meta.whyBullets && !meta.whyBullets.every((b: Any) => Array.isArray(b) && b.length === 2 && b.every((s) => typeof s === "string"))) throw new AdminError("The bullets are not valid");
}

// ---- Checks on new or edited blocks ----------------------------------------------------------------

const imageOk = (v: unknown) => typeof v === "string" && /^(\/(?!\/)|https:\/\/)[^\s"<>]+$/.test(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length < 50_000;
const isSize = (v: unknown) => Number.isInteger(v) && (v as number) > 0 && (v as number) < 20_000;

function marks(text: unknown) {
  if (!isText(text)) return false;
  const ok = (nodes: Inline[]): boolean => nodes.every((n) => typeof n === "string" || n.t === "br" || ((n.t !== "a" || safeHref(n.href)) && ok(n.c)));
  return ok(parseInline(text));
}
/** Product text is HTML: only bold, italic, links and line breaks are allowed. */
function html(text: unknown) {
  if (!isText(text)) return false;
  const ok = (n: Any): boolean => {
    if (n.nodeName === "#text") return true;
    if (n.tagName) {
      if (!["strong", "b", "em", "i", "br", "a"].includes(n.tagName)) return false;
      if (!n.attrs.every((a: Any) => n.tagName === "a" && a.name === "href" && safeHref(a.value))) return false;
    } else if (n.nodeName !== "#document-fragment") return false;
    return (n.childNodes || []).every(ok);
  };
  return ok(parseFragment(text));
}
function extraOk(x: Extra): boolean {
  const opt = (v: unknown) => v === undefined || isText(v);
  switch (x?.x) {
    case "tip": return marks(x.text);
    case "quote": return marks(x.text) && opt(x.cite);
    case "details": return isText(x.summary) && marks(x.text);
    case "gallery": return Array.isArray(x.images) && x.images.every((i) => imageOk(i?.src) && isText(i.alt)) && Number.isInteger(x.columns) && x.columns >= 1 && x.columns <= 6;
    case "media": return imageOk(x.src) && isText(x.alt) && marks(x.text);
    case "video": return imageOk(x.url) && opt(x.caption);
    case "button": return marks(x.text) && safeHref(String(x.href)) && (x.align === undefined || ["center", "right"].includes(x.align));
    case "separator": return true;
    case "spacer": return Number.isInteger(x.size) && x.size >= 1 && x.size <= 500;
    case "html": return isText(x.code);
    default: return false;
  }
}
function tableOk(head: unknown, rows: unknown, cell: (v: unknown) => boolean) {
  return Array.isArray(head) && head.length > 0 && head.every(cell) && Array.isArray(rows) && rows.every((r) => Array.isArray(r) && r.length === head.length && r.every(cell));
}
function blockOk(format: Format, b: Any): boolean {
  if (!b || typeof b !== "object" || Array.isArray(b)) return false;
  if (b.align !== undefined && !["center", "right"].includes(b.align)) return false;
  if (format === "product") {
    if (b.t === "extra") return extraOk(b.extra);
    if (["h2", "h3", "h4", "p"].includes(b.t)) return html(b.html);
    if (b.t === "ul" || b.t === "ol") return Array.isArray(b.items) && b.items.every(html);
    if (b.t === "img") return imageOk(b.src) && isText(b.alt) && (b.caption === undefined || isText(b.caption));
    return b.t === "table" && tableOk(b.head, b.rows, html);
  }
  const keys = Object.keys(b).filter((k) => k !== "align" && k !== "start");
  if (keys.length !== 1 || (b.start !== undefined && b.start !== true)) return false;
  const k = keys[0], v = b[k];
  if (["h2", "h3", "h4", "p", "tip"].includes(k)) return marks(v);
  if (k === "ul" || k === "ol") return Array.isArray(v) && v.every(marks);
  if (k === "table") return tableOk(v?.head, v?.rows, marks);
  if (k === "img") return imageOk(v?.src) && isText(v.alt) && isSize(v.width) && isSize(v.height) && (v.caption === undefined || isText(v.caption));
  if (k === "calc") return v === "gsm";
  return k === "extra" && extraOk(v);
}
const NAMES: Record<string, string> = { button: "button needs a link that starts with / or https://", video: "video needs a link that starts with https://", media: "image and text block needs an image", gallery: "gallery has an image that cannot be used" };
function checkBlocks(format: Format, blocks: unknown[], old: unknown[]) {
  if (blocks.length > 2000) throw new AdminError("This page has too many blocks");
  const known = new Set((old as Article).map((b) => JSON.stringify(b)));
  blocks.forEach((b: Any, i) => {
    if (known.has(JSON.stringify(b)) || blockOk(format, b)) return;
    const what = NAMES[b?.extra?.x] || "block has a link, image or formatting that cannot be used";
    throw new AdminError(`Block ${i + 1}: this ${what}`);
  });
}
