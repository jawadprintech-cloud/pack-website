// Every form submission (app/api/quote) is saved here and shown on the dashboard's Enquiries screen.
// They are kept in a private Postgres database (Neon), never in the GitHub repository, which is public.
// ENQUIRIES_DATABASE_URL is set by the database connected to the Vercel project (Production only).
import { neon } from "@neondatabase/serverless";

export const STATUSES = ["new", "read", "replied", "closed"] as const;
export type Status = (typeof STATUSES)[number];
export type EnquiryFile = { name: string; type: string; size: number };
export type EnquiryRow = {
  id: string; reference: string; created: string; form: string; page: string; name: string; email: string; phone: string;
  status: Status; emailed: boolean | null; file: string | null;
};
export type Enquiry = Omit<EnquiryRow, "file"> & { trashed: boolean; fields: [string, string][]; file: (EnquiryFile & { saved: boolean }) | null };
export type Filter = { q?: string; form?: string; status?: string; trash?: boolean; offset?: number; limit?: number };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export const enquiriesReady = () => !!process.env.ENQUIRIES_DATABASE_URL;

const PAGE = 50;
const EXPORT_MAX = 5000;
/** Uploaded files stop being saved at this total, so they cannot fill the database. They are still emailed. */
const FILES_MAX = 250 * 1024 * 1024;

async function run(text: string, params: unknown[] = [], ms = 10_000): Promise<Row[]> {
  const sql = neon(process.env.ENQUIRIES_DATABASE_URL!, { fetchOptions: { signal: AbortSignal.timeout(ms) } });
  return (await sql.query(text, params)) as Row[];
}

// The table is made the first time it is needed. A failed attempt is tried again on the next request.
let table: Promise<unknown> | null = null;
async function query(text: string, params?: unknown[], ms?: number) {
  table ??= run(`CREATE TABLE IF NOT EXISTS enquiries (
    id uuid PRIMARY KEY, reference text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    form text NOT NULL, page text NOT NULL, name text NOT NULL, email text NOT NULL, phone text NOT NULL,
    fields jsonb NOT NULL, status text NOT NULL DEFAULT 'new', emailed boolean,
    file_name text, file_type text, file_size integer, file_data bytea, trashed_at timestamptz
  )`).then(() => run("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS trashed_at timestamptz")) // for tables made before the trash was added
    .then(() => run("CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries (created_at DESC)"));
  try { await table; } catch (e) { table = null; throw e; }
  return run(text, params, ms);
}

const clean = (s: string, max: number) => s.replace(/\u0000/g, "").slice(0, max);

export async function saveEnquiry(e: { reference: string; form: string; page: string; name: string; email: string; phone: string; fields: [string, string][]; file?: EnquiryFile & { data: Buffer } }) {
  const id = crypto.randomUUID();
  await query(
    `INSERT INTO enquiries (id, reference, form, page, name, email, phone, fields, file_name, file_type, file_size, file_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11::integer,
       CASE WHEN $12::text IS NOT NULL AND (SELECT COALESCE(SUM(file_size), 0) FROM enquiries WHERE file_data IS NOT NULL) + $11::integer <= ${FILES_MAX}
         THEN decode($12::text, 'base64') END)`,
    [
      id, clean(e.reference, 40), clean(e.form, 60), clean(e.page, 300), clean(e.name, 300), clean(e.email, 320), clean(e.phone, 80),
      JSON.stringify(e.fields.slice(0, 80).map(([k, v]) => [clean(k, 120), clean(v, 10_000)])),
      e.file ? clean(e.file.name, 200) : null, e.file?.type ?? null, e.file?.size ?? null, e.file?.data.toString("base64") ?? null,
    ]
  );
  return id;
}
export const setEmailed = (id: string, ok: boolean) => query("UPDATE enquiries SET emailed = $2::text::boolean WHERE id = $1", [id, String(ok)]);

/** Enquiries in the trash are only listed when `trash` is true. */
function where({ q, form, status, trash }: Filter) {
  const parts = [trash === true ? "trashed_at IS NOT NULL" : "trashed_at IS NULL"], params: unknown[] = [];
  const text = typeof q === "string" ? q.trim().slice(0, 200) : "";
  if (text) {
    params.push("%" + text.replace(/[\\%_]/g, "\\$&") + "%");
    parts.push(`(name || ' ' || email || ' ' || phone || ' ' || reference || ' ' || page || ' ' || fields::text) ILIKE $${params.length}`);
  }
  if (typeof form === "string" && form) { params.push(form); parts.push(`form = $${params.length}`); }
  if (typeof status === "string" && status) { params.push(status); parts.push(`status = $${params.length}`); }
  return { sql: "WHERE " + parts.join(" AND "), params };
}
const COLUMNS = "id, reference, created_at, form, page, name, email, phone, status, emailed, file_name";
const rowOf = (r: Row): EnquiryRow => ({
  id: r.id, reference: r.reference, created: new Date(r.created_at).toISOString(), form: r.form, page: r.page,
  name: r.name, email: r.email, phone: r.phone, status: r.status, emailed: r.emailed, file: r.file_name,
});

export async function listEnquiries(filter: Filter) {
  const w = where(filter);
  const offset = Number.isInteger(filter.offset) && filter.offset! > 0 ? Math.min(filter.offset!, 1_000_000) : 0;
  const limit = Number.isInteger(filter.limit) && filter.limit! > 0 ? Math.min(filter.limit!, PAGE) : PAGE;
  const [rows, totals, forms, fresh, trashed] = await Promise.all([
    query(`SELECT ${COLUMNS} FROM enquiries ${w.sql} ORDER BY created_at DESC, id LIMIT ${limit} OFFSET ${offset}`, w.params),
    query(`SELECT COUNT(*)::int AS n FROM enquiries ${w.sql}`, w.params),
    query(`SELECT form, COUNT(*)::int AS n FROM enquiries ${where({ trash: filter.trash }).sql} GROUP BY form ORDER BY n DESC`),
    countNew(),
    query("SELECT COUNT(*)::int AS n FROM enquiries WHERE trashed_at IS NOT NULL"),
  ]);
  return { rows: rows.map(rowOf), total: totals[0].n as number, forms: forms.map((f) => ({ form: f.form as string, n: f.n as number })), fresh, trashed: trashed[0].n as number, offset, page: limit };
}
export const countNew = async () => (await query("SELECT COUNT(*)::int AS n FROM enquiries WHERE status = 'new' AND trashed_at IS NULL"))[0].n as number;

export async function getEnquiry(id: string): Promise<Enquiry | null> {
  const [r] = await query(`SELECT ${COLUMNS}, fields, file_type, file_size, file_data IS NOT NULL AS saved, trashed_at IS NOT NULL AS trashed FROM enquiries WHERE id = $1`, [id]);
  if (!r) return null;
  return { ...rowOf(r), trashed: r.trashed, fields: r.fields, file: r.file_name ? { name: r.file_name, type: r.file_type, size: r.file_size, saved: r.saved } : null };
}
export async function setStatus(id: string, status: Status) {
  return (await query("UPDATE enquiries SET status = $2 WHERE id = $1 RETURNING id", [id, status])).length > 0;
}
/** Moves an enquiry to the trash, or back out of it. Nothing is erased. */
export async function setTrashed(id: string, trashed: boolean) {
  return (await query(`UPDATE enquiries SET trashed_at = ${trashed ? "COALESCE(trashed_at, now())" : "NULL"} WHERE id = $1 RETURNING id`, [id])).length > 0;
}
/** Erases an enquiry for good. Only works for one that is in the trash. */
export async function deleteEnquiry(id: string) {
  return (await query("DELETE FROM enquiries WHERE id = $1 AND trashed_at IS NOT NULL RETURNING id", [id])).length > 0;
}
/** Erases everything in the trash and returns how many enquiries that was. */
export const emptyTrash = async () => (await query("DELETE FROM enquiries WHERE trashed_at IS NOT NULL RETURNING id")).length;
export async function enquiryFile(id: string) {
  const [r] = await query("SELECT file_name, encode(file_data, 'base64') AS data FROM enquiries WHERE id = $1 AND file_data IS NOT NULL", [id], 25_000);
  return r ? { name: r.file_name as string, data: Buffer.from(r.data, "base64") } : null;
}
/** Newest first, for the spreadsheet download. */
export async function exportEnquiries(filter: Filter) {
  const w = where(filter);
  const rows = await query(`SELECT ${COLUMNS}, fields FROM enquiries ${w.sql} ORDER BY created_at DESC, id LIMIT ${EXPORT_MAX}`, w.params, 25_000);
  return rows.map((r) => ({ ...rowOf(r), fields: r.fields as [string, string][] }));
}

/** Limits on enquiries sent through the A2A server (lib/packlegacy-a2a), which skips the security check. They cover the whole site. */
const A2A_LIMITS = { hour: 10, day: 50 };
const a2aUsed = new Map<string, number>();

/**
 * Counts one A2A enquiry and says whether it may be sent. The database stores only a count for each hour and day (UTC).
 * Each count goes up in one step, so enquiries sent at the same moment can't get past the limit. If the database can't
 * be used, each running copy of the site applies the same limits itself.
 */
export async function takeA2aQuoteSlot(now = new Date()): Promise<boolean> {
  const time = now.toISOString();
  const slots: [string, number][] = [["hour " + time.slice(0, 13), A2A_LIMITS.hour], ["day " + time.slice(0, 10), A2A_LIMITS.day]];
  if (enquiriesReady()) {
    try {
      await run("CREATE TABLE IF NOT EXISTS a2a_quote_counts (slot text PRIMARY KEY, used integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now())", [], 2000);
      for (const [slot, max] of slots) {
        const rows = await run(
          `INSERT INTO a2a_quote_counts (slot, used) VALUES ($1, 1)
           ON CONFLICT (slot) DO UPDATE SET used = a2a_quote_counts.used + 1 WHERE a2a_quote_counts.used < $2::integer RETURNING used`,
          [slot, max], 2000
        );
        if (!rows.length) return false;
      }
      await run("DELETE FROM a2a_quote_counts WHERE created_at < now() - interval '3 days'", [], 2000).catch(() => {});
      return true;
    } catch (err) {
      console.error("The A2A enquiry limit could not use the database:", err instanceof Error ? err.name : "unknown error");
    }
  }
  for (const key of a2aUsed.keys()) if (!slots.some(([slot]) => slot === key)) a2aUsed.delete(key);
  if (slots.some(([slot, max]) => (a2aUsed.get(slot) ?? 0) >= max)) return false;
  for (const [slot] of slots) a2aUsed.set(slot, (a2aUsed.get(slot) ?? 0) + 1);
  return true;
}
