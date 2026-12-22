// Flat dieline drawing for one of the online designer's box styles. Outlines come from the designer itself
// (editor.packlegacy.com): data/box-design-dielines.json is written by packlegacy-editor/scripts/export-style-dielines.mts,
// at each style's first standard size. Re-run that script if the designer's templates change.
import dielines from "@/data/box-design-dielines.json";

export type DielineData = {
  name: string;
  w: number;
  h: number;
  panels: { d: string; kind: string; depth: number; face: string | null; id: string; c: [number, number] }[];
  folds: string;
};
export const DIELINES = dielines as unknown as Record<string, DielineData>;

/** `--d` on each panel is its distance from the base panel, so CSS can unfold the panels outward in order. */
export default function StyleDieline({ id, className, pad = 4 }: { id: string; className?: string; pad?: number }) {
  const dl = DIELINES[id];
  if (!dl) return null;
  return (
    <svg className={className} viewBox={`${-pad} ${-pad} ${dl.w + pad * 2} ${dl.h + pad * 2}`} aria-hidden="true" focusable="false">
      {dl.panels.map((p) => (
        <path key={p.id} d={p.d} className={p.kind === "panel" ? "dl-panel" : "dl-flap"} style={{ "--d": p.depth } as React.CSSProperties} />
      ))}
      <path className="dl-fold" d={dl.folds} />
    </svg>
  );
}
