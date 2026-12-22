"use client";
// Fades content up as it scrolls into view on /custom-box-design/. Cards that share a parent cascade in.
// Nothing is hidden until this runs, and nothing moves with reduced motion. Styles: .bd-r in styles/box-design.css.
import { useEffect } from "react";

const TARGETS = [
  ".afa-sec > h2", ".st-intro", ".st-takeaway", ".bd-groups > li", ".bd-group-head", ".bd-styles > li", ".bd-steps > li",
  ".bd-tools > div", ".bd-features > li", ".bd-table-wrap", ".bd-tips > li", ".bd-audience > li", ".faqc-card",
].map((s) => `.plbd ${s}`).join(", ");

export default function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const els = [...document.querySelectorAll<HTMLElement>(TARGETS)];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement;
        el.classList.add("is-in");
        io.unobserve(el);
        // Afterwards drop the reveal styles, so the cards' own hover effects work normally.
        window.setTimeout(() => { el.classList.remove("bd-r", "is-in"); el.style.transitionDelay = ""; }, 1100);
      }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    els.forEach((el) => {
      // Only content below the fold: what is already on screen stays put.
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      const siblings = el.parentElement ? [...el.parentElement.children].filter((c) => els.includes(c as HTMLElement)) : [];
      const i = siblings.indexOf(el);
      if (i > 0) el.style.transitionDelay = `${Math.min(i % 6, 5) * 70}ms`;
      el.classList.add("bd-r");
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return null;
}
