/**
 * PDF artwork: the first page is rendered in the browser with pdf.js (loaded only when a PDF is used).
 * The PDF itself is stored untouched as the original, so the print team keeps the vector file.
 */
type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;

function pdfjs(): Promise<PdfJs> {
  if (!lib) {
    lib = Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]).then(([m, w]) => {
      m.GlobalWorkerOptions.workerSrc = w.default;
      return m;
    });
    lib.catch(() => (lib = null));
  }
  return lib;
}

/** Size of the first page in PDF points (1/72 in). */
export async function pdfPageSize(data: ArrayBuffer): Promise<{ w: number; h: number; pages: number }> {
  const m = await pdfjs();
  const doc = await m.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise;
  try {
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    return { w: vp.width, h: vp.height, pages: doc.numPages };
  } finally {
    void doc.destroy();
  }
}

/**
 * Render page 1 to a canvas whose longer side is `maxPx` (transparent background, so logos
 * on a white page box keep the colour behind them only where the PDF itself paints).
 */
export async function renderPdf(data: ArrayBuffer, maxPx: number): Promise<HTMLCanvasElement> {
  const m = await pdfjs();
  const doc = await m.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise;
  try {
    const page = await doc.getPage(1);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = maxPx / Math.max(vp1.width, vp1.height);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp, background: "rgba(0,0,0,0)" }).promise;
    return canvas;
  } finally {
    void doc.destroy();
  }
}

export const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
