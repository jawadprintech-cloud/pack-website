// Cloudflare Turnstile in the browser. Used by submitQuote (lib/quote.ts), so it covers every form that posts to
// /api/quote/. Most visitors see nothing; if Cloudflare needs them to do something, its box appears above the form's
// Submit button. The server check is in lib/captchaServer.ts.
//
// Create the widget in Cloudflare (Turnstile → Add widget, mode "Managed", hostname packlegacy.com). Then add both
// keys in Vercel (Project → Settings → Environment Variables, Production) and redeploy:
//   TURNSTILE_SITE_KEY     the site key (public; next.config.mjs adds it to the browser code when the site is built)
//   TURNSTILE_SECRET_KEY   the secret key (server only; never add it to `env` in next.config.mjs)
// (Turnstile_SITE_KEY and Turnstile_Secret_key, as first added in Vercel, also work.)
// Until the site key is set, the forms keep using reCAPTCHA (lib/recaptcha.ts).
export const TURNSTILE_SITE_KEY = (process.env.TURNSTILE_SITE_KEY || "").trim();
export const TURNSTILE_FIELD = "cf-turnstile-response";

type Turnstile = {
  render(el: HTMLElement, options: Record<string, unknown>): string | undefined;
  execute(el: HTMLElement | string): void;
  remove(id: string): void;
};
type TurnstileWindow = Window & { turnstile?: Turnstile; plTurnstileReady?: () => void };

// Generous waits, and one automatic retry (turnstileToken), so a slow or patchy connection still gets through.
const LOAD_TIMEOUT = 30_000;
const CHECK_TIMEOUT = 45_000; // the automatic check
const VISITOR_TIMEOUT = 150_000; // when the visitor has to do something
const UNAVAILABLE = "We couldn’t complete the security check. Please turn off any ad blocker and try again, or email sales@packlegacy.com.";
const NOT_FINISHED = "Please complete the security check, then submit the form again.";

let loading: Promise<Turnstile> | undefined;

function load(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const w = window as TurnstileWindow;
    // An earlier try's script may have arrived late, after that try gave up: use it instead of loading it again.
    if (w.turnstile) return resolve(w.turnstile);
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = undefined; // the next try loads it again
      reject(new Error(UNAVAILABLE));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    w.plTurnstileReady = () => {
      clearTimeout(timer);
      resolve(w.turnstile!);
    };
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=plTurnstileReady";
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** Puts an empty box above the form's Submit button. Turnstile keeps it empty unless the visitor has to do something. */
function addBox(form: HTMLFormElement) {
  const box = document.createElement("div");
  box.className = "pl-turnstile";
  box.style.gridColumn = "1 / -1";
  let before: Element | null = form.querySelector('[type="submit"]');
  while (before?.parentElement && before.parentElement !== form) before = before.parentElement;
  form.insertBefore(box, before);
  return box;
}

/** Runs the check and returns a one-time token. Throws an Error with a message for the visitor if it can't.
 *  If Cloudflare can't be reached or its check fails, it tries once more before giving up. */
export async function turnstileToken(form: HTMLFormElement): Promise<string> {
  // Usually the check already ran while the visitor was filling in the form (see the bottom of this file).
  const early = ready.get(form);
  ready.delete(form);
  if (early) {
    const token = await early.token.catch(() => ""); // failed early: run the check again below
    if (token && Date.now() - early.at < FRESH) return token;
  }
  try {
    return await attempt(form);
  } catch (error) {
    if (error instanceof Error && error.message === NOT_FINISHED) throw error; // the visitor has to act, not wait
    return attempt(form);
  }
}

async function attempt(form: HTMLFormElement): Promise<string> {
  let t: Turnstile;
  try {
    t = await load();
  } catch {
    throw new Error(UNAVAILABLE);
  }
  const box = addBox(form);
  let id: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const unavailable = () => {
        reject(new Error(UNAVAILABLE));
        return true; // handled, so Turnstile doesn't throw its own error
      };
      const notFinished = () => reject(new Error(NOT_FINISHED));
      const startTimer = (ms: number, onEnd: () => void) => {
        clearTimeout(timer);
        timer = setTimeout(onEnd, ms);
      };
      startTimer(CHECK_TIMEOUT, unavailable);
      id = t.render(box, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "quote",
        execution: "execute",
        appearance: "interaction-only",
        size: "flexible",
        theme: "light",
        retry: "never",
        "refresh-expired": "never",
        "refresh-timeout": "never",
        "response-field": false, // submitQuote adds the token itself
        callback: resolve,
        "error-callback": unavailable,
        "unsupported-callback": unavailable,
        "expired-callback": notFinished,
        "timeout-callback": notFinished,
        "before-interactive-callback": () => {
          startTimer(VISITOR_TIMEOUT, notFinished);
          box.style.marginBlock = "12px";
          box.scrollIntoView({ behavior: "smooth", block: "center" });
        },
      });
      if (id === undefined) unavailable();
      else t.execute(id);
    });
  } catch (error) {
    throw error instanceof Error && error.message === NOT_FINISHED ? error : new Error(UNAVAILABLE);
  } finally {
    clearTimeout(timer);
    // Each token works once, so every try starts with a new widget.
    try { if (id !== undefined) t.remove(id); } catch {}
    box.remove();
  }
}

// Run the check as soon as someone starts filling in a form (not on every page view), so the token is ready when
// they press Submit and the thank-you page opens straight away. A token lasts 5 minutes and works once; an older or
// failed one is replaced when they submit.
const FRESH = 4 * 60_000;
const ready = new WeakMap<HTMLFormElement, { token: Promise<string>; at: number }>();

if (typeof document !== "undefined" && TURNSTILE_SITE_KEY) {
  document.addEventListener("focusin", (e) => {
    const form = e.target instanceof Element ? e.target.closest<HTMLFormElement>('form[action*="/api/quote"]') : null;
    if (!form) return;
    const early = ready.get(form);
    if (early && Date.now() - early.at < FRESH) return;
    const entry = { token: attempt(form), at: Date.now() };
    entry.token.then(() => { entry.at = Date.now(); }, () => {}); // a failure is retried on submit
    ready.set(form, entry);
  });
}
