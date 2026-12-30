// The high set in the game (docs/art/high-detail.md): every model a view asks for exists in it, fits its ordinary one and survives
// the trip from the worker; and fine land follows the fog at once.
import { describe, expect, it } from "vitest";
import { brokenModel, flagModel, propModel, PROPS, townModel, wallModel } from "../battle3d/battle-models";
import { CITY_TIERS, FEATURE_KINDS } from "../sprites";
import { TERRAIN_IDS } from "../terrain-art";
import { compact, unpack } from "./detail-messages";
import { EQUIPMENT, MADE, MOUNTS, RACE_BODIES } from "./figures";
import { sampleFineGround, simplifyChunkGround } from "./ground-fine";
import { type HighSpec, highModelOf } from "./high-set";
import type { ModelGeometry } from "./kit";
import { changedTiles, patchLand, terrainAround } from "./land-patch";
import { lookOf } from "./looks";
import { unitModel } from "./models";
import { cityModel, featureModel, isLode, isSite } from "./places";
import { chunkGround, Relief, type ReliefMap } from "./relief";

const BLUE = 0x3a6fd8;
const fits = (name: string, low: ModelGeometry, spec: HighSpec): void => {
  const high = highModelOf(spec);
  if (!high) throw new Error(`${name}: no high model`);
  expect(high.lit.getAttribute("position").count, name).toBeGreaterThan(low.lit.getAttribute("position").count);
  expect(high.rig?.joints.map((j) => j.name), name).toEqual(low.rig?.joints.map((j) => j.name));
  expect(high.lit.getAttribute("color").itemSize, name).toBe(low.lit.getAttribute("color").itemSize);
  low.lit.computeBoundingBox();
  high.lit.computeBoundingBox();
  const [a, b] = [low.lit.boundingBox!, high.lit.boundingBox!];
  const size = Math.max(...a.max.toArray().map((v, i) => v - a.min.toArray()[i]!));
  for (const end of ["min", "max"] as const) for (const c of ["x", "y", "z"] as const) expect(Math.abs(a[end][c] - b[end][c]), `${name} ${end} ${c}`).toBeLessThan(Math.max(0.04, size * 0.09));
};

describe("the high set", () => {
  const troops = Object.keys(RACE_BODIES).flatMap((race) => [...Object.keys(EQUIPMENT), "settlers", ...(MOUNTS[race] ? ["cavalry"] : [])].map((set) => `${race}-${set}`));
  it.each([...MADE, ...troops])("has the unit %s", (name) => {
    const look = lookOf(`core:unit/${name}`);
    if (!look?.made) return;
    fits(name, unitModel(look, BLUE, false), { is: "unit", look, banner: BLUE, base: false });
  }, 20_000);
  it("has every city with and without walls, and every feature", () => {
    for (const tier of CITY_TIERS) for (const walls of [false, true]) fits(`${tier} ${walls}`, cityModel(tier, BLUE, walls), { is: "city", tier, banner: BLUE, walls });
    for (const kind of FEATURE_KINDS) if (isLode(kind) || isSite(kind)) fits(kind, featureModel(kind)!, { is: "thing", name: `${isLode(kind) ? "lode" : "site"}-${kind}` });
  }, 60_000);
  it("has the battlefield: scenery on every ground, walls at every turn, houses and flags", () => {
    for (const name of Object.keys(PROPS)) for (const cover of ["plain", "snow", "sand", "ash"] as const) fits(`${name} ${cover}`, propModel(name, cover), { is: "prop", name, cover });
    for (const mask of [5, 10, 3, 6, 12, 9]) for (const manned of [false, true]) fits(`wall ${mask} ${manned}`, wallModel(mask, false, manned), { is: "wall", mask, gate: false, manned, broken: false });
    for (const mask of [5, 10]) {
      fits(`gate ${mask}`, wallModel(mask, true), { is: "wall", mask, gate: true, manned: true, broken: false });
      fits(`breach ${mask}`, brokenModel(mask), { is: "wall", mask, gate: false, manned: false, broken: true });
    }
    for (const variant of [0, 1, 2]) fits(`house ${variant}`, townModel("house", variant), { is: "house", variant });
    for (const side of [0, 1]) fits(`flag ${side}`, flagModel(side, BLUE), { is: "flag", side, banner: BLUE });
  }, 60_000);
  it("travels with shared corners and comes out the same", () => {
    const { lit } = highModelOf({ is: "thing", name: "lode-gold" })!;
    const packed = compact(lit);
    const out = unpack(packed).toNonIndexed();
    expect(packed.parts.position!.array.length).toBeLessThan(lit.getAttribute("position").array.length);
    for (const name of Object.keys(lit.attributes)) expect(out.getAttribute(name).array, name).toEqual(lit.getAttribute(name).array);
  });
});

describe("fine land", () => {
  const [width, height] = [32, 16];
  const land = (seen: number): ReliefMap => {
    const states = new Float64Array(width * height).fill(-1);
    for (let i = 0; i < states.length; i++) if (i % width < seen) states[i] = TERRAIN_IDS.indexOf("hills") * 4 + 2;
    return { width, height, states, plane: "solarius", flat: new Set(), pads: new Map(), blight: new Set() } as unknown as ReliefMap;
  };
  it("shows newly seen tiles before the worker has built them, and leaves the others alone", () => {
    const [before, now] = [land(6), land(8)];
    const ground = { ...sampleFineGround(before, 0, 0, 16, 16), cells: 32 };
    const mesh = simplifyChunkGround(ground, 0, 0, 16, 16);
    const corners = { position: mesh.position, normal: mesh.normal, colour: mesh.colour, fog: mesh.fog, depth: new Float32Array(mesh.vertexCount) };
    const was = corners.position.slice();
    const around = (m: ReliefMap): Int32Array => terrainAround(m.states, width, height, 0, 0, 16, 16);
    patchLand(corners, ground, chunkGround(new Relief(now), 0, 0, 16, 16), changedTiles(around(before), around(now), 16, 16), 0, 0, 16, 16);
    let raised = 0;
    for (let k = 0; k < corners.fog.length; k++) {
      const x = was[k * 3]!;
      if (x < 4.9) expect(corners.position[k * 3 + 1]).toBe(was[k * 3 + 1]);
      if (x > 6.3 && x < 7.7) {
        expect(corners.fog[k]).toBeGreaterThan(0.5);
        raised = Math.max(raised, corners.position[k * 3 + 1]!);
      }
      if (x > 9.5) expect(corners.fog[k]).toBe(0);
    }
    expect(raised).toBeGreaterThan(0.2);
  });
});
