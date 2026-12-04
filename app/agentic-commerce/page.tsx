// "Agentic Commerce at Pack Legacy" (/agentic-commerce/), built from the owner's design and Google Doc text (December 2026).
// Same look as /mcp-server/ and /integrations/: styles/mcp-server.css (.plmcp) on top of styles/ai-agents.css (.plai), plus
// styles/ai-integrations.css. Short quote form on the right (.plmb).
// No minimum order applies to custom boxes only; mylar bags start at 500 units and paper bags at 100 (see pricing.md).
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import { CtaBand, Icons, InfoShell } from "@/components/info/InfoParts";
import { ArticleToc } from "@/components/info/ArticleTools";
import { CopyButton } from "@/components/info/AiAgentsParts";
import FaqCards from "@/components/FaqCards";
import quoteSimpleMarkup from "@/components/quote/quoteSimpleMarkup";
import MagneticBoxesScript from "@/components/magnetic/MagneticBoxesScript";
import { JsonLd, breadcrumbSchema, faqSchema } from "@/lib/schema";
import "@/styles/magnetic-boxes.css";
import "@/styles/blog.css";
import "@/styles/ai-agents.css";
import "@/styles/mcp-server.css";
import "@/styles/ai-integrations.css";

export const metadata: Metadata = withSeo("/agentic-commerce/", {
  alternates: { canonical: "/agentic-commerce/" },
  title: "Pack Legacy AI Agentic Commerce Agent",
  description:
    "Use Pack Legacy's AI tools to find custom boxes, compare materials, plan inserts, check artwork, and request a packaging quote with no minimum order.",
});

const PATH = "/agentic-commerce/";
const MCP_URL = "https://packlegacy.com/mcp/";

const toc = [
  { id: "overview", title: "Key takeaway" },
  { id: "buyers", title: "For packaging buyers" },
  { id: "resources", title: "AI resources" },
  { id: "workflow", title: "Search to quote" },
  { id: "decisions", title: "Pricing and approvals" },
  { id: "connect", title: "Connect an assistant" },
  { id: "faqs", title: "FAQs" },
];

const ico = (d: React.ReactNode, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const layers = <><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5" /><path d="m2 12 10 5 10-5" /></>;
const pen = <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>;
const check = <><circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" /></>;
const book = <><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" /></>;
const plug = <><path d="m2 22 4-4M9 11l-2 2M13 15l-2 2M18 2l4 4M20 4l-4 4" /><path d="m5 11 8 8-2 1a4 4 0 0 1-5 0l-2-2a4 4 0 0 1 0-5z" /><path d="m11 8 5 5 2-2a3.5 3.5 0 0 0-5-5z" /></>;

const stats = [
  { n: "15 MCP tools", label: "Research and plan packaging", icon: ico(layers) },
  { n: "1 box", label: "No minimum on custom boxes", icon: <Icons.box size={20} /> },
  { n: "Free design support", label: "Request it with your inquiry", icon: ico(pen) },
  { n: "Expert review", label: "Confirm pricing and timing", icon: ico(check) },
];

const out = { target: "_blank", rel: "noopener" } as const;

const resources: [React.ReactNode, React.ReactNode][] = [
  [<a href="/.well-known/mcp.json" {...out}>MCP server</a>, "Search packaging products, compare materials, plan inserts, check artwork file properties, and prepare quote requests using 15 tools."],
  [<a href="/.well-known/agent-card.json" {...out}>Agent-to-Agent (A2A) endpoint</a>, "Let a compatible agent find products, retrieve packaging information, or submit a customer-requested inquiry."],
  [<a href="/pricing.md" {...out}>Pricing guide</a>, "Understand how dimensions, quantity, material, printing, and finishes affect your quote."],
  [<a href="/llms.txt" {...out}>Website guide</a>, "Find relevant Pack Legacy product pages, ordering policies, and packaging resources through llms.txt."],
  ["Developer guides", <>Connect an assistant using <a href="/agents.md" {...out}>agents.md</a>, the <a href="/a2a.md" {...out}>A2A guide</a>, and the <a href="/openapi.json" {...out}>OpenAPI specification</a>.</>],
];

const steps = [
  { title: "Find a box for your product", text: "Describe what goes inside and where the box is going. “I need packaging for two glass serum bottles that I’ll send to retail buyers” gives the assistant enough context to find relevant mailers, rigid boxes, and insert options. It can then retrieve the details of the styles you want to compare." },
  { title: "Work out the fit and finish", text: "Share the dimensions of each item. The assistant can use the insert planner to suggest a preliminary single-layer arrangement and estimate the internal space it needs. You can also explore print options, compare finishes, or check the dimensions and resolution of a supported artwork file." },
  { title: "Review your quote brief", text: "Ask the assistant to bring your choices together. For the serum launch, the brief might specify 100 printed mailers, two bottles per box, a fitted insert, inside-lid printing, and a target delivery date. If the finish is still undecided, leave it open for the packaging specialist to discuss with you." },
  { title: "Send your request to Pack Legacy", text: "When you’re ready, authorize the assistant to submit the inquiry. Your name, email address, and phone number are enough to get started. Include any specifications you’ve already chosen so our team can follow up with pricing, design guidance, and next steps." },
];

const decisions = [
  { label: "Pricing", title: "Final pricing", text: "An assistant can explain what affects cost and help you prepare the specifications. A Pack Legacy specialist confirms pricing for your particular size, quantity, materials, printing, and finishes." },
  { label: "Approval", title: "Sample and proof approval", text: "A layout estimate helps you explore the fit. A physical sample lets you test it with your products. You also review and approve the digital artwork proof before printing begins." },
  { label: "Timing", title: "Order confirmation and timing", text: "Submitting an AI-assisted inquiry starts a conversation with our team. We confirm the production and delivery schedule once the project details are clear." },
];

const prompt = "I need 100 custom boxes for two skincare bottles and a product card. Help me compare a printed mailer with a rigid gift box. Tell me which measurements you need, then prepare a quote brief for me to review.";

const faqs = [
  { q: "Can I request just one custom box through an AI assistant?", a: "Yes. Pack Legacy has no minimum order quantity for custom boxes. Tell your assistant if you want one box to test the fit or show a buyer before a larger run." },
  { q: "Can an assistant give me an exact price?", a: "It can retrieve pricing guidance and identify the details that affect cost. Our team confirms the exact price in your custom quote." },
  { q: "Can I ask for design help if I only have a logo?", a: "Yes. Your assistant can include a free design support request with your inquiry. Share your logo, brand colors, and any ideas for the box." },
  { q: "Can an AI assistant check my artwork?", a: "It can inspect supported PDF, PNG, and JPEG files for properties such as dimensions and resolution. You’ll still review a digital proof to check the design and placement before production." },
  { q: "Can an assistant place and pay for my order?", a: "The Pack Legacy integration supports product research, planning, and quote submission. After you send an inquiry, a specialist works with you to finalize the order." },
  { q: "What if I have a fixed launch date?", a: "Include the date you need the boxes in hand. If your team needs time to pack samples before an event, share your packing deadline so our specialist can check the schedule that matters to you." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

export default function AgenticCommercePage() {
  const schema = [breadcrumbSchema([{ name: "For AI Agents", path: "/for-ai-agents/" }, { name: "Agentic Commerce", path: PATH }]), faqSchema(faqs, faqs.length)].filter(
    (x): x is Record<string, unknown> => !!x
  );
  return (
    <InfoShell>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" precedence="default" />
      <JsonLd data={schema} path={PATH} />
      <div className="plai plmcp plint">
        <section className="mcp-hero" aria-labelledby="ac-h1">
          <div className="ip-wrap mcp-hero-grid">
            <div>
              <p className="int-eyebrow">Custom packaging with AI</p>
              <h1 id="ac-h1">Agentic Commerce <span>at Pack Legacy</span></h1>
              <p className="mcp-lead">
                Find the right custom box, compare materials and finishes, and request a quote through a compatible AI assistant. Tell it what
                you&apos;re packing, how many boxes you need, and how you&apos;ll present or ship the product. Your assistant can use Pack Legacy&apos;s
                tools to explore options and prepare the details for our packaging team.
              </p>
              <div className="ip-actions">
                <a className="ip-btn ip-btn-red" href="#connect">{ico(plug, 18)} Connect your assistant</a>
                <a className="ip-btn ip-btn-outline" href="#workflow">See the quote workflow</a>
              </div>
            </div>
            <figure className="int-photo">
              <img src="/images/printed-corrugated-mailer-box-mailer.webp" alt="An open, custom printed corrugated mailer box" width={708} height={616} fetchPriority="high" />
              <figcaption>
                <span>Example project</span>
                <strong>100 branded mailers for two skincare serums</strong>
              </figcaption>
            </figure>
          </div>
        </section>

        <ul className="ip-wrap mcp-stats">
          {stats.map((s) => (
            <li key={s.n}>
              <span>{s.icon}</span>
              <span><strong>{s.n}</strong><small>{s.label}</small></span>
            </li>
          ))}
        </ul>

        <div className="ip-wrap afa-layout">
          <aside className="afa-left" aria-label="Page navigation">
            <div className="afa-sticky"><ArticleToc items={toc} label="On this page" /></div>
          </aside>

          <div className="afa-main">
            <section id="overview" className="afa-sec" aria-labelledby="overview-h">
              <div className="mcp-takeaway">
                {ico(book, 22)}
                <div>
                  <h2 id="overview-h">Key Takeaway</h2>
                  <p>
                    Pack Legacy offers 15 Model Context Protocol (MCP) tools for packaging research, planning, artwork checks, and quote inquiries. You
                    can start with one custom box and request free design support. Your assistant can gather specifications and submit an inquiry with
                    your permission. A Pack Legacy specialist confirms the final price and delivery timeline.
                  </p>
                </div>
              </div>
            </section>

            <section id="buyers" className="afa-sec" aria-labelledby="buyers-h">
              <h2 id="buyers-h">What Does Agentic Commerce Mean for a Packaging Buyer?</h2>
              <div className="mcp-text">
                <p>
                  Suppose you&apos;re launching two skincare serums and need 100 branded boxes. You know the bottle dimensions, but you&apos;re still
                  deciding between a corrugated mailer and a rigid presentation box. You also want an insert that keeps the bottles apart and leaves room
                  for a product card.
                </p>
                <p>
                  With a connected assistant, you can explore both styles, compare materials, and plan a preliminary insert layout in one conversation.
                  Once you choose a direction, the assistant can carry those details into your quote request. You can review the brief before it goes to
                  Pack Legacy.
                </p>
              </div>
            </section>

            <section id="resources" className="afa-sec" aria-labelledby="resources-h">
              <h2 id="resources-h">What Can AI Agents Access at Pack Legacy?</h2>
              <div className="mcp-table-wrap int-table" role="region" aria-labelledby="resources-h" tabIndex={0}>
                <table className="mcp-table">
                  <thead>
                    <tr><th scope="col">Resource</th><th scope="col">What it helps you do</th></tr>
                  </thead>
                  <tbody>
                    {resources.map(([name, what], i) => (
                      <tr key={i}><th scope="row">{name}</th><td>{what}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="workflow" className="afa-sec" aria-labelledby="workflow-h">
              <h2 id="workflow-h">How Does an AI Assistant Take You From Product Search to Quote?</h2>
              <ol className="afa-skills">
                {steps.map((s, i) => (
                  <li key={s.title}>
                    <span className="afa-skill-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{s.title}</h3>
                      <p>{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section id="decisions" className="afa-sec" aria-labelledby="decisions-h">
              <h2 id="decisions-h">Which Decisions Stay With You and the Packaging Team?</h2>
              <ul className="mcp-notes int-cards-3">
                {decisions.map((d) => (
                  <li key={d.title}>
                    <span className="mcp-note-label">{d.label}</span>
                    <h3>{d.title}</h3>
                    <p>{d.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section id="connect" className="afa-sec" aria-labelledby="connect-h">
              <h2 id="connect-h">How Do I Connect My Assistant?</h2>
              <p className="afa-intro">
                In an MCP-compatible assistant, add {MCP_URL} as a remote server and select Streamable HTTP. The published MCP configuration requires no
                API key. Once connected, start with a question like this one.
              </p>
              <div className="mcp-endpoint int-endpoint">
                <div>
                  <small>MCP connection URL</small>
                  <strong>{MCP_URL}</strong>
                </div>
                <CopyButton text={MCP_URL} icon />
              </div>
              <ul className="mcp-prompts">
                <li>
                  <div><span>Example prompt</span><CopyButton text={prompt} icon /></div>
                  <p>{prompt}</p>
                </li>
              </ul>
              <p className="int-more"><a href="/.well-known/mcp.json" {...out}>View server card <Icons.arrow size={14} /></a></p>
            </section>
          </div>

          <div className="plmb afa-quote" id="quote" tabIndex={-1} dangerouslySetInnerHTML={{ __html: quoteMarkup }} suppressHydrationWarning />
        </div>

        <div className="ip-wrap afa-after">
          <section id="faqs" className="afa-sec afa-faqs" aria-labelledby="faqs-h">
            <h2 id="faqs-h">Frequently <em>Asked</em> Questions</h2>
            <FaqCards items={faqs} />
          </section>
        </div>

        <CtaBand
          title="Ready to plan your custom box?"
          text="Tell us what you’re packing, how many boxes you need, and when they need to arrive."
          primary={{ label: "Request a quote", href: "#quote" }}
          secondary={null}
        />
      </div>
      <MagneticBoxesScript />
    </InfoShell>
  );
}
