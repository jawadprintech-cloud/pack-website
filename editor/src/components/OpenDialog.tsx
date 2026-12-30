import { useRef, useState } from "react";
import type { ResolvedCatalog } from "../../shared/catalog";
import type { Design } from "../../shared/design";
import { exportDesignFile, openDesignFile } from "../lib/designFile";
import type { ImageCache } from "../lib/images";

interface Props {
  design: Design;
  catalog: ResolvedCatalog;
  images: ImageCache;
  readOnly: boolean;
  onOpen: (design: Design) => void;
  onClose: () => void;
  saveFile: (blob: Blob, name: string) => void;
  toast: (msg: string, kind?: "info" | "error" | "success") => void;
}

/** Open a design file from disk, or download the current design (with its artwork) as one. */
export function OpenDialog({ design, catalog, images, readOnly, onOpen, onClose, saveFile, toast }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (files: File[]) => {
    setError(null);
    const json = files.find((f) => /\.json$/i.test(f.name) || f.type === "application/json");
    if (!json) {
      setError("Choose a design file (.json). You can select its artwork files at the same time.");
      return;
    }
    setBusy("Opening design…");
    try {
      const { design: next, missing } = await openDesignFile(
        json,
        files.filter((f) => f !== json),
        catalog,
        images,
        (m) => setBusy(m),
      );
      onOpen(next);
      if (missing.length) toast(`Opened. Missing artwork was left out: ${missing.join(", ")}. Select those files together with the design file to include them.`, "info");
      else toast(`Opened “${next.name || json.name}”`, "success");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const download = async () => {
    setBusy("Packing artwork…");
    try {
      const { blob, missing } = await exportDesignFile(design);
      const slug = (design.name || "box-design").replace(/[^\w-]+/g, "-").slice(0, 40);
      saveFile(blob, `${slug}.json`);
      if (missing.length) toast(`Saved without some artwork that could not be loaded: ${missing.join(", ")}`, "info");
      else toast("Design file downloaded", "success");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="open-title" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal">
        <header className="modal-head">
          <h2 id="open-title">Open or download a design</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close" disabled={!!busy}>✕</button>
        </header>
        <div className="modal-body">
          {!readOnly && (
            <>
              <h3 className="first">Open a design file</h3>
              <p className="hint">Choose a design file (.json) saved from this editor. If its artwork was saved separately, select those files at the same time.</p>
              <button className="btn primary" onClick={() => input.current?.click()} disabled={!!busy}>
                Choose design file…
              </button>
              <input
                ref={input}
                type="file"
                hidden
                multiple
                accept=".json,application/json,.pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (files.length) void open(files);
                }}
              />
              <p className="hint">Opening a file replaces the design on screen. Undo (Ctrl+Z) brings it back.</p>
            </>
          )}
          <h3>Download this design</h3>
          <p className="hint">Save the design and all its artwork in one file to keep a copy, send it to someone, or open it again later on any device.</p>
          <button className="btn" onClick={download} disabled={!!busy}>
            ⤓ Download design file (.json)
          </button>
          {busy && (
            <div className="progress-row">
              <span className="spinner" /> {busy}
            </div>
          )}
          {error && <p className="error-note">{error}</p>}
        </div>
      </div>
    </div>
  );
}
