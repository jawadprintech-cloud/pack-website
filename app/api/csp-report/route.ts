// Receives Content-Security-Policy-Report-Only violation reports from browsers (see next.config.mjs) and writes each
// one to the Vercel logs as a "CSP report" line. Nothing is stored. Reports from other sites are ignored.
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const MAX_BYTES = 16_000;
const ORIGINS = new Set([SITE_URL, SITE_URL.replace("://", "://www.")]);

type Report = Record<string, unknown>;

/** Old browsers send { "csp-report": {...} }; the Reporting API sends [{ type, url, body: {...} }]. */
function reports(data: unknown): Report[] {
  if (Array.isArray(data)) return data.filter((r) => r?.type === "csp-violation" && r.body && typeof r.body === "object").map((r) => r.body);
  const one = (data as Report | null)?.["csp-report"];
  return one && typeof one === "object" ? [one as Report] : [];
}

function ours(page: unknown) {
  if (typeof page !== "string") return false;
  try {
    const u = new URL(page);
    return ORIGINS.has(u.origin) || (u.protocol === "https:" && u.hostname.endsWith(".vercel.app")) || u.hostname === "localhost";
  } catch {
    return false;
  }
}

const short =(v: unknown) => (typeof v === "string" ? v.slice(0, 300) : v === undefined ? undefined : String(v).slice(0, 300));

export async function POST(req: Request) {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BYTES) return new Response(null, { status: 204 });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  for (const r of reports(data).slice(0, 20)) {
    const page = short(r["document-uri"] ?? r.documentURL);
    // Only reports about this site's pages (Vercel preview addresses included).
    if (!ours(page)) continue;
    console.warn(
      "CSP report",
      JSON.stringify({
        page,
        directive: short(r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"]),
        blocked: short(r["blocked-uri"] ?? r.blockedURL),
        source: short(r["source-file"] ?? r.sourceFile),
        line: r["line-number"] ?? r.lineNumber,
        sample: short(r["script-sample"] ?? r.sample),
      }),
    );
  }
  return new Response(null, { status: 204 });
}
