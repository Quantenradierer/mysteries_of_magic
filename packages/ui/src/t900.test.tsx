// @vitest-environment happy-dom
// T-900: Global design system — InfoIcon glyph across HUD, Magic, Tax Collector and City, and
// consistent aria-selected tab markup across Settings, Spellbook, Armies and Info.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { defaultSettings } from "client-sdk";
import type { ArmiesView, SpellsView } from "client-sdk";
import { afterEach, describe, expect, it } from "vitest";
import { ArmiesScreenView } from "./armies-screen";
import { InfoIcon } from "./help";
import { MagicScreenView } from "./magic-screen";
import type { PanelContext } from "./panel";
import { SettingsView } from "./settings-screen";
import { SpellsScreenView } from "./spells-screen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  return host;
}

function assertInfoIcons(host: HTMLElement, expectedCount: number): void {
  const icons = Array.from(host.querySelectorAll<HTMLButtonElement>("button.info-icon"));
  expect(icons.length).toBe(expectedCount);
  for (const icon of icons) {
    expect(icon.classList.contains("info-icon")).toBe(true);
    expect(icon.getAttribute("data-help")).toBeTruthy();
    expect(icon.getAttribute("aria-label")).toBeTruthy();
    expect(icon.textContent).toBe("");
  }
}

function assertTabSelection(host: HTMLElement, expectedCount: number, expectedSelectedIndex: number): void {
  const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  expect(tabs.length).toBe(expectedCount);
  const selected = tabs.filter((t) => t.getAttribute("aria-selected") === "true");
  const inactive = tabs.filter((t) => t.getAttribute("aria-selected") === "false");
  expect(selected.length).toBe(1);
  expect(inactive.length).toBe(expectedCount - 1);
  expect(tabs[expectedSelectedIndex]?.getAttribute("aria-selected")).toBe("true");
}

describe("T-900 InfoIcon markup across all screens", () => {
  it("preserves .info-icon when extra className is given and keeps textContent empty", async () => {
    const host = await mount(createElement(InfoIcon, { topic: { kind: "term", id: "gold" }, className: "extra-badge" }));
    const btn = host.querySelector("button.info-icon.extra-badge");
    expect(btn).toBeTruthy();
    expect(btn?.textContent).toBe("");
  });

  it("renders InfoIcon in Magic screen sliders", async () => {
    const view = {
      wizard: 0,
      gold: 100,
      mana: 100,
      fame: 1,
      skill: 1,
      power: 10,
      split: { mana: 500, research: 250, skill: 250, lock_mana: false, lock_research: false, lock_skill: false },
      shares: [50, 25, 25],
      alchemy: 10,
      books: [],
      rivals: [],
      detect: false,
      enchantments: [],
    };
    const ctx = { run: async () => undefined, say: () => undefined } as unknown as PanelContext;
    const host = await mount(createElement(MagicScreenView, { view: view as never, ctx }));
    assertInfoIcons(host, 3);
  });
});

describe("T-900 active tab aria-selected consistency", () => {
  it("Settings marks the active tab with aria-selected='true' and others 'false'", async () => {
    const s = defaultSettings();
    const host = await mount(
      createElement(SettingsView, {
        toggles: s.toggles,
        display: s.display,
        sound: s.sound,
        keymap: {},
        tab: "combat",
        locale: "en",
        onTab() {},
        onToggle() {},
        onDisplay() {},
        onVolume() {},
        onLocale() {},
        onOk() {},
        onReset() {},
        onResetConfirm() {},
        onResetCancel() {},
      }),
    );
    assertTabSelection(host, 6, 2);
  });

  it("Spellbook marks the active tab with aria-selected='true' and others 'false'", async () => {
    const view: SpellsView = {
      target: null,
      turn: 1,
      wizard: 0,
      mana: 10,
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
    };
    const host = await mount(
      createElement(SpellsScreenView, {
        view,
        ctx: { run: async () => undefined, say: () => undefined } as unknown as PanelContext,
      }),
    );
    assertTabSelection(host, 2, 0);
  });

  it("Armies marks the active tab with aria-selected='true' and others 'false'", async () => {
    const armies: ArmiesView = {
      overflow: null,
      upkeep: 0,
      vault_cap: 4,
      hero_limit: 6,
      heroes: [],
      items: [],
      units: [],
    };
    const designer = {
      item_types: [],
      powers: [],
      presets: [],
      spell_options: [],
      slots: [],
      mana: 0,
    };
    const host = await mount(
      createElement(ArmiesScreenView, {
        data: { armies, designer: designer as never },
        ctx: { run: async () => undefined, say: () => undefined } as unknown as PanelContext,
        quote: async () => null,
      }),
    );
    assertTabSelection(host, 2, 0);
  });
});
