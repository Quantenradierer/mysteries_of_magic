import { Color, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { CITY_TIERS, FEATURE_KINDS, type FeatureKind } from "../../sprites";
import { TERRAIN_IDS } from "../../terrain-art";
import { tileStates } from "../../tile-state";
import { catalogue } from "../catalogue";
import { type ModelGeometry, triangles } from "../kit";
import { chunkGround, chunkProps, chunkThorns, chunkTrees, groundHeight, LODE_PAD, Relief, SITE_PAD, type Pad, type ReliefMap } from "../relief";
import { cityModel, featureModel, isLode, isSite, propModel, PROPS, treeModel } from ".";

const BLUE = 0x3a6fd8;
const entries = catalogue([]).filter((e) => e.group === "Map" && e.finished);
const box = (m: ModelGeometry): { min: Vector3; max: Vector3; wide: number } => {
  m.lit.computeBoundingBox();
  const { min, max } = m.lit.boundingBox!;
  return { min, max, wide: Math.max(-min.x, max.x, -min.z, max.z) };
};

describe("the finished map models", () => {
  it("are the 27 of the list, within their limits", () => {
    const names = entries.map((e) => e.name).filter((n) => !n.endsWith("with walls"));
    expect(names).toHaveLength(27);
    for (const e of entries) expect(triangles(e.build(BLUE)), e.name).toBeLessThanOrEqual(e.limit!);
  });

  it("stand in the ground and on their tile", () => {
    for (const e of entries) {
      const m = e.build(BLUE);
      const { min, max, wide } = box(m);
      // Every edge goes into the earth, so none shows a gap on uneven ground.
      expect(min.y, e.name).toBeLessThan(0.005);
      expect(min.y, e.name).toBeGreaterThan(-0.2);
      expect(max.y, e.name).toBeLessThan(1.5);
      expect(wide, e.name).toBeLessThan(isLode(e.name as FeatureKind) ? 0.36 : 0.56);
      for (const v of m.lit.getAttribute("position").array) if (!Number.isFinite(v)) throw new Error(`${e.name}: not a number`);
    }
  });

  it("make a city wider and higher with its size, in its owner's colour, and put walls round any of them", () => {
    const sizes = CITY_TIERS.map((t) => box(cityModel(t, BLUE)));
    for (let i = 1; i < sizes.length - 1; i++) expect(sizes[i]!.wide, CITY_TIERS[i]).toBeGreaterThan(sizes[i - 1]!.wide);
    for (let i = 2; i < sizes.length; i++) expect(sizes[i]!.max.y, CITY_TIERS[i]).toBeGreaterThan(sizes[i - 1]!.max.y);
    for (const t of CITY_TIERS) {
      const colours = (banner: number): number[] => Array.from(cityModel(t, banner).lit.getAttribute("color").array);
      const [blue, red] = [colours(BLUE), colours(0xc23b3b)];
      expect(blue.filter((v, i) => v !== red[i]).length / blue.length, t).toBeGreaterThan(0.05);
      const walled = cityModel(t, BLUE, true);
      expect(triangles(walled)).toBeGreaterThan(triangles(cityModel(t, BLUE)));
      expect(box(walled).wide, t).toBeLessThan(0.56);
    }
  });

  it("give each magic node the light of its realm", () => {
    const main = (kind: FeatureKind): string => {
      const c = featureModel(kind)!.glow!.getAttribute("color");
      const sum = [0, 0, 0];
      for (let i = 0; i < c.count; i++) [c.getX(i), c.getY(i), c.getZ(i)].forEach((v, j) => (sum[j]! += v));
      const { h } = new Color(...(sum.map((v) => v / c.count) as [number, number, number])).getHSL({ h: 0, s: 0, l: 0 });
      return h > 0.5 && h < 0.7 ? "blue" : h > 0.18 && h < 0.45 ? "green" : h < 0.12 ? "red" : String(h);
    };
    expect((["node-sorcery", "node-nature", "node-chaos"] as const).map(main)).toEqual(["blue", "green", "red"]);
  });

  it("leave only roads and rivers without a model, and trees far below the limit", () => {
    expect(FEATURE_KINDS.filter((k) => !featureModel(k))).toEqual(["road", "road-enchanted", "river"]);
    expect(FEATURE_KINDS.filter((k) => isLode(k) && isSite(k))).toEqual([]);
    expect((["broadleaf", "pine", "dead"] as const).map((k) => triangles(treeModel(k)) <= 130)).toEqual([true, true, true]);
  });

  it("builds low-poly landscape props that sit in the ground", () => {
    for (const kind of PROPS) {
      const m = propModel(kind);
      const { min, max, wide } = box(m);
      expect(triangles(m), kind).toBeLessThanOrEqual(130);
      expect(min.y, kind).toBeLessThan(0.005);
      expect(min.y, kind).toBeGreaterThan(-0.2);
      expect(max.y, kind).toBeLessThan(0.5);
      expect(wide, kind).toBeLessThan(0.3);
      for (const v of m.lit.getAttribute("position").array) if (!Number.isFinite(v)) throw new Error(`${kind}: not a number`);
    }
  });
});

describe("the ground under them", () => {
  const [W, H] = [32, 20];
  const code = (name: (typeof TERRAIN_IDS)[number]): number => TERRAIN_IDS.indexOf(name);
  const AT = 8 * W + 8;
  const mapOf = (at: (x: number, y: number) => (typeof TERRAIN_IDS)[number], extra: Partial<ReliefMap> = {}): ReliefMap => {
    const terrain = new Map(Array.from({ length: W * H }, (_, i) => [i, code(at(i % W, Math.floor(i / W)))] as const));
    return { width: W, height: H, states: tileStates(W, H, terrain, [...terrain.keys()]), plane: "solarius", flat: new Set([AT]), ...extra };
  };
  const span = (map: ReliefMap, pad: Pad, r: number): [number, number] => {
    const g = chunkGround(new Relief(map), 0, 0, 16, 16);
    const heights = Array.from({ length: 24 }, (_, i) => groundHeight(g, 8 + pad.x + Math.cos(i) * r, 8 + pad.y + Math.sin(i) * r));
    return [Math.min(...heights), Math.max(...heights)];
  };

  it("is level and dry on hills, between mountains and on the coast", () => {
    for (const [pad, r] of [[SITE_PAD, 0.44], [LODE_PAD, 0.18]] as const)
      for (const at of [() => "hills", () => "mountains", (x: number, y: number) => (x === 8 && y === 8 ? "grassland" : "ocean")] as const) {
        const [low, high] = span(mapOf(at as never, { pads: new Map([[AT, pad]]) }), pad, r);
        expect(high - low).toBeLessThan(0.03);
        expect(low).toBeGreaterThan(0.1);
      }
    const [low, high] = span(mapOf(() => "hills"), SITE_PAD, 0.44);
    expect(high - low).toBeGreaterThan(0.03);
  });

  it("keeps the cone of a volcano, and stays flat where nobody has been", () => {
    const pads = new Map([[AT, LODE_PAD]]);
    expect(new Relief(mapOf(() => "volcano", { pads })).at(8.77, 8.77).height).toBe(new Relief(mapOf(() => "volcano")).at(8.77, 8.77).height);
    const blank: ReliefMap = { ...mapOf(() => "hills"), states: tileStates(W, H, new Map(), []), pads, blight: new Set([AT]) };
    expect(chunkThorns(blank, 0, 0, 16, 16)).toEqual([]);
    expect(new Relief(blank).at(8.77, 8.77).fog).toBe(0);
  });

  it("turns dark under corruption, with thorns clear of what stands there and dead trees", () => {
    const blight = new Set([AT]);
    const [dark, plain] = [new Relief(mapOf(() => "grassland", { blight })).at(8.5, 8.5), new Relief(mapOf(() => "grassland")).at(8.5, 8.5)];
    expect(dark.g).toBeLessThan(plain.g * 0.6);
    expect(dark.height).toBe(plain.height);
    const thorns = chunkThorns(mapOf(() => "grassland", { blight, pads: new Map([[AT, LODE_PAD]]) }), 0, 0, 16, 16);
    expect(thorns.length).toBeGreaterThan(2);
    for (const t of thorns) expect(Math.hypot(t.x - 8 - LODE_PAD.x, t.y - 8 - LODE_PAD.y)).toBeGreaterThan(LODE_PAD.r * 0.7);
    const forest = chunkTrees(mapOf(() => "forest", { blight, flat: new Set() }), 0, 0, 16, 16);
    expect(new Set(forest.filter((t) => t.kind === "dead").map((t) => `${Math.floor(t.x)},${Math.floor(t.y)}`))).toEqual(new Set(["8,8"]));
    expect(new Set(chunkTrees(mapOf(() => "swamp"), 0, 0, 16, 16).map((t) => t.kind))).toEqual(new Set(["dead"]));
  });

  it("scatters biome props around tile perimeters while keeping centres, flats, pads and unexplored clear", () => {
    const blank: ReliefMap = { ...mapOf(() => "hills"), states: tileStates(W, H, new Map(), []) };
    expect(chunkProps(blank, 0, 0, 16, 16)).toEqual([]);

    const flat = new Set([AT]);
    expect(chunkProps(mapOf(() => "mountains", { flat }), 0, 0, 16, 16).filter((p) => Math.floor(p.x) === 8 && Math.floor(p.y) === 8)).toEqual([]);

    const padded = chunkProps(mapOf(() => "volcano", { flat: new Set(), pads: new Map([[AT, LODE_PAD]]) }), 0, 0, 16, 16)
      .filter((p) => Math.floor(p.x) === 8 && Math.floor(p.y) === 8);
    expect(padded.length).toBeGreaterThan(0);
    for (const p of padded) {
      expect(Math.hypot(p.x - 8 - LODE_PAD.x, p.y - 8 - LODE_PAD.y)).toBeGreaterThanOrEqual(LODE_PAD.r * 0.85);
      expect(Math.hypot(p.x - 8.5, p.y - 8.5)).toBeGreaterThanOrEqual(0.28);
    }

    expect(new Set(chunkProps(mapOf(() => "swamp", { flat: new Set() }), 0, 0, 16, 16).map((p) => p.kind))).toEqual(new Set(["reeds", "grass-tuft", "shrub"]));
    expect(new Set(chunkProps(mapOf(() => "volcano", { flat: new Set() }), 0, 0, 16, 16).map((p) => p.kind))).toEqual(new Set(["basalt"]));
    expect(chunkProps(mapOf(() => "desert", { flat: new Set() }), 0, 0, 16, 16).some((p) => p.kind === "cactus")).toBe(true);
    expect(chunkProps(mapOf(() => "mountains", { flat: new Set() }), 0, 0, 16, 16).some((p) => p.kind === "crag")).toBe(true);
    expect(chunkProps(mapOf(() => "grassland", { flat: new Set() }), 0, 0, 16, 16).some((p) => p.kind === "grass-tuft")).toBe(true);
    expect(chunkProps(mapOf(() => "shore", { flat: new Set() }), 0, 0, 16, 16).some((p) => p.kind === "sea-stack")).toBe(true);
    expect(chunkProps(mapOf(() => "tundra", { flat: new Set() }), 0, 0, 16, 16).some((p) => p.kind === "boulder")).toBe(true);
  });
});
