// T-861: the bookkeeping of the per-seat hotseat setup.
import { expect, it } from "vitest";
import type { StartGameRequest } from "client-sdk";
import { humanSeats, takenBy, withSeatSetups, type SeatSetup } from "../src/hotseat-seats";
import { seatBannersPicked } from "../src/hotseat-hud";

const base = { seed: "1", width: 60, height: 40, wizards: 3, races: ["r/a", "r/a", "r/c"], banner: "b0" } as unknown as StartGameRequest;
const seat = (n: number, race: string, banner: string, spell: string): SeatSetup => ({
  seat: n,
  setup: { spells: { "r/life": [spell] }, race, banner },
  books: { "r/life": 2 },
  wizardTraits: [],
});

it("humanSeats leaves out the AI seats", () => {
  expect(humanSeats({ wizards: 4, autoSeats: [1, 3] })).toEqual([0, 2]);
  expect(humanSeats({ wizards: 2, autoSeats: [] })).toEqual([0, 1]);
});

it("takenBy lists the banners and races already picked", () => {
  expect(takenBy([seat(0, "r/x", "bx", "s/a"), seat(1, "r/y", "by", "s/b")])).toEqual({ banners: ["bx", "by"], races: ["r/x", "r/y"] });
});

it("withSeatSetups gives each human seat its own start and keeps the AI seat's race", () => {
  expect(withSeatSetups(base, [])).toBe(base);
  const out = withSeatSetups(base, [seat(0, "r/x", "bx", "s/a"), seat(1, "r/y", "by", "s/b")]);
  expect(out.races).toEqual(["r/x", "r/y", "r/c"]);
  expect(out.banner).toBe("bx");
  expect(out.seats).toEqual([
    { seat: 0, banner: "bx", picks: ["s/a"], books: { "r/life": 2 }, wizardTraits: [] },
    { seat: 1, banner: "by", picks: ["s/b"], books: { "r/life": 2 }, wizardTraits: [] },
  ]);
});

it("seatBannersPicked keeps the picks and gives the AI seats the free colours", () => {
  expect(seatBannersPicked(["a", "b", "c", "d"], ["c", "a", ""], 3)).toEqual(["c", "a", "b"]);
  expect(seatBannersPicked([], ["", ""], 2)).toEqual(["", ""]);
});
