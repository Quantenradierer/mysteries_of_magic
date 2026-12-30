// Golden save corpus under Node (T-055a, design): every save listed in fixtures/saves/corpus.json
// loads through the shipped game module (`src/wasm-session`, built with the `persist` feature by
// `pnpm wasm:session`) to the hash the corpus records. The corpus is never re-recorded.
import { readFileSync } from "node:fs";
import init, { GameHandle } from "../src/wasm-session/mysteries_wasm.js";

const corpusDir = new URL("../../../fixtures/saves/", import.meta.url);
const corpus = JSON.parse(readFileSync(new URL("corpus.json", corpusDir), "utf8"));
await init({ module_or_path: readFileSync(new URL("../src/wasm-session/mysteries_wasm_bg.wasm", import.meta.url)) });

const fail = (message) => {
  console.error(`saves-node: ${message}`);
  process.exit(1);
};

for (const entry of corpus.saves) {
  const bytes = readFileSync(new URL(entry.file, corpusDir));
  let loaded;
  try {
    loaded = GameHandle.load(bytes);
  } catch (error) {
    fail(`${entry.file} did not load: ${error}`);
  }
  if (loaded.hash() !== entry.hash) fail(`${entry.file}: hash ${loaded.hash()} differs from ${entry.hash}`);
}
console.log(`saves-node: ${corpus.saves.length} corpus save(s) load to their recorded hashes`);
