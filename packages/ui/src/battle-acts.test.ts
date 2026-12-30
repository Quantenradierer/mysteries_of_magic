// The battle panel's commands (T-045). Each button makes one BattleAct through the client-sdk
// builders; the core checks it, the panel only sends it.
import { describe, expect, it } from "vitest";
import { battleDone, battleMelee, battleMove, battleSummon, battleWait } from "./battle-acts";

describe("battle acts", () => {
  it("moves a stack one step from its cell", () => {
    expect(battleMove(4, 9, { x: 1, y: 5 }, { x: 1, y: 4 })).toEqual({
      t: "BattleAct",
      battle: 4,
      act: {
        k: "Move",
        unit: 9,
        path: [
          { x: 1, y: 5 },
          { x: 1, y: 4 },
        ],
      },
    });
  });

  it("strikes an enemy stack", () => {
    expect(battleMelee(4, 9, 12)).toEqual({ t: "BattleAct", battle: 4, act: { k: "Melee", unit: 9, target: 12 } });
  });

  it("waits or finishes a stack's phase", () => {
    expect(battleWait(4, 9)).toEqual({ t: "BattleAct", battle: 4, act: { k: "Wait", unit: 9 } });
    expect(battleDone(4, 9)).toEqual({ t: "BattleAct", battle: 4, act: { k: "Done", unit: 9 } });
    expect(battleSummon(4, 9)).toEqual({ t: "BattleAct", battle: 4, act: { k: "Summon", unit: 9 } });
  });
});
