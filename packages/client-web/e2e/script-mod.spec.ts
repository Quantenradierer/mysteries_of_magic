import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";
import fixture from "../../../fixtures/script-mod-replay.json" with { type: "json" };

// The sample script mod (T-120b1) replays in the browser to the native hashes. The `mapgen` build
// (`pnpm wasm:mapgen`) is not part of the app bundle, so the test serves its files to the page
// itself; nothing is shipped for it. Node runs the same check in scripts/script-node.mjs.
const root = new URL("../../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const glue = readFileSync(new URL("../src/wasm-mapgen/mysteries_wasm.js", import.meta.url));
const wasm = readFileSync(new URL("../src/wasm-mapgen/mysteries_wasm_bg.wasm", import.meta.url));

test("the sample script mod replays to the native hashes in the browser", async ({ page }) => {
  await page.route("**/script-mod-test/mysteries_wasm.js", (route) =>
    route.fulfill({ body: glue, contentType: "text/javascript" }),
  );
  await page.route("**/script-mod-test/mysteries_wasm_bg.wasm", (route) =>
    route.fulfill({ body: wasm, contentType: "application/wasm" }),
  );
  await page.goto("/?dev=replays");
  const hashes = await page.evaluate(
    async (input) => {
      const url = "/script-mod-test/mysteries_wasm.js";
      const mod = await import(/* @vite-ignore */ url);
      await mod.default({ module_or_path: "/script-mod-test/mysteries_wasm_bg.wasm" });
      return JSON.parse(mod.script_mod_replay(input.modJson, input.script, input.seed, input.width, input.height, input.log));
    },
    {
      modJson: read(`${fixture.mod}/mod.json`),
      script: read(`${fixture.mod}/scripts/frost.rhai`),
      seed: fixture.seed,
      width: fixture.width,
      height: fixture.height,
      log: JSON.stringify(fixture.log),
    },
  );
  expect(hashes).toEqual(fixture.hashes);
});
