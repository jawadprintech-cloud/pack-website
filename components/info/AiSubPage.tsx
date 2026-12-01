// Shared layout of the pages under "For AI Agents" that still have placeholder text: /integrations/ and /agentic-commerce/.
// Same design as app/for-ai-agents/page.tsx. Each page's text is in its own page.tsx, so the dashboard can edit it.
// Styles: styles/ai-agents.css (.plai), on top of styles/info-pages.css (.plip) and the shared quote form (.plmb).
import { Crumbs, CtaBand, Icons, InfoShell } from "@/components/info/InfoParts";
import { ArticleToc } from "@/components/info/ArticleTools";
import { AiHeroVisual } from "@/components/info/AiAgentsParts";
import FaqCards, { type FaqItem } from "@/components/FaqCards";
import quoteSimpleMarkup from "@/components/quote/quoteSimpleMarkup";
import MagneticBoxesScript from "@/components/magnetic/MagneticBoxesScript";
import { AI_PAGES } from "@/lib/aiPages";
import "@/styles/magnetic-boxes.css";
import "@/styles/blog.css";
import "@/styles/ai-agents.css";

type Card = { title: string; text: string };
export type AiSubPageContent = {
  title: string;
  lead: string;
  overview: { title: string; paragraphs: string[] };
  cards: { title: string; intro: string; items: Card[] };
  steps: { title: string; intro: string; items: Card[] };
  faqs: { title: string; intro: string; items: FaqItem[] };
  cta: { eyebrow: string; title: string; text: string };
};

const cardIcons = [Icons.search, Icons.box, Icons.pen, Icons.shield];

export default function AiSubPage({ path, content: c }: { path: string; content: AiSubPageContent }) {
  const toc = [
    { id: "overview", title: c.overview.title },
    { id: "features", title: c.cards.title },
    { id: "steps", title: c.steps.title },
    { id: "faqs", title: c.faqs.title },
  ];
  const related = [{ title: "For AI Agents", path: "/for-ai-agents/" }, ...AI_PAGES.filter((p) => p.path !== path)];

  return (
    <InfoShell>
      <div className="plai">
        <section className="afa-hero" aria-labelledby="afa-h1">
          <div className="ip-wrap">
            <div className="afa-hero-grid">
              <div className="afa-hero-copy">
                <Crumbs items={[{ label: "For AI Agents", href: "/for-ai-agents/" }, { label: c.title }]} />
                <h1 id="afa-h1">{c.title}</h1>
                <p className="afa-lead">{c.lead}</p>
                <div className="ip-actions">
                  <a className="ip-btn ip-btn-red" href="#quote">Request a Custom Quote <Icons.arrow size={16} /></a>
                  <a className="ip-btn ip-btn-outline" href="/for-ai-agents/">For AI Agents</a>
                </div>
              </div>
              <AiHeroVisual robot="/images/friendly-green-chatbot-mascot.webp" />
            </div>
          </div>
        </section>

        <div className="ip-wrap afa-layout">
          <aside className="afa-left" aria-label="Page navigation">
            <div className="afa-sticky">
              <ArticleToc items={toc} label="On this page" />
              <nav className="afa-side-links" aria-label="Related pages">
                <p className="ba-side-label">Related pages</p>
                <ul>
                  {related.map((p) => <li key={p.path}><a href={p.path}>{p.title}</a></li>)}
                </ul>
              </nav>
            </div>
          </aside>

          <div className="afa-main">
            <section id="overview" className="afa-sec" aria-labelledby="overview-h">
              <div className="afa-takeaway">
                <h2 id="overview-h">{c.overview.title}</h2>
                {c.overview.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
              </div>
            </section>

            <section id="features" className="afa-sec" aria-labelledby="features-h">
              <h2 id="features-h">{c.cards.title}</h2>
              <p className="afa-intro">{c.cards.intro}</p>
              <ul className="afa-cap-grid">
                {c.cards.items.map((item, i) => {
                  const Icon = cardIcons[i % cardIcons.length];
                  return (
                    <li key={i} className="afa-cap">
                      <span className="ip-icon-badge"><Icon size={22} /></span>
                      <h3>{item.title}</h3>
                      <p>{item.text}</p>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section id="steps" className="afa-sec" aria-labelledby="steps-h">
              <h2 id="steps-h">{c.steps.title}</h2>
              <p className="afa-intro">{c.steps.intro}</p>
              <ol className="afa-skills">
                {c.steps.items.map((item, i) => (
                  <li key={i}>
                    <span className="afa-skill-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="plmb afa-quote" id="quote" tabIndex={-1} dangerouslySetInnerHTML={{ __html: quoteSimpleMarkup }} suppressHydrationWarning />
        </div>

        <div className="ip-wrap afa-after">
          <section id="faqs" className="afa-sec afa-faqs" aria-labelledby="faqs-h">
            <h2 id="faqs-h">{c.faqs.title}</h2>
            <p className="afa-intro">{c.faqs.intro}</p>
            <FaqCards items={c.faqs.items} />
          </section>
        </div>
      </div>

      <CtaBand
        eyebrow={c.cta.eyebrow}
        title={c.cta.title}
        text={c.cta.text}
        primary={{ label: "Get a Custom Quote", href: "#quote" }}
        secondary={{ label: "Email sales@packlegacy.com", href: "mailto:sales@packlegacy.com" }}
      />
      <MagneticBoxesScript />
    </InfoShell>
  );
}
