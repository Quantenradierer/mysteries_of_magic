import assert from "node:assert/strict";
import test from "node:test";
import type { BattleView, MapPieces } from "client-sdk";
import { encodePng, renderBattlePng, renderMapPng } from "../src/png";

const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

test("encodePng produces valid PNG bytes with requested dimensions", () => {
  const rgba = new Uint8Array(4 * 3 * 4).fill(255);
  const bytes = encodePng(4, 3, rgba);
  assert.deepEqual(Buffer.from(bytes.subarray(0, 8)), PNG_MAGIC);
  const buf = Buffer.from(bytes);
  assert.equal(buf.toString("ascii", 12, 16), "IHDR");
  assert.equal(buf.readUInt32BE(16), 4);
  assert.equal(buf.readUInt32BE(20), 3);
  assert.equal(buf.toString("ascii", buf.length - 8, buf.length - 4), "IEND");
});

test("renderMapPng and renderBattlePng render non-empty valid PNGs", () => {
  const terrain = new Map<number, number>([
    [5 * 60 + 5, 0],
    [5 * 60 + 6, 1],
    [6 * 60 + 5, 2],
  ]);
  const visible = new Set<number>([5 * 60 + 5, 5 * 60 + 6]);
  const pieces: MapPieces = {
    units: [{ id: 1, x: 5, y: 5, mine: true, plane: 0, record: "core:unit/human-spearmen" }],
    cities: [{ id: 2, name: "Solarius Capital", x: 6, y: 5, mine: true, plane: 0 }],
    visible: [...visible],
    sites: [{ id: 3, x: 5, y: 6, plane: 0, kind: "node-sorcery", mine: false }], marks: []
  };
  const mapPng = renderMapPng({
    width: 60,
    height: 40,
    wrapX: true,
    plane: 0,
    cx: 5,
    cy: 5,
    radius: 3,
    terrain,
    visible,
    pieces,
  });
  assert.deepEqual(Buffer.from(mapPng.subarray(0, 8)), PNG_MAGIC);
  assert.equal(Buffer.from(mapPng).readUInt32BE(16), 7 * 14);

  const battle: BattleView = {
    battle: 10,
    plane: 0, x: 5,
    y: 5,
    field: {
      width: 6,
      height: 5,
      terrain: new Array(30).fill(0),
      walls: new Array(30).fill(0),
      gates: new Array(30).fill(0),
    },
    sides: [
      { seat: 0, units: [1] },
      { seat: 1, units: [2] },
    ],
    active: 0,
    turn: 1,
    combatants: [
      { unit: 1, side: 0, at: { x: 1, y: 2 }, moves: 4, waiting: false, done: false, figures: 4, wounds: 0, hits: 1, melee: 3, defence: 2, struck: false, ammo: 0 },
      { unit: 2, side: 1, at: { x: 4, y: 2 }, moves: 4, waiting: false, done: false, figures: 4, wounds: 0, hits: 1, melee: 3, defence: 2, struck: false, ammo: 0 },
    ],
  };
  const battlePng = renderBattlePng(battle, null);
  assert.deepEqual(Buffer.from(battlePng.subarray(0, 8)), PNG_MAGIC);
  assert.equal(Buffer.from(battlePng).readUInt32BE(16), 6 * 16);
  assert.equal(Buffer.from(battlePng).readUInt32BE(20), 5 * 16);
});
