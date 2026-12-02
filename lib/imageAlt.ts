// Alt text for product photos that are not entered in the dashboard.
// - PHOTO_ALT: written by hand for photos whose file names say little (cat-*.webp, ig-*.webp).
// - Product photos: made from the file name, which describes the photo, e.g.
//   "/images/cbd-oil-boxes-with-hang-tab-cbd.webp" -> "CBD oil boxes with hang tab".
// Decorative images (icons next to their own label, repeated copies in scrolling strips) keep alt="".

export const PHOTO_ALT: Record<string, string> = {
  "/images/cat-mailer.webp": "Open printed mailer box with a patterned inside print",
  "/images/cat-magnetic.webp": "Open navy magnetic closure box with a gold foil design",
  "/images/cat-rigid.webp": "Coloured rigid gift boxes with fitted inserts",
  "/images/cat-cosmetic.webp": "Cosmetic packaging set with a gift box, bottle carton and drawer box",
  "/images/cat-gift.webp": "Gift packaging with rigid boxes, a drawer box and a paper gift bag",
  "/images/cat-food.webp": "Open kraft pizza box printed in green",
  "/images/cat-cbd.webp": "Counter display box holding CBD mint packs",
  "/images/cat-display.webp": "Printed counter display boxes for retail products",
  "/images/ig-cake.webp": "Pink cake box with a handle and a clear window",
  "/images/ig-cookie.webp": "Cookie box with a tall clear window",
  "/images/ig-pastry.webp": "Pastry box with a sleeve and a three-section insert",
};

/** Category tags at the end of product photo names, e.g. "-folding-cartons" in "gable-box-with-window-folding-cartons". */
const CATEGORY_TAGS = ["folding-cartons", "packaging-inserts", "display", "cbd", "food", "mylar", "rigid", "apparel", "retail", "bakery", "cosmetic", "gift", "mailer", "candle", "custom"];
/** Words written in capitals, and spelling fixes for words in the file names. "" drops the word. */
const WORDS: Record<string, string> = {
  cbd: "CBD", pr: "PR", pvc: "PVC", uv: "UV", rte: "RTE", ste: "STE", cmyk: "CMYK", eva: "EVA", pdq: "PDQ", qrcode: "QR code",
  ribbion: "ribbon", dispay: "display", dsplay: "display", dount: "donut", extention: "extension", sliver: "silver",
  bo: "box", boxe: "boxes", pic: "",
};
/** A photo description needs to name the packaging; otherwise the fallback is used. */
const PACKAGING = /\b(box|boxes|bags?|sleeves?|inserts?|displays?|trays?|cartons?|packaging|dividers?|mailers?|pouch(es)?|tubes?)\b/i;

/** Alt text for a photo: the hand-written one, or one made from the file name, or `fallback` when the name is too short to describe it. */
export function photoAlt(src: string, fallback: string) {
  if (PHOTO_ALT[src]) return PHOTO_ALT[src];
  let name = (src.split("/").pop() || "").replace(/\.[a-z0-9]+$/i, "").toLowerCase();
  name = name.replace(/-(\d+|scaled|copy)$/g, "");
  for (const tag of CATEGORY_TAGS) {
    if (name.endsWith(`-${tag}`) && name.length > tag.length + 8) {
      name = name.slice(0, -(tag.length + 1));
      break;
    }
  }
  name = name.replace(/-(\d+)$/, "");
  const words = name
    .replace(/(^|-)e-liquid(-|$)/g, "$1e~liquid$2") // keep "e-liquid" and "pre-roll" together
    .replace(/(^|-)pre-roll(-|$)/g, "$1pre~roll$2")
    .split("-")
    .map((w) => w.replace(/^(box|boxes)(\d+z?|z)$/, "$1").replace(/^(\D+)\.?\d+$/, "$1")) // "box1z", "boxes2", "fries.1"
    .map((w) => (w in WORDS ? WORDS[w] : w).replace("~", "-"))
    .filter(Boolean);
  const text = words.join(" ");
  // Names like "sub" or "french-fries" do not describe the packaging in the photo.
  if (words.length < 2 || !PACKAGING.test(text)) return fallback;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
