import { randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { put } from "@vercel/blob";
import type { AssetMeta, Storage } from "./storage";

/**
 * Serverless storage: JSON documents in Postgres (Neon), files in Vercel Blob.
 * The database address and Blob token come from app/design-packaging-online/api.
 */
export class CloudStorage implements Storage {
  private readonly sql: ReturnType<typeof neon>;

  constructor(
    databaseUrl: string,
    private readonly blobToken: string,
  ) {
    this.sql = neon(databaseUrl);
  }

  async init() {
    await this.sql`
      CREATE TABLE IF NOT EXISTS box_builder_docs (
        key text PRIMARY KEY,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`;
  }

  async readJson<T>(rel: string): Promise<T | null> {
    const rows = (await this.sql`SELECT data FROM box_builder_docs WHERE key = ${rel}`) as { data: T }[];
    return rows.length ? rows[0].data : null;
  }

  async writeJson(rel: string, data: unknown) {
    await this.sql`
      INSERT INTO box_builder_docs (key, data) VALUES (${rel}, ${JSON.stringify(data)}::jsonb)
      ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
  }

  async remove(rel: string) {
    await this.sql`DELETE FROM box_builder_docs WHERE key = ${rel}`;
  }

  async list(dir: string): Promise<string[]> {
    const prefix = `${dir}/`;
    const rows = (await this.sql`SELECT key FROM box_builder_docs WHERE starts_with(key, ${prefix})`) as { key: string }[];
    return rows.map((r) => r.key.slice(prefix.length)).filter((k) => k.endsWith(".json") && !k.includes("/"));
  }

  async writeAsset(id: string, data: Buffer, meta: AssetMeta): Promise<AssetMeta> {
    const blob = await put(`assets/${id}`, data, { access: "public", contentType: meta.mime, addRandomSuffix: true, token: this.blobToken });
    const full = { ...meta, url: blob.url, downloadUrl: blob.downloadUrl };
    await this.writeJson(`assets/${id}.json`, full);
    return full;
  }

  async assetMeta(id: string): Promise<AssetMeta | null> {
    return this.readJson<AssetMeta>(`assets/${id}.json`);
  }

  async secret(): Promise<string> {
    // First instance to start wins; every instance then reads the same value.
    await this.sql`
      INSERT INTO box_builder_docs (key, data) VALUES ('.secret', ${JSON.stringify({ value: randomBytes(32).toString("hex") })}::jsonb)
      ON CONFLICT (key) DO NOTHING`;
    return (await this.readJson<{ value: string }>(".secret"))!.value;
  }
}
