import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const apiPort = Number(process.env.API_PORT ?? 8787);

/** Where the editor lives on the site. next.config.mjs, app/design-packaging-online and server/base.ts use the same address. */
const BASE = "/design-packaging-online/";

export default defineConfig({
  base: BASE,
  plugins: [react()],
  // On Vercel (Blob store connected) the browser uploads files straight to Blob storage.
  define: { __BLOB_UPLOADS__: JSON.stringify(!!process.env.EDITOR_BLOB_READ_WRITE_TOKEN) },
  // Self-contained: don't inherit PostCSS config from parent folders.
  css: { postcss: { plugins: [] } },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin.html"),
      },
      output: {
        manualChunks: { three: ["three"] },
      },
    },
  },
  server: {
    port: 5173,
    proxy: { [`${BASE}api`]: `http://127.0.0.1:${apiPort}` },
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
} as Parameters<typeof defineConfig>[0]);
