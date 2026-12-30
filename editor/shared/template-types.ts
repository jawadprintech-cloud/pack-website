import type { Expr } from "./expr";

/**
 * Declarative dieline template format.
 *
 * A box is described as a tree of panels ("hinge tree"). A root panel is a
 * plain rectangle; every other panel is attached to one edge of its parent's
 * frame rectangle and folds around that edge by `fold` degrees (positive =
 * toward the unprinted/inside face). All sizes are expressions over the box
 * dimensions (L, W, H, ...), template `vars`, and the global `bleed`/`safe`.
 *
 * Adding a new box style = adding one JSON document in this format, either in
 * `shared/templates/` (bundled) or through the admin panel (stored at runtime).
 */

export type EdgeName = "top" | "right" | "bottom" | "left";
export type FaceName = "front" | "back" | "left" | "right" | "top" | "bottom";
export type PanelKind = "panel" | "flap" | "tuck" | "dust" | "glue" | "inner";

export interface TemplateShape {
  /** Inset of the far corners along the hinge: one value or [start, end]. Makes tapered flaps. */
  inset?: Expr | [Expr, Expr];
  /** Round the two far corners with this radius. */
  radius?: Expr;
  /** Curvature of the far edge: positive bulges outward, negative dips inward (scoop). */
  farSag?: Expr;
  /** Curved score: the hinge bows into the parent panel by this amount (e.g. pillow box ends). */
  hingeSag?: Expr;
  /** Custom polygon in local coordinates [along hinge, away from hinge]; may use `len` and `depth`. */
  points?: [Expr, Expr][];
}

/**
 * A die-cut opening inside a panel (hang hole, handle, window, finger hole).
 * Position is the hole's centre in the panel's local coordinates: for a root
 * panel x right / y down from its top-left; for a child panel x along the
 * hinge / y away from the hinge (same frame as `shape.points`).
 */
export interface TemplateHole {
  /** circle (w = diameter), rect (w × h, corner radius r), slot (rounded w × h), euro (hang slot w × h with a raised centre, pointing to -y). */
  shape: "circle" | "rect" | "slot" | "euro";
  x: Expr;
  y: Expr;
  w: Expr;
  h?: Expr;
  r?: Expr;
  /** Rotation in degrees (e.g. 180 to point a euro slot the other way). */
  rotate?: Expr;
}

/** How a shared boundary is made on the die: a crease (fold) or a tear-off perforation. */
export type JoinType = "fold" | "perf";

export interface TemplatePanel {
  id: string;
  label: string;
  /** Which side of the finished box this panel represents (used for labels & default views). */
  face?: FaceName;
  kind?: PanelKind;
  /** Non-printable panels (glue flaps) stay the raw board colour. Default true. */
  printable?: boolean;
  /** Root panels only: rectangle size. */
  w?: Expr;
  h?: Expr;
  /** Child panels: attachment. */
  parent?: string;
  edge?: EdgeName;
  /** Distance from the hinge to the far edge. */
  depth?: Expr;
  /** Length along the hinge (default: the full parent edge). */
  length?: Expr;
  offset?: Expr;
  align?: "start" | "center" | "end";
  shape?: TemplateShape;
  /** Fold angle in degrees when the box is closed (default 90). */
  fold?: Expr;
  /** Fold angle when the box is shown "open" (lids). Defaults to `fold`. */
  openFold?: Expr;
  /** Offset in mm toward the inside face, used to stack overlapping flaps in 3D. */
  layer?: Expr;
  /** How the hinge with the parent is made on the die (default "fold"). Use "perf" for tear-away sections. */
  join?: JoinType;
  /**
   * Extra boundaries shared with panels that are not this panel's parent or child
   * (the hinge tree cannot hold loops). Without this they would be cut apart.
   */
  joins?: { panel: string; type?: JoinType }[];
  /** Die-cut openings in this panel. */
  holes?: TemplateHole[];
  /**
   * Guide marks drawn with the fold lines but never cut (seal lines, gusset curves, valve spots).
   * Same local coordinates as holes: a polyline (`points`) or a hole-style shape outline.
   */
  guides?: TemplateGuide[];
}

export type TemplateGuide = { points: [Expr, Expr][]; closed?: boolean } | TemplateHole;

export interface TemplatePlacement {
  /** Position of the piece root's top-left corner, relative to the primary root's top-left (x right, y up, z toward viewer). */
  position?: [Expr, Expr, Expr];
  /** Euler rotation in degrees (XYZ order). */
  rotation?: [Expr, Expr, Expr];
}

export interface TemplatePiece {
  id: string;
  label: string;
  root: string;
  place?: TemplatePlacement;
  openPlace?: TemplatePlacement;
}

export interface TemplateDimension {
  key: string;
  label: string;
  min: number;
  max: number;
  default: number;
  help?: string;
}

export interface TemplateDeform {
  /**
   * pillow: curved-score pillow box. pouch: front and back film pieces placed back to back that
   * fill out between the seals (`gusset` > 0 opens the bottom into a stand-up base).
   * block: a box-folded bag whose top `top` mm pinches closed into a flat seal.
   */
  type: "pillow" | "pouch" | "block";
  length: Expr;
  width: Expr;
  thickness: Expr;
  /** pouch: flat side and bottom seal width. */
  seal?: Expr;
  /** pouch: flat top seal height. block: height of the pinched top. */
  top?: Expr;
  /** pouch: bottom gusset depth (0 = flat pouch). */
  gusset?: Expr;
}

/** 3D-only hardware drawn on a panel: a spout fitment or a one-way degassing valve. */
export interface TemplateFitting {
  type: "spout" | "valve";
  panel: string;
  /** Centre in the panel's local coordinates (like holes). */
  x: Expr;
  y: Expr;
  /** Outer diameter. */
  size: Expr;
  /** Spout tilt in degrees within the panel plane, clockwise from straight up. */
  angle?: Expr;
}

export interface StandardSize {
  id: string;
  label: string;
  dims: Record<string, number>;
}

export interface BoxTemplate {
  schema: 1;
  id: string;
  name: string;
  description: string;
  dimensions: TemplateDimension[];
  constraints?: { expr: string; message: string }[];
  vars?: Record<string, Expr>;
  pieces: TemplatePiece[];
  panels: TemplatePanel[];
  deform?: TemplateDeform;
  fittings?: TemplateFitting[];
  /** Gap between pieces on the sheet in mm (default 30 + 2 × bleed; never less than 2 × bleed). */
  pieceGap?: Expr;
  standardSizes?: StandardSize[];
}
