import { describe, expect, it } from "vitest";
import { bannerCrest, formationOffsets } from "./battle-sprites";

describe("battle sprites", () => {
  it("lays out one offset per figure up to eight", () => {
    for (let n = 0; n <= 8; n++) expect(formationOffsets(n)).toHaveLength(n);
    expect(formationOffsets(20)).toHaveLength(8);
    expect(formationOffsets(-1)).toHaveLength(0);
  });
  it("keeps every figure inside the diamond half-extent", () => {
    for (let n = 1; n <= 8; n++) for (const o of formationOffsets(n)) expect(Math.abs(o.dx) / 32 + Math.abs(o.dy) / 16).toBeLessThanOrEqual(1);
  });
  it("gives the sides distinct crests", () => {
    expect(bannerCrest(0)).not.toEqual(bannerCrest(1));
  });
});
