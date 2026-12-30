import { promises as fs } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

/**
 * Storage used by the server. Documents are addressed by relative keys:
 *   catalog.json          admin-managed catalog (sizes, finishes, colours, fonts…)
 *   templates/<id>.json   admin-added or overridden box templates
 *   projects/<id>.json    saved customer designs
 *   quotes/<id>.json      submitted quote requests
 *   assets/<id>.json      metadata of uploaded/generated files
 *
 * FileStorage keeps everything under DATA_DIR (local development, single-server hosting).
 * CloudStorage (server/cloud-storage.ts) keeps documents in Postgres and files in Vercel Blob.
 */
export interface Storage {
  init(): Promise<void>;
  readJson<T>(rel: string): Promise<T | null>;
  writeJson(rel: string, data: unknown): Promise<void>;
  remove(rel: string): Promise<void>;
  /** File names (`<id>.json`) directly inside `dir`. */
  list(dir: string): Promise<string[]>;
  writeAsset(id: string, data: Buffer, meta: AssetMeta): Promise<AssetMeta>;
  assetMeta(id: string): Promise<AssetMeta | null>;
  secret(): Promise<string>;
}

export class FileStorage implements Storage {
  constructor(readonly root: string) {}

  async init() {
    for (const d of ["templates", "projects", "quotes", "assets"]) await fs.mkdir(path.join(this.root, d), { recursive: true });
  }

  private file(...parts: string[]) {
    return path.join(this.root, ...parts);
  }

  async readJson<T>(rel: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(this.file(rel), "utf8")) as T;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }

  async writeJson(rel: string, data: unknown) {
    const target = this.file(rel);
    const tmp = `${target}.${randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, target);
  }

  async remove(rel: string) {
    await fs.rm(this.file(rel), { force: true });
  }

  async list(dir: string): Promise<string[]> {
    try {
      return (await fs.readdir(this.file(dir))).filter((f) => f.endsWith(".json") && !f.endsWith(".tmp"));
    } catch {
      return [];
    }
  }

  async writeAsset(id: string, data: Buffer, meta: AssetMeta) {
    await fs.writeFile(this.file("assets", id), data);
    await this.writeJson(`assets/${id}.json`, meta);
    return meta;
  }

  async assetMeta(id: string): Promise<AssetMeta | null> {
    return this.readJson<AssetMeta>(`assets/${id}.json`);
  }

  assetPath(id: string) {
    return this.file("assets", id);
  }

  async secret(): Promise<string> {
    const rel = ".secret";
    try {
      return (await fs.readFile(this.file(rel), "utf8")).trim();
    } catch {
      const s = randomBytes(32).toString("hex");
      await fs.writeFile(this.file(rel), s, { mode: 0o600 });
      return s;
    }
  }
}

export interface AssetMeta {
  id: string;
  mime: string;
  size: number;
  fileName: string;
  kind: "upload" | "generated";
  createdAt: string;
  /** Set when the file lives in Vercel Blob; otherwise it is on local disk. */
  url?: string;
  downloadUrl?: string;
}

export function newId(bytes = 16): string {
  return randomBytes(bytes).toString("hex");
}
