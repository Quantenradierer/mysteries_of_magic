// The path preview's turn count, and who of a stack is chosen by default.
import { defaultChosen } from "client-sdk";
import { describe, expect, it } from "vitest";
import { stepCosts, turnsAlong } from "../src/march";

describe("turnsAlong", () => {
  it("takes a step while any point is left, as the core does", () => {
    // 1 move (2 half points): the forest (4) uses up the turn although it costs more.
    expect(turnsAlong([4, 2, 2], 2, 2)).toEqual([0, 0, 1, 2]);
    expect(turnsAlong([1, 1, 2], 2, 2)).toEqual([0, 0, 0, 1]);
  });
  it("starts next turn when the slowest unit has no moves left", () => {
    expect(turnsAlong([2, 2], 0, 4)).toEqual([0, 1, 1]);
  });
});

it("stepCosts reads each step's price from the prices of the path's parts", async () => {
  const path = [0, 1, 2, 3].map((x) => ({ plane: 0, x, y: 0 }));
  expect(await stepCosts(path, 7, async (t) => [0, 2, 6][t.x])).toEqual([2, 4, 1]);
  expect(await stepCosts(path.slice(0, 2), 3, async () => 99)).toEqual([3]);
});

describe("defaultChosen", () => {
  const row = (id: number, moves_left: number, more = {}) => ({ id, moves_left, ...more }) as Parameters<typeof defaultChosen>[1][number];
  it("keeps a unit without moves in the group and leaves out units with an order", () => {
    const rows = [row(1, 2), row(2, 0), row(3, 2, { standing_order: { t: "Sentry" } }), row(4, 2, { turn_order: { t: "Done" } }), row(5, 2, { turn_order: { t: "Wait" } })];
    expect(defaultChosen([1, 2, 3, 4, 5], rows)).toEqual([1, 2, 5]);
    expect(defaultChosen([3, 4], rows)).toEqual([4]);
    expect(defaultChosen([3], rows)).toEqual([3]);
  });
});
