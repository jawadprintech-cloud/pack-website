import { useMemo, useState } from "react";
import { describePaint, hasInsidePrint } from "../../shared/design";
import { effectiveTemplate, toUnit } from "../../shared/catalog";
import { exportDesignFile } from "../lib/designFile";
import { preflight } from "../lib/preflight";
import { useStudio } from "./context";

type EditTab = "style" | "size" | "colors" | "finishes" | "layers";

interface Props {
  onEdit: (tab: EditTab) => void;
  onFocusElement: (id: string) => void;
  onDownloadSvg: () => void;
  onDownloadPdf: () => void;
  pdfBusy: boolean;
  onSubmit: () => void;
}

/** One place to check the box before asking for a quote: spec, print check, files. */
export function ReviewPanel({ onEdit, onFocusElement, onDownloadSvg, onDownloadPdf, pdfBusy, onSubmit }: Props) {
  const s = useStudio();
  const cat = s.catalog;
  const d = s.design;
  const tpl = useMemo(() => effectiveTemplate(s.style), [s.style]);
  const checks = useMemo(() => preflight(d, s.dieline, cat), [d, s.dieline, cat]);
  const [packing, setPacking] = useState(false);

  const outsideItems = d.elements.length;
  const insideItems = d.inside?.elements.length ?? 0;
  const lam = cat.finishes.find((f) => f.id === d.laminationId)?.name ?? "None";
  const areaFinishes = [...new Set([...d.elements, ...(d.inside?.elements ?? [])].flatMap((e) => e.finishes))].map(
    (id) => cat.finishes.find((f) => f.id === id)?.name ?? id,
  );
  const warnings = checks.filter((c) => c.level === "warn").length;

  const downloadDesign = async () => {
    setPacking(true);
    try {
      const { blob, missing } = await exportDesignFile(d);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(d.name || "box-design").replace(/[^\w-]+/g, "-").slice(0, 40)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (missing.length) s.toast(`Saved without some artwork that could not be loaded: ${missing.join(", ")}`, "info");
      else s.toast("Design file downloaded", "success");
    } catch (e) {
      s.toast((e as Error).message, "error");
    } finally {
      setPacking(false);
    }
  };

  const rows: [string, string, EditTab][] = [
    ["Box style", s.style.name, "style"],
    ["Size", `${tpl.dimensions.map((x) => `${x.label} ${toUnit(d.dims[x.key], d.unit)}`).join(" × ")} ${d.unit}`, "size"],
    ["Material", cat.materials.find((m) => m.id === d.materialId)?.name ?? "—", "size"],
    ["Printed sides", hasInsidePrint(d) ? "Outside + inside" : "Outside only", "colors"],
    ["Box colour", describePaint(d.colors.base), "colors"],
    ["Lamination", lam, "finishes"],
    ["Special finishes", areaFinishes.length ? areaFinishes.join(", ") : "None", "finishes"],
    ["Artwork", `${outsideItems} outside${insideItems ? ` · ${insideItems} inside` : ""}`, "layers"],
  ];

  return (
    <div className="tool review-panel">
      <h2>Review &amp; quote</h2>
      <p className="lead">Check your box, download your files, then send it to us for a price.</p>

      <dl className="spec review-spec">
        {rows.map(([k, v, tab]) => (
          <div key={k} className="spec-row">
            <dt>{k}</dt>
            <dd>{v}</dd>
            {!s.readOnly && (
              <button className="btn link" onClick={() => onEdit(tab)} aria-label={`Change ${k.toLowerCase()}`}>
                Change
              </button>
            )}
          </div>
        ))}
      </dl>

      <span className="label">
        Print check {warnings > 0 && <small className="warn-count">{warnings} to look at</small>}
      </span>
      {checks.length === 0 ? (
        <p className="ok-note">✓ No issues found. Our prepress team will still review every file.</p>
      ) : (
        <ul className="preflight">
          {checks.map((c, i) => (
            <li key={i} className={c.level}>
              {c.text}
              {c.elementId && !s.readOnly && (
                <button className="btn link" onClick={() => onFocusElement(c.elementId!)}>
                  Fix
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <span className="label">Downloads</span>
      <div className="review-downloads">
        <button className="btn" onClick={onDownloadSvg}>⤓ Dieline (SVG)</button>
        <button className="btn" onClick={onDownloadPdf} disabled={pdfBusy}>{pdfBusy ? "Creating PDF…" : "⤓ Design + mockups (PDF)"}</button>
        <button className="btn" onClick={downloadDesign} disabled={packing}>{packing ? "Packing artwork…" : "⤓ Design file (.json)"}</button>
      </div>
      <p className="hint">The design file keeps your artwork, so you can open it again later with Open, on any device.</p>

      {!s.readOnly && (
        <button className="btn primary review-submit" onClick={onSubmit}>
          Submit for Quote
        </button>
      )}
      <p className="hint">No payment is taken — pricing follows from our team.</p>
    </div>
  );
}
