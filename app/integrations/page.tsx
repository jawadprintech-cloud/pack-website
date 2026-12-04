// "Pack Legacy Integrations" (/integrations/), built from the owner's design and Google Doc text (December 2026).
// Same look as /mcp-server/: styles/mcp-server.css (.plmcp) on top of styles/ai-agents.css (.plai), plus
// styles/ai-integrations.css for the parts only these pages use. Short quote form on the right (.plmb).
// Connection details must match the live servers: AI assistants connect to /mcp/ (POST only); /.well-known/mcp.json
// only describes the server; the A2A endpoint is /a2a/ and a2a.md is its guide.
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

export const metadata: Metadata = withSeo("/integrations/", {
  alternates: { canonical: "/integrations/" },
  title: "Pack Legacy’s Integrations | MCP & A2A",
  description:
    "Explore Pack Legacy's MCP and A2A integrations. Find custom boxes, compare materials, check artwork dimensions, and request a packaging quote through AI.",
});

const PATH = "/integrations/";
const MCP_URL = "https://packlegacy.com/mcp/";
const CARD_URL = "https://packlegacy.com/.well-known/mcp.json";
const EDITOR_URL = "https://editor.packlegacy.com/";

const toc = [
  { id: "overview", title: "Key takeaways" },
  { id: "connect", title: "Connection options" },
  { id: "mcp", title: "MCP server" },
  { id: "a2a", title: "Agent-to-Agent" },
  { id: "docs", title: "Developer guides" },
  { id: "chrome", title: "Chrome extension" },
  { id: "choose", title: "Which should I use?" },
  { id: "faqs", title: "FAQs" },
];

const ico = (d: React.ReactNode, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const layers = <><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5" /><path d="m2 12 10 5 10-5" /></>;
const swap = <><path d="M16 3h5v5" /><path d="M21 3 14 10" /><path d="M8 21H3v-5" /><path d="m3 21 7-7" /></>;
const check = <><circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" /></>;
const braces = <><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1" /><path d="M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" /></>;
const book = <><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" /></>;
const file = <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>;
const code = <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />;
const globe = <><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20" /></>;
const external = <><path d="M7 17 17 7" /><path d="M8 7h9v9" /></>;

// Hero: the connection options around the mascot, each one a link into the page.
const tags = [
  { label: "MCP · Packaging tools", href: "#mcp", icon: ico(layers, 17) },
  { label: "A2A · Agent requests", href: "#a2a", icon: ico(swap, 17) },
  { label: "Developer guides", href: "#docs", icon: ico(braces, 17) },
  { label: "Chrome extension", href: "#chrome", icon: ico(globe, 17) },
];

const stats = [
  { n: "15 MCP tools", label: "Search, plan, and request quotes", icon: ico(layers) },
  { n: "3 A2A tasks", label: "Search, retrieve, and inquire", icon: ico(swap) },
  { n: "No MCP API key", label: "Streamable HTTP connection", icon: ico(check) },
  { n: "OpenAPI", label: "Machine-readable reference", icon: ico(braces) },
];

const connections = [
  { label: "MCP", title: "MCP Server", text: "Access 15 packaging tools.", link: { label: "Set up MCP", href: "#mcp" } },
  { label: "A2A", title: "Agent-to-Agent", text: "Connect another agent.", link: { label: "View A2A options", href: "#a2a" } },
  { label: "Guides", title: "Developer Guides", text: "Find API and pricing details.", link: { label: "Browse guides", href: "#docs" } },
];

const resources = [
  { title: "openapi.json", text: "Machine-readable API reference", path: "/openapi.json", icon: ico(code, 18) },
  { title: "agents.md", text: "Integration instructions", path: "/agents.md", icon: ico(book, 18) },
  { title: "llms.txt", text: "Business information and resources", path: "/llms.txt", icon: ico(file, 18) },
  { title: "pricing.md", text: "Indicative pricing and quote factors", path: "/pricing.md", icon: ico(file, 18) },
];

const C = ({ children }: { children: React.ReactNode }) => <code>{children}</code>;
const out = { target: "_blank", rel: "noopener" } as const;

const choose: [string, React.ReactNode][] = [
  ["Help a buyer find the right box", <>MCP tools <C>search_products</C> and <C>get_product</C></>],
  ["Check artwork or plan a multi-item insert", <>MCP tools <C>inspect_artwork_file</C> and <C>plan_multi_item_insert</C></>],
  ["Let a customer review and submit a quote inquiry", <><C>prepare_quote_brief</C>, then <C>submit_quote_request</C></>],
  ["Connect another agent to Pack Legacy", <a href="/.well-known/agent-card.json" {...out}>A2A Agent Card</a>],
  ["Look up API details, business information, or pricing guidance", <><a href="/openapi.json" {...out}>OpenAPI</a>, <a href="/llms.txt" {...out}>llms.txt</a>, or <a href="/pricing.md" {...out}>pricing.md</a></>],
];

const faqs = [
  { q: "How do I connect my AI assistant to Pack Legacy?", a: "Open your assistant's MCP settings, add Pack Legacy as a remote server, and select Streamable HTTP. Once connected, try asking, \"Which box would fit two skincare bottles and a product card?\"" },
  { q: "Should I use MCP or A2A?", a: "Use MCP if your assistant needs tools for tasks like checking artwork dimensions or planning a box insert. Use A2A if your agent needs to find products, look up packaging details, or submit a quote request." },
  { q: "Do I need an API key?", a: "Pack Legacy's MCP server does not require an API key. An assistant can search for packaging and, with your permission, submit a quote request." },
  { q: "What details do I need to request a quote?", a: "Your name, email address, and phone number are enough to start. If you know your box dimensions, quantity, or preferred finish, include them to help the team prepare your quote." },
  { q: "Can my assistant place a custom packaging order?", a: "Your assistant can prepare and send a quote request. A Pack Legacy specialist then reviews the specifications with you and confirms pricing and delivery timing before you place the order." },
  { q: "Does Pack Legacy have a Chrome extension?", a: "Yes. Pack Legacy has developed a Chrome extension. Contact the team for details about its features and how to access it." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

export default function IntegrationsPage() {
  const schema = [breadcrumbSchema([{ name: "For AI Agents", path: "/for-ai-agents/" }, { name: "Integrations", path: PATH }]), faqSchema(faqs, faqs.length)].filter(
    (x): x is Record<string, unknown> => !!x
  );
  return (
    <InfoShell>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" precedence="default" />
      <JsonLd data={schema} path={PATH} />
      <div className="plai plmcp plint">
        <section className="mcp-hero" aria-labelledby="int-h1">
          <div className="ip-wrap mcp-hero-grid">
            <div>
              <p className="int-eyebrow">For AI assistants &amp; developers</p>
              <h1 id="int-h1">Pack Legacy <span>Integrations</span></h1>
              <p className="mcp-lead">
                Connect your AI assistant to Pack Legacy through our MCP server or Agent-to-Agent (A2A) endpoint. Use 15 MCP tools to find custom
                boxes, compare materials, check artwork, and prepare quote requests. The A2A endpoint lets agents search products, retrieve packaging
                details, and submit a quote request on a customer&apos;s behalf. Developers can find connection details in our OpenAPI specification and
                agent guides.
              </p>
              <div className="ip-actions">
                <a className="ip-btn ip-btn-red" href="#mcp">{ico(layers, 18)} Start with MCP</a>
                <a className="ip-btn ip-btn-outline" href={EDITOR_URL} {...out}>Start customizing {ico(external, 16)}</a>
              </div>
            </div>
            <nav className="mcp-visual" aria-label="Connection options">
              <svg className="mcp-orbits" viewBox="0 0 600 422" aria-hidden="true">
                <rect x="70" y="72" width="460" height="226" rx="113" transform="rotate(-17 300 185)" strokeDasharray="3 3" />
                <ellipse cx="300" cy="205" rx="138" ry="192" transform="rotate(-24 300 205)" opacity="0.6" />
              </svg>
              <img className="mcp-bot" src="/images/friendly-green-chatbot-mascot.webp" alt="" width={400} height={400} fetchPriority="high" />
              {tags.map((t, i) => <a key={t.href} href={t.href} className={`mcp-tag mcp-tag-${i + 1}`}>{t.icon}{t.label}</a>)}
            </nav>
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
                  <h2 id="overview-h">Key Takeaways</h2>
                  <p>
                    Pack Legacy offers two programmatic integrations for AI assistants. The Model Context Protocol (MCP) server, described at{" "}
                    <a className="mcp-link" href="/.well-known/mcp.json" {...out}>{CARD_URL}</a>, provides 15 tools for product discovery, packaging
                    specifications, artwork checks, pricing guidance, and quote requests. The Agent-to-Agent (A2A) endpoint, documented at{" "}
                    <a className="mcp-link" href="/a2a.md" {...out}>https://packlegacy.com/a2a.md</a>, supports three actions: searching for products,
                    retrieving packaging details, and submitting a customer-requested quote inquiry. Developers can find connection details in the
                    OpenAPI specification (openapi.json) and integration guides (agents.md and a2a.md). The llms.txt file outlines Pack Legacy&apos;s
                    business and resources, while pricing.md explains indicative pricing. A packaging specialist confirms the final price for each project.
                  </p>
                </div>
              </div>
            </section>

            <section id="connect" className="afa-sec" aria-labelledby="connect-h">
              <h2 id="connect-h">How Can I Connect to Pack Legacy?</h2>
              <p className="afa-intro">
                Connect an AI assistant to Pack Legacy to find custom boxes, compare materials, check artwork, or request a quote. Use the MCP server for
                individual tools, the A2A endpoint for agent-to-agent requests, or our published guides for packaging and pricing information.{" "}
                <a className="mcp-link" href="/for-ai-agents/">Pack Legacy for AI Agents</a>
              </p>
              <ul className="mcp-notes int-cards-3">
                {connections.map((c) => (
                  <li key={c.title}>
                    <span className="mcp-note-label">{c.label}</span>
                    <h3>{c.title}</h3>
                    <p>{c.text}</p>
                    <a href={c.link.href}>{c.link.label} <Icons.arrow size={14} /></a>
                  </li>
                ))}
              </ul>
            </section>

            <section id="mcp" className="afa-sec" aria-labelledby="mcp-h">
              <h2 id="mcp-h">MCP Server</h2>
              <div className="mcp-text int-text">
                <p>
                  Pack Legacy&apos;s Model Context Protocol server, described at{" "}
                  <a className="mcp-link" href="/.well-known/mcp.json" {...out}>{CARD_URL}</a>, gives AI assistants access to 15 packaging tools. An
                  assistant can search the catalog, look up a box style, compare finishes, or check an artwork file&apos;s dimensions and resolution.
                  For a project with several products, it can also suggest an insert layout and prepare a quote brief.
                </p>
              </div>
              <div className="mcp-endpoint int-endpoint">
                <div>
                  <small>Streamable HTTP</small>
                  <strong>{MCP_URL}</strong>
                </div>
                <CopyButton text={MCP_URL} icon />
              </div>
              <ul className="mcp-notes int-text">
                <li>
                  <span className="mcp-note-label">Catalog</span>
                  <h3>Product Search and Packaging Data</h3>
                  <p>
                    Use <C>search_products</C> to find packaging by product or category, then <C>get_product</C> to retrieve details about a matching
                    option. For example, an assistant helping a skincare brand can find rigid gift boxes, look up insert options, and retrieve pricing
                    guidance before the buyer requests a custom quote.
                  </p>
                </li>
                <li>
                  <span className="mcp-note-label">Quotes</span>
                  <h3>Custom Quote Requests</h3>
                  <p>
                    Use <C>prepare_quote_brief</C> to draft an inquiry the customer can review. When the customer asks to send it, use{" "}
                    <C>submit_quote_request</C>. A name, email address, and phone number are enough to start. Dimensions, quantity, materials, and artwork
                    can follow. A Pack Legacy specialist reviews the specifications and confirms the final price.
                  </p>
                </li>
              </ul>
              <p className="int-more"><a href="/mcp-server/">See all 15 MCP tools <Icons.arrow size={14} /></a></p>
            </section>

            <section id="a2a" className="afa-sec" aria-labelledby="a2a-h">
              <h2 id="a2a-h">Agent-to-Agent Endpoint</h2>
              <div className="mcp-text">
                <p>
                  The A2A endpoint, documented at <a className="mcp-link" href="/a2a.md" {...out}>packlegacy.com/a2a.md</a>, supports three tasks:
                  finding packaging products, retrieving packaging information, and submitting a customer-requested quote inquiry. Start with the Agent
                  Card to see which tasks your agent can request.
                </p>
              </div>
              <div className="ip-actions int-buttons">
                <a className="ip-btn ip-btn-outline" href="/.well-known/agent-card.json" {...out}>View Agent Card</a>
                <a className="ip-btn ip-btn-outline" href="/a2a.md" {...out}>Read A2A guide</a>
              </div>
            </section>

            <section id="docs" className="afa-sec" aria-labelledby="docs-h">
              <h2 id="docs-h">OpenAPI Specification and Plain-Text Guides</h2>
              <p className="afa-intro">
                Developers can use the OpenAPI document as a machine-readable API reference. For an assistant that needs written context, agents.md
                provides integration instructions, llms.txt points to relevant Pack Legacy resources, and pricing.md explains indicative pricing and what
                goes into a custom quote.
              </p>
              <ul className="mcp-resources">
                {resources.map((r) => (
                  <li key={r.path}>
                    <a href={r.path} {...out}>
                      {r.icon}
                      <span><strong>{r.title}</strong><small>{r.text}</small></span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section id="chrome" className="afa-sec" aria-labelledby="chrome-h">
              <h2 id="chrome-h">Pack Legacy Chrome Extension</h2>
              <div className="mcp-text">
                <p>Pack Legacy has also developed its own Google Chrome extension with the 15 tools, for users who prefer to work in the browser.</p>
              </div>
              <p className="int-more"><a href="/contact-us/">Ask about the Chrome extension <Icons.arrow size={14} /></a></p>
            </section>

            <section id="choose" className="afa-sec" aria-labelledby="choose-h">
              <h2 id="choose-h">Which Integration Should I Use?</h2>
              <div className="mcp-table-wrap int-table" role="region" aria-labelledby="choose-h" tabIndex={0}>
                <table className="mcp-table">
                  <thead>
                    <tr><th scope="col">What you want to do</th><th scope="col">Use</th></tr>
                  </thead>
                  <tbody>
                    {choose.map(([task, use]) => (
                      <tr key={task}><th scope="row">{task}</th><td>{use}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
          title="Ready to talk custom packaging?"
          text="Share what you’re packing and any dimensions, materials, or finishes you have in mind."
          primary={{ label: "Request a quote", href: "#quote" }}
          secondary={null}
        />
      </div>
      <MagneticBoxesScript />
    </InfoShell>
  );
}
