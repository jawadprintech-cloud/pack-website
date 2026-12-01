// Agentic Commerce (/agentic-commerce/). Layout: components/info/AiSubPage.tsx. The text is placeholder (lorem ipsum).
// Once the real text is in, turn off "noindex" for this page (data/seo-overrides.json, or its SEO settings in the
// dashboard) and add it to STATIC_PAGES in lib/site.ts, which feeds the sitemap and llms.txt.
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import AiSubPage, { type AiSubPageContent } from "@/components/info/AiSubPage";

export const metadata: Metadata = withSeo("/agentic-commerce/", {
  alternates: { canonical: "/agentic-commerce/" },
  title: "Agentic Commerce | Pack Legacy",
  description: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
});

const content: AiSubPageContent = {
  title: "Agentic Commerce",
  lead: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  overview: {
    title: "Lorem Ipsum Dolor",
    paragraphs: [
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
      "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
    ],
  },
  cards: {
    title: "Consectetur Adipiscing Elit",
    intro: "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.",
    items: [
      { title: "Lorem ipsum dolor", text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore." },
      { title: "Sit amet consectetur", text: "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo." },
      { title: "Adipiscing elit sed", text: "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla." },
      { title: "Eiusmod tempor", text: "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim." },
    ],
  },
  steps: {
    title: "Sed Do Eiusmod Tempor",
    intro: "Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit.",
    items: [
      { title: "Ut enim ad minim", text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore." },
      { title: "Quis nostrud exercitation", text: "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat." },
      { title: "Duis aute irure", text: "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur." },
    ],
  },
  faqs: {
    title: "Excepteur Sint Occaecat",
    intro: "Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet.",
    items: [
      { q: "Lorem ipsum dolor sit amet?", a: "Consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua." },
      { q: "Ut enim ad minim veniam?", a: "Quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat." },
      { q: "Duis aute irure dolor?", a: "In reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur." },
      { q: "Excepteur sint occaecat?", a: "Cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum." },
    ],
  },
  cta: {
    eyebrow: "Lorem ipsum dolor",
    title: "Lorem ipsum dolor sit amet consectetur?",
    text: "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation.",
  },
};

export default function AgenticCommercePage() {
  return <AiSubPage path="/agentic-commerce/" content={content} />;
}
