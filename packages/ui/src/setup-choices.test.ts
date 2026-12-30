import { describe, expect, it } from "vitest";
import { playerBanners, racesFor, setupDone, spellsDone, toggleSpell, type SetupLists } from "./setup-choices";

const lists: SetupLists = {
  realms: [{ id: "r/life", nameKey: "core/realm/life" }],
  spells: [
    { id: "s/bless", nameKey: "k/bless", realm: "r/life", rarity: "common" },
    { id: "s/heal", nameKey: "k/heal", realm: "r/life", rarity: "common" },
    { id: "s/holy", nameKey: "k/holy", realm: "r/life", rarity: "uncommon" },
  ],
  spellRanks: [
    { books: 1, common: 0, uncommon: 0, rare: 0 },
    { books: 2, common: 1, uncommon: 0, rare: 0 },
    { books: 11, common: 10, uncommon: 2, rare: 1 },
  ],
  races: [
    { id: "race/orcs", nameKey: "k/orcs" },
    { id: "race/trolls", nameKey: "k/trolls", availability: "has.lunarias" },
  ],
  banners: [
    { id: "b/yellow", nameKey: "k/yellow", index: 4, colour: "#ff0" },
    { id: "b/blue", nameKey: "k/blue", index: 0, colour: "#00f" },
    { id: "b/orange", nameKey: "k/orange", index: 5, colour: "#f80" },
  ],
  playerBanners: 5,
};

describe("starting spells (SET-11)", () => {
  it("gives n - 1 commons with two or more books, none with one", () => {
    const books = { "r/life": 2 };
    let picks = toggleSpell(lists, books, {}, "s/bless");
    expect(picks).toEqual({ "r/life": ["s/bless"] });
    // A second common is refused: 2 books earn one common.
    expect(toggleSpell(lists, books, picks, "s/heal")).toBe(picks);
    expect(spellsDone(lists, books, picks)).toBe(true);
  });

  it("takes nothing in a realm with a single book", () => {
    const books = { "r/life": 1 };
    expect(toggleSpell(lists, books, {}, "s/bless")).toEqual({});
    expect(spellsDone(lists, books, {})).toBe(true);
  });

  it("gives back a taken spell and needs exact counts", () => {
    const books = { "r/life": 2 };
    const taken = toggleSpell(lists, books, {}, "s/bless");
    expect(toggleSpell(lists, books, taken, "s/bless")).toEqual({ "r/life": [] });
    expect(spellsDone(lists, books, {})).toBe(false);
  });
});

describe("race and banner (SET-13, SET-14)", () => {
  it("offers Lunarius races only with the Lunarias flag", () => {
    expect(racesFor(lists, new Set()).map((r) => r.id)).toEqual(["race/orcs"]);
    expect(racesFor(lists, new Set(["has.lunarias"])).map((r) => r.id)).toEqual(["race/orcs", "race/trolls"]);
  });

  it("offers the first five banners in palette order", () => {
    expect(playerBanners(lists).map((b) => b.id)).toEqual(["b/blue", "b/yellow"]);
  });

  it("confirms only with a race, a banner and every spell taken", () => {
    const books = { "r/life": 2 };
    const picks = toggleSpell(lists, books, {}, "s/bless");
    expect(setupDone(lists, books, { spells: picks, race: "race/orcs", banner: "b/blue" }, new Set())).toBe(true);
    expect(setupDone(lists, books, { spells: picks, race: "", banner: "b/blue" }, new Set())).toBe(false);
    expect(setupDone(lists, books, { spells: {}, race: "race/orcs", banner: "b/blue" }, new Set())).toBe(false);
    expect(setupDone(lists, books, { spells: picks, race: "race/trolls", banner: "b/blue" }, new Set())).toBe(false);
  });
});
