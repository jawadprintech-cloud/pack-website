// Writes a flat dieline outline for every built-in style, at its first standard size, as JSON for the main site's
// /custom-box-design/ page (hover-to-unfold cards and the hero demo). Run: npx tsx scripts/export-style-dielines.mts <out.json>
import { writeFileSync } from "node:fs";
import { BUILTIN_TEMPLATES } from "../shared/templates/index.ts";
import { buildDieline } from "../shared/dieline.ts";

const out = process.argv[2];
if (!out) throw new Error("usage: export-style-dielines.mts <out.json>");
const r = (n: number) => Math.round(n * 10) / 10;
const path = (pts: number[][]) => "M" + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join("L") + "Z";

const result: Record<string, unknown> = {};
for (const t of BUILTIN_TEMPLATES) {
  const dims = (t as any).standardSizes?.[0]?.dims;
  const dl = buildDieline(t, dims ?? {}, { bleed: 0, safe: 0 });
  result[t.id] = {
    name: t.name,
    w: r(dl.width),
    h: r(dl.height),
    // depth = distance from the root panel in the fold tree, used to stagger the unfold.
    panels: dl.panels.map((p) => ({ d: path(p.polygon) + p.holes.map(path).join(""), kind: p.kind, depth: p.treeDepth, face: p.face ?? null, id: p.id, c: [r(p.center[0]), r(p.center[1])] })),
    folds: dl.foldLines.map(([a, b]) => `M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}`).join(""),
  };
}
writeFileSync(out, JSON.stringify(result));
console.log(Object.keys(result).length, "styles");
