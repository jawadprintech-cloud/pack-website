"use client";
// The editor screen: top bar, left panel, page and right sidebar. Used by the block editor and the page editor.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ICONS } from "./registry";

export const Icon = ({ id, size = 22 }: { id: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={["more", "drag"].includes(id) ? 2.6 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[id] || ""} /></svg>
);

/** A button that opens a small menu. */
export function Menu({ label, icon, text, className = "", children, keepSelection }: { label: string; icon?: string; text?: string; className?: string; keepSelection?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", out, true);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", out, true); document.removeEventListener("keydown", esc, true); };
  }, [open]);
  return (
    <div className={"be-menu " + className} ref={ref}>
      <button type="button" className="be-ib" aria-label={label} title={label} aria-expanded={open} onMouseDown={keepSelection ? (e) => e.preventDefault() : undefined} onClick={() => setOpen(!open)}>{icon && <Icon id={icon} />}{text}</button>
      {open && <div className="be-pop">{children(() => setOpen(false))}</div>}
    </div>
  );
}

/** Keeps every version of `T` so changes can be undone. Typing in one place counts as one change. */
export function useHistory<T>(first: T) {
  const [h, setH] = useState<{ past: T[]; now: T; future: T[] }>({ past: [], now: first, future: [] });
  const last = useRef({ key: "", time: 0 });
  const set = useCallback((fn: (now: T) => T, key = "") => {
    const time = Date.now();
    const join = !!key && key === last.current.key && time - last.current.time < 1500;
    last.current = { key, time };
    setH((s) => {
      const now = fn(s.now);
      return now === s.now ? s : { past: join && s.past.length ? s.past : [...s.past.slice(-199), s.now], now, future: [] };
    });
  }, []);
  const undo = useCallback(() => { last.current.key = ""; setH((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past[s.past.length - 1], future: [s.now, ...s.future] } : s)); }, []);
  const redo = useCallback(() => { last.current.key = ""; setH((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s)); }, []);
  const reset = useCallback((now: T) => { last.current.key = ""; setH({ past: [], now, future: [] }); }, []);
  return { now: h.now, set, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

export type Device = "desktop" | "tablet" | "mobile";
const WIDTHS: Record<Device, string> = { desktop: "100%", tablet: "780px", mobile: "390px" };

type ShellProps = {
  back: string; title: string; view: string; kind: string;
  dirty: boolean; busy: boolean; onSave: () => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean;
  /** The open left panel: "insert", "outline" or "". */
  left: string; setLeft: (v: string) => void; leftPanel: ReactNode; canInsert?: boolean;
  right: boolean; setRight: (v: boolean) => void; rightPanel: ReactNode;
  children: ReactNode;
};
export function Shell(p: ShellProps) {
  const [device, setDevice] = useState<Device>("desktop");
  const keys = useRef(p);
  useEffect(() => { keys.current = p; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector("dialog[open]")) return;
      const k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); if (keys.current.dirty && !keys.current.busy) keys.current.onSave(); }
      else if ((e.target as HTMLElement).closest?.("[data-own-undo]")) return;
      else if (k === "z") { e.preventDefault(); if (e.shiftKey) keys.current.redo(); else keys.current.undo(); }
      else if (k === "y") { e.preventDefault(); keys.current.redo(); }
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, []);
  const toggle = (v: string) => p.setLeft(p.left === v ? "" : v);
  return (
    <div className="be" data-dirty={p.dirty ? "1" : "0"}>
      <header className="be-top">
        <a className="be-home" href={p.back} aria-label="Back to the list" title="Back to the list"><Icon id="back" /></a>
        <div className="be-tools" role="toolbar" aria-label="Document tools">
          {p.canInsert && <button type="button" className={"be-add" + (p.left === "insert" ? " on" : "")} aria-label="Add a block" title="Add a block" aria-pressed={p.left === "insert"} onClick={() => toggle("insert")}><Icon id="plus" /></button>}
          <button type="button" className="be-ib" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!p.canUndo} onClick={p.undo}><Icon id="undo" /></button>
          <button type="button" className="be-ib" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!p.canRedo} onClick={p.redo}><Icon id="redo" /></button>
          <button type="button" className={"be-ib" + (p.left === "outline" ? " on" : "")} aria-label="Document overview" title="Document overview" aria-pressed={p.left === "outline"} onClick={() => toggle("outline")}><Icon id="outline" /></button>
        </div>
        <div className="be-name"><b>{p.title || "No title"}</b><span> · {p.kind}</span></div>
        <div className="be-tools">
          <span className="be-state" role="status">{p.busy ? "Saving…" : p.dirty ? "Unsaved changes" : "Saved"}</span>
          <Menu label="Preview size" icon={device}>
            {(close) => (
              <>
                {(Object.keys(WIDTHS) as Device[]).map((d) => <button key={d} type="button" aria-pressed={device === d} onClick={() => { setDevice(d); close(); }}><Icon id={d} size={18} />{d[0].toUpperCase() + d.slice(1)}</button>)}
                <a href={p.view} target="_blank" rel="noreferrer" onClick={close}><Icon id="external" size={18} />View page</a>
              </>
            )}
          </Menu>
          <button type="button" className="be-save" disabled={!p.dirty || p.busy} title="Save (Ctrl+S)" onClick={p.onSave}>Save</button>
          <button type="button" className={"be-ib" + (p.right ? " on" : "")} aria-label="Settings" title="Settings" aria-pressed={p.right} onClick={() => p.setRight(!p.right)}><Icon id="panel" /></button>
          <Menu label="Options" icon="more" className="be-menu-end">
            {() => (
              <dl className="be-keys">
                {([["Save", "Ctrl+S"], ["Undo", "Ctrl+Z"], ["Redo", "Ctrl+Shift+Z"], ...(p.canInsert ? [["Choose a block", "/"], ["New block", "Enter"], ["New line", "Shift+Enter"], ["Bold, italic, link", "Ctrl+B, I, K"], ["Duplicate block", "Ctrl+Shift+D"], ["Delete block", "Shift+Alt+Z"], ["Move block", "Ctrl+Shift+Alt+T / Y"], ["Select several blocks", "Shift+click"], ["Select the block", "Esc"]] : [])] as string[][]).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}
              </dl>
            )}
          </Menu>
        </div>
      </header>
      <div className="be-body">
        {p.left && <aside className="be-left" aria-label={p.left === "insert" ? "Blocks" : "Document overview"}>{p.leftPanel}</aside>}
        <div className="be-scroll"><div className={"be-page " + device} style={{ maxWidth: WIDTHS[device] }}>{p.children}</div></div>
        {p.right && <aside className="be-right" aria-label="Settings">{p.rightPanel}</aside>}
      </div>
    </div>
  );
}
