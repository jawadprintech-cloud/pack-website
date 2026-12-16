// Every product and category page that offers a dieline template, with the name and source of its PDF. Read by the routes in
// app/pages/dielines, which build each page's PDF when the site is built. New products and renamed ones are picked up from
// the dashboard data (data/products.json, data/categories.ts) with no other change.
import products from "@/data/products.json";
import { categories } from "@/data/categories";
import { dielineForCategory, dielineForProduct, dielineSource, isDielinePath, templateFileName, type DielineSource } from "@/lib/dielines";
import { renderTemplate } from "./generator.mjs";
import { namedSharedTemplate } from "./shared";

export type DielinePage = { path: string; name: string; file: string; source: DielineSource };

type ProductRow = { slug: string; title: string; category?: string; dieline?: string };

function build(): DielinePage[] {
  const out: DielinePage[] = [];
  const add = (path: string, name: string, source: DielineSource | null) => {
    const clean = name.trim();
    if (clean && source) out.push({ path, name: clean, file: templateFileName(clean), source });
  };
  for (const p of products as ProductRow[]) {
    if (isDielinePath(p.dieline)) continue; // its own uploaded PDF is offered as it is
    const path = `/product/${p.slug}/`;
    add(path, p.title, dielineSource(path, dielineForProduct(p.slug, p.category || "")));
  }
  for (const c of Object.values(categories)) {
    const path = `/${c.slug}/`;
    add(path, c.h1, dielineSource(path, dielineForCategory(c.name)));
  }
  return out;
}

let cache: DielinePage[] | null = null;
export const dielinePages = () => (cache ??= build());
export const dielinePage = (path: string) => dielinePages().find((p) => p.path === path) ?? null;

/** The page's PDF, with its name on the sheet and as the PDF's title. */
export async function dielinePdf(page: DielinePage): Promise<Uint8Array> {
  if (page.source.kind === "drawn") {
    const { bytes } = await renderTemplate({ name: page.name, structure: page.source.structure, size: page.source.size });
    return bytes;
  }
  return namedSharedTemplate(page.source.file, page.name);
}

export function pdfResponse(bytes: Uint8Array) {
  // Content-Disposition (inline, or attachment with ?download=1) comes from next.config.mjs, as for every file in /pages/dielines/.
  return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf" } });
}
