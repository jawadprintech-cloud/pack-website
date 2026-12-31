// The dieline templates and which one each product and category page offers in its quote form ("Download Templates").
// Used by /free-dieline-templates/ (the download grid of the shared templates in public/pages/dielines/) and by product
// and category pages: they put their offer on the quote container (data-dieline) and components/quote/DielinePopup.tsx
// shows it (View PDF / Download PDF).
//
// Every page's PDF carries that page's own name (the product title or the category heading from the dashboard): on the
// sheet, in the PDF's title, in the popup and in the saved file name. app/pages/dielines builds it, one per page, at
// /pages/dielines/<page path>/<name>-dieline-template.pdf. What it is built from:
// - Pages listed in data/dieline-templates.json: drawn for that page's structure and sample size (lib/dieline-pdf/generator.mjs).
// - Every other page: the shared template from the tables below, with the page's name put on it (lib/dieline-pdf/shared.ts).
//   A product uses its category's template unless PRODUCT_DIELINE says otherwise, so a new product gets one automatically.
//   null = no matching template: the form links to /free-dieline-templates/.
// - A PDF uploaded for a product in the dashboard (Product → Media → Dieline template) is offered as it is, under the
//   product's name.
import templates from "@/data/dieline-templates.json";

export type Dieline = { name: string; file: string; img: string; text: string };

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
 *  Built 2026-12-08 at true size from the box editor's templates (editor/); Display Box is the owner's own PDF. */
const PAGE_TEMPLATES = {
  magneticClosure: { name: "Magnetic Closure Box", file: "Magnetic-Closure-Box-Dieline", img: "", text: "" },
  shoulderNeck: { name: "Shoulder Neck Rigid Box", file: "Shoulder-Neck-Rigid-Box-Dieline", img: "", text: "" },
  rigidDrawer: { name: "Rigid Drawer Box", file: "Rigid-Drawer-Box-Dieline", img: "", text: "" },
  matchSlide: { name: "Match Slide Box", file: "Match-Slide-Box-Dieline", img: "", text: "" },
  collapsible: { name: "Collapsible Rigid Box", file: "Collapsible-Rigid-Box-Dieline", img: "", text: "" },
  book: { name: "Book Box", file: "Book-Box-Dieline", img: "", text: "" },
  flipTop: { name: "Flip Top Box", file: "Flip-Top-Box-Dieline", img: "", text: "" },
  display: { name: "Display Box", file: "Display-Box-Dieline", img: "", text: "" },
  // The owner's own PDFs (2026-12-16)
  blindBox: { name: "Blind Box", file: "Blind-Box-Dieline", img: "", text: "" },
  counterDisplay: { name: "Counter Display Box", file: "Counter-Display-Box-Dieline", img: "", text: "" },
  dispenserDisplay: { name: "Dispenser Display Box", file: "Dispenser-Display-Box-Dieline", img: "", text: "" },
  perforatedDisplay: { name: "Perforated Display Box", file: "Perforated-Display-Box-Dieline", img: "", text: "" },
  mylarBag: { name: "Mylar Bag", file: "Mylar-Bag-Dieline", img: "", text: "" },
  mylarBagWindow: { name: "Mylar Bag With Window", file: "Mylar-Bag-Window-Dieline", img: "", text: "" },
  coffeeBag: { name: "Coffee Packaging Bag", file: "Coffee-Bag-Dieline", img: "", text: "" },
  pyramid: { name: "Pyramid Box", file: "Pyramid-Box-Dieline", img: "", text: "" }, // 2026-12-31
} satisfies Record<string, Dieline>;

const ALL_TEMPLATES = { ...DIELINES, ...PAGE_TEMPLATES };
type DielineKey = keyof typeof ALL_TEMPLATES;

/** A template assignment: a key, or null (none). The name shown is always the page's own. */
type Assignment = DielineKey | null;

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
  "Rigid Boxes": "magneticClosure", // owner: the Rigid Boxes page uses the magnetic closure structure; two-piece is never a fallback
  "Jewelry Boxes": "twoPiece",
  "Box By Styles": "autoLock",
  "Mylar Bags": "mylarBag", // owner's PDF (2026-12-16): the category page and Die Cut Mylar Bags
  "Paper Bags": null,
  "Packaging Inserts": null,
};

/** Products whose style differs from their category's usual one. */
const PRODUCT_DIELINE: Record<string, Assignment> = {
  // Mailer box structure (owner, 2026-12-08)
  "pr-boxes": "mailer",
  "white-mailer-boxes": "mailer",
  "black-mailer-boxes": "mailer",
  "colored-mailer-boxes": "mailer",
  "corrugated-mailer-boxes": "mailer",
  "literature-mailer-boxes": "mailer",
  // Owner's mapping (2026-12-08): each product's own structure
  "subscription-boxes": "magneticClosure", // Rigid Boxes structure (same as the Rigid Boxes page)
  "display-mailer-boxes": "display",
  "shoulder-neck-rigid-boxes": "shoulderNeck",
  "rigid-drawer-boxes": "rigidDrawer",
  "match-slide-boxes": "matchSlide",
  "magnetic-closure-boxes": "magneticClosure",
  "collapsible-rigid-boxes": "collapsible",
  "book-boxes": "book",
  // flip-top-boxes: drawn as a rigid box (the Rigid Boxes page's structure) in data/dieline-templates.json (owner, 2026-12-16)
  "watch-boxes": "magneticClosure",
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
  // Mylar bags: owner's PDFs (2026-12-16)
  "mylar-bags-with-window": "mylarBagWindow",
  "coffee-packaging-bags": "coffeeBag",
  // Gift
  "pyramid-boxes": "pyramid", // owner's PDF (2026-12-31)
  "die-cut-boxes": "mailer",
  "custom-blind-boxes": "blindBox", // owner's PDF (2026-12-16)
  // Apparel
  "dress-boxes": "twoPiece",
  "shirt-boxes": "twoPiece",
  "hat-boxes": "twoPiece",
  // Display
  "dispenser-boxes": "dispenserDisplay", // owner's PDF (2026-12-16)
  "cardboard-counter-top-displays": "counterDisplay", // owner's PDF (2026-12-16)
  "double-wall-display-lid": "twoPiece",
  "perforated-boxes": "perforatedDisplay", // owner's PDF (2026-12-16)
  "shelf-ready-boxes": "shipping",
  "pdq-boxes": "shipping",
  // Candle
  "luxury-candle-boxes": "twoPiece",
  "two-piece-candle-boxes": "twoPiece",
};

/** Admin categories sometimes carry a suffix ("Rigid Boxes Custom"). */
const categoryKey = (name = "") => name.replace(/\s+Custom$/i, "").trim();

export const dielineUrl = (d: Dieline) => `/pages/dielines/${d.file}.pdf`;

const pick = (a: Assignment | undefined): Dieline | null => (a ? ALL_TEMPLATES[a] : null);

/** The shared template a category page uses, by its name ("Cosmetic Boxes"). */
export function dielineForCategory(name: string): Dieline | null {
  return pick(CATEGORY_DIELINE[categoryKey(name)]);
}

/** The shared template a product uses: its own entry in PRODUCT_DIELINE, else its category's. */
export function dielineForProduct(slug: string, category = ""): Dieline | null {
  return slug in PRODUCT_DIELINE ? pick(PRODUCT_DIELINE[slug]) : dielineForCategory(category);
}

/** What a page's quote form offers: the PDF, the popup's title and the name the download is saved under. */
export type DielineOffer = { url: string; title: string; file: string };

/** "Custom Shoulder & Neck Boxes" → custom-shoulder-neck-boxes-dieline-template.pdf (the rule lib/dieline-pdf/generator.mjs prints). */
export const templateFileName = (name: string) =>
  `${name.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-dieline-template.pdf`;
/** A dieline uploaded in the dashboard: a PDF inside /pages/dielines/. Anything else is ignored. */
export const isDielinePath = (v: unknown): v is string => typeof v === "string" && /^\/pages\/dielines\/[\w\-./%]+\.pdf$/i.test(v) && !v.includes("..");

/** What a page's PDF is built from: drawn for the page (data/dieline-templates.json) or a shared template with its name put on. */
export type DielineSource = { kind: "drawn"; structure: string; size: number[] } | { kind: "shared"; file: string };
const DRAWN = new Map(templates.map((t) => [t.page, t]));

/** path: the page's address ("/product/cream-boxes/"). fallback: its shared template (dielineForProduct / dielineForCategory). */
export function dielineSource(path: string, fallback: Dieline | null): DielineSource | null {
  const own = DRAWN.get(path);
  if (own) return { kind: "drawn", structure: own.structure, size: own.size };
  return fallback ? { kind: "shared", file: fallback.file } : null;
}

/** The address of a page's own PDF: /pages/dielines/product/cream-boxes/custom-cream-boxes-dieline-template.pdf. */
export const pageDielineUrl = (path: string, name: string) => `/pages/dielines${path}${templateFileName(name)}`;

/**
 * The dieline a page offers. path: the page's address. fallback: its shared template.
 * pageName: the product title or category heading, as the dashboard has it. custom: a PDF uploaded for this product.
 */
export function dielineOffer(path: string, fallback: Dieline | null, pageName: string, custom?: string): DielineOffer | null {
  const name = pageName.trim();
  if (!name) return null;
  const named = { title: `${name} Dieline Template`, file: templateFileName(name) };
  if (isDielinePath(custom)) return { url: custom, ...named };
  return dielineSource(path, fallback) ? { url: pageDielineUrl(path, name), ...named } : null;
}

/** A category page's offer. crumb: its name in the menu ("Cosmetic Boxes"); path: its address ("/cosmetic-boxes/"). */
export function categoryOffer(crumb: string, pageName: string, path?: string): DielineOffer | null {
  return path ? dielineOffer(path, dielineForCategory(crumb), pageName) : null;
}

/** Attributes for the quote container, read by MagneticBoxesScript (the hint under the design options). */
export function dielineAttrs(offer: DielineOffer | null): Record<string, string> {
  return offer ? { "data-dieline": offer.url, "data-dieline-name": offer.title, "data-dieline-file": offer.file } : {};
}
