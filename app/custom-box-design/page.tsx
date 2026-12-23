// "Custom Box Design" (/custom-box-design/): landing page for the free online box designer at editor.packlegacy.com.
// Every feature named here exists in the editor (styles, tools, finishes and materials checked against its live catalog
// on 2026-12-22). Styles: styles/startups.css (.plst) for the shared layout, styles/box-design.css (.plbd) for this page.
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import { CtaBand, InfoShell } from "@/components/info/InfoParts";
import { ArticleToc } from "@/components/info/ArticleTools";
import FaqCards, { type FaqItem } from "@/components/FaqCards";
import quoteSimpleMarkup from "@/components/quote/quoteSimpleMarkup";
import MagneticBoxesScript from "@/components/magnetic/MagneticBoxesScript";
import StudioDemo from "@/components/boxdesign/StudioDemo";
import StyleDieline from "@/components/boxdesign/StyleDieline";
import Reveal from "@/components/boxdesign/Reveal";
import { JsonLd, breadcrumbSchema, faqSchema } from "@/lib/schema";
import "@/styles/magnetic-boxes.css";
import "@/styles/blog.css";
import "@/styles/ai-agents.css";
import "@/styles/startups.css";
import "@/styles/box-design.css";

const PATH = "/custom-box-design/";
const EDITOR = "https://editor.packlegacy.com/";
const SHARE_IMAGE = "/images/magnetic-closure-boxes-2.webp";

export const metadata: Metadata = withSeo(PATH, {
  alternates: { canonical: PATH },
  title: "Custom Box Design: Free Online 3D Box Designer | Pack Legacy",
  description:
    "Design your custom box online for free. Choose from 22 box and bag styles, add your logo and artwork, preview it in 3D, and request a quote from Pack Legacy.",
  openGraph: { images: [SHARE_IMAGE] },
  robots: { index: false, follow: false },
});

const toc = [
  { id: "overview", title: "Key takeaways" },
  { id: "box-styles", title: "Box styles" },
  { id: "how-it-works", title: "How it works" },
  { id: "design-tools", title: "Design tools" },
  { id: "features", title: "Features" },
  { id: "ways-to-design", title: "Ways to design" },
  { id: "design-tips", title: "Design tips" },
  { id: "faqs", title: "Frequently asked questions" },
];

const benefits = [
  { title: "Free to use", text: "No sign-up and no charge to design, save, or download your dieline." },
  { title: "22 box & bag styles", text: "Mailer, folding carton, rigid, food, and bag templates in custom sizes." },
  { title: "Live 3D preview", text: "Rotate your box, open the lid, and see the inside before you order." },
  { title: "No minimum order", text: "Order one custom box or a full run. Bags have their own minimums." },
];

// tpl: the style's template id in the designer, for its flat dieline (components/boxdesign/StyleDieline.tsx).
type Style = { name: string; tpl: string; text: string; img?: string; href?: string };
const groups: { id: string; title: string; text: string; icon: string; styles: Style[] }[] = [
  {
    id: "mailer",
    icon: "mailer-box",
    title: "Mailer boxes",
    text: "Corrugated boxes for e-commerce orders, subscriptions, and PR kits.",
    styles: [
      { name: "Mailer Box", tpl: "mailer-box", text: "A sturdy roll-end box with a tuck-in lid and dust flaps.", img: "/images/printed-corrugated-mailer-box-mailer.webp", href: "/mailer-boxes/" },
      { name: "Mailer Box Without Dust Flaps", tpl: "mailer-box-without-dust-flaps", text: "A cleaner opening with no side flaps under the lid.", img: "/images/corrugated-mailer-box-with-card-mailer.webp", href: "/product/corrugated-mailer-boxes/" },
    ],
  },
  {
    id: "cartons",
    icon: "reverse-tuck-end",
    title: "Folding cartons & retail boxes",
    text: "Paperboard boxes for shelves, display, and everyday retail products.",
    styles: [
      { name: "Reverse Tuck End Box", tpl: "reverse-tuck-end", text: "Tuck flaps on opposite ends for cosmetics and small retail items.", img: "/images/reverse-tuck-end-box-2.webp", href: "/product/reverse-tuck-end-boxes/" },
      { name: "Seal End Box", tpl: "seal-end-box", text: "Glued end flaps for a firm, tamper-evident closure.", img: "/images/cat-folding.webp", href: "/folding-cartons/" },
      { name: "Pillow Box", tpl: "pillow-box", text: "A curved box for gifts, favors, and small accessories.", img: "/images/pillow-box-folding-cartons.webp", href: "/product/pillow-boxes/" },
      { name: "Gable Box", tpl: "gable-box", text: "A carry box with a built-in handle for treats and gifts.", img: "/images/gable-box-folding-cartons.webp", href: "/product/gable-boxes/" },
      { name: "Toy Box", tpl: "toy-box", text: "A retail carton sized around toys and kids' products." },
      { name: "Cigarette Box", tpl: "cigarette-box", text: "A slim flip-top style for pre-rolls and small items.", img: "/images/cbd-cigarette-boxes-cbd.webp", href: "/product/cbd-cigarette-boxes/" },
      { name: "Hang Tab", tpl: "hang-tab", text: "A hanging header so products can be displayed on peg hooks.", img: "/images/cbd-oil-boxes-with-hang-tab-cbd.webp" },
      { name: "Perforated Display Box", tpl: "perforated-display-box", text: "A shipper that tears open along a perforation into a counter display.", img: "/images/custom-perforated-box-display.webp", href: "/product/perforated-boxes/" },
    ],
  },
  {
    id: "rigid",
    icon: "magnetic-closure-box",
    title: "Rigid & gift boxes",
    text: "Thick, wrapped board for premium products, gift sets, and luxury unboxing.",
    styles: [
      { name: "Magnetic Closure Box", tpl: "magnetic-closure-box", text: "A hinged lid that snaps shut with hidden magnets.", img: "/images/magnetic-closure-boxes-2.webp", href: "/product/magnetic-closure-boxes/" },
      { name: "Two-Piece Box", tpl: "two-piece-box", text: "A separate lid and base for a classic lift-off reveal.", img: "/images/custom-two-piece-rigid-box-rigid.webp", href: "/product/two-piece-rigid-boxes/" },
      { name: "Gift Box", tpl: "gift-box", text: "A presentation box for gift sets and seasonal collections.", img: "/images/cat-gift.webp", href: "/gift-boxes/" },
      { name: "Book Style Box", tpl: "book-style-box", text: "Opens like a book cover, with room for print inside the lid.", img: "/images/printed-book-boxes-rigid.webp", href: "/product/book-boxes/" },
      { name: "Drawer Box", tpl: "drawer-box", text: "A tray that slides out of an outer sleeve.", img: "/images/rigid-drawer-box1z-rigid.webp", href: "/product/rigid-drawer-boxes/" },
      { name: "Tray & Sleeve Box", tpl: "tray-sleeve-box", text: "A printed sleeve over an inner tray for a layered look.", img: "/images/custom-sleeve-boxes-retail.webp", href: "/product/tray-sleeve-boxes/" },
    ],
  },
  {
    id: "food",
    icon: "burger-box",
    title: "Food packaging",
    text: "Boxes and trays for restaurants, takeout, and food brands.",
    styles: [
      { name: "Burger Box", tpl: "burger-box", text: "A clamshell box that closes with a locking tab.", img: "/images/custom-burger-boxes-food.webp", href: "/product/burger-boxes/" },
      { name: "French Fry Box", tpl: "french-fry-box", text: "An open-top scoop for fries and snacks.", img: "/images/french-fries.1-food.webp", href: "/product/french-fry-boxes/" },
      { name: "Food Tray", tpl: "food-tray", text: "An open tray for serving and carrying food.", href: "/food-boxes/" },
    ],
  },
  {
    id: "bags",
    icon: "paper-bag",
    title: "Bags & mailers",
    text: "Flexible packaging for retail, food, and shipping. Custom mylar bags start at 500 units and custom paper bags at 100.",
    styles: [
      { name: "Paper Bag", tpl: "paper-bag", text: "A printed shopping bag with handles for retail and events.", img: "/images/custom-kraft-paper-bags.webp", href: "/custom-paper-bags/" },
      { name: "Mylar Bag", tpl: "mylar-bag", text: "A resealable pouch for coffee, snacks, and dry goods.", img: "/images/gloss-die-cut-mylar-bag-mylar.webp", href: "/custom-mylar-bags/" },
      { name: "Poly Mailer", tpl: "poly-mailer", text: "A lightweight, self-sealing bag for shipping soft goods." },
    ],
  },
];

const steps = [
  { title: "Choose a style and size", text: "Pick one of 22 styles, then choose a standard size or enter your own dimensions in millimeters, centimeters, or inches." },
  { title: "Add your design", text: "Upload your logo and artwork, add text and QR codes, set colors, and choose finishes. Design the inside as well as the outside." },
  { title: "Check it in 3D", text: "Rotate the box, zoom in, and watch it fold from a flat dieline to a closed box, so you can check every panel." },
  { title: "Save or request a quote", text: "Save your project to continue later, download your dieline, or send the design to our team for a quote." },
];

const tools = [
  { title: "Style", text: "Switch between 22 box and bag templates." },
  { title: "Size", text: "Standard sizes or custom dimensions, checked against each style's limits." },
  { title: "Upload", text: "Add JPEG, PNG, TIFF, or WebP artwork, then move, resize, or rotate it on any panel." },
  { title: "Text", text: "Choose the font, size, color, alignment, spacing, and rotation." },
  { title: "Colors", text: "Use swatches, a color picker, or HEX, RGB, CMYK, and Pantone references." },
  { title: "QR codes", text: "Link to a website, contact card, email, or phone number, with a scannability check." },
  { title: "Elements", text: "Add shapes, lines, and packaging icons such as fragile, keep dry, and recyclable." },
  { title: "Finishes", text: "Preview lamination, spot UV, foil stamping, embossing, and debossing." },
  { title: "Layers", text: "Show, hide, lock, and reorder every item in your design." },
];

const features = [
  { title: "3D preview", text: "Turn your box 360°, zoom in, and switch between open, closed, and flat views. Finishes like foil and spot UV show how they catch the light." },
  { title: "Dieline guides", text: "Each panel is labeled, with cut, fold, bleed, and safe-area lines that guide your layout. The guides are never printed." },
  { title: "Inside and outside printing", text: "Switch to the inside of the box and use the same tools. The 3D preview opens the lid so you can check your interior design." },
  { title: "Downloads", text: "Download your dieline as an SVG, or save a PDF with a summary, 3D mockups, and full-size outside and inside dielines." },
  { title: "Materials and finishes", text: "Choose from white SBS paperboard, kraft paperboard, white or kraft E-flute corrugated, wrapped rigid greyboard, and black card." },
  { title: "Save and continue", text: "Your draft is saved in your browser as you work. Save your project to get a private link you can return to later." },
];

const ways = [
  { need: "Speed", designer: "Design and preview in minutes", template: "Depends on your design software skills", team: "We prepare a design and proof for you" },
  { need: "What you need", designer: "A web browser and your artwork", template: "Design software such as Illustrator", team: "Your logo, dimensions, and ideas" },
  { need: "3D preview", designer: "Yes, live as you design", template: "No", team: "Digital proof before printing" },
  { need: "Cost", designer: "Free", template: "Free templates", team: "Free design assistance" },
  { need: "Best for", designer: "Trying ideas and sending a ready design", template: "Designers who prefer their own tools", team: "When you'd rather leave the design to us" },
];

const tips = [
  { title: "Measure the product first", text: "Measure your product as it will be packed, including any insert, card, or tissue, and size the box around it." },
  { title: "Keep text inside the safe area", text: "Logos and text near a fold or edge can be cut off. Keep them within the safe-area guides." },
  { title: "Extend backgrounds into the bleed", text: "Run background colors and images past the cut line to the bleed line, so there are no white edges after cutting." },
  { title: "Use high-resolution images", text: "Upload artwork at 300 DPI at its printed size. Low-resolution images can look blurry when printed." },
  { title: "Match your brand colors", text: "Screens show colors differently from print. Use CMYK or Pantone references for brand colors." },
  { title: "Design the inside too", text: "A message or pattern inside the lid adds to the unboxing. Switch to the inside view to design it." },
];

const audiences = [
  { title: "E-commerce brands", text: "Branded mailers for orders, subscriptions, and PR kits.", href: "/mailer-boxes/" },
  { title: "Food businesses", text: "Burger boxes, fry boxes, trays, and bakery packaging.", href: "/food-boxes/" },
  { title: "Cosmetics & skincare", text: "Tuck-end cartons and rigid boxes for beauty products.", href: "/cosmetic-boxes/" },
  { title: "Candle makers", text: "Rigid, two-piece, and window boxes for jars and tins.", href: "/candle-boxes/" },
  { title: "Gift & retail", text: "Gift boxes, pillow boxes, and display packaging.", href: "/gift-boxes/" },
  { title: "Startups", text: "Start with one box and a free design, with no minimum order.", href: "/for-startups/" },
];

const faqs: (FaqItem & { a: string })[] = [
  { q: "Is the online box designer free?", a: "Yes. You can design, preview, save, and download your dieline for free. You only pay if you place an order." },
  { q: "Which box styles can I design online?", a: "You can design 22 styles: mailer boxes, folding cartons such as reverse tuck end and pillow boxes, rigid boxes such as magnetic closure and drawer boxes, food boxes, paper bags, mylar bags, and poly mailers." },
  { q: "Can I use my own box size?", a: "Yes. Choose a standard size or enter custom dimensions in millimeters, centimeters, or inches. The designer checks that the size works for the style you chose." },
  { q: "What file types can I upload?", a: "The designer accepts JPEG, PNG, TIFF, and WebP images. For print quality, upload artwork at 300 DPI at its printed size. If your artwork is a PDF, attach it to the quote form instead." },
  { q: "Can I print on the inside of the box?", a: "Yes. Switch from the outside to the inside view and design it with the same tools. The 3D preview opens the box so you can check the inside." },
  { q: "Can I download my dieline?", a: "Yes. Download your dieline as an SVG, or save a PDF with a summary, 3D mockups, and full-size outside and inside dielines." },
  { q: "Will my design be saved?", a: "Your draft is saved in your browser as you work. Save your project to get a private link so you can come back to it later or on another device." },
  { q: "Does the designer show a price?", a: "No. When your design is ready, request a quote from the designer. Our team reviews your files and sends pricing based on size, material, printing, finishes, and quantity." },
  { q: "Is there a minimum order quantity?", a: "Custom boxes have no minimum order quantity, so you can order a single box. Custom mylar bags start at 500 units and custom paper bags at 100." },
  { q: "How long does production take?", a: "Standard delivery is 8–10 business days in total, including production and shipping, after proof approval and payment. Rush options are available." },
  { q: "Can your team help with my design?", a: "Yes. Our free design assistance can place your logo, prepare your artwork, and send a digital proof for you to approve before printing." },
  { q: "Does the designer work on my phone?", a: "Yes. The designer works on phones, tablets, laptops, and desktops. A larger screen makes detailed layout work easier." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);
const Arrow = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7" /><path d="M8 7h9v9" /></svg>
);

export default function CustomBoxDesignPage() {
  return (
    <InfoShell>
      <JsonLd data={[breadcrumbSchema([{ name: "Custom Box Design", path: PATH }]), faqSchema(faqs, faqs.length)].filter((x): x is Record<string, unknown> => !!x)} path={PATH} />
      <div className="plai plst plbd">
        <section className="st-hero" aria-labelledby="bd-h1">
          <div className="ip-wrap">
            <div className="st-hero-grid">
              <div>
                <p className="bd-eyebrow">Free online box designer</p>
                <h1 id="bd-h1">Design Your <span>Custom Box</span> Online</h1>
                <p className="st-lead">
                  Choose a box style, enter your size, and add your logo, artwork, and text right on the dieline. Check every panel in a live 3D
                  preview, then save your design or send it to our team for a quote. It&apos;s free to use, with no sign-up needed.
                </p>
                <div className="ip-actions">
                  <a className="ip-btn ip-btn-red" href={EDITOR} target="_blank" rel="noopener">Start Designing <Arrow /></a>
                  <a className="ip-btn ip-btn-outline" href="#box-styles">Browse Box Styles</a>
                </div>
              </div>
              <div className="bd-hero-media">
                <StudioDemo />
              </div>
            </div>
            <ul className="st-why bd-why">
              {benefits.map((b) => (
                <li key={b.title}>
                  <span className="st-tick"><Check /></span>
                  <span><strong>{b.title}</strong>{b.text}</span>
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
                  Pack Legacy&apos;s online designer lets you create custom packaging in 22 box and bag styles, in any size, with your own artwork,
                  colors, and finishes. Preview the result in 3D, download your dieline, and request a quote when you&apos;re ready. Custom boxes have
                  no minimum order, and our team offers free design assistance if you&apos;d like help.
                </p>
              </div>
            </section>

            <section id="box-styles" className="afa-sec" aria-labelledby="styles-h">
              <h2 id="styles-h">What are you packaging?</h2>
              <p className="st-intro">Every style opens in the designer in your chosen size. Pick a group to see its styles.</p>
              <ul className="bd-groups">
                {groups.map((g) => (
                  <li key={g.id}><a href={`#style-${g.id}`}><StyleDieline id={g.icon} className="bd-group-art" /><strong>{g.title}</strong><span>{g.styles.length} {g.styles.length === 1 ? "style" : "styles"}</span></a></li>
                ))}
              </ul>

              {groups.map((g) => (
                <div key={g.id} id={`style-${g.id}`} className="bd-group">
                  <div className="bd-group-head">
                    <div>
                      <h3>{g.title}</h3>
                      <p>{g.text}</p>
                    </div>
                    <a className="bd-design-link" href={EDITOR} target="_blank" rel="noopener">Design online <Arrow /></a>
                  </div>
                  <ul className="bd-styles">
                    {g.styles.map((s) => (
                      <li key={s.name}>
                        {/* Hover (or tap) turns the photo into the style's flat dieline. Styles without a photo show the dieline. */}
                        <button type="button" className={`bd-art${s.img ? "" : " bd-art--flat"}`} aria-label={`Show the ${s.name} dieline`}>
                          {s.img && <img className="bd-photo" src={s.img} alt={s.name} width={708} height={616} loading="lazy" />}
                          <StyleDieline id={s.tpl} className="bd-flat" />
                          {s.img && <span className="bd-hint" aria-hidden="true"><span className="bd-hint-mouse">Hover to unfold</span><span className="bd-hint-touch">Tap to unfold</span></span>}
                        </button>
                        <div className="bd-style-body">
                          <h4>{s.name}</h4>
                          <p>{s.text}</p>
                          {s.href && <a className="st-link" href={s.href}>Learn more</a>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <p className="bd-note">
                Need a structure that isn&apos;t listed, such as a custom insert or display? <a href="#quote">Request a quote</a> and our team will
                help you design it.
              </p>
            </section>

            <section id="how-it-works" className="afa-sec" aria-labelledby="how-h">
              <h2 id="how-h">How to design your box in 4 steps</h2>
              <ol className="bd-steps">
                {steps.map((s, i) => (
                  <li key={s.title}>
                    <span className="bd-num">{i + 1}</span>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section id="design-tools" className="afa-sec" aria-labelledby="tools-h">
              <h2 id="tools-h">Everything you need in one design studio</h2>
              <p className="st-intro">The tools sit in one sidebar, so you can move between them without leaving your design.</p>
              <dl className="bd-tools">
                {tools.map((t) => (
                  <div key={t.title}><dt>{t.title}</dt><dd>{t.text}</dd></div>
                ))}
              </dl>
            </section>

            <section id="features" className="afa-sec" aria-labelledby="features-h">
              <h2 id="features-h">Features that help you get it right</h2>
              <ul className="st-ready bd-features">
                {features.map((f) => (
                  <li key={f.title}><h3>{f.title}</h3><p>{f.text}</p></li>
                ))}
              </ul>
            </section>

            <section id="ways-to-design" className="afa-sec" aria-labelledby="ways-h">
              <h2 id="ways-h">Three ways to design your packaging</h2>
              <p className="st-intro">
                Design online, work from a <a href="/free-dieline-templates/">free dieline template</a> in your own software, or let our team design
                it for you. All three are free.
              </p>
              <div className="bd-table-wrap">
                <table className="st-table bd-table">
                  <caption>Ways to design your box</caption>
                  <thead>
                    <tr><th scope="col"></th><th scope="col">Online designer</th><th scope="col">Dieline template</th><th scope="col">Our design team</th></tr>
                  </thead>
                  <tbody>
                    {ways.map((w) => (
                      <tr key={w.need}><th scope="row">{w.need}</th><td>{w.designer}</td><td>{w.template}</td><td>{w.team}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="design-tips" className="afa-sec" aria-labelledby="tips-h">
              <h2 id="tips-h">Tips for a print-ready box design</h2>
              <ol className="bd-tips">
                {tips.map((t) => (
                  <li key={t.title}><h3>{t.title}</h3><p>{t.text}</p></li>
                ))}
              </ol>
              <p className="bd-note">For file setup details, see our <a href="/artwork/">artwork guidelines</a>.</p>
            </section>

            <section className="afa-sec" aria-labelledby="who-h">
              <h2 id="who-h">Who uses the box designer?</h2>
              <ul className="bd-audience">
                {audiences.map((a) => (
                  <li key={a.title}><a href={a.href}><h3>{a.title}</h3><p>{a.text}</p></a></li>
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
            title="Ready to design your custom box?"
            text="Open the free designer and see your box in 3D, or send us your details and our team will design it for you."
            primary={{ label: "Start Designing", href: EDITOR }}
            secondary={{ label: "Get a Quote", href: "#quote" }}
          />
        </div>
      </div>
      <MagneticBoxesScript />
      <Reveal />
    </InfoShell>
  );
}
