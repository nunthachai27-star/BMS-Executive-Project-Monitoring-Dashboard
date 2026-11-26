import { cpSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

const src = path.resolve("docs", "templates");
const dest = path.resolve("public", "templates");
mkdirSync(dest, { recursive: true });
for (const f of readdirSync(src)) if (f.endsWith(".md")) cpSync(path.join(src, f), path.join(dest, f));
