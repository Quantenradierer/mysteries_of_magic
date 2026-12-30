import { describe, expect, it } from "vitest";
import { terrainColour } from "./palette";
import { TERRAIN_IDS } from "./terrain-art";

const of = (id: (typeof TERRAIN_IDS)[number]): number[] => {
  const c = terrainColour(TERRAIN_IDS.indexOf(id));
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
};

describe("terrainColour", () => {
  it("gives every terrain its own colour", () => {
    expect(new Set(TERRAIN_IDS.map((_, i) => terrainColour(i))).size).toBe(TERRAIN_IDS.length);
  });

  it("gives Lunarius its own colours, as far apart", () => {
    const lunarius = TERRAIN_IDS.map((_, i) => terrainColour(i, 1));
    expect(new Set(lunarius).size).toBe(TERRAIN_IDS.length);
    lunarius.forEach((c, i) => expect(c).not.toBe(terrainColour(i)));
  });

  it("paints water blue and woods and grass green", () => {
    for (const id of ["ocean", "shore", "river"] as const) expect(Math.max(...of(id))).toBe(of(id)[2]);
    for (const id of ["forest", "grassland"] as const) expect(Math.max(...of(id))).toBe(of(id)[1]);
  });
});
