// npm run dielines -- <folder> [--svg]: previews of the drawn dieline templates (data/dieline-templates.json) as PDFs, and
// SVGs with --svg, in <folder>. Useful after changing a structure or a sample size in lib/dieline-pdf/generator.mjs or the
// JSON. The site itself builds each page's PDF, under the page's own name, in app/pages/dielines (see lib/dielines.ts):
// nothing here needs to be committed.
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileNameFor, renderTemplate, toSvg } from "../lib/dieline-pdf/generator.mjs";

const folder = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!folder) {
  console.error("Usage: npm run dielines -- <folder> [--svg]");
  process.exit(1);
}
const entries = JSON.parse(await fs.readFile(path.join(process.cwd(), "data", "dieline-templates.json"), "utf8"));
await fs.mkdir(folder, { recursive: true });
for (const entry of entries) {
  const file = fileNameFor(entry.name);
  const { bytes, data } = await renderTemplate(entry);
  await fs.writeFile(path.join(folder, file), bytes);
  if (process.argv.includes("--svg")) await fs.writeFile(path.join(folder, file.replace(/\.pdf$/, ".svg")), toSvg(data));
  console.log(`${file}  ${Math.round(data.pageW)} × ${Math.round(data.pageH)} mm  ${(bytes.length / 1024).toFixed(0)} KB`);
}
console.log(`dielines: ${entries.length} previews in ${folder}`);
