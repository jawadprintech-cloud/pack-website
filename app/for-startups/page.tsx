// "Custom Packaging for Startups & Small Businesses" (/for-startups/), built from the supplied design and PDF.
// "Which box fits your launch?" and "What to have ready for your quote" are in the design only; their text is copied from it.
// Styles: styles/startups.css (.plst) on top of styles/ai-agents.css (.plai), which gives the side menu and quote-form layout.
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import { CtaBand, InfoShell } from "@/components/info/InfoParts";
import { ArticleToc } from "@/components/info/ArticleTools";
import FaqCards, { type FaqItem } from "@/components/FaqCards";
import quoteSimpleMarkup from "@/components/quote/quoteSimpleMarkup";
import MagneticBoxesScript from "@/components/magnetic/MagneticBoxesScript";
import { JsonLd, breadcrumbSchema, faqSchema } from "@/lib/schema";
import "@/styles/magnetic-boxes.css";
import "@/styles/blog.css";
import "@/styles/ai-agents.css";
import "@/styles/startups.css";

const PATH = "/for-startups/";
const HERO = "/images/custom-packaging-startups-small-businesses.webp";

export const metadata: Metadata = withSeo(PATH, {
  alternates: { canonical: PATH },
  title: "Custom Packaging For Startups",
  description:
    "Order custom packaging for startups and small businesses from Pack Legacy. Get custom boxes with your logo, no minimum order, and free design support.",
  openGraph: { images: [HERO] },
});

const toc = [
  { id: "overview", title: "Key takeaways" },
  { id: "packaging-options", title: "Packaging options" },
  { id: "choosing-a-box", title: "Choosing a box" },
  { id: "quote-checklist", title: "Quote checklist" },
  { id: "faqs", title: "Frequently asked questions" },
];

const reasons = [
  { title: "No minimum order quantity", text: "Order one custom box to check the fit and print, or get the exact number you need for your first launch." },
  { title: "Free design support", text: "Send us your logo and product dimensions. We'll help you choose a box style and prepare your artwork." },
  { title: "Digital proof before printing", text: "See where your logo, colors, and product details will appear, and approve the design before production." },
];

// Photos: the owner's own (PR, apparel, mailer); the rigid card uses the site's rigid boxes photo.
const picks = [
  {
    title: "PR & launch boxes",
    text: "Put your product in the hands of buyers, press, and creators. A custom PR box gives each sample its own place and leaves room for a launch note under the lid.",
    points: ["Branded mailers, rigid boxes, and magnetic-close styles", "Fitted foam or cardboard inserts for multi-product kits", "Order one sample before your launch run"],
    link: { label: "Explore PR boxes", href: "/product/pr-boxes/" },
    img: "/images/startup-pr-launch-box.webp",
    alt: "Custom magnetic closure PR box with a candle, soap and serum set in crinkle paper",
  },
  {
    title: "Apparel & merch boxes",
    text: "Give your first hoodie drop or founder welcome kit its own packaging. Size the box around the folded garment, print your logo on the lid, and add a message inside.",
    points: ["Custom sizes for tees, hoodies, and apparel sets", "Inside and outside printing", "No minimum order for limited drops"],
    link: { label: "Explore apparel boxes", href: "/apparel-boxes/" },
    img: "/images/startup-apparel-shirt-box.webp",
    alt: "Navy custom drawer box with a gold foil logo holding a folded shirt",
  },
  {
    title: "Custom rigid boxes",
    text: "Give your first collection a gift-ready presentation. Choose a lift-off lid for a fragrance set or a magnetic closure that opens to reveal your products side by side.",
    points: ["Two-piece, drawer, and magnetic-close styles", "Custom inserts to hold each product in place", "Foil stamping or embossing for your logo"],
    link: { label: "Explore rigid boxes", href: "/rigid-boxes/" },
    img: "/images/cat-rigid.webp",
    alt: "Custom rigid boxes in two-piece, magnetic and drawer styles",
  },
  {
    title: "Branded mailer boxes",
    text: "Send buyer samples and first orders in a mailer printed with your brand. Keep the logo on the outside and use the inside lid for a product introduction or thank-you note.",
    points: ["Corrugated mailers in custom sizes", "Optional dividers for orders with multiple items", "Start with one box to test the fit"],
    link: { label: "Explore mailer boxes", href: "/mailer-boxes/" },
    img: "/images/startup-branded-mailer-box.webp",
    alt: "Printed mailer box with a message inside the lid and a skincare set",
  },
];

const byUse = [
  { use: "Buyer samples or first shipments", consider: "A branded corrugated mailer" },
  { use: "A product for the retail shelf", consider: "A printed folding carton" },
  { use: "A gift set or press kit", consider: "A rigid box with a fitted insert" },
];

const ready = [
  { title: "Product dimensions", text: "Measure the product as it will be packed. Allow room for any inserts or cards you plan to include." },
  { title: "Logo or artwork", text: "Send what you have. The design team can help place your logo and prepare a digital proof." },
  { title: "Estimated quantity", text: "Share your planned order size. If you’re considering two quantities, request pricing for both." },
  { title: "Packing deadline", text: "Share the date you need to start packing so the team can confirm the schedule." },
];

const faqs: (FaqItem & { a: string })[] = [
  { q: "Can I order just one custom box?", a: "Yes. Pack Legacy has no minimum order quantity. You can order one box for a buyer meeting or a small batch for your first launch." },
  { q: "What if I only have a logo?", a: "Send us your logo and product dimensions. Our free design support includes help choosing a box style and placing your artwork on the box template." },
  { q: "Which box should I choose for my first launch?", a: "A printed mailer works well for sending samples to buyers. For a product sold on a shelf, consider a folding carton. A rigid box with a fitted insert is a good choice for a gift set or press kit." },
  { q: "Can I check the design and fit before placing a larger order?", a: "Yes. You'll receive a digital proof to check the artwork before printing. To test the fit, order a physical sample and pack it with your product, insert, and any cards you plan to include." },
  { q: "How much will my first packaging order cost?", a: "Pricing depends on box size, material, printing, finishes, and quantity. If you're choosing between 25 and 100 boxes, ask for both quantities in your quote so you can compare the total cost and price per box." },
  { q: "How far ahead of my launch should I order?", a: "Use the date you need to start packing as your deadline. Share that date when requesting a quote so we can confirm the schedule for design approval, production, and delivery." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

export default function StartupsPage() {
  return (
    <InfoShell>
      <JsonLd data={[breadcrumbSchema([{ name: "Custom Packaging for Startups & Small Businesses", path: PATH }]), faqSchema(faqs, faqs.length)].filter((x): x is Record<string, unknown> => !!x)} path={PATH} />
      <div className="plai plst">
        <section className="st-hero" aria-labelledby="st-h1">
          <div className="ip-wrap">
            <div className="st-hero-grid">
              <div>
                <h1 id="st-h1">Custom Packaging for <span>Startups</span> &amp; Small Businesses</h1>
                <p className="st-lead">
                  Launching your first product? Start with one custom box. At Pack Legacy, you can choose a box that fits your product, add your
                  branding, and test a sample before deciding how many to order for launch. There&apos;s no minimum order quantity, and if all you
                  have is a logo, our design team can help you prepare the artwork.
                </p>
                <div className="ip-actions">
                  <a className="ip-btn ip-btn-red" href="#quote">Get a Quote</a>
                  <a className="ip-btn ip-btn-outline" href="/box-by-style/">Explore Box Styles</a>
                </div>
              </div>
              <div className="st-hero-media">
                <img src={HERO} alt="Custom printed boxes, bags and pouches for skincare, wellness and food brands" width={556} height={438} fetchPriority="high" />
              </div>
            </div>
            <h2 className="st-why-title">Why Startups Choose Pack Legacy</h2>
            <ul className="st-why">
              {reasons.map((r) => (
                <li key={r.title}>
                  <span className="st-tick"><Check /></span>
                  <span><strong>{r.title}</strong>{r.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="ip-wrap afa-layout">
          <aside className="afa-left" aria-label="Page navigation">
            <div className="afa-sticky"><ArticleToc items={toc} label="On this page" /></div>
          </aside>

          <div className="afa-main">
            <section id="overview" className="afa-sec" aria-labelledby="overview-h">
              <div className="st-takeaway">
                <h2 id="overview-h">Key takeaways</h2>
                <p>
                  Send us your product dimensions, the quantity you have in mind, and your launch date. We&apos;ll help you choose a box style and
                  provide a digital proof to review before printing.
                </p>
              </div>
            </section>

            <section id="packaging-options" className="afa-sec" aria-labelledby="picks-h">
              <h2 id="picks-h">Four Packaging Picks for Your First Launch</h2>
              <p className="st-intro">
                A printed carton for your product, a luxurious rigid box, a branded mailer box for buyer samples, and a PR box for launch day. Start
                with the one you need now. Keep the same colors and artwork as you add the rest.
              </p>
              <ul className="st-picks">
                {picks.map((c) => (
                  <li key={c.title}>
                    <img src={c.img} alt={c.alt} width={708} height={616} loading="lazy" />
                    <div className="st-pick-body">
                      <h3>{c.title}</h3>
                      <p>{c.text}</p>
                      <ul>
                        {c.points.map((pt) => <li key={pt}>{pt}</li>)}
                      </ul>
                      <a className="st-link" href={c.link.href}>{c.link.label}</a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section id="choosing-a-box" className="afa-sec" aria-labelledby="choose-h">
              <h2 id="choose-h">Which box fits your launch?</h2>
              <p className="st-intro">
                Think about where the box will go and how it will be opened. Start with the style that suits your first order, then use the same
                colors and artwork as you add more packaging.
              </p>
              <table className="st-table">
                <caption>Box styles by use</caption>
                <thead>
                  <tr><th scope="col">If you’re packaging</th><th scope="col">Consider</th></tr>
                </thead>
                <tbody>
                  {byUse.map((r) => (
                    <tr key={r.use}><th scope="row">{r.use}</th><td>{r.consider}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="quote-checklist" className="afa-sec" aria-labelledby="ready-h">
              <h2 id="ready-h">What to have ready for your quote</h2>
              <ul className="st-ready">
                {ready.map((r) => (
                  <li key={r.title}><h3>{r.title}</h3><p>{r.text}</p></li>
                ))}
              </ul>
            </section>
          </div>

          <div className="plmb afa-quote" id="quote" tabIndex={-1} dangerouslySetInnerHTML={{ __html: quoteMarkup }} suppressHydrationWarning />
        </div>

        <div className="ip-wrap afa-after">
          <section id="faqs" className="afa-sec afa-faqs" aria-labelledby="faqs-h">
            <h2 id="faqs-h">Frequently <em>Asked</em> Questions</h2>
            <FaqCards items={faqs} max={faqs.length} />
          </section>
        </div>

        <div className="st-cta">
          <CtaBand
            title="Get your first box ready for launch"
            text="Share your packaging details for a quote, or explore sample kits to see materials and finishes in person."
            primary={{ label: "Get a Quote", href: "#quote" }}
            secondary={{ label: "Explore Sample Kits", href: "/sample-kits/" }}
          />
        </div>
      </div>
      <MagneticBoxesScript />
    </InfoShell>
  );
}
