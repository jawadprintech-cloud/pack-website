// The dieline templates in public/pages/dielines/ and which page's quote form downloads which one.
// Used by /free-dieline-templates/ (the download grid) and by the quote form's "Download Templates" option: product and
// category pages put their dieline on the quote container (data-dieline), and components/magnetic/MagneticBoxesScript.tsx
// downloads it when the option is picked. A product uses its category's dieline unless PRODUCT_DIELINE says otherwise,
// so new products get one automatically. null = no matching template: the form links to /free-dieline-templates/.
// The structure (which PDF) and the displayed name are separate: { use, name } lets several products share one
// template while each shows its own name. The shared entries in DIELINES are never renamed per product.
//
// Product templates (2026-12-15): the pages listed in data/dieline-templates.json have their own PDF, drawn for that
// product by scripts/dielines.mjs (npm run dielines) and saved as public/pages/dielines/templates/<name>-dieline-template.pdf.
// They come first; every other page keeps the shared template described above. A product can also carry its own PDF,
// uploaded in the dashboard (Product → Media → Dieline template), which wins over both.
// The quote form's "Download Templates" option opens components/quote/DielinePopup.tsx with the page's offer.
import templates from "@/data/dieline-templates.json";

export type Dieline = { name: string; file: string; img: string; text: string };
/** A template as one page offers it: the shared structure plus the name shown for that page. */
export type PageDieline = { dieline: Dieline; name: string; named: boolean };

export const DIELINES = {
  mailer: { name: "Mailer Boxes", file: "Mailer-Box-Dieline", img: "/images/mailer-box-dieline.webp", text: "Mailer boxes are perfect for e-commerce packaging, offering durability and a self-locking design. These customizable boxes protect products during shipping while enhancing your brand unboxing experience." },
  shipping: { name: "Shipping Boxes", file: "Shipping-Box-Dieline", img: "/images/shipping-box-dieline.webp", text: "Shipping boxes are designed for heavy-duty protection during transit. They are sturdy and versatile to ensure safe delivery of bulk items and fragile products." },
  pillow: { name: "Pillow Box", file: "Pillow-Box-Dieline", img: "/images/pillow-box-dieline.webp", text: "Pillow boxes are ideal for gifts, cosmetics, and small accessories as they are sleek and stylish. Their curved shape and customizable design make them an attractive packaging option for retail." },
  twoPiece: { name: "Two Piece Box", file: "Two-Piece-Box-Dieline", img: "/images/two-piece-box-dieline.webp", text: "They come with a separate lid and base. Two-piece boxes are perfect for luxury items. They offer a premium unboxing experience and can be customized with various finishes." },
  reverseTuck: { name: "Reverse Tuck End Boxes", file: "Reverse-Tuckend-Box-Dieline", img: "/images/reverse-tuckend-box-dieline.webp", text: "Reverse tuck end boxes have tucked flaps on opposite sides for easy assembly and secure closure. They’re widely used for cosmetics, pharmaceuticals, and small retail products." },
  straightTuck: { name: "Straight Tuck End Boxes", file: "Straight-Box-Dieline", img: "/images/straight-box-dieline.webp", text: "Straight tuck end boxes feature tucks on the same side for a neat finish. They are commonly used for electronics, health products, and luxury packaging due to their clean look." },
  autoLock: { name: "Auto Lock Bottom Box", file: "Auto-Lock-Box-Dieline", img: "/images/auto-lock-box-dieline.webp", text: "Auto-lock bottom boxes have a pre-glued base that snaps into place. They are ideal for heavier items needing secure packaging." },
  snapLock: { name: "Snap Lock Bottom Box", file: "Snap-Lock-Box-Dieline", img: "/images/snap-lock-box-dieline.webp", text: "These boxes have interlocking flaps for a secure bottom. Snap lock bottom boxes are great for retail products, providing durability without requiring adhesives." },
  cereal: { name: "Cereal Box", file: "Cereal-Box-Dieline", img: "/images/cereal-box-dieline.webp", text: "Cereal boxes are lightweight yet sturdy. They are made from food-grade materials, offering enough space for branding and nutritional information." },
  pizza: { name: "Pizza Box", file: "Pizza-Box-Dieline", img: "/images/pizza-box-dieline.webp", text: "Corrugated pizza boxes retain heat and prevent sogginess. They offer enough surface space for branding and ensure safe food delivery." },
} satisfies Record<string, Dieline>;

/** Templates offered only through product and category quote forms (not listed on /free-dieline-templates/).
 *  Built 2026-12-08 at true size from the box editor's templates (editor.packlegacy.com); Display Box is the owner's own PDF. */
const PAGE_TEMPLATES = {
  magneticClosure: { name: "Magnetic Closure Box", file: "Magnetic-Closure-Box-Dieline", img: "", text: "" },
  shoulderNeck: { name: "Shoulder Neck Rigid Box", file: "Shoulder-Neck-Rigid-Box-Dieline", img: "", text: "" },
  rigidDrawer: { name: "Rigid Drawer Box", file: "Rigid-Drawer-Box-Dieline", img: "", text: "" },
  matchSlide: { name: "Match Slide Box", file: "Match-Slide-Box-Dieline", img: "", text: "" },
  collapsible: { name: "Collapsible Rigid Box", file: "Collapsible-Rigid-Box-Dieline", img: "", text: "" },
  book: { name: "Book Box", file: "Book-Box-Dieline", img: "", text: "" },
  flipTop: { name: "Flip Top Box", file: "Flip-Top-Box-Dieline", img: "", text: "" },
  display: { name: "Display Box", file: "Display-Box-Dieline", img: "", text: "" },
} satisfies Record<string, Dieline>;

const ALL_TEMPLATES = { ...DIELINES, ...PAGE_TEMPLATES };
type DielineKey = keyof typeof ALL_TEMPLATES;

/** A template assignment: a key, null (none), or { use, name } to show a page's own name on a shared template. */
type Assignment = DielineKey | null | { use: DielineKey | null; name: string };

/** Category name → the template that fits most of its boxes. */
const CATEGORY_DIELINE: Record<string, Assignment> = {
  "Mailer Boxes": "mailer",
  "Corrugated Boxes": "shipping",
  "Folding Cartons": "straightTuck",
  "Food Boxes": "straightTuck",
  "Bakery Boxes": "mailer", // roll-end tuck-top cake and pastry boxes
  "Retail Boxes": "reverseTuck",
  "Cosmetic Boxes": "reverseTuck",
  "CBD Boxes": "reverseTuck",
  "Soap Boxes": "reverseTuck",
  "Candle Boxes": "reverseTuck",
  "Apparel Boxes": "mailer",
  "Display Boxes": "mailer", // roll-end tuck-front counter displays
  "Gift Boxes": "twoPiece",
  "Rigid Boxes": { use: "magneticClosure", name: "Custom Rigid Boxes" }, // owner: the Rigid Boxes page uses the magnetic closure structure; two-piece is never a fallback
  "Jewelry Boxes": "twoPiece",
  "Box By Styles": "autoLock",
  "Mylar Bags": null,
  "Paper Bags": null,
  "Packaging Inserts": null,
};

/** Products whose style differs from their category's usual one. */
const PRODUCT_DIELINE: Record<string, Assignment> = {
  // Mailer box structure, shown under each product's own name (owner, 2026-12-08)
  "pr-boxes": { use: "mailer", name: "PR Boxes" },
  "white-mailer-boxes": { use: "mailer", name: "White Mailer Boxes" },
  "black-mailer-boxes": { use: "mailer", name: "Black Mailer Boxes" },
  "colored-mailer-boxes": { use: "mailer", name: "Colored Mailer Boxes" },
  "corrugated-mailer-boxes": { use: "mailer", name: "Corrugated Mailer Boxes" },
  "literature-mailer-boxes": { use: "mailer", name: "Literature Mailer Boxes" },
  // Owner's mapping (2026-12-08): each product's own structure, shown under its own name
  "subscription-boxes": { use: "magneticClosure", name: "Subscription Boxes" }, // Rigid Boxes structure (same as the Rigid Boxes page)
  "display-mailer-boxes": { use: "display", name: "Display Mailer Boxes" },
  "shoulder-neck-rigid-boxes": { use: "shoulderNeck", name: "Shoulder Neck Rigid Boxes" },
  "rigid-drawer-boxes": { use: "rigidDrawer", name: "Custom Rigid Drawer Boxes" },
  "match-slide-boxes": { use: "matchSlide", name: "Match Slide Boxes" },
  "magnetic-closure-boxes": { use: "magneticClosure", name: "Custom Magnetic Closure Boxes" },
  "collapsible-rigid-boxes": { use: "collapsible", name: "Collapsible Rigid Boxes" },
  "book-boxes": { use: "book", name: "Custom Book Boxes" },
  "flip-top-boxes": { use: "flipTop", name: "Custom Flip Top Boxes" },
  "watch-boxes": { use: "magneticClosure", name: "Custom Watch Boxes" },
  "two-piece-rigid-boxes": "twoPiece",
  // Folding cartons
  "123-bottom-boxes": "snapLock",
  "auto-lock-bottom-boxes": "autoLock",
  "reverse-tuck-end-boxes": "reverseTuck",
  "straight-tuck-end-boxes": "straightTuck",
  "pillow-boxes": "pillow",
  "gable-boxes": "autoLock",
  "tuck-top-boxes": "mailer",
  "roll-end-tuck-top-boxes": "mailer",
  // Food
  "pizza-boxes": "pizza",
  "cereal-boxes": "cereal",
  "burger-boxes": "mailer",
  "chinese-takeout-boxes": null,
  "cone-sleeves": null,
  "french-fry-boxes": null,
  "popcorn-boxes": null,
  "sandwich-boxes": null,
  // Retail
  "archive-boxes": "shipping",
  "business-card-boxes": "twoPiece",
  "coaster-boxes": "twoPiece",
  "game-boxes": "twoPiece",
  "presentation-boxes": "twoPiece",
  "packaging-sleeves": null,
  "tray-sleeve-boxes": null,
  // CBD
  "cbd-display-boxes": "mailer",
  "cbd-pre-roll-display-boxes": "mailer",
  "custom-cigar-boxes": "twoPiece",
  "cbd-medicine-boxes": "reverseTuck",
  // Gift
  "die-cut-boxes": "mailer",
  "custom-blind-boxes": "reverseTuck",
  // Apparel
  "dress-boxes": "twoPiece",
  "shirt-boxes": "twoPiece",
  "hat-boxes": "twoPiece",
  // Display
  "dispenser-boxes": "reverseTuck",
  "double-wall-display-lid": "twoPiece",
  "perforated-boxes": "shipping",
  "shelf-ready-boxes": "shipping",
  "pdq-boxes": "shipping",
  // Candle
  "luxury-candle-boxes": "twoPiece",
};

/** Admin categories sometimes carry a suffix ("Rigid Boxes Custom"). */
const categoryKey = (name = "") => name.replace(/\s+Custom$/i, "").trim();

export const dielineUrl = (d: Dieline) => `/pages/dielines/${d.file}.pdf`;

/** Without its own name, a page shows the template's name in the singular ("Mailer Box"), as before. */
const pick = (a: Assignment | undefined): PageDieline | null => {
  if (!a) return null;
  if (typeof a === "string") return { dieline: ALL_TEMPLATES[a], name: ALL_TEMPLATES[a].name.replace(/es$/, ""), named: false };
  return a.use ? { dieline: ALL_TEMPLATES[a.use], name: a.name, named: true } : null;
};

export function dielineForCategory(name: string): PageDieline | null {
  return pick(CATEGORY_DIELINE[categoryKey(name)]);
}

export function dielineForProduct(slug: string, category = ""): PageDieline | null {
  return slug in PRODUCT_DIELINE ? pick(PRODUCT_DIELINE[slug]) : dielineForCategory(category);
}

/** The downloaded file is saved under the page's own name ("White Mailer Boxes" → White-Mailer-Boxes-Dieline.pdf);
 *  the shared PDF on the server keeps its name. */
const dielineFileName = (name: string) => `${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-Dieline.pdf`;

/** What a page's quote form offers: the PDF, the popup's title and the name the download is saved under. */
export type DielineOffer = { url: string; title: string; file: string };

/** "Shoulder & Neck Boxes" → shoulder-neck-boxes-dieline-template.pdf (the same rule as scripts/dielines.mjs). */
export const templateFileName = (name: string) =>
  `${name.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-dieline-template.pdf`;
const TEMPLATE_DIR = "/pages/dielines/templates/";
const PAGE_TEMPLATE = new Map(templates.map((t) => [t.page, t.name]));
/** A dieline uploaded in the dashboard: a PDF inside /pages/dielines/. Anything else is ignored. */
export const isDielinePath = (v: unknown): v is string => typeof v === "string" && /^\/pages\/dielines\/[\w\-./%]+\.pdf$/i.test(v) && !v.includes("..");

/** The built-in template for a page, if it has one of its own. */
export function productTemplate(path: string): DielineOffer | null {
  const name = PAGE_TEMPLATE.get(path);
  return name ? { url: TEMPLATE_DIR + templateFileName(name), title: `${name} Dieline Template`, file: templateFileName(name) } : null;
}

/**
 * The dieline a page offers. path: the page's address. fallback: the shared template from the tables above.
 * pageName: the product title or category heading. custom: a PDF uploaded for this product in the dashboard.
 */
export function dielineOffer(path: string, fallback: PageDieline | null, pageName = "", custom?: string): DielineOffer | null {
  const own = productTemplate(path);
  if (isDielinePath(custom)) {
    const name = PAGE_TEMPLATE.get(path) || pageName.trim() || "Box";
    return { url: custom, title: `${name} Dieline Template`, file: templateFileName(name) };
  }
  if (own) return own;
  if (!fallback) return null;
  // Shared templates keep their own name in the title and are saved under the page's name, as before.
  const fileName = fallback.named ? fallback.name : pageName.trim() || fallback.dieline.name;
  return { url: dielineUrl(fallback.dieline), title: `${fallback.name} Dieline Template`, file: dielineFileName(fileName) };
}

/** Category pages are found by their heading in the menu ("Rigid Boxes"), because they do not know their own address. */
export function categoryOffer(crumb: string, pageName = ""): DielineOffer | null {
  const own = templates.find((t) => !t.page.startsWith("/product/") && t.name === categoryKey(crumb));
  return dielineOffer(own?.page || "", dielineForCategory(crumb), pageName);
}

/** Attributes for the quote container, read by MagneticBoxesScript (the hint under the design options). */
export function dielineAttrs(offer: DielineOffer | null): Record<string, string> {
  return offer ? { "data-dieline": offer.url, "data-dieline-name": offer.title, "data-dieline-file": offer.file } : {};
}
