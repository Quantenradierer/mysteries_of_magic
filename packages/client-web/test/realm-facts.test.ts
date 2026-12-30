// UX-01, UX-06, UX-11: which units are idle, who in a stack takes a special order, and how a place is called.
import { beforeEach, describe, expect, it } from "vitest";
import type { SeatSummary } from "client-sdk";
import { rememberCityName } from "ui";
import { idleUnits, placeName, stackOrders } from "../src/realm-facts";

type Row = SeatSummary["units"][number];
const row = (id: number, over: Partial<Row> = {}): Row => ({ id, x: 0, y: 0, moves_left: 2, actions: [], ...over }) as unknown as Row;

describe("idle units (UX-01)", () => {
  it("are those with moves and no order; the ones told to wait come up once no other is left", () => {
    const wait = row(5, { turn_order: { t: "Wait" } as never });
    expect(idleUnits([row(9), wait, row(3), row(4, { moves_left: 0 }), row(6, { standing_order: { t: "Sentry" } as never })])).toEqual([3, 9]);
    expect(idleUnits([wait])).toEqual([5]);
  });
});

describe("special orders of a stack (UX-06)", () => {
  const spearmen = row(1);
  const engineers = row(2, { actions: [{ t: "BuildRoad" }] as never });
  const settlers = row(3, { build_blocker: { t: "Rule" } as never });

  it("are offered for any unit of the stack that can do them, whoever leads", () => {
    const orders = stackOrders([1, 2, 3], new Set([1]), [spearmen, engineers, settlers]);
    expect(orders.actions).toEqual([{ t: "BuildRoad" }]);
    expect(orders.actors).toEqual({ BuildRoad: [2] });
    expect(orders.buildBlocker).toEqual({ t: "Rule" });
  });

  it("go to the chosen units first", () => {
    const more = row(4, { actions: [{ t: "BuildRoad" }] as never });
    expect(stackOrders([2, 4], new Set([4]), [engineers, more]).actors).toEqual({ BuildRoad: [4] });
    expect(stackOrders([2, 4], new Set([2, 4]), [engineers, more]).actors).toEqual({ BuildRoad: [2, 4] });
  });
});

describe("a place in words (UX-11)", () => {
  beforeEach(() => rememberCityName(1, "Willowmere"));
  const city = { id: 1, plane: 0, x: 1, y: 5 };
  it("is near the closest city on its plane, also across the map's seam", () => {
    expect(placeName({ plane: 0, x: 4, y: 6 }, [city], 60)).toBe("near Willowmere");
    expect(placeName({ plane: 0, x: 58, y: 5 }, [city], 60)).toBe("near Willowmere");
  });
  it("is the wilds of its plane when no city is near", () => {
    expect(placeName({ plane: 1, x: 1, y: 5 }, [city], 60)).toBe("in the wilds of Lunarius");
    expect(placeName({ plane: 0, x: 30, y: 5 }, [city], 60)).toBe("in the wilds of Solarius");
  });
});
