import { readFileSync, readdirSync } from "node:fs";
import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { chunksInView } from "../geometry";
import { FEATURE_KINDS, CITY_TIERS } from "../sprites";
import { TERRAIN_IDS } from "../terrain-art";
import { tileStates } from "../tile-state";
import { WAY_RIVER, WAY_ROAD, WAY_TOWN } from "../way-art";
import { BODIES, categoryLook, lookOf } from "./looks";
import { frustumView, planWalk, sampleWalk } from "./map3d-renderer";
import { planeUniforms, riverMaterial } from "./materials";
import { unitModel } from "./models";
import { poseOf } from "./motion";
import { cityModel, featureModel, treeModel } from "./places";
import { CELLS, chunkGround, chunkTrees, groundHeight, Relief, type ReliefMap, riverWater } from "./relief";
import { downstream, riverCapProfile, riverSteps, wayLines } from "./ways3d";

const id = (name: (typeof TERRAIN_IDS)[number]): number => TERRAIN_IDS.indexOf(name);
const [W, H] = [32, 20];

function mapOf(at: (x: number, y: number) => number | undefined, flat: number[] = []): ReliefMap {
  const terrain = new Map<number, number>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = at(x, y);
      if (t !== undefined) terrain.set(y * W + x, t);
    }
  return { width: W, height: H, states: tileStates(W, H, terrain, [...terrain.keys()]), plane: "solarius", flat: new Set(flat) };
}

describe("the 3D ground", () => {
  it("keeps the sea below 0 and land above it, with mountains over grassland", () => {
    const r = new Relief(mapOf((x) => (x < 10 ? id("ocean") : x < 20 ? id("grassland") : id("mountains"))));
    expect(r.at(5.5, 8.5).height).toBeLessThan(-0.3);
    expect(r.at(15.5, 8.5).height).toBeGreaterThan(0.05);
    expect(r.at(15.5, 8.5).height).toBeLessThan(0.3);
    const g = chunkGround(r, 16, 0, 16, 16);
    expect(Math.max(...g.heights)).toBeGreaterThan(0.9);
    expect(Math.max(...g.heights)).toBeLessThan(2.5);
  });

  it("joins chunks without a step, also over the east-west seam", () => {
    const r = new Relief(mapOf((x, y) => (x * 7 + y * 3) % 10));
    const a = chunkGround(r, 0, 0, 16, 16);
    const b = chunkGround(r, 16, 0, 16, 16);
    for (let j = 0; j <= 16 * CELLS; j += 5) {
      expect(a.heights[j * a.cols + a.cols - 1]).toBeCloseTo(b.heights[j * b.cols]!, 5);
      expect(b.heights[j * b.cols + b.cols - 1]).toBeCloseTo(a.heights[j * a.cols]!, 5);
      expect(b.normals[(j * b.cols + b.cols - 1) * 3]).toBeCloseTo(a.normals[j * a.cols * 3]!, 4);
    }
  });

  it("does not show the shape of unexplored country", () => {
    const r = new Relief(mapOf((x) => (x < 10 ? id("grassland") : undefined)));
    expect(r.at(14.5, 8.5)).toMatchObject({ fog: 0, r: 0, g: 0, b: 0 });
    expect(r.at(5.5, 8.5).fog).toBeCloseTo(1, 2);
    expect(chunkTrees(mapOf(() => undefined), 0, 0, 16, 16)).toEqual([]);
  });

  it("clears the peak and the trees for a site", () => {
    const at = 8 * W + 8;
    const peak = (flat: number[]): number => {
      const g = chunkGround(new Relief(mapOf(() => id("mountains"), flat)), 0, 0, 16, 16);
      return groundHeight(g, 8.5, 8.5);
    };
    expect(peak([at])).toBeLessThan(peak([]));
    const trees = chunkTrees(mapOf(() => id("forest"), [at]), 0, 0, 16, 16).filter((t) => Math.floor(t.x) === 8 && Math.floor(t.y) === 8);
    expect(trees.length).toBeLessThan(9);
  });
});

describe("roads and rivers", () => {
  const sea = (): boolean => false;
  it("bends once through a tile with two arms, and meets its neighbour at the border", () => {
    const ways = new Map([[5 * W + 5, WAY_ROAD], [5 * W + 6, WAY_ROAD], [6 * W + 5, WAY_ROAD | WAY_RIVER]]);
    const [line] = wayLines(ways, W, H, 5, 5, sea);
    expect(line!.points[0]).toEqual([6, 5.5]);
    expect(line!.points[line!.points.length - 1]).toEqual([5.5, 6]);
  });
  it("connects roads to adjacent town tiles and continues into the town", () => {
    const ways = new Map([[5 * W + 5, WAY_ROAD], [5 * W + 6, WAY_TOWN]]);
    const lines = wayLines(ways, W, H, 5, 5, sea);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.points[0]).toEqual([5.5, 5.5]);
    expect(lines[0]!.points[lines[0]!.points.length - 1]).toEqual([6, 5.5]);
    const townLines = wayLines(ways, W, H, 6, 5, sea);
    expect(townLines).toHaveLength(1);
    expect(townLines[0]!.points[0]).toEqual([6.5, 5.5]);
    expect(townLines[0]!.points[townLines[0]!.points.length - 1]).toEqual([6, 5.5]);
    expect(wayLines(new Map([[5 * W + 6, WAY_TOWN]]), W, H, 6, 5, sea)).toEqual([]);
  });
  it("joins over the seam and runs a river into the sea", () => {
    const ways = new Map([[5 * W, WAY_RIVER], [5 * W + W - 1, WAY_RIVER]]);
    const lines = wayLines(ways, W, H, 0, 5, (x, y) => x === 1 && y === 5);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.points.map(([x]) => x).sort((a, b) => a - b)[0]).toBe(0);
    expect(Math.max(...lines[0]!.points.map(([x]) => x))).toBe(1);
  });

  it("carves riverbeds with shaded banks and joins seamlessly across the map seam", () => {
    const ways = new Map([[8 * W, WAY_RIVER], [8 * W + 1, WAY_RIVER], [8 * W + W - 1, WAY_RIVER]]);
    const baseMap = mapOf(() => id("grassland"));
    const riverMap: ReliefMap = { ...baseMap, ways };
    const flatR = new Relief(baseMap);
    const carvedR = new Relief(riverMap);
    const bank = carvedR.at(0.5, 8.85);
    const bed = carvedR.at(0.5, 8.5);
    expect(bed.height).toBeLessThan(flatR.at(0.5, 8.5).height - 0.05);
    expect(bed.height).toBeLessThan(bank.height - 0.05);
    expect(bed.r).toBeLessThan(bank.r);

    const west = chunkGround(carvedR, 0, 0, 16, 16);
    const east = chunkGround(carvedR, 16, 0, 16, 16);
    const row = 8 * CELLS + CELLS / 2;
    expect(east.heights[row * east.cols + east.cols - 1]).toBeCloseTo(west.heights[row * west.cols]!, 5);
    expect(east.normals[(row * east.cols + east.cols - 1) * 3]).toBeCloseTo(west.normals[row * west.cols * 3]!, 4);
    expect(riverMaterial({ value: 0 }, planeUniforms()).customProgramCacheKey()).toBe("mysteries-river");
  });

  it("lets a river flow to the sea from tile to tile, round its bends and over the seam", () => {
    // From (1, 4) down, west over the seam, and down again into the sea south of row 6; a second arm joins from the east.
    const course = [[1, 4], [1, 5], [0, 5], [W - 1, 5], [W - 1, 6], [2, 5]] as const;
    const ways = new Map(course.map(([x, y]) => [y * W + x, WAY_RIVER]));
    const isSea = (_x: number, y: number): boolean => y === 7;
    const steps = riverSteps(ways, W, H, isSea);
    expect(course.map(([x, y]) => steps.get(y * W + x))).toEqual([4, 3, 2, 1, 0, 4]);
    const flow = (x: number, y: number): [number, number][][] => wayLines(ways, W, H, x, y, isSea).map((l) => downstream(l.points, steps, W)).map((p) => [p[0]!, p[p.length - 1]!]);
    expect(flow(W - 1, 6)).toEqual([[[W - 0.5, 6], [W - 0.5, 7]]]);
    expect(flow(W - 1, 5)).toEqual([[[W, 5.5], [W - 0.5, 6]]]);
    expect(flow(0, 5)).toEqual([[[1, 5.5], [0, 5.5]]]);
    // Where they meet, both arms run in and one runs out.
    expect(flow(1, 5)).toEqual([[[1.5, 5], [1.5, 5.5]], [[2, 5.5], [1.5, 5.5]], [[1.5, 5.5], [1, 5.5]]]);
    // The mouth can be unexplored: the river still runs one way.
    expect(riverSteps(new Map([[5 * W + 3, WAY_RIVER], [5 * W + 4, WAY_RIVER]]), W, H, sea)).toEqual(new Map([[5 * W + 3, 0], [5 * W + 4, 1]]));
  });

  it("keeps river water over its bed on land and lets it taper smoothly into the sea past the coast", () => {
    for (const bed of [0, 0.05, 0.3]) expect(riverWater(bed)).toBeGreaterThan(bed);
    expect(riverWater(0)).toBeCloseTo(0.008, 6);
    expect(riverWater(-0.025)).toBeGreaterThan(0);
    expect(riverWater(-0.025)).toBeLessThan(riverWater(0));
    expect(riverWater(-0.1)).toBeLessThan(-0.1);
  });

  it("tags river sources and mouths and tapers their caps and riverbed carving", () => {
    // Source at (4, 8), bend/through at (5, 8), mouth into sea at (6, 8); isolated tile at (10, 10); 3-way fork at (15, 8).
    const ways = new Map([
      [8 * W + 4, WAY_RIVER],
      [8 * W + 5, WAY_RIVER],
      [8 * W + 15, WAY_RIVER],
      [8 * W + 14, WAY_RIVER],
      [8 * W + 16, WAY_RIVER],
      [9 * W + 15, WAY_RIVER],
      [10 * W + 10, WAY_RIVER],
    ]);
    const isSea = (x: number, y: number): boolean => x === 6 && y === 8;

    const [sourceLine] = wayLines(ways, W, H, 4, 8, isSea);
    expect(sourceLine!.startCap).toBe("source");
    expect(sourceLine!.endCap).toBeUndefined();

    const [mouthLine] = wayLines(ways, W, H, 5, 8, isSea);
    expect(mouthLine!.startCap).toBeUndefined();
    expect(mouthLine!.endCap).toBe("mouth");

    const [isolatedLine] = wayLines(ways, W, H, 10, 10, isSea);
    expect(isolatedLine!.startCap).toBe("source");
    expect(isolatedLine!.endCap).toBe("source");
    expect(isolatedLine!.points.length).toBeGreaterThan(3);

    const forkLines = wayLines(ways, W, H, 15, 8, isSea);
    expect(forkLines).toHaveLength(3);
    for (const fl of forkLines) {
      expect(fl.startCap).toBeUndefined();
      expect(fl.endCap).toBeUndefined();
    }

    // Cap profile tapers width and alpha to 0 at source/mouth tips, and stays full in the river body.
    expect(riverCapProfile("source", undefined, 0, 0.5)).toMatchObject({ widthScale: 0, capAlpha: 0 });
    expect(riverCapProfile("source", undefined, 0, 0.5).tipSink).toBeGreaterThan(0.04);
    const midSource = riverCapProfile("source", undefined, 0.14, 0.5);
    expect(midSource.widthScale).toBeGreaterThan(0.5);
    expect(midSource.widthScale).toBeLessThan(1);
    expect(midSource.capAlpha).toBeGreaterThan(0.5);
    expect(midSource.capAlpha).toBeLessThan(1);
    expect(riverCapProfile("source", undefined, 0.4, 0.5)).toEqual({ widthScale: 1, capAlpha: 1, tipSink: 0 });

    expect(riverCapProfile(undefined, "mouth", 1, 1)).toEqual({ widthScale: 0, capAlpha: 0, tipSink: 0 });
    const nearMouth = riverCapProfile(undefined, "mouth", 0.85, 1);
    expect(nearMouth.widthScale).toBeGreaterThan(0.5);
    expect(nearMouth.widthScale).toBeLessThan(1);
    expect(nearMouth.capAlpha).toBeGreaterThan(0);
    expect(nearMouth.capAlpha).toBeLessThan(1);
    expect(riverCapProfile(undefined, undefined, 0, 1)).toEqual({ widthScale: 1, capAlpha: 1, tipSink: 0 });

    // Riverbed carving tapers smoothly at the source tip instead of leaving a crater at tile center.
    const baseMap = mapOf(() => id("grassland"));
    const flatR = new Relief(baseMap);
    const carvedR = new Relief({ ...baseMap, ways });
    expect(carvedR.at(4.5, 8.5).height).toBeCloseTo(flatR.at(4.5, 8.5).height, 4);
    expect(carvedR.at(4.9, 8.5).height).toBeLessThan(flatR.at(4.9, 8.5).height - 0.05);
    expect(carvedR.at(15.5, 8.5).height).toBeLessThan(flatR.at(15.5, 8.5).height - 0.05);
  });
});

describe("the 3D models", () => {
  const content = new URL("../../../../data/core-content/content/", import.meta.url);
  const units = readdirSync(content)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => [...readFileSync(new URL(f, content), "utf8").matchAll(/"id":\s*"(core:unit\/[^"]+)"/g)].map((m) => m[1]!));

  it("gives every Core unit a look", () => {
    expect(units.length).toBeGreaterThan(150);
    expect(units.filter((u) => lookOf(u) === undefined)).toEqual([]);
  });

  it("builds every body, city and feature about a tile in size", () => {
    const check = (name: string, m: ReturnType<typeof featureModel>): void => {
      if (!m) return;
      m.lit.computeBoundingBox();
      const { min, max } = m.lit.boundingBox!;
      expect(Number.isFinite(max.y), name).toBe(true);
      expect(min.y, name).toBeGreaterThan(-0.35);
      expect(max.y, name).toBeLessThan(1.6);
      expect(Math.max(-min.x, max.x, -min.z, max.z), name).toBeLessThan(1.15);
    };
    for (const body of BODIES) check(body, unitModel({ body, skin: 0x808080, trim: 0x404040, wings: true }, 0x3a6fd8));
    for (const tier of CITY_TIERS) check(tier, cityModel(tier, 0x3a6fd8));
    for (const kind of FEATURE_KINDS) check(kind, featureModel(kind));
    check("tree", treeModel("pine"));
    expect(categoryLook(undefined).body).toBe("spear");
  });
});

describe("overland walk animation", () => {
  it("plans a tile-by-tile walk, turns along each segment, and wraps across the seam", () => {
    const plan = planWalk(6.5, 6.5, W, 5.5, 5.5, [
      { plane: 0, x: 5, y: 5 },
      { plane: 0, x: 6, y: 5 },
      { plane: 0, x: 6, y: 6 },
    ])!;
    expect(plan).toBeDefined();
    expect(plan.cells).toBeCloseTo(2, 5);
    expect(plan.duration).toBeGreaterThan(320);

    const first = sampleWalk(plan, 0.25);
    expect(first.x).toBeCloseTo(6.0, 5);
    expect(first.y).toBeCloseTo(5.5, 5);
    expect(first.facing).toBeCloseTo(Math.PI / 2, 5);

    const second = sampleWalk(plan, 0.75);
    expect(second.x).toBeCloseTo(6.5, 5);
    expect(second.y).toBeCloseTo(6.0, 5);
    expect(second.facing).toBeCloseTo(0, 5);

    const end = sampleWalk(plan, 1);
    expect(end.x).toBeCloseTo(6.5, 5);
    expect(end.y).toBeCloseTo(6.5, 5);

    const seam = planWalk(0.5, 8.5, W, 31.5, 8.5)!;
    expect(seam.cells).toBeCloseTo(1, 5);
    expect(sampleWalk(seam, 0.5).x).toBeCloseTo(0, 5);
  });

  it("drives a rigged unit's gait pose during the walk", () => {
    const model = unitModel(lookOf("core:unit/human-spearmen")!, 0x3a6fd8);
    expect(model.rig).toBeDefined();
    const mid = poseOf(model.rig!.gait, { walk: { at: 0.75, cells: 2 } });
    const legAngle = Math.abs(mid.legL?.rx ?? 0) + Math.abs(mid.legR?.rx ?? 0);
    expect(legAngle).toBeGreaterThan(0.1);
  });
});

describe("3D chunk frustum coverage", () => {
  it("covers the far corners of a tilted wide view and wraps across the seam", () => {
    const camera = new PerspectiveCamera(35, 16 / 9, 0.1, 400);
    const lookX = 30;
    const lookZ = 20;
    const distance = 35;
    const pitch = 0.55;
    camera.position.set(lookX, Math.sin(pitch) * distance, lookZ + Math.cos(pitch) * distance);
    camera.lookAt(lookX, 0, lookZ);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const view = frustumView(camera, lookX, lookZ, 40);
    // Top-right corner on y=0 is well beyond the old 1.7*tilesY*0.75 square reach.
    expect(view.originX).toBeLessThan(0);
    expect(view.originX + view.tilesX).toBeGreaterThan(60);
    expect(view.originY).toBeLessThan(-10);

    // On a 60x40 map, the wide frustum sees chunks across multiple wrapped copies.
    const placed = chunksInView(view, 60, 40);
    const copies = new Set(placed.map((c) => c.copy));
    expect(copies.size).toBeGreaterThan(1);
  });
});
