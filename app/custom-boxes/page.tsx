import IndustryPage, { industryMetadata } from "@/components/category/IndustryPage";

// The content is in data/categories.ts ("custom-boxes") and is edited under Categories in the dashboard.
export const metadata = industryMetadata("custom-boxes");

export default function CustomBoxesPage() {
  return <IndustryPage slug="custom-boxes" />;
}
