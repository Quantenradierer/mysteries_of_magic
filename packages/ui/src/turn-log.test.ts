// AT-TRN-03 and the turn report's log (T-112b): what the seat is told of between its turns.
import { describe, expect, it } from "vitest";
import type { Event } from "client-sdk";
import { english, setLocale } from "i18n";
import { rememberCityName } from "./city-names";
import { NEWS_TURNS, TurnLog, heroLevelDetail, lookOf, type Ownership } from "./turn-log";

const event = (kind: unknown, vis: unknown = "All", turn = 2): Event => ({ kind, vis, turn, seq: "1" }) as unknown as Event;
const me: Ownership = { wizard: 1, seat: 0, city: (id) => id === 4, unit: (id) => id === 9 };

describe("TurnLog", () => {
  it("AT-TRN-03: lists a building completed this turn in the turn's report", () => {
    const log = new TurnLog();
    log.push([event({ t: "BuildCompleted", city: 4, item: "test:building/granary" }), event({ t: "TurnStarted", turn: 2 })], me);
    expect(log.entries(2).map((e) => e.key)).toEqual(["ui/report/build-completed"]);
    expect(log.entries(2)[0]).toMatchObject({ city: 4, args: { city: 4, item: "test:building/granary" } });
    expect(log.current()).toBe(2);
  });

  it("leaves out other wizards' cities and private events of other wizards", () => {
    const log = new TurnLog();
    log.push([event({ t: "BuildCompleted", city: 5, item: "x" }), event({ t: "ResearchPickRequired", wizard: 2 }, { Owner: 2 }), event({ t: "TurnStarted", turn: 2 })], me);
    expect(log.entries(2)).toEqual([]);
  });

  it("keeps each turn's lines apart and adds what happens during a turn to it", () => {
    const log = new TurnLog();
    log.push([event({ t: "CityGrew", city: 4, population: 5 }), event({ t: "TurnStarted", turn: 2 }), event({ t: "OutpostLost", city: 8 }), event({ t: "OutpostLost", city: 4 })], me);
    log.closing();
    log.push([event({ t: "CityShrank", city: 4, population: 4 }), event({ t: "TurnStarted", turn: 3 })], me);
    // Another wizard's lost outpost is no news.
    expect(log.entries(2).map((e) => e.key)).toEqual(["ui/report/city-grew", "ui/report/outpost-lost"]);
    expect(log.entries(3).map((e) => e.key)).toEqual(["ui/report/city-shrank"]);
  });

  it("tells the loss of a city by any cause, once, though the seat no longer counts it", () => {
    const log = new TurnLog();
    log.push(
      [
        event({ t: "TurnStarted", turn: 2 }),
        event({ t: "CityLost", city: 7, wizard: 1, destroyed: false }),
        event({ t: "CityLost", city: 8, wizard: 1, destroyed: true }),
        event({ t: "CityLost", city: 9, wizard: 2, destroyed: true }),
        event({ t: "OutpostLost", city: 4 }),
        event({ t: "CityLost", city: 4, wizard: 1, destroyed: true }),
      ],
      me,
    );
    expect(log.entries(2).map((e) => [e.city, e.key])).toEqual([
      [7, "ui/report/city-neutral"],
      [8, "ui/report/outpost-lost"],
      [4, "ui/report/outpost-lost"],
    ]);
  });

  it("tells events, new spells and level-ups as news, and alerts only for research and won battles (UX-09)", () => {
    const log = new TurnLog();
    log.noteSpells(["a"]);
    log.closing();
    log.noteSpells(["a", "b"]);
    const alerts = log.push(
      [
        event({ t: "DecisionRequired", decision: 1, seat: 0, kind: "core:decision/hero" }),
        event({ t: "EventChosen", turn: 2, event: "test:event/x", victim: null }),
        event({ t: "HeroLevelUp", unit: 9, level: 3 }),
        event({ t: "ResearchPickRequired", wizard: 1 }, { Owner: 1 }),
        event({ t: "BattleStarted", battle: 1, x: 3, y: 4 }),
        event({ t: "BattleEnded", battle: 1, winner: 1, losses: [1, 0], experience: [], fame: 0, gold: 0 }),
        event({ t: "TurnStarted", turn: 2 }),
      ],
      me,
    );
    expect(alerts).toEqual([
      { t: "research", wizard: 1 },
      { t: "battle", x: 3, y: 4 },
      { t: "turn", turn: 2 },
    ]);
    expect(log.entries(2).map((e) => e.key)).toEqual(["ui/report/new-spell", "ui/report/event", "ui/report/hero-level-up"]);
  });

  it("tells of units and enchantments lost for want of upkeep, without a dialog (T-115d, UX-09)", () => {
    const log = new TurnLog();
    const alerts = log.push(
      [
        event({ t: "UnitDisbanded", unit: 12, wizard: 1, shortfall: true }),
        event({ t: "UnitDisbanded", unit: 13, wizard: 1, shortfall: false }),
        event({ t: "EnchantmentRemoved", enchantment: 7, wizard: 1, shortfall: true }),
      ],
      { ...me, unitName: (id) => (id === 12 ? "Human Spearmen" : undefined) },
    );
    expect(alerts).toEqual([]);
    const lines = log.all();
    expect(lines.map((e) => e.key)).toEqual(["ui/report/unit-shortfall", "ui/report/unit-disbanded", "ui/report/enchantment-ended"]);
    expect(lines[0]!.text).toBe(english.t("ui/report/unit-shortfall", { unit: "Human Spearmen" }));
    expect(lines.map((e) => e.text).join(" ")).not.toMatch(/\b(7|12|13)\b/);
    expect(lookOf(lines[0]!).tone).toBe("bad");
  });

  it("names the city or the place a random event struck and keeps it for 'Show' (UX-11)", () => {
    const struck: Ownership = { ...me, cityName: () => "Willowmere", near: () => "near Willowmere" };
    const log = new TurnLog();
    log.push([event({ t: "EventChosen", turn: 2, event: "core:event/earthquake", victim: 1 }), event({ t: "EventPlace", event: "core:event/earthquake", plane: 1, x: 5, y: 6, city: 4 })], struck);
    log.push([event({ t: "EventChosen", turn: 2, event: "core:event/new-minerals", victim: 1 }), event({ t: "EventPlace", event: "core:event/new-minerals", plane: 0, x: 8, y: 2, city: null })], struck);
    expect(log.all().map((e) => [e.text, e.at])).toEqual([
      [english.t("core/event/earthquake/told", { city: "Willowmere" }), { plane: 1, x: 5, y: 6 }],
      [english.t("core/event/new-minerals/told-at", { place: "near Willowmere" }), { plane: 0, x: 8, y: 2 }],
    ]);
  });

  it("keeps a line's names as they were, forgets old turns, and comes back from storage as it was (B-11)", () => {
    rememberCityName(4, "Foxhollow");
    const log = new TurnLog();
    log.push([event({ t: "CityGrew", city: 4, population: 5 }), event({ t: "TurnStarted", turn: 2 })], { ...me, place: () => ({ plane: 0, x: 1, y: 2 }) });
    const stored = JSON.parse(JSON.stringify(log.stored()));
    const loaded = new TurnLog();
    loaded.restore(2, stored);
    expect(loaded.all()).toEqual(log.all());
    expect(loaded.all()[0]).toMatchObject({ text: english.t("ui/report/city-grew", { city: "Foxhollow", population: 5 }), at: { plane: 0, x: 1, y: 2 } });
    loaded.push([event({ t: "CityGrew", city: 4, population: 6 })], me);
    expect(new Set(loaded.all().map((e) => e.id)).size).toBe(2);
    loaded.push([event({ t: "TurnStarted", turn: 2 + NEWS_TURNS })], me);
    expect(loaded.entries(2)).toEqual([]);
    loaded.restore(5);
    expect(loaded.all()).toEqual([]);
    expect(loaded.current()).toBe(5);
  });

  it("counts what the end of a turn brings as news of the next one", () => {
    const log = new TurnLog();
    log.push([event({ t: "SpellCastDone", wizard: 1, spell: "test:spell/web" })], me);
    log.closing();
    log.push([event({ t: "CityGrew", city: 4, population: 5 })], me);
    log.push([event({ t: "TurnStarted", turn: 2 })], me);
    expect(log.entries(1).map((e) => e.key)).toEqual(["ui/report/spell-cast"]);
    expect(log.entries(2).map((e) => e.key)).toEqual(["ui/report/city-grew"]);
  });

  it("starts a turn at the Core rules' turnStart phase, which is all a real game sends", () => {
    const log = new TurnLog();
    const alerts = log.push([event({ t: "PhaseRaised", phase: "core:phase/turnStart" }, "All", 2)], me);
    expect(alerts).toContainEqual({ t: "turn", turn: 2 });
  });

  it("starts a turn at the turnStart phase too, which is how the phase pipeline ends a turn", () => {
    const log = new TurnLog();
    const alerts = log.push([event({ t: "BuildCompleted", city: 4, item: "x" }, "All", 1), event({ t: "PhaseRaised", phase: "turnStart" }, "All", 2)], me);
    expect(alerts).toEqual([{ t: "turn", turn: 2 }]);
    expect(log.current()).toBe(2);
    expect(log.entries(2)).toHaveLength(1);
  });

  it("translates hero level_label and unique abilities in heroLevelDetail", () => {
    setLocale("en");
    expect(heroLevelDetail({ level_label: "core:experience.regular", abilities: ["core:ability/noble", "core:ability/noble"] })).toBe("Regular, Noble");
    expect(heroLevelDetail({ level_label: null, abilities: ["core:ability/noble"] })).toBe("Noble");
    setLocale("de");
    try {
      expect(heroLevelDetail({ level_label: "core:experience.regular", abilities: ["core:ability/noble"] })).toBe("Regulär, Adlig");
    } finally {
      setLocale("en");
    }
  });
});
