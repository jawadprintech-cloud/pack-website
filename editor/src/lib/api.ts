import type { ResolvedCatalog } from "../../shared/catalog";
import type { Design } from "../../shared/design";
import { demoApi, demoAssets } from "./demo";

/** Static demo build: everything runs in the browser, no server. */
/** Address of the editor's API. Every path ends with "/": the site redirects addresses without it. */
const API = `${import.meta.env.BASE_URL}api`;

export const DEMO = import.meta.env.VITE_DEMO === "1";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection and try again.");
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error ?? `Request failed (${res.status}).`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

const json = (method: string, body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

/** Set at build time (vite.config.ts): true when deployed with a Vercel Blob store. */
declare const __BLOB_UPLOADS__: boolean;

type UploadedAsset = { id: string; url: string; mime: string; size: number };

/** Uploads straight from the browser to Vercel Blob, then registers the file with the API. */
async function uploadToBlob(blob: Blob, fileName: string, kind: "upload" | "generated"): Promise<UploadedAsset> {
  const { upload } = await import("@vercel/blob/client");
  const safe = fileName.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
  let url: string;
  try {
    ({ url } = await upload(`uploads/${safe}`, blob, {
      access: "public",
      handleUploadUrl: `${API}/blob-upload/`,
      clientPayload: kind,
      contentType: blob.type || undefined,
      multipart: blob.size > 20_000_000,
    }));
  } catch (e) {
    throw new ApiError(0, (e as Error).message || "Upload failed. Please try again.");
  }
  return request<UploadedAsset>(`${API}/assets/register/`, json("POST", { url, kind, fileName }));
}

const serverApi = {
  catalog: () => request<ResolvedCatalog>(`${API}/catalog/`),
  uploadAsset: (blob: Blob, fileName: string, kind: "upload" | "generated" = "upload") =>
    __BLOB_UPLOADS__
      ? uploadToBlob(blob, fileName, kind)
      : request<UploadedAsset>(`${API}/assets/`, {
          method: "POST",
          headers: {
            "Content-Type": blob.type || "application/octet-stream",
            "X-File-Name": encodeURIComponent(fileName),
            "X-Asset-Kind": kind,
          },
          body: blob,
        }),
  createProject: (design: Design) => request<{ id: string; updatedAt: string }>(`${API}/projects/`, json("POST", { design })),
  saveProject: (id: string, design: Design) => request<{ id: string; updatedAt: string }>(`${API}/projects/${id}/`, json("PUT", { design })),
  loadProject: (id: string) => request<{ id: string; design: Design; updatedAt: string }>(`${API}/projects/${id}/`),
  submitQuote: (body: unknown) => request<{ id: string; reference: string }>(`${API}/quotes/`, json("POST", body)),
};

export const api: typeof serverApi = DEMO ? (demoApi as unknown as typeof serverApi) : serverApi;

export const assetUrl = (id: string) => (DEMO ? (demoAssets.url(id) ?? "") : `${API}/assets/${id}/`);

// ------------------------------------------------------------------ admin
const TOKEN_KEY = "bb-admin-token";
export const adminToken = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string | null) => {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export function adminRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const t = adminToken.get();
  return request<T>(url, { ...init, headers: { ...(init.headers ?? {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) } });
}

export const adminApi = {
  login: (password: string) => request<{ token: string }>(`${API}/admin/login/`, json("POST", { password })),
  quotes: () => adminRequest<{ quotes: AdminQuoteSummary[] }>(`${API}/admin/quotes/`),
  quote: (id: string) => adminRequest<AdminQuote>(`${API}/admin/quotes/${id}/`),
  updateQuote: (id: string, patch: { status?: string; internalNotes?: string; trashed?: boolean }) =>
    adminRequest<AdminQuote>(`${API}/admin/quotes/${id}/`, json("PATCH", patch)),
  deleteQuote: (id: string) => adminRequest<{ ok: true }>(`${API}/admin/quotes/${id}/`, { method: "DELETE" }),
  emptyQuoteTrash: () => adminRequest<{ deleted: number }>(`${API}/admin/quotes/`, { method: "DELETE" }),
  catalog: () =>
    adminRequest<{ catalog: ResolvedCatalog; customTemplateIds: string[]; builtinTemplateIds: string[] }>(`${API}/admin/catalog/`),
  saveCatalog: (catalog: unknown) => adminRequest<{ ok: true }>(`${API}/admin/catalog/`, json("PUT", { catalog })),
  saveTemplate: (id: string, template: unknown) => adminRequest<{ ok: true }>(`${API}/admin/templates/${id}/`, json("PUT", { template })),
  deleteTemplate: (id: string) => adminRequest<{ ok: true }>(`${API}/admin/templates/${id}/`, { method: "DELETE" }),
};

export interface AdminQuoteSummary {
  id: string;
  reference: string;
  createdAt: string;
  status: string;
  customer: { name: string; email: string; company: string };
  quantity: number;
  styleName: string;
  dims: string;
  mockup: string;
  trashed: boolean;
}

export interface AdminQuote {
  id: string;
  reference: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  internalNotes: string;
  trashedAt?: string;
  projectId?: string;
  customer: { name: string; email: string; phone: string; company: string; country: string; address: string };
  requirements: {
    quantity: number;
    extraQuantities: number[];
    materialId: string;
    printOptionId: string;
    deadline: string;
    dimensions?: string;
    finishing?: string;
    notes: string;
  };
  design: Design;
  files: {
    printFile: string;
    proof: string;
    dieline: string;
    designJson: string;
    mockups: string[];
    masks?: { finishId: string; assetId: string }[];
    printInside?: string;
  };
  artwork: { assetId: string; originalAssetId: string; fileName: string; panelId: string }[];
  summary: {
    styleName: string;
    dims: string;
    material: string;
    printing: string;
    lamination: string;
    finishes: string[];
    elementCount: number;
    interior?: boolean;
  };
}
