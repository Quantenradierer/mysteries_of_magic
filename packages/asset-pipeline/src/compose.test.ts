import { describe, expect, it } from "vitest";
import { checkerMap, renderMap } from "./checker.ts";
import { composeEdges, composeRivers, composeRoads } from "./compose.ts";
import { allEdgeShapes, edgeShape, shapeKey, type EdgeShape } from "../../renderer/src/edge-shape.ts";
import { coverage, maskVariants, shapeField, shapeVariants, smoothField, type Field } from "./masks.ts";
import { encodePng } from "./png.ts";
import { loadSkin } from "./skin.ts";
import { renderTiles, type Sprite } from "./sprites.ts";

const skin = await loadSkin("placeholder");
const PX = [48, 96];

describe("mask library", () => {
  it("has a mask for each corner and each side", () => {
    for (const m of [1, 2, 4, 8, 3, 6, 9, 12]) expect(skin.masks.has(m)).toBe(true);
  });
  const cache = new Map<string, Field>();
  const field = (s: EdgeShape, px: number, v = 0): Field =>
    shapeField((m) => {
      const key = `${m}/${v}/${px}`;
      if (!cache.has(key)) cache.set(key, smoothField(skin.masks, m, px, v));
      return cache.get(key)!;
    }, s, px);

  it("edge pieces reach a quarter tile in and never cover the middle of the tile", () => {
    const px = 48;
    for (const s of allEdgeShapes())
      for (let v = 0; v < shapeVariants(skin.masks, s); v++) {
        const { soft } = field(s, px, v);
        expect(soft[(px / 2) * px + px / 2]!, `${shapeKey(s)}/${v}`).toBeLessThan(0.5);
      }
    // Terrain to the north: the boundary meets both side edges at 12 px.
    for (let v = 0; v < 6; v++)
      for (const x of [0, px - 1]) {
        const { soft } = field({ sides: 1, corners: 0 }, px, v);
        expect(soft[9 * px + x]!).toBeGreaterThan(0.5);
        expect(soft[14 * px + x]!).toBeLessThan(0.5);
      }
  });

  it("pieces of neighbouring tiles join, whatever lies around them", () => {
    // Every 3 x 4 neighbourhood of two tiles side by side (and, turned, one above the other): ten cells around them.
    const px = 48;
    const line = new Map<string, number[]>();
    const edge = (s: EdgeShape | undefined, at: (i: number) => number, name: string): number[] => {
      if (s === undefined) return new Array<number>(px).fill(0);
      const key = `${shapeKey(s)}${name}`;
      if (!line.has(key)) line.set(key, Array.from({ length: px }, (_, i) => field(s, px).soft[at(i)]!));
      return line.get(key)!;
    };
    let worst = 0;
    for (let bits = 0; bits < 1 << 10; bits++) {
      const cells = [[-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1]];
      const on = (x: number, y: number): boolean => cells.some(([cx, cy], i) => cx === x && cy === y && (bits >> i) & 1);
      const beside = [edge(edgeShape(on), (i) => i * px + px - 1, "e"), edge(edgeShape((dx, dy) => on(1 + dx, dy)), (i) => i * px, "w")];
      const above = [edge(edgeShape((dx, dy) => on(dy, dx)), (i) => (px - 1) * px + i, "s"), edge(edgeShape((dx, dy) => on(1 + dy, dx)), (i) => i, "n")];
      for (const [a, b] of [beside, above]) worst = Math.max(worst, a!.reduce((sum, v, i) => sum + Math.abs(v - b![i]!), 0));
    }
    // Total difference along the shared edge, in pixels.
    expect(worst).toBeLessThan(2.5);
  }, 60_000);
});

describe("compose", () => {
  const edges = composeEdges(skin);
  it("gives every edge shape with its variants, per terrain, plane and scale", () => {
    const n = edges.filter((s) => s.key.startsWith("terrain/grassland/edge/") && s.plane === "solarius" && s.scale === "1x");
    expect(n.map((s) => s.key).sort()).toHaveLength(4 * 6 + 4 * 3 + 4 * 3 + 34);
    expect(n.some((s) => s.key === "terrain/grassland/edge/1-0/5")).toBe(true);
    expect(n.some((s) => s.key === "terrain/grassland/edge/15-0")).toBe(true);
    expect(n.some((s) => s.key === "terrain/grassland/edge/15-0/1")).toBe(false);
  });
  it("shape variants differ but all keep the boundary crossing the tile edges at their midpoints", () => {
    expect(maskVariants(skin.masks, 1)).toBe(6);
    for (const px of PX) {
      for (const m of [1, 3, 6, 9]) {
        const a = coverage(skin.masks, m, px, 0);
        const b = coverage(skin.masks, m, px, 1);
        expect(a.some((v, i) => v !== b[i])).toBe(true);
        // pixels beside the edge midpoints (the boundary crossing) agree between variants
        const h = px / 2;
        const spots = [h - 3, h + 2].flatMap((k) => [k, (px - 1) * px + k, k * px, k * px + px - 1]);
        const c0 = coverage(skin.masks, m, px, 0);
        const c2 = coverage(skin.masks, m, px, 2);
        expect(spots.map((k) => c2[k])).toEqual(spots.map((k) => c0[k]));
      }
    }
  });
  it("is deterministic", () => {
    const again = composeEdges(skin);
    expect(again.length).toBe(edges.length);
    for (let i = 0; i < edges.length; i++) expect(encodePng(again[i]!.image).equals(encodePng(edges[i]!.image))).toBe(true);
  }, 120_000);
  it("makes every river shape and road part in several variants, and every shape joins at the same width", () => {
    const sprites = [...composeRivers(skin), ...composeRoads(skin)].filter((s) => s.plane === "solarius" && s.scale === "1x");
    const count = (prefix: string): number => sprites.filter((s) => s.key.startsWith(`${prefix}/`)).length;
    for (const [shape, min] of [["straight", 6], ["bend", 6], ["fork", 3], ["cross", 2], ["spring", 4], ["lake", 2], ["mouth", 3]] as const) expect(count(`feature/river/${shape}`)).toBeGreaterThanOrEqual(min);
    for (const [part, min] of [["road/arm", 6], ["road/hub", 3], ["road-enchanted/arm", 4], ["road-enchanted/hub", 2]] as const)
      for (const layer of ["edge", "top"]) expect(count(`feature/${part}/${layer}`)).toBeGreaterThanOrEqual(min);
    // The opaque pixels of the row at the N edge: the same in every variant that has an arm there.
    const edgeRow = (s: Sprite): string => Array.from({ length: 48 }, (_, x) => (s.image.rgba[x * 4 + 3]! > 200 ? "x" : ".")).join("");
    for (const group of [/^feature\/river\/(straight|bend|fork|cross|spring)\//, /^feature\/road\/arm\/top\//, /^feature\/road-enchanted\/arm\/top\//])
      expect(new Set(sprites.filter((s) => group.test(s.key)).map(edgeRow)).size).toBe(1);
  });
  it("renders the checker map deterministically", () => {
    const sprites = [...renderTiles(skin), ...edges];
    const map = checkerMap(["grassland"], 11);
    const a = renderMap(sprites, "solarius", "1x", map);
    const b = renderMap(sprites, "solarius", "1x", map);
    expect(a.width).toBe(11 * 48);
    expect(encodePng(a).equals(encodePng(b))).toBe(true);
  }, 60_000);
});
