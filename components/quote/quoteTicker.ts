// Messages that scroll right to left under the "Submit" button on every quote form.
// The list is repeated (extra copies hidden from screen readers) so the loop is seamless. The number of copies must be
// even, and half of them together must be wider than the form, or a gap shows.
// Styles: .quote-ticker in app/globals.css (shared by the product/category panel and the home form).
import { NO_MOQ_MESSAGE } from "@/lib/moq";

const messages = ["Friendly Customer Support", "Easy Online Payment", NO_MOQ_MESSAGE];

const set = (messages: string[], hidden: boolean) =>
  `<ul class="quote-ticker-set"${hidden ? ' aria-hidden="true"' : ""}>` +
  messages.map((m) => `<li><span class="quote-ticker-dot" aria-hidden="true"></span>${m}</li>`).join("") +
  `</ul>`;

const ticker = (messages: string[], copies = 2) =>
  `<div class="quote-ticker" role="region" aria-label="Why order with Pack Legacy"><div class="quote-ticker-track">${set(messages, false)}${set(messages, true).repeat(copies - 1)}</div></div>`;

const quoteTickerMarkup = ticker(messages);
/** For bag pages, which have a minimum order. */
export const bagTickerMarkup = ticker(messages.filter((m) => m !== NO_MOQ_MESSAGE), 4);

export default quoteTickerMarkup;
