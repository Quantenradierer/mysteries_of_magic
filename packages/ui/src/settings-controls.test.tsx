// @vitest-environment happy-dom
// B-09: the Controls list is built from the real keymap, names the advisors like the main screen and hides debug keys.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { defaultSettings } from "client-sdk";
import { english } from "i18n";
import { afterEach, describe, expect, it } from "vitest";
import { ADVISOR_ACTIONS, ACTIONS, DEBUG_ACTIONS, DEFAULT_KEYS } from "./keymap";
import { SettingsView } from "./settings-screen";

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

async function controls(keymap: Record<string, string> = {}): Promise<HTMLElement> {
  const s = defaultSettings();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const props = { toggles: s.toggles, display: s.display, sound: s.sound, keymap, tab: "controls", locale: "en", onTab() {}, onToggle() {}, onDisplay() {}, onVolume() {}, onLocale() {}, onOk() {}, onReset() {} };
  await act(async () => {
    root.render(createElement(SettingsView, props as never));
  });
  return host;
}

describe("B-09 Settings, Controls", () => {
  it("lists every player action with its key and no debug shortcut", async () => {
    const host = await controls();
    const shown = Array.from(host.querySelectorAll<HTMLElement>("tr[data-action]")).map((r) => r.dataset.action);
    expect(shown.sort()).toEqual(ACTIONS.filter((a) => !DEBUG_ACTIONS.includes(a)).sort());
    expect(host.querySelector('[data-control-group="debug"]')).toBeNull();
    expect(host.textContent).not.toMatch(/debug/i);
  });
  it("names F1 to F9 like the main screen does", async () => {
    const host = await controls();
    ADVISOR_ACTIONS.forEach((id, i) => {
      const row = host.querySelector(`tr[data-action="${id}"]`)!;
      expect(row.textContent).toContain(english.t(`ui/keys/action/advisor-${i + 1}`));
      expect(row.textContent).toContain(DEFAULT_KEYS[id]);
    });
    expect(host.textContent).not.toContain("your wizard");
  });
  it("follows a changed key", async () => {
    const host = await controls({ nextTurn: "F12" });
    expect(host.querySelector('tr[data-action="nextTurn"]')!.textContent).toContain("F12");
  });
});
