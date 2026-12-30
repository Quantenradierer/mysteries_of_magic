import { describe, expect, it } from "vitest";
import { ChunkCache } from "./chunk-cache";

const keys = (n: number, from = 0): string[] => Array.from({ length: n }, (_, i) => `${from + i},0`);

describe("ChunkCache (T-117a)", () => {
  it("draws only the chunks wanted, once", () => {
    const cache = new ChunkCache(10);
    const wanted = keys(4);
    const plan = cache.plan(wanted);
    expect(plan.draw).toEqual(wanted);
    cache.commit(plan, wanted);
    expect(cache.plan(wanted).draw).toEqual([]);
    expect(cache.kept()).toBe(4);
  });

  it("redraws a changed chunk only when it is wanted again", () => {
    const cache = new ChunkCache(10);
    const a = keys(2);
    cache.commit(cache.plan(a), a);
    cache.markDirty(["0,0", "7,0"]);
    expect(cache.plan(a).draw).toEqual(["0,0"]);
    // "7,0" has no texture, so it is drawn for the first time when wanted, not before.
    expect(cache.plan(["7,0"]).draw).toEqual(["7,0"]);
  });

  it("drops the textures used longest ago when the budget is exceeded, never the ones wanted", () => {
    const cache = new ChunkCache(4);
    for (let i = 0; i < 6; i++) {
      const wanted = keys(2, i * 2);
      const plan = cache.plan(wanted);
      cache.commit(plan, wanted);
      expect(cache.kept()).toBeLessThanOrEqual(4);
      for (const key of wanted) expect(cache.has(key)).toBe(true);
    }
    // The oldest are gone, the newest two pairs stay.
    expect(cache.has("0,0")).toBe(false);
    expect(cache.has("10,0")).toBe(true);
    expect(cache.has("8,0")).toBe(true);
  });

  it("keeps every wanted chunk even when they alone exceed the budget", () => {
    const cache = new ChunkCache(2);
    const wanted = keys(5);
    const plan = cache.plan(wanted);
    expect(plan.evict).toEqual([]);
    cache.commit(plan, wanted);
    expect(cache.kept()).toBe(5);
  });
});
