"use client";
// The block editor for posts, products, categories and custom pages. Saves through lib/admin/editor.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fromNative, newId, toNative, type EBlock, type Format } from "@/lib/blocks";
import { Auto, ImageInput, Loading, Modal, SeoForm, Value, api, msg, nameOf, send, useApp, useLoad, type Page } from "../Dashboard";
import BlockView, { imageSize, para, setImage, textOf, type Focus, type Ops } from "./BlockView";
import RichText, { htmlToBlocks, placeCaret, textToBlocks } from "./RichText";
import { findItems, iconOf, labelOf, type Item } from "./registry";
import { Icon, Shell, useHistory } from "./Shell";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Loaded = { format: Format; title: string; blocks: unknown[]; meta: Record<string, Any>; hash: string };
type Doc = { title: string; blocks: EBlock[]; meta: Record<string, Any> };
type Draft = { hash: string; time: number; title: string; blocks: EBlock[]; meta: Record<string, Any> };

const KIND: Record<string, string> = { post: "Post", product: "Product", category: "Category", custom: "Page" };
const COPY = "application/x-pl-blocks";
const DRAG = "application/x-pl-drag";
const POST_CATEGORIES = ["Informative", "Box Types", "Packaging Ideas", "Addons"];
const ONE_LINE = /^(name|slug|category|metaTitle|gridTitle|whyTitle|moqLabel)$/;

export default function BlockEditor({ kind, slug, page, pages, onSaved }: { kind: string; slug: string; page: Page; pages: Page[]; onSaved: () => void }) {
  const { value, error } = useLoad<Loaded>("editor", { kind, slug });
  if (!value) return <div className="be be-loading"><Loading error={error} />{error && <a href="#">Back to the dashboard</a>}</div>;
  return <Editor key={kind + slug} kind={kind} slug={slug} page={page} pages={pages} data={value} onSaved={onSaved} />;
}

const readDraft = (key: string): Draft | null => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const dropDraft = (key: string) => { try { localStorage.removeItem(key); } catch { /* storage is off */ } };

function Editor({ kind, slug, page, pages, data, onSaved }: { kind: string; slug: string; page: Page; pages: Page[]; data: Loaded; onSaved: () => void }) {
  const { toast, go, pick, setDirty, reloadMedia } = useApp();
  const first = useMemo<Doc>(() => ({ title: data.title, meta: data.meta, blocks: fromNative(data.format, data.blocks) }), [data]);
  const { now: doc, set, undo, redo, canUndo, canRedo } = useHistory<Doc>(first);
  const [saved, setSaved] = useState<Doc>(first);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [left, setLeft] = useState("");
  const [right, setRight] = useState(true);
  const [tab, setTab] = useState<"doc" | "block">("doc");
  const [drop, setDrop] = useState<number | null>(null);
  const [quick, setQuick] = useState<string | null>(null);
  const [seo, setSeo] = useState(false);
  const hash = useRef(data.hash);
  const draftKey = `pl-draft:${kind}:${slug}`;
  const [draft, setDraft] = useState<Draft | null>(() => readDraft(draftKey));

  const dirty = doc !== saved;
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
  // Start with the side panel closed on small screens.
  useEffect(() => { if (innerWidth < 900) setRight(false); }, []);

  // Unsaved work is kept in this browser, in case the page closes or the connection drops.
  useEffect(() => {
    if (!dirty || draft) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(draftKey, JSON.stringify({ hash: hash.current, time: Date.now(), ...doc } satisfies Draft)); } catch { /* storage is full or off */ }
    }, 800);
    return () => clearTimeout(t);
  }, [doc, dirty, draft, draftKey]);

  // ---- Changes. The latest values are kept in refs so the functions below never change.
  const at = useRef(doc); at.current = doc;
  const selected = useRef(sel); selected.current = sel;
  const canvas = useRef<HTMLDivElement>(null);
  const wantFocus = useRef<Focus | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const drag = useRef<{ ids?: string[]; item?: Item } | null>(null);

  const upload = useCallback(async (files: File[]) => {
    const urls: string[] = [];
    for (const f of files.filter((x) => x.type.startsWith("image/"))) {
      const form = new FormData();
      form.set("file", f); form.set("folder", "uploads"); form.set("webp", "1");
      try { urls.push(await send(form)); } catch (e) { toast(`${f.name}: ${msg(e)}`, true); }
    }
    if (urls.length) reloadMedia();
    return urls;
  }, [toast, reloadMedia]);

  const ops = useMemo<Ops>(() => {
    const blocks = (fn: (list: EBlock[]) => EBlock[], key?: string) => set((d) => { const next = fn(d.blocks); return next === d.blocks ? d : { ...d, blocks: next }; }, key);
    const focus = (f: Focus) => { wantFocus.current = f; setSel([f.id]); setTab("block"); setFocusTick((n) => n + 1); };
    const many = (ids: string[]) => {
      setSel(ids);
      getSelection()?.removeAllRanges();
      (document.activeElement as HTMLElement | null)?.blur();
      canvas.current?.focus({ preventScroll: true });
    };
    const o: Ops = {
      update: (id, patch, key) => blocks((l) => l.map((b) => (b.id === id ? { ...b, ...patch } : b)), key && id + key),
      replace: (ids, next, f) => {
        blocks((l) => {
          const i = l.findIndex((b) => ids.includes(b.id));
          if (i < 0) return l;
          const before = l.slice(0, i), after = l.slice(i).filter((b) => !ids.includes(b.id));
          return [...before, ...next, ...after];
        });
        if (f) focus(f);
      },
      insertAfter: (id, next, f) => {
        blocks((l) => { const i = id ? l.findIndex((b) => b.id === id) + 1 : 0; return [...l.slice(0, i), ...next, ...l.slice(i)]; });
        if (f) focus(f);
      },
      remove: (ids) => {
        const l = at.current.blocks;
        const i = l.findIndex((b) => ids.includes(b.id));
        const rest = l.filter((b) => !ids.includes(b.id));
        const near = rest[Math.max(0, i - 1)];
        blocks((x) => x.filter((b) => !ids.includes(b.id)));
        if (near) focus({ id: near.id, at: "end" }); else { setSel([]); setTab("doc"); }
      },
      move: (ids, by) => {
        blocks((l) => {
          const idx = l.flatMap((b, i) => (ids.includes(b.id) ? [i] : []));
          const a = idx[0], z = idx[idx.length - 1];
          if (a === undefined || (by < 0 ? a === 0 : z === l.length - 1)) return l;
          const group = l.slice(a, z + 1);
          return by < 0 ? [...l.slice(0, a - 1), ...group, l[a - 1], ...l.slice(z + 1)] : [...l.slice(0, a), l[z + 1], ...group, ...l.slice(z + 2)];
        });
        requestAnimationFrame(() => canvas.current?.querySelector(`[data-block="${ids[0]}"]`)?.scrollIntoView({ block: "nearest" }));
      },
      duplicate: (ids) => {
        const copies = at.current.blocks.filter((b) => ids.includes(b.id)).map((b) => ({ ...structuredClone(b), id: newId() }));
        if (!copies.length) return;
        o.insertAfter(ids[ids.length - 1], copies);
        if (copies.length > 1) many(copies.map((c) => c.id)); else focus({ id: copies[0].id, at: "end" });
      },
      select: (id) => { setSel([id]); setTab("block"); },
      selectTo: (id) => {
        const l = at.current.blocks.map((b) => b.id);
        const from = selected.current[0] ?? id;
        const [a, z] = [l.indexOf(from), l.indexOf(id)].sort((x, y) => x - y);
        const ids = l.slice(Math.max(0, a), z + 1);
        if (ids.length > 1) many(ids); else focus({ id });
      },
      selectAll: () => { const ids = at.current.blocks.map((b) => b.id); if (ids.length > 1) many(ids); },
      focus,
      near: (id, by) => at.current.blocks[at.current.blocks.findIndex((b) => b.id === id) + by],
      dragStart: (e, ids) => { drag.current = { ids }; e.dataTransfer.setData(DRAG, "1"); e.dataTransfer.effectAllowed = "move"; },
      pick,
      upload,
    };
    return o;
  }, [set, pick, upload]);

  // Put the cursor where the last change asked for it, once the block is on the page.
  useEffect(() => {
    const f = wantFocus.current;
    if (!f) return;
    wantFocus.current = null;
    const el = canvas.current?.querySelector<HTMLElement>(`[data-block="${f.id}"]`);
    if (!el) return;
    const texts = f.at === undefined ? [] : [...el.querySelectorAll<HTMLElement>(".be-text")];
    const text = f.at === "end" ? texts.filter((t) => !t.matches(".be-cite, .be-caption")).pop() : texts[0];
    if (text && !text.matches(".be-caption")) placeCaret(text, f.at!); else el.focus();
    el.scrollIntoView({ block: "nearest" });
  }, [focusTick]);
  // Undo can remove a selected block.
  useEffect(() => { if (sel.some((id) => !doc.blocks.some((b) => b.id === id))) setSel((s) => s.filter((id) => doc.blocks.some((b) => b.id === id))); }, [doc.blocks, sel]);

  const insert = useCallback((item: Item, after?: string | null) => {
    const b = item.make();
    const last = at.current.blocks[at.current.blocks.length - 1]?.id ?? null;
    const target = after !== undefined ? after : selected.current[selected.current.length - 1] ?? last;
    const current = at.current.blocks.find((x) => x.id === target);
    // An empty paragraph is replaced, as in WordPress.
    if (current?.type === "paragraph" && !current.html) ops.replace([current.id], [{ ...b, start: current.start }], { id: b.id, at: "start" });
    else ops.insertAfter(target, [b], { id: b.id, at: "start" });
    setQuick(null);
    if (innerWidth < 900) setLeft("");
  }, [ops]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const sent = at.current;
    try {
      const res: { slug: string; hash: string } = await api("saveEditor", { kind, slug, hash: hash.current, doc: { title: sent.title, meta: sent.meta, blocks: toNative(data.format, sent.blocks) } });
      hash.current = res.hash;
      setSaved(sent);
      dropDraft(draftKey);
      setDraft(null);
      toast(`${KIND[kind]} saved`);
      onSaved();
      if (res.slug !== slug) { setDirty(false); go(`edit|${kind}|${res.slug}`); }
    } catch (e) { toast(msg(e), true); }
    setBusy(false);
  };

  // ---- Copying, pasting and keys while whole blocks are selected
  const wholeBlocks = () => {
    const el = document.activeElement as HTMLElement | null;
    return !!el && !!canvas.current?.contains(el) && (el === canvas.current || el.hasAttribute("data-block"));
  };
  const onCopy = (e: React.ClipboardEvent) => {
    if (!wholeBlocks() || !sel.length) return;
    e.preventDefault();
    const list = doc.blocks.filter((b) => sel.includes(b.id));
    e.clipboardData.setData(COPY, JSON.stringify(list));
    e.clipboardData.setData("text/plain", list.map((b) => textOf(b.html || (b.items || []).join("<br>"))).join("\n\n"));
    if (e.type === "cut") ops.remove(sel);
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const own = e.clipboardData.getData(COPY);
    const whole = wholeBlocks();
    if (!own && !whole) return; // text fields handle other pastes themselves
    if ((e.target as HTMLElement).matches("input, textarea")) return;
    e.preventDefault();
    e.stopPropagation();
    let list: EBlock[] = [];
    if (own) { try { list = (JSON.parse(own) as EBlock[]).map((b) => ({ ...b, id: newId(), native: undefined, sig: undefined })); } catch { return; } }
    else {
      const html = e.clipboardData.getData("text/html");
      list = html ? htmlToBlocks(html) : textToBlocks(e.clipboardData.getData("text/plain"));
    }
    if (!list.length) return;
    const f = { id: list[list.length - 1].id, at: "end" as const };
    if (sel.length > 1) ops.replace(sel, list, f);
    else ops.insertAfter(sel[0] ?? doc.blocks[doc.blocks.length - 1]?.id ?? null, list, f);
  };
  const onCanvasKey = (e: React.KeyboardEvent) => {
    if (e.target !== canvas.current || sel.length < 2) return;
    if (e.key === "Backspace" || e.key === "Delete" || (e.shiftKey && e.altKey && e.code === "KeyZ")) { e.preventDefault(); ops.remove(sel); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") { e.preventDefault(); ops.duplicate(sel); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.altKey && (e.code === "KeyT" || e.code === "KeyY")) { e.preventDefault(); ops.move(sel, e.code === "KeyT" ? -1 : 1); }
    else if (e.key === "Escape") ops.focus({ id: sel[0] });
  };

  // ---- Drag and drop: blocks, new blocks from the panel, and image files
  const dropAt = (y: number) => {
    const els = [...(canvas.current?.querySelectorAll<HTMLElement>("[data-block]") || [])];
    const i = els.findIndex((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return i < 0 ? els.length : i;
  };
  const isOurs = (e: React.DragEvent) => e.dataTransfer.types.includes(DRAG) || e.dataTransfer.types.includes("Files");
  const onDrop = async (e: React.DragEvent) => {
    setDrop(null);
    if (!isOurs(e)) return;
    e.preventDefault();
    const i = dropAt(e.clientY), d = drag.current, files = [...e.dataTransfer.files];
    drag.current = null;
    const after = doc.blocks[i - 1]?.id ?? null;
    if (d?.item) {
      const b = d.item.make();
      ops.insertAfter(after, [b], { id: b.id, at: "start" });
    } else if (d?.ids) {
      const ids = d.ids;
      set((x) => {
        const moving = x.blocks.filter((b) => ids.includes(b.id));
        const before = x.blocks.slice(0, i).filter((b) => !ids.includes(b.id)), rest = x.blocks.slice(i).filter((b) => !ids.includes(b.id));
        const next = [...before, ...moving, ...rest];
        return next.every((b, n) => b === x.blocks[n]) ? x : { ...x, blocks: next };
      });
    } else if (files.length) {
      // Dropped on an empty image block: fill it.
      const host = (e.target as HTMLElement).closest<HTMLElement>("[data-block]")?.dataset.block;
      const target = doc.blocks.find((b) => b.id === host && ((["image", "media"].includes(b.type) && !b.src) || b.type === "gallery"));
      const urls = await upload(files);
      if (!urls.length) return;
      if (target?.type === "gallery") ops.update(target.id, { images: [...(target.images || []), ...urls.map((src) => ({ src, alt: "" }))] });
      else if (target) setImage(ops, target, urls[0]);
      else {
        const made = await Promise.all(urls.map(async (src): Promise<EBlock> => ({ id: newId(), type: "image", src, alt: "", ...(await imageSize(src)) })));
        ops.insertAfter(after, made, { id: made[0].id });
      }
    }
  };

  const links = useMemo(() => pages.map((p) => p.path), [pages]);
  const setMeta = (k: string, v: Any) => set((d) => ({ ...d, meta: { ...d.meta, [k]: v } }), "meta" + k);
  const current = sel.length === 1 ? doc.blocks.find((b) => b.id === sel[0]) : undefined;
  const metaRows = Object.entries(doc.meta);
  const boxes = metaRows.filter(([, v]) => v && typeof v === "object");

  return (
    <>
      <Shell
        back={"#" + ({ post: "posts", product: "products", category: "categories" }[kind] || "pages")} title={doc.title} kind={KIND[kind]} view={page.path}
        dirty={dirty} busy={busy} onSave={save} undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo}
        left={left} setLeft={setLeft} canInsert right={right} setRight={setRight}
        leftPanel={left === "insert"
          ? <Inserter onPick={(i) => insert(i)} onDrag={(e, item) => { drag.current = { item }; e.dataTransfer.setData(DRAG, "1"); e.dataTransfer.effectAllowed = "copyMove"; }} onClose={() => setLeft("")} />
          : <Outline doc={doc} sel={sel} ops={ops} onClose={() => setLeft("")} />}
        rightPanel={
          <>
            <div className="be-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === "doc"} onClick={() => setTab("doc")}>{KIND[kind]}</button>
              <button type="button" role="tab" aria-selected={tab === "block"} onClick={() => setTab("block")}>Block</button>
              <button type="button" className="be-ib" aria-label="Close settings" onClick={() => setRight(false)}><Icon id="close" size={20} /></button>
            </div>
            {tab === "block"
              ? current ? <BlockSettings b={current} ops={ops} /> : <p className="be-hint">{sel.length > 1 ? `${sel.length} blocks selected.` : "No block selected."}</p>
              : (
                <div className="be-settings" data-own-undo>
                  <Panel title="Summary">
                    <div className="be-sum"><span>Address</span><a href={page.path} target="_blank" rel="noreferrer">{page.path}</a></div>
                    <div className="be-sum"><span>Search and sharing</span><button type="button" className="be-txt" onClick={() => setSeo(true)}>Edit SEO</button></div>
                    {kind === "category" && <div className="be-sum"><span>Specifications, shared sections</span><a href={`#fields|category|${slug}`}>Edit</a></div>}
                    {kind === "product" && <div className="be-sum"><span>Text on every product page</span><a href="#product-layout">Edit</a></div>}
                    {kind === "product" && <p className="be-hint">Changing the URL slug moves the page. Add a redirect from the old address.</p>}
                  </Panel>
                  <Panel title={`${KIND[kind]} settings`}>
                    {metaRows.filter(([, v]) => typeof v === "string").map(([k, v]) => (
                      <div className="be-set" key={k}>
                        <span>{k === "image" ? "Featured image" : nameOf(k)}</span>
                        {k === "image" ? <ImageInput label="Featured image" value={v} onChange={(x) => setMeta(k, x)} />
                          : k === "date" || k === "updated" ? <input type="date" aria-label={nameOf(k)} value={v} onChange={(e) => setMeta(k, e.target.value)} />
                          : k === "category" && kind === "post" ? <select aria-label="Category" value={v} onChange={(e) => setMeta(k, e.target.value)}>{POST_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                          : ONE_LINE.test(k) ? <input aria-label={nameOf(k)} value={v} onChange={(e) => setMeta(k, e.target.value)} />
                          : <Auto label={nameOf(k)} value={v} onChange={(x) => setMeta(k, x)} />}
                      </div>
                    ))}
                  </Panel>
                </div>
              )}
          </>
        }
      >
        {draft && (
          <div className="be-notice" role="alert">
            <p><b>There is unsaved work from {new Date(draft.time).toLocaleString()}.</b> {draft.hash !== hash.current && "The page has been saved since then, so restoring this may undo those newer changes."}</p>
            <button type="button" className="be-ok" onClick={() => { set(() => ({ title: draft.title, meta: { ...doc.meta, ...draft.meta }, blocks: draft.blocks })); setDraft(null); }}>Restore it</button>
            <button type="button" className="be-line" onClick={() => { dropDraft(draftKey); setDraft(null); }}>Delete it</button>
          </div>
        )}
        <div className="be-titlebox">
          <RichText plain tag="h1" className="be-title" label="Title" placeholder="Add title" value={doc.title}
            onChange={(title) => set((d) => ({ ...d, title: title.replace(/\s*\n\s*/g, " ") }), "title")}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); const p = para(); ops.insertAfter(null, [p], { id: p.id, at: "start" }); }
              else if (e.key === "ArrowDown" && doc.blocks[0] && !e.shiftKey) { e.preventDefault(); ops.focus({ id: doc.blocks[0].id, at: "start" }); }
            }} />
        </div>
        <div
          className="be-canvas" ref={canvas} tabIndex={-1} onKeyDown={onCanvasKey} onCopy={onCopy} onCut={onCopy} onPasteCapture={onPaste}
          onDragOver={(e) => { if (!isOurs(e)) return; e.preventDefault(); const i = dropAt(e.clientY); if (i !== drop) setDrop(i); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null); }}
          onDrop={onDrop} onDragEnd={() => { setDrop(null); drag.current = null; }}
        >
          {sel.length > 1 && (
            <div className="be-bar be-multibar" role="toolbar" aria-label="Selected blocks">
              <div className="be-group"><b>{sel.length} blocks</b><span className="be-ib be-drag" draggable title="Drag to move" aria-hidden="true" onDragStart={(e) => ops.dragStart(e, sel)}><Icon id="drag" size={20} /></span></div>
              <div className="be-group">
                <button type="button" className="be-ib" aria-label="Move up" onClick={() => ops.move(sel, -1)}><Icon id="up" size={20} /></button>
                <button type="button" className="be-ib" aria-label="Move down" onClick={() => ops.move(sel, 1)}><Icon id="down" size={20} /></button>
              </div>
              <div className="be-group"><button type="button" className="be-ib" onClick={() => ops.duplicate(sel)}>Duplicate</button><button type="button" className="be-ib danger" onClick={() => ops.remove(sel)}>Delete</button></div>
            </div>
          )}
          {doc.blocks.map((b, i) => (
            <div key={b.id} className="be-slot">
              <BlockView b={b} ops={ops} links={links} selected={sel.includes(b.id)} multi={sel.length > 1} onInsert={setQuick}
                drop={drop === i ? "before" : drop === doc.blocks.length && i === doc.blocks.length - 1 ? "after" : ""} />
              {quick === b.id && <QuickInsert onPick={(item) => insert(item, b.id)} onAll={() => { ops.select(b.id); setQuick(null); setLeft("insert"); }} onClose={() => setQuick(null)} />}
            </div>
          ))}
          <button type="button" className="be-append" onClick={() => {
            const last = doc.blocks[doc.blocks.length - 1];
            if (last?.type === "paragraph" && !last.html) ops.focus({ id: last.id, at: "end" });
            else { const p = para(); ops.insertAfter(last?.id ?? null, [p], { id: p.id, at: "start" }); }
          }}>{doc.blocks.length ? "Add a block" : "Start writing"} <Icon id="plus" size={20} /></button>
        </div>
        {boxes.length > 0 && (
          <section className="be-boxes" aria-label={`${KIND[kind]} details`} data-own-undo onFocus={() => setSel([])}>
            <h2>{KIND[kind]} details</h2>
            {boxes.map(([k, v]) => (
              <details className="ad-card" key={k} open={k === "gallery" || undefined}>
                <summary>{nameOf(k)}{Array.isArray(v) && <span className="ad-muted">{v.length}</span>}</summary>
                <Value k={k} v={v} kind={kind} onChange={(n) => setMeta(k, n)} />
              </details>
            ))}
          </section>
        )}
        <datalist id="be-all-links">{links.map((l) => <option key={l} value={l} />)}</datalist>
      </Shell>
      {seo && <Modal title="SEO" onClose={() => { setSeo(false); setDirty(at.current !== saved); }}><SeoForm page={page} onSaved={onSaved} /></Modal>}
    </>
  );
}

// ---- Panels ------------------------------------------------------------------------------------------------

const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => <details className="be-panel" open><summary>{title}<Icon id="down" size={18} /></summary><div>{children}</div></details>;

function Inserter({ onPick, onDrag, onClose }: { onPick: (i: Item) => void; onDrag: (e: React.DragEvent, i: Item) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const found = findItems(q);
  return (
    <>
      <div className="be-panelhead"><h2>Blocks</h2><button type="button" className="be-ib" aria-label="Close" onClick={onClose}><Icon id="close" size={20} /></button></div>
      <input autoFocus data-own-undo type="search" className="be-find" placeholder="Search" aria-label="Search for blocks" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) onPick(found[0]); }} />
      {(["Text", "Media", "Design"] as const).map((g) => {
        const items = found.filter((i) => i.group === g);
        return items.length > 0 && (
          <section key={g}>
            <h3>{g}</h3>
            <div className="be-tiles">{items.map((i) => <button key={i.key} type="button" title={i.about} draggable onDragStart={(e) => onDrag(e, i)} onClick={() => onPick(i)}><Icon id={i.icon} size={24} />{i.name}</button>)}</div>
          </section>
        );
      })}
      {!found.length && <p className="be-hint">No blocks found.</p>}
    </>
  );
}

function QuickInsert({ onPick, onAll, onClose }: { onPick: (i: Item) => void; onAll: () => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const found = findItems(q).slice(0, 6);
  useEffect(() => {
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("pointerdown", out, true);
    return () => document.removeEventListener("pointerdown", out, true);
  }, [onClose]);
  return (
    <div className="be-quick" ref={ref} role="dialog" aria-label="Add a block" data-own-undo onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "Enter" && found[0] && (e.target as HTMLElement).matches("input")) { e.preventDefault(); onPick(found[0]); } }}>
      <input autoFocus type="search" className="be-find" placeholder="Search" aria-label="Search for blocks" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="be-tiles">{found.map((i) => <button key={i.key} type="button" title={i.about} onClick={() => onPick(i)}><Icon id={i.icon} size={24} />{i.name}</button>)}</div>
      <button type="button" className="be-all" onClick={onAll}>Browse all</button>
    </div>
  );
}

function Outline({ doc, sel, ops, onClose }: { doc: Doc; sel: string[]; ops: Ops; onClose: () => void }) {
  const text = doc.blocks.map((b) => [b.html, ...(b.items || []), b.summary, ...(b.head || []), ...(b.rows || []).flat()].filter(Boolean).map((t) => textOf(t)).join(" ")).join(" ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return (
    <>
      <div className="be-panelhead"><h2>Document overview</h2><button type="button" className="be-ib" aria-label="Close" onClick={onClose}><Icon id="close" size={20} /></button></div>
      <p className="be-hint">{words.toLocaleString()} words · {Math.max(1, Math.round(words / 230))} min read · {doc.blocks.length} blocks</p>
      <ul className="be-outline">
        {doc.blocks.map((b) => {
          const label = textOf(b.html || b.summary || (b.items || [])[0] || "").trim() || b.alt || "";
          return (
            <li key={b.id} className={b.type === "heading" ? "lv" + b.level : ""}>
              <button type="button" aria-current={sel.includes(b.id) || undefined} onClick={(e) => (e.shiftKey ? ops.selectTo(b.id) : ops.focus({ id: b.id }))}><Icon id={iconOf(b)} size={18} /><span>{b.type === "heading" && label ? label : labelOf(b)}{b.type !== "heading" && label && <small> {label.slice(0, 60)}</small>}</span></button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function BlockSettings({ b, ops }: { b: EBlock; ops: Ops }) {
  const put = (patch: Partial<EBlock>, key?: string) => ops.update(b.id, patch, key);
  const check = (label: string, on: boolean, change: (v: boolean) => void) => <label className="ad-check"><input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} /> {label}</label>;
  return (
    <div className="be-settings" data-own-undo>
      <div className="be-about"><Icon id={iconOf(b)} /><div><b>{labelOf(b)}</b><p>{ABOUT[b.type] || ""}</p></div></div>
      {(b.type === "image" || b.type === "media") && b.src && (
        <Panel title="Settings">
          <div className="be-set"><span>Alternative text</span><Auto label="Alternative text" value={b.alt || ""} onChange={(alt) => put({ alt }, "alt")} /><small>Describe the image for people who cannot see it, and for search engines.</small></div>
          <div className="be-set"><span>Image</span><ImageInput label="Image" value={b.src} onChange={(src) => setImage(ops, b, src)} /></div>
          {b.type === "media" && check("Show the image on the right", !!b.right, (v) => put({ right: v || undefined }))}
        </Panel>
      )}
      {b.type === "gallery" && (
        <Panel title="Settings">
          <div className="be-set"><span>Columns: {b.columns || 3}</span><input type="range" min={1} max={6} aria-label="Columns" value={b.columns || 3} onChange={(e) => put({ columns: Number(e.target.value) }, "columns")} /></div>
          {(b.images || []).map((im, i) => (
            <div className="be-set be-galrow" key={i}>
              <img src={im.src} alt="" />
              <input aria-label={`Alternative text for image ${i + 1}`} placeholder="Alternative text" value={im.alt} onChange={(e) => put({ images: b.images!.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) }, "alt" + i)} />
              <button type="button" className="be-ib" aria-label={`Move image ${i + 1} earlier`} disabled={!i} onClick={() => { const n = [...b.images!]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; put({ images: n }); }}><Icon id="up" size={18} /></button>
            </div>
          ))}
        </Panel>
      )}
      {b.type === "button" && (
        <Panel title="Settings">
          <div className="be-set"><span>Link</span><input aria-label="Link" list="be-all-links" value={b.href || ""} onChange={(e) => put({ href: e.target.value }, "href")} /></div>
          {check("Open in a new tab", !!b.newTab, (v) => put({ newTab: v || undefined }))}
          {check("Outline style", !!b.outline, (v) => put({ outline: v || undefined }))}
        </Panel>
      )}
      {b.type === "spacer" && <Panel title="Settings"><div className="be-set"><span>Height: {b.size || 40}px</span><input type="range" min={10} max={300} step={5} aria-label="Height" value={b.size || 40} onChange={(e) => put({ size: Number(e.target.value) }, "size")} /></div></Panel>}
      {b.type === "video" && <Panel title="Settings"><div className="be-set"><span>Caption</span><input aria-label="Caption" value={b.caption || ""} onChange={(e) => put({ caption: e.target.value }, "caption")} /></div></Panel>}
      {b.type === "html" && <p className="be-hint">This code is added to the page exactly as written. Only use code you trust.</p>}
      {b.start && <p className="be-hint">This block starts a new section on the category page.</p>}
    </div>
  );
}
const ABOUT: Record<string, string> = Object.fromEntries(findItems("").map((i) => [i.key, i.about]));
