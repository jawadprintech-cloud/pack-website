// "Access Pack Legacy's Packaging Tools With Our Chrome Extension" banner, shown under the tool grid on /tools/ (owner's design and copy).
// Styles: public/toolkit/toolkit.css (.chromeExt).

/** Where "Add to Chrome" goes: the Chrome Web Store listing (opens in a new tab). */
export const CHROME_STORE_URL = "https://chromewebstore.google.com/detail/aaadcocffhohhlhbedjmidefnmkodbao?utm_source=item-share-cb";
/** Where "Learn More" goes. */
const LEARN_MORE_URL = "/integrations/#chrome";

const isExternal = /^https?:\/\//.test(CHROME_STORE_URL);
const chevron = `<svg viewBox="0 0 24 24" aria-hidden="true" class="icon" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>`;
const chromeMark = `<svg viewBox="0 0 48 48" aria-hidden="true" class="chromeMark"><circle cx="24" cy="24" r="22" fill="#fff"/><path d="M24 4a20 20 0 0 1 17.3 10H24a10 10 0 0 0-8.7 5L6.7 14A20 20 0 0 1 24 4Z" fill="#db4437"/><path d="M41.3 14A20 20 0 0 1 26 43.9L34.7 29A10 10 0 0 0 34 19.1Z" fill="#ffcd40"/><path d="M26 43.9A20 20 0 0 1 6.7 14l8.6 15a10 10 0 0 0 10.7 5 10 10 0 0 0 8.7-5Z" fill="#0f9d58"/><circle cx="24" cy="24" r="8.2" fill="#4285f4" stroke="#fff" stroke-width="2.4"/></svg>`;

const chromeExtension =
  `<section class="chromeExt" aria-labelledby="chrome-ext-heading">` +
  `<div class="chromeExtArt"><div class="chromeExtFloat"><img src="/images/pack-legacy-chrome-extension.webp" alt="Pack Legacy Packaging Tools Chrome extension in the Chrome Web Store" width="929" height="694" loading="lazy" decoding="async"></div></div>` +
  `<div class="chromeExtCopy">` +
  `<h2 id="chrome-ext-heading">Access Pack Legacy’s Packaging Tools With Our Chrome Extension</h2>` +
  `<span class="chromeExtRule" aria-hidden="true"></span>` +
  `<p>Pack Legacy’s nine free packaging tools are also available as a Chrome extension, letting you run packaging calculations directly in your browser.</p>` +
  `<p>From finding the right box size and calculating dimensional weight to planning shipment loads and generating barcodes, the extension helps you make informed packaging decisions without switching between multiple websites.</p>` +
  `<p>This extension makes packaging calculations more accessible and convenient for business owners, packaging designers, and shipping professionals.</p>` +
  `<div class="chromeExtActions">` +
  `<a class="chromeExtAdd" href="${CHROME_STORE_URL}"${isExternal ? ` target="_blank" rel="noopener"` : ""}>${chromeMark}Add to Chrome – It’s Free${chevron}</a>` +
  `<a class="chromeExtMore" href="${LEARN_MORE_URL}">Learn More<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap"> about the Chrome extension</span>${chevron}</a>` +
  `</div></div></section>`;

export default chromeExtension;
