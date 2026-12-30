// T-864: End of Turn Wait and Enemy Moves, on and off.
import { describe, expect, it } from "vitest";
import type { Event } from "client-sdk";
import { aiTurnPlan, playAiTurn, type AiMove } from "../src/ai-turn";

const moved = (unit: number, x: number, y: number): Event => ({ kind: { t: "Moved", unit, x, y }, turn: 2, seq: "1", vis: "All" });
const mine = (unit: number): boolean => unit === 1;
const events = [moved(1, 0, 0), moved(7, 3, 4), moved(8, 5, 6)];

const run = async (toggles: Parameters<typeof aiTurnPlan>[1]) => {
  const log: string[] = [];
  const shown: AiMove[] = [];
  await playAiTurn(aiTurnPlan(events, toggles, mine), {
    show: async (m) => void shown.push(m),
    keyPress: async () => void log.push("key"),
  });
  return { shown, log };
};

describe("AI turn presentation (T-864)", () => {
  it("waits for a key press after the AI turn when end_of_turn_wait is on, and not when off", async () => {
    expect((await run({ end_of_turn_wait: true })).log).toEqual(["key"]);
    expect((await run(undefined)).log).toEqual(["key"]);
    expect((await run({ end_of_turn_wait: false })).log).toEqual([]);
  });

  it("shows the AI units' moves when enemy_moves is on and skips them when off", async () => {
    expect((await run({ enemy_moves: true })).shown.map((m) => m.unit)).toEqual([7, 8]);
    expect((await run({ enemy_moves: false })).shown).toEqual([]);
  });

  it("shows the moves before the wait", async () => {
    const order: string[] = [];
    await playAiTurn(aiTurnPlan(events, {}, mine), { show: async () => void order.push("move"), keyPress: async () => void order.push("key") });
    expect(order).toEqual(["move", "move", "key"]);
  });

  it("does nothing when no AI unit moved", () => {
    expect(aiTurnPlan([moved(1, 0, 0)], {}, mine)).toEqual({ moves: [], wait: false });
  });
});
