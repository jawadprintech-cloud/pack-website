// Google reCAPTCHA v2 (Invisible) in the browser. Used by submitQuote (lib/quote.ts), so it covers every form that posts
// to /api/quote/. Most visitors see nothing; Google shows a challenge only when a visit looks suspicious.
// The server check is in lib/captchaServer.ts. Once TURNSTILE_SITE_KEY is set, Turnstile is used instead (lib/turnstile.ts).
//
// It is on only when both variables are set (Vercel → Project → Settings → Environment Variables), then redeploy:
//   RECAPTCHA_SITE_KEY     the site key (public; next.config.mjs adds it to the browser code when the site is built)
//   RECAPTCHA_SECRET_KEY   the secret key (server only; never add it to `env` in next.config.mjs)
export const RECAPTCHA_SITE_KEY = (process.env.RECAPTCHA_SITE_KEY || "").trim();
export const RECAPTCHA_FIELD = "g-recaptcha-response";

type Grecaptcha = {
  render(el: HTMLElement, options: Record<string, unknown>): number;
  execute(id: number): void;
  reset(id: number): void;
};
type CaptchaWindow = Window & { grecaptcha?: Grecaptcha; plRecaptchaReady?: () => void };

const LOAD_TIMEOUT = 15_000;
const SOLVE_TIMEOUT = 150_000; // reCAPTCHA's own challenge expires after about two minutes
const UNAVAILABLE = "We couldn’t load the security check. Please turn off any ad blocker and try again, or email sales@packlegacy.com.";
const NOT_FINISHED = "Please complete the security check, then submit the form again.";

let loading: Promise<Grecaptcha> | undefined;
let widget: number | undefined;
let settle: { resolve: (token: string) => void; reject: (error: Error) => void } | undefined;

function load(): Promise<Grecaptcha> {
  loading ??= new Promise<Grecaptcha>((resolve, reject) => {
    const w = window as CaptchaWindow;
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = undefined; // the next try loads it again
      reject(new Error(UNAVAILABLE));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT);
    w.plRecaptchaReady = () => {
      clearTimeout(timer);
      resolve(w.grecaptcha!);
    };
    script.src = "https://www.google.com/recaptcha/api.js?onload=plRecaptchaReady&render=explicit";
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** True while Google's picture challenge is on screen. */
const challengeOpen = () =>
  [...document.querySelectorAll<HTMLIFrameElement>('iframe[src*="/recaptcha/"][src*="/bframe"]')].some(
    (f) => getComputedStyle(f).visibility !== "hidden" && f.getBoundingClientRect().top > -1000 && f.getBoundingClientRect().height > 50
  );

/** Runs the check and returns a one-time token. Throws an Error with a message for the visitor if it can't. */
export async function recaptchaToken(): Promise<string> {
  const g = await load();
  if (settle) throw new Error(NOT_FINISHED); // another form on the page is being checked
  let watch: ReturnType<typeof setInterval> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      settle = { resolve, reject };
      timer = setTimeout(() => reject(new Error(NOT_FINISHED)), SOLVE_TIMEOUT);
      if (widget === undefined) {
        const el = document.createElement("div");
        document.body.append(el);
        widget = g.render(el, {
          sitekey: RECAPTCHA_SITE_KEY,
          size: "invisible",
          badge: "bottomleft",
          callback: (token: string) => settle?.resolve(token),
          "error-callback": () => settle?.reject(new Error(UNAVAILABLE)),
          "expired-callback": () => settle?.reject(new Error(NOT_FINISHED)),
        });
      }
      g.execute(widget);
      // Google doesn't report a closed challenge, so watch for it. Otherwise the form would stay on "Sending…".
      let opened = false;
      let closedFor = 0;
      watch = setInterval(() => {
        if (challengeOpen()) {
          opened = true;
          closedFor = 0;
        } else if (opened && ++closedFor >= 8) reject(new Error(NOT_FINISHED)); // closed for 2 seconds without a token
      }, 250);
    });
  } catch (error) {
    throw error instanceof Error && (error.message === UNAVAILABLE || error.message === NOT_FINISHED) ? error : new Error(UNAVAILABLE);
  } finally {
    clearInterval(watch);
    clearTimeout(timer);
    settle = undefined;
    // Each token works once, so get ready for another try.
    try { if (widget !== undefined) g.reset(widget); } catch {}
  }
}

// Load Google's script once someone starts filling in a form, not on every page view.
if (typeof document !== "undefined" && RECAPTCHA_SITE_KEY && !process.env.TURNSTILE_SITE_KEY) {
  const onFocus = (e: FocusEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest('form[action*="/api/quote"]')) return;
    document.removeEventListener("focusin", onFocus);
    load().catch(() => {}); // submitting tries again and shows the message
  };
  document.addEventListener("focusin", onFocus);
}
