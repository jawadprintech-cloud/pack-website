import type { Metadata } from "next";
import { withSeo } from "@/lib/seo";
import ToolkitShell from "@/components/tools/ToolkitShell";
import toolsHtml from "@/data/toolkit/tools";
import chromeExtension from "@/data/toolkit/chrome-extension";
import { JsonLd } from "@/lib/schema";

export const metadata: Metadata = withSeo("/tools/", {
  alternates: { canonical: "/tools/" },
  title: "Free Packaging Tools | Pack Legacy",
  description: "Use our free packaging tools to find the right sizes, weight, material, GSM, and Mylar bag sizes, and add QR codes, barcodes, and more.",
});

// The Chrome extension banner sits under the tool grid, inside the page body.
const html = toolsHtml.replace(/<\/main>$/, chromeExtension + "</main>");

export default function ToolkitPage() {
  return <><JsonLd data={[]} path="/tools/" /><ToolkitShell html={html} script="/toolkit/directory.js" /></>;
}
