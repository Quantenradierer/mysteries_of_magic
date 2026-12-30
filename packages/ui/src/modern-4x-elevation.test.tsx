// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BattleView, CombatantView, MagicView, RivalView, SpellsView } from "client-sdk";
import { english } from "i18n";
import { BattleMode, BattleScreenView } from "./battle-screen";
import { Speed } from "./battle-playback";
import { DiplomacyScreenView } from "./diplomacy-screen";
import { MagicScreenView } from "./magic-screen";
import { SpellsScreenView } from "./spells-screen";
import { Alchemy } from "./treasury-screen";

const combatant: CombatantView = {
  unit: 2,
  side: 1,
  at: { x: 1, y: 5 },
  moves: 2,
  waiting: false,
  done: false,
  figures: 2,
  wounds: 1,
  hits: 2,
  melee: 3,
  defence: 4,
  struck: false,
  ammo: 0,
};

const battleView = {
  battle: 4,
  x: 3,
  y: 0,
  field: { width: 6, height: 6, terrain: new Array(36).fill(0) },
  sides: [
    { seat: 1, units: [] },
    { seat: 0, units: [2] },
  ],
  active: 1,
  turn: 2,
  combatants: [combatant],
} as unknown as BattleView;

const rival: RivalView = {
  id: 1,
  treaty: 1,
  mood: 3,
  dp: 20,
  books: [["life", 4]],
  wizardTraits: [],
  gold: 100,
  mana: 80,
  fame: 10,
  heroes: [],
  personality: null,
  objective: null,
  casting: null,
  receivable: [],
  exchangeable: [],
  defeated: false,
  banished: false,
};

describe("4X UI & UX Elevation Pass", () => {
  const roots: Array<{ unmount(): void }> = [];
  afterEach(() => {
    while (roots.length > 0) roots.pop()?.unmount();
    document.body.innerHTML = "";
  });

  it("renders battle card side/status pills, HP bar, hotkey keycaps, likely loss, and structured results", () => {
    const html = renderToStaticMarkup(
      <BattleScreenView
        view={battleView}
        selected={combatant}
        mode={BattleMode.Select}
        speed={Speed.Normal}
        hoverPreview={{ kind: "ranged", targetName: "Spearmen", hitChance: 80, strength: 6, distance: 3, deals: 3.2 }}
        results={{ winner: 0, losses: [1, 0], casualties: [["test:unit/spearman"], []], experience: [[2, 12]], fame: 3, gold: 45, mana: 15 }}
        onMode={vi.fn()}
        onWait={vi.fn()}
        onDone={vi.fn()}
        onSpeed={vi.fn()}
        onSkip={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(html).toContain(english.t("battle/side/attacks", { units: 1 }));
    expect(html).toContain("battle-row-unit");
    expect(html).toContain("battle-row-hp");
    expect(html).toContain("battle-row-health");
    expect(html).toContain('<kbd class="battle-hotkey" aria-hidden="true">S</kbd>');
    expect(html).toContain('data-odds="deals"');
    expect(html).toContain("battle-results-grid");
    expect(html).toContain("data-results-experience");
  });

  it("renders diplomacy mood meter, proposal outcome badge, and tribute quick-fill presets", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push(root);
    act(() => {
      root.render(
        <DiplomacyScreenView
          view={{ rival, wizard: 0, gold: 120, mana: 60 }}
          said={{ offer: "Pact", accepted: true }}
          onPropose={vi.fn()}
          onClose={vi.fn()}
        />,
      );
    });
    expect(host.querySelector(".diplo-mood-meter")).not.toBeNull();
    expect(host.querySelector('.diplo-said-badge[data-accepted="true"]')?.textContent).toBe(english.t("ui/diplo/said/accepted"));

    const tributeBtn = host.querySelector<HTMLButtonElement>('button[data-offer="Tribute"]');
    act(() => tributeBtn?.click());
    const maxBtn = Array.from(host.querySelectorAll<HTMLButtonElement>(".diplo-preset-btn")).find(
      (b) => b.textContent === english.t("ui/diplo/tribute/preset-max"),
    );
    expect(maxBtn).not.toBeUndefined();
    act(() => maxBtn?.click());
    expect(host.querySelector<HTMLInputElement>("#diplomacy-tribute-amount")?.value).toBe("120");
  });

  it("renders magic room stave steppers and total enchantment upkeep, and the Treasury's alchemy presets", () => {
    const run = vi.fn().mockResolvedValue({ t: "Ok", events: [] });
    const magicView = {
      wizard: 0,
      gold: 200,
      mana: 90,
      fame: 15,
      power: 30,
      skill: 12,
      books: [["life", 3]],
      split: { mana: 500, research: 300, skill: 200, lock_mana: false, lock_research: false, lock_skill: false },
      shares: [15, 9, 6],
      alchemy: 2,
      rivals: [],
      detect: false,
      enchantments: [{ id: 1, record: "test:spell/noble-cause", upkeep: 4, cancel: true }, { id: 2, record: "test:spell/holy-arms", upkeep: 3, cancel: true }],
    } as unknown as MagicView;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push(root);
    act(() => {
      root.render(<MagicScreenView view={magicView} ctx={{ run, say: vi.fn() }} />);
    });
    expect(host.querySelector(".magic-enchantments-upkeep")?.textContent).toContain("7");
    const stepUp = host.querySelector<HTMLButtonElement>(".stave-step-btn:nth-of-type(2)");
    act(() => stepUp?.click());
    expect(run).toHaveBeenCalledTimes(1);

    act(() => root.render(<Alchemy view={magicView} ctx={{ run }} />));
    const fiftyPct = Array.from(host.querySelectorAll<HTMLButtonElement>(".alchemy-preset-btn")).find((b) => b.textContent === "50%");
    act(() => fiftyPct?.click());
    expect(host.querySelector<HTMLInputElement>("#alchemy-amount")?.value).toBe("100");
  });

  it("renders spells casting badge, percentage, target banner, and castable attribute", () => {
    const spellsView = {
      wizard: 0,
      mana: 80,
      skill: 20,
      casting: "test:spell/phantom-warriors",
      cast_spent: 25,
      cast_cost: 50,
      cast_turns: 2,
      target: { decision: 7, spell: "test:spell/bless", rule: "city" },
      researching: null,
      research_spent: 0,
      research_cost: 0,
      research_turns: null,
      research_income: 5,
      offered: [],
      known: [
        { id: "test:spell/bless", realm: "life", rarity: 0, cost: 20, turns: 1, category: "city", has_target: true, combat_cost: null } as never,
      ],
    } as unknown as SpellsView;
    const html = renderToStaticMarkup(<SpellsScreenView view={spellsView} ctx={{ run: vi.fn(), say: vi.fn() }} />);
    expect(html).toContain("spells-casting-badge");
    expect(html).toContain("50%");
    expect(html).toContain("spells-target-banner");
    expect(html).toContain('data-castable="false"');
  });
});
