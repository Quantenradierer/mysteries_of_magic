// A Core game start under Node (T-803): starts a game on the Core content rows through the
// shipped game module, ends a turn through the content pipeline, and compares the hashes with
// fixtures/core-start.json, which the native test `core_start_matches_the_fixture` (mysteries-wasm)
// checks against the native build. The request is the one that test builds.
import { readdirSync, readFileSync } from "node:fs";
import { decode, encode } from "@msgpack/msgpack";
import init, { GameHandle } from "../src/wasm-session/mysteries_wasm.js";

const root = new URL("../../../", import.meta.url);
const fixture = JSON.parse(readFileSync(new URL("fixtures/core-start.json", root), "utf8"));
await init({ module_or_path: readFileSync(new URL("packages/client-web/src/wasm-session/mysteries_wasm_bg.wasm", root)) });

const dir = new URL("data/core-content/content/", root);
const rows = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const ofKind = (k) => rows.filter((r) => r.kind === k);
const diffs = ofKind("difficulty").sort((a, b) => a.index - b.index);
const banners = ofKind("banner").sort((a, b) => a.index - b.index);
const constants = Object.assign({}, ...ofKind("ruleConstants").map((r) => r.values));
const terrains = ofKind("terrain").sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const ocean = terrains.findIndex((r) => r.sailable === true);
const landCodes = terrains.map((_, i) => i).filter((i) => i !== ocean && terrains[i].moveCost > 0);
const request = {
  content: rows,
  content_schema: 1,
  seed: fixture.seed,
  difficulty: "core:difficulty/normal",
  opponents: fixture.opponents,
  land: fixture.land,
  magic: "normal",
  width: 60,
  height: 40,
  banner: "",
  difficulties: diffs.map((r) => [r.id, r.startingGold]),
  banners: banners.map((r) => r.id),
  constants,
  ocean,
  terrains: landCodes,
  ai_profile: ofKind("aiProfile")[0].id,
  races: Array(fixture.opponents + 1).fill("core:race/human"),
};

const fail = (message) => {
  console.error(`core-start-node: ${message}`);
  process.exit(1);
};
const game = GameHandle.startGame(encode(request));
if (game.hash() !== fixture.start_hash) fail(`start hash ${game.hash()} differs from ${fixture.start_hash}`);
const reply = decode(game.submit(0, encode({ t: "EndTurn" })));
if (reply.t !== "Ok") fail(`EndTurn refused: ${JSON.stringify(reply)}`);
if (game.hash() !== fixture.turn_hash) fail(`turn hash ${game.hash()} differs from ${fixture.turn_hash}`);
console.log(`core-start-node: match (${fixture.start_hash}, ${fixture.turn_hash})`);
