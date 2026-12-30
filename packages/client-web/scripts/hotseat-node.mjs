// Hotseat under Node (T-048b, AT-MP-01 WASM half): two local humans and one passive seat in the
// shipped game module (`src/wasm-session`). Human 1 spawns a unit and ends the turn; human 2's
// batches and view hold none of human 1's fog, and each input gives one batch per local seat.
import { readFileSync } from "node:fs";
import { decode, encode } from "@msgpack/msgpack";
import init, { HotseatHandle } from "../src/wasm-session/mysteries_wasm.js";

await init({ module_or_path: readFileSync(new URL("../src/wasm-session/mysteries_wasm_bg.wasm", import.meta.url)) });

const fail = (message) => {
  console.error(`hotseat-node: ${message}`);
  process.exit(1);
};

const LOCAL = "local";
const PASSIVE = "passive";
// Controllers are a MessagePack array of [seat, kind] pairs.
const controllers = encode([
  [0, LOCAL],
  [1, LOCAL],
  [2, PASSIVE],
]);
const game = new HotseatHandle("7", 60, 40, true, controllers);

const send = (seat, cmd) => decode(game.submit(seat, encode(cmd)));
const ok = (reply, what) => {
  if (reply.t !== "Ok") fail(`${what} was not accepted: ${JSON.stringify(reply)}`);
  return reply.batches;
};
const seatsOf = (batches) => batches.map((b) => b.seat).sort();
// The patch of a batch as text: table names are strings, so a unit row shows as "Units".
const mentionsUnits = (value) => JSON.stringify(value).includes('"Units"');
const viewHasUnits = (view) => mentionsUnits(decode(view));

for (const seat of [0, 1]) {
  ok(send(seat, { t: "SetSeat", seat, controller: { k: "LocalHuman" } }), `seat ${seat} set human`);
  ok(send(seat, { t: "CreateWizard", seat }), `seat ${seat} wizard`);
}

// Human 1 spawns a unit at (10, 10): every seat gets one batch for the input.
const spawn = ok(send(0, { t: "Spawn", x: 10, y: 10 }), "spawn");
if (JSON.stringify(seatsOf(spawn)) !== "[0,1,2]") fail(`spawn reached seats ${seatsOf(spawn)}`);
const own = spawn.find((b) => b.seat === 0);
if (!mentionsUnits(own.patch)) fail("human 1 was not sent its own unit");
for (const seat of [1, 2]) {
  const b = spawn.find((x) => x.seat === seat);
  if (mentionsUnits(b.patch)) fail(`seat ${seat} was sent human 1's unit`);
}

// Human 1 ends the turn: the next seat holds only its own fog.
const ready = ok(decodeTurnReady(0), "end of turn");
if (!seatsOf(ready).includes(1)) fail("human 2 got no batch for the end of human 1's turn");
for (const b of ready.filter((x) => x.seat === 1)) {
  if (mentionsUnits(b.patch)) fail("human 2's batch after human 1 ended the turn holds human 1's unit");
}
if (viewHasUnits(game.seatView(1))) fail("human 2's view holds a unit it cannot see");
if (!viewHasUnits(game.seatView(0))) fail("human 1's view lost its own unit");

// A seat with no controller has no view.
if (decode(game.seatView(9)) !== null) fail("a seat with no controller has a view");

// A refused input changes nothing and answers Rejected.
const before = game.hash();
const refused = send(2, { t: "Spawn", x: 10, y: 10 });
if (refused.t !== "Rejected") fail(`the passive seat's spawn was not refused: ${JSON.stringify(refused)}`);
if (game.hash() !== before) fail("a refused input changed the state");

function decodeTurnReady(seat) {
  return decode(game.turnReady(seat));
}

console.log(`hotseat-node: 2 humans + 1 passive seat: one batch per seat, fog held per seat`);
