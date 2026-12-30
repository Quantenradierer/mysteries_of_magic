import { describe, expect, it } from "vitest";
import {
  addBook,
  clampName,
  choicePortrait,
  choiceWizardTraits,
  clampPortrait,
  customAvailable,
  customDone,
  emptyCustom,
  picksLeft,
  removeBook,
  requirementMet,
  wizardTraitAvailable,
  wizardTraitFlags,
  toggleWizardTrait,
  type WizardLists,
} from "./wizard-creation";

const LIFE = "r/life";
const DEATH = "r/death";
const CHAOS = "r/chaos";
const NATURE = "r/nature";

const lists: WizardLists = {
  presets: [],
  realms: [
    { id: LIFE, nameKey: "core/realm/life", exclusiveWith: [DEATH] },
    { id: DEATH, nameKey: "core/realm/death", exclusiveWith: [LIFE] },
    { id: CHAOS, nameKey: "core/realm/chaos", exclusiveWith: [] },
    { id: NATURE, nameKey: "core/realm/nature", exclusiveWith: [] },
  ],
  wizardTraits: [
    { id: "t/alchemy", nameKey: "core/wizard-trait/alchemy", picks: 1 },
    { id: "t/ley-weaver", nameKey: "core/wizard-trait/ley-weaver", picks: 2 },
    { id: "t/infernal", nameKey: "test/wizard-trait/infernal", picks: 2, requires: "books.death >= 4" },
    { id: "t/mastery", nameKey: "test/wizard-trait/mastery", picks: 1, requires: "books.chaos >= 4" },
    { id: "t/node", nameKey: "test/wizard-trait/node", picks: 1, requires: "books.chaos >= 1 and books.nature >= 1" },
  ],
  rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
  ranks: [
    { books: 1, counts: [3, 1, 0, 0] },
    { books: 2, counts: [5, 2, 1, 0] },
    { books: 3, counts: [6, 3, 2, 1] },
    { books: 4, counts: [7, 4, 3, 2] },
  ],
};

const DEATH_KEY = `books.${DEATH.slice(2)}`;

describe("custom wizard rules (SET-06 to SET-09, SET-12)", () => {
  it("allows custom wizards only above the lowest difficulty (AT-SET-07)", () => {
    expect(customAvailable(lists, 0)).toBe(false);
    expect(customAvailable(lists, 1)).toBe(true);
  });

  it("clips the name to the data limit and clamps the portrait to 14 (AT-SET-08)", () => {
    expect(clampName("elevenchars", 10)).toBe("elevenchar");
    expect(clampName("ñññññ", 3)).toBe("ñññ");
    expect(clampPortrait(13, 14)).toBe(13);
    expect(clampPortrait(14, 14)).toBe(13);
    expect(clampPortrait(-1, 14)).toBe(0);
  });

  it("costs one pick per book and refuses a book past the 11 picks (SET-08, AT-SET-09)", () => {
    let w = emptyCustom();
    for (let i = 0; i < 11; i++) w = addBook(lists, w, i % 2 ? CHAOS : NATURE);
    expect(picksLeft(lists, w)).toBe(0);
    expect(customDone(lists, w)).toBe(true);
    expect(addBook(lists, w, CHAOS)).toBe(w);
  });

  it("refuses a Death book with a Life book held (AT-SET-10)", () => {
    const w = addBook(lists, emptyCustom(), LIFE);
    expect(addBook(lists, w, DEATH)).toBe(w);
  });

  it("charges each wizardTrait its own picks and caps wizardTraits at six", () => {
    const w = toggleWizardTrait(lists, emptyCustom(), "t/ley-weaver");
    expect(picksLeft(lists, w)).toBe(9);
    expect(toggleWizardTrait(lists, w, "t/alchemy").wizardTraits).toEqual(["t/ley-weaver", "t/alchemy"]);
  });

  it("greys a wizardTrait until its book prerequisite holds (SET-12, AT-SET-13)", () => {
    let w = emptyCustom();
    for (let i = 0; i < 3; i++) w = addBook(lists, w, DEATH);
    expect(wizardTraitAvailable(lists, w, "t/infernal")).toBe(false);
    w = addBook(lists, w, DEATH);
    expect(wizardTraitAvailable(lists, w, "t/infernal")).toBe(true);
  });

  it("drops a wizardTrait when removing a book breaks its prerequisite", () => {
    let w = emptyCustom();
    for (let i = 0; i < 4; i++) w = addBook(lists, w, DEATH);
    w = toggleWizardTrait(lists, w, "t/infernal");
    expect(w.wizardTraits).toEqual(["t/infernal"]);
    w = removeBook(lists, w, DEATH);
    expect(w.wizardTraits).toEqual([]);
    expect(w.books[DEATH]).toBe(3);
  });

  it("fails closed on an unknown prerequisite name or a malformed term", () => {
    const w = emptyCustom();
    expect(requirementMet(lists, w, "books.arcane >= 1")).toBe(false);
    expect(requirementMet(lists, w, "realmsHeld > 1")).toBe(false);
    expect(requirementMet(lists, w, undefined)).toBe(true);
    expect(requirementMet(lists, { ...w, books: { [DEATH]: 4 } }, `${DEATH_KEY} >= 4`)).toBe(true);
  });

  it("checks every term of an and-joined prerequisite", () => {
    let w = addBook(lists, emptyCustom(), CHAOS);
    expect(requirementMet(lists, w, "books.chaos >= 1 and books.nature >= 1")).toBe(false);
    w = addBook(lists, w, NATURE);
    expect(requirementMet(lists, w, "books.chaos >= 1 and books.nature >= 1")).toBe(true);
  });
});

describe("what a chosen wizard hands the setup (T-828)", () => {
  const lists: WizardLists = {
    presets: [
      { id: "p/a", nameKey: "k/a", portrait: "x", books: {}, wizardTraits: [] },
      { id: "p/xaliss", nameKey: "k/s", portrait: "x", books: {}, wizardTraits: ["core:wizardTrait/lunarias", "core:wizardTrait/chaos-mastery"] },
    ],
    realms: [],
    wizardTraits: [],
    ranks: [],
    rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
  };

  it("raises has.lunarias from the Lunarias wizardTrait, with dashes as underscores", () => {
    expect([...wizardTraitFlags(["core:wizardTrait/lunarias", "core:wizardTrait/chaos-mastery"])].sort()).toEqual(["has.chaos_mastery", "has.lunarias"]);
    expect(wizardTraitFlags([]).size).toBe(0);
  });

  it("reads a premade wizard's wizardTraits and portrait, and a custom wizard's picks", () => {
    expect(choiceWizardTraits(lists, { kind: "premade", id: "p/xaliss" })).toEqual(["core:wizardTrait/lunarias", "core:wizardTrait/chaos-mastery"]);
    expect(choicePortrait(lists, { kind: "premade", id: "p/xaliss" })).toBe(1);
    const custom = { ...emptyCustom(), portrait: 6, wizardTraits: ["core:wizardTrait/lunarias"] };
    expect(choiceWizardTraits(lists, { kind: "custom", wizard: custom })).toEqual(["core:wizardTrait/lunarias"]);
    expect(choicePortrait(lists, { kind: "custom", wizard: custom })).toBe(6);
  });
});
