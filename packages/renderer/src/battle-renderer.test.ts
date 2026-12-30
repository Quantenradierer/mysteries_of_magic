import { describe, expect, it } from "vitest";
import type { BattleView } from "client-sdk";
import { battleFigureKeys, planChanges } from "./battle-types";

describe("T-941: BattleRenderer combatant figure fallback keys", () => {
  it("tries per-unit key first, then category figure key, then unit/spearman/figure", () => {
    expect(battleFigureKeys("core:unit/human-archers")).toEqual([
      "unit/human-archers/figure",
      "unit/archer/figure",
      "unit/spearman/figure",
    ]);
    expect(battleFigureKeys("core:unit/storm-drake")).toEqual([
      "unit/storm-drake/figure",
      "unit/flyer/figure",
      "unit/spearman/figure",
    ]);
    expect(battleFigureKeys("core:unit/paladin-knight")).toEqual([
      "unit/paladin-knight/figure",
      "unit/cavalry/figure",
      "unit/spearman/figure",
    ]);
  });

  it("falls back to infantry and spearman figures when unit kind is absent or generic", () => {
    expect(battleFigureKeys(undefined)).toEqual(["unit/infantry/figure", "unit/spearman/figure"]);
    expect(battleFigureKeys("core:unit/spearmen")).toEqual([
      "unit/spearmen/figure",
      "unit/infantry/figure",
      "unit/spearman/figure",
    ]);
  });
});

describe("planChanges with the strikes the page names", () => {
  const stack = (unit: number, x: number, figures = 4) => ({ unit, side: unit % 2, at: { x, y: 1 }, figures, hits: 2, wounds: 0 });
  const view = (...combatants: ReturnType<typeof stack>[]) => ({ field: { width: 8, height: 3, terrain: [], walls: [], gates: [] }, combatants }) as unknown as BattleView;

  it("shows a blow that did no damage, and no blow where nobody struck", () => {
    const same = view(stack(1, 1), stack(2, 2));
    expect(planChanges(same, {}, same, [{ by: 1, target: 2, ranged: false }]).map((e) => e.kind)).toEqual(["melee", "damage"]);
    // A spell hurts without anybody striking: only the damage shows.
    expect(planChanges(same, { unit: 1, targets: [2] }, view(stack(1, 1), stack(2, 2, 3)), []).map((e) => e.kind)).toEqual(["damage"]);
  });
});
