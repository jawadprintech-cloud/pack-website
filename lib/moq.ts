// Bags have a minimum order, so they say "Low MOQ" where everything else says "No MOQ".
// A bag page is any category or product whose address ends in "-bags/" or "-bags-with-…/":
// /custom-mylar-bags/, /custom-paper-bags/, /product/die-cut-mylar-bags/, /product/coffee-packaging-bags/, /product/mylar-bags-with-window/ …
// Kept tiny (no data imports) because client components use it too.

export const isBagHref = (href: string) => /-bags(?:-with-[a-z0-9-]+)?\/?(?:[?#].*)?$/.test(href);

/** Promotional message in the top banner and under the quote forms. Left out on bag pages. */
export const NO_MOQ_MESSAGE = "No Minimum Order Quantity";

export const moqLabel = (href: string) => (isBagHref(href) ? "Low MOQ" : "No MOQ");
