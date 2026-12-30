// Fixed size ceilings for the browser .wasm builds: fails when the gzip size of any entry exceeds
// its ceiling in wasm-size-budget.json (architecture §14, design). Run at gates (pnpm check), not
// per ticket. There is no lower bound: headroom is never taken back. File paths are relative to the
// package. Usage: node scripts/wasm-size.mjs [budget.json]
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budgetFile = process.argv[2] ?? new URL("../wasm-size-budget.json", import.meta.url);
const { budgets } = JSON.parse(readFileSync(budgetFile, "utf8"));

let failed = false;
for (const { name, file, gzipBytes: budget } of budgets) {
  const wasm = readFileSync(new URL(`../${file}`, import.meta.url));
  const size = gzipSync(wasm, { level: 9 }).length;
  console.log(`${name} wasm: ${wasm.length} bytes raw, ${size} bytes gzip, budget ${budget}`);
  if (size > budget) {
    console.error(`wasm-size: ${name} is ${size - budget} bytes over budget; lower the size; a ceiling changes only by ADR`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log("wasm-size: within budget");
