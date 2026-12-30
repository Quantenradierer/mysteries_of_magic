import { describe, expect, it } from "vitest";
import { groundKeyFor, PROP_DENSITY, propKeyFor } from "./battle-props";
import { TERRAIN_IDS } from "./terrain-art";

describe("battle props", () => {
  it("is deterministic and leaves the ocean bare", () => {
    for (let x = 0; x < 21; x++) for (let y = 0; y < 22; y++) {
      expect(propKeyFor("grassland", x, y)).toBe(propKeyFor("grassland", x, y));
      expect(propKeyFor("ocean", x, y)).toBeUndefined();
    }
  });

  it("scatters about the stated density and only uses battle/prop keys", () => {
    let n = 0;
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) {
      const key = propKeyFor("forest", x, y);
      if (key) {
        n++;
        expect(key).toMatch(/^battle\/prop\/[a-z-]+$/);
      }
    }
    expect(n).toBeGreaterThan(1600 * (PROP_DENSITY - 6) / 100);
    expect(n).toBeLessThan(1600 * (PROP_DENSITY + 6) / 100);
  });

  it("names a tile or its variant for every terrain", () => {
    for (const id of TERRAIN_IDS) expect(groundKeyFor(id, 3, 4)).toMatch(new RegExp(`^battle/${id}/(tile|alt)$`));
    expect(groundKeyFor(undefined, 0, 0)).toBeUndefined();
  });
});
