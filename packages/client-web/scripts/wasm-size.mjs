// Size budget for the browser core: fails when the gzip size of the core .wasm exceeds the
// budget in wasm-size-budget.json (architecture §14). Usage: node scripts/wasm-size.mjs [budget.json]
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budgetFile = process.argv[2] ?? new URL("../wasm-size-budget.json", import.meta.url);
const { gzipBytes: budget } = JSON.parse(readFileSync(budgetFile, "utf8"));
const wasm = readFileSync(new URL("../src/wasm/mom_wasm_bg.wasm", import.meta.url));
const size = gzipSync(wasm, { level: 9 }).length;

console.log(`core wasm: ${wasm.length} bytes raw, ${size} bytes gzip, budget ${budget}`);
if (size > budget) {
  console.error(`wasm-size: ${size - budget} bytes over budget; lower the size or raise the budget on purpose`);
  process.exit(1);
}
console.log("wasm-size: within budget");
