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
export const bagQuotePanel = () => quotePanelFor(BAG_MATERIALS).replace(quoteTickerMarkup, () => bagTickerMarkup);
