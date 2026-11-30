// The blocks that can be inserted, and how one block turns into another.
import { newId, type BlockType, type EBlock } from "@/lib/blocks";

export type Item = { key: string; name: string; group: "Text" | "Media" | "Design"; icon: string; about: string; words?: string; make: () => EBlock };

/** Icons are drawn as lines in a 24 × 24 box. */
export const ICONS: Record<string, string> = {
  paragraph: "M13 5v14M17 5v14M19 5h-9a4 4 0 0 0 0 8h3",
  heading: "M6 5v14M18 5v14M6 12h12",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  numbered: "M10 6h10M10 12h10M10 18h10M4 5l1-1v5M4 15h2.5L4 19h2.5",
  quote: "M10 7H5v6h4c0 2-1 3-3 4M20 7h-5v6h4c0 2-1 3-3 4",
  tip: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6h5.4c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3z",
  details: "M4 5h16v5H4zM4 14h16M4 18h10M15 7l1.5 1.5L18 7",
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01",
  gallery: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  media: "M3 6h8v12H3zM14 8h7M14 12h7M14 16h5",
  video: "M4 5h16v14H4zM10 9v6l5-3z",
  button: "M3 8h18v8H3zM8 12h8",
  separator: "M4 12h16",
  spacer: "M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4",
  html: "m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
  calc: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  plus: "M12 5v14M5 12h14", undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", redo: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  outline: "M4 6h10M8 12h12M8 18h9", panel: "M4 5h16v14H4zM14 5v14", more: "M12 5h.01M12 12h.01M12 19h.01",
  up: "m6 15 6-6 6 6", down: "m6 9 6 6 6-6", drag: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  left: "M4 6h16M4 12h10M4 18h13", center: "M4 6h16M7 12h10M5.5 18h13", right: "M4 6h16M10 12h10M7 18h13",
  close: "M6 6l12 12M18 6 6 18", external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6", back: "M15 5l-7 7 7 7",
  desktop: "M3 5h18v11H3zM9 20h6M12 16v4", tablet: "M6 3h12v18H6zM11 18h2", mobile: "M8 3h8v18H8zM11 18h2",
};

const make = (b: Omit<EBlock, "id">) => (): EBlock => ({ id: newId(), ...structuredClone(b) });
export const ITEMS: Item[] = [
  { key: "paragraph", name: "Paragraph", group: "Text", icon: "paragraph", about: "Start with plain text.", words: "text", make: make({ type: "paragraph", html: "" }) },
  { key: "heading", name: "Heading", group: "Text", icon: "heading", about: "Introduce a new section.", words: "title h2 subtitle", make: make({ type: "heading", level: 2, html: "" }) },
  { key: "subheading", name: "Subheading", group: "Text", icon: "heading", about: "A smaller heading (H3).", words: "h3 title heading", make: make({ type: "heading", level: 3, html: "" }) },
  { key: "list", name: "List", group: "Text", icon: "list", about: "A bulleted list.", words: "bullets ul", make: make({ type: "list", items: [""] }) },
  { key: "numbered", name: "Numbered list", group: "Text", icon: "numbered", about: "A list with numbers.", words: "ol steps ordered", make: make({ type: "list", ordered: true, items: [""] }) },
  { key: "quote", name: "Quote", group: "Text", icon: "quote", about: "Give quoted text emphasis.", words: "blockquote cite testimonial", make: make({ type: "quote", html: "" }) },
  { key: "tip", name: "Tip", group: "Text", icon: "tip", about: "A highlighted note.", words: "note callout info", make: make({ type: "tip", html: "" }) },
  { key: "details", name: "Details", group: "Text", icon: "details", about: "Text that opens when clicked.", words: "accordion faq toggle question", make: make({ type: "details", summary: "", html: "" }) },
  { key: "table", name: "Table", group: "Text", icon: "table", about: "Rows and columns.", words: "grid cells", make: make({ type: "table", head: ["", ""], rows: [["", ""], ["", ""]] }) },
  { key: "image", name: "Image", group: "Media", icon: "image", about: "Add a picture.", words: "photo picture", make: make({ type: "image", src: "", alt: "" }) },
  { key: "gallery", name: "Gallery", group: "Media", icon: "gallery", about: "Several pictures in a grid.", words: "photos images grid", make: make({ type: "gallery", images: [], columns: 3 }) },
  { key: "media", name: "Media & text", group: "Media", icon: "media", about: "A picture next to text.", words: "image columns side", make: make({ type: "media", src: "", alt: "", html: "" }) },
  { key: "video", name: "Video", group: "Media", icon: "video", about: "YouTube, Vimeo or a video file.", words: "youtube vimeo embed mp4", make: make({ type: "video", url: "" }) },
  { key: "button", name: "Button", group: "Design", icon: "button", about: "A link that looks like a button.", words: "link cta", make: make({ type: "button", html: "", href: "/get-a-quote/" }) },
  { key: "separator", name: "Separator", group: "Design", icon: "separator", about: "A line between sections.", words: "line divider hr", make: make({ type: "separator" }) },
  { key: "spacer", name: "Spacer", group: "Design", icon: "spacer", about: "Empty space.", words: "gap space", make: make({ type: "spacer", size: 40 }) },
  { key: "html", name: "Custom HTML", group: "Design", icon: "html", about: "Add your own HTML code.", words: "code embed", make: make({ type: "html", code: "" }) },
];
export const findItems = (q: string) => {
  const s = q.trim().toLowerCase();
  return s ? ITEMS.filter((i) => `${i.name} ${i.words || ""}`.toLowerCase().split(/\s+/).some((w) => w.startsWith(s)) || i.name.toLowerCase().includes(s)) : ITEMS;
};

export const iconOf = (b: EBlock) => (b.type === "list" && b.ordered ? "numbered" : b.type);
const LABELS: Partial<Record<BlockType, string>> = { calc: "Paper weight calculator" };
export const labelOf = (b: EBlock) => LABELS[b.type] || (b.type === "list" && b.ordered ? "Numbered list" : ITEMS.find((i) => i.key === b.type)?.name) || "Block";

/** What a block can turn into, by its key in ITEMS. */
export function transforms(b: EBlock): string[] {
  const text = ["paragraph", "heading", "subheading", "list", "numbered", "quote", "tip"];
  const now = b.type === "heading" ? (b.level === 2 ? "heading" : b.level === 3 ? "subheading" : "") : b.type === "list" ? (b.ordered ? "numbered" : "list") : b.type;
  if (["paragraph", "heading", "list", "quote", "tip"].includes(b.type)) return text.filter((k) => k !== now);
  if (b.type === "details") return ["paragraph"];
  if (b.type === "image") return ["gallery", "media"];
  if (b.type === "media") return ["image"];
  if (b.type === "gallery") return ["image"];
  return [];
}
export function transform(b: EBlock, to: string): EBlock[] {
  const target = ITEMS.find((i) => i.key === to)!.make();
  const keep = { id: b.id, start: b.start };
  if (b.type === "image") return [{ ...target, ...keep, ...(to === "gallery" ? { images: b.src ? [{ src: b.src, alt: b.alt || "" }] : [] } : { src: b.src, alt: b.alt }) }];
  if (b.type === "media") return [{ ...target, ...keep, src: b.src, alt: b.alt }, ...(b.html ? [{ id: newId(), type: "paragraph" as const, html: b.html }] : [])];
  if (b.type === "gallery") return (b.images?.length ? b.images : [{ src: "", alt: "" }]).map((i, n) => ({ ...target, ...(n ? {} : keep), src: i.src, alt: i.alt }));
  if (b.type === "details") return [{ ...target, ...keep, html: [b.summary && `<strong>${b.summary.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</strong>`, b.html].filter(Boolean).join("<br>") }];
  if (b.type === "list") {
    if (target.type === "list") return [{ ...b, ordered: target.ordered }];
    if (target.type === "quote" || target.type === "tip") return [{ ...target, ...keep, html: (b.items || []).join("<br>") }];
    return (b.items?.length ? b.items : [""]).map((html, n) => ({ ...target, ...(n ? { id: newId() } : keep), html }));
  }
  const html = b.html || "";
  if (target.type !== "list") return [{ ...target, ...keep, html, ...(["paragraph", "heading"].includes(target.type) && b.align ? { align: b.align } : {}) }];
  // One item per line, unless formatting runs across the line break.
  const lines = html.split("<br>");
  const whole = lines.every((l) => ["strong", "em", "a"].every((t) => (l.match(new RegExp(`<${t}[ >]`, "g")) || []).length === (l.match(new RegExp(`</${t}>`, "g")) || []).length));
  return [{ ...target, ...keep, items: whole ? lines : [html] }];
}
