// A product's dieline template, with the product's name on it: /pages/dielines/product/<slug>/<name>-dieline-template.pdf.
// Built for every product when the site is built (lib/dieline-pdf/pages.ts); lib/dielines.ts links to it.
import { dielinePage, dielinePages, dielinePdf, pdfResponse } from "@/lib/dieline-pdf/pages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return dielinePages()
    .filter((p) => p.path.startsWith("/product/"))
    .map((p) => ({ slug: p.path.split("/")[2], file: p.file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await params;
  const page = dielinePage(`/product/${slug}/`);
  if (!page || page.file !== file) return new Response("Not found", { status: 404 });
  return pdfResponse(await dielinePdf(page));
}
