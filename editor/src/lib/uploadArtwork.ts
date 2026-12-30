import type { ImageElement } from "../../shared/design";
import { api } from "./api";
import { prepareUpload, type ImageCache } from "./images";

export type UploadedArtwork = Pick<ImageElement, "assetId" | "originalAssetId" | "fileName" | "mime" | "pxWidth" | "pxHeight">;

/** Validate, upload (original + preview) and cache one artwork file. Shared by the Upload tab, paste and drop. */
export async function uploadArtwork(file: File, maxUploadMb: number, images: ImageCache): Promise<UploadedArtwork> {
  const prep = await prepareUpload(file, maxUploadMb);
  const [orig, prev] = await Promise.all([api.uploadAsset(prep.original, file.name), api.uploadAsset(prep.preview, `preview-${file.name}`)]);
  images.prime(prev.id, prep.preview);
  return { assetId: prev.id, originalAssetId: orig.id, fileName: file.name, mime: prep.mime, pxWidth: prep.pxWidth, pxHeight: prep.pxHeight };
}

/** Pasted screenshots and copied images have no useful name: give them one with the right extension. */
export function namedFile(f: File): File {
  if (f.name && f.name !== "image.png" && f.name !== "blob") return f;
  const ext = f.type === "image/jpeg" ? "jpg" : f.type === "image/webp" ? "webp" : f.type === "application/pdf" ? "pdf" : "png";
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  return new File([f], `pasted-${stamp}.${ext}`, { type: f.type });
}
