import { describe, expect, it } from "vitest";
import { delaunayFlip, triangulatePanel } from "../src/preview/mesh";

type P2 = [number, number];
const circle = (cx: number, cy: number, r: number, n = 36): P2[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as P2);
const ringArea = (r: P2[]) => Math.abs(r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);

function stats(pos: number[], idx: number[]) {
  let area = 0, worstWidth = Infinity;
  for (let i = 0; i < idx.length; i += 3) {
    const P = (k: number) => [pos[idx[i + k] * 3], pos[idx[i + k] * 3 + 1]];
    const [a, b, c] = [P(0), P(1), P(2)];
    const A = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    const longest = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1]));
    area += A;
    // Only long triangles matter: a long hair-thin sliver is what shows through a bent panel.
    if (longest > 5) worstWidth = Math.min(worstWidth, (2 * A) / longest);
  }
  return { area, worstWidth };
}

describe("preview mesh", () => {
  // A hang-hole bag front: ear clipping alone fans 200 mm slivers from the hole to the corners.
  const outline: P2[] = [[0, 0], [140, 0], [140, -200], [0, -200]];
  const hole = circle(70, -12, 4);

  it("covers a holed panel exactly and keeps the triangles well shaped when it bends", () => {
    const { pos, idx } = triangulatePanel(outline, [hole], true);
    const s = stats(pos, idx);
    expect(s.area).toBeCloseTo(ringArea(outline) - ringArea(hole), 6);
    expect(s.worstWidth).toBeGreaterThan(0.3);
  });

  it("leaves flat panels as plain ear-clipped meshes", () => {
    const { pos, idx } = triangulatePanel(outline, [], false);
    expect(pos.length / 3).toBe(4);
    expect(idx.length / 3).toBe(2);
  });

  it("flips toward Delaunay without changing the outline or the winding", () => {
    // Thin fan: one far apex joined to a dense row of points.
    const pos: number[] = [0, 0, 0, 100, 0, 0, 100, 1, 0, 50, 1, 0, 0, 1, 0];
    const idx = [0, 1, 2, 0, 2, 3, 0, 3, 4];
    const out = delaunayFlip(pos, idx);
    const sign = (t: number[]) => Math.sign((pos[t[1] * 3] - pos[t[0] * 3]) * (pos[t[2] * 3 + 1] - pos[t[0] * 3 + 1]) - (pos[t[2] * 3] - pos[t[0] * 3]) * (pos[t[1] * 3 + 1] - pos[t[0] * 3 + 1]));
    for (let i = 0; i < out.length; i += 3) expect(sign(out.slice(i, i + 3))).toBe(1);
    expect(stats(pos, out).area).toBeCloseTo(100, 9);
    expect(out).not.toEqual(idx);
  });
});
