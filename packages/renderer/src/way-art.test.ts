import { describe, expect, it } from "vitest";
import { TERRAIN_IDS } from "./terrain-art";
import { tileStates } from "./tile-state";
import { DIAGONAL_STRETCH, riverPieces, ROAD_LAYERS, roadPieces, WAY_ENCHANTED_ROAD, WAY_RIVER, WAY_ROAD, WAY_TOWN, wayStates } from "./way-art";

const W = 5;
const H = 5;
const grass = TERRAIN_IDS.indexOf("grassland");
const ocean = TERRAIN_IDS.indexOf("ocean");
const frames = new Set([
  ...["lake", "spring", "straight", "bend", "fork", "cross", "mouth"].map((s) => `feature/river/${s}/0`),
  ...["road", "road-enchanted"].flatMap((k) => ["arm", "hub"].flatMap((p) => ROAD_LAYERS.map((l) => `feature/${k}/${p}/${l}/0`))),
]);
const land = (...sea: number[]) => tileStates(W, H, new Map(Array.from({ length: W * H }, (_, i) => [i, sea.includes(i) ? ocean : grass])), []);
const ways = (bits: number, ...cells: number[]) => wayStates(W, H, new Map(cells.map((c) => [c, bits])));
const river = (w: Float64Array, s: Float64Array, x: number, y: number) => riverPieces(frames, w, s, W, H, x, y).map((p) => [p.key.split("/")[2], p.turn]);

describe("riverPieces", () => {
  it("joins a river tile to its four neighbours, not to its diagonal ones", () => {
    // (2,1), (2,2) and (3,2) are river; (1,1) touches (2,2) only at a corner.
    const w = ways(WAY_RIVER, 7, 12, 13, 6);
    expect(river(w, land(), 2, 2)).toEqual([["bend", 0]]);
    expect(river(w, land(), 0, 0)).toEqual([]);
  });

  it("wraps at the seam and ends at the poles", () => {
    expect(river(ways(WAY_RIVER, 10, 14), land(), 0, 2)).toEqual([["spring", 6]]);
    expect(river(ways(WAY_RIVER, 2), land(), 2, 0)).toEqual([["lake", expect.any(Number)]]);
  });

  it("runs an ending river into the sea, straight on, with one mouth on the border", () => {
    // From the west (1,2) to (2,2); sea to the north (2,1) and to the east (3,2).
    const out = riverPieces(frames, ways(WAY_RIVER, 11, 12), land(7, 13), W, H, 2, 2);
    expect(out.map((p) => p.key)).toEqual(["feature/river/straight/0", "feature/river/mouth/0"]);
    expect([out[1]!.dx, out[1]!.dy, out[1]!.turn]).toEqual([0.5, 0, 2]);
  });

  it("gives a river that only passes the sea no mouth", () => {
    expect(river(ways(WAY_RIVER, 11, 12, 13), land(7), 2, 2)).toEqual([["straight", expect.any(Number)]]);
  });
});

describe("variants", () => {
  const many = new Set([...Array.from({ length: 6 }, (_, v) => `feature/river/straight/${v}`), ...["edge", "top"].flatMap((l) => [...Array.from({ length: 6 }, (_, v) => `feature/road/arm/${l}/${v}`), `feature/road/hub/${l}/0`])]);
  const column = Array.from({ length: 40 }, (_, y) => y);
  const line = (bits: number) => wayStates(W, 40, new Map(column.map((y) => [y * W + 2, bits])));
  const ground = tileStates(W, 40, new Map(Array.from({ length: W * 40 }, (_, i) => [i, grass])), []);

  it("a long river and a long road use all their variants, and the same ones every time", () => {
    const rivers = () => column.map((y) => riverPieces(many, line(WAY_RIVER), ground, W, 40, 2, y)[0]?.key);
    expect(new Set(rivers().slice(1, -1)).size).toBe(6);
    expect(rivers()).toEqual(rivers());
    const roads = (layer: "edge" | "top") => column.flatMap((y) => roadPieces(many, line(WAY_ROAD), W, 40, 2, y, layer).map((p) => p.key.split("/").at(-1)));
    expect(new Set(roads("top")).size).toBe(6);
    expect(roads("edge")).toEqual(roads("top"));
  });
});

describe("roadPieces", () => {
  const road = (w: Float64Array, x: number, y: number) => roadPieces(frames, w, W, H, x, y, "top").map((p) => [p.key, p.turn, p.stretch]);

  it("draws an arm to each neighbour with a road, a diagonal one stretched, and the hub last", () => {
    expect(road(ways(WAY_ROAD, 12, 7, 18), 2, 2)).toEqual([
      ["feature/road/arm/top/0", 0, 1],
      ["feature/road/arm/top/0", 3, DIAGONAL_STRETCH],
      ["feature/road/hub/top/0", 0, 1],
    ]);
  });

  it("leaves out a diagonal that a straight road already goes round", () => {
    expect(road(ways(WAY_ROAD, 12, 7, 8), 2, 2).map((p) => p[1])).toEqual([0, 0]);
  });

  it("draws an enchanted road in its own art, and nothing without the art", () => {
    const w = ways(WAY_ENCHANTED_ROAD | WAY_ROAD, 12);
    expect(road(w, 2, 2)).toEqual([["feature/road-enchanted/hub/top/0", 0, 1]]);
    expect(roadPieces(new Set(), w, W, H, 2, 2, "top")).toEqual([]);
  });

  it("connects roads and enchanted roads to adjacent town tiles without drawing roads on town-only tiles", () => {
    // (2,2) has a road, (2,1) north and (3,3) south-east are towns without road bits.
    const w = wayStates(W, H, new Map([[12, WAY_ROAD], [7, WAY_TOWN], [18, WAY_TOWN]]));
    expect(road(w, 2, 2)).toEqual([
      ["feature/road/arm/top/0", 0, 1],
      ["feature/road/arm/top/0", 3, DIAGONAL_STRETCH],
      ["feature/road/hub/top/0", 0, 1],
    ]);
    // Town-only tiles draw no road hub or arms.
    expect(road(w, 2, 1)).toEqual([]);
    expect(road(w, 3, 3)).toEqual([]);

    // An enchanted road also connects to an adjacent town tile.
    const ew = wayStates(W, H, new Map([[12, WAY_ENCHANTED_ROAD], [13, WAY_TOWN]]));
    expect(road(ew, 2, 2)).toEqual([
      ["feature/road-enchanted/arm/top/0", 2, 1],
      ["feature/road-enchanted/hub/top/0", 0, 1],
    ]);
    expect(road(ew, 3, 2)).toEqual([]);
  });
});
