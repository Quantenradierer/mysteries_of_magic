// The animation scheduler (T-830a): the ticker runs only while an animation does, and the settings
// complete animations at once.
import { describe, expect, it } from "vitest";
import { ANIM_MS, AnimKind, AnimationScheduler } from "./battle-animation";

const ticker = () => {
  const log: string[] = [];
  return { log, start: () => log.push("start"), stop: () => log.push("stop") };
};

describe("animation scheduler", () => {
  it("starts the ticker for each kind and stops it when idle", () => {
    for (const kind of [AnimKind.Walk, AnimKind.Melee, AnimKind.Ranged, AnimKind.Spell, AnimKind.Breach, AnimKind.Damage]) {
      const t = ticker();
      const s = new AnimationScheduler(t);
      const seen: number[] = [];
      let done = false;
      s.play(kind, (p) => seen.push(p), () => (done = true));
      expect(s.busy).toBe(true);
      expect(t.log).toEqual(["start"]);
      s.tick(10);
      expect(done).toBe(false);
      s.tick(10_000);
      expect(done).toBe(true);
      expect(s.busy).toBe(false);
      expect(t.log).toEqual(["start", "stop"]);
      expect(seen[0]).toBe(0);
      expect(seen.at(-1)).toBe(1);
    }
  });

  it("keeps one ticker for overlapping animations", () => {
    const t = ticker();
    const s = new AnimationScheduler(t);
    s.play(AnimKind.Walk, () => {});
    s.play(AnimKind.Spell, () => {});
    expect(t.log).toEqual(["start"]);
    s.tick(10_000);
    expect(t.log).toEqual(["start", "stop"]);
  });

  it("completes at once when its setting is off, the speed is zero, or headless", () => {
    const t = ticker();
    const s = new AnimationScheduler(t);
    s.settings = { movement: false, spells: true, speed: 1 };
    const walk: number[] = [];
    let done = 0;
    s.play(AnimKind.Walk, (p) => walk.push(p), () => done++);
    expect(walk).toEqual([1]);
    expect(done).toBe(1);
    s.settings = { movement: true, spells: false, speed: 1 };
    s.play(AnimKind.Spell, () => {}, () => done++);
    s.settings = { movement: true, spells: true, speed: 0 };
    s.play(AnimKind.Melee, () => {}, () => done++);
    new AnimationScheduler(undefined).play(AnimKind.Ranged, () => {}, () => done++);
    expect(done).toBe(4);
    expect(t.log).toEqual([]);
    expect(s.busy).toBe(false);
  });

  it("stretches an animation on request", () => {
    const s = new AnimationScheduler(ticker());
    const seen: number[] = [];
    s.play(AnimKind.Melee, (p) => seen.push(p), undefined, 2);
    s.tick(ANIM_MS[AnimKind.Melee]);
    expect(seen.at(-1)).toBeCloseTo(0.5);
    expect(s.busy).toBe(true);
    s.tick(ANIM_MS[AnimKind.Melee]);
    expect(seen.at(-1)).toBe(1);
    expect(s.busy).toBe(false);
  });

  it("finish completes everything running", () => {
    const t = ticker();
    const s = new AnimationScheduler(t);
    s.play(AnimKind.Breach, () => {});
    s.finish();
    expect(s.busy).toBe(false);
    expect(t.log).toEqual(["start", "stop"]);
  });
});
