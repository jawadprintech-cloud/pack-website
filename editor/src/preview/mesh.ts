/**
 * Mesh helpers for the 3D preview. Positions are flat xyz triples (z = 0), indices are triangle triples.
 */
import { ShapeUtils, Vector2 } from "three";

/** Longest edge of a panel that bends in 3D (mm). */
const SMOOTH_EDGE = 10;

type P2 = [number, number];

/**
 * Triangulate a panel outline (flat x/y, any winding) with its holes. `smooth` panels bend in 3D
 * (pillow, pouch and bag shapes): the mesh is relaxed toward Delaunay before it is subdivided.
 * Ear clipping alone leaves hair-thin fans that subdivision makes thinner still, and they show the
 * inside face through the bend.
 */
export function triangulatePanel(polygon: P2[], holes: P2[][], smooth: boolean) {
  // Around a hole, ear clipping fans hair-thin triangles out to the far corners; there the mesh gets
  // interior points (and a matching outline spacing, capped so big panels stay fast).
  const seed = smooth && holes.length > 0;
  const spacing = seed ? Math.max(SMOOTH_EDGE, Math.sqrt(ringArea(polygon) / 400)) : 0;
  const prep = (r: P2[]) => (seed ? densifyRing(r, spacing) : r);
  const toV = (r: P2[]) => r.map((p) => new Vector2(p[0], p[1]));
  const contour = toV(prep(polygon));
  if (ShapeUtils.isClockWise(contour)) contour.reverse();
  const rings = holes.map((h) => {
    const v = toV(prep(h));
    return ShapeUtils.isClockWise(v) ? v : v.reverse();
  });
  // triangulateShape drops a repeated closing point in place, so read positions back afterwards.
  const faces = ShapeUtils.triangulateShape(contour, rings);
  let pos: number[] = [];
  for (const v of [contour, ...rings].flat()) pos.push(v.x, v.y, 0);
  let idx: number[] = faces.flat();
  if (smooth) {
    if (seed) idx = insertPoints(pos, idx, gridPoints(polygon, holes, spacing));
    idx = delaunayFlip(pos, idx, 500);
    ({ pos, idx } = subdivideMesh(pos, idx, SMOOTH_EDGE));
  }
  return { pos, idx };
}

/** Midpoint subdivision until every edge is shorter than `maxEdge` (needed for smooth deformation). */
export function subdivideMesh(pos: number[], idx: number[], maxEdge: number) {
  for (let pass = 0; pass < 6; pass++) {
    let longest = 0;
    const len = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1]);
    for (let i = 0; i < idx.length; i += 3) {
      longest = Math.max(longest, len(idx[i], idx[i + 1]), len(idx[i + 1], idx[i + 2]), len(idx[i + 2], idx[i]));
    }
    if (longest <= maxEdge) break;
    const mids = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      let m = mids.get(k);
      if (m === undefined) {
        m = pos.length / 3;
        pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, 0);
        mids.set(k, m);
      }
      return m;
    };
    const next: number[] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    idx = next;
  }
  return { pos, idx };
}


const orient = (pos: number[], a: number, b: number, c: number) =>
  (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 1] - pos[a * 3 + 1]) - (pos[c * 3] - pos[a * 3]) * (pos[b * 3 + 1] - pos[a * 3 + 1]);

/** > 0 when d lies inside the circumcircle of the counter-clockwise triangle a, b, c. */
function inCircle(pos: number[], a: number, b: number, c: number, d: number) {
  const ax = pos[a * 3] - pos[d * 3], ay = pos[a * 3 + 1] - pos[d * 3 + 1];
  const bx = pos[b * 3] - pos[d * 3], by = pos[b * 3 + 1] - pos[d * 3 + 1];
  const cx = pos[c * 3] - pos[d * 3], cy = pos[c * 3 + 1] - pos[d * 3 + 1];
  const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
  // Relative to the size of the configuration, so cocircular points (rectangle corners) never flip.
  const s = (ax * ax + ay * ay) + (bx * bx + by * by) + (cx * cx + cy * cy);
  return det > 1e-9 * s * s;
}

/**
 * Edge flipping toward a Delaunay triangulation. Boundary edges (used by one triangle) are never
 * flipped, so the outline and holes stay exact; the winding of every triangle is preserved.
 */
export function delaunayFlip(pos: number[], idx: number[], maxPasses = 200) {
  const tris = idx.slice();
  const n = tris.length / 3;
  if (!n) return tris;
  const sign = Math.sign(orient(pos, tris[0], tris[1], tris[2])) || 1;
  const N = pos.length / 3;
  for (let pass = 0; pass < maxPasses; pass++) {
    const edges = new Map<number, number>(); // directed edge a*N+b -> triangle
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) edges.set(tris[t * 3 + k] * N + tris[t * 3 + ((k + 1) % 3)], t);
    const touched = new Uint8Array(n);
    let flips = 0;
    for (let t = 0; t < n; t++) {
      if (touched[t]) continue;
      for (let k = 0; k < 3; k++) {
        const a = tris[t * 3 + k], b = tris[t * 3 + ((k + 1) % 3)], c = tris[t * 3 + ((k + 2) % 3)];
        const u = edges.get(b * N + a);
        if (u === undefined || touched[u]) continue;
        let d = -1;
        for (let j = 0; j < 3; j++) { const v = tris[u * 3 + j]; if (v !== a && v !== b) d = v; }
        if (d < 0 || d === c) continue;
        if (!(sign > 0 ? inCircle(pos, a, b, c, d) : inCircle(pos, b, a, c, d))) continue;
        // The quad must be convex: both new triangles keep the mesh winding.
        if (Math.sign(orient(pos, a, d, c)) !== sign || Math.sign(orient(pos, d, b, c)) !== sign) continue;
        tris[t * 3] = a; tris[t * 3 + 1] = d; tris[t * 3 + 2] = c;
        tris[u * 3] = d; tris[u * 3 + 1] = b; tris[u * 3 + 2] = c;
        touched[t] = touched[u] = 1;
        flips++;
        break;
      }
    }
    if (!flips) break;
  }
  return tris;
}

const ringArea = (r: P2[]) => Math.abs(r.reduce((s, a, i) => s + a[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * a[1], 0)) / 2;

/** Insert points along each edge of a closed ring so no edge is longer than `maxEdge`; original vertices are kept. */
function densifyRing(ring: P2[], maxEdge: number): P2[] {
  const out: P2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxEdge));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
  return out;
}

function inRing(p: P2, ring: P2[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToRing(p: P2, ring: P2[]) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return d;
}

/** Staggered grid points inside `contour`, outside `holes`, and clear of every edge. */
export function gridPoints(contour: P2[], holes: P2[][], spacing: number): P2[] {
  const xs = contour.map((p) => p[0]), ys = contour.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const rowH = spacing * 0.866, clear = spacing * 0.45;
  const out: P2[] = [];
  for (let r = 0, y = y0 + rowH / 2; y < y1; r++, y += rowH) {
    for (let x = x0 + (r % 2 ? spacing : spacing / 2); x < x1; x += spacing) {
      const p: P2 = [x, y];
      if (!inRing(p, contour) || holes.some((h) => inRing(p, h))) continue;
      if (distToRing(p, contour) < clear || holes.some((h) => distToRing(p, h) < clear)) continue;
      out.push(p);
    }
  }
  return out;
}

/** Add each point to the mesh by splitting the triangle that contains it (winding kept). */
export function insertPoints(pos: number[], idx: number[], pts: P2[]) {
  const tris = idx.slice();
  const sign = Math.sign(orient(pos, tris[0], tris[1], tris[2])) || 1;
  for (const [x, y] of pts) {
    const p = pos.length / 3;
    pos.push(x, y, 0);
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
      if (orient(pos, a, b, p) * sign <= 0 || orient(pos, b, c, p) * sign <= 0 || orient(pos, c, a, p) * sign <= 0) continue;
      tris[t + 2] = p;
      tris.push(b, c, p, c, a, p);
      break;
    }
  }
  return tris;
}
