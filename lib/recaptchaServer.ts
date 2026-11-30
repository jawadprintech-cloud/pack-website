// Server side of reCAPTCHA (see lib/recaptcha.ts for the settings). Used by app/api/quote/route.ts.
import { createHmac, timingSafeEqual } from "node:crypto";
import { RECAPTCHA_FIELD, RECAPTCHA_SITE_KEY } from "@/lib/recaptcha";

const secret = () => (process.env.RECAPTCHA_SECRET_KEY || "").trim();
/** Both keys are needed: with only the secret, the forms couldn't send a token and every request would be refused. */
const enabled = () => !!(secret() && RECAPTCHA_SITE_KEY);

// The MCP and A2A servers (lib/packlegacy-mcp, lib/packlegacy-a2a) send quotes from the server, so they can't run
// reCAPTCHA. They sign their requests instead, with a value only this server can make.
const INTERNAL_HEADER = "x-packlegacy-internal";
const signature = () => createHmac("sha256", secret()).update("packlegacy-mcp-quote").digest("hex");

/** fetch for MCP and A2A quote requests. Both only send them to this site and never follow redirects. */
export const internalQuoteFetch: typeof fetch = (input, init) => {
  if (!enabled()) return fetch(input, init);
  const headers = new Headers(init?.headers);
  headers.set(INTERNAL_HEADER, signature());
  return fetch(input, { ...init, headers });
};

function isInternal(req: Request) {
  const sent = Buffer.from(req.headers.get(INTERNAL_HEADER) || "");
  const expected = Buffer.from(signature());
  return sent.length === expected.length && timingSafeEqual(sent, expected);
}

/**
 * Whether to accept this form. A missing or rejected token is refused. If Google can't be reached or our secret key is
 * wrong, the form is accepted and the problem logged, so a fault on our side never loses a customer.
 */
export async function passesRecaptcha(req: Request, form: FormData): Promise<boolean> {
  if (!enabled() || isInternal(req)) return true;
  const token = form.get(RECAPTCHA_FIELD);
  if (typeof token !== "string" || !token || token.length > 8192) return false;
  try {
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: secret(), response: token }),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const result = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (result.success === true) return true;
    const codes = result["error-codes"] || [];
    if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) {
      console.error("reCAPTCHA is not protecting the forms: check RECAPTCHA_SECRET_KEY.");
      return true;
    }
    return false;
  } catch (err) {
    console.error("reCAPTCHA could not be checked, so the form was accepted:", err instanceof Error ? err.name : "unknown error");
    return true;
  }
}
