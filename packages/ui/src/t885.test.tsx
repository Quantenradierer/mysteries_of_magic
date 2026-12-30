// @vitest-environment happy-dom
// T-885: Research picker cards (realm, rarity, category, casting cost, research cost & turns,
// description, sort by turns or realm) and Spells panel research review + turn-1 message.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ResearchRow, SpellsView } from "client-sdk";
import { ResearchDialog } from "./decisions";
import { SpellsScreenView } from "./spells-screen";

const ctx = { run: async () => undefined, message: undefined } as never;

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

const bless: ResearchRow = {
  id: "core:spell/bless",
  realm: "core:realm/life",
  rarity: 0,
  category: "unit enchantment",
  cost: 20,
  turns: 4,
  overland_cost: 40,
  combat_cost: 8,
};

const fireball: ResearchRow = {
  id: "core:spell/fireball",
  realm: "core:realm/chaos",
  rarity: 1,
  category: "combat instant",
  cost: 120,
  turns: 2,
  overland_cost: null,
  combat_cost: 15,
};

const mastery: ResearchRow = {
  id: "core:spell/spell-of-dominion",
  realm: "core:realm/arcane",
  rarity: 3,
  category: "special (victory)",
  cost: 30000,
  turns: null,
  overland_cost: 5000,
  combat_cost: null,
};

function baseSpellsView(overrides: Partial<SpellsView> = {}): SpellsView {
  return {
    target: null,
    turn: 2,
    wizard: 0,
    mana: 20,
    skill: 5,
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
    known: [],
    ...overrides,
  };
}

describe("T-885: Research picker spell cards", () => {
  it("renders realm, rarity, category, casting cost, research cost & turns, and description on each card", () => {
    const html = renderToStaticMarkup(
      <ResearchDialog
        notice={{ t: "research", wizard: 0, offered: [bless, fireball, mastery] }}
        ctx={ctx}
      />,
    );
    expect(html).toContain('data-realm="life"');
    expect(html).toContain('data-realm="chaos"');
    expect(html).toContain('data-realm="arcane"');
    // Five facts + description for Bless
    expect(html).toContain("Bless");
    expect(html).toContain("Life");
    expect(html).toContain("Common");
    expect(html).toContain("Unit");
    expect(html).toContain("Cast: 8 combat / 40 overland");
    expect(html).toContain("Research: 20");
    expect(html).toContain("4 turns");
    // Combat-only formatting for Fireball
    expect(html).toContain("Chaos");
    expect(html).toContain("Uncommon");
    expect(html).toContain("Combat");
    expect(html).toContain("Combat: 15 mana");
    // Description text from catalogue (no placeholder copy)
    expect(html).toContain("Fire attack on every figure of one unit, strength = mana spent.");
    expect(html).toContain("+3 defence and +3 resistance against Death and Chaos.");
    expect(html).not.toContain("Core spell:");
  });

  it("sorts options by turns (unreachable last) or by realm", async () => {
    const host = await mount(
      createElement(ResearchDialog, {
        notice: { t: "research", wizard: 0, offered: [mastery, bless, fireball] },
        ctx,
      }),
    );
    const ids = () =>
      Array.from(host.querySelectorAll("li.research-option")).map((el) => el.getAttribute("data-spell"));
    // Default is sorted by turns: fireball (2), bless (4), mastery (null -> last).
    expect(ids()).toEqual([
      "core:spell/fireball",
      "core:spell/bless",
      "core:spell/spell-of-dominion",
    ]);

    const realmBtn = host.querySelector('button[data-sort="realm"]') as HTMLButtonElement;
    await act(async () => realmBtn.click());
    expect(realmBtn.getAttribute("aria-pressed")).toBe("true");
    // Realms: Arcane < Chaos < Life
    expect(ids()).toEqual([
      "core:spell/spell-of-dominion",
      "core:spell/fireball",
      "core:spell/bless",
    ]);
  });
});

describe("T-885: Spells panel research review and turn-1 message", () => {
  it("shows active research with progress bar, turns left, description, and locked Change button", () => {
    const html = renderToStaticMarkup(
      <SpellsScreenView
        view={baseSpellsView({
          turn: 4,
          researching: "core:spell/bless",
          research_cost: 20,
          research_spent: 5,
          research_turns: 3,
          offered: [bless],
        })}
        initialTab="research"
        ctx={ctx}
      />,
    );
    expect(html).toContain("Researching Bless: 5 of 20 points.");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain("3 turns left");
    expect(html).toContain("Change");
    expect(html).toContain("Research cannot be changed until the current spell finishes.");
    expect(html).toContain("+3 defence and +3 resistance against Death and Chaos.");

    const oneTurn = renderToStaticMarkup(
      <SpellsScreenView
        view={baseSpellsView({
          turn: 4,
          researching: "core:spell/bless",
          research_cost: 20,
          research_spent: 15,
          research_turns: 1,
          cast_turns: 1,
          casting: "core:spell/bless",
          offered: [{ ...bless, turns: 1 }],
        })}
        initialTab="research"
        ctx={ctx}
      />,
    );
    expect(oneTurn).toContain("1 turn left");
    expect(oneTurn).not.toContain("1 turns");
  });

  it("shows the turn-1 end-of-turn explanation on turn 1 with empty offers, and default empty message later", () => {
    const turn1 = renderToStaticMarkup(
      <SpellsScreenView view={baseSpellsView({ turn: 1, offered: [] })} initialTab="research" ctx={ctx} />,
    );
    expect(turn1).toContain("You choose your first research at the end of turn 1.");
    expect(turn1).not.toContain("No spell is on offer.");

    const turn2 = renderToStaticMarkup(
      <SpellsScreenView view={baseSpellsView({ turn: 2, offered: [] })} initialTab="research" ctx={ctx} />,
    );
    expect(turn2).toContain("No spell is on offer.");
  });
});
