// Local deployment: builds the app, then serves the builder, /admin and /api from this machine.
// Uses file storage in ./data (no Vercel Blob / Neon). Override with env vars, e.g. PORT, HOST, ADMIN_PASSWORD, DATA_DIR.
import { spawnSync, spawn } from "node:child_process";

const env = {
  ...process.env,
  HOST: process.env.HOST ?? "127.0.0.1",
  PORT: process.env.PORT ?? "8080",
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? "admin",
};
// Keep cloud mode off even if these are set in the shell.
delete env.EDITOR_BLOB_READ_WRITE_TOKEN;

const build = spawnSync("npx", ["vite", "build"], { stdio: "inherit", env, shell: true });
if (build.status !== 0) process.exit(build.status ?? 1);

console.log(`\nBox builder: http://${env.HOST === "0.0.0.0" ? "localhost" : env.HOST}:${env.PORT}/design-packaging-online/`);
console.log(`Admin:       http://${env.HOST === "0.0.0.0" ? "localhost" : env.HOST}:${env.PORT}/design-packaging-online/admin/\n`);
spawn("npx", ["tsx", "server/index.ts", "--production"], { stdio: "inherit", env, shell: true }).on("exit", (code) =>
  process.exit(code ?? 0),
);
