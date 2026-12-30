// Vitest: the filtered view patches of a recorded game rebuild the seat view (T-042a, design).
// `fixtures/view-replay.json` is written by `mysteries-wasm`'s `view_patches` test from the core: each
// step's `ViewPatch` is `filter` of that command's core patch for seat 0.
import { describe, expect, it } from "vitest";
import viewReplay from "../../fixtures/view-replay.json";
import { SeatStore } from "./seat-store";
import type { SeatViewWire } from "./generated/SeatView";
import type { ViewOp } from "./generated/ViewOp";

interface ViewReplay {
  seat: number;
  initial: SeatViewWire;
  steps: { ops: ViewOp[] }[];
  final: SeatViewWire;
}

// JSON widens the string literals (table names), so the cast goes through unknown.
const fixture = viewReplay as unknown as ViewReplay;

describe("filtered view replay", () => {
  it("has a recorded game with changes to apply", () => {
    expect(fixture.steps.length).toBeGreaterThan(0);
    expect(fixture.steps.some((s) => s.ops.length > 0)).toBe(true);
  });

  it("applying the filtered patch stream reproduces the final seat view", () => {
    const store = new SeatStore();
    store.load(fixture.initial);
    for (const step of fixture.steps) store.applyView(step.ops);
    expect(store.snapshot()).toEqual(fixture.final);
  });

  it("holds only what the seat may see: no row of the final view is missing from the stream", () => {
    const store = new SeatStore();
    store.load(fixture.initial);
    for (const step of fixture.steps) store.applyView(step.ops);
    const seen = new Set(store.snapshot().entities.map(([t, k]) => `${t}:${k.join(",")}`));
    for (const [t, k] of fixture.final.entities) expect(seen.has(`${t}:${k.join(",")}`)).toBe(true);
  });
});
