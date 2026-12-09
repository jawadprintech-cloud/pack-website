// Code snippets added in the dashboard (data/snippets.json), output by app/layout.tsx.
import { createElement, type ReactNode } from "react";
import { parseFragment, serialize } from "parse5";
import list from "@/data/snippets.json";

export type Snippet = {
  id: string;
  name: string;
  type: "html" | "js" | "css";
  location: "head" | "body_start" | "body_end";
  /** Empty = every page. Otherwise page addresses; a trailing * matches everything below, e.g. /blog/* */
  pages: string[];
  active: boolean;
  code: string;
};
const all = list as unknown as Snippet[];

// In dashboard mode everything goes through the loader, which skips /admin/ so a snippet can never break the dashboard.
const adminMode = process.env.PL_ADMIN === "1";
const direct = (s: Snippet) => s.active && !s.pages.length && !adminMode;
const markup = (s: Snippet) => (s.type === "js" ? `<script>${s.code}</script>` : s.type === "css" ? `<style>${s.code}</style>` : s.code);

type Node5 = { nodeName: string; tagName?: string; value?: string; attrs?: { name: string; value: string }[]; childNodes?: Node5[] };
const PROPS: Record<string, string> = { class: "className", charset: "charSet", crossorigin: "crossOrigin", "http-equiv": "httpEquiv", referrerpolicy: "referrerPolicy", fetchpriority: "fetchPriority", nomodule: "noModule", hreflang: "hrefLang", imagesrcset: "imageSrcSet" };
const BOOL = /^(async|defer|nomodule)$/;

// Snippet scripts (analytics such as Google Analytics and Microsoft Clarity) start after the visitor's first scroll, tap,
// key press or mouse move, or 10 seconds after the page has loaded, whichever comes first. Until then they are inert
// (type="text/plain", src kept in data-src), so they do not slow the page down while it loads (PageSpeed, Core Web Vitals).
// Scripts with a data type, such as JSON-LD, are left alone.
const RUNS = (type: string | undefined) => !type || /^(text\/javascript|application\/javascript|module)$/i.test(type.trim());
/** Makes a parsed <script> inert; DELAY_LOADER brings it back to life. */
function delayScript(n: Node5) {
  if (n.tagName !== "script") return;
  const attrs = n.attrs || [];
  const type = attrs.find((a) => a.name === "type")?.value;
  if (!RUNS(type)) return;
  n.attrs = [
    ...attrs.filter((a) => a.name !== "type").map((a) => (/^(src|async|defer)$/.test(a.name) ? { name: `data-${a.name}`, value: a.value || "1" } : a)),
    ...(type ? [{ name: "data-type", value: type }] : []),
    { name: "type", value: "text/plain" },
    { name: "data-pl-delay", value: "" },
  ];
}
const DELAY_LOADER = `(function(){var done=0,ev=["pointerdown","keydown","touchstart","scroll","mousemove","wheel"];
function go(){if(done)return;done=1;ev.forEach(function(e){removeEventListener(e,go,{passive:true})});
document.querySelectorAll("script[data-pl-delay]").forEach(function(o){var s=document.createElement("script"),d=o.dataset;
for(var i=0;i<o.attributes.length;i++){var a=o.attributes[i];if(!/^(type|data-pl-delay|data-type|data-src|data-async|data-defer)$/.test(a.name))s.setAttribute(a.name,a.value)}
if(d.type)s.type=d.type;if(d.src){s.src=d.src;s.async=!!d.async;if(d.defer)s.defer=true}s.text=o.text;o.parentNode.insertBefore(s,o.nextSibling)})}
ev.forEach(function(e){addEventListener(e,go,{passive:true})});
function later(){setTimeout(go,10000)}if(document.readyState==="complete")later();else addEventListener("load",later)})();`;

/** Tags for <head>, which React needs as elements. */
function headTags(html: string, key: string): ReactNode[] {
  const root = parseFragment(html) as unknown as Node5;
  return (root.childNodes || [])
    .filter((n) => n.tagName)
    .map((n, i) => {
      delayScript(n);
      const props: Record<string, unknown> = { key: `${key}-${i}`, suppressHydrationWarning: true };
      for (const a of n.attrs || []) if (a.name !== "style") props[PROPS[a.name] || a.name] = BOOL.test(a.name) ? true : a.value;
      const inner = (n.childNodes || []).map((c) => c.value || "").join("");
      if (inner) props.dangerouslySetInnerHTML = { __html: inner };
      return createElement(n.tagName!, props);
    });
}

/** Body snippets, with their scripts made inert in the same way. */
function delayAll(html: string) {
  const root = parseFragment(html) as unknown as Node5;
  const visit = (n: Node5) => { delayScript(n); (n.childNodes || []).forEach(visit); };
  visit(root);
  return serialize(root as never);
}

export function HeadSnippets() {
  const own = all.filter((s) => direct(s));
  return (
    <>
      {own.filter((s) => s.location === "head").map((s) => headTags(markup(s), s.id))}
      {own.length > 0 && <script id="pl-snippet-loader" dangerouslySetInnerHTML={{ __html: DELAY_LOADER }} />}
    </>
  );
}

export function BodySnippets({ at }: { at: "body_start" | "body_end" }) {
  const html = all.filter((s) => direct(s) && s.location === at).map((s) => delayAll(markup(s))).join("\n");
  return html ? <div style={{ display: "contents" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} /> : null;
}

const LOADER = `(function(){var p=location.pathname.replace(/\\/?$/,"/");if(p.indexOf("/admin/")===0)return;
document.querySelectorAll("template[data-snippet]").forEach(function(t){
var pages=JSON.parse(t.dataset.pages);
if(pages.length&&!pages.some(function(x){return x.slice(-1)==="*"?p.indexOf(x.slice(0,-1))===0:x===p}))return;
var f=document.importNode(t.content,true);
f.querySelectorAll("script").forEach(function(o){var s=document.createElement("script");for(var i=0;i<o.attributes.length;i++)s.setAttribute(o.attributes[i].name,o.attributes[i].value);if(o.src&&!o.hasAttribute("async"))s.async=false;s.textContent=o.textContent;o.replaceWith(s)});
var w=t.dataset.at;if(w==="head")document.head.appendChild(f);else if(w==="body_start")document.body.insertBefore(f,document.body.firstChild);else document.body.appendChild(f)})})();`;

/** Page-specific snippets: kept inert, then placed by a small script on the pages they are meant for. */
export function TargetedSnippets() {
  const some = all.filter((s) => s.active && !direct(s));
  if (!some.length) return null;
  const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const html = some.map((s) => `<template data-snippet="${attr(s.id)}" data-at="${s.location}" data-pages="${attr(JSON.stringify(s.pages))}">${markup(s)}</template>`).join("");
  // After hydration, so React never sees the added elements as a mismatch.
  const run = `<script>addEventListener("load",function(){setTimeout(function(){${LOADER}},0)})</script>`;
  return <div hidden suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html + run }} />;
}
