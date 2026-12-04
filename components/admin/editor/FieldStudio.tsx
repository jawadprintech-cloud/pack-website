"use client";
// The editor for content written in the site's code: designed pages (Home, About…), toolkit pages, category details,
// header & footer, settings and the product page layout. Same look as StudioEditor.tsx: a header with status and
// Publish, and tabs (one per part of the page, then SEO and Schema when it is a page).
import { useEffect, useMemo, useState } from "react";
import { Auto, ImageInput, Loading, SeoForm, api, msg, useApp, useLoad, type Doc, type Field, type Page } from "../Dashboard";

type Edits = Record<string, string>; // field id → new value, per file
const title = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** How a field is shown, from its label. */
function look(f: Field) {
  if (f.options) return "select";
  if (f.type === "image") return "image";
  if (f.type === "link") return "link";
  if (/^(Image alt text|Accessible label|Placeholder|Link address|alt|aria-label|placeholder)$/i.test(f.label)) return "line";
  const h = /\(H([1-4])\)/.exec(f.label) || /^h([1-4])$/.exec(f.label);
  if (h) return "h" + h[1];
  if (/^(Link|Button) text$/.test(f.label) || /^(q|title|Question|Bold text|name)$/i.test(f.label)) return "line";
  return f.value.length < 70 && !f.value.includes("\n") ? "line" : "text";
}

type Props = { kind: string; slug: string; heading: string; back: [string, string]; page?: Page; pages?: Page[]; onSaved?: () => void };

export default function FieldStudio(p: Props) {
  const { value, error, reload } = useLoad<Doc[]>("content", { kind: p.kind, slug: p.slug });
  if (!value) return <div className="sd-page"><Loading error={error} /></div>;
  if (!value.length) return <div className="sd-page"><p className="ad-muted">There is no editable content here.</p><a href={p.back[0]}>← {p.back[1]}</a></div>;
  return <Studio key={value.map((d) => d.hash).join()} {...p} docs={value} reload={reload} />;
}

function Studio({ heading, back, page, pages, onSaved, docs, reload }: Props & { docs: Doc[]; reload: () => Promise<void> }) {
  const { toast, setDirty, reloadMedia } = useApp();
  const [tab, setTab] = useState<string>("0");
  const [edits, setEdits] = useState<Record<string, Edits>>({});
  const [busy, setBusy] = useState(false);
  const [seoDirty, setSeoDirty] = useState(false);
  const [schemaDirty, setSchemaDirty] = useState(false);
  const count = Object.values(edits).reduce((n, e) => n + Object.keys(e).length, 0);
  const dirty = count > 0 || seoDirty || schemaDirty;
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  const put = (d: Doc, f: Field, v: string) => setEdits((all) => {
    const mine = { ...all[d.file] };
    if (v === f.value) delete mine[f.id]; else mine[f.id] = v;
    return { ...all, [d.file]: mine };
  });
  const valueOf = (d: Doc, f: Field) => edits[d.file]?.[f.id] ?? f.value;
  const changedIn = (d: Doc) => d.fields.some((f) => f.id in (edits[d.file] || {}));

  const after = async (done: string) => {
    toast(done);
    reloadMedia();
    onSaved?.();
    await reload();
  };
  // Parts can share a file, so all edits to one file are saved together.
  const publish = async () => {
    if (busy || !count) return;
    setBusy(true);
    try {
      for (const [file, e] of Object.entries(edits)) {
        if (!Object.keys(e).length) continue;
        const hash = docs.find((d) => d.file === file)!.hash;
        await api("saveContent", { file, hash, edits: Object.entries(e).map(([id, value]) => ({ id, value })) });
      }
      setDirty(seoDirty || schemaDirty);
      await after("Published. The live site updates in about a minute.");
    } catch (e) { toast(msg(e), true); setBusy(false); }
  };
  const item = async (d: Doc, f: Field, op: "duplicate" | "remove") => {
    if (count) return toast("Publish or discard your changes first", true);
    if (op === "remove" && !confirm("Remove this item?")) return;
    setBusy(true);
    try { await api("item", { file: d.file, hash: d.hash, start: f.item!.start, op }); await after(op === "remove" ? "Removed" : "Duplicated"); }
    catch (e) { toast(msg(e), true); setBusy(false); }
  };

  const tabs: [string, string, boolean][] = [
    ...docs.map((d, i): [string, string, boolean] => [String(i), docs.length > 1 ? d.title : "Content", changedIn(d)]),
    ...(page ? ([["seo", "SEO", seoDirty], ["schema", "Schema", schemaDirty]] as [string, string, boolean][]) : []),
  ];
  const status = busy ? ["Publishing…", "busy"] : dirty ? ["Unsaved changes", "draft"] : ["Published", "live"];

  return (
    <div className="sd-page">
      <header className="sd-head">
        <a className="sd-back" href={back[0]}>← {back[1]}</a>
        <h1>{heading}</h1>
        <span className={`sd-status sd-${status[1]}`} role="status">{status[0]}</span>
        {page && <a className="ad-btn" href={page.path} target="_blank" rel="noreferrer">View page ↗</a>}
        {count > 0 && <button type="button" className="ad-btn" disabled={busy} onClick={() => { if (confirm("Discard your unsaved changes to the content?")) setEdits({}); }}>Discard</button>}
        <button type="button" className="ad-btn primary" disabled={busy || !count} onClick={publish} title={count ? `Publish ${count} change${count === 1 ? "" : "s"}` : "No changes to publish"}>{busy ? "Publishing…" : count ? `Publish (${count})` : "Publish"}</button>
      </header>

      {tabs.length > 1 && (
        <nav className="sd-tabs" role="tablist">
          {tabs.map(([id, name, changed]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}{changed ? " •" : ""}</button>)}
        </nav>
      )}

      {docs.map((d, i) => (
        <section key={d.file + i} hidden={tab !== String(i)} className="sd-panel">
          <Part doc={d} busy={busy} valueOf={(f) => valueOf(d, f)} changed={(f) => f.id in (edits[d.file] || {})} put={(f, v) => put(d, f, v)} item={(f, op) => item(d, f, op)} />
        </section>
      ))}
      {page && (
        <>
          <section hidden={tab !== "seo"} className="sd-panel"><SeoForm page={page} onSaved={() => onSaved?.()} part="seo" onDirty={setSeoDirty} /></section>
          <section hidden={tab !== "schema"} className="sd-panel"><SeoForm page={page} onSaved={() => onSaved?.()} part="schema" onDirty={setSchemaDirty} /></section>
        </>
      )}
      <datalist id="sd-all-links">{(pages || []).map((x) => <option key={x.path} value={x.path} />)}</datalist>
    </div>
  );
}

function Part({ doc, busy, valueOf, changed, put, item }: {
  doc: Doc; busy: boolean; valueOf: (f: Field) => string; changed: (f: Field) => boolean; put: (f: Field, v: string) => void; item: (f: Field, op: "duplicate" | "remove") => void;
}) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const m = new Map<string, Field[]>();
    const s = q.trim().toLowerCase();
    for (const f of doc.fields) if (!s || (f.value + " " + f.label + " " + f.group).toLowerCase().includes(s)) m.set(f.group, [...(m.get(f.group) || []), f]);
    // The part with the main heading comes first.
    const main = (g: [string, Field[]]) => g[1].some((f) => look(f) === "h1");
    return [...m].sort((a, b) => Number(main(b)) - Number(main(a)));
  }, [doc, q]);
  let lastItem = -1;
  return (
    <>
      {doc.note && <p className="sd-note">{doc.note}</p>}
      {doc.fields.length > 8 && <input className="ad-search" type="search" placeholder="Find text in this part" aria-label="Find text" value={q} onChange={(e) => setQ(e.target.value)} />}
      {groups.map(([name, fields]) => (
        <fieldset className="sd-group" key={name}>
          <legend>{name}</legend>
          {fields.map((f) => {
            const starts = f.item && f.item.start !== lastItem;
            if (f.item) lastItem = f.item.start;
            const v = valueOf(f), kind = look(f), mine = changed(f), label = title(f.label);
            const cls = mine ? "sd-changed" : "";
            return (
              <div key={f.id}>
                {starts && (
                  <div className="sd-item">
                    <span>Item {f.item!.index + 1} of {f.item!.count}</span>
                    <button type="button" className="ad-link" disabled={busy} onClick={() => item(f, "duplicate")}>Duplicate</button>
                    {f.item!.count > 1 && <button type="button" className="ad-link danger" disabled={busy} onClick={() => item(f, "remove")}>Remove</button>}
                  </div>
                )}
                <label className="sd-field">
                  <span>{label}{mine && <button type="button" className="ad-link" onClick={(e) => { e.preventDefault(); put(f, f.value); }}>Undo change</button>}</span>
                  {kind === "image" ? <ImageInput label={label} value={v} onChange={(x) => put(f, x)} />
                    : kind === "select" ? <select className={cls} value={v} onChange={(e) => put(f, e.target.value)}>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
                    : kind === "link" ? <input className={cls} list="sd-all-links" value={v} onChange={(e) => put(f, e.target.value)} />
                    : kind === "line" || /^h[1-4]$/.test(kind) ? <input className={`${cls} sd-${kind}`} value={v} onChange={(e) => put(f, e.target.value)} />
                    : <Auto label={label} value={v} changed={mine} onChange={(x) => put(f, x)} />}
                </label>
              </div>
            );
          })}
        </fieldset>
      ))}
      {!groups.length && <p className="ad-muted">Nothing matches.</p>}
    </>
  );
}
