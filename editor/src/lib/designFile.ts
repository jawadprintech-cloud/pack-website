/**
 * Design files: a single .json holding the design and (optionally) its artwork, so a design can be
 * kept on disk, emailed, or opened on another device or site without the project link.
 */
import type { ResolvedCatalog } from "../../shared/catalog";
import type { Design, DesignElement, ImageElement } from "../../shared/design";
import { api, assetUrl, DEMO } from "./api";
import { demoAssets } from "./demo";
import { prepareUpload, type ImageCache } from "./images";

export const DESIGN_FILE_FORMAT = "packlegacy-design";

interface EmbeddedAsset {
  mime: string;
  fileName: string;
  /** Base64 data URL. */
  data: string;
}

export interface DesignFile {
  format: typeof DESIGN_FILE_FORMAT;
  version: 1;
  savedAt: string;
  design: Design;
  /** Artwork by asset id (preview and original upload). */
  assets: Record<string, EmbeddedAsset>;
}

const allImages = (d: Design): ImageElement[] =>
  [...d.elements, ...(d.inside?.elements ?? [])].filter((e): e is ImageElement => e.type === "image");

async function fetchAsset(id: string): Promise<Blob> {
  const url = DEMO ? await demoAssets.restore(id) : assetUrl(id);
  if (!url) throw new Error("missing");
  const res = await fetch(url);
  if (!res.ok) throw new Error("missing");
  return res.blob();
}

const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read artwork."));
    r.readAsDataURL(b);
  });

async function fromDataUrl(s: string): Promise<Blob> {
  if (!/^data:[\w.+/-]+;base64,/.test(s)) throw new Error("Invalid embedded file.");
  return (await fetch(s)).blob();
}

/** Build the design file. Artwork that can no longer be loaded is left out (reported in `missing`). */
export async function exportDesignFile(design: Design, withArtwork = true): Promise<{ blob: Blob; missing: string[] }> {
  const assets: Record<string, EmbeddedAsset> = {};
  const missing: string[] = [];
  if (withArtwork) {
    for (const el of allImages(design)) {
      for (const [id, mime] of [
        [el.assetId, ""],
        [el.originalAssetId, el.mime],
      ] as const) {
        if (assets[id]) continue;
        try {
          const blob = await fetchAsset(id);
          assets[id] = { mime: mime || blob.type, fileName: el.fileName, data: await toDataUrl(blob) };
        } catch {
          if (!missing.includes(el.fileName)) missing.push(el.fileName);
        }
      }
    }
  }
  const file: DesignFile = { format: DESIGN_FILE_FORMAT, version: 1, savedAt: new Date().toISOString(), design, assets };
  return { blob: new Blob([JSON.stringify(file)], { type: "application/json" }), missing };
}

export interface OpenResult {
  design: Design;
  /** Artwork files that could not be restored (their items were removed). */
  missing: string[];
}

/**
 * Read a design file (or a bare design JSON). Artwork is restored from the file itself, from
 * matching image files picked alongside it (by file name), or from this site if it already has it.
 */
export async function openDesignFile(
  json: File,
  artworkFiles: File[],
  catalog: ResolvedCatalog,
  images: ImageCache,
  onProgress?: (msg: string) => void,
): Promise<OpenResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(await json.text());
  } catch {
    throw new Error(`"${json.name}" is not a design file (it is not valid JSON).`);
  }
  const obj = raw as Partial<DesignFile> & { design?: unknown };
  const candidate = obj && typeof obj === "object" && "design" in obj ? obj.design : raw;
  const { designSchema } = await import("../../server/schemas");
  const parsed = designSchema.safeParse(candidate);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new Error(`"${json.name}" is not a valid design file (${i.path.join(".") || "data"}: ${i.message}).`);
  }
  const design = parsed.data as Design;
  if (!catalog.templates.some((t) => t.id === design.styleId)) throw new Error(`This design uses a box style ("${design.styleId}") that is not available here.`);
  const embedded = (obj.format === DESIGN_FILE_FORMAT && obj.assets && typeof obj.assets === "object" ? obj.assets : {}) as Record<string, EmbeddedAsset>;

  const remap = new Map<string, string | null>();
  const byName = new Map(artworkFiles.map((f) => [f.name.toLowerCase(), f]));
  const missing: string[] = [];

  async function restore(el: ImageElement): Promise<ImageElement | null> {
    const key = `${el.assetId}|${el.originalAssetId}`;
    if (remap.has(key)) {
      const v = remap.get(key);
      if (!v) return null;
      const [assetId, originalAssetId] = v.split("|");
      return { ...el, assetId, originalAssetId };
    }
    onProgress?.(`Restoring ${el.fileName}…`);
    let result: { assetId: string; originalAssetId: string } | null = null;
    try {
      const prev = embedded[el.assetId], orig = embedded[el.originalAssetId];
      if (prev && orig) {
        const [pb, ob] = await Promise.all([fromDataUrl(prev.data), fromDataUrl(orig.data)]);
        const [p, o] = await Promise.all([api.uploadAsset(pb, `preview-${el.fileName}`), api.uploadAsset(ob, el.fileName)]);
        images.prime(p.id, pb);
        result = { assetId: p.id, originalAssetId: o.id };
      } else if (byName.has(el.fileName.toLowerCase())) {
        const f = byName.get(el.fileName.toLowerCase())!;
        const prep = await prepareUpload(f, catalog.settings.maxUploadMb);
        const [o, p] = await Promise.all([api.uploadAsset(prep.original, f.name), api.uploadAsset(prep.preview, `preview-${f.name}`)]);
        images.prime(p.id, prep.preview);
        result = { assetId: p.id, originalAssetId: o.id };
      } else {
        // Same site: the files may still be here.
        await Promise.all([fetchAsset(el.assetId), fetchAsset(el.originalAssetId)]);
        result = { assetId: el.assetId, originalAssetId: el.originalAssetId };
      }
    } catch {
      result = null;
    }
    remap.set(key, result ? `${result.assetId}|${result.originalAssetId}` : null);
    if (!result) {
      if (!missing.includes(el.fileName)) missing.push(el.fileName);
      return null;
    }
    return { ...el, ...result };
  }

  const fix = async (els: DesignElement[]) => {
    const out: DesignElement[] = [];
    for (const el of els) {
      if (el.type !== "image") out.push(el);
      else {
        const r = await restore(el);
        if (r) out.push(r);
      }
    }
    return out;
  };
  const next: Design = { ...design, elements: await fix(design.elements) };
  if (design.inside) next.inside = { ...design.inside, elements: await fix(design.inside.elements) };
  return { design: next, missing };
}
