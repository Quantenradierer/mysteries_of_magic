// The battle log plays the results of each act one line at a time (T-045). The queue takes its
// timing from a scheduler it is given, so these tests run without timers.
import { describe, expect, it } from "vitest";
import type { BattleView, CombatantView } from "client-sdk";
import { DELAY_MS, Playback, Speed, strikeLines } from "./battle-playback";

const stack = (unit: number, figures: number, wounds = 0): CombatantView => ({
  unit,
  side: 0,
  at: { x: 0, y: unit },
  moves: 0,
  waiting: false,
  done: false,
  figures,
  wounds,
  hits: 1,
  melee: 0,
  defence: 0,
  struck: false,
  ammo: 0,
});
const battle = (combatants: CombatantView[]): BattleView =>
  ({
    battle: 1,
    plane: 0, x: 0,
    y: 0,
    field: { width: 6, height: 6, terrain: [], walls: [], gates: [] },
    sides: [
      { seat: 0, units: [1] },
      { seat: 1, units: [2] },
    ],
    active: 0,
    turn: 1,
    combatants,
  }) as BattleView;

/** A scheduler that keeps its callbacks, so a test runs them when it says. */
function manualClock() {
  const pending: { fn: () => void; ms: number; live: boolean }[] = [];
  return {
    schedule(fn: () => void, ms: number): () => void {
      const job = { fn, ms, live: true };
      pending.push(job);
      return () => {
        job.live = false;
      };
    },
    run(): void {
      for (const job of pending.splice(0)) if (job.live) job.fn();
    },
    pending: () => pending.filter((j) => j.live).length,
  };
}

describe("strike lines", () => {
  it("tells lost health and a blow without effect, not only lost figures", () => {
    const strong = { ...stack(1, 3), hits: 4 };
    expect(strikeLines(battle([strong, stack(2, 3)]), battle([{ ...strong, wounds: 2 }, stack(2, 3)]), [2])).toEqual([
      { key: "battle/log/wounded", unit: 1, health: 2 },
      { key: "battle/log/unhurt", unit: 2 },
    ]);
  });

  it("reports a stack that lost figures or wounds, and one that fell", () => {
    const before = battle([stack(1, 3), stack(2, 1)]);
    const after = battle([stack(1, 2)]);
    expect(strikeLines(before, after)).toEqual([
      { key: "battle/log/figures", unit: 1, figures: 2 },
      { key: "battle/log/fell", unit: 2 },
    ]);
  });

  it("reports nothing when no stack changed, and nothing without a before", () => {
    const view = battle([stack(1, 3)]);
    expect(strikeLines(view, view)).toEqual([]);
    expect(strikeLines(undefined, view)).toEqual([]);
  });
});

describe("playback", () => {
  it("shows the items one by one, each after the speed's delay", () => {
    const clock = manualClock();
    const shown: (string | undefined)[] = [];
    const queue = new Playback<string>({ show: (item) => shown.push(item), schedule: clock.schedule });
    queue.push(["a", "b"]);
    expect(shown).toEqual(["a"]);
    clock.run();
    expect(shown).toEqual(["a", "b"]);
    clock.run();
    expect(shown.at(-1)).toBeUndefined();
  });

  it("skips to the end at once and reports it done", () => {
    const clock = manualClock();
    const shown: (string | undefined)[] = [];
    let done = 0;
    const queue = new Playback<string>({ show: (item) => shown.push(item), done: () => done++, schedule: clock.schedule });
    queue.push(["a", "b", "c"]);
    queue.skip();
    expect(shown.at(-1)).toBeUndefined();
    expect(done).toBe(1);
    expect(clock.pending()).toBe(0);
  });

  it("uses the delay of the chosen speed, and instant plays with no delay", () => {
    const delays: number[] = [];
    const queue = new Playback<string>({
      show: () => {},
      schedule: (fn, ms) => {
        delays.push(ms);
        fn();
        return () => {};
      },
    });
    queue.setSpeed(Speed.Slow);
    queue.push(["x"]);
    queue.setSpeed(Speed.Instant);
    queue.push(["y"]);
    expect(delays[0]).toBe(DELAY_MS[Speed.Slow]);
    expect(delays.at(-1)).toBe(0);
  });
});
