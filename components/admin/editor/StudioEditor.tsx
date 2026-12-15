"use client";
// The page editor for posts, products, categories and custom pages: a simple form in tabs (Content, Media, Related
// products, SEO, Schema) with one word-processor text box (DocEditor.tsx). Saves through lib/admin/editor.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fromNative, toNative, type EBlock, type Format } from "@/lib/blocks";
import { faqsToText, textToFaqs, type Faq } from "@/lib/faqText";
import { dielineForProduct, dielineOffer, isDielinePath } from "@/lib/dielines";
import { Auto, ImageInput, Loading, SeoForm, Value, api, msg, nameOf, send, useApp, useLoad, type Page } from "../Dashboard";
import DocEditor, { type DocHandle } from "./DocEditor";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Loaded = { format: Format; title: string; blocks: unknown[]; meta: Record<string, Any>; hash: string };
/** What the editor opens with: the saved page, or unsaved work restored from this browser. */
type Start = { title: string; meta: Record<string, Any>; faqText: string | null; blocks: EBlock[] };
type Backup = Start & { hash: string; time: number };
type Tab = "content" | "media" | "related" | "seo" | "schema";

const KIND: Record<string, string> = { post: "Post", product: "Product", category: "Category", custom: "Page" };
const BACK: Record<string, [string, string]> = { post: ["posts", "Posts"], product: ["products", "Products"], category: ["categories", "Categories"], custom: ["pages", "Pages"] };
const TABS: Record<string, [Tab, string][]> = {
  product: [["content", "Content"], ["media", "Media"], ["related", "Related products"], ["seo", "SEO"], ["schema", "Schema"]],
  other: [["content", "Content"], ["seo", "SEO"], ["schema", "Schema"]],
};
const POST_CATEGORIES = ["Informative", "Box Types", "Packaging Ideas", "Addons"];
// Fields shown somewhere other than the main list.
const ELSEWHERE = new Set(["faqs", "specs", "gallery", "related", "metaTitle", "metaDescription", "dieline"]);
// Fields the site no longer shows: kept, but out of the way.
const UNUSED = new Set(["whyUs", "quickFaqs"]);
const LABELS: Record<string, string> = {
  name: "Name (menus and cards)", slug: "URL slug", category: "Category", updated: "Last updated", date: "Date",
  image: "Featured image", excerpt: "Excerpt (shown on the blog list)", overview: "Overview (summary box at the top)",
  hero: "Top of the page", takeaway: "Key takeaway", intro: "Introduction (one paragraph per line)",
  whatYouGet: "What you get (one point per line)", strong: "Bold line under the introduction",
  gridTitle: "Products heading", gridIntro: "Products introduction", whyTitle: "“Why us” heading", whyIntro: "“Why us” introduction",
  whyBullets: "“Why us” points", moqLabel: "Minimum order label", description: "Short description", lead: "Introduction",
};
const ONE_LINE = /^(name|slug|category|metaTitle|gridTitle|whyTitle|moqLabel|title)$/;

const backupKey = (kind: string, slug: string) => `pl-studio:${kind}:${slug}`;
const readBackup = (key: string): Backup | null => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
const dropBackup = (key: string) => { try { localStorage.removeItem(key); } catch { /* storage is off */ } };

export default function StudioEditor({ kind, slug, page, pages, onSaved }: { kind: string; slug: string; page: Page; pages: Page[]; onSaved: () => void }) {
  const { value, error, reload } = useLoad<Loaded>("editor", { kind, slug });
  const [start, setStart] = useState<Start | null>(null);
  const [round, setRound] = useState(0);
  if (!value) return <div className="sd-page"><Loading error={error} />{error && <a href="#">Back to the dashboard</a>}</div>;
  return (
    <Studio key={`${kind}|${slug}|${value.hash}|${round}`} kind={kind} slug={slug} page={page} pages={pages} data={value} start={start}
      restart={(s) => { setStart(s); setRound((n) => n + 1); }}
      onSaved={async () => { setStart(null); onSaved(); await reload(); }} />
  );
}

function Studio({ kind, slug, page, pages, data, start, restart, onSaved }: {
  kind: string; slug: string; page: Page; pages: Page[]; data: Loaded; start: Start | null; restart: (s: Start | null) => void; onSaved: () => Promise<void>;
}) {
  const { toast, go, setDirty } = useApp();
  const savedFaqText = Array.isArray(data.meta.faqs) ? faqsToText(data.meta.faqs) : null;
  const first = useMemo<Start>(() => start || { title: data.title, meta: data.meta, faqText: savedFaqText, blocks: fromNative(data.format, data.blocks) }, [start, data, savedFaqText]);
  const [tab, setTab] = useState<Tab>("content");
  const [title, setTitle] = useState(first.title);
  const [meta, setMetaState] = useState(first.meta);
  const [faqText, setFaqText] = useState(first.faqText);
  const [blocks, setBlocks] = useState(first.blocks);
  const [busy, setBusy] = useState(false);
  const [seoDirty, setSeoDirty] = useState(false);
  const [schemaDirty, setSchemaDirty] = useState(false);
  const doc = useRef<DocHandle>(null);
  const key = backupKey(kind, slug);
  const [backup, setBackup] = useState<Backup | null>(() => (start ? null : readBackup(key)));

  const savedBody = useMemo(() => JSON.stringify(data.blocks), [data.blocks]);
  const bodyChanged = useMemo(() => JSON.stringify(toNative(data.format, blocks)) !== savedBody, [blocks, data.format, savedBody]);
  const contentDirty = title !== data.title || JSON.stringify(meta) !== JSON.stringify(data.meta) || faqText !== savedFaqText || bodyChanged;
  const dirty = contentDirty || seoDirty || schemaDirty;
  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  // Unsaved content is kept in this browser, in case the page closes or the connection drops.
  useEffect(() => {
    if (!contentDirty || backup) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(key, JSON.stringify({ hash: data.hash, time: Date.now(), title, meta, faqText, blocks } satisfies Backup)); } catch { /* storage is full or off */ }
    }, 1000);
    return () => clearTimeout(t);
  }, [contentDirty, backup, key, data.hash, title, meta, faqText, blocks]);

  const setMeta = useCallback((k: string, v: Any) => setMetaState((m) => ({ ...m, [k]: v })), []);
  const faqs = useMemo(() => (faqText === null ? null : textToFaqs(faqText)), [faqText]);

  const publish = async () => {
    if (busy) return;
    if (!title.trim()) { setTab("content"); return toast("Add a title first", true); }
    if (faqs && faqText !== savedFaqText && faqs.errors.length) { setTab("content"); document.getElementById("sd-faqs")?.scrollIntoView({ block: "center" }); return toast(faqs.errors[0], true); }
    const list = doc.current?.read() ?? blocks;
    const sent = { ...meta, ...(faqs && faqText !== savedFaqText ? { faqs: faqs.faqs } : {}) };
    setBusy(true);
    try {
      const res: { slug: string; hash: string } = await api("saveEditor", { kind, slug, hash: data.hash, doc: { title, meta: sent, blocks: toNative(data.format, list) } });
      dropBackup(key);
      setDirty(seoDirty || schemaDirty);
      toast(`${KIND[kind]} published. The live site updates in about a minute.`);
      if (res.slug !== slug) { setDirty(false); go(`edit|${kind}|${res.slug}`); return; }
      await onSaved();
    } catch (e) { toast(msg(e), true); setBusy(false); }
  };
  const discard = () => {
    if (!confirm("Discard your unsaved changes to the content?")) return;
    dropBackup(key);
    restart(null);
  };

  const links = useMemo(() => pages.map((p) => p.path), [pages]);
  const tabs = TABS[kind === "product" ? "product" : "other"];
  const status = busy ? ["Publishing…", "busy"] : dirty ? ["Unsaved changes", "draft"] : ["Published", "live"];
  // A product shows its introduction only when it has no text for the top of the page.
  const notShown = (k: string) => UNUSED.has(k) || (kind === "product" && k === "intro" && !!meta.hero);
  const fields = Object.keys(meta).filter((k) => !ELSEWHERE.has(k) && !notShown(k));
  const unused = Object.keys(meta).filter(notShown);

  return (
    <div className="sd-page">
      <header className="sd-head">
        <a className="sd-back" href={"#" + (BACK[kind] || BACK.custom)[0]}>← {(BACK[kind] || BACK.custom)[1]}</a>
        <h1>{title || "Untitled"}</h1>
        <span className={`sd-status sd-${status[1]}`} role="status">{status[0]}</span>
        <a className="ad-btn" href={page.path} target="_blank" rel="noreferrer">View page ↗</a>
        {contentDirty && <button type="button" className="ad-btn" disabled={busy} onClick={discard}>Discard</button>}
        <button type="button" className="ad-btn primary" disabled={busy || !contentDirty} onClick={publish} title={contentDirty ? "Save and publish the content" : "No content changes to publish"}>{busy ? "Publishing…" : "Publish"}</button>
      </header>

      {backup && (
        <div className="sd-notice" role="alert">
          <p><b>There is unsaved work from {new Date(backup.time).toLocaleString()}.</b> {backup.hash !== data.hash && "The page has been published since then, so restoring this may undo those newer changes."}</p>
          <button type="button" className="ad-btn primary" onClick={() => { const { hash: _h, time: _t, ...s } = backup; void _h; void _t; restart({ ...s, meta: { ...data.meta, ...s.meta } }); }}>Restore it</button>
          <button type="button" className="ad-btn" onClick={() => { dropBackup(key); setBackup(null); }}>Delete it</button>
        </div>
      )}

      <nav className="sd-tabs" role="tablist">
        {tabs.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {name}{(id === "seo" && seoDirty) || (id === "schema" && schemaDirty) ? " •" : ""}
          </button>
        ))}
      </nav>

      <section hidden={tab !== "content"} className="sd-panel">
        <label className="sd-field">
          <span>{kind === "product" ? "Product name (page heading)" : kind === "category" ? "Page heading" : "Title"} <Count n={title.length} max={70} /></span>
          <input className="sd-title" value={title} onChange={(e) => setTitle(e.target.value.replace(/\s*\n\s*/g, " "))} />
        </label>
        {kind === "category" && <p className="ad-muted">Specifications, the product list and shared sections are on the <a className="sd-a" href={`#fields|category|${slug}`}>category details screen</a>.</p>}
        {fields.filter((k) => k !== "hero").map((k) => <Field key={k} k={k} v={meta[k]} kind={kind} onChange={(v) => setMeta(k, v)} />)}
        {meta.hero && typeof meta.hero === "object" && (
          <fieldset className="sd-group">
            <legend>{LABELS.hero}</legend>
            {Array.isArray(meta.hero.body) && <Lines label="Text under the heading (one paragraph per line)" value={meta.hero.body} onChange={(body) => setMeta("hero", { ...meta.hero, body })} />}
            {typeof meta.hero.cta === "string" && <label className="sd-field"><span>Closing line</span><Auto label="Closing line" value={meta.hero.cta} onChange={(cta) => setMeta("hero", { ...meta.hero, cta })} /></label>}
          </fieldset>
        )}

        <div className="sd-field">
          <span>{kind === "product" ? "Description" : "Content"}</span>
          <DocEditor ref={doc} format={data.format} blocks={first.blocks} links={links} onChange={setBlocks} />
        </div>

        {Array.isArray(meta.specs) && (
          <fieldset className="sd-group">
            <legend>Specifications</legend>
            <Pairs value={meta.specs} labels={["Label", "Value"]} onChange={(v) => setMeta("specs", v)} />
          </fieldset>
        )}
        {faqText !== null && faqs && <FaqBox text={faqText} savedText={savedFaqText!} result={faqs} onChange={setFaqText} />}
        {unused.length > 0 && (
          <details className="ad-card">
            <summary>Fields not shown on the site</summary>
            {unused.map((k) => <div className="ad-field" key={k}><span className="ad-label">{nameOf(k)}</span><Value k={k} v={meta[k]} kind={kind} onChange={(v) => setMeta(k, v)} /></div>)}
          </details>
        )}
      </section>

      {kind === "product" && (
        <>
          <section hidden={tab !== "media"} className="sd-panel">
            <h2>Product images</h2>
            <p className="ad-muted">The first image is the main one: it shows first on the page and on product cards. Use the arrows to change the order.</p>
            {Array.isArray(meta.gallery) && <Value k="gallery" v={meta.gallery} kind={kind} onChange={(v) => setMeta("gallery", v)} />}
            <DielineField
              value={typeof meta.dieline === "string" ? meta.dieline : ""}
              builtIn={dielineOffer(page.path, dielineForProduct(slug, String(meta.category || "")), title)}
              onChange={(v) => setMetaState((m) => {
                const next = { ...m };
                // Removing a PDF that was never published leaves the product as it was.
                if (v || "dieline" in data.meta) next.dieline = v; else delete next.dieline;
                return next;
              })}
            />
          </section>
          <section hidden={tab !== "related"} className="sd-panel">
            <Related value={Array.isArray(meta.related) ? meta.related : []} pages={pages} self={page.path} onChange={(v) => setMeta("related", v)} />
          </section>
        </>
      )}

      <section hidden={tab !== "seo"} className="sd-panel">
        {kind === "product" && (
          <fieldset className="sd-group">
            <legend>Default search title and description</legend>
            <p className="ad-muted">Stored with the product and saved with <b>Publish</b>. The boxes below override them.</p>
            {"metaTitle" in meta && <label className="sd-field"><span>Default SEO title <Count n={String(meta.metaTitle || "").length} max={60} /></span><input value={meta.metaTitle || ""} onChange={(e) => setMeta("metaTitle", e.target.value)} /></label>}
            {"metaDescription" in meta && <label className="sd-field"><span>Default SEO description <Count n={String(meta.metaDescription || "").length} max={160} /></span><Auto label="Default SEO description" value={meta.metaDescription || ""} onChange={(v) => setMeta("metaDescription", v)} /></label>}
          </fieldset>
        )}
        <SeoForm page={page} onSaved={onSaved} part="seo" onDirty={setSeoDirty} />
      </section>
      <section hidden={tab !== "schema"} className="sd-panel">
        <SeoForm page={page} onSaved={onSaved} part="schema" onDirty={setSchemaDirty} />
      </section>
    </div>
  );
}

/** The product's dieline template: the PDF behind "Download Templates" in its quote form. Saved with Publish. */
function DielineField({ value, builtIn, onChange }: { value: string; builtIn: { url: string; file: string } | null; onChange: (v: string) => void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const upload = async (file?: File) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) return toast("Choose a PDF file", true);
    if (file.size > 25 * 1024 * 1024) return toast("The PDF can be up to 25 MB", true);
    const form = new FormData();
    form.set("file", file);
    form.set("folder", "pages/dielines/custom");
    setBusy(true);
    try {
      const url: string = await send(form);
      if (!isDielinePath(url)) throw new Error("The PDF could not be saved");
      onChange(url);
      toast("PDF uploaded. Press Publish to use it on the page.");
    } catch (e) { toast(msg(e), true); }
    setBusy(false);
  };
  return (
    <fieldset className="sd-group">
      <legend>Dieline template (PDF)</legend>
      <p className="ad-muted">The file customers view or download from <b>Download Templates</b> in this product’s quote form. Saved with <b>Publish</b>.</p>
      {value
        ? <p>Uploaded PDF: <a className="sd-a" href={value} target="_blank" rel="noreferrer">{decodeURIComponent(value.split("/").pop() || value)}</a></p>
        : builtIn
          ? <p>Using the built-in template: <a className="sd-a" href={builtIn.url} target="_blank" rel="noreferrer">{builtIn.url.split("/").pop()}</a>. Customers save it as <b>{builtIn.file}</b>.</p>
          : <p>No template: the quote form links to the free dieline templates page.</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label className="ad-btn">{busy ? "Uploading…" : value ? "Replace PDF" : "Upload PDF"}<input className="ad-sr" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {value && <button type="button" className="ad-btn" disabled={busy} onClick={() => onChange("")}>Remove PDF{builtIn ? " (use the built-in template)" : ""}</button>}
      </div>
    </fieldset>
  );
}

const Count = ({ n, max }: { n: number; max: number }) => <small className={n > max ? "ad-over" : "ad-muted"}>{n} / {max}</small>;

/** One page setting, with the input that suits it. */
function Field({ k, v, kind, onChange }: { k: string; v: Any; kind: string; onChange: (v: Any) => void }) {
  const label = LABELS[k] || nameOf(k);
  if (typeof v === "string") {
    const input =
      k === "image" ? <ImageInput label={label} value={v} onChange={onChange} />
      : k === "date" || k === "updated" ? <input type="date" value={v} onChange={(e) => onChange(e.target.value)} />
      : k === "category" && kind === "post" ? <select value={v} onChange={(e) => onChange(e.target.value)}>{POST_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      : ONE_LINE.test(k) ? <input value={v} onChange={(e) => onChange(e.target.value)} />
      : <Auto label={label} value={v} onChange={onChange} />;
    return (
      <label className="sd-field">
        <span>{label} {k === "excerpt" && <Count n={v.length} max={160} />}</span>
        {input}
        {k === "slug" && <small className="ad-muted">Changing it moves the page to a new address. Add a redirect from the old one.</small>}
      </label>
    );
  }
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return <Lines label={label} value={v} onChange={onChange} />;
  if (Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === 2)) return <fieldset className="sd-group"><legend>{label}</legend><Pairs value={v} labels={["Bold start", "Text"]} onChange={onChange} /></fieldset>;
  return <div className="sd-field"><span>{label}</span><Value k={k} v={v} kind={kind} onChange={onChange} /></div>;
}

/** A list of short texts typed one per line. */
function Lines({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="sd-field">
      <span>{label}</span>
      <Auto label={label} value={text} onChange={(t) => {
        setText(t);
        const next = t.split("\n").map((l) => l.trim()).filter(Boolean);
        if (JSON.stringify(next) !== JSON.stringify(value)) onChange(next);
      }} />
    </label>
  );
}

/** Rows of two texts: specifications, “why us” points. */
function Pairs({ value, labels, onChange }: { value: [string, string][]; labels: [string, string]; onChange: (v: [string, string][]) => void }) {
  const set = (i: number, j: 0 | 1, s: string) => onChange(value.map((r, n) => (n === i ? (j ? [r[0], s] : [s, r[1]]) : r)));
  const move = (i: number, by: number) => { const n = [...value]; [n[i], n[i + by]] = [n[i + by], n[i]]; onChange(n); };
  return (
    <div className="sd-pairs">
      <div className="sd-pair sd-pair-head"><span>{labels[0]}</span><span>{labels[1]}</span><span /></div>
      {value.map((r, i) => (
        <div className="sd-pair" key={i}>
          <input aria-label={`${labels[0]} ${i + 1}`} value={r[0]} onChange={(e) => set(i, 0, e.target.value)} />
          <input aria-label={`${labels[1]} ${i + 1}`} value={r[1]} onChange={(e) => set(i, 1, e.target.value)} />
          <span className="ad-rowbtns">
            <button type="button" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}>↑</button>
            <button type="button" aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" aria-label="Remove" onClick={() => onChange(value.filter((_, n) => n !== i))}>×</button>
          </span>
        </div>
      ))}
      <button type="button" className="ad-btn" onClick={() => onChange([...value, ["", ""]])}>+ Add a row</button>
    </div>
  );
}

/** FAQs as plain text: a question on one line, its answer below, an empty line between them (lib/faqText.ts). */
function FaqBox({ text, savedText, result, onChange }: { text: string; savedText: string; result: { faqs: Faq[]; errors: string[] }; onChange: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const changed = text !== savedText;
  return (
    <fieldset className="sd-group" id="sd-faqs">
      <legend>FAQs</legend>
      <p className="ad-muted">Type each question on its own line with the answer on the next line, and leave an empty line before the next question. “Q:” and “A:” labels also work. Paste from Word or Google Docs is fine.</p>
      <textarea className="sd-faq" rows={Math.min(30, Math.max(8, text.split("\n").length + 1))} spellCheck value={text} onChange={(e) => onChange(e.target.value)}
        placeholder={"What is the minimum order?\nThe minimum order is 100 boxes.\n\nHow long does delivery take?\nAbout 8 to 10 working days."} aria-invalid={changed && result.errors.length > 0} />
      <p className={changed && result.errors.length ? "ad-error" : "ad-ok"} role="status">
        {result.faqs.length} FAQ{result.faqs.length === 1 ? "" : "s"} detected{changed && result.errors.length ? `: ${result.errors.length} to fix` : ""}.
        {" "}<button type="button" className="ad-link" onClick={() => setOpen(!open)}>{open ? "Hide preview" : "Preview"}</button>
      </p>
      {changed && result.errors.length > 0 && <ul className="ad-error">{result.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>}
      {open && (
        <ol className="sd-faq-preview">
          {result.faqs.map((f, i) => <li key={i}><b>{f.q || "(no question)"}</b><p>{f.a || "(no answer)"}</p></li>)}
        </ol>
      )}
    </fieldset>
  );
}

type Card = { name: string; href: string; img: string };
/** Up to four product cards under the page. Empty slots are filled with products from the same category. */
function Related({ value, pages, self, onChange }: { value: Card[]; pages: Page[]; self: string; onChange: (v: Card[]) => void }) {
  const products = pages.filter((p) => p.kind === "product" && p.path !== self).sort((a, b) => a.title.localeCompare(b.title));
  const slots = Math.max(4, value.length);
  const set = (i: number, href: string) => {
    const list: (Card | null)[] = Array.from({ length: slots }, (_, n) => value[n] || null);
    const p = products.find((x) => x.path === href);
    list[i] = href ? (p ? { name: p.title.replace(/^Custom\s+/, ""), href: p.path, img: p.image || "" } : value[i]) : null;
    onChange(list.filter((c): c is Card => !!c));
  };
  return (
    <>
      <h2>Related products</h2>
      <p className="ad-muted">Choose up to four products to show under this one, saved with <b>Publish</b>. Any slot left on “Automatic” is filled with a product from the same category.</p>
      <div className="sd-related">
        {Array.from({ length: slots }, (_, i) => {
          const c = value[i];
          const known = c && products.some((p) => p.path === c.href);
          return (
            <div className="sd-card" key={i}>
              {c?.img ? <img src={c.img} alt="" loading="lazy" /> : <div className="sd-card-auto">Automatic</div>}
              <select aria-label={`Related product ${i + 1}`} value={c?.href || ""} onChange={(e) => set(i, e.target.value)}>
                <option value="">Automatic</option>
                {c && !known && <option value={c.href}>{c.name}</option>}
                {products.map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}
              </select>
            </div>
          );
        })}
      </div>
      {value.length > 0 && <button type="button" className="ad-btn" onClick={() => onChange([])}>Use automatic recommendations for all</button>}
    </>
  );
}
