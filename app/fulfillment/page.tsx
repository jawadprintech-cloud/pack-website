// "Custom Packaging Fulfillment & 3PL" (/fulfillment/), built from the supplied design and PDF.
// Delivery times follow the site policy (8–10 business days in total, including production and shipping, after proof
// approval and payment); the owner chose this over the PDF's "8–12 + 2–3 days" on 2026-12-02.
// Styles: styles/fulfillment.css (.plful) on top of styles/mcp-server.css (.plmcp) and styles/ai-agents.css (.plai),
// which give the hero, stats, side menu and quote-form layout.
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
import "@/styles/mcp-server.css";
import "@/styles/fulfillment.css";

const PATH = "/fulfillment/";

export const metadata: Metadata = withSeo(PATH, {
  alternates: { canonical: PATH },
  title: "Custom Packaging Fulfillment & 3PL | Pack Legacy",
  description:
    "Custom printed boxes, mailers and inserts for fulfillment and 3PL projects. No minimum order, free design support and a digital proof before printing.",
  openGraph: { images: ["/images/custom-packaging-fulfillment-kit.webp"] },
});

const toc = [
  { id: "overview", title: "Overview" },
  { id: "what-is-fulfillment", title: "What is fulfillment?" },
  { id: "packing-shipping", title: "Packing & shipping" },
  { id: "fulfillment-services", title: "Fulfillment services" },
  { id: "multi-address", title: "Multi-address example" },
  { id: "print-to-dispatch", title: "Print to dispatch" },
  { id: "programs", title: "Programs & use cases" },
  { id: "costs", title: "Packaging costs" },
  { id: "easier-packing", title: "Design for easier packing" },
  { id: "checklist", title: "Production checklist" },
  { id: "faqs", title: "FAQs" },
  { id: "get-a-quote", title: "Get a quote" },
];

const ico = (d: React.ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

const stats = [
  { n: "1 box", label: "Minimum order", icon: ico(<rect x="4" y="4" width="16" height="16" rx="2" />) },
  { n: "Free", label: "Design support", icon: ico(<path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />) },
  { n: "Digital proof", label: "Review before printing", icon: ico(<path d="M20 6 9 17l-5-5" />) },
  { n: "8–10 business days", label: "Standard delivery after approval", icon: ico(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>) },
];

const services = [
  { service: "Receiving and storage", handles: "Receives boxes and kit components and holds them until needed", consider: "How much space the packaging takes up and how staff will identify each version" },
  { service: "Kitting and assembly", handles: "Combines products, inserts, cards, and other components into finished kits", consider: "How the insert folds, where each item sits, and what the recipient sees first" },
  { service: "Pick and pack", handles: "Selects the correct products or kit version for each order", consider: "Whether similar-looking versions need a printed code or another identifying mark" },
  { service: "Shipping to recipients", handles: "Applies labels and dispatches bulk cartons or individual parcels", consider: "Where the shipping label goes and whether the presentation box needs an outer shipper" },
  { service: "Returns handling", handles: "Receives and processes returned items under your agreed service terms", consider: "Whether the customer needs to reopen, repack, and reseal the original box" },
];

const steps = [
  { title: "Share the kit specifications", text: "Send the measurements and weight of each product, the number of finished kits, and a photo or sketch of the intended arrangement. Flag any variations, such as a different insert card for each region." },
  { title: "Choose the box and insert", text: "A printed mailer may suit a sample program. A rigid presentation box with a separate corrugated shipper may suit a client gift. Choose the combination that fits the contents, delivery method, and presentation you want." },
  { title: "Review the artwork and test the fit", text: "Check logo orientation, text, fold lines, and panel placement on the digital proof. For a new kit, have the person who will pack it assemble a physical sample using the actual products." },
  { title: "Approve production", text: "Pack Legacy lists standard delivery at 8–10 business days in total, including production and shipping. Confirm the schedule for your chosen materials, finishes, and quantity, especially when the boxes must reach a warehouse by a fixed receiving date." },
  { title: "Assemble and release the kits", text: "Once the packaging and all components arrive, your team or 3PL packs the kits against the approved layout. Finished units can then be allocated to individual addresses, bulk destinations, or scheduled releases." },
];

const programs = [
  { title: "Product samples and sales kits", text: "Give representatives or retail buyers a consistent way to receive, identify, and present samples. If the kit contains several similar items, printed names beneath the insert openings can help recipients match each sample to the guide." },
  { title: "Corporate gifts and employee welcome kits", text: "Build the layout around the items employees or clients will actually receive. A notebook, pen, and mug need different levels of support. The mug handle, in particular, needs clearance when the lid closes." },
  { title: "Events and conferences", text: "Plan attendee packs, speaker gifts, and sponsor kits around the venue’s receiving arrangements. If several kit versions travel in the same shipment, make each version easy for event staff to identify before opening it." },
  { title: "Subscription and recurring kits", text: "When the contents change each cycle, a common printed mailer with an edition-specific card or removable divider can give the packing team more flexibility. Check the smallest and largest planned combinations before settling on one box size." },
  { title: "PR launches, craft kits, and promotional campaigns", text: "Plan the opening sequence around what the recipient needs to do first. A launch kit might reveal the product immediately. A craft kit may work better with instructions on top and smaller parts grouped beneath them." },
  { title: "3PL providers and agencies", text: "If you manage kits for several clients, send Pack Legacy the packing requirements alongside the brand artwork. Details such as label position, storage limits, and the sequence packers use to load items can influence the box structure before the dieline is approved." },
];

const checklist = [
  { title: "Confirm the box structure and fit", text: "Measure each product as it will be packed, including any protective wrap. For a multi-item kit, share a photo of the intended arrangement and identify anything that needs a divider or fitted insert. Let us know whether the finished box will ship on its own or inside an outer carton." },
  { title: "Choose the material and finish", text: "Match the material to the product weight and how the box will be handled. Corrugated board is a practical choice for a shipping mailer, while rigid board suits a gift box that travels inside a protective carton. Include your preferred finishes, such as matte lamination, foil stamping, or embossing, so they can be included in the quote." },
  { title: "Prepare artwork and review the proof", text: "Send your logo, print files, brand colors, and any barcodes or required product information. On the digital proof, check panel orientation, text placement, and the position of artwork near folds. If your 3PL applies a shipping label, reserve a clear area so the label won’t cover your branding or opening instructions." },
  { title: "Confirm quantity and delivery dates", text: "Share the number of boxes you need, the delivery address, and the date your packing team needs them in hand. For an event or launch, include the final arrival date as well. This allows time for production, delivery to the warehouse, kit assembly, and shipping to recipients." },
];

const faqs: (FaqItem & { a: string })[] = [
  { q: "Can Pack Legacy print my packaging, and who ships the finished kits to my customers?", a: "Pack Legacy prints the boxes and inserts for your project. Your packing team or 3PL fills the boxes, applies recipient labels, and dispatches the finished kits. Include the packing facility’s delivery details when requesting your packaging quote." },
  { q: "Where should my printed packaging be delivered?", a: "Use the address where your kits will be assembled. This may be your own facility or your 3PL’s receiving warehouse. Ask the receiving team for its delivery hours, carton-label requirements, and any purchase order or reference number that must appear on the shipment." },
  { q: "What is the difference between fulfillment and 3PL?", a: "Fulfillment is the work of preparing and delivering an order. It includes storing products, selecting items, packing boxes, and dispatching shipments. A 3PL is an outside company you hire to manage some or all of that work." },
  { q: "How is custom packaging fulfillment priced?", a: "Pack Legacy quotes the printed packaging based on box size, material, quantity, print coverage, inserts, and finishes. Your 3PL quotes its services separately, including storage, kit assembly, pick-and-pack labor, and outbound shipping. Give both teams the same kit specifications and quantities to estimate the total project cost." },
  { q: "How long does custom packaging production take?", a: "Pack Legacy’s standard delivery time is 8–10 business days in total, including production and shipping, after proof approval and payment. If you have a fixed launch date, confirm the schedule for your specific order and allow additional time for your fulfillment team to assemble and dispatch the kits." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

export default function FulfillmentPage() {
  return (
    <InfoShell>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" precedence="default" />
      <JsonLd data={[breadcrumbSchema([{ name: "Custom Packaging Fulfillment & 3PL", path: PATH }]), faqSchema(faqs, faqs.length)].filter((x): x is Record<string, unknown> => !!x)} path={PATH} />
      <div className="plai plmcp plful">
        <section className="mcp-hero ful-hero" aria-labelledby="ful-h1">
          <div className="ip-wrap ful-hero-grid">
            <div>
              <h1 id="ful-h1">Custom Packaging Fulfillment &amp; 3PL</h1>
              <p className="mcp-lead">
                Choose your packaging materials, review your artwork, and approve a digital proof before Pack Legacy prints the packaging for your
                fulfillment or 3PL project.
              </p>
              <div className="ip-actions">
                <a className="ip-btn ip-btn-red" href="#quote">Request a custom quote</a>
                <a className="ip-btn ip-btn-outline" href="#fulfillment-services">Explore fulfillment services</a>
              </div>
              <ul className="ful-perks">
                <li><Check /> Starting From $0.42</li>
                <li><Check /> No minimum order</li>
                <li><Check /> Free design support</li>
              </ul>
            </div>
            <div className="ful-hero-media">
              <img src="/images/custom-packaging-fulfillment-kit.webp" alt="Custom printed mailer boxes, product boxes and a tall carton in different brand designs" width={1000} height={750} fetchPriority="high" />
            </div>
          </div>
          <ul className="ip-wrap ful-stats">
            {stats.map((s) => (
              <li key={s.n}>
                <span>{s.icon}</span>
                <span><strong>{s.n}</strong><small>{s.label}</small></span>
              </li>
            ))}
          </ul>
        </section>

        <div className="ip-wrap afa-layout">
          <aside className="afa-left" aria-label="Page navigation">
            <div className="afa-sticky"><ArticleToc items={toc} label="On this page" /></div>
          </aside>

          <div className="afa-main">
            <section id="overview" className="afa-sec" aria-labelledby="overview-h">
              <div className="ful-takeaway">
                <h2 id="overview-h">Key Takeaways</h2>
                <p>
                  Pack Legacy creates custom printed boxes, mailers, and inserts for fulfillment and third-party logistics (3PL) projects. Share your
                  product dimensions, kit contents, order quantity, and packing requirements so our team can recommend a box style and materials that
                  fit your products. We’ll help you prepare the dieline, position your artwork, and review a digital proof before printing.
                </p>
                <p>
                  With no minimum order quantity, you can start with one box to check how each item fits and how the finished kit opens. Standard
                  delivery typically takes 8–10 business days in total, including production and shipping, after proof approval and payment. Once the
                  packaging arrives, your fulfillment team or 3PL partner handles inventory storage, kit assembly, packing, and shipping to individual
                  recipients or bulk delivery to a single designated location.
                </p>
                <p>
                  We work from your product dimensions, artwork, and packing requirements to create packaging your team or third-party logistics (3PL)
                  partner can use. With free design support, a digital proof before printing, and no minimum order quantity, you can test a single box
                  on the packing table before committing to the full run.
                </p>
                <a className="ful-link" href="#quote">Request a Custom Packaging Quote</a>
              </div>
            </section>

            <section id="what-is-fulfillment" className="afa-sec" aria-labelledby="what-h">
              <h2 id="what-h">What Is Custom Packaging Fulfillment?</h2>
              <div className="mcp-text">
                <p>
                  Fulfillment is the work of getting the right items into the right package and delivering that package to its recipient. It can
                  involve receiving inventory, storing components, assembling kits, picking items for individual orders, packing cartons, and handing
                  shipments to a carrier. A 3PL is an outside provider that manages some or all of those tasks for you.
                </p>
                <p>
                  Pack Legacy handles the packaging side of that process. For a sample kit containing two bottles and a product guide, for example, we
                  use the bottle dimensions, the guide’s folded size, and your preferred arrangement to plan the box and insert. Your packing team then
                  has a defined place for each component and a repeatable way to assemble the kit.
                </p>
              </div>
            </section>

            <section id="packing-shipping" className="afa-sec" aria-labelledby="where-h">
              <h2 id="where-h">Where Will My Packaging Be Packed and Shipped?</h2>
              <div className="mcp-text">
                <p>
                  You can assemble your kits at your own facility or at the warehouse you appoint. When requesting your packaging quote, identify where
                  the empty boxes need to arrive, who will receive them, and when assembly begins. If your 3PL has carton-labeling or receiving
                  instructions, share those before production.
                </p>
                <p>
                  The final destination matters, too. A presentation box handed to a guest can travel to the venue in a larger carton with other kits.
                  The same box mailed to one guest may need its own protective shipper and a clear panel for the carrier label. Tell us how each kit
                  will travel so those requirements are reflected in the design.
                </p>
              </div>
            </section>

            <section id="fulfillment-services" className="afa-sec" aria-labelledby="services-h">
              <h2 id="services-h">How Does Packaging Fit Into Each Fulfillment Service?</h2>
              <div className="ful-table-wrap">
                <table className="ful-table">
                  <thead>
                    <tr><th scope="col">Fulfillment service</th><th scope="col">What your team or 3PL handles</th><th scope="col">What to consider when ordering packaging</th></tr>
                  </thead>
                  <tbody>
                    {services.map((s) => (
                      <tr key={s.service}>
                        <th scope="row">{s.service}</th>
                        <td data-label="What your team or 3PL handles">{s.handles}</td>
                        <td data-label="What to consider when ordering packaging">{s.consider}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="multi-address" className="afa-sec" aria-labelledby="multi-h">
              <h2 id="multi-h">What Does a Multi-Address Kit Project Look Like?</h2>
              <div className="mcp-text">
                <p>
                  Suppose you’re sending a product launch kit to 70 buyers. Every buyer receives the same two samples and printed guide, but each kit
                  includes a letter addressed to that recipient. Pack Legacy can produce one branded mailer design with an insert that holds both
                  samples and leaves room for the letter.
                </p>
                <p>
                  Your fulfillment partner receives the packaging and products, assembles each kit, matches the letter to the shipping label, and
                  dispatches the parcels to 70 addresses. One useful design choice is to place the personalized letter on top. The packer can verify the
                  name immediately before closing the lid, and the buyer sees the letter first when opening the box.
                </p>
              </div>
            </section>

            <section id="print-to-dispatch" className="afa-sec" aria-labelledby="process-h">
              <h2 id="process-h">How Does the Process Work From Print to Dispatch?</h2>
              <ol className="ful-steps">
                {steps.map((s) => (
                  <li key={s.title}>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section id="programs" className="afa-sec" aria-labelledby="programs-h">
              <h2 id="programs-h">Which Programs Use Custom Fulfillment Packaging?</h2>
              <ul className="ful-cards">
                {programs.map((c) => (
                  <li key={c.title}><h3>{c.title}</h3><p>{c.text}</p></li>
                ))}
              </ul>
            </section>

            <section id="costs" className="afa-sec" aria-labelledby="costs-h">
              <h2 id="costs-h">What Affects Packaging and Fulfillment Costs?</h2>
              <div className="mcp-text">
                <p>
                  Pack Legacy quotes printed packaging according to box dimensions, style, material, quantity, print coverage, and finishes. Include any
                  inserts, dividers, or outer shippers in the request so the estimate covers everything needed for one complete kit.
                </p>
                <p>
                  Your fulfillment provider can then price receiving, storage, assembly, pick-and-pack labor, and outbound shipping against the same
                  specifications. For example, 200 identical kits sent to one conference may use the same printed packaging as 200 individually mailed
                  kits. The second project also requires individual labels, parcel preparation, and postage for each destination. Sharing the
                  destination breakdown helps both quotes reflect the project you intend to run.
                </p>
              </div>
            </section>

            <section id="easier-packing" className="afa-sec" aria-labelledby="easier-h">
              <h2 id="easier-h">How Can Box Design Make Kits Easier to Pack?</h2>
              <div className="mcp-text">
                <p>
                  Watch someone assemble one complete kit before approving a large run. Notice where they pause. If they have to lift the product back
                  out to tuck in a card, change the packing sequence or card position. If a divider can be installed in two directions and only one
                  fits, adjust the shape or add a discreet orientation mark.
                </p>
                <p>
                  Closure style matters as well. An auto-bottom structure can remove a folding step during assembly. A mailer that provides suitable
                  protection in transit may eliminate a separate outer carton. For a gift box with a delicate finish, that outer carton may be worth
                  keeping. Test the complete packed configuration before choosing.
                </p>
                <p>
                  If you’re updating an existing program, send a photo of the current kit and describe the step that takes the longest. “The packer has
                  to hold the divider open while loading both bottles” gives the design team a specific problem to solve.
                </p>
              </div>
            </section>

            <section id="checklist" className="afa-sec" aria-labelledby="checklist-h">
              <h2 id="checklist-h">Production Checklist</h2>
              <h3 className="ful-sub">How to Plan Custom Packaging for Fulfillment and 3PL</h3>
              <p className="ful-intro">
                Before requesting a quote from Pack Legacy, gather your product measurements, kit contents, artwork, and delivery requirements. If a
                third-party logistics provider (3PL) will pack your kits, include its receiving instructions so the packaging works for the people
                assembling each order.
              </p>
              <ul className="ful-cards">
                {checklist.map((c) => (
                  <li key={c.title}><h3>{c.title}</h3><p>{c.text}</p></li>
                ))}
              </ul>
              <p className="ful-intro ful-after">
                For a more accurate quote, include a photo of your current packaging and one detail you’d like to improve, such as a divider that shifts
                or a box that takes too long to assemble.
              </p>
            </section>
          </div>

          <div className="plmb afa-quote" id="quote" tabIndex={-1} dangerouslySetInnerHTML={{ __html: quoteMarkup }} suppressHydrationWarning />
        </div>

        <div className="ip-wrap afa-after">
          <section id="faqs" className="afa-sec afa-faqs" aria-labelledby="faqs-h">
            <h2 id="faqs-h">Frequently <em>Asked</em> Questions</h2>
            <p className="afa-intro">Answers about printing packaging for fulfillment and 3PL projects.</p>
            <FaqCards items={faqs} max={faqs.length} />
          </section>
        </div>

        <div id="get-a-quote" className="ful-cta">
          <CtaBand
            title="Get a Quote for Your Fulfillment Packaging"
            text="Tell Pack Legacy what goes into each kit, how many you need, where the packaging will be assembled, and when it must arrive. Include product dimensions, any artwork you have, and any packing instructions from your 3PL. If you’re working toward a launch or event, include both the warehouse receiving deadline and the final delivery date so production can be planned around the earlier milestone."
            primary={{ label: "Get a custom quote", href: "#quote" }}
            secondary={null}
          />
        </div>
      </div>
      <MagneticBoxesScript />
    </InfoShell>
  );
}
