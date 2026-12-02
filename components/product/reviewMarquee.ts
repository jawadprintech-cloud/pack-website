// "Good packaging. Happy customers." reviews on product pages, as a slow right-to-left carousel.
// The list is rendered twice (second copy aria-hidden) so the CSS loop is seamless. Styles: styles/magnetic-boxes.css.
const reviews: [string, string][] = [
  ["Clarke Wayne", "…my order was shipped right on time."],
  ["Owen Parker", "Really happy with the boxes I received from Pack Legacy. The quality was good and the whole process was pretty smooth. The team was easy to work with and understood exactly what I needed."],
  ["Carrie Suda", "I didn't think changing the packaging would make such a difference but my products look so much better in these boxes."],
  ["Olivia", "Excellent service from PL. Excellent communication and timely shipped."],
];

const card = ([who, text]: [string, string]) =>
  `<div class="quote-card"><div class="review-top"><span class="quote-mark">“</span><span>★★★★★</span></div><blockquote>${text}</blockquote><span class="review-name">${who}</span></div>`;

const set = reviews.map(card).join("");

const reviewMarqueeMarkup =
  `<div class="review-marquee" role="region" aria-label="Customer reviews"><div class="review-track">` +
  `<div class="review-set">${set}</div><div class="review-set" aria-hidden="true">${set}</div>` +
  `</div></div>`;

export default reviewMarqueeMarkup;
