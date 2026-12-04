// Converts between the blocks a page stores (lib/blocks.ts EBlock) and the one editable document of the dashboard's
// text box (DocEditor.tsx). Browser only (uses the DOM). Unchanged blocks keep what was loaded, so a save rewrites only
// the parts that were edited.
import { newId, signature, type EBlock, type Format } from "@/lib/blocks";
import { cleanInline } from "./pasteText";

/** Blocks the text box can't edit as text. They show as a labelled box that can be moved or deleted. */
export const CHIP_LABEL: Record<string, string> = {
  tip: "Tip box", details: "Expandable section", gallery: "Gallery", media: "Image and text", video: "Video",
  button: "Button", spacer: "Spacer", html: "Custom HTML", calc: "GSM calculator",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const textOf = (html = "") => html.replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** One block's place in the document: what it was loaded as (`data-bid`), its alignment and section start. */
const attrs = (b: EBlock) =>
  ` data-bid="${b.id}"` + (b.align ? ` style="text-align:${b.align}"` : "") + (b.start ? ' data-start="1"' : "");

/** An image's own size, stored with blog images. */
export const imageSize = (src: string) =>
  new Promise<{ width?: number; height?: number }>((done) => {
    const i = new Image();
    i.onload = () => done(i.naturalWidth ? { width: i.naturalWidth, height: i.naturalHeight } : {});
    i.onerror = () => done({});
    i.src = src;
  });

export function figureHtml(b: EBlock) {
  const label = b.caption || b.alt || "Add alternative text";
  return `<figure class="sd-fig" contenteditable="false" data-ref="${b.id}"${b.start ? ' data-start="1"' : ""}><img src="${esc(b.src || "")}" alt=""><figcaption>${esc(label)}</figcaption></figure>`;
}
function chipHtml(b: EBlock) {
  const about =
    b.type === "gallery" ? `${b.images?.length || 0} images`
    : b.type === "video" ? b.url || ""
    : b.type === "button" ? `${textOf(b.html)} → ${b.href || ""}`
    : b.type === "details" ? `${b.summary || ""}: ${textOf(b.html)}`
    : b.type === "spacer" ? `${b.size || 40}px of space`
    : b.type === "html" ? "Code added to the page as written"
    : b.type === "calc" ? "Paper weight calculator"
    : textOf(b.html);
  return `<div class="sd-chip" contenteditable="false" data-ref="${b.id}"><span class="sd-chip-tag">${CHIP_LABEL[b.type] || b.type}</span><span class="sd-chip-text">${esc(about.slice(0, 160))}</span></div>`;
}

/** The blocks as one HTML document. Every block is remembered in `store`, so special ones come back unchanged. */
export function blocksToHtml(blocks: EBlock[], store: Map<string, EBlock>): string {
  return blocks.map((b) => {
    store.set(b.id, b);
    const a = attrs(b);
    switch (b.type) {
      case "paragraph": return `<p${a}>${b.html || "<br>"}</p>`;
      case "heading": return `<h${b.level || 2}${a}>${b.html || "<br>"}</h${b.level || 2}>`;
      case "list": { const t = b.ordered ? "ol" : "ul"; return `<${t}${a}>${(b.items || []).map((i) => `<li>${i || "<br>"}</li>`).join("")}</${t}>`; }
      case "table": return `<table${a}><thead><tr>${(b.head || []).map((c) => `<th>${c || "<br>"}</th>`).join("")}</tr></thead><tbody>${(b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${c || "<br>"}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      case "quote": return `<blockquote${a}${b.cite ? ` data-cite="${esc(b.cite)}"` : ""}>${b.html || "<br>"}</blockquote>`;
      case "separator": return `<hr${a}>`;
      case "image": return figureHtml(b);
      default: return chipHtml(b);
    }
  }).join("") || "<p><br></p>";
}

const inlineOf = (el: Node) => cleanInline(el).replace(/^(\s|<br>)+|(\s|<br>)+$/g, "");
const BLOCK_TAGS = "p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,hr,figure,img";

/**
 * Reads the document back into blocks. `originals` are the blocks it was loaded with: a block whose content is still
 * the same gets its loaded form back, so saving doesn't rewrite text nobody touched.
 */
export function htmlToDocBlocks(root: HTMLElement, store: Map<string, EBlock>, originals: EBlock[], format: Format = "article"): EBlock[] {
  const out = parse(root, store, format);
  // Give unchanged blocks back what they were loaded as. Each loaded block is compared in the form the text box gives
  // it (e.g. a bare & comes back as &amp;), so only real edits count as changes.
  const bySig = new Map<string, EBlock[]>();
  for (const o of originals) if (o.native !== undefined) { const c = canonical(o, format); bySig.set(c, [...(bySig.get(c) || []), o]); }
  return out.map((b) => {
    if (b.native !== undefined) return b;
    const s = signature(b);
    const same = bySig.get(s)?.shift();
    return same ? { ...b, native: same.native, sig: s } : b;
  });
}

const canon = new WeakMap<EBlock, string>();
/** A loaded block's signature after a trip through the text box. */
function canonical(o: EBlock, format: Format) {
  let s = canon.get(o);
  if (s === undefined) {
    const box = document.createElement("div");
    const store = new Map<string, EBlock>();
    box.innerHTML = blocksToHtml([{ ...o, native: undefined, sig: undefined }], store);
    const [b] = parse(box, store, format);
    s = b ? signature(b) : "";
    canon.set(o, s);
  }
  return s;
}

function parse(root: HTMLElement, store: Map<string, EBlock>, format: Format): EBlock[] {
  // Product text is stored as HTML that may not carry rel="nofollow".
  const inline = (el: Node) => { const h = inlineOf(el); return format === "product" ? h.replace(/ rel="nofollow"/g, "") : h; };
  const out: EBlock[] = [];
  const seen = new Set<string>();
  const push = (b: Omit<EBlock, "id">) => out.push({ id: newId(), ...b });
  // A browser copies attributes when it splits a paragraph, so only the first copy of a block keeps its section start.
  const place = (el: HTMLElement) => {
    const bid = el.dataset.bid;
    const first = !!bid && !seen.has(bid);
    if (bid) seen.add(bid);
    const a = el.style.textAlign; // the toolbar changes the style, so it is the one to read
    return { align: a === "center" || a === "right" ? (a as "center" | "right") : undefined, start: first && el.dataset.start === "1" ? true : undefined };
  };
  const visit = (parent: Node) => {
    parent.childNodes.forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const t = (n.textContent || "").trim();
        if (t) push({ type: "paragraph", html: inline(n) });
        return;
      }
      if (!(n instanceof HTMLElement)) return;
      const ref = n.dataset.ref;
      if (ref) {
        const b = store.get(ref);
        if (b && !out.includes(b)) out.push(b);
        return;
      }
      const tag = n.tagName;
      if (/^H[1-6]$/.test(tag)) {
        const p = place(n), html = inline(n);
        if (html) push({ type: "heading", level: Math.min(4, Math.max(2, Number(tag[1]))), html, align: p.align, start: p.start });
      } else if (tag === "UL" || tag === "OL") {
        const p = place(n);
        const items = [...n.querySelectorAll("li")].map((li) => {
          const own = li.cloneNode(true) as HTMLElement;
          own.querySelectorAll("ul,ol").forEach((x) => x.remove());
          return inline(own);
        }).filter(Boolean);
        if (items.length) push({ type: "list", ordered: tag === "OL", items, start: p.start });
      } else if (tag === "TABLE") {
        const p = place(n);
        const rows = [...n.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => inline(c)));
        const cols = Math.max(0, ...rows.map((r) => r.length));
        const full = rows.filter((r) => r.length).map((r) => [...r, ...Array(cols - r.length).fill("")]);
        if (full.length && full.some((r) => r.some(Boolean))) push({ type: "table", head: full[0], rows: full.slice(1), start: p.start });
      } else if (tag === "BLOCKQUOTE") {
        place(n);
        const html = inline(n);
        if (html) push({ type: "quote", html, cite: n.dataset.cite || undefined });
      } else if (tag === "HR") {
        place(n);
        push({ type: "separator" });
      } else if (tag === "IMG") {
        const src = n.getAttribute("src") || "";
        if (/^(\/(?!\/)|https:\/\/)[^\s"<>]+$/.test(src)) push({ type: "image", src, alt: n.getAttribute("alt") || "" });
      } else if (n.querySelector(BLOCK_TAGS)) {
        visit(n); // a wrapper the browser added around several blocks
      } else {
        const p = place(n);
        push({ type: "paragraph", html: inline(n), align: p.align, start: p.start }); // empty ones too: toNative drops new ones
      }
    });
  };
  visit(root);
  return out;
}

// ---- Pasting from Word and Google Docs -----------------------------------------------------------------

const BULLETS = /^[\s ]*[•◦▪▫■□●○·\-–*][\s ]+/;

/**
 * Turns Word's look-alike headings and lists into real ones before the general paste cleaning (RichText htmlToBlocks):
 * Word writes lists as paragraphs with a typed bullet or number, and headings as styled paragraphs.
 */
export function fixWordHtml(html: string): string {
  const t = document.createElement("template");
  t.innerHTML = html.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, "").replace(/<\/?o:p>/gi, "");
  const root = t.content;
  // Headings
  root.querySelectorAll<HTMLElement>("p[class*=MsoTitle], p[class*=MsoHeading], p[class*=MsoSubtitle]").forEach((p) => {
    const level = /MsoHeading(\d)/i.exec(p.className)?.[1];
    const h = document.createElement(/MsoTitle/i.test(p.className) ? "h2" : `h${Math.min(4, Math.max(2, Number(level || 3)))}`);
    h.innerHTML = p.innerHTML;
    p.replaceWith(h);
  });
  // Lists: consecutive list paragraphs become one list
  const items = [...root.querySelectorAll<HTMLElement>("p")].filter((p) => /MsoListParagraph/i.test(p.className) || /mso-list:\s*l\d/i.test(p.getAttribute("style") || ""));
  let list: HTMLElement | null = null;
  for (const p of items) {
    const marker = p.querySelector<HTMLElement>("span[style*='mso-list:Ignore'], span[style*='mso-list: Ignore']");
    const mark = (marker?.textContent || p.textContent || "").trim();
    marker?.remove();
    const ordered = /^\(?[0-9a-zA-Z]{1,3}[.)]/.test(mark) && !/^[•◦▪·o§]/.test(mark);
    if (!list || p.previousElementSibling !== list || (list.tagName === "OL") !== ordered) {
      list = document.createElement(ordered ? "ol" : "ul");
      p.before(list);
    }
    const li = document.createElement("li");
    li.innerHTML = p.innerHTML.replace(/^(\s|&nbsp;)+/, "");
    list.append(li);
    p.remove();
  }
  // Typed bullets left at the start of list items or lines
  root.querySelectorAll("li").forEach((li) => {
    const first = document.createTreeWalker(li, NodeFilter.SHOW_TEXT).nextNode();
    if (first?.textContent) first.textContent = first.textContent.replace(BULLETS, "");
  });
  const box = document.createElement("div");
  box.append(root);
  return box.innerHTML;
}
