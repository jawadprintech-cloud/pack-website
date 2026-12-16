// A category page's dieline template, with the page's heading on it: /pages/dielines/<category>/<name>-dieline-template.pdf.
// Built for every category page when the site is built (lib/dieline-pdf/pages.ts); lib/dielines.ts links to it.
import { dielinePage, dielinePages, dielinePdf, pdfResponse } from "@/lib/dieline-pdf/pages";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return dielinePages()
    .filter((p) => !p.path.startsWith("/product/"))
    .map((p) => ({ category: p.path.split("/")[1], file: p.file }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ category: string; file: string }> }) {
  const { category, file } = await params;
  const page = dielinePage(`/${category}/`);
  if (!page || page.file !== file) return new Response("Not found", { status: 404 });
  return pdfResponse(await dielinePdf(page));
}
