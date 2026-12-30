// @vitest-environment happy-dom
// T-886: Spellbook castability with reasons, keyboard search & filters, favourites, active cast
// progress, and Spellbook | Research tabs.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SpellRow, SpellsView } from "client-sdk";
import { ManaAdderView, SpellsScreenView, castabilityOf, filterSpells } from "./spells-screen";

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const noopCtx = { run: async () => undefined, message: undefined } as never;

async function mount(el: React.ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

const bless: SpellRow = {
  id: "core:spell/bless",
  realm: "core:realm/life",
  rarity: 0,
  category: "unit enchantment",
  cost: 40,
  turns: 4,
  combat_cost: 8,
  has_target: true,
};

const heal: SpellRow = {
  id: "core:spell/healing",
  realm: "core:realm/life",
  rarity: 0,
  category: "combat instant",
  cost: null,
  turns: null,
  combat_cost: 15,
  has_target: true,
};

const warpWood: SpellRow = {
  id: "core:spell/rotted-wood",
  realm: "core:realm/chaos",
  rarity: 0,
  category: "city curse",
  cost: 50,
  turns: 5,
  combat_cost: 10,
  has_target: false,
};

const phantom: SpellRow = {
  id: "core:spell/phantom-warriors",
  realm: "core:realm/sorcery",
  rarity: 0,
  category: "combat summoning",
  cost: null,
  turns: null,
  combat_cost: 10,
  has_target: true,
};

const fireball: SpellRow = {
  id: "core:spell/fire-bolt",
  realm: "core:realm/chaos",
  rarity: 0,
  category: "combat instant",
  cost: null,
  turns: null,
  combat_cost: 5,
  has_target: true,
};

const summoning: SpellRow = {
  id: "core:spell/guardian-spirit",
  realm: "core:realm/life",
  rarity: 0,
  category: "summoning",
  cost: 80,
  turns: 8,
  combat_cost: null,
  has_target: true,
};

function makeView(overrides: Partial<SpellsView> = {}): SpellsView {
  return {
    target: null,
    turn: 3,
    wizard: 0,
    mana: 60,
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
    known: [bless, heal, warpWood, summoning],
    ...overrides,
  };
}

describe("T-886: castability with reasons", () => {
  it("computes reasons for combat-only, insufficient mana, missing target, no skill, and already casting", () => {
    expect(castabilityOf(heal, { mana: 100, casting: null })).toEqual({ ok: false, reason: "Combat only" });
    expect(castabilityOf(bless, { mana: 0, casting: null })).toEqual({ ok: false, reason: "Not enough mana (need 40, have 0)" });
    expect(castabilityOf(warpWood, { mana: 100, casting: null })).toEqual({ ok: false, reason: "No valid target" });
    expect(castabilityOf({ ...bless, turns: null }, { mana: 100, casting: null })).toEqual({ ok: false, reason: "No casting skill" });
    expect(castabilityOf(bless, { mana: 100, casting: "core:spell/guardian-spirit" })).toEqual({
      ok: false,
      reason: "Already casting Guardian Spirit",
    });
    expect(castabilityOf(bless, { mana: 60, casting: null })).toEqual({ ok: true });
  });

  it("renders disabled Cast buttons with concrete reasons on uncastable cards", () => {
    const html = renderToStaticMarkup(
      <SpellsScreenView view={makeView({ mana: 60 })} ctx={noopCtx} />,
    );
    expect(html).toContain("Not enough mana (need 80, have 60)");
    expect(html).toContain("Combat only");
    expect(html).toContain("No valid target");
  });

  it("shows active overland cast progress bar and remaining turns above the spellbook", () => {
    const html = renderToStaticMarkup(
      <SpellsScreenView
        view={makeView({
          casting: "core:spell/guardian-spirit",
          cast_spent: 20,
          cast_cost: 80,
          cast_turns: 6,
        })}
        ctx={noopCtx}
      />,
    );
    // The progress is said once, not as "spent" and again as "of".
    expect(html).not.toContain("Casting Guardian Spirit: 20 mana spent.");
    expect(html).toContain("Casting Guardian Spirit: 20 of 80 mana.");
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain("6 turns left");
  });
});

describe("T-886: search, filters, favourites, and Spellbook | Research tabs", () => {
  it("filters by name search, realm, category, and castable-now via keyboard/controls", async () => {
    const view = makeView({ mana: 60, known: [bless, heal, warpWood, phantom, fireball, summoning] });
    expect(filterSpells(view.known, view, { query: "bless" }).map((s) => s.id)).toEqual(["core:spell/bless"]);
    expect(filterSpells(view.known, view, { realm: "core:realm/chaos" }).map((s) => s.id)).toEqual([
      "core:spell/rotted-wood",
      "core:spell/fire-bolt",
    ]);
    expect(filterSpells(view.known, view, { category: "summoning" }).map((s) => s.id)).toEqual(["core:spell/guardian-spirit"]);
    expect(filterSpells(view.known, view, { castableOnly: true }).map((s) => s.id)).toEqual(["core:spell/bless"]);

    const host = await mount(createElement(SpellsScreenView, { view, ctx: noopCtx }));
    const search = host.querySelector("#spells-search") as HTMLInputElement;
    await act(async () => {
      setInputValue(search, "Guardian");
    });
    expect(Array.from(host.querySelectorAll(".spell-card")).map((e) => e.getAttribute("data-spell"))).toEqual([
      "core:spell/guardian-spirit",
    ]);

    await act(async () => {
      setInputValue(search, "");
    });
    const castable = host.querySelector("#spells-filter-castable") as HTMLInputElement;
    await act(async () => {
      castable.click();
    });
    expect(Array.from(host.querySelectorAll(".spell-card")).map((e) => e.getAttribute("data-spell"))).toEqual([
      "core:spell/bless",
    ]);

    // Switch to Research tab and back.
    await act(async () => {
      (host.querySelector('button[role="tab"][data-tab="research"]') as HTMLButtonElement).click();
    });
    expect(host.querySelector("#research-section")).not.toBeNull();
    expect(host.querySelector("#spellbook-section")).toBeNull();
  });

  it("pins favourite spells at the top and notifies on toggle", async () => {
    const onToggle = vi.fn();
    const host = await mount(
      createElement(SpellsScreenView, {
        view: makeView(),
        ctx: noopCtx,
        favourites: ["core:spell/bless"],
        onToggleFavourite: onToggle,
      }),
    );
    const favSection = host.querySelector(".spells-favourites");
    expect(favSection).not.toBeNull();
    expect(favSection!.querySelector('[data-spell="core:spell/bless"]')).not.toBeNull();
    const pinBtn = host.querySelector('#tome-spread [data-spell="core:spell/guardian-spirit"] .spell-fav-btn') as HTMLButtonElement;
    await act(async () => pinBtn.click());
    expect(onToggle).toHaveBeenCalledWith("core:spell/guardian-spirit");
  });

  it("frames ManaAdderView in SubDialog and closes on Escape", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const spell = makeView().known[0]!;
    const host = await mount(
      createElement(ManaAdderView, { spell, mana: 100, onConfirm, onCancel }),
    );
    expect(host.querySelector(".sub-layer")).not.toBeNull();
    const dialog = host.querySelector('.sub-dialog[data-sub="mana-adder"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.querySelector(".sub-dialog-head")).not.toBeNull();
    expect(dialog!.querySelector(".sub-dialog-body")).not.toBeNull();
    expect(dialog!.querySelector(".sub-dialog-actions")).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
