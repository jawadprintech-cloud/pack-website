// Builds the packaging design editor (editor/) into public/design-packaging-online/. Runs before every site build
// ("prebuild"), and before `npm run dev` and `npm run admin` when it has not been built yet (--if-missing).
// After changing the editor's code, run `npm run editor` to see the change locally.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "design-packaging-online");
if (process.argv.includes("--if-missing") && existsSync(path.join(OUT, "index.html"))) process.exit(0);

// Through npm, so the editor's own version of Vite is used. The command is fixed text, so the shell is safe.
const r = spawnSync("npm run build --workspace editor -- --outDir ../public/design-packaging-online --emptyOutDir --logLevel warn", { cwd: ROOT, stdio: "inherit", shell: true });
if (r.status === 0) console.log("Design editor built into public/design-packaging-online/");
process.exit(r.status ?? 1);
