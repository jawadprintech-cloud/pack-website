// Dashboard access to form submissions (lib/enquiries.ts). Every caller has already checked the login.
import * as store from "@/lib/enquiries";
import { COLUMNS, fieldLabel, fieldValues } from "@/lib/enquiryFields";
import { AdminError } from "./store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const idOf = (id: unknown) => {
  if (typeof id !== "string" || !UUID.test(id)) throw new AdminError("Not found", 404);
  return id;
};
/** Database errors can mention customer details, so they are never sent to the browser or written to the logs. */
async function safely<T>(fn: () => Promise<T>): Promise<T> {
  if (!store.enquiriesReady()) throw new AdminError("Enquiries are only available in the live dashboard", 503);
  try { return await fn(); }
  catch (e) {
    if (e instanceof AdminError) throw e;
    console.error("Enquiries database error:", e instanceof Error ? e.name : "unknown");
    throw new AdminError("The enquiries could not be loaded. Please try again.", 503);
  }
}

export const list = async (filter: store.Filter) => (store.enquiriesReady() ? { ready: true as const, ...(await safely(() => store.listEnquiries(filter))) } : { ready: false as const });
/** The number shown in the menu. It must never stop the rest of the dashboard from working. */
export const count = async () => (store.enquiriesReady() ? store.countNew().catch(() => null) : null);

export const get = (id: unknown) => safely(async () => {
  const e = await store.getEnquiry(idOf(id));
  if (!e) throw new AdminError("This enquiry no longer exists", 404);
  return e;
});
export const setStatus = (id: unknown, status: unknown) => safely(async () => {
  if (!store.STATUSES.includes(status as store.Status)) throw new AdminError("Unknown status");
  if (!(await store.setStatus(idOf(id), status as store.Status))) throw new AdminError("This enquiry no longer exists", 404);
});
export const setTrashed = (id: unknown, trashed: boolean) => safely(async () => {
  if (!(await store.setTrashed(idOf(id), trashed))) throw new AdminError("This enquiry no longer exists", 404);
});
/** Erases an enquiry for good; it must be in the trash first. */
export const remove = (id: unknown) => safely(async () => {
  if (!(await store.deleteEnquiry(idOf(id)))) throw new AdminError("This enquiry is no longer in the trash", 404);
});
export const emptyTrash = () => safely(store.emptyTrash);

/** Downloads an uploaded file. It is always saved, never opened on this site. */
export const file = (id: unknown) => safely(async () => {
  const f = await store.enquiryFile(idOf(id));
  if (!f) throw new AdminError("File not found", 404);
  const ascii = f.name.replace(/[^\w.() -]+/g, "_").slice(-120) || "file";
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name.toWellFormed()).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});

/** A spreadsheet (CSV) of the enquiries that match. */
export const csv = (filter: store.Filter) => safely(async () => {
  const rows = (await store.exportEnquiries(filter)).map((r) => ({ ...r, values: fieldValues(r.fields) }));
  // Text that starts like a formula would run when the file is opened in Excel, so it gets a leading quote mark.
  const cell = (v: string) => `"${(/^[\s]*[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const known = new Set(["name", "email", "phone", ...COLUMNS]);
  const extra = [...COLUMNS, ...new Set(rows.flatMap((r) => [...r.values.keys()]).filter((k) => !known.has(k)))];
  const lines = [["Date", "Reference", "Form", "Page", "Name", "Email", "Phone", "Status", "Emailed", ...extra.map(fieldLabel), "Artwork"]];
  for (const r of rows) {
    lines.push([r.created, r.reference, r.form, r.page, r.name, r.email, r.phone, r.status, r.emailed === null ? "" : r.emailed ? "Yes" : "No", ...extra.map((k) => r.values.get(k) ?? ""), r.file ?? ""]);
  }
  return "﻿" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
});
