// The dieline templates in public/pages/dielines/ and which page's quote form downloads which one.
// Used by /free-dieline-templates/ (the download grid) and by the quote form's "Download Templates" option: product and
// category pages put their dieline on the quote container (data-dieline), and components/magnetic/MagneticBoxesScript.tsx
// downloads it when the option is picked. A product uses its category's dieline unless PRODUCT_DIELINE says otherwise,
// so new products get one automatically. null = no matching template: the form links to /free-dieline-templates/.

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

type DielineKey = keyof typeof DIELINES;

/** Category name → the template that fits most of its boxes. */
const CATEGORY_DIELINE: Record<string, DielineKey | null> = {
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
  "Rigid Boxes": "twoPiece",
  "Jewelry Boxes": "twoPiece",
  "Box By Styles": "autoLock",
  "Mylar Bags": null,
  "Paper Bags": null,
  "Packaging Inserts": null,
};

/** Products whose style differs from their category's usual one. */
const PRODUCT_DIELINE: Record<string, DielineKey | null> = {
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
  "pr-boxes": "mailer",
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
  // Rigid: drawer, magnetic, book and flip-top boxes have no matching template
  "rigid-drawer-boxes": null,
  "match-slide-boxes": null,
  "magnetic-closure-boxes": null,
  "book-boxes": null,
  "flip-top-boxes": null,
  // Candle
  "luxury-candle-boxes": "twoPiece",
};

/** Admin categories sometimes carry a suffix ("Rigid Boxes Custom"). */
const categoryKey = (name = "") => name.replace(/\s+Custom$/i, "").trim();

export const dielineUrl = (d: Dieline) => `/pages/dielines/${d.file}.pdf`;

const pick = (key: DielineKey | null | undefined) => (key ? DIELINES[key] : null);

export function dielineForCategory(name: string): Dieline | null {
  return pick(CATEGORY_DIELINE[categoryKey(name)]);
}

export function dielineForProduct(slug: string, category = ""): Dieline | null {
  return slug in PRODUCT_DIELINE ? pick(PRODUCT_DIELINE[slug]) : dielineForCategory(category);
}

/** Attributes for the quote container, read by MagneticBoxesScript. */
export function dielineAttrs(d: Dieline | null): Record<string, string> {
  return d ? { "data-dieline": dielineUrl(d), "data-dieline-name": d.name.replace(/es$/, "") } : {};
}
