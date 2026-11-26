import { readFileSync } from "node:fs";
import { parseProgressReport, type Diagnostic } from "../src/lib/progress-format";

function usage(): never {
  console.error("Usage: npm run progress -- check <file...>");
  process.exit(2);
}

const [cmd, ...files] = process.argv.slice(2);
if (cmd !== "check" || files.length === 0) usage();

const fmt = (d: Diagnostic) => `  L${d.line ?? "-"} ${d.code} ${d.message}`;
let failed = false;

for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    failed = true;
    console.log(`✘ ${file}`);
    console.log(`  cannot read file: ${(e as Error).message}`);
    continue;
  }
  const { report, errors, warnings } = parseProgressReport(text);
  if (errors.length > 0 || !report) {
    failed = true;
    console.log(`✘ ${file}`);
  } else {
    console.log(`✔ ${file} — ${report.progress.overall.toFixed(1)}%`);
  }
  for (const d of [...errors, ...warnings]) console.log(fmt(d));
}

process.exit(failed ? 1 : 0);
