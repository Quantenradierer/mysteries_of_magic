// WASM save bytes under Node (T-025b, T-025c): replays the recorded game in fixtures/save-replay.json
// through the shipped game module (`src/wasm-session`, built with the `persist` feature), checks the
// save is byte-identical to the native save in the fixture, and loads the native save back to the
// same hash.
import { readFileSync } from "node:fs";
import { decode, encode } from "@msgpack/msgpack";
import init, { GameHandle } from "../src/wasm-session/mysteries_wasm.js";

const fixture = JSON.parse(
  readFileSync(new URL("../../../fixtures/save-replay.json", import.meta.url), "utf8"),
);
await init({ module_or_path: readFileSync(new URL("../src/wasm-session/mysteries_wasm_bg.wasm", import.meta.url)) });

const fail = (message) => {
  console.error(`save-node: ${message}`);
  process.exit(1);
};

// Controllers are a MessagePack array of [seat, kind] pairs.
const game = new GameHandle(fixture.seed, fixture.width, fixture.height, fixture.debug, encode(fixture.controllers));
for (const [i, step] of fixture.log.entries()) {
  const reply = decode(game.submit(step.seat, encode(step.cmd)));
  if (reply.t !== "Ok") fail(`step ${i} was refused: ${JSON.stringify(reply)}`);
}
if (game.hash() !== fixture.hash) fail(`hash ${game.hash()} differs from ${fixture.hash}`);

const saved = Buffer.from(game.save(fixture.title, fixture.saved_at));
const native = Buffer.from(fixture.save_hex, "hex");
if (!saved.equals(native)) fail(`save bytes differ from the native save (${saved.length} vs ${native.length} bytes)`);

const loaded = GameHandle.load(native);
if (loaded.hash() !== fixture.hash) fail(`loaded hash ${loaded.hash()} differs from ${fixture.hash}`);
if (!Buffer.from(loaded.save(fixture.title, fixture.saved_at)).equals(native)) {
  fail("re-saving the loaded native save changes its bytes");
}
console.log(`save-node: match (${native.length} bytes, identical to native)`);
