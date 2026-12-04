"use client";
// The text box of the page editor (StudioEditor.tsx): one document with a toolbar, like a word processor.
// Content is read back into blocks (docHtml.ts) as it changes; blocks it can't edit as text show as labelled boxes.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { newId, type EBlock, type Format } from "@/lib/blocks";
import { safeHref } from "@/lib/richText";
import { ImageInput, Modal, useApp } from "../Dashboard";
import { blocksToHtml, CHIP_LABEL, figureHtml, fixWordHtml, htmlToDocBlocks, imageSize } from "./docHtml";
import { htmlToBlocks, textToBlocks } from "./pasteText";

export type DocHandle = { read: () => EBlock[] };
type Props = { format: Format; blocks: EBlock[]; links: string[]; onChange: (blocks: EBlock[]) => void };
type State = { bold: boolean; italic: boolean; block: string; list: string; link: boolean; table: boolean; align: string };
type LinkForm = { url: string; nofollow: boolean; newText: string; anchor: HTMLAnchorElement | null; range: Range | null };

const BLOCK_NAMES: [string, string][] = [["p", "Paragraph"], ["h2", "Heading 2"], ["h3", "Heading 3"], ["h4", "Heading 4"], ["blockquote", "Quote"]];
const IMAGE_SRC = /^(\/(?!\/)|https:\/\/)[^\s"<>]+$/;
const WORD = /urn:schemas-microsoft-com|class="?Mso|docs-internal-guid|<o:p>/i;

const DocEditor = forwardRef<DocHandle, Props>(function DocEditor({ format, blocks, links, onChange }, ref) {
  const { pick, toast } = useApp();
  const root = useRef<HTMLDivElement>(null);
  const store = useRef(new Map<string, EBlock>());
  const originals = useRef(blocks);
  const hist = useRef({ undo: [] as string[], redo: [] as string[], last: "" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastRange = useRef<Range | null>(null);
  const [state, setState] = useState<State>({ bold: false, italic: false, block: "p", list: "", link: false, table: false, align: "" });
  const [picked, setPicked] = useState<HTMLElement | null>(null);
  const [link, setLink] = useState<LinkForm | null>(null);
  const [image, setImage] = useState<{ b: EBlock; el: HTMLElement | null } | null>(null);
  const [words, setWords] = useState(0);

  const read = useCallback(() => (root.current ? htmlToDocBlocks(root.current, store.current, originals.current, format) : originals.current), [format]);
  const emit = useCallback(() => {
    onChange(read());
    setWords((root.current?.innerText.match(/\S+/g) || []).length);
  }, [onChange, read]);
  useImperativeHandle(ref, () => ({ read }), [read]);

  // The document is written once; after that the browser owns it.
  useLayoutEffect(() => {
    const el = root.current!;
    el.innerHTML = blocksToHtml(blocks, store.current);
    hist.current = { undo: [], redo: [], last: el.innerHTML };
    setWords((el.innerText.match(/\S+/g) || []).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- History: snapshots of the document, taken after a pause in typing and around every toolbar change.
  const commit = useCallback(() => {
    clearTimeout(timer.current);
    const h = hist.current, now = root.current!.innerHTML;
    if (now === h.last) return;
    h.undo.push(h.last);
    if (h.undo.length > 200) h.undo.shift();
    h.redo = [];
    h.last = now;
  }, []);
  const changed = useCallback(() => { commit(); emit(); }, [commit, emit]);
  const onInput = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(changed, 350);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const step = (back: boolean) => {
    commit();
    const h = hist.current;
    const from = back ? h.undo : h.redo, to = back ? h.redo : h.undo;
    const html = from.pop();
    if (html === undefined) return;
    to.push(h.last);
    h.last = html;
    root.current!.innerHTML = html;
    setPicked(null);
    placeEnd(root.current!);
    emit();
  };

  // ---- Where the cursor is
  const top = (n: Node | null | undefined): HTMLElement | null => {
    const r = root.current!;
    while (n && n.parentNode !== r) n = n.parentNode;
    return n instanceof HTMLElement ? n : null;
  };
  const inside = (n: Node | null) => !!n && !!root.current?.contains(n);
  useEffect(() => {
    const onSel = () => {
      const s = getSelection();
      if (!s?.rangeCount || !inside(s.anchorNode)) return;
      lastRange.current = s.getRangeAt(0).cloneRange();
      const at = s.anchorNode instanceof HTMLElement ? s.anchorNode : s.anchorNode?.parentElement;
      const block = top(s.anchorNode);
      const tag = block?.tagName.toLowerCase() || "p";
      setState({
        bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"),
        block: ["h2", "h3", "h4", "blockquote"].includes(tag) ? tag : /^h[1-6]$/.test(tag) ? "h4" : "p",
        list: tag === "ul" || tag === "ol" ? tag : "", link: !!at?.closest("a"), table: tag === "table",
        align: block?.style.textAlign || "",
      });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);
  const restore = () => {
    root.current!.focus({ preventScroll: true });
    const r = lastRange.current;
    if (r && inside(r.startContainer)) { const s = getSelection()!; s.removeAllRanges(); s.addRange(r); }
  };
  const run = (cmd: string, value?: string) => {
    restore();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("defaultParagraphSeparator", false, "p");
    document.execCommand(cmd, false, value);
    changed();
  };

  // ---- Putting a whole block in: after the block the cursor is in, or in place of an empty paragraph.
  const putBlock = (html: string) => {
    commit();
    const r = root.current!;
    const box = document.createElement("template");
    box.innerHTML = html;
    const made = [...box.content.children] as HTMLElement[];
    const at = top(lastRange.current?.startContainer);
    if (at && at.tagName === "P" && !at.textContent?.trim() && !at.querySelector("img")) at.replaceWith(...made);
    else if (at) at.after(...made);
    else r.append(...made);
    // Keep somewhere to type after it.
    const last = made[made.length - 1];
    if (!last.nextElementSibling) last.after(Object.assign(document.createElement("p"), { innerHTML: "<br>" }));
    const next = last.nextElementSibling as HTMLElement;
    placeStart(next);
    changed();
    return made;
  };

  const addImage = () => pick(async (src) => {
    if (!IMAGE_SRC.test(src) || !/\.(webp|png|jpe?g|gif|svg|avif)$/i.test(src)) return toast("Choose an image file (WebP, PNG, JPG, GIF, SVG or AVIF)", true);
    const b: EBlock = { id: newId(), type: "image", src, alt: "", ...(format === "article" ? await imageSize(src) : {}) };
    store.current.set(b.id, b);
    const [el] = putBlock(figureHtml(b));
    setImage({ b, el });
  });
  const saveImage = (b: EBlock, el: HTMLElement | null) => {
    commit();
    const next = { ...b, id: newId() }; // a new id, so undo brings back the image as it was
    store.current.set(next.id, next);
    const box = document.createElement("template");
    box.innerHTML = figureHtml(next);
    const fig = box.content.firstElementChild as HTMLElement;
    if (el && el.isConnected) el.replaceWith(fig); else putBlock(figureHtml(next));
    setPicked(null);
    setImage(null);
    changed();
  };

  const addTable = () => putBlock(`<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table>`);
  const cell = () => {
    const n = lastRange.current?.startContainer;
    const el = n instanceof HTMLElement ? n : n?.parentElement;
    return inside(el || null) ? el?.closest<HTMLTableCellElement>("td,th") || null : null;
  };
  const table = (op: "row" | "col" | "delRow" | "delCol" | "delete") => {
    const c = cell();
    const t = c?.closest("table");
    if (!c || !t) return;
    commit();
    const row = c.parentElement as HTMLTableRowElement;
    const col = c.cellIndex;
    const rows = [...t.querySelectorAll("tr")];
    const blank = (tag: string) => Object.assign(document.createElement(tag), { innerHTML: "<br>" });
    if (op === "row") {
      const tr = document.createElement("tr");
      for (let i = 0; i < row.cells.length; i++) tr.append(blank("td"));
      if (row.parentElement?.tagName === "THEAD") (t.tBodies[0] || t.appendChild(document.createElement("tbody"))).prepend(tr); else row.after(tr);
      placeStart(tr.cells[0]);
    } else if (op === "col") {
      rows.forEach((tr) => tr.cells[col]?.after(blank(tr.parentElement?.tagName === "THEAD" ? "th" : "td")));
    } else if (op === "delRow") {
      if (row.parentElement?.tagName === "THEAD") return toast("The heading row can't be removed. Delete the table instead.", true);
      row.remove();
    } else if (op === "delCol") {
      if (row.cells.length < 2) return toast("A table needs at least one column", true);
      rows.forEach((tr) => tr.cells[col]?.remove());
    } else if (confirm("Delete this table?")) t.remove();
    changed();
  };

  // ---- Links
  const openLink = () => {
    restore();
    const s = getSelection();
    const r = s?.rangeCount ? s.getRangeAt(0).cloneRange() : null;
    const n = r?.startContainer;
    const a = (n instanceof HTMLElement ? n : n?.parentElement)?.closest("a") || null;
    setLink({ url: a?.getAttribute("href") || "", nofollow: /nofollow/.test(a?.rel || ""), newText: "", anchor: inside(a) ? a : null, range: r });
  };
  const applyLink = (f: LinkForm) => {
    let url = f.url.trim();
    if (/^www\./i.test(url)) url = "https://" + url;
    if (!safeHref(url)) return toast("Use a link that starts with / or https://", true);
    commit();
    const rel = (a: HTMLAnchorElement) => { if (f.nofollow && format === "article") a.rel = "nofollow"; else a.removeAttribute("rel"); };
    if (f.anchor) { f.anchor.setAttribute("href", url); rel(f.anchor); }
    else {
      root.current!.focus({ preventScroll: true });
      const s = getSelection()!;
      if (f.range) { s.removeAllRanges(); s.addRange(f.range); }
      if (!f.range || f.range.collapsed) {
        const a = document.createElement("a");
        a.href = url; a.textContent = f.newText.trim() || url; rel(a);
        document.execCommand("insertHTML", false, a.outerHTML);
      } else {
        document.execCommand("createLink", false, url);
        const sel = s.rangeCount ? s.getRangeAt(0) : f.range;
        root.current!.querySelectorAll<HTMLAnchorElement>("a").forEach((a) => { if (a.getAttribute("href") === url && sel.intersectsNode(a)) rel(a); });
      }
    }
    setLink(null);
    changed();
  };
  const removeLink = (f: LinkForm) => {
    commit();
    if (f.anchor) f.anchor.replaceWith(...f.anchor.childNodes);
    else { restore(); document.execCommand("unlink"); }
    setLink(null);
    changed();
  };

  // ---- Boxes that aren't text: pick, move, remove
  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-ref]");
    root.current?.querySelectorAll(".sd-picked").forEach((x) => x.classList.remove("sd-picked"));
    if (el && inside(el)) { el.classList.add("sd-picked"); setPicked(el); } else setPicked(null);
    if (el?.matches(".sd-fig") && e.detail === 2) { const b = store.current.get(el.dataset.ref!); if (b) setImage({ b, el }); }
  };
  const movePicked = (by: -1 | 1) => {
    const el = picked;
    if (!el?.isConnected) return;
    const near = by < 0 ? el.previousElementSibling : el.nextElementSibling;
    if (!near) return;
    commit();
    if (by < 0) near.before(el); else near.after(el);
    el.scrollIntoView({ block: "nearest" });
    changed();
  };
  const removePicked = () => {
    if (!picked?.isConnected) return;
    commit();
    const next = picked.nextElementSibling || picked.previousElementSibling;
    picked.remove();
    if (!root.current!.children.length) root.current!.innerHTML = "<p><br></p>";
    setPicked(null);
    if (next instanceof HTMLElement) placeStart(next);
    changed();
  };

  // ---- Keys and pasting
  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); step(!e.shiftKey); }
    else if (mod && k === "y") { e.preventDefault(); step(false); }
    else if (mod && k === "k") { e.preventDefault(); openLink(); }
    else if (mod && (k === "b" || k === "i")) { e.preventDefault(); run(k === "b" ? "bold" : "italic"); }
    else if (picked?.isConnected && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); removePicked(); }
    else if (picked) { root.current?.querySelectorAll(".sd-picked").forEach((x) => x.classList.remove("sd-picked")); setPicked(null); }
  };
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    let html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (html && WORD.test(html)) html = fixWordHtml(html);
    const list = html ? htmlToBlocks(html) : textToBlocks(text);
    if (!list.length) return;
    commit();
    if (list.length === 1 && list[0].type === "paragraph") document.execCommand("insertHTML", false, list[0].html || "");
    else {
      // Several blocks: written out as plain HTML (images as <img>) and read back, so they take the document's form.
      const tmp = new Map<string, EBlock>();
      const out = list.map((b) => (b.type === "image" ? `<p><img src="${(b.src || "").replace(/"/g, "&quot;")}" alt="${(b.alt || "").replace(/"/g, "&quot;")}"></p>` : blocksToHtml([b], tmp))).join("");
      document.execCommand("insertHTML", false, out);
      const parsed = htmlToDocBlocks(root.current!, store.current, originals.current, format);
      const at = top(getSelection()?.anchorNode);
      const index = at ? [...root.current!.children].indexOf(at) : -1;
      root.current!.innerHTML = blocksToHtml(parsed, store.current);
      const back = root.current!.children[Math.min(index, root.current!.children.length - 1)];
      if (back instanceof HTMLElement) placeEnd(back);
    }
    changed();
  };

  const can = (cmd: "undo" | "redo") => (cmd === "undo" ? hist.current.undo.length > 0 || hist.current.last !== root.current?.innerHTML : hist.current.redo.length > 0);
  const pickedLabel = picked ? (picked.matches(".sd-fig") ? "Image" : CHIP_LABEL[store.current.get(picked.dataset.ref!)?.type || ""] || "Block") : "";
  const keep = (e: React.MouseEvent) => e.preventDefault(); // toolbar clicks keep the text selected

  return (
    <div className="sd-doc">
      <div className="sd-bar" role="toolbar" aria-label="Formatting" onMouseDown={keep}>
        <select aria-label="Text style" value={state.list ? "" : state.block} onChange={(e) => run("formatBlock", `<${e.target.value}>`)} onMouseDown={(e) => e.stopPropagation()}>
          {state.list && <option value="">List</option>}
          {BLOCK_NAMES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <span className="sd-sep" />
        <Btn label="Bold (Ctrl+B)" on={state.bold} onClick={() => run("bold")}><b>B</b></Btn>
        <Btn label="Italic (Ctrl+I)" on={state.italic} onClick={() => run("italic")}><i>I</i></Btn>
        <Btn label="Link (Ctrl+K)" on={state.link} onClick={openLink}>🔗</Btn>
        <span className="sd-sep" />
        <Btn label="Bulleted list" on={state.list === "ul"} onClick={() => run("insertUnorderedList")}>• List</Btn>
        <Btn label="Numbered list" on={state.list === "ol"} onClick={() => run("insertOrderedList")}>1. List</Btn>
        <span className="sd-sep" />
        <Btn label="Align left" on={!state.align || state.align === "left"} onClick={() => run("justifyLeft")}>⯇</Btn>
        <Btn label="Align centre" on={state.align === "center"} onClick={() => run("justifyCenter")}>☰</Btn>
        <Btn label="Align right" on={state.align === "right"} onClick={() => run("justifyRight")}>⯈</Btn>
        <span className="sd-sep" />
        <Btn label="Insert image" onClick={addImage}>🖼 Image</Btn>
        <Btn label="Insert table" onClick={addTable}>▦ Table</Btn>
        <Btn label="Insert divider" onClick={() => putBlock("<hr>")}>― Divider</Btn>
        <span className="sd-sep" />
        <Btn label="Undo (Ctrl+Z)" disabled={!can("undo")} onClick={() => step(true)}>↶</Btn>
        <Btn label="Redo (Ctrl+Y)" disabled={!can("redo")} onClick={() => step(false)}>↷</Btn>
      </div>
      {state.table && !picked && (
        <div className="sd-sub" role="toolbar" aria-label="Table" onMouseDown={keep}>
          <span>Table:</span>
          <Btn label="Add a row below" onClick={() => table("row")}>+ Row</Btn>
          <Btn label="Add a column to the right" onClick={() => table("col")}>+ Column</Btn>
          <Btn label="Remove this row" onClick={() => table("delRow")}>− Row</Btn>
          <Btn label="Remove this column" onClick={() => table("delCol")}>− Column</Btn>
          <Btn label="Delete the table" onClick={() => table("delete")}>Delete table</Btn>
        </div>
      )}
      {picked?.isConnected && (
        <div className="sd-sub" role="toolbar" aria-label="Selected block" onMouseDown={keep}>
          <span>{pickedLabel}:</span>
          {picked.matches(".sd-fig") && <Btn label="Edit the image" onClick={() => { const b = store.current.get(picked.dataset.ref!); if (b) setImage({ b, el: picked }); }}>Edit image</Btn>}
          <Btn label="Move up" onClick={() => movePicked(-1)}>↑ Up</Btn>
          <Btn label="Move down" onClick={() => movePicked(1)}>↓ Down</Btn>
          <Btn label="Remove" onClick={removePicked}>Remove</Btn>
          {!picked.matches(".sd-fig") && <span className="ad-muted">This part is kept as it is. It can be moved or removed here.</span>}
        </div>
      )}
      {link && (
        <form className="sd-sub sd-link" onSubmit={(e) => { e.preventDefault(); applyLink(link); }}>
          <label>Link <input autoFocus list="sd-links" placeholder="/product/… or https://…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} /></label>
          {!link.anchor && (!link.range || link.range.collapsed) && <label>Text <input value={link.newText} placeholder="Text to show" onChange={(e) => setLink({ ...link, newText: e.target.value })} /></label>}
          {format === "article" && <label className="ad-check"><input type="checkbox" checked={link.nofollow} onChange={(e) => setLink({ ...link, nofollow: e.target.checked })} /> nofollow</label>}
          <button className="ad-btn primary">Apply</button>
          {(link.anchor || state.link) && <button type="button" className="ad-btn" onClick={() => removeLink(link)}>Remove link</button>}
          <button type="button" className="ad-btn" onClick={() => { setLink(null); restore(); }}>Cancel</button>
          <datalist id="sd-links">{links.map((l) => <option key={l} value={l} />)}</datalist>
        </form>
      )}
      <div
        ref={root} className="sd-text" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Content" spellCheck
        onInput={onInput} onKeyDown={onKeyDown} onPaste={onPaste} onClick={onClick} onBlur={() => { if (timer.current) changed(); }}
        onDragStart={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}
      />
      <div className="sd-foot ad-muted">{words.toLocaleString("en-US")} words · Paste from Word or Google Docs keeps headings, lists, links and tables. Double-click an image to edit it.</div>
      {image && <ImageDialog b={image.b} format={format} onSave={(b) => saveImage(b, image.el)} onClose={() => setImage(null)} />}
    </div>
  );
});
export default DocEditor;

function Btn({ label, on, disabled, onClick, children }: { label: string; on?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="sd-btn" aria-label={label} title={label} aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>;
}

function ImageDialog({ b, format, onSave, onClose }: { b: EBlock; format: Format; onSave: (b: EBlock) => void; onClose: () => void }) {
  const [v, setV] = useState(b);
  const save = async () => {
    if (!IMAGE_SRC.test(v.src || "")) return;
    const size = v.src !== b.src && format === "article" ? await imageSize(v.src!) : {};
    onSave({ ...v, ...size, caption: v.caption?.trim() || undefined });
  };
  return (
    <Modal title="Image" onClose={onClose}>
      <div className="ad-form">
        <div className="ad-field"><span className="ad-label">Image</span><ImageInput label="Image" value={v.src || ""} onChange={(src) => setV({ ...v, src })} /></div>
        <label>Alternative text (describes the image for search engines and screen readers)<input value={v.alt || ""} onChange={(e) => setV({ ...v, alt: e.target.value })} /></label>
        <label>Caption (optional, shown under the image)<input value={v.caption || ""} onChange={(e) => setV({ ...v, caption: e.target.value })} /></label>
        {!v.alt?.trim() && <p className="ad-muted">Tip: add alternative text, it helps SEO.</p>}
        <p className="ad-row"><button type="button" className="ad-btn primary" disabled={!IMAGE_SRC.test(v.src || "")} onClick={save}>Done</button><button type="button" className="ad-btn" onClick={onClose}>Cancel</button></p>
      </div>
    </Modal>
  );
}

function placeAt(el: Node, end: boolean) {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(!end);
  const s = getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
  (el instanceof HTMLElement ? el : el.parentElement)?.closest<HTMLElement>("[contenteditable=true]")?.focus({ preventScroll: true });
}
const placeStart = (el: Node) => placeAt(el, false);
const placeEnd = (el: Node) => placeAt(el, true);
