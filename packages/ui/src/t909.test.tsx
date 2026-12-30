// @vitest-environment happy-dom
// T-909: Spellbook and Research UX polish — balanced 2-column spread for single-realm views,
// inline spell descriptions on cards, clean combat-only cost formatting, legible 0/partial mana gauge,
// Pin-to-favourites tooltip, and Research rate context header.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ResearchRow, SpellRow, SpellsView } from "client-sdk";
import { ResearchDialog } from "./decisions";
import { SpellsScreenView } from "./spells-screen";

const ctx = { run: async () => undefined, message: undefined } as never;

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

const heroism: SpellRow = {
  id: "core:spell/heroism",
  realm: "core:realm/life",
  rarity: 0,
  category: "unit enchantment",
  cost: 25,
  turns: 3,
  combat_cost: 5,
  has_target: true,
};

const endurance: SpellRow = {
  id: "core:spell/endurance",
  realm: "core:realm/life",
  rarity: 0,
  category: "unit enchantment",
  cost: 50,
  turns: 5,
  combat_cost: 10,
  has_target: true,
};

const offeredBless: ResearchRow = {
  id: "core:spell/bless",
  realm: "core:realm/life",
  rarity: 0,
  category: "unit enchantment",
  cost: 20,
  turns: 4,
  overland_cost: 40,
  combat_cost: 8,
};

function viewWith(overrides: Partial<SpellsView> = {}): SpellsView {
  return {
    target: null,
    turn: 1,
    wizard: 0,
    mana: 0,
    skill: 20,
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
    known: [bless, heal, heroism, endurance],
    ...overrides,
  };
}

describe("T-909: Spellbook and Research UX polish", () => {
  it("distributes a single-realm spellbook evenly across left and right pages instead of a blank right void", () => {
    const html = renderToStaticMarkup(createElement(SpellsScreenView, { view: viewWith(), ctx }));
    const leftMatch = html.match(/data-side="0"[\s\S]*?(?=data-side="1")/)?.[0] ?? "";
    const rightMatch = html.match(/data-side="1"[\s\S]*$/)?.[0] ?? "";
    expect((leftMatch.match(/class="spell-card"/g) ?? []).length).toBe(2);
    expect((rightMatch.match(/class="spell-card"/g) ?? []).length).toBe(2);
    expect(rightMatch).toContain('data-continuation="true"');
    expect(rightMatch).not.toContain('data-blank="true"');
  });

  it("shows concise spell descriptions on every card and formats combat-only costs without Mana: Combat:", () => {
    const html = renderToStaticMarkup(
      createElement(SpellsScreenView, { view: viewWith(), ctx, onToggleFavourite() {} }),
    );
    expect(html).toContain('class="spell-card-desc"');
    expect(html).toContain("Heals 5 hits of one friendly unit.");
    expect(html).toContain("Combat only · 15 mana");
    expect(html).not.toContain("Mana: Combat:");
    expect(html).toContain('title="Pin to favourites"');
  });

  it("renders a legible Casting skill & Mana reserve bar at 0 mana and partial mana", () => {
    const zeroHtml = renderToStaticMarkup(createElement(SpellsScreenView, { view: viewWith({ mana: 0 }), ctx }));
    expect(zeroHtml).toContain("Casting skill 20");
    expect(zeroHtml).toContain('class="mana-gauge-value">0 mana<');

    const partialHtml = renderToStaticMarkup(createElement(SpellsScreenView, { view: viewWith({ mana: 250 }), ctx }));
    expect(partialHtml).toContain('class="mana-gauge-value">250 mana<');
    expect(partialHtml).toContain('width:25%');
  });

  it("shows current Research points per turn in Research tab and ResearchDialog", () => {
    const tabHtml = renderToStaticMarkup(
      createElement(SpellsScreenView, {
        view: viewWith({ research_income: 12, offered: [offeredBless] }),
        initialTab: "research",
        ctx,
      }),
    );
    expect(tabHtml).toContain("Research rate: 12 pts/turn");
    expect(tabHtml).toContain("Adjust the Magic power split to change research speed.");

    const dialogHtml = renderToStaticMarkup(
      createElement(ResearchDialog, {
        notice: { t: "research", wizard: 0, offered: [offeredBless], researchIncome: 9 },
        ctx,
      }),
    );
    expect(dialogHtml).toContain("Research rate: 9 pts/turn");
  });
});
