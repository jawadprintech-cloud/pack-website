// Server side of the forms' security check, used by app/api/quote/route.ts. Cloudflare Turnstile is used once its site
// key is set (see lib/turnstile.ts). Until then, Google reCAPTCHA is used (see lib/recaptcha.ts).
import { createHmac, timingSafeEqual } from "node:crypto";
import { RECAPTCHA_FIELD, RECAPTCHA_SITE_KEY } from "@/lib/recaptcha";
import { TURNSTILE_FIELD, TURNSTILE_SITE_KEY } from "@/lib/turnstile";

type Check = { name: string; field: string; url: string; maxLength: number; secretName: string; otherSecretName?: string; siteKey: string };

const TURNSTILE: Check = {
  name: "Turnstile",
  field: TURNSTILE_FIELD,
  url: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
  maxLength: 2048,
  secretName: "TURNSTILE_SECRET_KEY",
  otherSecretName: "Turnstile_Secret_key", // how it is spelled in Vercel
  siteKey: TURNSTILE_SITE_KEY,
};
const RECAPTCHA: Check = {
  name: "reCAPTCHA",
  field: RECAPTCHA_FIELD,
  url: "https://www.google.com/recaptcha/api/siteverify",
  maxLength: 8192,
  secretName: "RECAPTCHA_SECRET_KEY",
  siteKey: RECAPTCHA_SITE_KEY,
};

/** Fields that hold a security token, so they're never saved or emailed. */
export const CAPTCHA_FIELDS = [TURNSTILE.field, RECAPTCHA.field];

const secretOf = (check: Check) =>
  (process.env[check.secretName] || (check.otherSecretName && process.env[check.otherSecretName]) || "").trim();
/** Both keys are needed: with only the secret, the forms couldn't send a token and every request would be refused. */
const ready = (check: Check) => !!(check.siteKey && secretOf(check));
/** The check the forms use (the same choice as submitQuote in lib/quote.ts). */
const current = TURNSTILE_SITE_KEY ? TURNSTILE : RECAPTCHA;

// The MCP and A2A servers (lib/packlegacy-mcp, lib/packlegacy-a2a) send quotes from the server, so they can't run the
// check. They sign their requests instead, with a value only this server can make.
const INTERNAL_HEADER = "x-packlegacy-internal";
const signature = () => createHmac("sha256", secretOf(current)).update("packlegacy-mcp-quote").digest("hex");

/** fetch for MCP and A2A quote requests. Both only send them to this site and never follow redirects. */
export const internalQuoteFetch: typeof fetch = (input, init) => {
  if (!ready(current)) return fetch(input, init);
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
 * Whether to accept this form. A missing or rejected token is refused. If the service can't be reached or our secret
 * key is wrong, the form is accepted and the problem logged, so a fault on our side never loses a customer.
 */
export async function passesCaptcha(req: Request, form: FormData): Promise<boolean> {
  if (!ready(current)) {
    if (TURNSTILE_SITE_KEY) console.error("Turnstile is not protecting the forms: set TURNSTILE_SECRET_KEY.");
    return true;
  }
  if (isInternal(req)) return true;
  // Pages opened before the switch to Turnstile still send a reCAPTCHA token. It is checked for as long as the
  // reCAPTCHA keys are set; remove those keys once the switch is done.
  const oldPage = current === TURNSTILE && !form.has(TURNSTILE.field) && form.has(RECAPTCHA.field) && ready(RECAPTCHA);
  return verify(oldPage ? RECAPTCHA : current, form);
}

async function verify(check: Check, form: FormData): Promise<boolean> {
  const token = form.get(check.field);
  if (typeof token !== "string" || !token || token.length > check.maxLength) return false;
  try {
    const res = await fetch(check.url, {
      method: "POST",
      body: new URLSearchParams({ secret: secretOf(check), response: token }),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    // Turnstile can send its error codes with a 4xx status, so read the answer before looking at the status.
    const result = (await res.json().catch(() => null)) as { success?: boolean; "error-codes"?: string[] } | null;
    if (typeof result?.success !== "boolean") throw new Error(`status ${res.status}`);
    if (result.success) return true;
    const codes = result["error-codes"] || [];
    if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) {
      console.error(`${check.name} is not protecting the forms: check ${check.secretName}.`);
      return true;
    }
    if (codes.includes("internal-error")) throw new Error("internal-error");
    return false;
  } catch (err) {
    console.error(`${check.name} could not be checked, so the form was accepted:`, err instanceof Error ? err.name : "unknown error");
    return true;
  }
}
