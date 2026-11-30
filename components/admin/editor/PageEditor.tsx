"use client";
// The editor for designed pages (Home, About…). The layout is locked: text, links and images can be edited in place,
// and list items can be duplicated or removed, but new kinds of blocks cannot be added.
import { useEffect, useMemo, useState } from "react";
import { ImageInput, Loading, Modal, SeoForm, api, msg, useApp, useLoad, type Doc, type Field, type Page } from "../Dashboard";
import RichText from "./RichText";
import { Icon, Shell, useHistory } from "./Shell";

type Edits = Record<string, string>;
const NONE: Edits = {};
const title = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

export default function PageEditor({ kind, slug, page, pages, onSaved }: { kind: string; slug: string; page: Page; pages: Page[]; onSaved: () => void }) {
  const { value, error, reload } = useLoad<Doc[]>("content", { kind, slug });
  const [part, setPart] = useState(0);
  if (!value) return <div className="be be-loading"><Loading error={error} />{error && <a href="#pages">Back to pages</a>}</div>;
  if (!value.length) return <div className="be be-loading"><p>There is no editable content on this page.</p><a href="#pages">Back to pages</a></div>;
  const i = Math.min(part, value.length - 1);
  return <Editor key={i + value[i].hash} docs={value} part={i} setPart={setPart} page={page} pages={pages} reload={reload} onSaved={onSaved} />;
}

/** How a field looks on the canvas, from its label. */
function look(f: Field) {
  if (f.type === "image") return "image";
  if (f.type === "link" || /^(Image alt text|Accessible label|Placeholder|Link address|alt|aria-label|placeholder)$/i.test(f.label)) return "small";
  const h = /\(H([1-4])\)/.exec(f.label);
  if (h) return "h" + h[1];
  if (/^(h1|h2|h3|h4)$/.test(f.label)) return f.label;
  if (/^(Link|Button) text$/.test(f.label)) return "button";
  if (/^List item$/.test(f.label)) return "li";
  if (/^(q|title|Question|Bold text)$/i.test(f.label)) return "strong";
  return "p";
}

function Editor({ docs, part, setPart, page, pages, reload, onSaved }: { docs: Doc[]; part: number; setPart: (n: number) => void; page: Page; pages: Page[]; reload: () => Promise<void>; onSaved: () => void }) {
  const doc = docs[part];
  const { toast, setDirty, reloadMedia, pick, media } = useApp();
  const { now: edits, set, undo, redo, canUndo, canRedo } = useHistory<Edits>(NONE);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState("");
  const [right, setRight] = useState(true);
  const [tab, setTab] = useState<"doc" | "block">("doc");
  const [sel, setSel] = useState("");
  const [seo, setSeo] = useState(false);
  const count = Object.keys(edits).length;
  useEffect(() => { setDirty(count > 0); }, [count, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
  useEffect(() => { if (innerWidth < 900) setRight(false); }, []);

  const put = (f: Field, v: string) => set((e) => { const n = { ...e }; if (v === f.value) delete n[f.id]; else n[f.id] = v; return n; }, f.id);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); setDirty(false); toast(done); reloadMedia(); onSaved(); await reload(); } catch (e) { toast(msg(e), true); }
    setBusy(false);
  };
  const save = () => run(() => api("saveContent", { file: doc.file, hash: doc.hash, edits: Object.entries(edits).map(([id, value]) => ({ id, value })) }), "Page saved");
  const item = (f: Field, op: "duplicate" | "remove") => {
    if (count) return toast("Save your changes first", true);
    if (op === "remove" && !confirm("Remove this item?")) return;
    run(() => api("item", { file: doc.file, hash: doc.hash, start: f.item!.start, op }), op === "remove" ? "Removed" : "Duplicated");
  };
  const groups = useMemo(() => {
    const m = new Map<string, Field[]>();
    for (const f of doc.fields) m.set(f.group, [...(m.get(f.group) || []), f]);
    // The part with the main heading comes first.
    const main = (g: [string, Field[]]) => g[1].some((f) => look(f) === "h1");
    return [...m].sort((a, b) => Number(main(b)) - Number(main(a)));
  }, [doc]);
  const field = doc.fields.find((f) => f.id === sel);
  const valueOf = (f: Field) => edits[f.id] ?? f.value;
  const imageUrl = (v: string) => (/^(\/|https?:|data:)/.test(v) ? v : media.find((m) => m.rel.endsWith("/" + v))?.url || v);
  const choosePart = (n: number) => {
    if (n === part || (count && !confirm("Leave without saving your changes?"))) return;
    setDirty(false);
    setPart(n);
  };
  const itemButtons = (f: Field) => f.item && (
    <>
      <button type="button" className="be-txt" disabled={busy} onClick={() => item(f, "duplicate")}>Duplicate</button>
      {f.item.count > 1 && <button type="button" className="be-txt danger" disabled={busy} onClick={() => item(f, "remove")}>Remove</button>}
    </>
  );

  let lastItem = -1;
  return (
    <>
      <Shell
        back="#pages" title={page.title} kind="Page" view={page.path} dirty={count > 0} busy={busy} onSave={save}
        undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} left={left} setLeft={setLeft} right={right} setRight={setRight}
        leftPanel={
          <>
            <div className="be-panelhead"><h2>Document overview</h2><button type="button" className="be-ib" aria-label="Close" onClick={() => setLeft("")}><Icon id="close" size={20} /></button></div>
            <ul className="be-outline">
              {groups.map(([name, fields], i) => <li key={name}><button type="button" onClick={() => document.getElementById("be-part-" + i)?.scrollIntoView({ behavior: "smooth", block: "start" })}><Icon id="media" size={18} /><span>{name}<small> {fields.length}</small></span></button></li>)}
            </ul>
          </>
        }
        rightPanel={
          <>
            <div className="be-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === "doc"} onClick={() => setTab("doc")}>Page</button>
              <button type="button" role="tab" aria-selected={tab === "block"} onClick={() => setTab("block")}>Block</button>
              <button type="button" className="be-ib" aria-label="Close settings" onClick={() => setRight(false)}><Icon id="close" size={20} /></button>
            </div>
            <div className="be-settings" data-own-undo>
              {tab === "doc" ? (
                <>
                  <div className="be-sum"><span>Address</span><a href={page.path} target="_blank" rel="noreferrer">{page.path}</a></div>
                  <div className="be-sum"><span>Search and sharing</span><button type="button" className="be-txt" onClick={() => setSeo(true)}>Edit SEO</button></div>
                  <p className="be-hint">This page has its own design, so its layout is locked. You can edit all its text, links and images, and duplicate or remove list items. For a page you can build freely, use Pages → Add page.</p>
                  {docs.length > 1 && (
                    <div className="be-set"><span>Part of the page</span>
                      <select aria-label="Part of the page" value={part} onChange={(e) => choosePart(Number(e.target.value))}>{docs.map((d, n) => <option key={n} value={n}>{d.title}</option>)}</select>
                    </div>
                  )}
                </>
              ) : field ? (
                <>
                  <div className="be-about"><Icon id={field.type === "image" ? "image" : field.type === "link" ? "link" : "paragraph"} /><div><b>{title(field.label)}</b><p>{field.group}</p></div></div>
                  <div className="be-set"><span>{title(field.label)}</span>
                    {field.type === "image" ? <ImageInput label={field.label} value={valueOf(field)} onChange={(v) => put(field, v)} />
                      : field.type === "link" ? <input aria-label={field.label} list="be-all-links" value={valueOf(field)} onChange={(e) => put(field, e.target.value)} />
                      : <textarea aria-label={field.label} rows={4} value={valueOf(field)} onChange={(e) => put(field, e.target.value)} />}
                  </div>
                  {field.item && <div className="be-sum"><span>Item {field.item.index + 1} of {field.item.count}</span><span>{itemButtons(field)}</span></div>}
                  {field.id in edits && <button type="button" className="be-txt" onClick={() => put(field, field.value)}>Undo my changes here</button>}
                </>
              ) : <p className="be-hint">No block selected.</p>}
            </div>
          </>
        }
      >
        {doc.note && <div className="be-notice"><p>{doc.note}</p></div>}
        {groups.map(([name, fields], gi) => (
          <section className="be-locked" key={name} id={"be-part-" + gi} aria-label={name}>
            <h2 className="be-locklabel">{name}</h2>
            {fields.map((f) => {
              const starts = f.item && f.item.start !== lastItem;
              if (f.item) lastItem = f.item.start;
              const v = valueOf(f), kind = look(f);
              return (
                <div key={f.id} className={`be-field be-f-${kind}${sel === f.id ? " selected" : ""}${f.id in edits ? " changed" : ""}`} onFocus={() => { setSel(f.id); setTab("block"); }}>
                  {starts && <div className="be-itembar"><span>Item {f.item!.index + 1} of {f.item!.count}</span>{itemButtons(f)}</div>}
                  {kind === "image" ? (
                    <button type="button" className="be-pickimg" aria-label={`${title(f.label)}: choose another`} onClick={() => pick((u) => put(f, u))}><img src={imageUrl(v)} alt="" loading="lazy" /><span>Replace</span></button>
                  ) : kind === "small" ? (
                    <label className="be-mini"><span>{title(f.label)}</span><input data-own-undo list={f.type === "link" ? "be-all-links" : undefined} value={v} onChange={(e) => put(f, e.target.value)} /></label>
                  ) : f.options ? (
                    <label className="be-mini"><span>{title(f.label)}</span><select value={v} onChange={(e) => put(f, e.target.value)}>{f.options.map((o) => <option key={o}>{o}</option>)}</select></label>
                  ) : (
                    <RichText plain tag={/^h[1-4]$/.test(kind) ? (kind as "h2") : "div"} label={title(f.label)} value={v} placeholder={title(f.label)} onChange={(x) => put(f, x)} />
                  )}
                </div>
              );
            })}
          </section>
        ))}
        <datalist id="be-all-links">{pages.map((p) => <option key={p.path} value={p.path} />)}</datalist>
      </Shell>
      {seo && <Modal title="SEO" onClose={() => { setSeo(false); setDirty(count > 0); }}><SeoForm page={page} onSaved={onSaved} /></Modal>}
    </>
  );
}
