// Sets the "Material Options" choices in the shared quote form (quotePanelMarkup.ts).
import quotePanelMarkup from "./quotePanelMarkup";
import quoteTickerMarkup, { bagTickerMarkup } from "./quoteTicker";

/** Quote form materials for mylar and paper bags: both category pages and every product in those categories. */
export const BAG_MATERIALS = ["BOPET (Polyethylene Terephthalate)", "Kraft", "Transparent (Clear Bags)", "BOPP+VMPET+PE"];
/** Category names (see data/categories.ts) that use BAG_MATERIALS. */
export const isBagCategory = (name: string) => ["Mylar Bags", "Paper Bags"].includes(name);

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The quote form with these materials, keeping its first "Material Options" choice. */
export const quotePanelFor = (materials: string[]) =>
  quotePanelMarkup.replace(
    /(<select name="material">\s*<option[^>]*>[^<]*<\/option>)[\s\S]*?(<\/select>)/,
    (_, start: string, end: string) => start + materials.map((m) => `<option>${escapeHtml(m)}</option>`).join("") + end
  );

/** The quote form for bags: their materials, and no "No Minimum Order Quantity" message. */
export const bagQuotePanel = (materials = BAG_MATERIALS) => quotePanelFor(materials).replace(quoteTickerMarkup, () => bagTickerMarkup);

/** Category pages whose own quote form lists other materials, keyed by category name (data/categories.ts).
 *  Only the category page itself changes; its products keep their usual materials. */
export const CATEGORY_PAGE_MATERIALS: Record<string, string[]> = {
  "Paper Bags": ["Kraft Paper", "Paperboard", "Cardboard"], // /custom-paper-bags/
  "Candle Boxes": ["Paperboard", "Cardboard", "Kraft", "Corrugated", "Grey Chipboard", "Thick Cardstock", "Duplex Chipboard"], // /candle-boxes/
};

/** The quote form for a category page. */
export const categoryQuotePanel = (name: string) => {
  const own = CATEGORY_PAGE_MATERIALS[name];
  if (isBagCategory(name)) return bagQuotePanel(own);
  return own ? quotePanelFor(own) : quotePanelMarkup;
};
