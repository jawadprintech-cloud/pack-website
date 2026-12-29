"use client";
// Enquiries screen of the dashboard: every form sent from the site (lib/enquiries.ts).
import { useEffect, useState } from "react";
import type { Enquiry, EnquiryRow, Status } from "@/lib/enquiries";
import { allFields } from "@/lib/enquiryFields";
import { Head, Loading, Modal, api, msg, useApp } from "./Dashboard";

type List = { ready: false } | { ready: true; rows: EnquiryRow[]; total: number; forms: { form: string; n: number }[]; fresh: number; trashed: number; offset: number; page: number };

const STATUS: Record<Status, string> = { new: "New", read: "Read", replied: "Replied", closed: "Closed" };
const FORMS: Record<string, string> = { quote: "Quote", contact: "Contact", dieline: "Dieline", "sample-kit": "Sample kit", review: "Review" };
const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const formName = (f: string) => FORMS[f] || title(f);
const when = (s: string) => new Date(s).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const fileSize = (n: number) => (n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
/** Tells the menu that the number of new enquiries may have changed. */
const changed = () => dispatchEvent(new Event("pl-enquiries"));
type Who = { id: string; name: string; email: string };
const who = (e: Who) => e.name || e.email || "this customer";

/** Moving to the trash, restoring and deleting forever, for the list and the enquiry window. Each returns true when it worked. */
function useTrash() {
  const { toast } = useApp();
  const act = async (action: string, id: string, done: string) => {
    try { await api(action, { id }); toast(done); return true; } catch (x) { toast(msg(x), true); return false; }
  };
  return {
    trash: (e: Who) => act("trashEnquiry", e.id, "Moved to trash"),
    restore: (e: Who) => act("restoreEnquiry", e.id, "Enquiry restored"),
    erase: async (e: Who) => confirm(`Delete the enquiry from ${who(e)} forever? This cannot be undone.`) && act("deleteEnquiry", e.id, "Enquiry deleted forever"),
  };
}

export default function Enquiries() {
  const { toast } = useApp();
  const [value, setValue] = useState<List | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState({ q: "", form: "", status: "", trash: false, offset: 0 });
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actions = useTrash();

  // Search once typing pauses.
  useEffect(() => {
    const t = setTimeout(() => setFilter((f) => (f.q === text ? f : { ...f, q: text, offset: 0 })), 350);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    let current = true;
    api("enquiries", filter)
      .then((v: List) => {
        if (!current) return;
        setError("");
        // The last page can become empty after deleting.
        if (v.ready && !v.rows.length && v.offset) return setFilter((f) => ({ ...f, offset: Math.max(0, v.offset - v.page) }));
        setValue(v);
      })
      .catch((e) => { if (current) setError(msg(e)); });
    return () => { current = false; };
  }, [filter, tick]);

  const reload = () => { setTick((n) => n + 1); changed(); };
  const show = (trash: boolean) => { setText(""); setFilter({ q: "", form: "", status: "", trash, offset: 0 }); };
  const run = async (action: () => Promise<boolean>) => {
    setBusy(true);
    if (await action()) reload();
    setBusy(false);
  };
  const emptyTrash = (n: number) => run(async () => {
    if (!confirm(`Delete ${n === 1 ? "the enquiry" : `all ${n} enquiries`} in the trash forever? This cannot be undone.`)) return false;
    try { await api("emptyEnquiryTrash"); toast("Trash emptied"); return true; } catch (e) { toast(msg(e), true); return false; }
  });
  const download = async () => {
    setBusy(true);
    try {
      const csv: string = await api("exportEnquiries", filter);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `enquiries-${filter.trash ? "trash-" : ""}${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { toast(msg(e), true); }
    setBusy(false);
  };

  if (!value) return <><Head title="Enquiries" /><Loading error={error} />{error && <button className="ad-btn" onClick={reload}>Try again</button>}</>;
  if (!value.ready)
    return (
      <>
        <Head title="Enquiries" />
        <div className="ad-empty">
          <strong>Enquiries are in the live dashboard</strong>
          <p className="ad-muted">Customer details are kept in a private database that only the live site can open.</p>
          <a className="ad-btn primary" href="https://packlegacy.com/admin/#enquiries" target="_blank" rel="noreferrer">Open the live dashboard ↗</a>
        </div>
      </>
    );

  const filtered = !!(filter.q || filter.form || filter.status);
  return (
    <>
      <Head title="Enquiries">
        <button className="ad-btn" onClick={reload}>Refresh</button>
        <button className="ad-btn" disabled={busy || !value.total} onClick={download}>Download spreadsheet</button>
        {filter.trash && <button className="ad-btn danger" disabled={busy || !value.trashed} onClick={() => emptyTrash(value.trashed)}>Empty trash</button>}
      </Head>
      <div className="ad-tabs">
        <button aria-pressed={!filter.trash} onClick={() => show(false)}>Enquiries</button>
        <button aria-pressed={filter.trash} onClick={() => show(true)}>Trash{value.trashed > 0 && ` (${value.trashed})`}</button>
      </div>
      {filter.trash && <p className="ad-muted">Enquiries stay here until you restore them or delete them forever.</p>}
      <div className="ad-bar">
        <input className="ad-search" type="search" placeholder="Search name, email, phone, message…" aria-label="Search enquiries" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Form" value={filter.form} onChange={(e) => setFilter({ ...filter, form: e.target.value, offset: 0 })}>
          <option value="">All forms</option>
          {value.forms.map((f) => <option key={f.form} value={f.form}>{formName(f.form)} ({f.n})</option>)}
        </select>
        <select aria-label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value, offset: 0 })}>
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}{k === "new" && value.fresh ? ` (${value.fresh})` : ""}</option>)}
        </select>
      </div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {value.rows.length ? (
        <Table rows={value.rows} onOpen={setOpen} actions={(r) => filter.trash ? (
          <>
            <button className="ad-btn" disabled={busy} onClick={() => run(() => actions.restore(r))} aria-label={`Restore the enquiry from ${who(r)}`}>Restore</button>
            <button className="ad-btn danger" disabled={busy} onClick={() => run(() => actions.erase(r))} aria-label={`Delete the enquiry from ${who(r)} forever`}>Delete forever</button>
          </>
        ) : <button className="ad-btn" disabled={busy} onClick={() => run(() => actions.trash(r))} aria-label={`Move the enquiry from ${who(r)} to trash`}>Trash</button>} />
      ) : filter.trash && !filtered ? (
        <div className="ad-empty"><strong>The trash is empty</strong><p className="ad-muted">Enquiries you move to the trash will appear here.</p></div>
      ) : (
        <div className="ad-empty"><strong>{filtered ? "Nothing matches" : "No enquiries yet"}</strong><p className="ad-muted">{filtered ? "Try another search or filter." : "Forms sent from the site will appear here. Earlier ones are in your email inbox."}</p></div>
      )}
      {value.total > value.page && (
        <div className="ad-bar ad-pages">
          <button className="ad-btn" disabled={!value.offset} onClick={() => setFilter({ ...filter, offset: value.offset - value.page })}>← Newer</button>
          <span className="ad-muted">{value.offset + 1}–{value.offset + value.rows.length} of {value.total}</span>
          <button className="ad-btn" disabled={value.offset + value.rows.length >= value.total} onClick={() => setFilter({ ...filter, offset: value.offset + value.page })}>Older →</button>
        </div>
      )}
      {open && <Modal title="Enquiry" onClose={() => setOpen(null)}><Detail id={open} onChanged={reload} onGone={() => { setOpen(null); reload(); }} /></Modal>}
    </>
  );
}

function Table({ rows, onOpen, actions }: { rows: EnquiryRow[]; onOpen: (id: string) => void; actions?: (r: EnquiryRow) => React.ReactNode }) {
  return (
    <table className="ad-table ad-enq">
      <thead><tr><th>Received</th><th>Customer</th><th>Form</th><th>Page</th><th>Status</th>{actions && <th>Actions</th>}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={r.status === "new" ? "new" : ""}>
            <td>{when(r.created)}</td>
            <td><button className="ad-link strong" onClick={() => onOpen(r.id)}>{r.name || r.email || "No name"}</button><br /><span className="ad-muted">{[r.name && r.email, r.phone].filter(Boolean).join(" · ")}</span></td>
            <td>{formName(r.form)}{r.file && <span title={r.file}> 📎</span>}</td>
            <td className="ad-muted">{r.page}</td>
            <td><span className={"ad-tag st-" + r.status}>{STATUS[r.status]}</span>{r.emailed === false && <span className="ad-tag warn">Email not sent</span>}</td>
            {actions && <td className="ad-enq-act">{actions(r)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The newest enquiries, for the Dashboard. It loads by itself, so a database problem never affects the rest. */
export function LatestEnquiries() {
  const [value, setValue] = useState<List | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    const load = () => {
      if (document.hidden) return;
      api("enquiries", { limit: 5 }).then((v: List) => { if (current) { setValue(v); setError(""); } }).catch((e) => { if (current) setError(msg(e)); });
    };
    load();
    const t = setInterval(load, 120_000);
    addEventListener("pl-enquiries", load);
    return () => { current = false; clearInterval(t); removeEventListener("pl-enquiries", load); };
  }, []);
  return (
    <section className="ad-card ad-latest">
      <div className="ad-head"><h2>Latest enquiries {value?.ready && value.fresh > 0 && <span className="ad-count">{value.fresh} new</span>}</h2><a className="ad-btn" href="#enquiries">See all{value?.ready && value.total > 0 && ` (${value.total})`}</a></div>
      {error && <p className="ad-error" role="alert">{error}</p>}
      {!value ? !error && <p className="ad-muted">Loading…</p>
        : !value.ready ? <p className="ad-muted">Customer enquiries are only shown in the <a className="ad-link" href="https://packlegacy.com/admin/" target="_blank" rel="noreferrer">live dashboard ↗</a></p>
        : value.rows.length ? <Table rows={value.rows} onOpen={setOpen} />
        : <p className="ad-muted">No enquiries yet. Forms sent from the site will appear here.</p>}
      {open && <Modal title="Enquiry" onClose={() => setOpen(null)}><Detail id={open} onChanged={changed} onGone={() => { setOpen(null); changed(); }} /></Modal>}
    </section>
  );
}

/** onGone runs when the enquiry leaves the list it was opened from (moved to the trash, restored or deleted). */
function Detail({ id, onChanged, onGone }: { id: string; onChanged: () => void; onGone: () => void }) {
  const { toast } = useApp();
  const actions = useTrash();
  const [e, setE] = useState<Enquiry | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    api("enquiry", { id })
      .then(async (v: Enquiry) => {
        if (!current) return;
        setE(v);
        if (v.status !== "new" || v.trashed) return;
        // Opening a new enquiry marks it as read, unless it is in the trash.
        await api("setEnquiry", { id, status: "read" });
        if (current) setE((x) => x && { ...x, status: "read" });
        onChanged();
      })
      .catch((x) => { if (current) setError(msg(x)); });
    return () => { current = false; };
    // Only when another enquiry is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!e) return <Loading error={error} />;
  const set = async (status: Status) => {
    setBusy(true);
    try { await api("setEnquiry", { id, status }); setE({ ...e, status }); onChanged(); } catch (x) { toast(msg(x), true); }
    setBusy(false);
  };
  const leave = async (action: (e: Who) => Promise<boolean>) => {
    setBusy(true);
    if (await action(e)) onGone();
    else setBusy(false);
  };
  const show = (key: string, v: string) => {
    if (key === "artwork" && e.file) return e.file.saved ? <a href={`/admin/api/?file=${e.id}`} download>{e.file.name} ({fileSize(e.file.size)})</a> : <>{e.file.name} <span className="ad-muted">(only in your email inbox: file storage is full)</span></>;
    if (!v) return <span className="ad-blank">{key === "artwork" ? "No file attached" : "Not provided"}</span>;
    if (key === "email") return <a href={"mailto:" + encodeURIComponent(v)}>{v}</a>;
    if (key === "phone") return <a href={"tel:" + v.replace(/[^\d+]/g, "")}>{v}</a>;
    if (key === "rating" && /^[1-5]$/.test(v)) return `${v} out of 5`;
    return v;
  };
  const subject = encodeURIComponent(`Your Pack Legacy enquiry ${e.reference}`.trim());
  return (
    <div className="ad-enquiry">
      {e.trashed && <p className="ad-note">This enquiry is in the trash.</p>}
      {e.emailed === false && <p className="ad-note">This enquiry could not be emailed to your inbox, so it is only shown here.</p>}
      {e.emailed === null && <p className="ad-note">It is not known whether this enquiry reached your inbox.</p>}
      <dl>
        <dt>Received</dt><dd>{when(e.created)}</dd>
        <dt>Reference</dt><dd>{e.reference}</dd>
        <dt>Form</dt><dd>{formName(e.form)}</dd>
        {e.page && <><dt>Page</dt><dd>{/^\/(?!\/)/.test(e.page) ? <a href={e.page} target="_blank" rel="noreferrer">{e.page}</a> : e.page}</dd></>}
        {allFields(e).map(({ key, label, value }) => <div key={key} className="ad-pair"><dt>{label}</dt><dd>{show(key, value)}</dd></div>)}
      </dl>
      <div className="ad-bar">
        {e.email && <a className="ad-btn primary" href={`mailto:${encodeURIComponent(e.email)}?subject=${subject}`}>Reply by email</a>}
        <label>Status <select value={e.status} disabled={busy} onChange={(x) => set(x.target.value as Status)}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {e.trashed ? (
          <>
            <button className="ad-btn" disabled={busy} onClick={() => leave(actions.restore)}>Restore</button>
            <button className="ad-btn danger" disabled={busy} onClick={() => leave(actions.erase)}>Delete forever</button>
          </>
        ) : <button className="ad-btn danger" disabled={busy} onClick={() => leave(actions.trash)}>Move to trash</button>}
      </div>
    </div>
  );
}
