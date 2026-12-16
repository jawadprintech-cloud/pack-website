// Builds an industry page (Food Boxes, Cosmetic Boxes …) from data/categories.ts and the product catalog.
import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import CategoryPage from "@/components/category/CategoryPage";
import { allProducts } from "@/components/product/ProductPage";
import { categories } from "@/data/categories";
import { JsonLd, breadcrumbSchema, faqSchema, ratingSchema } from "@/lib/schema";

export function industryMetadata(slug: string): Metadata {
  const c = categories[slug];
  const path = `/${c.slug}/`;
  // Sharing image: the category's own, the first product's photo, or the first style card's. withSeo adds the default if there's none.
  const image = c.shareImage || c.products.map((s) => allProducts.find((p) => p.slug === s)?.gallery[0]).find(Boolean) || c.customCards?.[0]?.img;
  return withSeo(path, {
    title: c.metaTitle,
    description: c.metaDescription,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, title: c.metaTitle, description: c.metaDescription, images: image ? [image] : [] },
  });
}

/** Category pages whose quote form uses Poppins, like the product pages (owner, 2026-12-16). */
const POPPINS_QUOTE = new Set(["food-boxes", "retail-boxes", "bakery-boxes", "cbd-boxes", "gift-boxes", "cosmetic-boxes", "apparel-boxes", "jewelry-boxes"]);

export default function IndustryPage({ slug }: { slug: string }) {
  const c = categories[slug];
  // Products in the order listed for this industry; skip any not in the catalog.
  const cards = c.products.flatMap((s) => {
    const p = allProducts.find((x) => x.slug === s);
    if (!p || !p.gallery[0]) return [];
    return [{ name: p.title.replace(/^Custom\s+/, ""), href: `/product/${p.slug}/`, img: p.gallery[0], note: c.productNotes?.[p.slug] }];
  });
  // Cards without a product page open the quote form (e.g. Candle Boxes styles) or link to the page they name (Custom Boxes).
  for (const s of c.customCards ?? []) cards.push({ name: s.name, href: s.href || "#quote", img: s.img, note: undefined });
  // The Custom Boxes hub keeps its own breadcrumb wording, extra "Easy Reordering" benefit and FAQ heading.
  const hub = slug === "custom-boxes";

  const schema = [
    breadcrumbSchema([{ name: c.name, path: `/${c.slug}/` }]),
    ratingSchema(), // the page shows "4.9 customer rating"
    faqSchema(c.faqs.map((f) => ({ q: f.q, a: f.a.replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1") })), c.faqs.length), // category pages show every FAQ (see CategoryPage)
  ].filter(Boolean) as Record<string, unknown>[];

  return (
    <>
    <JsonLd data={schema} path={`/${c.slug}/`} />
    <CategoryPage
      crumb={hub ? "Custom boxes" : c.name}
      h1={c.h1}
      intro={c.intro}
      strong={c.strong}
      takeaway={c.takeaway}
      grid={{ title: c.gridTitle, intro: c.gridIntro, cards }}
      why={{ title: c.whyTitle, intro: c.whyIntro, bullets: c.whyBullets, reorder: hub, headings: hub }}
      content={{ title: c.contentTitle, intro: c.contentIntro, img: c.contentImg, blocks: c.sections, article: c.blocks }}
      specs={c.specs}
      faqs={c.faqs}
      maxFaqs={c.faqs.length}
      moqLabel={c.moqLabel}
      path={`/${c.slug}/`}
      quotePoppins={POPPINS_QUOTE.has(c.slug)}
      faqTitle={hub ? <>Frequently <em>Asked</em> Question</> : undefined}
    />
    </>
  );
}
