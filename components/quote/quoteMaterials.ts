// Sets the "Material Options" choices in the shared quote form (quotePanelMarkup.ts).
import quotePanelMarkup from "./quotePanelMarkup";
import quoteTickerMarkup, { bagTickerMarkup } from "./quoteTicker";

/** Quote form materials for mylar and paper bags: both category pages and every product in those categories. */
export const BAG_MATERIALS = ["BOPET (Polyethylene Terephthalate)", "Kraft", "Transparent (Clear Bags)", "BOPP+VMPET+PE"];
/** Category names (see data/categories.ts) that use BAG_MATERIALS. */
export const isBagCategory = (name: string) => ["Mylar Bags", "Paper Bags"].includes(name);

/** The materials as one short line for the product page's "Materials" strip, e.g. ["BOPET, kraft, transparent", "& BOPP+VMPET+PE options"].
 *  Drops the bracketed notes and lowercases words that aren't abbreviations. */
export const materialsLine = (materials: string[]): [string, string] => {
  const names = materials.map((m) => m.replace(/\s*\([^)]*\)/g, "").trim()).map((m) => (m === m.toUpperCase() ? m : m.toLowerCase()));
  const first = names.slice(0, -1).join(", ");
  return [first ? first[0].toUpperCase() + first.slice(1) : "", `& ${names.at(-1)} options`];
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Last choice in every quote form's "Material Options". */
export const HELP_ME_CHOOSE = "Help Me Choose";

/** The quote form with these materials (then "Help Me Choose"), keeping its first "Material Options" choice. */
export const quotePanelFor = (materials: string[]) =>
  quotePanelMarkup.replace(
    /(<select name="material">\s*<option[^>]*>[^<]*<\/option>)[\s\S]*?(<\/select>)/,
    (_, start: string, end: string) => start + [...materials.filter((m) => m !== HELP_ME_CHOOSE), HELP_ME_CHOOSE].map((m) => `<option>${escapeHtml(m)}</option>`).join("") + end
  );

/** Quote form wording that names the box, and what bag pages say instead. Each must match quotePanelMarkup.ts exactly. */
const BAG_WORDING: [string, string][] = [
  ["Let’s create your box.", "Let’s create your bag."],
  ["How would you like to design your box?", "How would you like to design your bag?"],
  ["Box dimensions", "Bag dimensions"],
];

/** The quote form for bags: their materials, bag wording, and no "No Minimum Order Quantity" message. */
export const bagQuotePanel = (materials = BAG_MATERIALS) =>
  BAG_WORDING.reduce((html, [box, bag]) => html.replace(box, bag), quotePanelFor(materials)).replace(quoteTickerMarkup, () => bagTickerMarkup);

/** Quote form materials for the Mailer Boxes page and the four mailer products in components/product/ProductPage.tsx (owner's list and order). */
export const MAILER_MATERIALS = ["E Flute Corrugated", "B Flute Corrugated", "Corrugated Cardboard", "Kraft Stock", "Paperboard"];

/** Category pages whose own quote form lists other materials, keyed by category name (data/categories.ts).
 *  Only the category page itself changes; its products keep their usual materials. */
export const CATEGORY_PAGE_MATERIALS: Record<string, string[]> = {
  "Custom boxes": ["Grey Chipboard", "Thick Cardstock", "Duplex Chipboard", "Corrugated Cardboard", "Kraft Stock"], // /custom-boxes/
  "Mailer Boxes": MAILER_MATERIALS, // /mailer-boxes/
  "Paper Bags": ["Kraft Paper", "Paperboard", "Cardboard"], // /custom-paper-bags/
  "Candle Boxes": ["Paperboard", "Cardboard", "Kraft", "Corrugated", "Grey Chipboard", "Thick Cardstock", "Duplex Chipboard"], // /candle-boxes/
};

/** The quote form for a category page. */
export const categoryQuotePanel = (name: string) => {
  const own = CATEGORY_PAGE_MATERIALS[name];
  if (isBagCategory(name)) return bagQuotePanel(own);
  return own ? quotePanelFor(own) : quotePanelMarkup;
};
