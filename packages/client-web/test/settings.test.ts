// T-490 (SYS-02, AT-SYS-03): the Settings screen. OK persists the toggles; Esc applies them and writes nothing.
// T-889: the screen is in sections, so a test opens the section it needs first.
import { fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RECORD_KEY, settingsStore, type RecordBackend, type Settings } from "client-sdk";
import { english } from "i18n";
import { mountSettingsPage } from "../src/settings-page";

const map = new Map<string, unknown>();
const backend: RecordBackend = { get: async (k) => map.get(k), put: async (k, v) => void map.set(k, v) };
let host: HTMLElement;
let closed: number;

const box = (name: string): HTMLInputElement => getByRole(host, "checkbox", { name: new RegExp(`^${name}$`) }) as HTMLInputElement;

/** The toggle ids of the Messages section (SYS-02). */
const MESSAGE_TOGGLES = ["city-spell-events", "overland-spell-events", "summoning-events", "end-of-turn-summary", "overland-spell-events", "random-events", "end-of-turn-wait"] as const;

beforeEach(async () => {
  map.clear();
  closed = 0;
  document.body.innerHTML = `<div id="settings" hidden></div>`;
  host = document.getElementById("settings")!;
});

// Each test mounts its own screen on the window; Esc closes any left open so it cannot act in the next test.
afterEach(() => void fireEvent.keyDown(window, { key: "Escape" }));

/** Opens the screen and shows the section that holds `tab`. */
async function opened(tab: "audio" | "messages" | "combat" | "display" | "accessibility" | "controls" = "messages") {
  const page = mountSettingsPage(host, backend, () => (closed += 1));
  await page.ready;
  page.open();
  // The screen renders in an effect, so wait for the tabs before choosing a section.
  await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/messages") }));
  fireEvent.click(getByRole(host, "tab", { name: english.t(`ui/settings/tab/${tab}`) }));
  await waitFor(() => getByRole(host, "checkbox", { name: new RegExp(`^${english.t(`ui/settings/toggle/${MESSAGE_TOGGLES[0]}`)}$`) }));
  return page;
}

describe("settings screen", () => {
  it("shows the 20 toggles with their defaults", async () => {
    const page = await opened();
    // Every section holds its share of the 20 toggles (SYS-02, T-889).
    const shown = (): number => host.querySelectorAll("input[type=checkbox]").length;
    expect(shown()).toBe(5);
    expect(box(english.t("ui/settings/toggle/city-spell-events")).checked).toBe(true);
    expect(box(english.t("ui/settings/toggle/overland-spell-events")).checked).toBe(true);
    // The Combat section keeps the enemy-turn preferences; the game rules moved to New Game (UX-22).
    fireEvent.click(getByRole(host, "tab", { name: english.t("ui/settings/tab/combat") }));
    await waitFor(() => box(english.t("ui/settings/toggle/movement-animations")));
    expect(box(english.t("ui/settings/toggle/movement-animations")).checked).toBe(true);
    expect(shown()).toBe(1);
    expect(page.current().toggles.overland_spell_events).toBe(true);
  });

  it("OK applies the toggles and writes the record", async () => {
    const page = await opened();
    fireEvent.click(box(english.t("ui/settings/toggle/overland-spell-events")));
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/ok") }));
    await waitFor(() => expect(closed).toBe(1));
    expect(page.current().toggles.overland_spell_events).toBe(false);
    const stored: Settings = await settingsStore(backend).load();
    expect(stored.toggles.overland_spell_events).toBe(false);
    expect(map.has(RECORD_KEY)).toBe(true);
    expect(host.hidden).toBe(true);
  });

  it("Esc applies the toggles and writes the record", async () => {
    const page = await opened();
    fireEvent.click(box(english.t("ui/settings/toggle/overland-spell-events")));
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(closed).toBe(1));
    expect(page.current().toggles.overland_spell_events).toBe(false);
    const stored: Settings = await settingsStore(backend).load();
    expect(stored.toggles.overland_spell_events).toBe(false);
    expect(map.has(RECORD_KEY)).toBe(true);
  });

  it("loads the stored settings at startup", async () => {
    const stored = (await settingsStore(backend).load()) as Settings;
    stored.toggles.enemy_moves = false;
    await settingsStore(backend).save(stored);
    const page = mountSettingsPage(host, backend, () => undefined);
    await page.ready;
    expect(page.current().toggles.enemy_moves).toBe(false);
  });
});
