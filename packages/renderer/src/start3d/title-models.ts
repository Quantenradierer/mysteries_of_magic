// Every solid thing of the start screen by name, in both sets: `fine` has four times the triangles of the plain one, tower and
// castle eight times. The worker of `model-loader.ts` builds them, so this file must do without a page.
import { BufferAttribute, CylinderGeometry, TorusGeometry } from "three";
import { elderWyrm } from "../map3d/figures/elder-wyrm";
import { elderWyrm as elderWyrmHigh } from "../map3d/figures/high/elder-wyrm";
import { cinder as cinderHigh } from "../map3d/figures/high/cinder";
import { stormDrake as stormDrakeHigh } from "../map3d/figures/high/storm-drake";
import { cinder } from "../map3d/figures/cinder";
import { stormDrake } from "../map3d/figures/storm-drake";
import { buildHighVillage } from "../map3d/high/city-village";
import { Kit, type ModelGeometry } from "../map3d/kit";
import { cityModel, treeModel } from "../map3d/places";
import { buildCity } from "../map3d/places/cities";
import { still, TAU } from "../map3d/places/parts";
import type { Gait } from "../map3d/rig";
import { castle } from "./castle";
import { GREAT_BUILD, SKY_BUILD, supple } from "./supple";
import { SOLARIUS_ROCK, SOLARIUS_TOWER, crag, crystals, fineTree, greatTower, LEDGE_ROCK, LUNARIUS_ROCK, LUNARIUS_TOWER, range, type RockLook } from "./world";

const VIOLET = 0x7a4fd0;
const STILL: Gait = { walk: "march", strike: "slash" };

const made = (gait: Gait, build: (k: Kit) => void): ModelGeometry => {
  const k = new Kit(gait);
  build(k);
  return k.build();
};
const rock = (r: number, deep: number, look: RockLook, seed: number, sides: number, rows: number) => (fine: boolean): ModelGeometry => ({ lit: crag(r, deep, look, seed, sides, rows, fine), glow: undefined });
const peaks = (look: RockLook, snow: number, seed: number) => (fine: boolean): ModelGeometry => ({ lit: range(320, 34, 135, look, snow, seed, 150, 28, fine), glow: undefined });
const spike = (thick: number, long: boolean, fine: boolean): CylinderGeometry => new CylinderGeometry(thick * 0.5, thick * (long ? 1.5 : 0.9), long ? 0.2 : 0.09, fine ? 16 : 5);
/** A ring of the model of the heavens round the point of light. */
const ring = (r: number, thick: number, colour: number) => (fine: boolean): ModelGeometry =>
  still((k) => {
    k.add(new TorusGeometry(r, thick, fine ? 16 : 8, fine ? 240 : 120).rotateX(Math.PI / 2), colour, { shine: 0.7 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const long = i % 6 === 0;
      k.add(spike(thick, long, fine), colour, { x: Math.cos(a) * (r + 0.05), z: Math.sin(a) * (r + 0.05), rz: -Math.PI / 2, glow: long, shine: 0.7 });
    }
  });

interface FlagBox { x: number; yMin: number; z: number; w: number; phase: number }

/** Marks flag cloth vertices in `model.glow` with `aFlag = (u, phase, amp, 0)` so the shader waves only flags. */
function tagFlags(model: ModelGeometry, flags: readonly FlagBox[]): ModelGeometry {
  const g = model.glow;
  if (!g) return model;
  const pos = g.getAttribute("position");
  const attr = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const [vx, vy, vz] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (const f of flags) {
      if (vy >= f.yMin && vx >= f.x && vx <= f.x + f.w + 0.02 && Math.abs(vz - f.z) <= f.w * 0.35) {
        const u = Math.max(0, Math.min(1, (vx - f.x - 0.006) / f.w));
        attr.set([u, f.phase, f.w * 0.28, 0], i * 4);
        break;
      }
    }
  }
  g.setAttribute("aFlag", new BufferAttribute(attr, 4));
  return model;
}

const CASTLE_FLAGS: readonly FlagBox[] = [
  { x: 0, yMin: 0.82, z: -0.15, w: 0.11, phase: 0 },
  { x: -0.083, yMin: 0.43, z: 0.415 * Math.cos(TAU / 16) + 0.022, w: 0.07, phase: 1.9 },
  { x: 0.083, yMin: 0.43, z: 0.415 * Math.cos(TAU / 16) + 0.022, w: 0.07, phase: 3.7 },
];
const CITY_FLAGS: readonly FlagBox[] = [
  { x: -0.28, yMin: 0.65, z: -0.25, w: 0.18, phase: 0 },
  { x: 0.27, yMin: 0.56, z: -0.27, w: 0.18, phase: 1.9 },
  { x: -0.085, yMin: 0.2, z: 0.45, w: 0.13, phase: 3.4 },
  { x: 0.085, yMin: 0.2, z: 0.45, w: 0.13, phase: 4.8 },
];
const VILLAGE_FLAGS: readonly FlagBox[] = [{ x: -0.115, yMin: 0.33, z: 0.15, w: 0.17, phase: 1.1 }];

export const TITLE_MODELS = {
  red: (fine: boolean) => supple(made(elderWyrmHigh.gait, (k) => (fine ? elderWyrmHigh.build(k, 0) : elderWyrm(k))), GREAT_BUILD),
  blue: (fine: boolean) => supple(made(stormDrake.gait, (k) => (fine ? stormDrakeHigh : stormDrake).build(k, 0)), SKY_BUILD),
  wizard: (fine: boolean) => made(cinder.gait, (k) => (fine ? cinderHigh : cinder).build(k, VIOLET)),
  /** Its mill has a part of its own for the sails. */
  village: (fine: boolean) => tagFlags(made(STILL, (k) => (fine ? buildHighVillage(k, VIOLET) : buildCity(k, "village", VIOLET, false))), VILLAGE_FLAGS),
  castle: (fine: boolean) => (fine ? tagFlags(castle(VIOLET), CASTLE_FLAGS) : tagFlags(cityModel("city", VIOLET, true), CITY_FLAGS)),
  solariusTower: (fine: boolean) => greatTower(SOLARIUS_TOWER, fine),
  lunariusTower: (fine: boolean) => greatTower(LUNARIUS_TOWER, fine),
  pine: (fine: boolean) => (fine ? fineTree("pine") : treeModel("pine")),
  broadleaf: (fine: boolean) => (fine ? fineTree("broadleaf") : treeModel("broadleaf")),
  blueCrystals: (fine: boolean) => crystals(0x1d6f9a, 0x9af4ff, 1, fine),
  violetCrystals: (fine: boolean) => crystals(0x4a35a0, 0xd0b0ff, 2, fine),
  towerRock: rock(2.5, 9, SOLARIUS_ROCK, 3, 96, 44),
  castleRock: rock(3.1, 7, SOLARIUS_ROCK, 8, 72, 28),
  villageRock: rock(1.9, 6, SOLARIUS_ROCK, 14, 60, 24),
  ledge: rock(1.25, 3.4, LEDGE_ROCK, 52, 72, 20),
  darkTowerRock: rock(2.2, 9, LUNARIUS_ROCK, 23, 90, 42),
  darkLeftRock: rock(2.7, 6, LUNARIUS_ROCK, 28, 66, 24),
  darkRightRock: rock(1.6, 6, LUNARIUS_ROCK, 33, 54, 22),
  peaks: peaks(SOLARIUS_ROCK, 0xf2dfe0, 5),
  darkPeaks: peaks(LUNARIUS_ROCK, 0xa8d4ff, 17),
  innerRing: ring(1.02, 0.026, 0xffc860),
  middleRing: ring(1.32, 0.02, 0xcfe0ff),
  outerRing: ring(1.66, 0.03, 0xffb648),
} satisfies Record<string, (fine: boolean) => ModelGeometry>;
export type TitleModel = keyof typeof TITLE_MODELS;
