// @vitest-environment happy-dom
// UX-22: the game rules are chosen on the New Game screen; Settings keeps player preferences only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { defaultSettings } from "client-sdk";
import { english } from "i18n";
import { afterEach, describe, expect, it } from "vitest";
import { NewGameView } from "./new-game-screen";
import { SettingsView } from "./settings-screen";
import { defaultOptions, type NewGameLists, type NewGameOptions } from "./new-game";

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

const lists: NewGameLists = {
  difficulties: [{ id: "d/normal", nameKey: "core/difficulty/normal", gold: 75 }],
  lands: [{ id: "l/medium", nameKey: "ui/new-game/land/medium", pct: 20 }],
  magics: [{ id: "m/normal", nameKey: "ui/new-game/magic/normal", pct: 100 }],
  wizards: { min: 2, max: 14 },
  map: { maxWidth: 240, maxHeight: 160, defaultWidth: 60, defaultHeight: 40 },
};

async function mount(node: ReturnType<typeof createElement>): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(node));
  return host;
}

async function settings(tab: string, extra: Record<string, unknown> = {}): Promise<HTMLElement> {
  const s = defaultSettings();
  const props = { toggles: s.toggles, display: s.display, sound: s.sound, keymap: {}, tab, locale: "en", onTab() {}, onToggle() {}, onDisplay() {}, onVolume() {}, onLocale() {}, onOk() {}, onReset() {}, ...extra };
  return mount(createElement(SettingsView, props as never));
}

describe("UX-22 game rules", () => {
  it("New Game offers razing, random events and strategic combat, and reports a change", async () => {
    let got: NewGameOptions | undefined;
    const host = await mount(createElement(NewGameView, { lists, options: defaultOptions(lists), onChange: (o: NewGameOptions) => (got = o), onStart() {}, onBack() {} }));
    const boxes = Array.from(host.querySelectorAll<HTMLInputElement>("input[data-rule]"));
    expect(boxes.map((b) => b.dataset.rule)).toEqual(["ui/new-game/rules/raze", "ui/new-game/rules/random-events", "ui/new-game/rules/strategic", "ui/new-game/rules/fog-of-war"]);
    expect(boxes.map((b) => b.checked)).toEqual([true, true, false, true]);
    await act(async () => boxes[2]!.click());
    expect(got?.rules).toEqual({ raze: true, randomEvents: true, strategic: true, fogOfWar: true });
  });

  it("Settings no longer shows the rules, auto unit information or a lone language", async () => {
    for (const tab of ["messages", "combat", "display", "access"]) {
      const host = await settings(tab);
      for (const id of ["raze_city", "random_events", "strategic_combat_only", "auto_unit_information"]) expect(host.querySelector(`[data-toggle="${id}"], [data-id="${id}"]`)).toBeNull();
      expect(host.textContent).not.toContain(english.t("ui/settings/toggle/raze-city"));
      expect(host.textContent).not.toContain(english.t("ui/settings/toggle/auto-unit-information"));
      expect(host.textContent).not.toContain(english.t("ui/settings/toggle/strategic-combat-only"));
      expect(host.querySelector('[data-setting="locale"]')).toBeNull();
    }
  });

  it("Reset to defaults is not in the footer beside OK", async () => {
    const host = await settings("audio");
    const reset = host.querySelector<HTMLElement>("[data-reset=defaults]")!;
    expect(reset).not.toBeNull();
    const ok = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === english.t("ui/settings/ok"))!;
    expect(reset.parentElement).not.toBe(ok.parentElement);
  });
});
