// The packaging design editor's API: /design-packaging-online/api/… (the editor itself is in editor/, see editor/README.md).
// The API (editor/server/app.ts) is written for plain Node requests, so this file only translates between those and Next's.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   EDITOR_DATABASE_URL           Neon Postgres: saved designs, quote requests, catalog (table box_builder_docs)
//   EDITOR_BLOB_READ_WRITE_TOKEN  Vercel Blob: artwork and print files. Also needed during the build.
//   EDITOR_ADMIN_PASSWORD         sign-in for /design-packaging-online/admin/; without it the admin is off
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, QUOTE_FROM   the website's mailbox (see app/api/quote/route.ts). New quote
//                                 requests are emailed through it to the address in the editor's admin → Settings.
//   EDITOR_SMTP_URL, EDITOR_MAIL_FROM   optional: a different mailbox for the editor
//   EDITOR_QUOTE_WEBHOOK_URL      optional: also post new quote requests to this address
// On this computer, without the first two, everything is kept in .editor-data/.
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { after } from "next/server";
import { createApp } from "@/editor/server/app";
import { BASE_PATH } from "@/editor/server/base";
import { CloudStorage } from "@/editor/server/cloud-storage";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The mailbox for new quote requests: the editor's own if set, otherwise the one the website's forms use. */
function mailConfig(env: NodeJS.ProcessEnv) {
  if (env.EDITOR_SMTP_URL) return { smtpUrl: env.EDITOR_SMTP_URL, from: env.EDITOR_MAIL_FROM };
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  if (!(host && user && pass)) return undefined;
  const port = Number(env.SMTP_PORT || 465);
  return {
    smtpUrl: `${port === 465 ? "smtps" : "smtp"}://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host.trim()}:${port}`,
    from: env.EDITOR_MAIL_FROM || `"Pack Legacy Design Editor" <${env.QUOTE_FROM || user}>`,
  };
}

async function createInstance() {
  const env = process.env;
  const databaseUrl = env.EDITOR_DATABASE_URL;
  const blobToken = env.EDITOR_BLOB_READ_WRITE_TOKEN;
  if (env.VERCEL && !(databaseUrl && blobToken)) throw new Error("EDITOR_DATABASE_URL and EDITOR_BLOB_READ_WRITE_TOKEN must both be set.");
  const cloud = databaseUrl && blobToken;
  const adminPassword = env.EDITOR_ADMIN_PASSWORD || (env.NODE_ENV === "development" ? "admin" : undefined);
  if (!adminPassword) console.warn("[design-editor] EDITOR_ADMIN_PASSWORD is not set: the editor's admin is off.");
  const mail = mailConfig(env);
  if (!mail) console.warn("[design-editor] No mailbox is set: quote requests are saved but not emailed.");
  return createApp({
    ...(cloud ? { storage: new CloudStorage(databaseUrl, blobToken), blobToken } : { dataDir: path.resolve(env.EDITOR_DATA_DIR || ".editor-data") }),
    adminPassword,
    webhookUrl: env.EDITOR_QUOTE_WEBHOOK_URL,
    mail,
    runAfter: (task) => after(task),
    publicUrl: `${SITE_URL}${BASE_PATH}`,
    log: (m) => console.log(`[design-editor] ${m}`),
  });
}

// Shared by all requests on this server. A failed start (e.g. the database is briefly unreachable) is forgotten, so the
// next request tries again.
let app: ReturnType<typeof createInstance> | null = null;
function getApp() {
  if (!app) {
    const started = createInstance();
    app = started;
    started.catch(() => {
      if (app === started) app = null;
    });
  }
  return app;
}

async function handler(request: Request): Promise<Response> {
  try {
    const handle = await getApp();
    const url = new URL(request.url);
    const body = request.body ? Readable.fromWeb(request.body as NodeReadableStream) : Readable.from([]);
    const req = Object.assign(body, {
      method: request.method,
      url: url.pathname + url.search,
      headers: Object.fromEntries(request.headers),
      socket: {},
    }) as unknown as IncomingMessage;
    return await new Promise<Response>((resolve, reject) => {
      const out = new PassThrough();
      const res = Object.assign(out, {
        headersSent: false,
        writeHead(status: number, headers: Record<string, string>) {
          res.headersSent = true;
          resolve(new Response(Readable.toWeb(out) as unknown as ReadableStream, { status, headers }));
          return res;
        },
      });
      handle(req, res as unknown as ServerResponse).catch(reject);
    });
  } catch (e) {
    console.error("[design-editor]", e);
    return Response.json({ error: "The server is not configured correctly. Please try again later." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
