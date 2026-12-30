// Per-unit art: a unit piece reaches the renderer with its record ID as `unit`, a city or untyped unit without.
import { describe, expect, it } from "vitest";
import { unitKeyOf } from "renderer";
import { withBanner } from "../src/map";
import { withUnit } from "../src/online-map";

const spearmen = { id: 1, x: 2, y: 3, mine: true, plane: 0, record: "core:unit/human-spearmen" };
const city = { id: 2, x: 4, y: 5, mine: false, plane: 0, name: "Aldor" };

describe("unit pieces", () => {
  it("the single-player map passes the unit's record as its content id", () => {
    expect(withBanner(spearmen).unit).toBe("core:unit/human-spearmen");
    expect("unit" in withBanner(city)).toBe(false);
  });
  it("the online map does too", () => {
    expect(withUnit(spearmen).unit).toBe("core:unit/human-spearmen");
    expect(withUnit(city)).toBe(city);
  });
  it("the renderer picks the unit's own figure when the skin has it, else the category", () => {
    const has = (k: string): boolean => k === "unit/human-spearmen/figure";
    expect(unitKeyOf(withBanner(spearmen), has)).toBe("unit/human-spearmen/figure");
    expect(unitKeyOf(withBanner(spearmen))).toBe("unit/spearman/figure");
  });
});
