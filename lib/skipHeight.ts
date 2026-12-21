// Estimated height of a long text section, for styles/offscreen.css: on phones and tablets such a section is laid out only
// when the visitor gets near it, and this number holds its place until then. Fitted on every product and category page
// (within about 10%), plus a margin: a little too tall is harmless, too short would overlap the next section.
import type { CSSProperties } from "react";

/** Counts the visible characters, headings, list items and table rows of any content object. */
function measure(value: unknown, key = ""): { c: number; hd: number; li: number; tr: number } {
  const sum = { c: 0, hd: 0, li: 0, tr: 0 };
  if (typeof value === "string") {
    if (!/^(t|src|alt|href|align|url|id)$/.test(key)) sum.c = value.replace(/<[^>]*>/g, "").length;
    return sum;
  }
  if (!value || typeof value !== "object") return sum;
  if (Array.isArray(value)) {
    if (/^(items|bullets|list)$/.test(key)) sum.li = value.length;
    if (key === "rows") sum.tr = value.length;
  } else {
    const o = value as Record<string, unknown>;
    if (/^h[2-4]$/.test(String(o.t)) || o.h2 || o.h3 || o.h4 || o.title) sum.hd = 1;
  }
  for (const [k, v] of Object.entries(value)) {
    const m = measure(v, Array.isArray(value) ? "" : k);
    sum.c += m.c; sum.hd += m.hd; sum.li += m.li; sum.tr += m.tr;
  }
  return sum;
}

const style = (phone: number, tablet: number) => ({ "--skip-phone": `${Math.round(phone)}px`, "--skip-tablet": `${Math.round(tablet)}px` }) as CSSProperties;

/** "The Details" on product pages. */
export function detailsSkip(content: unknown): CSSProperties {
  const { c, hd, li, tr } = measure(content);
  const chars = c + 700; // the side box and buttons
  return style((350 + 0.67 * chars + 27 * li + 68 * tr) * 1.12, (0.484 * chars + 42 * hd + 30 * li + 53 * tr) * 1.12);
}

/** The long text on category pages. */
export function categorySkip(content: unknown): CSSProperties {
  const { c, hd, li, tr } = measure(content);
  return style((303 + 0.638 * c + 85 * hd + 22 * li + 31 * tr) * 1.08, (300 + 0.261 * c + 91 * hd + 26 * li + 15 * tr) * 1.35);
}
