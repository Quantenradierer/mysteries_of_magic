import { describe, expect, it } from "vitest";
import { FEATURE_OVERHANG, featureFrames, featureOffset, idAt, joinFrame, TERRAIN_IDS, terrainId, tileFrames, tileHash, variantOf } from "./terrain-art";
import { allEdgeShapes, edgeShape, shapeKey } from "./edge-shape";
import { tileStates } from "./tile-state";

const SHAPES = allEdgeShapes().map(shapeKey);

const frames = new Set<string>();
for (const id of ["grassland", "ocean"]) {
  for (let v = 0; v < 4; v++) frames.add(`terrain/${id}/tile/${v}`);
  for (const m of SHAPES) frames.add(`terrain/${id}/edge/${m}`);
}

function grid(rows: string[]): { states: Float64Array; w: number; h: number } {
  const ids: Record<string, number> = { g: 2, o: 5 };
  const terrain = new Map<number, number>();
  rows.forEach((r, y) => [...r].forEach((c, x) => terrain.set(y * r.length + x, ids[c]!)));
  return { states: tileStates(rows[0]!.length, rows.length, terrain, []), w: rows[0]!.length, h: rows.length };
}

describe("terrain art edge variants", () => {
  it("picks among the edge shape variants the atlas has, and only those", () => {
    const withVariants = new Set(frames);
    for (const id of ["grassland", "ocean"]) for (const m of SHAPES) for (const v of [1, 2]) withVariants.add(`terrain/${id}/edge/${m}/${v}`);
    const { states, w, h } = grid(["ggggoooo", "ggggoooo", "ggggoooo", "ggggoooo"]);
    const seen = new Set<string>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const k of tileFrames(withVariants, "solarius", states, w, h, x, y)) if (k.includes("/edge/")) seen.add(k);
    expect([...seen].every((k) => withVariants.has(k))).toBe(true);
    const plain = new Set<string>();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const k of tileFrames(frames, "solarius", states, w, h, x, y)) plain.add(k);
    expect([...plain].every((k) => frames.has(k))).toBe(true);
  });
});

describe("terrain art", () => {
  it("maps terrain values to sorted ids", () => {
    expect(terrainId(2)).toBe("grassland");
    expect(terrainId(5)).toBe("ocean");
    expect(terrainId(99)).toBeUndefined();
  });

  it("has a stable variant hash of (plane, x, y)", () => {
    expect(tileHash("solarius", 3, 4)).toBe(tileHash("solarius", 3, 4));
    const seen = new Set<number>();
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) seen.add(variantOf("solarius", x, y, 4));
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    let differ = 0;
    for (let x = 0; x < 40; x++) if (variantOf("solarius", x, 0, 4) !== variantOf("lunarius", x, 0, 4)) differ++;
    expect(differ).toBeGreaterThan(0);
  });

  it("pins the hash so it cannot drift", () => {
    expect([0, 1, 2, 3].map((x) => tileHash("solarius", x, 7))).toMatchInlineSnapshot(`
      [
        4274213523,
        444293433,
        2249336228,
        241277790,
      ]
    `);
  });

  it("uses the wrapped neighbour for the edge across the east-west seam", () => {
    // Ocean on the east column only; the grassland at x = 0 sees it across the seam.
    const { states, w, h } = grid(["gggo", "gggo", "gggo"]);
    expect(idAt(states, w, h, -1, 1)).toBe("ocean");
    const west = tileFrames(frames, "solarius", states, w, h, 0, 1);
    expect(west).toHaveLength(1); // grassland outranks ocean: no ocean edge over it
    // From the ocean's side the grassland across the seam draws an edge over the ocean tile.
    const east = tileFrames(frames, "solarius", states, w, h, 3, 1);
    expect(east[0]).toMatch(/^terrain\/ocean\/tile\//);
    // Grass lies west (x = 2) and east (x = 0 wrapped).
    expect(east.slice(1)).toEqual(["terrain/grassland/edge/10-0"]);
  });

  it("draws no edge where the neighbour is unexplored or the tile has no art", () => {
    const { states, w, h } = grid(["gg", "gg"]);
    states[1] = -1;
    expect(tileFrames(frames, "solarius", states, w, h, 0, 0)).toHaveLength(1);
    expect(tileFrames(new Set(), "solarius", states, w, h, 0, 0)).toEqual([]);
  });
});

describe("coasts of several lands in one water tile", () => {
  const all = new Set<string>();
  for (const id of ["grassland", "forest", "ocean", "shore"]) {
    all.add(`terrain/${id}/tile/0`);
    for (const m of SHAPES) for (const set of ["edge", "coast"]) all.add(`terrain/${id}/${set}/${m}`);
  }
  const at = (rows: number[][]): string[] => {
    const terrain = new Map(rows.flat().map((v, i) => [i, v] as [number, number]));
    return tileFrames(all, "solarius", tileStates(5, 3, terrain, []), 5, 3, 2, 1).slice(1);
  };
  const [F, G, O, S] = [1, 2, 5, 7];

  it("draws the water of the higher land under the lower land's ground", () => {
    expect(at([[O, G, G, G, O], [O, O, O, F, O], [O, O, O, F, O]])).toEqual([
      "terrain/forest/coast/2-0",
      "terrain/grassland/coast/1-0",
      "terrain/forest/edge/2-0",
    ]);
  });
  it("keeps the beach where a lower land only touches a corner beside the higher land", () => {
    expect(at([[O, O, F, G, O], [O, O, O, O, O], [O, O, O, O, O]])).toEqual(["terrain/forest/coast/1-0"]);
  });
  it("draws one land as its coast alone, over the shallow water", () => {
    expect(at([[O, G, G, G, O], [O, O, O, O, O], [O, S, S, S, O]])).toEqual(["terrain/shore/edge/4-0", "terrain/grassland/coast/1-0"]);
  });
});

describe("every overland terrain", () => {
  const land = TERRAIN_IDS.filter((id) => id !== "river");
  const full = new Set<string>();
  for (const id of land) {
    for (let v = 0; v < 4; v++) full.add(`terrain/${id}/tile/${v}`);
    for (const m of SHAPES) full.add(`terrain/${id}/edge/${m}`);
    for (const g of ["isolated", "edge", "interior"]) for (let v = 0; v < 2; v++) full.add(`terrain/${id}/feature/${g}/${v}`);
  }
  full.add("terrain/volcano/glow/0");
  const one = (value: number, others = 5): { states: Float64Array; w: number; h: number } => {
    const terrain = new Map<number, number>();
    for (let i = 0; i < 25; i++) terrain.set(i, i === 12 ? value : others);
    return { states: tileStates(5, 5, terrain, []), w: 5, h: 5 };
  };

  it("has tile frames for every terrain id the renderer knows, and none for a bare frame table", () => {
    TERRAIN_IDS.forEach((id, value) => {
      const { states, w, h } = one(value);
      if (id === "river") expect(tileFrames(full, "solarius", states, w, h, 2, 2)).toEqual([]);
      else expect(tileFrames(full, "solarius", states, w, h, 2, 2)[0]).toMatch(new RegExp(`^terrain/${id}/tile/[0-3]$`));
      expect(tileFrames(new Set(), "solarius", states, w, h, 2, 2)).toEqual([]); // flat-colour fallback
      expect(featureFrames(new Set(), "solarius", states, w, h, 2, 2)).toBeUndefined();
    });
  });

  it("gives features only to forest, hills, mountains and volcano, and a glow only to the volcano", () => {
    TERRAIN_IDS.forEach((id, value) => {
      const { states, w, h } = one(value);
      const f = featureFrames(full, "solarius", states, w, h, 2, 2);
      if (FEATURE_OVERHANG[id] === undefined) expect(f).toBeUndefined();
      else {
        expect(f!.keys[0]).toMatch(new RegExp(`^terrain/${id}/feature/isolated/[01]$`));
        expect(f!.keys.length).toBe(id === "volcano" ? 2 : 1);
        expect(f!.overhang).toBe(FEATURE_OVERHANG[id]);
      }
    });
  });

  it("picks the feature group by the number of same-terrain neighbours", () => {
    const forest = TERRAIN_IDS.indexOf("forest");
    const all = new Map<number, number>();
    for (let i = 0; i < 25; i++) all.set(i, forest);
    const interior = tileStates(5, 5, all, []);
    expect(featureFrames(full, "solarius", interior, 5, 5, 2, 2)!.keys[0]).toMatch(/feature\/interior\/[01]$/);
    all.set(0, 2);
    expect(featureFrames(full, "solarius", tileStates(5, 5, all, []), 5, 5, 1, 1)!.keys[0]).toMatch(/feature\/edge\/[01]$/);
    const sparse = new Set([...full].filter((k) => !k.includes("/feature/edge/") && !k.includes("/feature/interior/")));
    expect(featureFrames(sparse, "solarius", interior, 5, 5, 2, 2)!.keys[0]).toMatch(/feature\/isolated\/[01]$/);
  });
});

describe("joinFrame", () => {
  const mountains = TERRAIN_IDS.indexOf("mountains");
  const frames = new Set([0, 1].map((v) => `terrain/mountains/feature/join/${v}`));
  const at = (...cells: number[]) => tileStates(5, 5, new Map(Array.from({ length: 25 }, (_, i) => [i, cells.includes(i) ? mountains : 5])), []);

  it("joins a mountain tile to its eastern neighbour only when both are mountains", () => {
    const pair = at(11, 12);
    expect(joinFrame(frames, "solarius", pair, 5, 5, 1, 2, "east")!.keys[0]).toMatch(/^terrain\/mountains\/feature\/join\/[01]$/);
    expect(joinFrame(frames, "solarius", pair, 5, 5, 1, 2, "east")!.overhang).toBe(FEATURE_OVERHANG.mountains);
    expect(joinFrame(frames, "solarius", pair, 5, 5, 2, 2, "east")).toBeUndefined();
    expect(joinFrame(frames, "solarius", pair, 5, 5, 0, 2, "east")).toBeUndefined();
  });

  it("joins to the southern neighbour, but not past the map's last row", () => {
    const column = at(12, 17, 22);
    expect(joinFrame(frames, "solarius", column, 5, 5, 2, 2, "south")).toBeDefined();
    expect(joinFrame(frames, "solarius", column, 5, 5, 2, 2, "east")).toBeUndefined();
    expect(joinFrame(frames, "solarius", column, 5, 5, 2, 4, "south")).toBeUndefined();
    expect(joinFrame(frames, "solarius", column, 5, 5, 2, -1, "south")).toBeUndefined();
  });

  it("wraps at the seam, and a skin without joins draws none", () => {
    expect(joinFrame(frames, "solarius", at(14, 10), 5, 5, 4, 2, "east")).toBeDefined();
    expect(joinFrame(new Set(), "solarius", at(11, 12), 5, 5, 1, 2, "east")).toBeUndefined();
  });
});

describe("edge shapes", () => {
  const shape = (...cells: [number, number][]): string | undefined => {
    const s = edgeShape((dx, dy) => cells.some(([x, y]) => x === dx && y === dy));
    return s && shapeKey(s);
  };
  it("names the sides, and only the corners no side covers", () => {
    expect(shape()).toBeUndefined();
    expect(shape([0, -1])).toBe("1-0");
    expect(shape([0, -1], [-1, -1], [1, -1])).toBe("1-0");
    expect(shape([0, -1], [1, 1])).toBe("1-4");
    expect(shape([-1, 1])).toBe("0-8");
    expect(shape([-1, 0], [1, 0])).toBe("10-0"); // a strait stays open north to south
    expect(shape([0, -1], [1, 0], [0, 1], [-1, 0])).toBe("15-0");
  });
  it("lists the shape of every neighbourhood", () => {
    const seen = new Set<string>();
    for (let bits = 1; bits < 256; bits++) {
      const cells = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as [number, number][];
      seen.add(shape(...cells.filter((_, i) => (bits >> i) & 1))!);
    }
    expect([...seen].sort()).toEqual([...SHAPES].sort());
    expect(SHAPES).toHaveLength(46);
  });
});

describe("featureOffset", () => {
  it("stands a sprite of tile size above its tile by the overhang", () => {
    expect(featureOffset(48, 48, 48, 8)).toEqual({ x: 0, y: -8 });
  });

  it("lets a larger sprite reach over its neighbours by the same margin left, right and below", () => {
    const at = featureOffset(72, 76, 48, 8);
    expect(at).toEqual({ x: -12, y: -16 });
    expect(at.y + 76).toBe(48 + 12);
  });
});
