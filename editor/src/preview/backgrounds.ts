/**
 * Surfaces the 3D box can sit on. Each is painted procedurally once (no image downloads), used as the
 * preview backdrop and composited under the box when a mockup image is exported. The box itself is
 * always rendered by the editor, so artwork colours stay exact on any background.
 */
export interface Backdrop {
  id: string;
  name: string;
  /** Dark backdrops get light UI hints. */
  dark?: boolean;
}

export const BACKDROPS: Backdrop[] = [
  { id: "studio", name: "Studio grey" },
  { id: "white", name: "Linen white" },
  { id: "kraft", name: "Kraft" },
  { id: "cocoa", name: "Cocoa paper", dark: true },
  { id: "marble", name: "Marble" },
  { id: "concrete", name: "Concrete" },
  { id: "sage", name: "Sage" },
  { id: "blush", name: "Blush" },
  { id: "charcoal", name: "Charcoal", dark: true },
];

const W = 1200, H = 900;
const cache = new Map<string, HTMLCanvasElement>();

/** Small deterministic PRNG so textures look the same every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function grain(g: CanvasRenderingContext2D, amount: number, seed: number, dark = false) {
  const img = g.getImageData(0, 0, W, H);
  const r = rng(seed);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount * (dark ? 0.6 : 1);
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function fibres(g: CanvasRenderingContext2D, color: string, count: number, seed: number) {
  const r = rng(seed);
  g.strokeStyle = color;
  for (let i = 0; i < count; i++) {
    g.globalAlpha = 0.05 + r() * 0.12;
    g.lineWidth = 0.5 + r() * 1.2;
    const x = r() * W, y = r() * H, a = r() * Math.PI, l = 6 + r() * 26;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Soft light from above: brighter centre-top, darker corners (like the studio backdrop). */
function light(g: CanvasRenderingContext2D, strength: number) {
  const v = g.createRadialGradient(W / 2, H * 0.38, 0, W / 2, H * 0.38, W * 0.75);
  v.addColorStop(0, `rgba(255,255,255,${0.18 * strength})`);
  v.addColorStop(0.55, "rgba(255,255,255,0)");
  v.addColorStop(1, `rgba(0,0,0,${0.22 * strength})`);
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
}

function paint(id: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const flat = (hex: string) => {
    g.fillStyle = hex;
    g.fillRect(0, 0, W, H);
  };
  switch (id) {
    case "white":
      flat("#f3efe8");
      fibres(g, "#b8ab96", 2600, 7);
      grain(g, 10, 3);
      light(g, 0.8);
      break;
    case "kraft":
      flat("#c39a6b");
      fibres(g, "#6e4a26", 5200, 11);
      fibres(g, "#f1d6b0", 1800, 12);
      grain(g, 16, 5);
      light(g, 1);
      break;
    case "cocoa":
      flat("#6b4c3b");
      fibres(g, "#2e1d14", 3800, 21);
      fibres(g, "#a37c63", 1400, 22);
      grain(g, 14, 9, true);
      light(g, 1.1);
      break;
    case "marble": {
      flat("#eeedeb");
      const r = rng(31);
      for (let v = 0; v < 9; v++) {
        g.strokeStyle = v % 3 ? "rgba(120,120,130,0.16)" : "rgba(90,90,100,0.28)";
        g.lineWidth = v % 3 ? 1 : 2.2;
        g.beginPath();
        let x = -50, y = r() * H;
        const slope = (r() - 0.3) * 0.9;
        g.moveTo(x, y);
        while (x < W + 50) {
          x += 18 + r() * 22;
          y += slope * 24 + (r() - 0.5) * 34;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.filter = "blur(1.2px)";
      g.drawImage(c, 0, 0);
      g.filter = "none";
      grain(g, 6, 13);
      light(g, 0.7);
      break;
    }
    case "concrete": {
      flat("#a3a19d");
      const r = rng(41);
      for (let i = 0; i < 260; i++) {
        const x = r() * W, y = r() * H, rad = 20 + r() * 120;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        const tone = r() > 0.5 ? "255,255,255" : "40,40,40";
        gr.addColorStop(0, `rgba(${tone},${0.03 + r() * 0.05})`);
        gr.addColorStop(1, `rgba(${tone},0)`);
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(30,30,30,${0.08 + r() * 0.18})`;
        g.beginPath();
        g.arc(r() * W, r() * H, 0.6 + r() * 1.6, 0, Math.PI * 2);
        g.fill();
      }
      grain(g, 22, 15);
      light(g, 1);
      break;
    }
    case "sage":
      flat("#aebba4");
      grain(g, 9, 17);
      light(g, 1);
      break;
    case "blush":
      flat("#e7c3bd");
      grain(g, 8, 19);
      light(g, 0.9);
      break;
    case "charcoal":
      flat("#2a2c30");
      grain(g, 10, 23, true);
      light(g, 1.3);
      break;
    default: {
      // Studio grey: the editor's standard backdrop.
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, "#bdbdbd");
      gr.addColorStop(0.5, "#d0d0d0");
      gr.addColorStop(1, "#e1e1e1");
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
  }
  return c;
}

export function backdropCanvas(id: string): HTMLCanvasElement {
  let c = cache.get(id);
  if (!c) {
    c = paint(id);
    cache.set(id, c);
  }
  return c;
}

const urlCache = new Map<string, string>();
export function backdropUrl(id: string): string {
  let u = urlCache.get(id);
  if (!u) {
    u = backdropCanvas(id).toDataURL("image/jpeg", 0.86);
    urlCache.set(id, u);
  }
  return u;
}

/** Draw `src` to cover a w×h area (like CSS background-size: cover). */
export function drawCover(g: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, w: number, h: number) {
  const k = Math.max(w / src.width, h / src.height);
  const dw = src.width * k, dh = src.height * k;
  g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

// ------------------------------------------------------------------ user photos (kept in this browser)
const PHOTOS_KEY = "bb-3d-photos";
const MAX_PHOTOS = 4;

export function loadPhotos(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(PHOTOS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.startsWith("data:image/")).slice(0, MAX_PHOTOS) : [];
  } catch {
    return [];
  }
}

export function savePhotos(list: string[]): boolean {
  try {
    localStorage.setItem(PHOTOS_KEY, JSON.stringify(list.slice(0, MAX_PHOTOS)));
    return true;
  } catch {
    return false;
  }
}

/** Downscale a photo to a JPEG data URL small enough to keep in browser storage. */
export async function photoToDataUrl(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPEG, PNG or WebP photo.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("This photo could not be read.");
  }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL("image/jpeg", 0.82);
}

export const MAX_BACKDROP_PHOTOS = MAX_PHOTOS;
