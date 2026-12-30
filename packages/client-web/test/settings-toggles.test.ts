// T-829b: the Expanding Help, Spell Book Ordering and toggles change live behaviour.
import { waitFor } from "@testing-library/dom";
import { describe, expect, it } from "vitest";
import type { SpellsView } from "client-sdk";
import { mountHelp, mountSpellsScreen } from "ui";

const row = (id: string, cost: number) => ({
  id,
  realm: "core:realm/chaos",
  rarity: 0,
  category: "overland instant",
  cost,
  turns: 1,
  combat_cost: null,
  has_target: true,
});
const view: SpellsView = {
  target: null,
  turn: 2,
  wizard: 1,
  mana: 100,
  skill: 10,
  casting: null,
  cast_spent: 0,
  cast_cost: 0,
  cast_turns: null,
  researching: null,
  research_cost: 0,
  research_spent: 0,
  research_turns: null,
  research_income: 5,
  offered: [],
  known: [row("core:spell/rotted-wood", 5), row("core:spell/disenchant-area", 9), row("core:spell/fire-bolt", 3)],
};

function spellIds(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll("[data-spell]")).map((e) => e.getAttribute("data-spell")!).filter((id) => view.known.some((k) => k.id === id));
}

describe("T-829b settings toggles", () => {
  it("Spell Book Ordering: on lists a page in the view's order, off by name", async () => {
    for (const core of [true, false]) {
      const host = document.createElement("div");
      document.body.append(host);
      const panel = mountSpellsScreen(host, async () => ({ t: "Ok", events: [] }) as never, undefined, () => core);
      panel.show(view);
      await waitFor(() => expect(spellIds(host).length).toBe(3));
      const ids = spellIds(host);
      if (core) expect(ids).toEqual(view.known.map((k) => k.id));
      else expect(ids).not.toEqual(view.known.map((k) => k.id));
      panel.dispose?.();
    }
  });

  it("Expanding Help: off drops the detail line and the glossary terms", async () => {
    for (const expanded of [true, false]) {
      const host = document.createElement("div");
      document.body.append(host);
      const help = mountHelp(host, () => expanded);
      help.open({ kind: "unit", id: "core:unit/spearmen", detail: "Stack at 3,4" });
      await waitFor(() => expect(host.querySelector("#help-text")).not.toBeNull());
      expect(host.querySelector("#help-detail") !== null).toBe(expanded);
      expect(host.querySelector("dl") !== null).toBe(expanded);
    }
  });
});
