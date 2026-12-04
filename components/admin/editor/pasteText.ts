// Cleaning pasted and edited text for the page editor (DocEditor.tsx, docHtml.ts): keeps only bold, italic, links and line breaks.
import { newId, type EBlock } from "@/lib/blocks";
import { escapeHtml, safeHref } from "@/lib/richText";

const DROP = /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|SVG|HEAD|TITLE|META|LINK|NOSCRIPT)$/i;
const BLOCKISH = /^(P|DIV|LI|H[1-6]|SECTION|ARTICLE|BLOCKQUOTE|TR)$/;

/** Reduces any HTML to strong, em, a and br. */
export function cleanInline(root: Node): string {
  const walk = (n: Node, on: string[]): string => {
    if (n.nodeType === Node.TEXT_NODE) return escapeHtml((n.textContent || "").replace(/[​﻿]/g, "").replace(/[\r\n\t]+/g, " "));
    if (!(n instanceof HTMLElement)) return n.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? kids(n, on) : "";
    if (DROP.test(n.tagName)) return "";
    if (n.tagName === "BR") return "<br>";
    const wraps: [string, string][] = [];
    const weight = n.style.fontWeight;
    const bold = weight ? /^(bold|bolder|[6-9]00)$/.test(weight) : /^(B|STRONG)$/.test(n.tagName);
    const italic = n.style.fontStyle ? n.style.fontStyle === "italic" : /^(I|EM)$/.test(n.tagName);
    const href = n.tagName === "A" ? (n.getAttribute("href") || "").trim() : "";
    if (href && safeHref(href) && !on.includes("a")) wraps.push(["a", `<a href="${escapeHtml(href).replace(/"/g, "&quot;")}"${/\bnofollow\b/i.test(n.getAttribute("rel") || "") ? ' rel="nofollow"' : ""}>`]);
    if (bold && !on.includes("strong")) wraps.push(["strong", "<strong>"]);
    if (italic && !on.includes("em")) wraps.push(["em", "<em>"]);
    const inner = kids(n, [...on, ...wraps.map(([t]) => t)]);
    if (!inner) return "";
    return wraps.map(([, open]) => open).join("") + inner + wraps.reverse().map(([t]) => `</${t}>`).join("");
  };
  const kids = (n: Node, on: string[]) => {
    let out = "";
    n.childNodes.forEach((c) => {
      const part = walk(c, on);
      if (part && out && c instanceof HTMLElement && BLOCKISH.test(c.tagName) && !out.endsWith("<br>")) out += "<br>";
      out += part;
    });
    return out;
  };
  return kids(root, []).replace(/(<br>)+$/, "").replace(/<\/(strong|em)><\1>/g, "");
}
const fragment = (html: string) => {
  const t = document.createElement("template");
  t.innerHTML = html;
  return t.content;
};

/** Turns pasted HTML (Word, Google Docs, web pages…) into blocks. */
export function htmlToBlocks(html: string): EBlock[] {
  const out: EBlock[] = [];
  let loose: Node[] = [];
  const add = (b: Omit<EBlock, "id">) => out.push({ id: newId(), ...b });
  const flush = () => {
    if (!loose.length) return;
    const box = document.createDocumentFragment();
    loose.forEach((n) => box.append(n.cloneNode(true)));
    loose = [];
    const text = cleanInline(box).replace(/^(\s|<br>)+|(\s|<br>)+$/g, "");
    if (text.replace(/&nbsp;|\s/g, "")) add({ type: "paragraph", html: text });
  };
  const visit = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) { loose.push(n); return; }
    if (!(n instanceof HTMLElement) || DROP.test(n.tagName)) return;
    const tag = n.tagName;
    const text = () => cleanInline(n).trim();
    if (/^H[1-6]$/.test(tag)) { flush(); if (text()) add({ type: "heading", level: Math.min(4, Math.max(2, Number(tag[1]))), html: text().replace(/<\/?strong>/g, "") }); return; }
    if (tag === "UL" || tag === "OL") {
      flush();
      const items = [...n.querySelectorAll("li")].map((li) => {
        const own = li.cloneNode(true) as HTMLElement;
        own.querySelectorAll("ul,ol").forEach((x) => x.remove());
        return cleanInline(own).trim();
      }).filter(Boolean);
      if (items.length) add({ type: "list", ordered: tag === "OL", items });
      return;
    }
    if (tag === "TABLE") {
      flush();
      const rows = [...n.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => cleanInline(c).trim())).filter((r) => r.length);
      const cols = Math.max(0, ...rows.map((r) => r.length));
      const full = rows.map((r) => [...r, ...Array(cols - r.length).fill("")]);
      if (full.length) add({ type: "table", head: full[0], rows: full.slice(1) });
      return;
    }
    if (tag === "BLOCKQUOTE") { flush(); if (text()) add({ type: "quote", html: text() }); return; }
    if (tag === "HR") { flush(); add({ type: "separator" }); return; }
    if (tag === "IMG") { flush(); const src = n.getAttribute("src") || ""; if (/^https:\/\//.test(src)) add({ type: "image", src, alt: n.getAttribute("alt") || "", width: 780, height: 520 }); return; }
    if (tag === "P" && !n.querySelector("img,table,ul,ol")) { flush(); loose.push(n); flush(); return; }
    if (BLOCKISH.test(tag) || n.querySelector("p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,hr,img")) { if (BLOCKISH.test(tag)) flush(); n.childNodes.forEach(visit); if (BLOCKISH.test(tag)) flush(); return; }
    loose.push(n);
  };
  fragment(html).childNodes.forEach(visit);
  flush();
  return out;
}
/** Plain text: an empty line starts a new block; Markdown headings and lists are recognised. */
export function textToBlocks(text: string): EBlock[] {
  return text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).flatMap((part): EBlock[] => {
    const lines = part.split("\n").filter((l) => l.trim());
    if (!lines.length) return [];
    const h = /^(#{1,6})\s+(.+)$/.exec(lines[0]);
    if (h) return [{ id: newId(), type: "heading", level: Math.min(4, Math.max(2, h[1].length)), html: escapeHtml(h[2]) }, ...(lines.length > 1 ? textToBlocks(lines.slice(1).join("\n")) : [])];
    for (const [re, ordered] of [[/^\s*[-*•]\s+/, false], [/^\s*\d+[.)]\s+/, true]] as const)
      if (lines.every((l) => re.test(l))) return [{ id: newId(), type: "list", ordered, items: lines.map((l) => escapeHtml(l.replace(re, ""))) }];
    return [{ id: newId(), type: "paragraph", html: lines.map(escapeHtml).join("<br>") }];
  });
}
