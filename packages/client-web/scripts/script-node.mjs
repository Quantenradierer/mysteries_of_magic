// Sample script mod in WASM under Node (T-120b1; the `mapgen` build from `pnpm wasm:mapgen`): the
// replay of mods/samples/frost-script must give the native hashes of fixtures/script-mod-replay.json,
// including the command whose budget overrun disables the mod.
import { readFileSync } from "node:fs";
import init, { script_mod_replay } from "../src/wasm-mapgen/mysteries_wasm.js";

const root = new URL("../../../", import.meta.url);
const fixture = JSON.parse(readFileSync(new URL("fixtures/script-mod-replay.json", root), "utf8"));
const modJson = readFileSync(new URL(`${fixture.mod}/mod.json`, root), "utf8");
const script = readFileSync(new URL(`${fixture.mod}/scripts/frost.rhai`, root), "utf8");
await init({ module_or_path: readFileSync(new URL("../src/wasm-mapgen/mysteries_wasm_bg.wasm", import.meta.url)) });

const hashes = JSON.parse(
  script_mod_replay(modJson, script, fixture.seed, fixture.width, fixture.height, JSON.stringify(fixture.log)),
);
hashes.forEach((h, i) => console.log(`script-node #${i}: ${h}`));
const same = hashes.length === fixture.hashes.length && hashes.every((h, i) => h === fixture.hashes[i]);
if (!same) {
  console.error("script-node: hashes differ from fixtures/script-mod-replay.json");
  process.exit(1);
}
console.log(`script-node: match (${hashes.length} hashes, mod disabled at command ${fixture.disabledAt})`);
