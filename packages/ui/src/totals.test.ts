// The totals strip's change per turn (UI-01, T-106b, T-871): the projected per-turn income from the core.
import { describe, expect, it } from "vitest";
import { nextTotals } from "./totals";

const read = (turn: number, gold: number, mana: number, food = 3, goldPerTurn = 5, manaPerTurn = 2) => ({ turn, gold, mana, food, goldPerTurn, manaPerTurn });

describe("totals", () => {
  it("shows the projected per-turn change on the first reading", () => {
    const { totals } = nextTotals(undefined, read(1, 100, 20, 3, 7, 3));
    expect(totals).toEqual({ gold: 100, goldChange: 7, mana: 20, manaChange: 3, food: 3 });
  });

  it("keeps the projected change through the turn regardless of spending", () => {
    const first = nextTotals(undefined, read(1, 100, 20, 3, 7, 3));
    const second = nextTotals(first.memory, read(2, 130, 25, 3, 7, 3));
    expect(second.totals).toMatchObject({ gold: 130, goldChange: 7, mana: 25, manaChange: 3 });
    // Spending gold within the turn changes the stock, not the projected change.
    const spent = nextTotals(second.memory, read(2, 90, 25, 3, 7, 3));
    expect(spent.totals).toMatchObject({ gold: 90, goldChange: 7, manaChange: 3 });
    const third = nextTotals(spent.memory, read(3, 85, 20, 3, 7, 3));
    expect(third.totals).toMatchObject({ goldChange: 7, manaChange: 3 });
  });

  it("shows the new projection when the core's numbers change", () => {
    const first = nextTotals(undefined, read(1, 100, 20, 3, 7, 3));
    // After a buy, the core's projection changes.
    const afterBuy = nextTotals(first.memory, read(1, 90, 20, 3, 5, 3));
    expect(afterBuy.totals).toMatchObject({ gold: 90, goldChange: 5, manaChange: 3 });
  });

  it("starts over when the turn is earlier than the last one (a load)", () => {
    const later = nextTotals(undefined, read(5, 500, 50, 3, 10, 5));
    expect(nextTotals(later.memory, read(2, 40, 4, 3, 2, 1)).totals).toMatchObject({ gold: 40, goldChange: 2, manaChange: 1 });
  });
});
