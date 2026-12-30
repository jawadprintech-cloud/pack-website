/**
 * The editor used to live at editor.packlegacy.com. Browsers keep saved data per address, so designs in progress would
 * be left behind there. On the first visit, a hidden frame on the old address (storage-handoff.html, the one page there
 * that does not redirect) sends them over. Nothing already saved here is replaced, and nothing is deleted there.
 * The admin sign-in is deliberately not copied.
 */
const OLD_SITE = import.meta.env.VITE_HANDOFF_ORIGIN ?? "https://editor.packlegacy.com";
const LIVE_HOST = "packlegacy.com";
const DONE_KEY = "bb-moved";
const KEYS = ["bb-draft-v1", "bb-layout", "bb-right-width", "bb-3d-photos", "bb-3d-bg", "bb-quote-contact"];
const MAX_WAIT_MS = 2500;

export function importOldDrafts(): Promise<void> {
  try {
    if (location.hostname !== LIVE_HOST && !import.meta.env.VITE_HANDOFF_ORIGIN) return Promise.resolve();
    if (localStorage.getItem(DONE_KEY)) return Promise.resolve();
  } catch {
    return Promise.resolve(); // storage blocked
  }
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    const finish = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      frame.remove();
      resolve();
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== OLD_SITE || e.source !== frame.contentWindow || e.data?.type !== "bb-handoff") return;
      try {
        for (const k of KEYS) {
          const v = e.data.items?.[k];
          if (typeof v === "string" && localStorage.getItem(k) === null) localStorage.setItem(k, v);
        }
        localStorage.setItem(DONE_KEY, "1");
      } catch {
        /* storage full */
      }
      finish();
    };
    const timer = setTimeout(finish, MAX_WAIT_MS);
    window.addEventListener("message", onMessage);
    frame.hidden = true;
    frame.title = "Saved designs";
    frame.src = `${OLD_SITE}/storage-handoff.html`;
    frame.onerror = finish;
    document.body.appendChild(frame);
  });
}
