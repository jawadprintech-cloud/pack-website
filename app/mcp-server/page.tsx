// "Pack Legacy MCP Server" (/mcp-server/), built from the supplied design and text.
// AI assistants connect to /mcp/ (app/mcp/route.ts). /.well-known/mcp.json only describes the server and refuses
// connections (405), so every setup step below must use MCP_URL.
// Styles: styles/mcp-server.css (.plmcp), on top of styles/ai-agents.css (.plai) and the shared quote form (.plmb).
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import { CtaBand, Icons, InfoShell } from "@/components/info/InfoParts";
import { ArticleToc } from "@/components/info/ArticleTools";
import { CopyButton } from "@/components/info/AiAgentsParts";
import { CodeBlock, ToolDirectory, type DirectoryTool } from "@/components/info/McpServerParts";
import FaqCards, { type FaqItem } from "@/components/FaqCards";
import quoteSimpleMarkup from "@/components/quote/quoteSimpleMarkup";
import MagneticBoxesScript from "@/components/magnetic/MagneticBoxesScript";
import { JsonLd, breadcrumbSchema } from "@/lib/schema";
import "@/styles/magnetic-boxes.css";
import "@/styles/blog.css";
import "@/styles/ai-agents.css";
import "@/styles/mcp-server.css";

export const metadata: Metadata = withSeo("/mcp-server/", {
  alternates: { canonical: "/mcp-server/" },
  title: "Pack Legacy’s MCP Server for Custom Packaging & Boxes",
  description:
    "Connect to the Pack Legacy MCP Server to find custom packaging, plan box sizes and inserts, check artwork, and request a quote through a compatible AI assistant.",
});

const MCP_URL = "https://packlegacy.com/mcp/";
const CARD_URL = "https://packlegacy.com/.well-known/mcp.json";

const toc = [
  { id: "overview", title: "Overview" },
  { id: "connection-guide", title: "Connection guide" },
  { id: "tool-directory", title: "Tool directory" },
  { id: "example-prompts", title: "Example prompts" },
  { id: "quote-workflow", title: "Quote workflow" },
  { id: "before-connecting", title: "Before connecting" },
  { id: "developer-resources", title: "Developer resources" },
  { id: "what-to-expect", title: "What buyers can expect" },
  { id: "faqs", title: "FAQs" },
];

const ico = (d: React.ReactNode, size = 20) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const layers = <><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5" /><path d="m2 12 10 5 10-5" /></>;
const file = <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>;
const chat = <><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 8h8M8 12h5" /></>;
const book = <><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z" /></>;
const plug = <><path d="m2 22 4-4M9 11l-2 2M13 15l-2 2M18 2l4 4M20 4l-4 4" /><path d="m5 11 8 8-2 1a4 4 0 0 1-5 0l-2-2a4 4 0 0 1 0-5z" /><path d="m11 8 5 5 2-2a3.5 3.5 0 0 0-5-5z" /></>;
const code = <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />;
const braces = <><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1" /><path d="M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" /></>;

const tags = [
  { label: "Product search", icon: <Icons.box size={17} /> },
  { label: "Artwork checks", icon: ico(file, 17) },
  { label: "Quote requests", icon: ico(chat, 17) },
  { label: "Plan Box Sizes & Inserts", icon: ico(chat, 17) },
];

const stats = [
  { n: "15 tools", label: "MCP directory", icon: ico(layers) },
  { n: "1 box", label: "Custom-box minimum", icon: <Icons.box size={20} /> },
  { n: "3 formats", label: "PDF, PNG and JPEG", icon: ico(file) },
  { n: "JSON-RPC", label: "Message format", icon: ico(braces) },
];

const terminalCommand = `claude mcp add --transport http packlegacy ${MCP_URL}`;

const jsonConfig = `{
  "mcpServers": {
    "packlegacy": {
      "type": "http",
      "url": "${MCP_URL}"
    }
  }
}`;

// The server refuses requests without this Accept header (406).
const curlCommand = `curl -s -X POST ${MCP_URL} \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;

// `inputs` must match what the server requires (its "tools/list" answer).
const tools: DirectoryTool[] = [
  { name: "search_products", category: "Catalog", inputs: "Search query", what: "Finds matching packaging products and categories based on what the buyer is looking for." },
  { name: "get_product", category: "Catalog", inputs: "Product ID", what: "Retrieves details for a selected packaging product or category." },
  { name: "search_website_content", category: "Website", inputs: "Search query", what: "Finds relevant information across indexed Pack Legacy pages, including guides, FAQs, and policies." },
  { name: "read_website_page", category: "Website", inputs: "Page ID", what: "Retrieves a full indexed page or selected sections from it." },
  { name: "list_website_pages", category: "Website", inputs: "None", what: "Lists indexed pages and can filter them by page type." },
  { name: "get_website_coverage", category: "Website", inputs: "None", what: "Reports what site content is indexed, along with coverage dates and gaps." },
  { name: "get_business_rules", category: "Guidance", inputs: "None", what: "Returns Pack Legacy’s ordering and quotation policies." },
  { name: "get_pricing_information", category: "Guidance", inputs: "None", what: "Returns indicative pricing guidance and explains what information is needed for a custom quote. Pack Legacy confirms final pricing for the project." },
  { name: "get_commerce_capabilities", category: "Guidance", inputs: "None", what: "Describes which commerce actions the integration supports." },
  { name: "get_packaging_guide", category: "Guidance", inputs: "Guide name", what: "Returns guidance on preparing packaging specifications and choosing materials or finishes." },
  { name: "plan_multi_item_insert", category: "Planning", inputs: "Item IDs, names and dimensions, plus clearances, gaps, and edge margins", what: "Suggests a preliminary single-layer insert layout and internal box dimensions for multiple items packed together." },
  { name: "consolidate_box_sizes", category: "Planning", inputs: "Product IDs, names, dimensions and units, plus the maximum number of box sizes", what: "Suggests which products could share box sizes when shipped individually." },
  { name: "inspect_artwork_file", category: "Planning", inputs: "One PDF, PNG, or JPEG file, up to 2 MB", what: "Reports basic file properties, such as dimensions and resolution where applicable. The artwork still needs production review." },
  { name: "prepare_quote_brief", category: "Quotes", inputs: "None", what: "Creates an unsent quote brief using any project details the buyer already knows." },
  { name: "submit_quote_request", category: "Quotes", inputs: "Name, email, phone", what: "Sends a quote inquiry with the buyer’s approval. Quantity, dimensions, material, finish, and artwork can be shared when available." },
];

const prompts = [
  { title: "Find a box", text: "Compare folding cartons and rigid boxes for a 200 g candle jar. Link to the matching Pack Legacy product pages." },
  { title: "Plan an insert", text: "I have two jars, each 60 mm wide and 85 mm tall. What other dimensions and clearances do you need to plan an insert?" },
  { title: "Draft an inquiry", text: "Draft a quote brief for 250 kraft mailers with an outside logo. Leave the dimensions open for now." },
];

const developerNotes = [
  {
    label: "Transport",
    title: "Send MCP requests over Streamable HTTP",
    text: <>Use <strong>{MCP_URL}</strong> in a compatible MCP client. The client sends JSON-RPC 2.0 messages using POST. Opening the endpoint directly in a browser may show <code>405 Method Not Allowed</code> because the address expects MCP requests.</>,
    link: { label: "HTTP API reference", href: "/openapi.json" },
  },
  {
    label: "Discovery",
    title: "Use the server card to connect and tools/list to discover tools",
    text: <>The server card identifies Pack Legacy&apos;s MCP server and lists its connection URL and transport. Once connected, use <code>tools/list</code> to get the tools currently available and the inputs each one expects.</>,
    link: { label: "MCP server card", href: "/.well-known/mcp.json" },
  },
  {
    label: "Quote enquiries",
    title: "Prepare a draft and submit it with the buyer’s approval",
    text: <>Use <code>prepare_quote_brief</code> to draft an inquiry. When the buyer approves sending it, use <code>submit_quote_request</code> with their name, email address, and phone number. The Pack Legacy team follows up to confirm project details, pricing, and next steps.</>,
    link: { label: "Pack Legacy for AI Agents", href: "/for-ai-agents/" },
  },
  {
    label: "Pricing",
    title: "Use pricing guidance to start the conversation",
    text: <>The server provides indicative pricing guidance. A project&apos;s final price depends on details such as box dimensions, quantity, material, printing, and finishes. For a confirmed price, help the buyer request a custom quote.</>,
    link: { label: "Pack Legacy pricing guidance", href: "/pricing.md" },
  },
];

const resources = [
  { title: "MCP server card", path: "/.well-known/mcp.json", icon: ico(plug, 18) },
  { title: "Agent guide", path: "/agents.md", icon: ico(book, 18) },
  { title: "OpenAPI reference", path: "/openapi.json", icon: ico(code, 18) },
  { title: "Pricing guide", path: "/pricing.md", icon: ico(file, 18) },
];

const serverCard = <a className="ip-link" href="/.well-known/mcp.json" target="_blank" rel="noopener">server card</a>;

const faqs: FaqItem[] = [
  { q: "How do I connect to the Pack Legacy MCP Server?", a: <>Add {MCP_URL} as a remote server in a compatible MCP client that supports Streamable HTTP. The {serverCard} lists the connection URL and transport.</> },
  { q: "Why do I see an error when I open the MCP URL in my browser?", a: <>The /mcp/ endpoint expects requests from an MCP client. Opening the URL directly in a browser may return 405 Method Not Allowed. To view the connection details in your browser, open the {serverCard}.</> },
  { q: "What can my AI assistant do through Pack Legacy MCP?", a: "A connected assistant can find packaging products, look up materials and finishes, compare box sizes, plan inserts, and run basic artwork checks. It can also draft a quote inquiry and submit it with your approval." },
  { q: "Can my assistant give me an exact price or place an order?", a: "Your assistant can look up indicative pricing and help you request a custom quote. The Pack Legacy team confirms the final price, production timeline, and order details directly with you." },
  { q: "What do I need to submit a quote inquiry?", a: "Start with your name, email address, and phone number. Share the box style, quantity, dimensions, or artwork if you have them. You can also ask for free design support while you’re still working on your artwork." },
  { q: "Does the artwork check approve my file for printing?", a: "The tool checks basic file properties, such as dimensions and resolution where applicable. It supports PDF, PNG, and JPEG files up to 2 MiB. Your artwork still needs a production review before printing." },
];

const quoteMarkup = quoteSimpleMarkup.replace(">Submit</button>", ">Get My Quote</button>");

export default function McpServerPage() {
  return (
    <InfoShell>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" precedence="default" />
      <JsonLd data={breadcrumbSchema([{ name: "For AI Agents", path: "/for-ai-agents/" }, { name: "MCP Server", path: "/mcp-server/" }])} path="/mcp-server/" />
      <div className="plai plmcp">
        <section className="mcp-hero" aria-labelledby="mcp-h1">
          <div className="ip-wrap mcp-hero-grid">
            <div>
              <h1 id="mcp-h1">Pack Legacy <span>MCP Server</span></h1>
              <p className="mcp-lead">
                Discover the Pack Legacy public MCP Server at{" "}
                <a className="mcp-link" href="/.well-known/mcp.json" target="_blank" rel="noopener">{CARD_URL}</a>. It supports streamable HTTP with JSON-RPC 2.0
                and requires no special API key or account. You can simply connect it to a compatible AI assistant to explore packaging solutions. It
                helps plan box sizes and inserts, and run basic artwork checks. When you&apos;re ready to discuss your project, your assistant can help
                prepare a quote inquiry and submit it with your approval.
              </p>
              <div className="ip-actions">
                <a className="ip-btn ip-btn-red" href="#connection-guide">{ico(plug, 18)} Connect to the server</a>
                <a className="ip-btn ip-btn-outline" href="#tool-directory">Explore 15 tools</a>
              </div>
            </div>
            <div className="mcp-visual">
              <svg className="mcp-orbits" viewBox="0 0 600 422" aria-hidden="true">
                <rect x="70" y="72" width="460" height="226" rx="113" transform="rotate(-17 300 185)" strokeDasharray="3 3" />
                <ellipse cx="300" cy="205" rx="138" ry="192" transform="rotate(-24 300 205)" opacity="0.6" />
              </svg>
              <img className="mcp-bot" src="/images/friendly-green-chatbot-mascot.webp" alt="" width={400} height={400} fetchPriority="high" />
              {tags.map((t, i) => <span key={t.label} className={`mcp-tag mcp-tag-${i + 1}`}>{t.icon}{t.label}</span>)}
            </div>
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
                    PackLegacy documents 15 MCP tools for custom packaging. A connected AI assistant can explore products and materials, suggest
                    preliminary box and insert layouts, inspect supported artwork files, and prepare or submit a quote inquiry. To connect, use{" "}
                    <a className="mcp-link" href="#connection-guide">{MCP_URL}</a> in a compatible MCP client. For a project-specific price, request a
                    quote from the PackLegacy team.
                  </p>
                </div>
              </div>
            </section>

            <section className="afa-sec" aria-labelledby="what-h">
              <h2 id="what-h">What is MCP Server &amp; How Does It Work?</h2>
              <div className="mcp-text">
                <p>
                  The Model Context Protocol (MCP) is an open standard that lets AI assistants connect to tools and information from services like Pack
                  Legacy. When you ask a packaging question, a connected assistant can choose the relevant tool, pass along the details you&apos;ve
                  provided, and use the structured result to explain your options in the same conversation.
                </p>
                <p>
                  Say you ask, “How much would 500 custom printed mailer boxes cost?” The assistant can look up Pack Legacy&apos;s pricing guidance and
                  ask for details that affect your quote, such as box dimensions, material, printing, and finish. Any pricing guidance is an indication
                  of cost. The Pack Legacy team confirms the final price for your specifications.
                </p>
                <p>
                  If you&apos;re still deciding on the details, the assistant can prepare an inquiry with what you know so far. When you&apos;re ready,
                  it can submit the inquiry with your approval so the Pack Legacy team can follow up.
                </p>
              </div>
            </section>

            <section id="connection-guide" className="afa-sec" aria-labelledby="connect-h">
              <h2 id="connect-h">How To Connect to Pack Legacy’s MCP Server</h2>
              <p className="afa-intro">Here’s how you can connect to the Pack Legacy MCP Server:</p>
              <div className="mcp-endpoint">
                <div>
                  <small>Streamable HTTP endpoint</small>
                  <strong>{MCP_URL}</strong>
                </div>
                <CopyButton text={MCP_URL} icon />
              </div>
              <h3>Claude Code setup</h3>
              <p className="mcp-sub">Run this command in your terminal, then open <code>/mcp</code> in Claude Code to check the connection.</p>
              <CodeBlock title="Terminal" code={terminalCommand} />
              <CodeBlock title="JSON configuration" code={jsonConfig} />
              <CodeBlock title="Raw JSON-RPC, to confirm it is live" code={curlCommand} />
            </section>

            <section id="tool-directory" className="afa-sec" aria-labelledby="tools-h">
              <h2 id="tools-h">What Does Each Pack Legacy MCP Tool Do and Return?</h2>
              <p className="afa-intro">
                Pack Legacy documents 15 MCP tools for finding packaging products, looking up materials and pricing guidance, planning box sizes and
                inserts, checking artwork, and handling custom quote inquiries.
              </p>
              <ToolDirectory tools={tools} />
            </section>

            <section id="example-prompts" className="afa-sec" aria-labelledby="prompts-h">
              <h2 id="prompts-h">Try a packaging question</h2>
              <ul className="mcp-prompts">
                {prompts.map((p) => (
                  <li key={p.title}>
                    <div><span>{p.title}</span><CopyButton text={p.text} icon /></div>
                    <p>{p.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section id="quote-workflow" className="afa-sec" aria-labelledby="workflow-h">
              <h2 id="workflow-h">From quote brief to sales inquiry</h2>
              <ol className="mcp-steps">
                <li><strong>Collect the essentials.</strong> A name, email and phone number are enough to start. Add quantity, sizes or artwork when the buyer has them.</li>
                <li><strong>Draft or send.</strong> Use <code>prepare_quote_brief</code> for a draft. Call <code>submit_quote_request</code> when the buyer asks to send their inquiry.</li>
                <li><strong>Read the result.</strong> A <code>submitted</code> value of <code>true</code> confirms acceptance. For <code>false</code>, follow the returned reason. For <code>null</code>, contact sales before attempting another submission.</li>
              </ol>
              <p className="mcp-note">A packaging specialist confirms the price and production details directly with the buyer.</p>
            </section>

            <section id="before-connecting" className="afa-sec" aria-labelledby="before-h">
              <h2 id="before-h">What Developers Should Know Before Connecting</h2>
              <ul className="mcp-notes">
                {developerNotes.map((n) => (
                  <li key={n.label}>
                    <span className="mcp-note-label">{n.label}</span>
                    <h3>{n.title}</h3>
                    <p>{n.text}</p>
                    <a href={n.link.href} {...(n.link.href.endsWith("/") ? {} : { target: "_blank", rel: "noopener" })}>{n.link.label} <Icons.arrow size={14} /></a>
                  </li>
                ))}
              </ul>
            </section>

            <section id="developer-resources" className="afa-sec" aria-labelledby="resources-h">
              <h2 id="resources-h">Developer resources</h2>
              <ul className="mcp-resources">
                {resources.map((r) => (
                  <li key={r.path}>
                    <a href={r.path} target="_blank" rel="noopener">
                      {r.icon}
                      <span><strong>{r.title}</strong><small>{r.path}</small></span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section id="what-to-expect" className="afa-sec" aria-labelledby="expect-h">
              <h2 id="expect-h">What Buyers Can Expect from Pack Legacy</h2>
              <div className="mcp-text">
                <p>
                  You can start a quote inquiry while you&apos;re still deciding what kind of packaging you need. Share any details you already know,
                  such as the box style, dimensions, or preferred finish. If your artwork is still in progress, you can ask for free design support. A
                  Pack Legacy specialist can help you work through the options and confirm the final price and production timeline in your quote.
                </p>
              </div>
            </section>
          </div>

          <div className="plmb afa-quote" id="quote" tabIndex={-1} dangerouslySetInnerHTML={{ __html: quoteMarkup }} suppressHydrationWarning />
        </div>

        <div className="ip-wrap afa-after">
          <section id="faqs" className="afa-sec afa-faqs" aria-labelledby="faqs-h">
            <h2 id="faqs-h">Frequently <em>Asked</em> Questions</h2>
            <p className="afa-intro">We’ve answered all the common questions you may have before ordering custom boxes.</p>
            <FaqCards items={faqs} />
          </section>
        </div>

        <CtaBand
          title="Have a box in mind?"
          text="Share the product, the fit and the finish you’re looking for."
          primary={{ label: "Get a custom quote", href: "#quote" }}
          secondary={null}
        />
      </div>
      <MagneticBoxesScript />
    </InfoShell>
  );
}
