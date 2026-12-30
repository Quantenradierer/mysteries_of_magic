import { describe, expect, it } from "vitest";
import {
  TERRAIN_KINDS,
  allFigureKeys,
  allTerrainKeys,
  cityKeyOf,
  crestShape,
  hexColour,
  stackBadge,
  tileKey,
  cityTiles,
  crestInk,
  flagGeometry,
  COUNT_MARKER,
  SELECTED_INSET,
  stacks,
  terrainKeyOf,
  unitKeyOf,
  visibleFeatures,
  type MapFeature,
  type MapPiece,
} from "./sprites";

const p = (id: number, x: number, mine = true): MapPiece => ({ id, x, y: 1, mine, plane: 0 });

describe("sprites", () => {
  it("picks keys with a fallback", () => {
    expect(unitKeyOf({ category: "archer" })).toBe("unit/archer/figure");
    expect(unitKeyOf({})).toBe("unit/spearman/figure");
    expect(cityKeyOf({ tier: "village" })).toBe("city/village/figure");
    expect(cityKeyOf({})).toBe("city/town/figure");
    expect(new Set(allFigureKeys()).size).toBe(allFigureKeys().length);
  });
  it("prefers a unit's own figure when the skin has it", () => {
    const has = (k: string): boolean => k === "unit/human-spearmen/figure";
    expect(unitKeyOf({ category: "infantry", unit: "core:unit/human-spearmen" }, has)).toBe("unit/human-spearmen/figure");
    expect(unitKeyOf({ category: "infantry", unit: "core:unit/orcs-spearmen" }, has)).toBe("unit/infantry/figure");
    expect(unitKeyOf({ unit: "core:unit/orcs-spearmen" }, has)).toBe("unit/spearman/figure");
    expect(unitKeyOf({ category: "archer", unit: "core:unit/human-spearmen" })).toBe("unit/archer/figure");
    expect(unitKeyOf({ unit: "core:unit/Bad Name" }, () => true)).toBe("unit/spearman/figure");
  });
  it("loads every per-unit figure the skin lists", () => {
    const keys = allFigureKeys(["unit/orcs-bowmen/figure", "unit/infantry/figure", "city/town/figure", "terrain/flat/tile", "unit/a/b/figure"]);
    expect(keys).toContain("unit/orcs-bowmen/figure");
    expect(keys.filter((k) => k === "unit/infantry/figure")).toHaveLength(1);
    expect(keys).not.toContain("terrain/flat/tile");
    expect(keys).not.toContain("unit/a/b/figure");
    expect(allFigureKeys()).not.toContain("unit/orcs-bowmen/figure");
  });
  it("groups stacks per tile and counts them", () => {
    const s = stacks([p(5, 0), p(2, 0), p(9, 3)]);
    expect(s).toHaveLength(2);
    expect(s[0]!.count).toBe(2);
    expect(s[0]!.piece.id).toBe(2);
    expect(stackBadge(1)).toBeUndefined();
    expect(stackBadge(3)).toBe("3");
    expect(stackBadge(1, true)).toBe("1");
    expect(stackBadge(0, true)).toBeUndefined();
  });
  it("prefers a rival unit with a record over a lower-id untyped one in the same stack", () => {
    const rival = stacks([
      { id: 10, x: 2, y: 1, mine: false, plane: 0 },
      { id: 25, x: 2, y: 1, mine: false, plane: 0, unit: "core:unit/longbowmen" },
    ]);
    expect(rival).toHaveLength(1);
    expect(rival[0]!.count).toBe(2);
    expect(rival[0]!.piece.id).toBe(25);
    expect(rival[0]!.piece.unit).toBe("core:unit/longbowmen");
  });
  it("hides node owners on request", () => {
    const f: MapFeature[] = [
      { x: 0, y: 0, plane: 0, kind: "node-chaos", banner: "#ff0000", crest: 1 },
      { x: 1, y: 0, plane: 0, kind: "tower", banner: "#ff0000", crest: 1 },
    ];
    const out = visibleFeatures(f, false);
    expect(out[0]!.banner).toBeUndefined();
    expect(out[1]!.banner).toBe("#ff0000");
    expect(visibleFeatures(f, true)[0]!.banner).toBe("#ff0000");
  });
  it("maps crests and colours", () => {
    expect(crestShape(0)).not.toBe(crestShape(1));
    expect(crestShape(8)).toBe(crestShape(0));
    expect(crestShape(-1)).toBe(crestShape(7));
    expect(hexColour("#102030", 0)).toBe(0x102030);
    expect(hexColour("red", 7)).toBe(7);
  });
  it("maps terrain codes to skin tile keys and falls back to flat", () => {
    TERRAIN_KINDS.forEach((kind, code) => {
      expect(terrainKeyOf(code)).toBe(`terrain/${kind}/tile`);
    });
    expect(terrainKeyOf(-1)).toBe("terrain/flat/tile");
    expect(terrainKeyOf(TERRAIN_KINDS.length)).toBe("terrain/flat/tile");
    const keys = allTerrainKeys();
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("town marks", () => {
  it("keys tiles and finds city tiles", () => {
    const city = { id: 1, x: 3, y: 4, plane: 0, mine: true } as MapPiece;
    expect(tileKey(city)).toBe("0:3:4");
    expect(cityTiles([city]).has("0:3:4")).toBe(true);
    expect(cityTiles([city]).has("1:3:4")).toBe(false);
  });
  it("picks a contrasting crest ink", () => {
    expect(crestInk(0xffee66)).toBe(0x101018);
    expect(crestInk(0x203080)).toBe(0xffffff);
  });
  it("keeps the flag, the count marker and the selected inset apart", () => {
    const f = flagGeometry(true);
    expect(f.poleBottom).toBeLessThan(COUNT_MARKER.y);
    expect(f.poleX + f.width).toBeLessThanOrEqual(48);
    expect(f.poleX).toBeGreaterThan(24);
    expect(SELECTED_INSET.x + SELECTED_INSET.size).toBeLessThanOrEqual(COUNT_MARKER.x);
    const s = flagGeometry(false);
    // Planted in the ground, so it reaches lower than the marker but stays left of it.
    expect(s.poleX + s.width).toBeLessThan(COUNT_MARKER.x);
    expect(s.poleBottom).toBeLessThanOrEqual(48);
    expect(COUNT_MARKER.x + COUNT_MARKER.width).toBeLessThanOrEqual(48);
    expect(COUNT_MARKER.y + COUNT_MARKER.height).toBeLessThanOrEqual(48);
  });
});
