// npm run dielines: draws the product dieline templates listed in data/dieline-templates.json as vector PDFs in
// public/pages/dielines/templates/ (one per page, named <product>-dieline-template.pdf). lib/dielines.ts offers them
// through the quote form's "Download Templates" option.
//
// Each template is drawn at true size (1:1) from a sample length × width × height. The drawings are illustrative:
// flap depths and board allowances are typical values, not checked against a cutting die. To change a sample size or a
// structure, edit the JSON (or the structure below) and run this again. `--svg <folder>` also writes SVG previews.
import { promises as fs } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "pages", "dielines", "templates");
const MM = 72 / 25.4; // PDF points per millimetre
const BLEED = 3;
const SAFE = 3;
const COLOR = { cut: "#111111", crease: "#E4002B", perf: "#7B2CBF", bleed: "#BDE6CC", safe: "#1565C0", glue: "#FFE8A3", hole: "#E6EBF0", magnet: "#0B8743", green: "#0B8743", ink: "#1F2937", muted: "#6B7280", label: "#7A828E", dim: "#374151" };

export const fileSlug = (name) => name.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const fileNameFor = (name) => `${fileSlug(name)}-dieline-template.pdf`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pair = (v) => (Array.isArray(v) ? v : [v || 0, v || 0]);
const n2 = (v) => (Math.round(v * 100) / 100).toString();
const inches = (mm) => (mm / 25.4).toFixed(2);

// ---- Drawing model: everything in millimetres, y pointing down --------------------------------------------------------
// rects: panels with square corners. An edge shared by two panels (or carrying a flap) becomes a crease; a free edge is a cut.
// shapes: flaps and other outlines; each edge is "cut", "base" (crease on a panel edge) or "none" (drawn by something else).

const sheet = () => ({ rects: [], shapes: [], bases: [], lines: [], holes: [], dims: [], magnets: [], titles: [], uses: new Set() });

function R(s, x, y, w, h, label = "", o = {}) {
  const r = { x, y, w, h, label, safe: o.safe !== false, glue: !!o.glue };
  s.rects.push(r);
  if (r.glue) s.uses.add("glue");
  return r;
}
function addBase(s, a, b) {
  if (Math.abs(a[1] - b[1]) < 0.01) s.bases.push({ o: "h", c: a[1], a: a[0], b: b[0] });
  else if (Math.abs(a[0] - b[0]) < 0.01) s.bases.push({ o: "v", c: a[0], a: a[1], b: b[1] });
  else s.lines.push({ type: "crease", pts: [a, b] });
}
const FRAME = {
  t: (r) => [[r.x, r.y], [1, 0], [0, -1], r.w],
  b: (r) => [[r.x, r.y + r.h], [1, 0], [0, 1], r.w],
  l: (r) => [[r.x, r.y], [0, 1], [-1, 0], r.h],
  r: (r) => [[r.x + r.w, r.y], [0, 1], [1, 0], r.h],
};
/** A flap on one side of a panel. inset: how far its base stops short of each end; taper: how much the outer edge narrows. */
function F(s, r, side, depth, o = {}) {
  const [p0, u, n, len] = FRAME[side](r);
  const [i1, i2] = pair(o.inset), [t1, t2] = pair(o.taper);
  const at = (a, d) => [p0[0] + u[0] * a + n[0] * d, p0[1] + u[1] * a + n[1] * d];
  const A = at(i1, 0), D = at(len - i2, 0), B = at(i1 + t1, depth), C = at(len - i2 - t2, depth);
  s.shapes.push({ pts: [A, B, C, D], edges: ["cut", "cut", "cut", "base"], radii: [0, o.r || 0, o.r || 0, 0], label: o.label || "", glue: !!o.glue });
  addBase(s, A, D);
  if (o.glue) s.uses.add("glue");
}
/** A free outline. edges[i] is the type of the edge from pts[i] to the next point. */
function P(s, pts, edges, o = {}) {
  s.shapes.push({ pts, edges, radii: o.radii || pts.map(() => 0), label: o.label || "", glue: !!o.glue });
  pts.forEach((p, i) => { if (edges[i] === "base") addBase(s, p, pts[(i + 1) % pts.length]); });
}
function Ln(s, type, pts, label = "") {
  s.lines.push({ type, pts, label });
  if (type === "perf") s.uses.add("perf");
}
/** A cut-out with rounded corners (window, vent, hand hole). */
function HR(s, x, y, w, h, r = 0, label = "") {
  s.holes.push({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r, label });
  s.uses.add("hole");
}
function HC(s, cx, cy, r, label = "") {
  s.holes.push({ circle: [cx, cy, r], label });
  s.uses.add("hole");
}
function Mg(s, cx, cy) {
  s.magnets.push([cx, cy]);
  s.uses.add("magnet");
}
const DH = (s, x1, x2, y, label) => s.dims.push({ o: "h", a: x1, b: x2, c: y, label });
const DV = (s, y1, y2, x, label) => s.dims.push({ o: "v", a: y1, b: y2, c: x, label });
const dimLabel = (letter, mm) => `${letter} ${n2(mm)} mm (${inches(mm)} in)`;

function bbox(s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const r of s.rects) { add(r.x, r.y); add(r.x + r.w, r.y + r.h); }
  for (const sh of s.shapes) sh.pts.forEach((p) => add(p[0], p[1]));
  for (const l of s.lines) l.pts.forEach((p) => add(p[0], p[1]));
  for (const h of s.holes) (h.circle ? [[h.circle[0] - h.circle[2], h.circle[1] - h.circle[2]], [h.circle[0] + h.circle[2], h.circle[1] + h.circle[2]]] : h.pts).forEach((p) => add(p[0], p[1]));
  for (const d of s.dims) { if (d.o === "h") { add(d.a, d.c - 7); add(d.b, d.c + 3); } else { add(d.c - 3, d.a); add(d.c + 7, d.b); } }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
function shift(s, dx, dy) {
  const mv = (p) => { p[0] += dx; p[1] += dy; };
  for (const r of s.rects) { r.x += dx; r.y += dy; }
  for (const sh of s.shapes) sh.pts.forEach(mv);
  for (const l of s.lines) l.pts.forEach(mv);
  for (const h of s.holes) { if (h.circle) mv(h.circle); else h.pts.forEach(mv); }
  s.magnets.forEach(mv);
  for (const b of s.bases) { if (b.o === "h") { b.c += dy; b.a += dx; b.b += dx; } else { b.c += dx; b.a += dy; b.b += dy; } }
  for (const d of s.dims) { if (d.o === "h") { d.c += dy; d.a += dx; d.b += dx; } else { d.c += dx; d.a += dy; d.b += dy; } }
  for (const t of s.titles) { t.x += dx; t.y += dy; }
  return s;
}
/** Several pieces (base and lid, sleeve and tray) laid out in a row or a column, each with its name above it. */
function arrange(pieces, dir = "row", gap = 45) {
  const out = sheet();
  let at = 0;
  for (const [title, s] of pieces) {
    const b = bbox(s);
    shift(s, (dir === "row" ? at : 0) - b.x0, (dir === "row" ? 0 : at) - b.y0);
    if (title) s.titles.push({ text: title, x: dir === "row" ? at : 0, y: dir === "row" ? 0 : at });
    for (const k of ["rects", "shapes", "bases", "lines", "holes", "dims", "magnets", "titles"]) out[k].push(...s[k]);
    s.uses.forEach((u) => out.uses.add(u));
    at += (dir === "row" ? b.w : b.h) + gap;
  }
  return out;
}

// ---- Structures -------------------------------------------------------------------------------------------------------

/** Tuck-end carton: four panels in a row with a glue flap, tuck closures and dust flaps. */
function tuckEnd(L, W, H, o = {}) {
  const s = sheet();
  const front = R(s, 0, 0, L, H, "Front"), sideA = R(s, L, 0, W, H, "Side"), back = R(s, L + W, 0, L, H, "Back"), sideB = R(s, 2 * L + W, 0, W, H, "Side");
  F(s, front, "l", 15, { taper: [5, 5], glue: true, label: "Glue flap" });
  const tk = clamp(W * 0.5, 10, 20), dust = Math.min(L / 2 - 1, W * 0.8), dt = Math.min(dust * 0.45, W * 0.4);
  const closure = (panel, side) => {
    const lid = R(s, panel.x, side === "t" ? -W : H, L, W, side === "t" ? "Top lid" : "Bottom lid");
    F(s, lid, side, tk, { taper: [3, 3], r: Math.min(8, tk * 0.5), label: "Tuck flap" });
    // The dust flap's slanted edge points away from the panel that carries the lid.
    const onBack = panel === back;
    F(s, sideA, side, dust, { taper: onBack ? [dt, 2] : [2, dt], r: 2, label: "Dust flap" });
    F(s, sideB, side, dust, { taper: onBack ? [2, dt] : [dt, 2], r: 2, label: "Dust flap" });
  };
  closure(back, "t");
  let bottom = W + tk;
  if (o.snap) {
    // 1-2-3 (snap-lock) bottom: the back flap folds first, the two side hooks second, the front tab locks them.
    bottom = W * 0.72;
    F(s, back, "b", W * 0.72, { taper: [L * 0.16, L * 0.16], r: 4, label: "Bottom flap 1" });
    const hook = Math.min(W * 0.6, L / 2 - 1);
    F(s, sideA, "b", hook, { taper: [W * 0.45, 1], r: 2, label: "Lock flap 2" });
    F(s, sideB, "b", hook, { taper: [1, W * 0.45], r: 2, label: "Lock flap 2" });
    F(s, front, "b", W * 0.5, { inset: [L * 0.12, L * 0.12], taper: [L * 0.1, L * 0.1], r: 4, label: "Lock tab 3" });
  } else closure(o.rte ? front : back, "b");

  if (o.window) HR(s, L * 0.2, H * 0.22, L * 0.6, H * 0.5, 5, "Window cut-out");
  if (o.tearStrip) {
    // A tear strip round the top of the carton, opened by pulling the tab.
    for (const y of [H * 0.16, H * 0.16 + 8]) Ln(s, "perf", [[-15, y], [2 * L + 2 * W, y]], y < H * 0.2 ? "Tear strip" : "");
  }
  if (o.dispenser) {
    const x1 = L * 0.2, x2 = L * 0.8, top = H * 0.68, r = Math.min(12, L * 0.15);
    Ln(s, "perf", [[x1, H], [x1, top + r], [x1 + r * 0.3, top + r * 0.3], [x1 + r, top], [x2 - r, top], [x2 - r * 0.3, top + r * 0.3], [x2, top + r], [x2, H]], "Tear-out dispenser opening");
  }
  if (o.perfDisplay) {
    // The top tears away along this line and the base stays as a display tray.
    const lo = H * 0.5, hi = H * 0.14;
    Ln(s, "perf", [[-15, lo], [L, lo], [L + W, hi], [2 * L + W, hi], [2 * L + 2 * W, lo]], "Tear-away line");
  }
  const y = H + bottom + 14;
  DH(s, 0, L, y, dimLabel("L", L));
  DH(s, L, L + W, y, dimLabel("W", W));
  DV(s, 0, H, 2 * L + 2 * W + 12, dimLabel("H", H));
  return s;
}

/** Roll-end tuck-front mailer (also the pizza box and the pop-up display, which change a few details). */
function mailerBox(L, W, H, o = {}) {
  const s = sheet(), inner = H - 2, tk = H - 3, dust = Math.min(W * 0.4, 70);
  const lid = R(s, 0, 0, L, W, o.popup ? "Lid / pop-up header" : "Lid (top)"), back = R(s, 0, W, L, H, "Back");
  R(s, 0, W + H, L, W, "Bottom");
  const front = R(s, 0, 2 * W + H, L, H, "Front");
  R(s, 0, 2 * W + 2 * H, L, inner, "Front inner (rolls over)", { safe: false });
  F(s, lid, "t", tk, { taper: [4, 4], r: Math.min(12, tk * 0.4), label: "Lid tuck flap" });
  for (const side of ["l", "r"]) {
    F(s, lid, side, tk, { taper: [Math.min(W * 0.25, tk), 3], r: 3, label: "Lid ear" });
    F(s, back, side, dust, { taper: [2, dust * 0.35], r: 4, label: "Dust flap" });
    F(s, front, side, dust, { taper: [dust * 0.35, 2], r: 4, label: "Dust flap" });
  }
  R(s, -H, W + H, H, W, "Left side");
  R(s, L, W + H, H, W, "Right side");
  let reach = H;
  if (!o.pizza) {
    // Double side walls: the inner wall rolls over and its tabs lock into slots in the bottom panel.
    reach = H + inner + 5;
    const li = R(s, -H - inner, W + H, inner, W, "Side inner (rolls over)", { safe: false }), ri = R(s, L + H, W + H, inner, W, "Side inner (rolls over)", { safe: false });
    for (const [panel, side, x] of [[li, "l", 2.5], [ri, "r", L - 2.5]]) for (const k of [0.18, 0.62]) {
      F(s, panel, side, 5, { inset: [W * k, W * (0.8 - k)], taper: [1, 1] });
      Ln(s, "cut", [[x, W + H + W * k], [x, W + H + W * (k + 0.2)]]);
    }
  } else {
    const r = Math.min(6, H * 0.22);
    HC(s, L * 0.3, W + H / 2, r, "");
    HC(s, L * 0.7, W + H / 2, r, "");
    Ln(s, "crease", [[L * 0.3, W + H / 2 - r], [L * 0.3, W + H / 2 - r]], "Steam vents");
  }
  if (o.popup) {
    Ln(s, "crease", [[0, W * 0.5], [L, W * 0.5]], "Header fold");
    Ln(s, "cut", [[L * 0.2, W + H * 0.5], [L * 0.8, W + H * 0.5]], "Header tuck slot");
    Ln(s, "perf", [[0, 2 * W + H + H * 0.45], [L, 2 * W + H + H * 0.45]], "Tear-down front (optional)");
  }
  DH(s, 0, L, 2 * W + 2 * H + inner + 14, dimLabel("L", L));
  DV(s, W + H, 2 * W + H, L + Math.max(reach, dust) + 12, dimLabel("W", W));
  DV(s, 2 * W + H, 2 * W + 2 * H, L + Math.max(reach, dust) + 12, dimLabel("H", H));
  return s;
}

/** Regular slotted container (shipping carton), optionally with a tear-away front for shelf-ready packaging. */
function slotted(L, W, H, o = {}) {
  const s = sheet(), f = W / 2, slot = 3, widths = [L, W, L, W], names = ["Front", "Side", "Back", "Side"];
  let x = 0, first;
  widths.forEach((w, i) => {
    const p = R(s, x, f, w, H, names[i]);
    first ||= p;
    R(s, x + slot / 2, 0, w - slot, f, i % 2 ? "Inner flap" : "Outer flap", { safe: false });
    R(s, x + slot / 2, f + H, w - slot, f, i % 2 ? "Inner flap" : "Outer flap", { safe: false });
    x += w;
  });
  F(s, first, "l", 35, { taper: [8, 8], glue: true, label: "Glue tab" });
  if (o.shelfReady) {
    const lo = f + H * 0.5, hi = f + H * 0.14;
    Ln(s, "perf", [[-35, lo], [0, lo], [L, lo], [L + W, hi], [2 * L + W, hi], [2 * L + 2 * W, lo]], "Tear-away line");
    HR(s, L / 2 - 20, lo - 9, 40, 18, 9, "");
    Ln(s, "crease", [[L / 2, lo - 14], [L / 2, lo - 14]], "Finger hole");
  }
  const y = 2 * f + H + 14;
  DH(s, 0, L, y, dimLabel("L", L));
  DH(s, L, L + W, y, dimLabel("W", W));
  DV(s, f, f + H, 2 * L + 2 * W + 12, dimLabel("H", H));
  return s;
}

/** Paper wrap for a rigid (greyboard) tray: a cross with turn-ins and corner tabs. */
function rigidCross(s, L, W, H, name) {
  const t = 15;
  R(s, 0, 0, L, W, name);
  const top = R(s, 0, -H, L, H, "Wall"), bot = R(s, 0, W, L, H, "Wall"), lf = R(s, -H, 0, H, W, "Wall"), rt = R(s, L, 0, H, W, "Wall");
  F(s, top, "t", t, { taper: [2, 2], label: "Turn-in" });
  F(s, bot, "b", t, { taper: [2, 2], label: "Turn-in" });
  F(s, lf, "l", t, { taper: [2, 2], label: "Turn-in" });
  F(s, rt, "r", t, { taper: [2, 2], label: "Turn-in" });
  for (const side of ["l", "r"]) {
    F(s, top, side, t, { taper: [0, 3], label: "Corner tab" });
    F(s, bot, side, t, { taper: [3, 0], label: "Corner tab" });
  }
  DH(s, 0, L, W + H + t + 14, dimLabel("L", L));
  DV(s, 0, W, L + H + t + 12, dimLabel("W", W));
  DV(s, W, W + H, L + H + t + 12, dimLabel("H", H));
  return { top, bot, lf, rt };
}
/** One-piece folding tray: a cross whose end walls carry glue tabs. */
function foldingCross(s, L, W, H, name) {
  const g = Math.min(15, H * 0.8);
  R(s, 0, 0, L, W, name);
  R(s, 0, -H, L, H, "Wall");
  R(s, 0, W, L, H, "Wall");
  const lf = R(s, -H, 0, H, W, "Wall"), rt = R(s, L, 0, H, W, "Wall");
  for (const wall of [lf, rt]) for (const side of ["t", "b"]) F(s, wall, side, g, { taper: wall === lf ? [4, 2] : [2, 4], glue: true, label: "Glue tab" });
  DH(s, 0, L, W + H + 14, dimLabel("L", L));
  DV(s, 0, W, L + H + 12, dimLabel("W", W));
  DV(s, W, W + H, L + H + 12, dimLabel("H", H));
}
const piece = (build) => { const s = sheet(); build(s); return s; };

function twoPieceRigid(L, W, H) {
  const lidH = Math.max(25, Math.round(H * 0.45));
  return arrange([
    ["Base wrap", piece((s) => rigidCross(s, L, W, H, "Base"))],
    ["Lid wrap", piece((s) => rigidCross(s, L + 5, W + 5, lidH, "Lid top"))],
  ]);
}
function twoPieceFolding(L, W, H) {
  const lidH = Math.max(20, Math.round(H * 0.5));
  return arrange([
    ["Base", piece((s) => foldingCross(s, L, W, H, "Base"))],
    ["Lid", piece((s) => foldingCross(s, L + 3, W + 3, lidH, "Lid top"))],
  ]);
}
function shoulderNeck(L, W, H) {
  const baseH = Math.round(H * 0.6), lidH = H - baseH, neckH = baseH + Math.min(20, lidH - 5), t = 15;
  const neck = piece((s) => {
    let x = 0, first;
    [L - 5, W - 5, L - 5, W - 5].forEach((w, i) => {
      const p = R(s, x, 0, w, neckH, i % 2 ? "Neck side" : "Neck front / back");
      first ||= p;
      F(s, p, "t", t, { taper: [1, 1], label: "Turn-in" });
      F(s, p, "b", t, { taper: [1, 1], label: "Turn-in" });
      x += w;
    });
    F(s, first, "l", t, { taper: [3, 3], glue: true, label: "Glue tab" });
    DH(s, 0, L - 5, neckH + t + 14, dimLabel("Neck L", L - 5));
    DV(s, 0, neckH, x + 12, dimLabel("Neck H", neckH));
  });
  const top = arrange([
    ["Base wrap", piece((s) => rigidCross(s, L, W, baseH, "Base"))],
    ["Lid wrap", piece((s) => rigidCross(s, L, W, lidH, "Lid top"))],
  ]);
  return arrange([["", top], ["Neck (shoulder) wrap", neck]], "col", 60);
}

/** Magnetic closure rigid box (hinged lid with a front flap), or a book-style box when o.book is set. */
function magnetic(L, W, H, o = {}) {
  const t = 15, cw = L + 4;
  const caseWrap = piece((s) => {
    const rows = o.book ? [["Front cover", W + 4], ["Spine", H + 2], ["Back cover", W + 4]] : [["Closure flap", H], ["Lid", W + 4], ["Back / spine", H + 2], ["Base", W + 4]];
    let y = 0;
    const panels = rows.map(([name, h]) => {
      const p = R(s, 0, y, cw, h, name);
      F(s, p, "l", t, { taper: [1, 1] });
      F(s, p, "r", t, { taper: [1, 1] });
      y += h;
      return p;
    });
    F(s, panels[0], "t", t, { taper: [2, 2], label: "Turn-in" });
    F(s, panels[panels.length - 1], "b", t, { taper: [2, 2], label: "Turn-in" });
    const my = o.book ? 14 : H / 2;
    Mg(s, cw * 0.25, my);
    Mg(s, cw * 0.75, my);
    DH(s, 0, cw, y + t + 14, dimLabel("L", L));
    let dy = 0;
    rows.forEach(([name, h]) => { if (name === "Lid" || name === "Front cover") DV(s, dy, dy + h, cw + t + 12, dimLabel("W", W)); if (name === "Back / spine" || name === "Spine") DV(s, dy, dy + h, cw + t + 12, dimLabel("H", H)); dy += h; });
  });
  const tray = piece((s) => {
    const walls = rigidCross(s, L, W, H - 3, "Tray base");
    Mg(s, L * 0.25, walls.bot.y + (H - 3) / 2);
    Mg(s, L * 0.75, walls.bot.y + (H - 3) / 2);
  });
  return arrange([["Case wrap (outer)", caseWrap], ["Tray wrap (inner)", tray]]);
}

/** Collapsible rigid box: side walls fold inwards so the box ships flat. */
function collapsible(L, W, H) {
  const s = sheet(), t = 15, d = Math.min(H, W / 2);
  R(s, 0, 0, L, W, "Base");
  R(s, 0, -H, L, H, "Back wall");
  const lid = R(s, 0, -H - W, L, W, "Lid"), flap = R(s, 0, -2 * H - W, L, H, "Closure flap"), front = R(s, 0, W, L, H, "Front wall");
  const lf = R(s, -H, 0, H, W, "Side wall (folds in)"), rt = R(s, L, 0, H, W, "Side wall (folds in)");
  for (const [x, dir] of [[0, -1], [L, 1]]) {
    Ln(s, "crease", [[x, 0], [x + dir * d, d]]);
    Ln(s, "crease", [[x, W], [x + dir * d, W - d]]);
    if (W > 2 * d) Ln(s, "crease", [[x + dir * d, d], [x + dir * d, W - d]]);
  }
  for (const wall of [lf, rt]) for (const side of ["t", "b"]) F(s, wall, side, 22, { taper: [3, 3], glue: true, label: "Tape tab" });
  F(s, flap, "t", t, { taper: [2, 2], label: "Turn-in" });
  for (const side of ["l", "r"]) { F(s, flap, side, t, { taper: [1, 1] }); F(s, lid, side, t, { taper: [1, 1] }); }
  F(s, front, "b", t, { taper: [2, 2], label: "Turn-in" });
  F(s, lf, "l", t, { taper: [2, 2], label: "Turn-in" });
  F(s, rt, "r", t, { taper: [2, 2], label: "Turn-in" });
  for (const k of [0.25, 0.75]) { Mg(s, L * k, -2 * H - W + H / 2); Mg(s, L * k, W + H / 2); }
  DH(s, 0, L, W + H + t + 14, dimLabel("L", L));
  DV(s, 0, W, L + H + t + 12, dimLabel("W", W));
  DV(s, W, W + H, L + H + t + 12, dimLabel("H", H));
  return s;
}

/** Sleeve and tray (drawer box). Rigid: paper wraps with turn-ins. Folding: a glued sleeve with an optional window. */
function drawer(L, W, H, o = {}) {
  const t = 15;
  const sleeve = piece((s) => {
    let x = 0, first;
    [["Sleeve top", W + 3], ["Sleeve side", H + 3], ["Sleeve bottom", W + 3], ["Sleeve side", H + 3]].forEach(([name, w]) => {
      const p = R(s, x, 0, w, L, name);
      first ||= p;
      if (o.rigid) { F(s, p, "t", t, { taper: [1, 1], label: "Turn-in" }); F(s, p, "b", t, { taper: [1, 1], label: "Turn-in" }); }
      x += w;
    });
    F(s, first, "l", 15, { taper: [4, 4], glue: true, label: "Glue flap" });
    if (o.window) HR(s, (W + 3) * 0.2, L * 0.12, (W + 3) * 0.6, L * 0.76, 6, "Window cut-out");
    DH(s, 0, W + 3, L + (o.rigid ? t : 0) + 14, dimLabel("W", W + 3));
    DH(s, W + 3, W + H + 6, L + (o.rigid ? t : 0) + 14, dimLabel("H", H + 3));
    DV(s, 0, L, x + 12, dimLabel("L", L));
  });
  const tray = piece((s) => {
    if (o.rigid) {
      const walls = rigidCross(s, W, L, H, "Tray base");
      Ln(s, "cut", [[W / 2 - 8, walls.bot.y + H / 2], [W / 2 + 8, walls.bot.y + H / 2]], "Ribbon pull slot");
    } else foldingCross(s, W, L, H, "Tray base");
  });
  return arrange([[o.rigid ? "Sleeve wrap" : "Sleeve", sleeve], [o.rigid ? "Tray (drawer) wrap" : "Tray (drawer)", tray]]);
}

/** Counter display tray: sloped side walls, optional header card or front cut-out. */
function counterDisplay(L, W, H, o = {}) {
  const s = sheet(), hf = H * (o.front || 0.4), hh = H * (o.header || 0), g = Math.min(22, W * 0.3);
  R(s, 0, 0, L, W, "Base");
  const back = R(s, 0, -H, L, H, "Back wall");
  if (hh) F(s, back, "t", hh, { r: 14, label: "Header card" });
  for (const side of ["l", "r"]) F(s, back, side, g, { taper: [3, 3], glue: true, label: "Glue tab" });
  P(s, [[0, 0], [-H, 0], [-hf, W], [0, W]], ["cut", "cut", "cut", "base"], { label: "Side wall" });
  P(s, [[L, W], [L + hf, W], [L + H, 0], [L, 0]], ["cut", "cut", "cut", "base"], { label: "Side wall" });
  const front = { x: 0, y: W, w: L, h: hf };
  let reach = hf;
  if (o.cutOut) {
    const c = hf * 0.6, a = L * 0.18, b = L * 0.82, y = W + hf;
    P(s, [[0, W], [0, y], [a, y], [a, y - c], [b, y - c], [b, y], [L, y], [L, W]], ["none", "cut", "cut", "cut", "cut", "cut", "none", "base"], { radii: [0, 0, 0, 14, 14, 0, 0, 0], label: "Front wall with cut-out" });
  } else {
    R(s, 0, W, L, hf, "Front wall");
    R(s, 0, W + hf, L, hf - 2, "Front inner (rolls over)", { safe: false });
    reach = 2 * hf - 2;
  }
  for (const side of ["l", "r"]) F(s, front, side, g, { taper: [3, 3], glue: true, label: "Glue tab" });
  DH(s, 0, L, W + reach + 14, dimLabel("L", L));
  DV(s, 0, W, L + H + 12, dimLabel("W", W));
  DV(s, -H, 0, L + H + 12, dimLabel("H", H));
  return s;
}

/** One-piece bakery box: lock-corner tray with a hinged lid, optionally with a window in the lid. */
function bakery(L, W, H, o = {}) {
  const s = sheet(), tab = Math.min(H * 0.9, 35);
  R(s, 0, 0, L, W, "Base");
  const back = R(s, 0, -H, L, H, "Back wall"), lid = R(s, 0, -H - W, L, W, "Lid"), front = R(s, 0, W, L, H, "Front wall");
  R(s, -H, 0, H, W, "Side wall");
  R(s, L, 0, H, W, "Side wall");
  F(s, lid, "t", H * 0.75, { taper: [5, 5], r: 8, label: "Front tuck flap" });
  for (const side of ["l", "r"]) {
    F(s, lid, side, H * 0.6, { taper: [Math.min(W * 0.2, H * 0.6), 4], r: 3, label: "Lid side flap" });
    F(s, back, side, tab, { taper: [2, tab * 0.3], r: 3, label: "Lock tab" });
    F(s, front, side, tab, { taper: [tab * 0.3, 2], r: 3, label: "Lock tab" });
  }
  for (const x of [-H / 2, L + H / 2]) for (const y of [W * 0.07, W * 0.93]) Ln(s, "cut", [[x - H * 0.25, y], [x + H * 0.25, y]]);
  if (o.window) HR(s, L * 0.18, -H - W + W * 0.18, L * 0.64, W * 0.64, 8, "Window cut-out");
  DH(s, 0, L, W + H + 14, dimLabel("L", L));
  DV(s, 0, W, L + H + 12, dimLabel("W", W));
  DV(s, W, W + H, L + H + 12, dimLabel("H", H));
  return s;
}

/** Burger clamshell: a base tray and a lid tray joined by a hinge, closed with a tab and slot. */
function clamshell(L, W, H) {
  const s = sheet(), hb = Math.round(H * 0.5), hl = H - hb, lidY = -hb - hl - W;
  R(s, 0, 0, L, W, "Base");
  R(s, 0, -hb, L, hb, "Base back wall");
  R(s, 0, -hb - hl, L, hl, "Lid back wall (hinge)");
  R(s, 0, lidY, L, W, "Lid top");
  const lidFront = R(s, 0, lidY - hl, L, hl, "Lid front wall");
  R(s, 0, W, L, hb, "Base front wall");
  F(s, lidFront, "t", 12, { inset: [L * 0.3, L * 0.3], taper: [3, 3], r: 3, label: "Lock tab" });
  Ln(s, "cut", [[L * 0.3, W + hb * 0.45], [L * 0.7, W + hb * 0.45]], "Lock slot");
  for (const [y, h, name] of [[0, hb, "Base side wall"], [lidY, hl, "Lid side wall"]]) {
    const g = Math.min(15, h * 0.8);
    for (const wall of [R(s, -h, y, h, W, name), R(s, L, y, h, W, name)]) for (const side of ["t", "b"]) F(s, wall, side, g, { taper: wall.x < 0 ? [4, 2] : [2, 4], glue: true, label: "Glue tab" });
  }
  DH(s, 0, L, W + hb + 14, dimLabel("L", L));
  DV(s, 0, W, L + Math.max(hb, hl) + 12, dimLabel("W", W));
  DV(s, W, W + hb, L + Math.max(hb, hl) + 12, dimLabel("Base H", hb));
  return s;
}

const TUCK_STEPS = (bottom) => [
  "Fold along every crease line, printed side out.",
  "Glue the glue flap to the inside of the opposite side panel to form a sleeve.",
  bottom,
  "Insert the product, fold the top dust flaps in and tuck the top lid closed.",
];
const TUCK_BOTTOM = "Fold the bottom dust flaps in and tuck the bottom lid closed.";
const MAILER_STEPS = [
  "Fold along every crease line, printed side out.",
  "Fold the front wall up and roll the front inner panel over it.",
  "Fold the dust flaps in, raise the side walls and roll the side inner panels over so their tabs lock into the bottom slots.",
  "Insert the product, close the lid, fold the lid ears inside the side walls and tuck the lid flap behind the front wall.",
];
const RIGID_STEPS = (extra) => [
  "Build each greyboard (about 2 mm) tray to the sample size and tape its corners.",
  "Glue the wrap to the tray: centre panel first, then the walls, wrapping the corner tabs round each corner.",
  "Fold the turn-ins over the wall edges and press them down inside.",
  ...extra,
];
const FOLDING_BOARD = "Paperboard, 14pt to 24pt (300 to 400 gsm), or kraft";
const CORRUGATED = "E-flute or B-flute corrugated board";
const RIGID_BOARD = "Greyboard about 2 mm, wrapped in 157 gsm art paper";

/** structure id → the drawing, its plain name, a suggested material and how to assemble it. */
const STRUCTURES = {
  straightTuck: { name: "Straight tuck end carton", material: FOLDING_BOARD, draw: (L, W, H) => tuckEnd(L, W, H), steps: TUCK_STEPS(TUCK_BOTTOM) },
  reverseTuck: { name: "Reverse tuck end carton", material: FOLDING_BOARD, draw: (L, W, H) => tuckEnd(L, W, H, { rte: true }), steps: TUCK_STEPS(TUCK_BOTTOM) },
  windowTuck: { name: "Straight tuck end carton with a front window", material: FOLDING_BOARD + ", clear PET window film", draw: (L, W, H) => tuckEnd(L, W, H, { window: true }), steps: ["Glue the window film behind the window cut-out, on the unprinted side.", ...TUCK_STEPS(TUCK_BOTTOM)] },
  blindBox: { name: "Reverse tuck end carton with a tear strip", material: FOLDING_BOARD, draw: (L, W, H) => tuckEnd(L, W, H, { rte: true, tearStrip: true }), steps: [...TUCK_STEPS(TUCK_BOTTOM), "To open, pull the tear strip all the way round the carton."] },
  dispenser: { name: "Reverse tuck end dispenser carton", material: FOLDING_BOARD, draw: (L, W, H) => tuckEnd(L, W, H, { rte: true, dispenser: true }), steps: [...TUCK_STEPS(TUCK_BOTTOM), "To dispense, push in and tear out the perforated opening at the bottom of the front panel."] },
  perforated: { name: "Tuck end carton with a perforated tear-away top", material: FOLDING_BOARD + " or E-flute corrugated board", draw: (L, W, H) => tuckEnd(L, W, H, { perfDisplay: true }), steps: [...TUCK_STEPS(TUCK_BOTTOM), "On the shelf, tear the top away along the perforated line; the base stays as a display tray."] },
  snapLockWindow: { name: "Tuck top carton with a 1-2-3 (snap-lock) bottom and a front window", material: FOLDING_BOARD + ", food-safe; clear PET window film", draw: (L, W, H) => tuckEnd(L, W, H, { snap: true, window: true }), steps: ["Glue the window film behind the window cut-out, on the unprinted side.", ...TUCK_STEPS("Close the bottom in order: fold bottom flap 1 in, then the two lock flaps 2, then push lock tab 3 in until it snaps.")] },
  mailer: { name: "Roll-end tuck-front mailer with dust flaps", material: CORRUGATED, draw: (L, W, H) => mailerBox(L, W, H), steps: MAILER_STEPS },
  popUpDisplay: { name: "Mailer-style box with a lid that folds back into a display header", material: CORRUGATED, draw: (L, W, H) => mailerBox(L, W, H, { popup: true }), steps: [...MAILER_STEPS.slice(0, 3), "For shipping, close the lid and tuck the lid flap behind the front wall.", "For display, open the lid, fold it back along the header fold and push the lid flap into the header tuck slot so the lid stands up as a header."] },
  pizza: { name: "Corrugated pizza box with a roll-over front wall", material: "E-flute or B-flute corrugated board, food-safe", draw: (L, W, H) => mailerBox(L, W, H, { pizza: true }), steps: ["Fold along every crease line, printed side out.", "Raise the side walls and fold the front dust flaps in against them.", "Fold the front wall up and roll the front inner panel over the dust flaps to lock the corners.", "Close the lid, fold the lid ears inside the side walls and tuck the lid flap inside the front wall."] },
  rsc: { name: "Regular slotted container (RSC)", material: "B-flute, C-flute or double-wall corrugated board", draw: (L, W, H) => slotted(L, W, H), steps: ["Fold along the four vertical creases and glue the glue tab inside the last side panel.", "Fold the two inner bottom flaps in, then the two outer flaps, and tape the centre seam.", "Pack the carton, close the top flaps the same way and tape."] },
  shelfReady: { name: "Shelf-ready carton (RSC with a tear-away front)", material: "B-flute or E-flute corrugated board", draw: (L, W, H) => slotted(L, W, H, { shelfReady: true }), steps: ["Fold along the four vertical creases and glue the glue tab inside the last side panel.", "Close and tape the bottom flaps, pack the carton, then close and tape the top flaps.", "In store, put a finger in the finger hole and tear the top away along the perforated line; the base stays as a shelf tray."] },
  twoPieceRigid: { name: "Two-piece rigid box (lift-off lid)", material: RIGID_BOARD, draw: twoPieceRigid, steps: RIGID_STEPS(["Place the lid over the base."]) },
  twoPieceFolding: { name: "Two-piece folding box (lid and base)", material: FOLDING_BOARD, draw: twoPieceFolding, steps: ["Fold along every crease line, printed side out.", "Fold the four walls of the base up and glue each glue tab inside the neighbouring wall.", "Assemble the lid the same way and place it over the base."] },
  shoulderNeck: { name: "Shoulder and neck rigid box (base, neck and lid)", material: RIGID_BOARD, draw: shoulderNeck, steps: RIGID_STEPS(["Wrap the neck board, glue its glue tab to form a collar and glue the collar inside the base so it stands above the base walls.", "Slide the lid over the neck until it meets the base."]) },
  magnetic: { name: "Magnetic closure rigid box (hinged lid with a front flap)", material: RIGID_BOARD + ", two pairs of magnets", draw: (L, W, H) => magnetic(L, W, H), steps: ["Glue the greyboard case panels to the case wrap, leaving a hinge gap at each crease, with the magnets set into the closure flap.", "Fold the turn-ins over the board edges.", "Wrap the greyboard tray with the tray wrap, with the matching magnets set into its front wall.", "Glue the tray to the base panel of the case and close the lid so the magnets meet."] },
  book: { name: "Book-style rigid box (cover, spine and tray)", material: RIGID_BOARD + ", optional magnets", draw: (L, W, H) => magnetic(L, W, H, { book: true }), steps: ["Glue the two cover boards and the spine board to the case wrap, leaving a hinge gap at each crease.", "Fold the turn-ins over the board edges.", "Wrap the greyboard tray with the tray wrap.", "Glue the tray to the back cover so the front cover closes over it like a book."] },
  collapsible: { name: "Collapsible (foldable) magnetic rigid box", material: RIGID_BOARD + ", magnets and double-sided tape", draw: collapsible, steps: ["Glue the greyboard panels to the wrap, leaving a gap at every crease, and fold the turn-ins over.", "To set the box up, raise the front and back walls and unfold the side walls.", "Peel the tape on the four tape tabs and press them against the front and back walls.", "Close the lid so the closure flap magnets meet the front wall. To store the box flat, fold the side walls in along the diagonal creases."] },
  drawerRigid: { name: "Rigid drawer box (sleeve and sliding tray)", material: RIGID_BOARD + ", ribbon pull", draw: (L, W, H) => drawer(L, W, H, { rigid: true }), steps: ["Glue the four sleeve boards to the sleeve wrap, fold the turn-ins over and glue the glue flap to close the sleeve.", "Wrap the greyboard tray with the tray wrap and fold its turn-ins inside.", "Thread the ribbon through the ribbon pull slot and fix it inside the tray.", "Slide the tray into the sleeve."] },
  sleeveTray: { name: "Folding sleeve and tray with a window", material: FOLDING_BOARD + ", food-safe; clear PET window film", draw: (L, W, H) => drawer(L, W, H, { window: true }), steps: ["Glue the window film behind the window cut-out, on the unprinted side.", "Fold the sleeve along its creases and glue the glue flap to close it.", "Fold the tray walls up and glue each glue tab inside the neighbouring wall.", "Fill the tray and slide it into the sleeve."] },
  counterDisplay: { name: "Counter display tray with a header card", material: FOLDING_BOARD + " or E-flute corrugated board", draw: (L, W, H) => counterDisplay(L, W, H, { header: 0.6 }), steps: ["Fold along every crease line, printed side out.", "Raise the back wall and the two sloped side walls and glue the back glue tabs inside the side walls.", "Fold the front wall up, glue its glue tabs inside the side walls and roll the front inner panel over.", "Stand the header card upright behind the products."] },
  pdq: { name: "PDQ display tray with a low front lip", material: "E-flute or B-flute corrugated board", draw: (L, W, H) => counterDisplay(L, W, H, { front: 0.35 }), steps: ["Fold along every crease line, printed side out.", "Raise the back wall and the two sloped side walls and glue the back glue tabs inside the side walls.", "Fold the front wall up, glue its glue tabs inside the side walls and roll the front inner panel over.", "Load the products and place the tray on the counter or shelf."] },
  frontCutOut: { name: "Display box with a front cut-out", material: FOLDING_BOARD + " or E-flute corrugated board", draw: (L, W, H) => counterDisplay(L, W, H, { front: 0.85, cutOut: true }), steps: ["Fold along every crease line, printed side out.", "Raise the back wall and the two side walls and glue the back glue tabs inside the side walls.", "Fold the front wall up and glue its glue tabs inside the side walls; the cut-out shows the products.", "Load the products from the top."] },
  bakery: { name: "One-piece lock-corner bakery box with a hinged lid", material: FOLDING_BOARD + ", food-safe", draw: (L, W, H) => bakery(L, W, H), steps: ["Fold along every crease line, printed side out.", "Raise the side walls, then the front and back walls, and push each lock tab through the slit in the side wall next to it.", "Place the product inside and close the lid.", "Fold the lid side flaps inside the side walls and tuck the front tuck flap inside the front wall."] },
  bakeryWindow: { name: "One-piece lock-corner box with a hinged window lid", material: FOLDING_BOARD + ", food-safe; clear PET window film", draw: (L, W, H) => bakery(L, W, H, { window: true }), steps: ["Glue the window film behind the window cut-out in the lid, on the unprinted side.", "Fold along every crease line, printed side out.", "Raise the side walls, then the front and back walls, and push each lock tab through the slit in the side wall next to it.", "Place the product inside, close the lid, fold the lid side flaps in and tuck the front tuck flap inside the front wall."] },
  clamshell: { name: "Burger clamshell (hinged base and lid)", material: "Food-safe paperboard or F-flute corrugated board, grease-resistant", draw: clamshell, steps: ["Fold along every crease line, printed side out.", "Fold the base walls up and glue each glue tab inside the neighbouring wall; do the same for the lid.", "Place the burger in the base and fold the lid over along the hinge.", "Push the lock tab into the lock slot in the base front wall."] },
};

// ---- Turning a drawing into paths ---------------------------------------------------------------------------------------

const pt = (p) => `${n2(p[0])} ${n2(p[1])}`;
/** A path through the points, rounding each corner by its radius. closed: joins the last point to the first. */
function roundedPath(pts, radii, closed) {
  const n = pts.length;
  let d = "";
  const corner = (i) => {
    const r = radii[i] || 0, V = pts[i], A = pts[(i - 1 + n) % n], B = pts[(i + 1) % n];
    if (!r || (!closed && (i === 0 || i === n - 1))) return [V, null, V];
    const la = Math.hypot(A[0] - V[0], A[1] - V[1]), lb = Math.hypot(B[0] - V[0], B[1] - V[1]), rr = Math.min(r, la / 2, lb / 2);
    return [[V[0] + ((A[0] - V[0]) / la) * rr, V[1] + ((A[1] - V[1]) / la) * rr], V, [V[0] + ((B[0] - V[0]) / lb) * rr, V[1] + ((B[1] - V[1]) / lb) * rr]];
  };
  for (let i = 0; i < n; i++) {
    const [a, v, b] = corner(i);
    d += `${i ? "L" : "M"}${pt(a)} `;
    if (v) d += `Q${pt(v)} ${pt(b)} `;
  }
  return d + (closed ? "Z" : "");
}
const circlePath = ([cx, cy, r]) => `M${n2(cx - r)} ${n2(cy)} A${n2(r)} ${n2(r)} 0 1 0 ${n2(cx + r)} ${n2(cy)} A${n2(r)} ${n2(r)} 0 1 0 ${n2(cx - r)} ${n2(cy)} Z`;
const rectPath = (x, y, w, h) => `M${n2(x)} ${n2(y)} L${n2(x + w)} ${n2(y)} L${n2(x + w)} ${n2(y + h)} L${n2(x)} ${n2(y + h)} Z`;

/** Panel edges sorted into cuts and creases: an edge used by two panels, or carrying a flap, is a crease. */
function panelEdges(s) {
  const lines = new Map();
  const add = (o, c, a, b, kind) => {
    const key = `${o}:${c.toFixed(2)}`;
    if (!lines.has(key)) lines.set(key, { o, c, r: [], b: [] });
    lines.get(key)[kind].push([Math.min(a, b), Math.max(a, b)]);
  };
  for (const r of s.rects) {
    add("h", r.y, r.x, r.x + r.w, "r");
    add("h", r.y + r.h, r.x, r.x + r.w, "r");
    add("v", r.x, r.y, r.y + r.h, "r");
    add("v", r.x + r.w, r.y, r.y + r.h, "r");
  }
  for (const b of s.bases) add(b.o, b.c, b.a, b.b, "b");
  const cuts = [], creases = [];
  for (const line of lines.values()) {
    const stops = [...new Set([...line.r, ...line.b].flat().map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    let run = null;
    const flush = () => { if (run) (run.type === "cut" ? cuts : creases).push(line.o === "h" ? [[run.a, line.c], [run.b, line.c]] : [[line.c, run.a], [line.c, run.b]]); run = null; };
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i], b = stops[i + 1], mid = (a + b) / 2;
      if (b - a < 0.02) continue;
      const inside = (list) => list.filter(([p, q]) => p - 0.005 <= mid && mid <= q + 0.005).length;
      const panels = inside(line.r), flaps = inside(line.b);
      const type = flaps || panels >= 2 ? "crease" : panels === 1 ? "cut" : null;
      if (!type) { flush(); continue; }
      if (run && run.type === type && Math.abs(run.b - a) < 0.02) run.b = b;
      else { flush(); run = { type, a, b }; }
    }
    flush();
  }
  return { cuts, creases };
}

/** The cut parts of a shape's outline, as open paths (or one closed path when every edge is a cut). */
function shapeCuts(sh) {
  const n = sh.pts.length;
  if (sh.edges.every((e) => e === "cut")) return [roundedPath(sh.pts, sh.radii, true)];
  const out = [];
  const start = sh.edges.findIndex((e, i) => e === "cut" && sh.edges[(i - 1 + n) % n] !== "cut");
  if (start < 0) return out;
  let i = start;
  do {
    if (sh.edges[i] === "cut") {
      const pts = [sh.pts[i]], radii = [0];
      while (sh.edges[i] === "cut") { i = (i + 1) % n; pts.push(sh.pts[i]); radii.push(sh.radii[i]); if (i === start) break; }
      out.push(roundedPath(pts, radii, false));
    } else i = (i + 1) % n;
  } while (i !== start);
  return out;
}

// ---- Page layout --------------------------------------------------------------------------------------------------------

const measure = await PDFDocument.create();
const FONT = { regular: await measure.embedFont(StandardFonts.Helvetica), bold: await measure.embedFont(StandardFonts.HelveticaBold) };
const textWidth = (text, size, bold) => (bold ? FONT.bold : FONT.regular).widthOfTextAtSize(text, 1) * size;
function wrap(text, size, max, bold) {
  const out = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, bold) > max) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Builds one template as a list of drawing steps (paths and text, in millimetres) plus its page size. */
function compose(entry) {
  const def = STRUCTURES[entry.structure];
  if (!def) throw new Error(`${entry.name}: unknown structure "${entry.structure}"`);
  const [L, W, H] = entry.size;
  const s = def.draw(L, W, H);
  const box = bbox(s);
  const k = clamp(Math.max(box.w, box.h * 1.25) / 420, 0.8, 4); // text and line weights grow with the sheet
  const margin = 14 * k, header = 36 * k, colW = 128 * k, gap = 16 * k, footer = 12 * k, titleBand = s.titles.length ? 11 * k : 0;
  const ops = [];
  const path = (d, o) => ops.push({ t: "path", d, ...o });
  const text = (str, x, y, o = {}) => ops.push({ t: "text", s: str, x, y, size: 3 * k, color: COLOR.ink, ...o });

  // The side column is laid out first, because its height can set the page height.
  const col = [];
  const body = 3 * k, lead = 4.4 * k;
  const heading = (t) => col.push({ kind: "heading", text: t, h: 9 * k });
  const para = (t, o = {}) => wrap(t, body, colW - (o.indent || 0), o.bold).forEach((line, i) => col.push({ kind: "text", text: line, h: lead, indent: o.indent || 0, bold: o.bold, bullet: i === 0 ? o.bullet : "" }));
  const space = (h) => col.push({ kind: "space", h: h * k });
  heading("LEGEND");
  const legend = [["cut", "Cut line"], ["crease", "Fold / crease line"]];
  if (s.uses.has("perf")) legend.push(["perf", "Perforation (tear line)"]);
  legend.push(["bleed", `Bleed area: ${BLEED} mm (0.125 in) past the cut line`], ["safe", `Safe print area: ${SAFE} mm inside each panel`]);
  if (s.uses.has("glue")) legend.push(["glue", "Glue / adhesive area (keep unprinted)"]);
  if (s.uses.has("hole")) legend.push(["hole", "Cut-out (window, vent or hand hole)"]);
  if (s.uses.has("magnet")) legend.push(["magnet", "Magnet position"]);
  legend.forEach(([key, label]) => col.push({ kind: "legend", key, text: label, h: 5.6 * k }));
  space(4);
  heading("SAMPLE DIMENSIONS");
  para(`Length (L): ${L} mm (${inches(L)} in)`);
  para(`Width (W): ${W} mm (${inches(W)} in)`);
  para(`Height (H): ${H} mm (${inches(H)} in)`);
  para(`Flat size: about ${Math.round(box.w)} × ${Math.round(box.h)} mm (${(box.w / 25.4).toFixed(1)} × ${(box.h / 25.4).toFixed(1)} in), drawn at 1:1`);
  para(`Style: ${def.name}`);
  para(`Suggested material: ${def.material}`);
  space(4);
  heading("ASSEMBLY");
  def.steps.forEach((step, i) => para(step, { indent: 5 * k, bullet: `${i + 1}.` }));
  space(4);
  heading("ARTWORK GUIDELINES");
  for (const line of [
    `Extend backgrounds ${BLEED} mm (0.125 in) past the cut line into the bleed area.`,
    `Keep text and logos inside the safe print area, ${SAFE} mm from every cut and fold.`,
    "Supply CMYK artwork at 300 dpi with fonts outlined, and keep this dieline on its own non-printing layer.",
    "Any size is available: send us your length, width and height and we adjust the dieline.",
  ]) para(line, { indent: 5 * k, bullet: "-" });
  space(5);
  const noticeText = wrap("Not a production-ready file. The dimensions are sample values and the board-thickness allowances are approximate. Pack Legacy supplies a production dieline for your exact size, material and finish before printing.", body, colW - 8 * k);
  const noticeH = (9 + noticeText.length * 4.4 + 3) * k;
  const colH = col.reduce((sum, r) => sum + r.h, 0) + noticeH;

  const drawingH = box.h + 2 * BLEED + titleBand;
  const pageW = margin + box.w + 2 * BLEED + gap + colW + margin;
  const contentH = Math.max(drawingH, colH);
  const pageH = margin + header + contentH + footer + margin;
  const ox = margin + BLEED - box.x0;
  const oy = margin + header + titleBand + BLEED - box.y0 + (contentH - drawingH) / 2;
  const mv = (p) => [p[0] + ox, p[1] + oy];

  // Header
  text("PACK LEGACY", margin, margin + 5 * k, { size: 5 * k, bold: true, color: COLOR.green });
  text("A LEGACY IN PACKAGING", margin + textWidth("PACK LEGACY", 5 * k, true) + 3 * k, margin + 5 * k, { size: 2.3 * k, bold: true, color: COLOR.muted });
  const tag = "ILLUSTRATIVE TEMPLATE  ·  CUSTOMIZABLE  ·  NOT PRODUCTION-READY";
  const tagW = textWidth(tag, 2.5 * k, true);
  if (tagW + textWidth("PACK LEGACY", 5 * k, true) + 70 * k < pageW - 2 * margin) {
    path(rectPath(pageW - margin - tagW - 6 * k, margin + 0.2 * k, tagW + 6 * k, 6.4 * k), { stroke: COLOR.crease, w: 0.25 * k });
    text(tag, pageW - margin - 3 * k, margin + 4.4 * k, { size: 2.5 * k, bold: true, color: COLOR.crease, align: "r" });
  }
  let titleSize = 8.6 * k;
  const title = `${entry.name} Dieline Template`;
  while (textWidth(title, titleSize, true) > pageW - 2 * margin) titleSize *= 0.94;
  text(title, margin, margin + 17 * k, { size: titleSize, bold: true, color: "#111827" });
  let sub = `${def.name}  ·  Sample size (L × W × H): ${L} × ${W} × ${H} mm (${inches(L)} × ${inches(W)} × ${inches(H)} in)  ·  Scale 1:1`;
  if (textWidth(sub, 3.2 * k) > pageW - 2 * margin) sub = `Sample size (L × W × H): ${L} × ${W} × ${H} mm (${inches(L)} × ${inches(W)} × ${inches(H)} in)  ·  Scale 1:1`;
  text(sub, margin, margin + 24.5 * k, { size: 3.2 * k, color: COLOR.muted });
  path(`M${n2(margin)} ${n2(margin + 29 * k)} L${n2(pageW - margin)} ${n2(margin + 29 * k)}`, { stroke: COLOR.green, w: 0.6 * k });

  // Drawing: bleed band, then white panels over it, then the lines.
  const closed = [
    ...s.rects.map((r) => ({ d: rectPath(r.x + ox, r.y + oy, r.w, r.h), glue: r.glue })),
    ...s.shapes.map((sh) => ({ d: roundedPath(sh.pts.map(mv), sh.radii, true), glue: sh.glue })),
  ];
  for (const c of closed) path(c.d, { stroke: COLOR.bleed, w: 2 * BLEED });
  for (const c of closed) path(c.d, { fill: c.glue ? COLOR.glue : "#FFFFFF" });
  for (const r of s.rects) if (r.safe && r.w > 5 * SAFE && r.h > 5 * SAFE) path(rectPath(r.x + ox + SAFE, r.y + oy + SAFE, r.w - 2 * SAFE, r.h - 2 * SAFE), { stroke: COLOR.safe, w: 0.18 * k, dash: [1.4 * k, 1.2 * k] });
  for (const h of s.holes) path(h.circle ? circlePath([h.circle[0] + ox, h.circle[1] + oy, h.circle[2]]) : roundedPath(h.pts.map(mv), h.pts.map(() => h.r), true), { fill: COLOR.hole, stroke: COLOR.cut, w: 0.35 * k });
  const edges = panelEdges(s);
  const creaseStyle = { stroke: COLOR.crease, w: 0.3 * k, dash: [3 * k, 1.6 * k] };
  const perfStyle = { stroke: COLOR.perf, w: 0.35 * k, dash: [1.1 * k, 1.1 * k] };
  const cutStyle = { stroke: COLOR.cut, w: 0.35 * k };
  const poly = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${pt(mv(p))}`).join(" ");
  for (const c of edges.creases) path(poly(c), creaseStyle);
  for (const l of s.lines) if (l.type !== "cut" && l.pts.length > 1 && (l.pts[0][0] !== l.pts[1][0] || l.pts[0][1] !== l.pts[1][1])) path(poly(l.pts), l.type === "perf" ? perfStyle : creaseStyle);
  for (const c of edges.cuts) path(poly(c), cutStyle);
  for (const sh of s.shapes) for (const d of shapeCuts({ ...sh, pts: sh.pts.map(mv) })) path(d, cutStyle);
  for (const l of s.lines) if (l.type === "cut") path(poly(l.pts), cutStyle);
  for (const m of s.magnets) {
    path(circlePath([m[0] + ox, m[1] + oy, 5]), { stroke: COLOR.magnet, w: 0.3 * k });
    path(`M${n2(m[0] + ox - 2.5)} ${n2(m[1] + oy)} L${n2(m[0] + ox + 2.5)} ${n2(m[1] + oy)} M${n2(m[0] + ox)} ${n2(m[1] + oy - 2.5)} L${n2(m[0] + ox)} ${n2(m[1] + oy + 2.5)}`, { stroke: COLOR.magnet, w: 0.25 * k });
  }

  // Panel names: across the panel when they fit, turned when the panel is tall and narrow, left out when too small.
  const name = (label, cx, cy, w, h) => {
    if (!label) return;
    for (let size = 2.9 * k; size >= 1.5 * k; size *= 0.88) {
      const tw = textWidth(label, size);
      if (tw <= w - 3 && size <= h - 1.5) return text(label, cx + ox, cy + oy + size * 0.35, { size, color: COLOR.label, align: "c" });
      if (tw <= h - 3 && size <= w - 1.5) return text(label, cx + ox + size * 0.35, cy + oy, { size, color: COLOR.label, align: "c", rot: 90 });
    }
  };
  for (const r of s.rects) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const hole = s.holes.find((h) => h.pts && cx > h.pts[0][0] && cx < h.pts[1][0] && cy > h.pts[0][1] && cy < h.pts[2][1]);
    if (hole) name(r.label, cx, (hole.pts[2][1] + r.y + r.h) / 2, r.w, r.y + r.h - hole.pts[2][1]);
    else name(r.label, cx, cy, r.w, r.h);
  }
  for (const sh of s.shapes) {
    const xs = sh.pts.map((p) => p[0]), ys = sh.pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    name(sh.label, (Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, w * 0.8, h * 0.8);
  }
  for (const h of s.holes) if (h.label) {
    const xs = h.pts.map((p) => p[0]), ys = h.pts.map((p) => p[1]);
    name(h.label, (Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }
  for (const l of s.lines) if (l.label) {
    let a = l.pts[0], b = l.pts[1], best = -1;
    for (let i = 0; i + 1 < l.pts.length; i++) { const len = Math.hypot(l.pts[i + 1][0] - l.pts[i][0], l.pts[i + 1][1] - l.pts[i][1]); if (len > best) { best = len; a = l.pts[i]; b = l.pts[i + 1]; } }
    const color = l.type === "perf" ? COLOR.perf : l.type === "crease" ? COLOR.crease : COLOR.ink, at = best > 60 * k ? 0.24 : 0.5;
    text(l.label, a[0] + (b[0] - a[0]) * at + ox, a[1] + (b[1] - a[1]) * at + oy - 1.6 * k, { size: 2.3 * k, color, align: "c", bold: true });
  }
  for (const t of s.titles) text(t.text.toUpperCase(), t.x + ox, t.y + oy - BLEED - 4 * k, { size: 3.4 * k, bold: true, color: COLOR.green });

  // Sample dimensions
  for (const d of s.dims) {
    const tick = 2 * k, style = { stroke: COLOR.dim, w: 0.22 * k };
    if (d.o === "h") {
      const y = d.c + oy, a = d.a + ox, b = d.b + ox;
      path(`M${n2(a)} ${n2(y)} L${n2(b)} ${n2(y)} M${n2(a)} ${n2(y - tick)} L${n2(a)} ${n2(y + tick)} M${n2(b)} ${n2(y - tick)} L${n2(b)} ${n2(y + tick)}`, style);
      let size = 2.7 * k;
      while (textWidth(d.label, size, true) > Math.max(b - a, 30 * k) && size > 1.6 * k) size *= 0.92;
      text(d.label, (a + b) / 2, y - 1.6 * k, { size, color: COLOR.dim, align: "c", bold: true });
    } else {
      const x = d.c + ox, a = d.a + oy, b = d.b + oy;
      path(`M${n2(x)} ${n2(a)} L${n2(x)} ${n2(b)} M${n2(x - tick)} ${n2(a)} L${n2(x + tick)} ${n2(a)} M${n2(x - tick)} ${n2(b)} L${n2(x + tick)} ${n2(b)}`, style);
      let size = 2.7 * k;
      while (textWidth(d.label, size, true) > Math.max(b - a, 30 * k) && size > 1.6 * k) size *= 0.92;
      text(d.label, x + 1.6 * k + size * 0.75, (a + b) / 2, { size, color: COLOR.dim, align: "c", bold: true, rot: 90 });
    }
  }

  // Side column
  const cx = pageW - margin - colW;
  let y = margin + header;
  for (const row of col) {
    if (row.kind === "heading") {
      text(row.text, cx, y + 4 * k, { size: 3.3 * k, bold: true, color: COLOR.green });
      path(`M${n2(cx)} ${n2(y + 5.8 * k)} L${n2(cx + colW)} ${n2(y + 5.8 * k)}`, { stroke: "#D1D5DB", w: 0.2 * k });
    } else if (row.kind === "text") {
      if (row.bullet) text(row.bullet, cx, y + 3.2 * k, { size: body, bold: true });
      text(row.text, cx + row.indent, y + 3.2 * k, { size: body, bold: row.bold });
    } else if (row.kind === "legend") {
      const my = y + 2.4 * k, x2 = cx + 16 * k;
      if (row.key === "bleed") path(rectPath(cx, my - 1.4 * k, 16 * k, 2.8 * k), { fill: COLOR.bleed });
      else if (row.key === "glue") path(rectPath(cx, my - 1.4 * k, 16 * k, 2.8 * k), { fill: COLOR.glue, stroke: "#C9A53B", w: 0.15 * k });
      else if (row.key === "hole") path(rectPath(cx, my - 1.4 * k, 16 * k, 2.8 * k), { fill: COLOR.hole, stroke: COLOR.cut, w: 0.3 * k });
      else if (row.key === "magnet") path(circlePath([cx + 8 * k, my, 1.6 * k]), { stroke: COLOR.magnet, w: 0.3 * k });
      else path(`M${n2(cx)} ${n2(my)} L${n2(x2)} ${n2(my)}`, row.key === "cut" ? cutStyle : row.key === "crease" ? creaseStyle : row.key === "perf" ? perfStyle : { stroke: COLOR.safe, w: 0.18 * k, dash: [1.4 * k, 1.2 * k] });
      text(row.text, cx + 20 * k, y + 3.4 * k, { size: body });
    }
    y += row.h;
  }
  path(rectPath(cx, y, colW, noticeH), { fill: "#FFF5F5", stroke: COLOR.crease, w: 0.25 * k });
  text("ILLUSTRATIVE, CUSTOMIZABLE TEMPLATE", cx + 4 * k, y + 6 * k, { size: 3.1 * k, bold: true, color: COLOR.crease });
  noticeText.forEach((line, i) => text(line, cx + 4 * k, y + (11 + i * 4.4) * k, { size: body }));

  // Footer
  const fy = pageH - margin;
  path(`M${n2(margin)} ${n2(fy - 6 * k)} L${n2(pageW - margin)} ${n2(fy - 6 * k)}`, { stroke: "#D1D5DB", w: 0.2 * k });
  text("packlegacy.com  ·  Free design support and a production dieline with every order", margin, fy - 1 * k, { size: 2.6 * k, color: COLOR.muted });
  text(fileNameFor(entry.name), pageW - margin, fy - 1 * k, { size: 2.6 * k, color: COLOR.muted, align: "r" });

  return { ops, pageW, pageH, title, structure: def.name };
}

// ---- Output -------------------------------------------------------------------------------------------------------------

const hex = (c) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);

async function toPdf(entry, sheetData) {
  const { ops, pageW, pageH, title, structure } = sheetData;
  const doc = await PDFDocument.create({ updateMetadata: false });
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const page = doc.addPage([pageW * MM, pageH * MM]);
  const top = pageH * MM;
  for (const op of ops) {
    if (op.t === "path") {
      page.drawSvgPath(op.d, {
        x: 0, y: top, scale: MM,
        color: op.fill ? hex(op.fill) : undefined,
        borderColor: op.stroke ? hex(op.stroke) : undefined,
        borderWidth: op.stroke ? op.w : 0,
        borderDashArray: op.dash,
      });
    } else {
      const font = op.bold ? fonts.bold : fonts.regular, size = op.size * MM, w = font.widthOfTextAtSize(op.s, size);
      const back = op.align === "c" ? w / 2 : op.align === "r" ? w : 0;
      if (op.rot) page.drawText(op.s, { x: op.x * MM, y: top - op.y * MM - back, size, font, color: hex(op.color), rotate: degrees(90) });
      else page.drawText(op.s, { x: op.x * MM - back, y: top - op.y * MM, size, font, color: hex(op.color) });
    }
  }
  const stamp = new Date("2026-12-15T00:00:00Z"); // fixed, so running the script again does not change every file
  doc.setTitle(title);
  doc.setAuthor("Pack Legacy");
  doc.setSubject(`${structure}. Illustrative, customizable dieline template with sample dimensions; not a production-ready file.`);
  doc.setKeywords([entry.name, "dieline template", "packaging", "Pack Legacy"]);
  doc.setCreator("Pack Legacy (packlegacy.com)");
  doc.setProducer("Pack Legacy dieline generator");
  doc.setCreationDate(stamp);
  doc.setModificationDate(stamp);
  doc.setLanguage("en-US");
  return doc.save();
}

const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
function toSvg({ ops, pageW, pageH }) {
  const body = ops.map((op) => {
    if (op.t === "path") return `<path d="${op.d}" fill="${op.fill || "none"}" stroke="${op.stroke || "none"}" stroke-width="${op.stroke ? op.w : 0}"${op.dash ? ` stroke-dasharray="${op.dash.join(" ")}"` : ""}/>`;
    const anchor = op.align === "c" ? "middle" : op.align === "r" ? "end" : "start";
    return `<text x="${n2(op.x)}" y="${n2(op.y)}" font-family="Helvetica,Arial,sans-serif" font-size="${n2(op.size)}" font-weight="${op.bold ? 700 : 400}" fill="${op.color}" text-anchor="${anchor}"${op.rot ? ` transform="rotate(-90 ${n2(op.x)} ${n2(op.y)})"` : ""}>${esc(op.s)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n2(pageW)} ${n2(pageH)}" width="${n2(pageW)}mm" height="${n2(pageH)}mm"><rect width="100%" height="100%" fill="#fff"/>${body.join("")}</svg>`;
}

const entries = JSON.parse(await fs.readFile(path.join(ROOT, "data", "dieline-templates.json"), "utf8"));
const svgDir = process.argv.includes("--svg") ? process.argv[process.argv.indexOf("--svg") + 1] : "";
await fs.mkdir(OUT, { recursive: true });
if (svgDir) await fs.mkdir(svgDir, { recursive: true });
const names = new Set();
for (const entry of entries) {
  const file = fileNameFor(entry.name);
  if (names.has(file)) throw new Error(`Two templates would be saved as ${file}`);
  names.add(file);
  const data = compose(entry);
  const bytes = await toPdf(entry, data);
  await fs.writeFile(path.join(OUT, file), bytes);
  if (svgDir) await fs.writeFile(path.join(svgDir, file.replace(/\.pdf$/, ".svg")), toSvg(data));
  console.log(`${file}  ${Math.round(data.pageW)} × ${Math.round(data.pageH)} mm  ${(bytes.length / 1024).toFixed(0)} KB`);
}
// Templates that are no longer in the list are removed, so the folder always matches the JSON.
for (const f of await fs.readdir(OUT)) if (f.endsWith(".pdf") && !names.has(f)) { await fs.unlink(path.join(OUT, f)); console.log(`removed ${f}`); }
console.log(`dielines: ${names.size} templates in public/pages/dielines/templates/`);
