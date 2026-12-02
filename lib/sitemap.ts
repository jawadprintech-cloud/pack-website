// XML sitemap builders for app/sitemap_index.xml, app/page-sitemap.xml, app/product-sitemap.xml and app/post-sitemap.xml.
// <lastmod> is the date a page's content last changed: a product's or category's `updated`, a blog post's `date`, or
// `updated` in STATIC_PAGES (lib/site.ts). Pages without a known date get no <lastmod>; the deploy time is never used,
// so a new deploy does not make every page look changed.
import products from "@/data/products.json";
import { blogPosts } from "@/data/blog-posts";
import { toolkitPages } from "@/data/toolkit";
import { customPages } from "@/lib/customPages";
import { isNoindex } from "@/lib/seo";
import { CATEGORY_PAGES, SITE_URL, STATIC_PAGES, absUrl } from "@/lib/site";

type Entry = { loc: string; lastmod?: string; priority?: number; images?: string[] };

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A real YYYY-MM-DD date, or undefined. */
const day = (d: unknown) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : undefined);
const newest = (dates: (string | undefined)[]) => dates.reduce<string | undefined>((m, d) => (d && (!m || d > m) ? d : m), undefined);

export const SITEMAPS = ["page-sitemap.xml", "product-sitemap.xml", "post-sitemap.xml"] as const;

export function xmlResponse(body: string) {
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

const visible = (entries: Entry[]) => entries.filter((e) => !isNoindex(e.loc.slice(SITE_URL.length)));

function pageEntries(): Entry[] {
  return [
    ...STATIC_PAGES.map((p) => ({
      loc: absUrl(p.path),
      // The blog index changes whenever a post is added.
      lastmod: p.path === "/blog/" ? newest(blogPosts.map((b) => day(b.date))) : day(p.updated),
      priority: p.priority,
    })),
    ...CATEGORY_PAGES.map((p) => ({ loc: absUrl(p.path), lastmod: day(p.updated), priority: 0.8 })),
    ...["", ...Object.keys(toolkitPages).map((t) => `${t}/`)].map((t) => ({ loc: absUrl(`/tools/${t}`), priority: 0.6 })),
    ...customPages.map((p) => ({ loc: absUrl(`/${p.slug}/`), priority: 0.6 })),
  ];
}
// Product page URLs only, no image entries.
const productEntries = (): Entry[] =>
  (products as { slug: string; updated?: string }[]).map((p) => ({ loc: absUrl(`/product/${p.slug}/`), lastmod: day(p.updated), priority: 0.8 }));
const postEntries = (): Entry[] => blogPosts.map((p) => ({ loc: absUrl(`/blog/${p.slug}/`), lastmod: day(p.date), priority: 0.6, images: [p.image] }));

const ENTRIES: Record<(typeof SITEMAPS)[number], () => Entry[]> = {
  "page-sitemap.xml": pageEntries,
  "product-sitemap.xml": productEntries,
  "post-sitemap.xml": postEntries,
};

export function sitemapIndex() {
  const items = SITEMAPS.map((f) => {
    // A sitemap changed when the newest page in it changed.
    const lastmod = newest(visible(ENTRIES[f]()).map((e) => e.lastmod));
    return `<sitemap><loc>${xmlEsc(absUrl(`/${f}`))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</sitemap>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>\n`;
}

function urlset(entries: Entry[]) {
  const urls = visible(entries)
    .map((e) => {
      const img = (e.images || []).map((i) => `<image:image><image:loc>${xmlEsc(absUrl(i))}</image:loc></image:image>`).join("");
      return `<url><loc>${xmlEsc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}${e.priority !== undefined ? `<priority>${e.priority.toFixed(1)}</priority>` : ""}${img}</url>`;
    })
    .join("");
  const imageNs = entries.some((e) => e.images?.length) ? ` xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${imageNs}>${urls}</urlset>\n`;
}

/** Company, help and policy pages plus category pages. */
export const pageSitemap = () => urlset(pageEntries());
export const productSitemap = () => urlset(productEntries());
export const postSitemap = () => urlset(postEntries());
