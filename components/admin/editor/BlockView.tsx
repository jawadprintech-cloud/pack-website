"use client";
// One block in the editor: what you see and type in, its toolbar, and its keyboard behaviour.
import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { videoEmbed } from "@/components/blocks/ExtraBlock";
import { newId, type Align, type EBlock } from "@/lib/blocks";
import { escapeHtml, safeHref } from "@/lib/richText";
import RichText, { caret, itemsOf, splitHtml, textLength } from "./RichText";
import { ITEMS, findItems, iconOf, labelOf, transform, transforms } from "./registry";
import { Icon, Menu } from "./Shell";

export type At = "start" | "end" | number;
export type Focus = { id: string; at?: At };
export type Ops = {
  update: (id: string, patch: Partial<EBlock>, key?: string) => void;
  replace: (ids: string[], blocks: EBlock[], focus?: Focus) => void;
  /** Adds blocks after a block; null adds them at the top. */
  insertAfter: (id: string | null, blocks: EBlock[], focus?: Focus) => void;
  remove: (ids: string[]) => void;
  move: (ids: string[], by: -1 | 1) => void;
  duplicate: (ids: string[]) => void;
  select: (id: string) => void;
  selectTo: (id: string) => void;
  selectAll: () => void;
  focus: (f: Focus) => void;
  near: (id: string, by: -1 | 1) => EBlock | undefined;
  dragStart: (e: React.DragEvent, ids: string[]) => void;
  pick: (cb: (url: string) => void) => void;
  upload: (files: File[]) => Promise<string[]>;
};

export const para = (html = ""): EBlock => ({ id: newId(), type: "paragraph", html });
export const textOf = (html = "") => {
  const t = document.createElement("template");
  t.innerHTML = html.replace(/<br>/g, " ");
  return (t.content.textContent || "").replace(/ /g, " ");
};
/** An image's real size, which the site needs to reserve space for it. */
export const imageSize = (src: string) =>
  new Promise<{ width?: number; height?: number }>((done) => {
    const i = new Image();
    i.onload = () => done(i.naturalWidth ? { width: i.naturalWidth, height: i.naturalHeight } : {});
    i.onerror = () => done({});
    i.src = src;
  });
export const setImage = async (ops: Ops, b: EBlock, src: string) => ops.update(b.id, b.type === "image" ? { src, width: undefined, height: undefined, ...(await imageSize(src)) } : { src });

// ---- Keyboard ------------------------------------------------------------------------------------------

const joins = (b?: EBlock) => b?.type === "paragraph" || b?.type === "heading";

/** Arrow keys, Backspace, Delete and Ctrl+A, for every block with text. Returns true when the key was used. */
function moveKeys(e: KeyboardEvent<HTMLElement>, el: HTMLElement, b: EBlock, ops: Ops) {
  const c = caret(el);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
    const picked = getSelection()?.toString().trim() ?? "";
    if (picked.length >= (el.innerText || "").trim().length) { e.preventDefault(); ops.selectAll(); return true; }
    return false;
  }
  if (!c || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
  const go = (by: -1 | 1, at: At) => {
    const n = ops.near(b.id, by);
    if (!n) return false;
    e.preventDefault();
    ops.focus({ id: n.id, at });
    return true;
  };
  if (e.key === "ArrowUp" && c.firstLine) return go(-1, "end");
  if (e.key === "ArrowDown" && c.lastLine) return go(1, "start");
  if (e.key === "ArrowLeft" && c.start) return go(-1, "end");
  if (e.key === "ArrowRight" && c.end) return go(1, "start");
  return false;
}

function textKeys(e: KeyboardEvent<HTMLElement>, el: HTMLElement, b: EBlock, ops: Ops) {
  const c = caret(el);
  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    if (b.type === "paragraph" && /^-{3,}$/.test(el.textContent || "")) {
      const next = para();
      return ops.replace([b.id], [{ id: newId(), type: "separator", start: b.start }, next], { id: next.id, at: "start" });
    }
    const [before, after] = splitHtml(el) || [b.html || "", ""];
    if (!before && after) return ops.replace([b.id], [para(), b], { id: b.id, at: "start" });
    const next = para(after);
    return ops.replace([b.id], [{ ...b, html: before }, next], { id: next.id, at: "start" });
  }
  if (e.key === " " && c) {
    // Markdown shortcuts at the start of a paragraph
    const [before, after] = splitHtml(el) || ["", ""];
    const mark = before.replace("&gt;", ">");
    const to = b.type !== "paragraph" ? null
      : /^#{1,4}$/.test(mark) ? { type: "heading" as const, level: Math.max(2, mark.length), html: after }
      : /^[-*]$/.test(mark) ? { type: "list" as const, items: [after], html: undefined }
      : /^1[.)]$/.test(mark) ? { type: "list" as const, ordered: true, items: [after], html: undefined }
      : mark === ">" ? { type: "quote" as const, html: after } : null;
    if (to) { e.preventDefault(); return ops.replace([b.id], [{ ...b, ...to }], { id: b.id, at: "start" }); }
  }
  if (e.key === "Backspace" && c?.start) {
    e.preventDefault();
    if (b.type === "heading") return ops.replace([b.id], [{ ...b, type: "paragraph", level: undefined }], { id: b.id, at: "start" });
    const prev = ops.near(b.id, -1), html = b.html || "";
    if (prev && joins(prev)) return ops.replace([prev.id, b.id], [{ ...prev, html: (prev.html || "") + html }], { id: prev.id, at: textLength(prev.html || "") });
    if (prev?.type === "list") {
      const items = prev.items?.length ? prev.items : [""];
      return ops.replace([prev.id, b.id], [{ ...prev, items: [...items.slice(0, -1), items[items.length - 1] + html] }], { id: prev.id, at: textLength(items.join("")) });
    }
    if (prev && !html) return ops.replace([b.id], [], { id: prev.id, at: "end" });
    if (prev) return ops.select(prev.id);
    const next = ops.near(b.id, 1);
    if (!html && next) ops.replace([b.id], [], { id: next.id, at: "start" });
    return;
  }
  if (e.key === "Delete" && c?.end) {
    const next = ops.near(b.id, 1);
    if (!next || !joins(next)) return;
    e.preventDefault();
    return ops.replace([b.id, next.id], [{ ...b, html: (b.html || "") + (next.html || "") }], { id: b.id, at: textLength(b.html || "") });
  }
  moveKeys(e, el, b, ops);
}

/** Quote, tip and similar: Enter at the end leaves the block, elsewhere it adds a line. */
function boxKeys(e: KeyboardEvent<HTMLElement>, el: HTMLElement, b: EBlock, ops: Ops) {
  const c = caret(el);
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (!c?.end) { document.execCommand("insertLineBreak"); return; }
    const next = para();
    return ops.insertAfter(b.id, [next], { id: next.id, at: "start" });
  }
  if (e.key === "Backspace" && c?.start && (b.type === "quote" || b.type === "tip")) {
    e.preventDefault();
    return ops.replace([b.id], transform(b, "paragraph"), { id: b.id, at: "start" });
  }
  moveKeys(e, el, b, ops);
}

function listKeys(e: KeyboardEvent<HTMLElement>, el: HTMLElement, b: EBlock, ops: Ops) {
  const node = getSelection()?.anchorNode;
  const li = (node instanceof Element ? node : node?.parentElement)?.closest("li");
  const c = caret(el);
  const items = b.items || [];
  if (li && e.key === "Enter" && !e.shiftKey && !li.textContent && li === el.lastElementChild) {
    e.preventDefault();
    const next = para();
    const left = items.slice(0, -1);
    return ops.replace([b.id], left.length ? [{ ...b, items: left }, next] : [{ ...next, start: b.start }], { id: next.id, at: "start" });
  }
  if (li && e.key === "Backspace" && li === el.firstElementChild && c?.start) {
    e.preventDefault();
    const first = { ...para(items[0] || ""), start: b.start };
    return ops.replace([b.id], items.length > 1 ? [first, { ...b, items: items.slice(1), start: undefined }] : [first], { id: first.id, at: "start" });
  }
  if (e.key === "Tab") { e.preventDefault(); return; }
  if ((e.key === "ArrowLeft" && li !== el.firstElementChild) || (e.key === "ArrowRight" && li !== el.lastElementChild)) return;
  moveKeys(e, el, b, ops);
}

// ---- Toolbar ---------------------------------------------------------------------------------------------

const hold = (e: React.MouseEvent) => e.preventDefault(); // keeps the text selection while a button is clicked
const Tool = ({ icon, label, on, text, ...rest }: { icon?: string; label: string; on?: boolean; text?: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={"be-ib" + (on ? " on" : "")} aria-label={label} title={label} aria-pressed={on} onMouseDown={hold} {...rest}>{icon ? <Icon id={icon} size={20} /> : text}</button>
);

function FormatTools({ links }: { links: string[] }) {
  const [on, setOn] = useState({ bold: false, italic: false, link: false });
  const [editing, setEditing] = useState<{ range: Range; href: string; had: boolean } | null>(null);
  const anchor = () => {
    const n = getSelection()?.anchorNode;
    return (n instanceof Element ? n : n?.parentElement)?.closest<HTMLAnchorElement>(".be-text a") || null;
  };
  useEffect(() => {
    const look = () => {
      const n = getSelection()?.anchorNode;
      if (!(n instanceof Element ? n : n?.parentElement)?.closest(".be-text")) return;
      setOn({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), link: !!anchor() });
    };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, []);
  const open = () => {
    const s = getSelection();
    if (!s?.rangeCount || !(s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement)?.closest(".be-text")) return;
    const a = anchor();
    const range = s.getRangeAt(0).cloneRange();
    if (a) range.selectNodeContents(a);
    setEditing({ range, href: a?.getAttribute("href") || "", had: !!a });
  };
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); } };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const restore = () => {
    const n = editing!.range.startContainer;
    (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>(".be-text")?.focus();
    const s = getSelection()!;
    s.removeAllRanges();
    s.addRange(editing!.range);
  };
  const apply = () => {
    let href = editing!.href.trim();
    if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(href)) href = "https://" + href;
    if (!safeHref(href)) return;
    restore();
    if (editing!.range.collapsed) document.execCommand("insertHTML", false, `<a href="${escapeHtml(href).replace(/"/g, "&quot;")}">${escapeHtml(href)}</a>`);
    else document.execCommand("createLink", false, href);
    setEditing(null);
  };
  return (
    <div className="be-group">
      <Tool label="Bold (Ctrl+B)" text={<b>B</b>} on={on.bold} onClick={() => document.execCommand("bold")} />
      <Tool label="Italic (Ctrl+I)" text={<i>I</i>} on={on.italic} onClick={() => document.execCommand("italic")} />
      <Tool label="Link (Ctrl+K)" icon="link" on={on.link} onClick={() => (editing ? setEditing(null) : open())} />
      {editing && (
        <div className="be-link" data-own-undo onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); apply(); }
          if (e.key === "Escape") { e.stopPropagation(); restore(); setEditing(null); }
        }}>
          <input autoFocus aria-label="Link address" list="be-links" placeholder="Paste a link or choose a page" value={editing.href} onChange={(e) => setEditing({ ...editing, href: e.target.value })} />
          <datalist id="be-links">{links.map((l) => <option key={l} value={l} />)}</datalist>
          <button type="button" className="be-ok" onClick={apply}>Apply</button>
          {editing.had && <button type="button" className="be-txt" onClick={() => { restore(); document.execCommand("unlink"); setEditing(null); }}>Remove</button>}
          {editing.href && !safeHref(editing.href.trim()) && !/^[\w-]+(\.[\w-]+)+/.test(editing.href) && <small>Start with / for a page on this site, or https://</small>}
        </div>
      )}
    </div>
  );
}

type Cell = { r: number; c: number };
function TableTools({ b, ops, cell }: { b: EBlock; ops: Ops; cell: Cell }) {
  const head = b.head || [], rows = b.rows || [];
  const col = Math.min(cell.c, head.length - 1), row = Math.min(cell.r, rows.length - 1);
  const addCol = (at: number) => { const put = (x: string[]) => [...x.slice(0, at), "", ...x.slice(at)]; ops.update(b.id, { head: put(head), rows: rows.map(put) }); };
  const addRow = (at: number) => ops.update(b.id, { rows: [...rows.slice(0, at), head.map(() => ""), ...rows.slice(at)] });
  const choices: [string, () => void, boolean?][] = [
    ["Insert row before", () => addRow(Math.max(0, row))], ["Insert row after", () => addRow(row + 1)],
    ["Delete row", () => ops.update(b.id, { rows: rows.filter((_, i) => i !== row) }), cell.r < 0 || rows.length < 2],
    ["Insert column before", () => addCol(col)], ["Insert column after", () => addCol(col + 1)],
    ["Delete column", () => ops.update(b.id, { head: head.filter((_, i) => i !== col), rows: rows.map((r) => r.filter((_, i) => i !== col)) }), head.length < 2],
  ];
  return <Menu label="Edit table" icon="table">{(close) => choices.map(([t, run, off]) => <button key={t} type="button" disabled={off} onClick={() => { run(); close(); }}>{t}</button>)}</Menu>;
}

function Toolbar({ b, ops, links, cell }: { b: EBlock; ops: Ops; links: string[]; cell: Cell }) {
  const into = transforms(b);
  const rich = ["paragraph", "heading", "list", "quote", "tip", "details", "media", "table"].includes(b.type);
  const aligns: (Align | undefined)[] = [undefined, "center", "right"];
  return (
    <div className="be-bar" role="toolbar" aria-label={`${labelOf(b)} tools`} contentEditable={false}>
      <div className="be-group">
        <Menu label={into.length ? `${labelOf(b)}: change type` : labelOf(b)} icon={iconOf(b)} keepSelection>
          {(close) => (
            <>
              <small>{into.length ? "Transform to" : labelOf(b)}</small>
              {into.map((k) => { const it = ITEMS.find((i) => i.key === k)!; return <button key={k} type="button" onClick={() => { const next = transform(b, k); ops.replace([b.id], next, { id: next[0].id, at: "end" }); close(); }}><Icon id={it.icon} size={18} />{it.name}</button>; })}
            </>
          )}
        </Menu>
        <span className="be-ib be-drag" draggable title="Drag to move" aria-hidden="true" onDragStart={(e) => ops.dragStart(e, [b.id])}><Icon id="drag" size={20} /></span>
        <div className="be-updown">
          <Tool icon="up" label="Move up" onClick={() => ops.move([b.id], -1)} />
          <Tool icon="down" label="Move down" onClick={() => ops.move([b.id], 1)} />
        </div>
      </div>
      {b.type === "heading" && (
        <div className="be-group">
          <Menu label="Heading level" text={`H${b.level}`} keepSelection>{(close) => [2, 3, 4].map((level) => <button key={level} type="button" aria-pressed={b.level === level} onClick={() => { ops.update(b.id, { level }); close(); }}>Heading {level}</button>)}</Menu>
        </div>
      )}
      {["paragraph", "heading", "button"].includes(b.type) && (
        <div className="be-group">
          <Menu label="Align" icon={b.align || "left"} keepSelection>
            {(close) => aligns.map((a) => <button key={a || "left"} type="button" aria-pressed={b.align === a} onClick={() => { ops.update(b.id, { align: a }); close(); }}><Icon id={a || "left"} size={18} />Align {a || "left"}</button>)}
          </Menu>
        </div>
      )}
      {b.type === "list" && (
        <div className="be-group">
          <Tool icon="list" label="Bulleted" on={!b.ordered} onClick={() => ops.update(b.id, { ordered: false })} />
          <Tool icon="numbered" label="Numbered" on={!!b.ordered} onClick={() => ops.update(b.id, { ordered: true })} />
        </div>
      )}
      {b.type === "table" && <div className="be-group"><TableTools b={b} ops={ops} cell={cell} /></div>}
      {b.type === "media" && (
        <div className="be-group">
          <Tool label="Image on the left" icon="media" on={!b.right} onClick={() => ops.update(b.id, { right: undefined })} />
          <Tool label="Image on the right" text="⇄" on={!!b.right} onClick={() => ops.update(b.id, { right: true })} />
        </div>
      )}
      {(b.type === "image" || b.type === "media") && b.src && <div className="be-group"><Tool label="Replace image" text="Replace" onClick={() => ops.pick((u) => setImage(ops, b, u))} /></div>}
      {b.type === "gallery" && <div className="be-group"><Tool label="Add an image" text="Add" onClick={() => ops.pick((src) => ops.update(b.id, { images: [...(b.images || []), { src, alt: "" }] }))} /></div>}
      {rich && <FormatTools links={links} />}
      <div className="be-group">
        <Menu label="More options" icon="more" className="be-menu-end">
          {(close) => {
            const run = (fn: () => void) => () => { close(); fn(); };
            const add = (after: string | null) => { const p = para(); ops.insertAfter(after, [p], { id: p.id, at: "start" }); };
            return (
              <>
                <button type="button" onClick={run(() => ops.duplicate([b.id]))}>Duplicate<kbd>Ctrl+Shift+D</kbd></button>
                <button type="button" onClick={run(() => add(ops.near(b.id, -1)?.id ?? null))}>Add before</button>
                <button type="button" onClick={run(() => add(b.id))}>Add after</button>
                <button type="button" className="danger" onClick={run(() => ops.remove([b.id]))}>Delete<kbd>Shift+Alt+Z</kbd></button>
              </>
            );
          }}
        </Menu>
      </div>
    </div>
  );
}

// ---- Block contents ------------------------------------------------------------------------------------------

function Placeholder({ b, ops, multiple, onUrls }: { b: EBlock; ops: Ops; multiple?: boolean; onUrls: (urls: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const send = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const urls = await ops.upload(files);
    setBusy(false);
    if (urls.length) onUrls(urls);
  };
  return (
    <div className="be-empty">
      <strong><Icon id={iconOf(b)} /> {labelOf(b)}</strong>
      <p>Upload {multiple ? "images" : "an image"}, choose one from your media library, or drag one here.</p>
      <div>
        <label className="be-ok">{busy ? "Uploading…" : "Upload"}<input className="ad-sr" type="file" accept="image/*" multiple={multiple} disabled={busy} onChange={(e) => { send([...(e.target.files || [])]); e.target.value = ""; }} /></label>
        <button type="button" className="be-line" onClick={() => ops.pick((u) => onUrls([u]))}>Media library</button>
        {!multiple && <button type="button" className="be-line" onClick={() => setUrl(url === null ? "" : null)}>Insert from URL</button>}
      </div>
      {url !== null && (
        <form data-own-undo onSubmit={(e) => { e.preventDefault(); if (/^(\/|https:\/\/)\S+$/.test(url.trim())) onUrls([url.trim()]); }}>
          <input autoFocus aria-label="Image address" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /><button className="be-ok">Apply</button>
        </form>
      )}
    </div>
  );
}

function Paragraph({ b, ops }: { b: EBlock; ops: Ops }) {
  const [pickAt, setPickAt] = useState(0);
  const [hidden, setHidden] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const text = textOf(b.html);
  const q = /^\/([\w &]*)$/.exec(text)?.[1];
  const found = q === undefined || hidden === text ? [] : findItems(q);
  const at = Math.min(pickAt, Math.max(0, found.length - 1));
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: "nearest" }); }, [at]);
  useEffect(() => { setPickAt(0); }, [q]);
  const choose = (i: number) => { const next = { ...found[i].make(), start: b.start }; ops.replace([b.id], [next], { id: next.id, at: "start" }); };
  return (
    <>
      <RichText
        tag="p" label="Paragraph" value={b.html || ""} style={{ textAlign: b.align }}
        placeholder="Type / to choose a block"
        onChange={(html) => ops.update(b.id, { html }, "text")}
        onPasteBlocks={(blocks, el) => pasteInto(b, blocks, el, ops)}
        onKeyDown={(e, el) => {
          if (found.length) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setPickAt((at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); return; }
            if (e.key === "Enter") { e.preventDefault(); choose(at); return; }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setHidden(text); return; }
          }
          textKeys(e, el, b, ops);
        }}
      />
      {found.length > 0 && (
        <div className="be-slash" ref={list} role="listbox" aria-label="Choose a block" contentEditable={false}>
          {found.map((it, i) => <button key={it.key} type="button" role="option" aria-selected={i === at} onMouseDown={hold} onMouseEnter={() => setPickAt(i)} onClick={() => choose(i)}><Icon id={it.icon} size={20} />{it.name}</button>)}
        </div>
      )}
    </>
  );
}
/** Puts pasted blocks where the cursor is, splitting the text around it. */
function pasteInto(b: EBlock, blocks: EBlock[], el: HTMLElement, ops: Ops) {
  if (!blocks.length) return false;
  const [before, after] = splitHtml(el) || [b.html || "", ""];
  const all = [...(before ? [{ ...b, html: before }] : []), ...blocks, ...(after ? [para(after)] : [])];
  if (!before && b.start) all[0] = { ...all[0], start: true };
  ops.replace([b.id], all, { id: blocks[blocks.length - 1].id, at: "end" });
  return true;
}

function Inner({ b, ops, selected, onCell }: { b: EBlock; ops: Ops; selected: boolean; onCell: (c: Cell) => void }) {
  const text = (html: string) => ops.update(b.id, { html }, "text");
  const box = (e: KeyboardEvent<HTMLElement>, el: HTMLElement) => boxKeys(e, el, b, ops);
  switch (b.type) {
    case "paragraph": return <Paragraph b={b} ops={ops} />;
    case "heading":
      return <RichText tag={`h${b.level || 2}` as "h2"} label={`Heading ${b.level}`} value={b.html || ""} placeholder="Heading" style={{ textAlign: b.align }} onChange={text} onPasteBlocks={(blocks, el) => pasteInto(b, blocks, el, ops)} onKeyDown={(e, el) => textKeys(e, el, b, ops)} />;
    case "list":
      return <RichText tag={b.ordered ? "ol" : "ul"} label={labelOf(b)} value={(b.items || []).map((i) => `<li>${i}</li>`).join("")} onChange={(v) => ops.update(b.id, { items: itemsOf(v) }, "text")} onKeyDown={(e, el) => listKeys(e, el, b, ops)}
        onPasteBlocks={(blocks) => {
          if (blocks.length !== 1 || blocks[0].type !== "list") { ops.insertAfter(b.id, blocks, { id: blocks[blocks.length - 1].id, at: "end" }); return true; }
          ops.replace([b.id], [{ ...b, items: [...(b.items || []).filter((i) => i), ...blocks[0].items!] }], { id: b.id, at: "end" });
          return true;
        }} />;
    case "quote":
      return (
        <blockquote className="be-quote">
          <RichText label="Quote" value={b.html || ""} placeholder="Add a quote" onChange={text} onKeyDown={box} />
          {(selected || b.cite) && <RichText plain className="be-cite" label="Citation" value={b.cite || ""} placeholder="Add citation" onChange={(cite) => ops.update(b.id, { cite }, "cite")} onKeyDown={box} />}
        </blockquote>
      );
    case "tip": return <RichText className="be-tip" label="Tip" value={b.html || ""} placeholder="Write a tip" onChange={text} onKeyDown={box} />;
    case "details":
      return (
        <div className="be-details">
          <RichText plain className="be-summary" label="Summary" value={b.summary || ""} placeholder="Write a title or question" onChange={(summary) => ops.update(b.id, { summary }, "summary")} onKeyDown={(e, el) => moveKeys(e, el, b, ops)} />
          <RichText label="Hidden text" value={b.html || ""} placeholder="Text that appears when it is opened" onChange={text} onKeyDown={box} />
        </div>
      );
    case "table": {
      const head = b.head || [], rows = b.rows || [];
      const cell = (r: number, c: number, v: string) =>
        <RichText label={r < 0 ? `Column ${c + 1} heading` : `Row ${r + 1}, column ${c + 1}`} value={v} placeholder={r < 0 ? "Heading" : ""}
          onChange={(x) => (r < 0 ? ops.update(b.id, { head: head.map((y, j) => (j === c ? x : y)) }, `h${c}`) : ops.update(b.id, { rows: rows.map((y, i) => (i === r ? y.map((z, j) => (j === c ? x : z)) : y)) }, `${r}:${c}`))} />;
      return (
        <div className="be-tablewrap">
          <table>
            <thead><tr>{head.map((v, c) => <th key={c} onFocus={() => onCell({ r: -1, c })}>{cell(-1, c, v)}</th>)}</tr></thead>
            <tbody>{rows.map((row, r) => <tr key={r}>{row.map((v, c) => <td key={c} onFocus={() => onCell({ r, c })}>{cell(r, c, v)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    case "image":
      if (!b.src) return <Placeholder b={b} ops={ops} onUrls={([u]) => setImage(ops, b, u)} />;
      return (
        <figure className="be-figure">
          <img src={b.src} alt={b.alt} draggable={false} />
          {(selected || b.caption) && <RichText plain className="be-caption" label="Caption" value={b.caption || ""} placeholder="Add caption" onChange={(caption) => ops.update(b.id, { caption }, "caption")} onKeyDown={box} />}
        </figure>
      );
    case "gallery": {
      const images = b.images || [];
      const add = (urls: string[]) => ops.update(b.id, { images: [...images, ...urls.map((src) => ({ src, alt: "" }))] });
      if (!images.length) return <Placeholder b={b} ops={ops} multiple onUrls={add} />;
      return (
        <div className="be-gallery" style={{ gridTemplateColumns: `repeat(${b.columns || 3}, minmax(0, 1fr))` }}>
          {images.map((im, i) => (
            <div key={i}>
              <img src={im.src} alt={im.alt} draggable={false} />
              {selected && <button type="button" className="be-x" aria-label={`Remove image ${i + 1}`} onClick={() => ops.update(b.id, { images: images.filter((_, j) => j !== i) })}><Icon id="close" size={16} /></button>}
            </div>
          ))}
        </div>
      );
    }
    case "media":
      return (
        <div className={"be-media" + (b.right ? " right" : "")}>
          {b.src ? <img src={b.src} alt={b.alt} draggable={false} /> : <Placeholder b={b} ops={ops} onUrls={([u]) => setImage(ops, b, u)} />}
          <RichText label="Text next to the image" value={b.html || ""} placeholder="Write your text" onChange={text} onKeyDown={box} />
        </div>
      );
    case "video": {
      const embed = b.url ? videoEmbed(b.url) : null;
      return (
        <figure className="be-figure">
          {!b.url || selected ? (
            <div className="be-empty small" data-own-undo>
              <strong><Icon id="video" /> Video</strong>
              <input aria-label="Video address" placeholder="Paste a YouTube or Vimeo link, or an .mp4 address" value={b.url || ""} onChange={(e) => ops.update(b.id, { url: e.target.value.trim() }, "url")} />
            </div>
          ) : null}
          {b.url && (embed || /\.(mp4|webm)$/i.test(b.url)) && <div className="be-video">{embed ? <iframe src={embed} title="Video preview" tabIndex={-1} /> : <video src={b.url} />}</div>}
          {b.url && !embed && !/\.(mp4|webm)$/i.test(b.url) && <p className="be-warn">This link does not look like a YouTube, Vimeo, .mp4 or .webm video.</p>}
        </figure>
      );
    }
    case "button":
      return (
        <div style={{ textAlign: b.align }}>
          <RichText plain tag="span" className={"be-button" + (b.outline ? " outline" : "")} label="Button text" value={textOf(b.html)} placeholder="Add text" onChange={(v) => ops.update(b.id, { html: escapeHtml(v) }, "text")} onKeyDown={box} />
          {selected && (
            <div className="be-inline" data-own-undo>
              <Icon id="link" size={18} /><input aria-label="Button link" list="be-all-links" value={b.href || ""} placeholder="/get-a-quote/ or https://" onChange={(e) => ops.update(b.id, { href: e.target.value }, "href")} />
              {!safeHref(b.href || "") && <small>Start with / or https://</small>}
            </div>
          )}
        </div>
      );
    case "separator": return <hr className="be-hr" />;
    case "spacer": return <div className="be-spacer" style={{ height: b.size || 40 }}>{selected && <span>{b.size || 40}px</span>}</div>;
    case "html":
      return <textarea className="be-code" data-own-undo aria-label="HTML code" spellCheck={false} rows={Math.min(20, Math.max(4, (b.code || "").split("\n").length + 1))} placeholder="Write HTML…" value={b.code || ""} onChange={(e) => ops.update(b.id, { code: e.target.value }, "code")} />;
    case "calc": return <div className="be-empty small"><strong><Icon id="calc" /> Paper weight calculator</strong><p>The calculator appears here on the page. You can move or delete it.</p></div>;
  }
}

type ViewProps = { b: EBlock; ops: Ops; links: string[]; selected: boolean; multi: boolean; drop: "" | "before" | "after"; onInsert: (afterId: string) => void };
function BlockView({ b, ops, links, selected, multi, drop, onInsert }: ViewProps) {
  const [cell, setCell] = useState<Cell>({ r: 0, c: 0 });
  const only = selected && !multi;
  return (
    <div
      className={`be-block bt-${b.type}${only ? " selected" : ""}${selected && multi ? " multi" : ""}${drop ? " drop-" + drop : ""}${b.start ? " starts" : ""}`}
      data-block={b.id} tabIndex={-1} role="group" aria-label={`Block: ${labelOf(b)}`}
      onMouseDownCapture={(e) => { if (e.shiftKey && !selected && !(e.target as HTMLElement).closest(".be-bar")) { e.preventDefault(); e.stopPropagation(); ops.selectTo(b.id); } }}
      onFocus={() => { if (!only) ops.select(b.id); }}
      onKeyDown={(e) => {
        const own = e.target === e.currentTarget;
        const inField = (e.target as HTMLElement).matches("input, textarea, select");
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "d") { e.preventDefault(); ops.duplicate([b.id]); }
        else if (e.shiftKey && e.altKey && !e.ctrlKey && e.code === "KeyZ") { e.preventDefault(); ops.remove([b.id]); }
        else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.altKey && (e.code === "KeyT" || e.code === "KeyY")) { e.preventDefault(); ops.move([b.id], e.code === "KeyT" ? -1 : 1); }
        else if (e.key === "Escape" && !own && !inField) { e.preventDefault(); e.currentTarget.focus(); }
        else if (own && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); ops.remove([b.id]); }
          else if (e.key === "Enter") { e.preventDefault(); const p = para(); ops.insertAfter(b.id, [p], { id: p.id, at: "start" }); }
          else if (e.key === "ArrowUp" || e.key === "ArrowDown") { const n = ops.near(b.id, e.key === "ArrowUp" ? -1 : 1); if (n) { e.preventDefault(); ops.focus({ id: n.id, at: e.key === "ArrowUp" ? "end" : "start" }); } }
        } else if (own && (e.ctrlKey || e.metaKey) && key === "a") { e.preventDefault(); ops.selectAll(); }
      }}
    >
      {only && <Toolbar b={b} ops={ops} links={links} cell={cell} />}
      <Inner b={b} ops={ops} selected={only} onCell={setCell} />
      <div className="be-between" contentEditable={false}><button type="button" aria-label="Add a block here" title="Add a block here" onMouseDown={hold} onClick={() => onInsert(b.id)}><Icon id="plus" size={18} /></button></div>
    </div>
  );
}
export default memo(BlockView);
