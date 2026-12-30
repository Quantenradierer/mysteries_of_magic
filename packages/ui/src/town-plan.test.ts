// What a town can build and how it gets there, and the parts of the building list.
import { describe, expect, it } from "vitest";
import { B, SPEARMEN, testBuilds, testCity } from "./city.test.util";
import { PART_TOKENS, itemsOf, withoutRace } from "./town-book";
import { townPlan } from "./town-plan";

const plan = townPlan(testCity, testBuilds);

describe("the plan of a town", () => {
  it("knows how far each item is", () => {
    const states = Object.fromEntries(testBuilds.map((i) => [i.id, plan.state(i.id)]));
    expect(states).toEqual({
      [B("shrine")]: "built", [B("smithy")]: "work", [B("marketplace")]: "queued", [B("granary")]: "now", [B("library")]: "now", [B("temple")]: "now", [SPEARMEN]: "now", [B("housing")]: "now",
      [B("farmers-market")]: "far", [B("university")]: "far", [B("bank")]: "far", [B("shipwrights-guild")]: "never", [B("shipyard")]: "never", [B("fantastic-stable")]: "never",
    });
    const alone = townPlan({ ...testCity, queue: [] }, testBuilds);
    // Its Smithy is in work: it can wait for it.
    expect(alone.state(B("marketplace"))).toBe("later");
  });

  it("lists the whole way, and what of it nobody ordered yet", () => {
    expect(plan.chain(B("bank"))).toEqual([B("library"), B("university"), B("smithy"), B("marketplace"), B("bank")]);
    expect(plan.fresh(B("bank"))).toEqual([B("library"), B("university"), B("bank")]);
    expect(plan.opens(B("marketplace"))).toEqual([B("farmers-market"), B("bank")]);
  });

  it("counts the turns after what is ordered already", () => {
    // 50 left of the Smithy, 100 for the Marketplace, 60 for the Library, 10 a turn.
    expect(plan.after([B("library")])).toBe(21);
    expect(plan.due(B("smithy"))).toBe(5);
    expect(plan.due(B("marketplace"))).toBe(15);
    expect(townPlan({ ...testCity, production: 0 }, testBuilds).after([B("library")])).toBeUndefined();
  });

  it("names the building that keeps an item out", () => {
    expect(plan.obstacle(B("shipyard"))).toEqual({ bar: { Land: [1] }, via: B("shipwrights-guild") });
    expect(plan.obstacle(B("fantastic-stable"))).toEqual({ bar: "Race" });
    expect(plan.obstacle(B("bank"))).toBeUndefined();
  });

  it("keeps an endless project last in the queue", () => {
    const endless = townPlan({ ...testCity, queue: [...testCity.queue!, { id: B("housing"), cost: 0, turns: null, ongoing: true }] }, testBuilds);
    expect(endless.queueWith([B("library")])).toEqual([B("marketplace"), B("library"), B("housing")]);
  });
});

describe("a queue without one of its items", () => {
  it("loses all that cannot follow without it, too", () => {
    const ids = ["library", "granary", "university", "marketplace", "bank"].map(B);
    expect(plan.without(ids, 0)).toEqual([B("granary"), B("marketplace")]);
    expect(plan.without(ids, 1)).toEqual(["library", "university", "marketplace", "bank"].map(B));
    expect(plan.without([SPEARMEN, SPEARMEN], 0)).toEqual([SPEARMEN]);
  });
});

describe("the parts of the building list", () => {
  it("have every item exactly once, the quickest first", () => {
    const shown = Object.values(PART_TOKENS).flatMap((part) => itemsOf(plan, part));
    expect([...shown].sort()).toEqual(testBuilds.map((i) => i.id).sort());
    expect(itemsOf(plan, "buildings")).toEqual(["granary", "smithy", "library", "temple"].map(B));
    expect(itemsOf(plan, "later")).toEqual(["marketplace", "farmers-market", "university", "bank"].map(B));
    expect(itemsOf(plan, "built")).toEqual([B("shrine")]);
  });

  it("name a unit without the race of the town", () => {
    expect(withoutRace("Clansfolk Spearmen", "Clansfolk")).toBe("Spearmen");
    expect(withoutRace("Human Settlers", "Human")).toBe("Settlers");
    expect(withoutRace("Barbaren-Speerträger", "Barbaren")).toBe("Speerträger");
    expect(withoutRace("Dark Elf Spearmen", "Dark Elves")).toBe("Dark Elf Spearmen");
    expect(withoutRace("Catapult", "Human")).toBe("Catapult");
  });

  it("move no row when something is ordered", () => {
    const more = townPlan({ ...testCity, queue: [...testCity.queue!, { id: B("library"), cost: 60, turns: 21, ongoing: false }] }, testBuilds);
    for (const part of Object.values(PART_TOKENS)) expect(itemsOf(more, part)).toEqual(itemsOf(plan, part));
  });
});
