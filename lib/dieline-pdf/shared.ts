// Puts a page's own name on one of the shared dieline PDFs in public/pages/dielines/ (lib/dielines.ts decides which one a
// page uses). The drawing, page size and layout stay as they are: only the heading changes, and the PDF's title.
//
// The shared files come in three layouts, measured from the files themselves (PDF points, origin bottom left):
// - "info": the older supplier sheets (Mailer, Reverse Tuck End …). They have no heading, so one is added above the
//   "Inside dimensions" row, in the empty top margin, at 1.6 × the size of that row's text.
// - "rigid": the sheets drawn from the box editor (Magnetic Closure, Book …). Their heading ("Magnetic Closure Box Dieline")
//   is taken out of the page (so it is not found by search or copy either) and the page's name is written in its place,
//   at the same position and size.
// - "top": the owner's sheets with only the logo at the top (Blind, Counter Display, Dispenser, Perforated, the bags) or no logo (Pyramid). The name goes
//   in the empty top-left corner, above the drawing.
// - "badge": the owner's Display Box sheet. Its red "Display Box" tab is redrawn with the page's name.
// A shared file that is not listed here (a new one) keeps its drawing as it is and only gets the page's name as its title.
import { promises as fs } from "node:fs";
import path from "node:path";
import { PDFArray, PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream, rgb, type PDFFont, type PDFPage } from "pdf-lib";

type InfoLayout = { kind: "info"; x: number; y: number; size: number };
type RigidLayout = { kind: "rigid"; baseline: number; oldWidth: number; legendX: number };
type BadgeLayout = { kind: "badge" };
type TopLayout = { kind: "top" };
type Layout = InfoLayout | RigidLayout | BadgeLayout | TopLayout;

const LAYOUTS: Record<string, Layout> = {
  // x, y: where the "Inside dimensions" row starts; size: its text size. Cereal and Pillow have no info rows.
  "Auto-Lock-Box-Dieline": { kind: "info", x: 18.09, y: 271.18, size: 2.42 },
  "Cereal-Box-Dieline": { kind: "info", x: 13, y: 270.5, size: 2.8 },
  "Mailer-Box-Dieline": { kind: "info", x: 13.53, y: 272.08, size: 2.69 },
  "Pillow-Box-Dieline": { kind: "info", x: 13, y: 270.5, size: 2.8 },
  "Pizza-Box-Dieline": { kind: "info", x: 13.01, y: 270.96, size: 2.77 },
  "Reverse-Tuckend-Box-Dieline": { kind: "info", x: 12.73, y: 272.73, size: 2.81 },
  "Shipping-Box-Dieline": { kind: "info", x: 6.97, y: 272.87, size: 2.89 },
  "Snap-Lock-Box-Dieline": { kind: "info", x: 10.57, y: 270.33, size: 3 },
  "Straight-Box-Dieline": { kind: "info", x: 14.67, y: 273.48, size: 2.87 },
  "Two-Piece-Box-Dieline": { kind: "info", x: 11.71, y: 270.38, size: 2.69 },
  // baseline and width of the old heading (17 pt bold at x 34); legendX: where the BLEED / TRIM / CREASE legend starts.
  "Magnetic-Closure-Box-Dieline": { kind: "rigid", baseline: 1590.07, oldWidth: 239.03, legendX: 1445.66 },
  "Book-Box-Dieline": { kind: "rigid", baseline: 920.95, oldWidth: 139.82, legendX: 2063.6 },
  "Collapsible-Rigid-Box-Dieline": { kind: "rigid", baseline: 2043.91, oldWidth: 235.24, legendX: 2012.59 },
  "Flip-Top-Box-Dieline": { kind: "rigid", baseline: 835.99, oldWidth: 162.15, legendX: 436.52 },
  "Match-Slide-Box-Dieline": { kind: "rigid", baseline: 784.87, oldWidth: 191.79, legendX: 498.89 },
  "Rigid-Drawer-Box-Dieline": { kind: "rigid", baseline: 1232.95, oldWidth: 202.19, legendX: 1037.48 },
  "Shoulder-Neck-Rigid-Box-Dieline": { kind: "rigid", baseline: 1295.11, oldWidth: 263.59, legendX: 1641.25 },
  "Display-Box-Dieline": { kind: "badge" },
  "Blind-Box-Dieline": { kind: "top" },
  "Counter-Display-Box-Dieline": { kind: "top" },
  "Dispenser-Display-Box-Dieline": { kind: "top" },
  "Perforated-Display-Box-Dieline": { kind: "top" },
  "Mylar-Bag-Dieline": { kind: "top" },
  "Mylar-Bag-Window-Dieline": { kind: "top" },
  "Coffee-Bag-Dieline": { kind: "top" },
  "Pyramid-Box-Dieline": { kind: "top" },
};

const INK = rgb(0.0667, 0.0667, 0.0667); // the rigid sheets' heading colour
const BADGE_RED = rgb(0xed / 255, 0x1d / 255, 0x24 / 255);

/** The largest size, up to `size`, at which `text` fits in `max` points. */
const fit = (font: PDFFont, text: string, size: number, max: number) => Math.min(size, (max / font.widthOfTextAtSize(text, 1)) * 0.999);

/** Takes the rigid sheets' heading (the one 22.67-unit text block, drawn as 17 pt) out of the page. false: not found. */
function dropRigidHeading(doc: PDFDocument, page: PDFPage): boolean {
  const contents = page.node.Contents();
  const refs = contents instanceof PDFArray ? contents.asArray() : [page.node.get(PDFName.of("Contents"))];
  for (const [i, ref] of refs.entries()) {
    const stream = doc.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) continue;
    const text = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
    const block = text.match(/BT\s*\/F\d+\s+22\.67\s+Tf[\s\S]*?ET/);
    if (!block) continue;
    const next = doc.context.register(doc.context.flateStream(Buffer.from(text.replace(block[0], ""), "latin1")));
    if (contents instanceof PDFArray) contents.set(i, next);
    else page.node.set(PDFName.of("Contents"), next);
    return true;
  }
  return false;
}

function heading(doc: PDFDocument, page: PDFPage, layout: Layout, name: string, title: string, fonts: { bold: PDFFont; regular: PDFFont }) {
  const { width, height } = page.getSize();
  if (layout.kind === "info") {
    // Above the info rows, clear of the logo in the top right corner.
    const size = fit(fonts.bold, title, layout.size * 1.6, width * 0.66 - layout.x);
    page.drawText(title, { x: layout.x, y: layout.y + layout.size * 2.1, size, font: fonts.bold, color: INK });
  } else if (layout.kind === "top") {
    // 596 × 431 pt sheets: the drawings start about 35 pt from the top, the logo about 430 pt from the left.
    // The Pyramid sheet is larger (true size), so its heading is larger in proportion.
    const k = width / 596;
    const size = fit(fonts.bold, title, 10 * k, (410 - 18.6) * k);
    page.drawText(title, { x: 18.6 * k, y: height - 17.7 * k, size, font: fonts.bold, color: INK });
  } else if (layout.kind === "rigid") {
    const x = 34.01;
    // If the heading cannot be taken out (a replaced file), it is covered with white instead.
    if (!dropRigidHeading(doc, page)) page.drawRectangle({ x: x - 3, y: layout.baseline - 5.5, width: layout.oldWidth + 6, height: 23, color: rgb(1, 1, 1) });
    const size = fit(fonts.bold, title, 17, layout.legendX - x - 24);
    page.drawText(title, { x, y: layout.baseline, size, font: fonts.bold, color: INK });
  } else {
    // The tab shows the name only, as the original did ("Display Box"). It is 66.6 pt high and at least 257 pt wide (as
    // drawn), and stops short of the first dimension label (x 534); the dark fold under it stays.
    const size = fit(fonts.regular, name, 36, 440);
    const tabW = Math.max(257, fonts.regular.widthOfTextAtSize(name, size) + 50);
    page.drawRectangle({ x: 0, y: height - 66.6, width: tabW, height: 66.6, color: BADGE_RED });
    page.drawText(name, { x: 25, y: height - 48.6, size, font: fonts.regular, color: rgb(1, 1, 1) });
  }
}

/**
 * The shared PDF `file` (its name in public/pages/dielines/, without .pdf) with the page's name on it.
 * name: the product or category name ("Custom Cream Boxes"); the heading and title read "<name> Dieline Template".
 */
export async function namedSharedTemplate(file: string, name: string): Promise<Uint8Array> {
  const bytes = await fs.readFile(path.join(process.cwd(), "public", "pages", "dielines", `${file}.pdf`));
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const title = `${name} Dieline Template`;
  const layout = LAYOUTS[file];
  if (layout) {
    const fonts = { bold: await doc.embedFont(StandardFonts.HelveticaBold), regular: await doc.embedFont(StandardFonts.Helvetica) };
    heading(doc, doc.getPage(0), layout, name, title, fonts);
  }
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setSubject("Illustrative, customizable dieline template with sample dimensions; not a production-ready file.");
  doc.setKeywords([name, "dieline template", "packaging", "Pack Legacy"]);
  doc.setAuthor("Pack Legacy");
  doc.setCreator("Pack Legacy (packlegacy.com)");
  const stamp = new Date("2026-12-16T00:00:00Z"); // fixed, so the same page always gets the same file
  doc.setCreationDate(stamp);
  doc.setModificationDate(stamp);
  return doc.save();
}
