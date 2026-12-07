// The site's one closing call-to-action banner (green gradient box, white text, red + outline buttons).
// Every page's banner renders through this so they all look the same; each page passes its own text and links.
// Styles: styles/cta-banner.css (loaded site-wide from app/layout.tsx).
import type { ReactNode } from "react";

export type CtaButton = { label: ReactNode; href: string };

const Arrow = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
  </svg>
);

export default function CtaBanner({
  eyebrow,
  title,
  titleId,
  text,
  primary,
  secondary,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  /** id for the heading, so the page's surrounding <section aria-labelledby> keeps pointing at it. */
  titleId?: string;
  text?: ReactNode;
  primary: CtaButton;
  secondary?: CtaButton | null;
}) {
  return (
    <div className="pl-cta">
      <div className="pl-cta-copy">
        {eyebrow && <p className="pl-cta-eyebrow">{eyebrow}</p>}
        <h2 className="pl-cta-title" id={titleId}>{title}</h2>
        {text && <p className="pl-cta-text">{text}</p>}
      </div>
      <div className="pl-cta-actions">
        <a className="pl-cta-btn pl-cta-btn-primary" href={primary.href}>{primary.label} <Arrow /></a>
        {secondary && <a className="pl-cta-btn pl-cta-btn-outline" href={secondary.href}>{secondary.label}</a>}
      </div>
    </div>
  );
}
