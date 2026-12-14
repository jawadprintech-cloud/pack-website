import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE, INDEXABLE, SITE_URL } from "@/lib/site";
import { JsonLd, organizationSchema, websiteSchema } from "@/lib/schema";
import { BodySnippets, HeadSnippets, TargetedSnippets } from "@/lib/snippets";
import PhoneFieldGuard from "@/components/PhoneFieldGuard";
import "../styles/fonts.css";
import "./globals.css";
import "../styles/pl-header.css";
import "../styles/pl-topbar.css";
import "../styles/pl-footer.css";
import "../styles/faq-cards.css";
import "../styles/insta-marquee.css";
import "../styles/cta-banner.css";

// Looping decorative animations (hero drift, review marquee, floating cards) wait until the visitor scrolls, taps or types,
// or 3 s after the page has loaded, so a phone spends its first seconds drawing the page (PageSpeed: LCP render delay).
// They are paused through the animation API (no change to the HTML, so React's hydration check stays clean). To resume, each
// one is restarted from its CSS, so its own CSS (hover / focus pause) applies again. One-off entrance animations are untouched.
const CALM_START = "(function(){if(!document.getAnimations)return;var held=[],done=0,ev=[\"pointerdown\",\"keydown\",\"touchstart\",\"scroll\",\"wheel\",\"mousemove\"];\ndocument.getAnimations().forEach(function(a){var t=a.effect&&a.effect.getTiming();if(t&&t.iterations===Infinity&&a.playState===\"running\"){a.pause();held.push(a)}});\nfunction go(){if(done)return;done=1;ev.forEach(function(n){removeEventListener(n,go)});held.forEach(function(a){var e=a.effect,el=e&&e.target;\nif(el&&el.style&&!e.pseudoElement){el.style.animationName=\"none\";getComputedStyle(el).animationName;el.style.animationName=\"\"}else a.play()})}\nev.forEach(function(n){addEventListener(n,go,{passive:true})});function later(){setTimeout(go,3000)}\nif(document.readyState===\"complete\")later();else addEventListener(\"load\",later)})();";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  verification: { google: "tuKRQ4eBw7WF3pw1tPDP094Mbe_vMMmwRW2iP5f9y38" },
  title: "Custom Magnetic Closure Boxes | Pack Legacy",
  description:
    "Custom magnetic closure boxes with rigid board, printed wraps, fitted inserts and premium finishes. No minimums, free design support and free shipping.",
  // Search engines may index the site only when ALLOW_INDEXING=true (see lib/site.ts).
  robots: INDEXABLE
    ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } }
    : { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { types: { "text/plain": "/llms.txt" } },
  // Only for pages that don't use withSeo (lib/seo.ts), which sets the image on every other page.
  openGraph: { images: [DEFAULT_SHARE_IMAGE] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Fonts are served from this site (styles/fonts.css); the body text weights load first. Icons are inline (components/Fa.tsx). */}
        <link rel="preload" href="/fonts/poppins-400-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/poppins-600-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <HeadSnippets />
      </head>
      <body>
        <BodySnippets at="body_start" />
        <JsonLd data={[organizationSchema(), websiteSchema()]} path="*" />
        <PhoneFieldGuard />
        {children}
        <BodySnippets at="body_end" />
        <TargetedSnippets />
        <script id="pl-calm-start" dangerouslySetInnerHTML={{ __html: CALM_START }} />
      </body>
    </html>
  );
}
