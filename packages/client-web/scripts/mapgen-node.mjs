// Slice map hash in WASM under Node (T-029a; the `mapgen` build from `pnpm wasm:mapgen`): every
// seed in fixtures/slice-map.json must give the native hash, and the seeds must give distinct maps.
import { readFileSync } from "node:fs";
import init, { slice_map_hash } from "../src/wasm-mapgen/mysteries_wasm.js";

const fixture = JSON.parse(
  readFileSync(new URL("../../../fixtures/slice-map.json", import.meta.url), "utf8"),
);
await init({ module_or_path: readFileSync(new URL("../src/wasm-mapgen/mysteries_wasm_bg.wasm", import.meta.url)) });

const fail = (message) => {
  console.error(`mapgen-node: ${message}`);
  process.exit(1);
};

const hashes = fixture.maps.map(({ seed, hash }) => {
  const wasm = slice_map_hash(seed, fixture.width, fixture.height);
  if (wasm !== hash) fail(`seed ${seed}: wasm ${wasm} differs from native ${hash}`);
  return wasm;
});
if (new Set(hashes).size !== hashes.length) fail("two seeds gave the same map hash");
console.log(`mapgen-node: match (${hashes.length} seeds, all distinct)`);
