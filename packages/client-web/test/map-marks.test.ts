import { describe, expect, it } from "vitest";
import labels from "../../ui/src/terrain-labels.json";
import { cityLook, marksOf } from "../src/map";

describe("marksOf", () => {
  it("splits the marks of one plane into ways and map features", () => {
    // A 10 x 5 map: plane 1 starts at index 50.
    const { ways, features } = marksOf([[3, 8, 0], [12, 1 | 4, 5], [53, 1, 2]], 0, 10, 5);
    expect([...ways]).toEqual([[3, 8], [12, 1]]);
    expect(features).toEqual([
      { x: 2, y: 1, plane: 0, kind: "corruption" },
      { x: 2, y: 1, plane: 0, kind: "gold" },
    ]);
    expect(marksOf([[53, 1, 2]], 1, 10, 5)).toEqual({ ways: new Map([[3, 1]]), features: [{ x: 3, y: 0, plane: 1, kind: "coal" }] });
  });

  it("names every special as the Surveyor does", () => {
    labels.specials.forEach((name, code) => {
      const kind = marksOf([[0, 0, code]], 0, 10, 5).features[0]?.kind;
      expect(kind).toBe(name?.split("/").at(-1));
    });
  });
});

describe("cityLook", () => {
  it("draws a city by its size and its walls", () => {
    const tier = (population: number, outpost = false): string => cityLook({ outpost, population, buildings: [] }).tier;
    expect([tier(0, true), ...[1, 4, 5, 8, 9, 12, 13, 25].map((n) => tier(n))]).toEqual(["outpost", "hamlet", "hamlet", "village", "village", "town", "town", "city", "city"]);
    expect(cityLook({ outpost: false, population: 6, buildings: [{ id: "core:building/granary" }] }).walls).toBe(false);
    expect(cityLook({ outpost: false, population: 6, buildings: [{ id: "core:building/city-walls" }] })).toEqual({ tier: "village", walls: true });
  });
});
