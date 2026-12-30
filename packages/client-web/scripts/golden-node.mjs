// WASM under Node: replays fixtures/golden-replay.json through the same wasm-bindgen glue and
// MessagePack bridge as the browser core Worker, and compares every hash (architecture §13).
import { readFileSync } from "node:fs";
import { encode } from "@msgpack/msgpack";
import init, { GameHandle } from "../src/wasm/mysteries_wasm.js";

const golden = JSON.parse(
  readFileSync(new URL("../../../fixtures/golden-replay.json", import.meta.url), "utf8"),
);
await init({ module_or_path: readFileSync(new URL("../src/wasm/mysteries_wasm_bg.wasm", import.meta.url)) });

const game = new GameHandle(golden.seed, golden.width, golden.height);
const hashes = golden.log.map((cmd, i) => {
  game.submit(encode(cmd));
  const h = game.hash();
  console.log(`wasm-node #${i}: ${h}`);
  return h;
});

const same = hashes.length === golden.hashes.length && hashes.every((h, i) => h === golden.hashes[i]);
if (!same) {
  console.error("wasm-node: hashes differ from fixtures/golden-replay.json");
  process.exit(1);
}
console.log(`wasm-node: match (${hashes.length} hashes)`);
