// "What Clients Say About Us": scrolling review cards on the homepage, the category pages, /industries/ and /box-by-style/.
// Styles: styles/home.css (.plh). Outside the homepage, wrap it in <div className="plh">.
import { REVIEW_PROFILES, reviewLinkProps } from "@/lib/reviewProfiles";
import "@/styles/home.css";
import ReviewText from "./ReviewText";


// `src` is where the review was posted. Use "trustpilot" only for reviews on https://www.trustpilot.com/review/packlegacy.com,
// with `href` set to that review's own page.
const reviews: { name: string; src: "pl" | "clutch" | "trustpilot"; href?: string; text: string }[] = [
  { name: "Lina Karl", src: "pl", text: "I’ve tried other suppliers, but Pack Legacy always delivers on time. Got my printed boxes arrived on time, and with free shipping, too. Well done!" },
  { name: "Owen Parker", src: "trustpilot", href: "https://www.trustpilot.com/reviews/6b0fc6941bedfd9fa5556193", text: "Really happy with the boxes I received from Pack Legacy. The quality was good and the whole process was pretty smooth. The team was easy to work with and understood exactly what I needed." },
  { name: "Anonymous", src: "clutch", text: "I was looking for reliable packaging for my eCommerce store when I came across PackLegacy. I didn’t know much about the different packaging options, but their experts recommended mailer boxes, which turned out to be a perfect fit for my needs. They also printed my custom artwork, and I received the boxes in the exact size I requested. I am very satisfied with their service and would highly recommend them." },
  { name: "Clarke Wayne", src: "pl", text: "Great experience with PL. The communication was excellent, the service was smooth, and my order was shipped right on time. Highly Recommended!" },
  { name: "Carrie Suda", src: "trustpilot", href: "https://www.trustpilot.com/reviews/6b0fea3e391144525f34de55", text: "I didn't think changing the packaging would make such a difference but my products look so much better in these boxes. Glad I went with Pack Legacy it's nice to finally have packaging I'm happy as packaging with as the product itself..." },
  { name: "Johnson Ron", src: "trustpilot", href: "https://www.trustpilot.com/reviews/6aba6565e2645ab44be484c5", text: "I received my magnetic closure boxes from pack legacy, and they looked exactly as a expected, with amazing quality. …" },
  { name: "Olivia", src: "trustpilot", href: "https://www.trustpilot.com/reviews/6a44e83e9a6dcd24d267ec75", text: "Excellent service from PL. excellent communication and timely shipped" },
];

const Stars = () => <span className="h-stars" role="img" aria-label="5 out of 5 stars">★★★★★</span>;

const ArrowUpRight = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7" />
    <path d="M8 7h9v9" />
  </svg>
);

export default function ReviewsSection() {
  return (
    <section className="h-wrap h-section h-reviews" id="reviews" aria-labelledby="h-reviews-title">
      <div className="h-reviews-head">
        <div>
          <h2 id="h-reviews-title">What Clients Say About Us</h2>
          <p>Real feedback from clients who have experienced our services first hand.</p>
        </div>
        <div className="h-review-logos">
          <a {...reviewLinkProps("clutch")}><img src={"/images/r-clutch.webp"} alt="Pack Legacy reviews on Clutch" width={107} height={37} loading="lazy" /></a>
          <a {...reviewLinkProps("bark")}><img src={"/images/r-bark.webp"} alt="Pack Legacy reviews on Bark" width={112} height={39} loading="lazy" /></a>
          <a {...reviewLinkProps("trustpilot")}><img src={"/images/r-trustpilot.png"} alt="Pack Legacy reviews on Trustpilot" width={88} height={41} loading="lazy" /></a>
        </div>
      </div>
      {/* Reviews scroll slowly from right to left and pause on hover. The list is drawn twice for a seamless loop;
          the copy is hidden from screen readers. */}
      <div className="h-review-marquee" style={{ "--review-count": reviews.length } as React.CSSProperties}>
      <div className="h-review-track">
      {[0, 1].map((copy) => (
      <ul className="h-review-grid" key={copy} aria-hidden={copy === 1 || undefined} inert={copy === 1 || undefined}>
        {reviews.map((r) => (
          <li key={r.name}>
            <figure className="h-review">
              <div className="h-review-top">
                <Stars />
                {r.src === "clutch" ? (
                  <a {...reviewLinkProps("clutch")}><img src={"/images/r-clutch.webp"} alt="Read this review on Clutch" width={107} height={37} loading="lazy" /></a>
                ) : r.src === "trustpilot" ? (
                  <a {...reviewLinkProps("trustpilot")} href={r.href || REVIEW_PROFILES.trustpilot}><img src={"/images/r-trustpilot.png"} alt="Read this review on Trustpilot" width={88} height={41} loading="lazy" /></a>
                ) : (
                  <img className="h-review-mark" src="/images/pack-legacy-logo-compact.svg" alt="Pack Legacy review" width={138} height={28} loading="lazy" />
                )}
              </div>
              <ReviewText text={r.text} inert={copy === 1} />
              <figcaption>{r.name}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
      ))}
      </div>
      </div>
      <a className="h-link h-link-center" href="/reviews/">
        View all reviews <ArrowUpRight />
      </a>
    </section>
  );
}
