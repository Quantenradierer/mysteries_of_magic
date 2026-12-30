import { describe, expect, it } from "vitest";
import type { BattleView, CombatantView } from "client-sdk";
import { planChanges } from "./battle-types";

const combatant = (unit: number, side: number, x: number, y: number, extra: Partial<CombatantView> = {}): CombatantView =>
  ({
    unit,
    side,
    at: { x, y },
    moves: 2,
    waiting: false,
    done: false,
    figures: 4,
    wounds: 0,
    hits: 2,
    melee: 4,
    defence: 2,
    struck: false,
    ammo: 0,
    ...extra,
  }) as CombatantView;

const viewOf = (active: number, combatants: CombatantView[]): BattleView =>
  ({
    battle: 1,
    x: 0,
    y: 0,
    field: { width: 6, height: 6, terrain: Array(36).fill(0), walls: Array(36).fill(0), gates: Array(36).fill(0) },
    sides: [
      { seat: 0, units: [] },
      { seat: 1, units: [] },
    ],
    active,
    turn: 1,
    combatants,
  }) as unknown as BattleView;

describe("planChanges", () => {
  it("animates an explicit AI or Auto melee/ranged action even without selection or damage", () => {
    const before = viewOf(0, [combatant(1, 0, 1, 1, { ammo: 4 }), combatant(2, 1, 4, 1)]);
    const after = viewOf(0, [combatant(1, 0, 1, 1, { ammo: 3, struck: true, done: true }), combatant(2, 1, 4, 1)]);
    const effects = planChanges(before, {}, after, { kind: "ranged", unit: 1, target: 2 });
    expect(effects).toEqual([{ kind: "ranged", unit: 2, by: 1, attacker: { x: 1, y: 1 }, to: { x: 4, y: 1 } }]);
  });

  it("infers an enemy melee attack without selection when the active unit strikes", () => {
    const before = viewOf(1, [combatant(1, 0, 1, 1), combatant(2, 1, 2, 1)]);
    const after = viewOf(1, [combatant(1, 0, 1, 1, { figures: 2 }), combatant(2, 1, 2, 1, { struck: true, done: true })]);
    const effects = planChanges(before, {}, after);
    expect(effects).toEqual([
      { kind: "melee", unit: 1, by: 2, attacker: { x: 2, y: 1 }, to: { x: 1, y: 1 } },
      { kind: "damage", unit: 1, to: { x: 1, y: 1 }, lost: 2, wounds: 0 },
    ]);
  });

  it("infers an enemy ranged attack without selection when ammo drops", () => {
    const before = viewOf(1, [combatant(1, 0, 1, 1), combatant(2, 1, 5, 1, { ammo: 6 })]);
    const after = viewOf(1, [combatant(2, 1, 5, 1, { ammo: 5, struck: true, done: true })]);
    const effects = planChanges(before, {}, after);
    expect(effects).toEqual([
      { kind: "ranged", unit: 1, by: 2, attacker: { x: 5, y: 1 }, to: { x: 1, y: 1 } },
      { kind: "damage", unit: 1, to: { x: 1, y: 1 }, lost: 4 },
    ]);
  });
});
