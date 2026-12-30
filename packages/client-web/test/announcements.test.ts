// T-114 & T-114a (UI-09, UI-10, SYS-03, MAG-17, WIN-04; AT-UI-08, AT-UI-09, AT-WIN-03):
// full-screen announcements, city spell overlays, toggle gating, and skippable story/ending
// sequences over the shipped WASM module in Node.
import { configure, fireEvent, getByRole, getByText, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { builders, debugOp } from "client-sdk";
import type { Toggles } from "ui";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness | undefined;
afterEach(() => {
  h?.demo.dispose();
  h = undefined;
});

const pres = (): HTMLElement => byId("presentation");
const dialog = (): HTMLElement => getByRole(pres(), "dialog");
const noPres = (): void => {
  expect(queryByRole(pres(), "dialog")).toBeNull();
};

describe("T-114: full-screen announcements and city overlays (AT-UI-08, UI-09, SYS-03, MAG-17)", () => {
  it("AT-UI-08: a rival's global cast shows a full-screen announcement with the caster's portrait and is skippable", async () => {
    h = await startHarness();
    // Rival learns Detect Magic (a global spell costing 40 mana), gets mana and casting skill, starts casting, and turns pass.
    await h.debug(debugOp.learnSpell(h.rival, "test:spell/detect-magic"));
    await h.debug(debugOp.setWizardStat(h.rival, "mana", 100));
    await h.debug(debugOp.setSkill(h.rival, 2500)); // skill 50 -> finishes in 1 turn
    // Seat 0 ends turn so seat 1 can issue SpellCast.
    expect((await h.core.submit(0, builders.EndTurn())).t).toBe("Ok");
    expect((await h.core.submit(1, builders.SpellCast({ wizard: h.rival, spell: "test:spell/detect-magic", extra_mana: 0 }))).t).toBe("Ok");
    expect((await h.core.submit(1, builders.EndTurn())).t).toBe("Ok");

    // Full-screen announcement appears with the rival's portrait key and spell name.
    const box = await waitFor(dialog);
    expect(box.getAttribute("data-presentation")).toBe("fullscreen");
    expect(box.getAttribute("data-announcement")).toBe("global");
    expect(box.getAttribute("data-portrait")).toBe(`portrait/wizard/${h.rival}`);
    getByText(box, `Wizard ${h.rival} has cast Detect Magic upon the world.`);
    expect(box.querySelector(`[data-portrait="portrait/wizard/${h.rival}"]`)).not.toBeNull();

    // Skippable via Continue button.
    fireEvent.click(getByRole(box, "button", { name: "Continue" }));
    await waitFor(noPres);
  });

  it("obeys user toggles: turning overland_spell_events off suppresses global cast announcements", async () => {
    const toggles: Toggles = { overland_spell_events: false };
    h = await startHarness({ toggles: () => toggles });
    await h.debug(debugOp.learnSpell(h.rival, "test:spell/detect-magic"));
    await h.debug(debugOp.setWizardStat(h.rival, "mana", 100));
    await h.debug(debugOp.setSkill(h.rival, 2500));
    expect((await h.core.submit(0, builders.EndTurn())).t).toBe("Ok");
    expect((await h.core.submit(1, builders.SpellCast({ wizard: h.rival, spell: "test:spell/detect-magic", extra_mana: 0 }))).t).toBe("Ok");
    expect((await h.core.submit(1, builders.EndTurn())).t).toBe("Ok");
    noPres();
  });

  it("tells a learned spell as news without stopping the game (UX-09), and shows a city-view overlay for a city spell", async () => {
    h = await startHarness();
    await h.debug(debugOp.learnSpell(h.me, "test:spell/alpha-ward"));
    await waitFor(() => expect(h!.demo.log.all().map((e) => e.key)).toContain("ui/report/new-spell"));
    noPres();

    // Casting the city-targeted spell onto the demo city triggers the city-view overlay.
    await h.debug(debugOp.setSkill(h.me, 2500));
    await h.debug(debugOp.setWizardStat(h.me, "mana", 200));
    expect((await h.demo.handle()!.command(builders.SpellCast({ wizard: h.me, spell: "test:spell/alpha-ward", extra_mana: 0 }))).t).toBe("Ok");
    expect((await h.demo.handle()!.command(builders.EndTurn())).t).toBe("Ok");
    await mystMap().pick(4, 1);

    const cityOverlay = await waitFor(dialog);
    expect(cityOverlay.getAttribute("data-presentation")).toBe("city-overlay");
    expect(cityOverlay.getAttribute("data-announcement")).toBe("city");
    getByText(cityOverlay, "Wizard Archmage cast Alpha Ward on City 1.");
    fireEvent.click(getByRole(cityOverlay, "button", { name: "Continue" }));
    await waitFor(noPres);
  });
});

describe("T-114a: story and ending sequences, score screen and Hall of Fame (AT-UI-09, AT-WIN-03)", () => {
  it("AT-UI-09: plays the intro sequence (logo -> scene) and skips it via any key or a tap (T-888)", async () => {
    h = await startHarness();
    h.demo.playIntro();
    const logo = await waitFor(dialog);
    expect(logo.getAttribute("data-sequence")).toBe("intro");
    expect(logo.getAttribute("data-beat")).toBe("0");
    getByText(logo, "Mysteries of Magic");
    fireEvent.click(getByRole(logo, "button", { name: "Next" }));

    await waitFor(() => expect(dialog().getAttribute("data-beat")).toBe("1"));
    getByText(dialog(), "The Age of Wizards");
    // T-888: any key skips the intro, not just Escape/Enter/Space. "a" was never a legacy skip key, so this
    // proves the any-key rule rather than the old list.
    fireEvent.keyDown(document, { key: "a" });
    await waitFor(noPres);

    // T-888: a tap on the layer also skips the intro (the acceptance criterion is "skippable by key and tap").
    // The intro plays once per profile (B-15): a fresh page (a new demo) plays it again.
    h.demo.dispose();
    h = await startHarness();
    h.demo.playIntro();
    const logo2 = await waitFor(dialog);
    expect(logo2.getAttribute("data-sequence")).toBe("intro");
    fireEvent.click(pres());
    await waitFor(noPres);
  });

  it("AT-UI-09: defeating a rival's fortress plays the wizard conquest zap sequence and is skippable", async () => {
    h = await startHarness();
    // Give the rival ownership of the demo city with a fortress, then open and resolve a conquest capture.
    const city = mystMap().pieces().cities[0]!;
    expect((await h.demo.handle()!.command(builders.SetCityOwner({ city: city.id, wizard: h.rival }))).t).toBe("Ok");
    await h.debug(debugOp.setCityInt(city.id, "core:component/fortress", 1));
    await h.debug(
      debugOp.openDecision(0, "conquest.razeOrOccupy", ["occupy", "raze"], "occupy", {
        numbers: [
          ["core:conquest/city", city.id],
          ["core:conquest/wizard", h.me],
        ],
      }),
    );
    const decisions = (await h.core.decisions(0))!;
    const conquest = decisions.find((d) => d.kind === "conquest.razeOrOccupy")!;
    expect((await h.demo.handle()!.command(builders.Decide({ decision: conquest.id, option: "occupy" }))).t).toBe("Ok");

    // Real core emitted CityCaptured + HookRaised("city.fortressLost") + GameEnded,
    // queuing the conquest zap sequence followed by gameWin and score!
    const zap = await waitFor(dialog);
    expect(zap.getAttribute("data-sequence")).toBe("conquest");
    getByText(zap, "Wizard banished!");
    fireEvent.click(getByRole(zap, "button", { name: "Continue" }));

    // Capturing the rival's last city also triggers gameWin -> score from the real core.
    const winSeq = await waitFor(() => {
      const d = dialog();
      expect(d.getAttribute("data-sequence")).toBe("gameWin");
      return d;
    });
    fireEvent.click(getByRole(winSeq, "button", { name: "Continue" }));
    const scoreSeq = await waitFor(() => {
      const d = dialog();
      expect(d.getAttribute("data-sequence")).toBe("score");
      return d;
    });
    // The last page tells the finished game's figures, and only its buttons or Escape leave it (UX-25).
    await waitFor(() => expect(dialog().querySelector(".end-facts")).not.toBeNull());
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.click(pres());
    expect(dialog().getAttribute("data-sequence")).toBe("score");
    fireEvent.click(getByRole(scoreSeq, "button", { name: "Hall of Fame" }));
    await waitFor(noPres);
  });

  it("AT-WIN-03 & AT-UI-09: plays return, mastery win/loss, game win/loss, then score screen and Hall of Fame, all skippable", async () => {
    const onHallOfFame = vi.fn();
    h = await startHarness({ onHallOfFame });

    h.demo.presentation.enqueue([
      { t: "sequence", kind: "return", wizard: h.me },
      { t: "sequence", kind: "masteryWin", wizard: h.me, score: 1620, percent: 20 },
      { t: "sequence", kind: "masteryLoss", winner: h.rival, score: 300, percent: 4 },
      { t: "sequence", kind: "gameWin", score: 1400, percent: 18 },
      { t: "sequence", kind: "score", victory: true, score: 1400, percent: 18 },
      { t: "sequence", kind: "gameLoss", score: 250, percent: 3 },
      { t: "sequence", kind: "score", victory: false, score: 250, percent: 3 },
    ]);

    const expected: [string, string][] = [
      ["return", "Rite of Recall"],
      ["masteryWin", "Spell of Dominion complete"],
      ["masteryLoss", "Defeated by the Spell of Dominion"],
      ["gameWin", "Victory!"],
      ["score", "Score: 1,400 (18%)"],
      ["gameLoss", "Defeat"],
      ["score", "Score: 250 (3%)"],
    ];

    for (const [kind, text] of expected) {
      const box = await waitFor(() => {
        const d = dialog();
        expect(d.getAttribute("data-sequence")).toBe(kind);
        return d;
      });
      getByText(box, text);
      if (kind === "score") {
        fireEvent.click(getByRole(box, "button", { name: "Hall of Fame" }));
      } else {
        // T-888: any key skips the sequence, not just Escape/Enter/Space. "x" was never a legacy skip key,
        // so this proves the any-key rule rather than the old list.
        fireEvent.keyDown(document, { key: "x" });
      }
    }
    await waitFor(noPres);
    expect(onHallOfFame).toHaveBeenCalledTimes(2);
  });
});
