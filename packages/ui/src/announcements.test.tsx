// T-114 & T-114a unit tests: presentation queue, toggle gating, full-screen announcements with
// caster portrait keys, city overlays, and all UI-10 skippable story/ending sequences.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Event } from "client-sdk";
import { english } from "i18n";
import { AnnouncementOverlayView, PresentationView, SequenceOverlayView } from "./announcements";
import {
  PresentationQueue,
  announcementAllowed,
  itemsFromEvents,
  newSpellItems,
  portraitKeyFor,
  type AnnouncementItem,
  type SequenceItem,
} from "./presentation";

const ev = (kind: Event["kind"]): Event => ({ turn: 1, seq: "1", vis: "All", kind });

describe("T-114: full-screen announcements and city overlays (UI-09, SYS-03, MAG-17)", () => {
  it("creates full-screen entries with caster portrait keys for global, ultimate, summon and new spells, and city overlay for city casts", () => {
    const items = itemsFromEvents(
      [
        ev({ t: "GlobalCast", wizard: 2, spell: "test:spell/detect-magic" }),
        ev({ t: "UltimateCastStarted", wizard: 2, spell: "core:spell/spell-of-dominion" }),
        ev({ t: "SpellCastDone", wizard: 1, spell: "test:spell/summon-sprite" }),
        ev({ t: "DecisionResolved", decision: 4, option: "city:7" }),
        ev({ t: "SpellCastDone", wizard: 1, spell: "test:spell/alpha-ward" }),
      ],
      { wizard: 1 },
    );
    expect(items).toEqual([
      { t: "announcement", kind: "global", wizard: 2, spell: "test:spell/detect-magic", portraitKey: portraitKeyFor(2) },
      { t: "announcement", kind: "ultimate", wizard: 2, spell: "core:spell/spell-of-dominion", portraitKey: portraitKeyFor(2) },
      { t: "announcement", kind: "summon", wizard: 1, spell: "test:spell/summon-sprite", portraitKey: portraitKeyFor(1) },
      { t: "announcement", kind: "city", wizard: 1, spell: "test:spell/alpha-ward", city: 7 },
    ]);
    const learned = newSpellItems(1, ["test:spell/alpha-bolt"]);
    expect(learned).toEqual([
      { t: "announcement", kind: "newSpell", wizard: 1, spell: "test:spell/alpha-bolt", portraitKey: portraitKeyFor(1) },
    ]);
  });

  it("obeys user message and display toggles (UI-09, SYS-02)", () => {
    const globalAnn: AnnouncementItem = {
      t: "announcement",
      kind: "global",
      wizard: 2,
      spell: "test:spell/detect-magic",
      portraitKey: portraitKeyFor(2),
    };
    const summonAnn: AnnouncementItem = {
      t: "announcement",
      kind: "summon",
      wizard: 1,
      spell: "test:spell/summon-sprite",
      portraitKey: portraitKeyFor(1),
    };
    const cityAnn: AnnouncementItem = {
      t: "announcement",
      kind: "city",
      wizard: 1,
      spell: "test:spell/alpha-ward",
      city: 1,
    };
    expect(announcementAllowed(globalAnn, { overland_spell_events: false }, 1)).toBe(false);
    expect(announcementAllowed(globalAnn, { enemy_spells: false }, 1)).toBe(false);
    expect(announcementAllowed(globalAnn, { overland_spell_events: true, enemy_spells: true }, 1)).toBe(true);
    expect(announcementAllowed(summonAnn, { summoning_events: false }, 1)).toBe(false);
    expect(announcementAllowed(cityAnn, { city_spell_events: false }, 1)).toBe(false);
  });

  it("renders full-screen portrait markup and city-view overlay markup", () => {
    const globalHtml = renderToStaticMarkup(
      <AnnouncementOverlayView
        item={{ t: "announcement", kind: "global", wizard: 2, spell: "test:spell/detect-magic", portraitKey: portraitKeyFor(2) }}
        onSkip={() => {}}
      />,
    );
    expect(globalHtml).toContain('data-presentation="fullscreen"');
    expect(globalHtml).toContain(`data-portrait="${portraitKeyFor(2)}"`);
    expect(globalHtml).toContain("presentation-art");
    expect(globalHtml).toContain("presentation-caption");
    expect(globalHtml).toContain("presentation-actions");
    expect(globalHtml).toContain(english.t("ui/announce/body/global", { wizard: 2, spell: "Detect Magic" }));

    const cityHtml = renderToStaticMarkup(
      <AnnouncementOverlayView
        item={{ t: "announcement", kind: "city", wizard: 1, spell: "test:spell/alpha-ward", city: 3 }}
        onSkip={() => {}}
      />,
    );
    expect(cityHtml).toContain('data-presentation="city-overlay"');
    expect(cityHtml).toContain('data-city="3"');
    expect(cityHtml).toContain(english.t("ui/announce/body/city", { wizard: 1, spell: "Alpha Ward", city: "City 3" }));
  });
});

describe("T-114a: story and ending sequences, score screen and queue (UI-10, WIN-04)", () => {
  it("decodes conquest zap, Rite of Recall, Spell of Dominion win/loss, and game win/loss + score screen", () => {
    const conquest = itemsFromEvents(
      [
        ev({ t: "CityCaptured", city: 2, wizard: 1, razed: false, gold: 10n }),
        ev({ t: "HookRaised", hook: "city.fortressLost" }),
      ],
      { wizard: 1, capturedOwner: 2 },
    );
    expect(conquest).toEqual([{ t: "sequence", kind: "conquest", conqueror: 1, victim: 2, city: 2 }]);
    // The event names the old owner: no "wizard 0" when the page was not told one.
    const told = itemsFromEvents(
      [ev({ t: "CityCaptured", city: 2, wizard: 1, razed: false, gold: 10n, from: 7 }), ev({ t: "HookRaised", hook: "city.fortressLost" })],
      { wizard: 1 },
    );
    expect(told).toEqual([{ t: "sequence", kind: "conquest", conqueror: 1, victim: 7, city: 2 }]);

    const ret = itemsFromEvents([ev({ t: "SpellCastDone", wizard: 2, spell: "core:spell/rite-of-recall" })], { wizard: 1 });
    expect(ret).toEqual([{ t: "sequence", kind: "return", wizard: 2 }]);

    const masteryWin = itemsFromEvents(
      [
        ev({ t: "VictoryMagic", wizard: 1 }),
        ev({ t: "GameEnded", wizard: 1, victory: true, score: 1620n, percent: 20n }),
      ],
      { wizard: 1 },
    );
    expect(masteryWin).toEqual([
      { t: "sequence", kind: "masteryWin", wizard: 1, score: 1620, percent: 20 },
      { t: "sequence", kind: "score", victory: true, score: 1620, percent: 20 },
    ]);

    const masteryLoss = itemsFromEvents(
      [
        ev({ t: "VictoryMagic", wizard: 2 }),
        ev({ t: "GameEnded", wizard: 1, victory: false, score: 400n, percent: 5n }),
      ],
      { wizard: 1 },
    );
    expect(masteryLoss).toEqual([
      { t: "sequence", kind: "masteryLoss", winner: 2, score: 400, percent: 5 },
      { t: "sequence", kind: "score", victory: false, score: 400, percent: 5 },
    ]);

    const gameWin = itemsFromEvents([ev({ t: "GameEnded", wizard: 1, victory: true, score: 900n, percent: 15n })], { wizard: 1 });
    expect(gameWin).toEqual([
      { t: "sequence", kind: "gameWin", score: 900, percent: 15 },
      { t: "sequence", kind: "score", victory: true, score: 900, percent: 15 },
    ]);

    const gameLoss = itemsFromEvents([ev({ t: "GameEnded", wizard: 1, victory: false, score: 100n, percent: 2n })], { wizard: 1 });
    expect(gameLoss).toEqual([
      { t: "sequence", kind: "gameLoss", score: 100, percent: 2 },
      { t: "sequence", kind: "score", victory: false, score: 100, percent: 2 },
    ]);
  });

  it("renders every UI-10 sequence and score screen with placeholder art and skip controls", () => {
    const sequences: SequenceItem[] = [
      { t: "sequence", kind: "intro" },
      { t: "sequence", kind: "conquest", conqueror: 1, victim: 2, city: 1 },
      { t: "sequence", kind: "return", wizard: 2 },
      { t: "sequence", kind: "masteryWin", wizard: 1, score: 1620, percent: 20 },
      { t: "sequence", kind: "masteryLoss", winner: 2, score: 300, percent: 4 },
      { t: "sequence", kind: "gameWin", score: 1200, percent: 18 },
      { t: "sequence", kind: "gameLoss", score: 200, percent: 3 },
      { t: "sequence", kind: "score", victory: true, score: 1200, percent: 18 },
    ];
    for (const seq of sequences) {
      const html = renderToStaticMarkup(<SequenceOverlayView item={seq} onNext={() => {}} onSkip={() => {}} onHallOfFame={() => {}} />);
      expect(html).toContain(`data-sequence="${seq.kind}"`);
      expect(html).toContain('role="dialog"');
      expect(html).toContain("presentation-actions");
    }
    const beat1 = renderToStaticMarkup(<PresentationView item={{ t: "sequence", kind: "intro" }} beat={1} onSkip={() => {}} />);
    expect(beat1).toContain(english.t("ui/sequence/intro/scene/title"));
  });

  it("queues entries FIFO and advances on skip", () => {
    const q = new PresentationQueue();
    const seen: (string | undefined)[] = [];
    const unsub = q.subscribe((item) => seen.push(item?.kind));
    q.enqueue([
      { t: "sequence", kind: "gameWin", score: 500, percent: 10 },
      { t: "sequence", kind: "score", victory: true, score: 500, percent: 10 },
    ]);
    expect(q.current()?.kind).toBe("gameWin");
    q.skip();
    expect(q.current()?.kind).toBe("score");
    q.skip();
    expect(q.current()).toBeUndefined();
    expect(seen).toEqual([undefined, "gameWin", "score", undefined]);
    unsub();
  });
});
