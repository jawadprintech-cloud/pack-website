"use client";

// The popup behind the quote form's "Download Templates" option: View PDF (new tab) or Download PDF for this page's
// dieline. One component for every product and category page; the page passes its template (lib/dielines.ts).
// It opens when "Download Templates" is chosen, or from any element with data-dieline-open (the hint under the options).
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { DielineOffer } from "@/lib/dielines";
import "@/styles/dieline-popup.css";

type Status = "checking" | "ready" | "missing";

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function DielinePopup({ offer }: { offer: DielineOffer | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const [status, setStatus] = useState<Status>("checking");
  const [size, setSize] = useState("");
  const [started, setStarted] = useState(false);
  const url = offer?.url || "";

  const open = useCallback(() => {
    const d = dialog.current;
    if (!d || d.open || !url) return;
    setStarted(false);
    setStatus("checking");
    d.classList.remove("is-closing");
    d.showModal();
    // The file is checked first, so a missing or broken PDF shows a message instead of a dead link.
    fetch(url, { method: "HEAD" })
      .then((res) => {
        const ok = res.ok && /pdf/i.test(res.headers.get("content-type") || "");
        const length = Number(res.headers.get("content-length"));
        setSize(ok && length > 0 ? formatSize(length) : "");
        setStatus(ok ? "ready" : "missing");
      })
      .catch(() => setStatus("missing"));
  }, [url]);

  const close = useCallback(() => {
    const d = dialog.current;
    if (!d?.open || d.classList.contains("is-closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return d.close();
    d.classList.add("is-closing");
    const done = () => { d.classList.remove("is-closing"); if (d.open) d.close(); };
    d.addEventListener("animationend", done, { once: true });
    window.setTimeout(done, 260); // in case the animation never runs
  }, []);

  useEffect(() => {
    if (!url) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const again = target?.closest?.("[data-dieline-open]");
      if (!again && !target?.matches?.('.quote-form input[name="design"][value="Download templates"]')) return;
      if (again) e.preventDefault();
      open();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [url, open]);

  if (!offer) return null;
  return (
    <dialog
      ref={dialog}
      className="pl-dl"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => { if (e.target === dialog.current) close(); }}
    >
      <div className="pl-dl-card">
        <button type="button" className="pl-dl-close" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <div className="pl-dl-icon" aria-hidden="true">
          <svg viewBox="0 0 48 56" width="44" height="52">
            <path d="M6 2h24l14 14v34a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="#fff" stroke="#0B8743" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M30 2v10a4 4 0 0 0 4 4h10" fill="#e6f3ec" stroke="#0B8743" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="8" y="27" width="32" height="16" rx="3" fill="#0B8743" />
            <text x="24" y="39" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff" fontFamily="system-ui,sans-serif">PDF</text>
          </svg>
        </div>
        <h2 id={titleId} className="pl-dl-title">{offer.title}</h2>
        <p className="pl-dl-file">{offer.file}{size && status === "ready" ? ` · ${size}` : ""}</p>

        {status === "missing" ? (
          <div id={textId} className="pl-dl-missing" role="alert">
            <p>This template is not available right now.</p>
            <p>Tell us your box style and size in the quote form and we will email the dieline, or browse our <a href="/free-dieline-templates/">free dieline templates</a>.</p>
          </div>
        ) : (
          <>
            <p id={textId} className="pl-dl-text">Open the template in your browser or save it to your device. Add your artwork on a separate layer, then send it with your quote request.</p>
            <div className="pl-dl-actions" aria-busy={status === "checking"}>
              <a className="pl-dl-btn" href={offer.url} target="_blank" rel="noopener" aria-disabled={status !== "ready" || undefined} onClick={(e) => { if (status !== "ready") e.preventDefault(); }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                View PDF
              </a>
              <a className="pl-dl-btn pl-dl-primary" href={`${offer.url}?download=1`} download={offer.file} aria-disabled={status !== "ready" || undefined} onClick={(e) => { if (status !== "ready") e.preventDefault(); else setStarted(true); }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.500-4.500M12 15l4.500-4.500M4 20h16" /></svg>
                Download PDF
              </a>
            </div>
            <p className="pl-dl-note" role="status">{started ? "Your download has started. Check your downloads folder." : "Sample dimensions shown. We adjust the dieline to your exact size before printing."}</p>
          </>
        )}
      </div>
    </dialog>
  );
}
