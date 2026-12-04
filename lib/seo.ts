// Per-page SEO settings saved by the dashboard (data/seo-overrides.json). Blank values keep what the page's own code says.
import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/site";
import overrides from "@/data/seo-overrides.json";

export type SeoOverride = {
  title?: string;
  description?: string;
  keywords?: string;
  canonical?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  noindex?: boolean;
  /** Links on the page are not followed by search engines (robots "nofollow"). */
  nofollow?: boolean;
  /** Custom JSON-LD, merged into the page's generated schema (lib/schemaCheck.ts). Key "*" holds the site-wide schema. */
  schema?: string;
};
export const seoOverrides = overrides as Record<string, SeoOverride>;
export const isNoindex = (path: string) => !!seoOverrides[path]?.noindex;

/**
 * A page's own openGraph replaces the layout's, so the sharing image is always set here: the dashboard's image,
 * then the page's own, then the default. Every public page's metadata should go through this.
 */
export function withSeo(path: string, base: Metadata): Metadata {
  const o = seoOverrides[path] ?? {};
  const m: Metadata = { ...base };
  if (o.title) m.title = o.title;
  if (o.description) m.description = o.description;
  if (o.keywords) m.keywords = o.keywords;
  if (o.canonical) m.alternates = { ...base.alternates, canonical: o.canonical };
  if (o.noindex || o.nofollow) m.robots = { index: !o.noindex, follow: !o.nofollow };
  const ogTitle = o.ogTitle || o.title;
  const ogDescription = o.ogDescription || o.description;
  const ownImages = [base.openGraph?.images ?? []].flat().filter(Boolean);
  m.openGraph = {
    type: "website",
    url: path,
    title: m.title ?? undefined,
    description: m.description ?? undefined,
    ...base.openGraph,
    ...(ogTitle ? { title: ogTitle } : {}),
    ...(ogDescription ? { description: ogDescription } : {}),
    images: o.ogImage ? [o.ogImage] : ownImages.length ? ownImages : [DEFAULT_SHARE_IMAGE],
  } as Metadata["openGraph"];
  if (o.ogImage) m.twitter = { card: "summary_large_image", images: [o.ogImage], ...(ogTitle ? { title: ogTitle } : {}), ...(ogDescription ? { description: ogDescription } : {}) };
  return m;
}
