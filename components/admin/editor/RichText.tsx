"use client";
// Editable text for the block editor. Keeps only bold, italic, links and line breaks.
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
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

// ---- Cursor ----------------------------------------------------------------------------------------

const rangeIn = (el: HTMLElement) => {
  const s = getSelection();
  return s?.rangeCount && el.contains(s.anchorNode) && el.contains(s.focusNode) ? s.getRangeAt(0) : null;
};
const half = (el: HTMLElement, r: Range, after: boolean) => {
  const x = document.createRange();
  x.selectNodeContents(el);
  if (after) x.setStart(r.endContainer, r.endOffset);
  else x.setEnd(r.startContainer, r.startOffset);
  return x;
};
const isEmpty = (r: Range) => !r.toString() && !cleanInline(r.cloneContents());
export function caret(el: HTMLElement) {
  const r = rangeIn(el);
  if (!r) return null;
  const collapsed = r.collapsed, box = r.getClientRects()[0], all = el.getBoundingClientRect();
  const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
  return {
    start: collapsed && isEmpty(half(el, r, false)),
    end: collapsed && isEmpty(half(el, r, true)),
    firstLine: collapsed && (!box || box.top - all.top < line),
    lastLine: collapsed && (!box || all.bottom - box.bottom < line),
  };
}
/** The text before and after the cursor (selected text is left out). */
export function splitHtml(el: HTMLElement): [string, string] | null {
  const r = rangeIn(el);
  return r && [cleanInline(half(el, r, false).cloneContents()), cleanInline(half(el, r, true).cloneContents())];
}
export const textLength = (html: string) => fragment(html).textContent?.length || 0;

/** Puts the cursor at the start, the end, or after a number of characters. */
export function placeCaret(el: HTMLElement, at: "start" | "end" | number) {
  el.focus();
  const r = document.createRange();
  r.selectNodeContents(el);
  if (typeof at === "number") {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = at;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const size = n.textContent!.length;
      if (left <= size) { r.setStart(n, left); break; }
      left -= size;
    }
    r.collapse(true);
  } else {
    // In a list, go inside the first or last item.
    const li = el.matches("ul,ol") && (at === "start" ? el.firstElementChild : el.lastElementChild);
    if (li) r.selectNodeContents(li);
    r.collapse(at === "start");
  }
  const s = getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
}

// ---- The editable element -----------------------------------------------------------------------------

type Props = {
  /** HTML, plain text (`plain`), or the list items as <li>…</li> (tag ul/ol). */
  value: string;
  onChange: (v: string) => void;
  label: string;
  tag?: "p" | "h1" | "h2" | "h3" | "h4" | "ul" | "ol" | "div" | "span";
  className?: string;
  placeholder?: string;
  plain?: boolean;
  style?: React.CSSProperties;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>, el: HTMLElement) => void;
  /** Receives pasted content that is more than one line of text. Return false to paste it as plain text. */
  onPasteBlocks?: (blocks: EBlock[], el: HTMLElement) => boolean;
};

const listHtml = (el: HTMLElement) => {
  const items = [...el.children].filter((c) => c.tagName === "LI").map(cleanInline);
  return (items.length ? items : [cleanInline(el)]).map((i) => `<li>${i}</li>`).join("");
};
export const itemsOf = (value: string) => [...fragment(value).children].map(cleanInline);

export default function RichText({ value, onChange, label, tag = "div", className = "", placeholder, plain, style, onKeyDown, onPasteBlocks }: Props) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef<string | null>(null);
  const drawn = useRef<HTMLElement | null>(null);
  const isList = tag === "ul" || tag === "ol";
  // Only redraw when the value changed somewhere else (undo, merge…), so typing never moves the cursor.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || (drawn.current === el && shown.current === value)) return;
    drawn.current = el; // a new element (the heading level changed) starts empty
    if (plain) el.textContent = value;
    else el.innerHTML = value || (isList ? "<li><br></li>" : "");
    shown.current = value;
  }, [value, plain, isList, tag]);
  const read = () => {
    const el = ref.current!;
    const v = plain ? el.innerText.replace(/ /g, " ").replace(/\n$/, "") : isList ? listHtml(el) : cleanInline(el);
    el.classList.toggle("is-empty", !el.textContent);
    if (v === shown.current) return;
    shown.current = v;
    onChange(v);
  };
  const Tag = tag as "div";
  return (
    <Tag
      key={tag}
      ref={ref as React.RefObject<HTMLDivElement | null>}
      className={`be-text ${className} ${value.replace(/<\/?li>|<br>/g, "") ? "" : "is-empty"}`}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={label}
      data-placeholder={placeholder}
      spellCheck
      style={style}
      onInput={read}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        onKeyDown?.(e, ref.current!);
        if (e.defaultPrevented) return;
        const key = e.key.toLowerCase();
        if (plain && (e.ctrlKey || e.metaKey) && (key === "b" || key === "i" || key === "u")) e.preventDefault();
        else if ((e.ctrlKey || e.metaKey) && key === "u") e.preventDefault();
        else if (e.key === "Enter" && !isList) {
          e.preventDefault();
          if (e.shiftKey || !onPasteBlocks) document.execCommand("insertLineBreak");
        }
      }}
      onPaste={(e) => {
        if (e.defaultPrevented) return;
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain"), html = e.clipboardData.getData("text/html");
        if (plain) { document.execCommand("insertText", false, text); return; }
        const blocks = html ? htmlToBlocks(html) : textToBlocks(text);
        const simple = blocks.length <= 1 && (!blocks[0] || blocks[0].type === "paragraph");
        if (!simple && onPasteBlocks?.(blocks, ref.current!)) return;
        // A web address pasted over selected text becomes a link.
        const link = text.trim();
        if (/^https?:\/\/\S+$/.test(link) && safeHref(link) && !getSelection()?.isCollapsed) { document.execCommand("createLink", false, link); return; }
        if (simple && blocks[0]) document.execCommand("insertHTML", false, blocks[0].html);
        else document.execCommand("insertText", false, text.replace(/\s*\n\s*/g, " "));
      }}
      onDrop={(e) => { if (!e.dataTransfer.types.includes("text/plain") || e.dataTransfer.files.length) e.preventDefault(); }}
      onClick={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}
    />
  );
}
