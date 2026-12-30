import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SetupChoicesView } from "./setup-choices-screen";
import { Trait, raceProfile, type SetupLists } from "./setup-choices";

const lists: SetupLists = {
  realms: [{ id: "r/life", nameKey: "core/realm/life" }],
  spells: [{ id: "s/bless", nameKey: "core/spell/bless", realm: "r/life", rarity: "common" }],
  spellRanks: [{ books: 2, common: 1, uncommon: 0, rare: 0 }],
  races: [
    { id: "race/clansfolk", nameKey: "core/race/clansfolk", plane: "solarius", traits: { growth: 20, outpostGrowth: 15, resistance: 1, banned: 10, specialUnit: "core/unit/berserkers" } },
    { id: "race/trolls", nameKey: "core/race/trolls", plane: "lunarius", traits: { growth: -20, melee: 2, resistance: 3, abilities: 1, banned: 13 } },
  ],
  banners: [{ id: "b", nameKey: "core/banner/blue", index: 0, colour: "#1f5fbf" }],
  playerBanners: 5,
};
const noop = () => undefined;
const handlers = { onSpell: noop, onRace: noop, onBanner: noop, onConfirm: noop, onBack: noop };
const view = (spells: Record<string, string[]>) =>
  renderToStaticMarkup(<SetupChoicesView lists={lists} books={{ "r/life": 2 }} flags={new Set()} choice={{ spells, race: "", banner: "" }} {...handlers} />);

describe("race choice before spells (UX-12)", () => {
  it("shows the race before the spell list", () => {
    const html = view({});
    expect(html.indexOf("race-grid")).toBeGreaterThan(-1);
    expect(html.indexOf("race-grid")).toBeLessThan(html.indexOf("setup-spells-fieldset"));
  });

  it("works out two strengths, one weakness and a special unit from the numbers", () => {
    const b = raceProfile(lists.races[0]!);
    expect(b.strengths).toEqual([Trait.FastGrowth, Trait.Resistance]);
    expect(b.weakness).toBe(Trait.ManyLimits);
    expect(b.specialUnit).toBe("core/unit/berserkers");
    const t = raceProfile(lists.races[1]!);
    expect(t.strengths).toHaveLength(2);
    expect(t.weakness).toBe(Trait.SlowGrowth);
  });

  it("writes them on the card, and tags only Lunarias races with a plane", () => {
    const html = view({});
    expect(html).toContain("Cities grow fast");
    expect(html).toContain("Berserkers");
    expect(html.match(/race-plane-badge/g)).toHaveLength(1);
    expect(html).toContain("Lunarius");
    expect(html).not.toContain("Solarius");
  });

  it("keeps the spell list open even once every spell is picked", () => {
    expect(view({})).toMatch(/<details[^>]*setup-spells-details[^>]*open/);
    const done = view({ "r/life": ["s/bless"] });
    expect(done).toMatch(/<details[^>]*setup-spells-details[^>]*open/);
    expect(done).toContain("1 starting spells chosen");
  });
});
