// The unit panel's commands (UNT-07, T-044): each button makes one command through the builders.
import { describe, expect, it } from "vitest";
import { unitOrder, endTurn } from "./unit-orders";

describe("unit orders", () => {
  it("sends one order for every unit of an active stack, and none for an empty one (T-842)", () => {
    expect(unitOrder("Sentry", [4, 9])).toEqual({ t: "UnitOrder", units: [4, 9], order: { t: "Sentry" } });
    expect(unitOrder("Sentry", [])).toBeUndefined();
  });

  it("makes a UnitOrder for Done, Wait and Sentry", () => {
    expect(unitOrder("Done", 7)).toEqual({ t: "UnitOrder", units: [7], order: { t: "Done" } });
    expect(unitOrder("Wait", 7)).toEqual({ t: "UnitOrder", units: [7], order: { t: "Wait" } });
    expect(unitOrder("Sentry", 7)).toEqual({ t: "UnitOrder", units: [7], order: { t: "Sentry" } });
  });

  it("makes a Go To order with the previewed path, and none without a path", () => {
    const path = [
      { plane: 0, x: 3, y: 0 },
      { plane: 0, x: 4, y: 0 },
    ];
    expect(unitOrder("GoTo", 7, path)).toEqual({ t: "UnitOrder", units: [7], order: { t: "GoTo", path } });
    expect(unitOrder("GoTo", 7)).toBeUndefined();
  });

  it("makes the EndTurn command for Next turn", () => {
    expect(endTurn()).toEqual({ t: "EndTurn" });
  });
});
