import { describe, expect, it } from "vitest";
import { evaluate } from "../shared/expr";
import { buildDieline, mirrorDieline, templateScope } from "../shared/dieline";
import { applySurfaceView, hasInsidePrint, surfaceView, type Design } from "../shared/design";
import { foldedBounds } from "../shared/fold";
import { pointInPolygon, bboxOf, type Pt } from "../shared/geom";
import { BUILTIN_TEMPLATES } from "../shared/templates";
import { validateDims, validateTemplate } from "../shared/validate";
import { DEFAULT_CATALOG } from "../shared/catalog";

const opts = { bleed: 3, safe: 3 };
const settings = DEFAULT_CATALOG.settings;

describe("expression evaluator", () => {
  it("handles precedence, functions and ternaries", () => {
    expect(evaluate("2 + 3 * 4", {})).toBe(14);
    expect(evaluate("(2 + 3) * 4", {})).toBe(20);
    expect(evaluate("-L / 2", { L: 10 })).toBe(-5);
    expect(evaluate("clamp(W * 0.3, 12, 20)", { W: 100 })).toBe(20);
    expect(evaluate("min(1, 2, -3)", {})).toBe(-3);
    expect(evaluate("H <= W ? 1 : 0", { H: 1, W: 2 })).toBe(1);
    expect(evaluate("2 ^ 3 ^ 2", {})).toBe(512);
    expect(evaluate("W > 1 && H > 1", { W: 2, H: 0 })).toBe(0);
  });
  it("rejects unknown identifiers and code", () => {
    expect(() => evaluate("process.exit()", {})).toThrow();
    expect(() => evaluate("foo + 1", {})).toThrow(/Unknown variable/);
    expect(() => evaluate("constructor", {})).toThrow();
  });
});

function distToSeg([px, py]: Pt, [[ax, ay], [bx, by]]: [Pt, Pt]): number {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Sample interior points of a polygon on a grid. */
function interiorSamples(poly: Pt[], n = 7): Pt[] {
  const bb = bboxOf(poly);
  const out: Pt[] = [];
  for (let i = 1; i < n; i++)
    for (let j = 1; j < n; j++) {
      const p: Pt = [bb.x + (bb.w * i) / n, bb.y + (bb.h * j) / n];
      if (pointInPolygon(p, poly)) out.push(p);
    }
  return out;
}

for (const t of BUILTIN_TEMPLATES) {
  describe(`template ${t.id}`, () => {
    const sizes = [
      { label: "default", dims: Object.fromEntries(t.dimensions.map((d) => [d.key, d.default])) },
      ...(t.standardSizes ?? []).map((s) => ({ label: s.label, dims: s.dims })),
    ];

    it("passes structural validation", () => {
      expect(validateTemplate(t, settings)).toEqual([]);
    });

    for (const { label, dims } of sizes) {
      it(`builds a sane dieline at ${label}`, () => {
        const v = validateDims(t, dims, settings);
        expect(v.general).toEqual([]);
        expect(v.ok).toBe(true);
        const dl = buildDieline(t, dims, opts);
        expect(dl.panels.length).toBe(t.panels.length);
        expect(dl.cutLines.length).toBeGreaterThan(3);
        // every child panel's hinge lies on a fold (or perforation) line
        const creases = [...dl.foldLines, ...dl.perfLines];
        for (const p of dl.panels) {
          if (!p.hinge) continue;
          const mid: Pt = [(p.hinge[0][0] + p.hinge[1][0]) / 2, (p.hinge[0][1] + p.hinge[1][1]) / 2];
          if (!creases.some((c) => distToSeg(mid, c) < 1e-3)) throw new Error(`${p.id} has no fold line on its hinge`);
        }
        // panels never overlap on the flat sheet
        for (const a of dl.panels) {
          for (const pt of interiorSamples(a.polygon)) {
            for (const b of dl.panels) {
              if (a === b) continue;
              const inside = pointInPolygon(pt, b.polygon);
              if (inside) throw new Error(`${a.id} overlaps ${b.id} at ${pt.map((n) => n.toFixed(1))}`);
            }
          }
        }
        // everything lies on the sheet
        for (const p of dl.panels) {
          expect(p.bbox.x).toBeGreaterThanOrEqual(0);
          expect(p.bbox.y).toBeGreaterThanOrEqual(0);
          expect(p.bbox.x + p.bbox.w).toBeLessThanOrEqual(dl.width + 1e-6);
          expect(p.bbox.y + p.bbox.h).toBeLessThanOrEqual(dl.height + 1e-6);
        }
      });
    }

    it("folds into a box of the requested size", () => {
      const dims = Object.fromEntries(t.dimensions.map((d) => [d.key, d.default]));
      const dl = buildDieline(t, dims, opts);
      const b = foldedBounds(dl, { progress: 1, open: 0 });
      const [sx, sy, sz] = b.size;
      const tol = 12; // clearances, cover wraps and flap stacking
      const scope = templateScope(t, dims, opts);
      if (t.id === "poly-mailer" || t.id === "hang-tab") {
        // flat items: only the face size matters
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - dims.H)).toBeLessThan(tol);
      } else if (t.id === "toy-box" || t.id === "gable-box") {
        // hang header / roof + handle rise above the body
        const extra = t.id === "toy-box" ? scope.hh : scope.rise + scope.hdl;
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - (dims.H + extra))).toBeLessThan(tol);
        expect(Math.abs(sz - dims.W)).toBeLessThan(tol);
      } else if (t.id === "pillow-box") {
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - dims.W)).toBeLessThan(tol);
        expect(Math.abs(sz - dims.H)).toBeLessThan(tol);
      } else if (t.id === "burger-box") {
        // The reference flares the walls 12°: L/W are the base size, the rim is wider.
        const flareTol = 2 * dims.H * Math.sin((12 * Math.PI) / 180) + 2;
        expect(Math.abs(sx - dims.L)).toBeLessThan(flareTol);
        expect(Math.abs(sy - dims.H)).toBeLessThan(tol);
        expect(Math.abs(sz - dims.W)).toBeLessThan(flareTol);
      } else if (t.deform?.type === "pouch") {
        // Film pouches: face size is L × H; they fill out to at most the gusset / fill thickness.
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - dims.H)).toBeLessThan(tol);
        expect(sz).toBeGreaterThan(dims.W * 0.4);
        expect(sz).toBeLessThan(dims.W + tol);
      } else if (t.id === "french-fry-box") {
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - dims.H)).toBeLessThan(tol);
        expect(Math.abs(sz - dims.W)).toBeLessThan(tol);
      } else {
        expect(Math.abs(sx - dims.L)).toBeLessThan(tol);
        expect(Math.abs(sy - dims.H)).toBeLessThan(tol);
        expect(Math.abs(sz - dims.W)).toBeLessThan(tol);
      }
    });

    it("flat state lies in a plane", () => {
      const dims = Object.fromEntries(t.dimensions.map((d) => [d.key, d.default]));
      const dl = buildDieline(t, dims, opts);
      const b = foldedBounds(dl, { progress: 0, open: 0 });
      expect(b.size[2]).toBeLessThan(1e-6);
      expect(Math.abs(b.size[0] - (dl.width - 2 * (opts.bleed + 10)))).toBeLessThan(1);
    });
  });
}

describe("holes, perforations and extra joins", () => {
  const get = (id: string) => BUILTIN_TEMPLATES.find((t) => t.id === id)!;
  const build = (id: string) => {
    const t = get(id);
    return buildDieline(t, Object.fromEntries(t.dimensions.map((d) => [d.key, d.default])), opts);
  };
  it("cuts holes inside their panels and adds them to the cut lines", () => {
    const tab = build("hang-tab");
    expect(tab.byId.front.holes.length).toBe(1);
    expect(tab.byId.back.holes.length).toBe(1);
    const plain = build("pillow-box");
    expect(plain.panels.every((p) => p.holes.length === 0)).toBe(true);
    // both layers of the folded header card line up: mirror the back hole across the fold
    const foldY = tab.byId.front.bbox.y;
    const f = bboxOf(tab.byId.front.holes[0]);
    const b = bboxOf(tab.byId.back.holes[0]);
    expect(b.x).toBeCloseTo(f.x, 6);
    expect(2 * foldY - (b.y + b.h)).toBeCloseTo(f.y, 6);
  });
  it("rejects holes that do not fit", () => {
    const t = get("hang-tab");
    const bad = { ...t, panels: t.panels.map((p) => (p.id === "front" ? { ...p, holes: [{ shape: "circle" as const, x: 0, y: 0, w: 20 }] } : p)) };
    expect(() => buildDieline(bad, { L: 100, H: 50 }, opts)).toThrow(/does not fit/);
  });
  it("draws perforations instead of cuts or folds on tear-away joins", () => {
    const dl = build("perforated-display-box");
    expect(dl.perfLines.length).toBeGreaterThan(0);
    const perfLen = dl.perfLines.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    const { L, W } = dl.dims;
    const glue = templateScope(get("perforated-display-box"), dl.dims, opts).glue;
    // front + two sides + glue flap
    expect(perfLen).toBeCloseTo(L + 2 * W + glue, 3);
    expect(build("reverse-tuck-end").perfLines.length).toBe(0);
  });
  it("turns extra joins into folds rather than cuts", () => {
    const dl = build("perforated-display-box");
    const right = dl.byId["right-tear"].bbox;
    const vertical = (x: number) =>
      dl.foldLines.filter(([a, b]) => Math.abs(a[0] - x) < 1e-6 && Math.abs(b[0] - x) < 1e-6 && Math.min(a[1], b[1]) < right.y + right.h - 1).length;
    expect(vertical(right.x)).toBeGreaterThan(0);
    expect(vertical(right.x + right.w)).toBeGreaterThan(0);
  });
});

describe("validation", () => {
  const rte = BUILTIN_TEMPLATES.find((t) => t.id === "reverse-tuck-end")!;
  it("rejects out-of-range dimensions", () => {
    const v = validateDims(rte, { L: 5, W: 60, H: 150 }, settings);
    expect(v.ok).toBe(false);
    expect(v.fields.L).toMatch(/at least/);
  });
  it("rejects constraint violations", () => {
    const mailer = BUILTIN_TEMPLATES.find((t) => t.id === "mailer-box")!;
    const v = validateDims(mailer, { L: 300, W: 100, H: 150 }, settings);
    expect(v.ok).toBe(false);
    expect(v.general.join(" ")).toMatch(/Height/);
  });
  it("rejects dielines larger than the maximum sheet", () => {
    const v = validateDims(rte, { L: 400, W: 220, H: 600 }, settings);
    expect(v.ok).toBe(false);
    expect(v.general.join(" ")).toMatch(/maximum sheet/);
  });
  it("reports bad admin templates", () => {
    expect(validateTemplate({ schema: 1, id: "X", name: "" }, settings).length).toBeGreaterThan(0);
    const broken = { ...rte, id: "broken", panels: [...rte.panels, { id: "x", label: "X", parent: "nope", edge: "top", depth: 10 }] };
    expect(validateTemplate(broken, settings).join(" ")).toMatch(/Unknown panel/);
  });
});

describe("interior (mirrored) dieline", () => {
  const t = BUILTIN_TEMPLATES.find((x) => x.id === "reverse-tuck-end")!;
  const dl = buildDieline(t, { L: 90, W: 60, H: 150 }, opts);
  const m = mirrorDieline(dl);
  it("mirrors every panel left-to-right and keeps sizes", () => {
    for (const p of dl.panels) {
      const q = m.byId[p.id];
      expect(q.bbox.w).toBeCloseTo(p.bbox.w, 6);
      expect(q.center[0]).toBeCloseTo(dl.width - p.center[0], 6);
      expect(q.center[1]).toBeCloseTo(p.center[1], 6);
    }
    expect(m.cutLines.length).toBe(dl.cutLines.length);
    expect(mirrorDieline(dl)).toBe(m); // cached
  });
  it("swaps the left-to-right order of panels when seen from inside", () => {
    // Reference layout: glue | back | left | front | right (outside view).
    expect(dl.byId["back"].center[0]).toBeLessThan(dl.byId["right"].center[0]);
    expect(m.byId["back"].center[0]).toBeGreaterThan(m.byId["right"].center[0]);
  });
});

describe("surface views", () => {
  const design = {
    version: 1, name: "x", styleId: "mailer-box", dims: {}, sizeMode: "custom", unit: "mm", materialId: "kraft",
    colors: { base: { hex: "#ffffff" }, panels: {} }, laminationId: null, elements: [],
  } as unknown as Design;
  it("edits to the interior never touch the exterior and vice versa", () => {
    const inside = surfaceView(design, "inside");
    expect(inside.elements).toEqual([]);
    expect(inside.colors.base).toBeNull();
    const edited = applySurfaceView(design, "inside", { ...inside, colors: { base: { hex: "#ff0000" }, panels: {} } });
    expect(edited.colors.base?.hex).toBe("#ffffff");
    expect(edited.inside?.colors.base?.hex).toBe("#ff0000");
    expect(hasInsidePrint(edited)).toBe(true);
    const out = applySurfaceView(edited, "outside", { ...surfaceView(edited, "outside"), name: "y" });
    expect(out.inside?.colors.base?.hex).toBe("#ff0000");
    expect(hasInsidePrint(design)).toBe(false);
  });
});
