// T-889 (SYS-02, SYS-05, LP-08): the reworked Settings screen. Every toggle has a one-line description,
// the volume sliders drive the audio engine and persist, "Reset to defaults" restores the SYS-05 defaults
// and the Controls section lists every hotkey grouped by screen.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, getByRole, waitFor, within } from "@testing-library/dom";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, RECORD_KEY, defaultSettings, settingsStore, type RecordBackend, type Settings } from "client-sdk";
import { english } from "i18n";
import { ACTIONS, DEFAULT_KEYS } from "ui";
import { SETTINGS_TABS, TOGGLE_DESCRIPTION_KEYS, VOLUME_FIELDS, mountSettings } from "ui";
import { AudioEngine, type AudioSettings, type ContextLike } from "../src/audio";
import { mountSettingsPage } from "../src/settings-page";

const map = new Map<string, unknown>();
const backend: RecordBackend = { get: async (k) => map.get(k), put: async (k, v) => void map.set(k, v) };
let host: HTMLElement;
let closed: number;

beforeEach(() => {
  map.clear();
  closed = 0;
  document.body.innerHTML = `<div id="settings" hidden></div>`;
  host = document.getElementById("settings")!;
});

const tab = (name: string): HTMLElement => getByRole(host, "tab", { name: english.t(`ui/settings/tab/${name}`) });
const box = (name: string): HTMLInputElement => getByRole(host, "checkbox", { name: new RegExp(`^${name}$`) }) as HTMLInputElement;
const slider = (name: string): HTMLInputElement => getByRole(host, "slider", { name: new RegExp(`^${name}$`) }) as HTMLInputElement;

/** Opens the screen and shows one section. */
async function opened(section: (typeof SETTINGS_TABS)[number] = "audio") {
  const page = mountSettingsPage(host, backend, () => (closed += 1));
  await page.ready;
  page.open();
  await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/audio") }));
  fireEvent.click(tab(section));
  return page;
}

describe("settings screen sections (T-889)", () => {
  it("has the six sections in order", async () => {
    await opened();
    expect(SETTINGS_TABS).toEqual(["audio", "messages", "combat", "display", "accessibility", "controls"]);
    const names = SETTINGS_TABS.map((t) => english.t(`ui/settings/tab/${t}`));
    expect(names).toEqual(["Audio", "Messages", "Combat", "Display", "Accessibility", "Controls"]);
  });

  it("shows one section at a time", async () => {
    await opened("audio");
    expect(host.querySelector("[data-section=audio]")).toBeTruthy();
    expect(host.querySelector("[data-section=messages]")).toBeNull();
    fireEvent.click(tab("controls"));
    await waitFor(() => expect(host.querySelector("[data-section=audio]")).toBeNull());
    expect(host.querySelector("[data-controls=hotkeys]")).toBeTruthy();
  });
});

describe("every toggle has a description (T-889)", () => {
  it("names a description key for every toggle", () => {
    const ids = Object.keys(TOGGLE_DESCRIPTION_KEYS);
    expect(ids.length).toBe(21);
    // A game rule that only New Game shows shares its text with that screen.
    for (const id of ids) {
      expect(TOGGLE_DESCRIPTION_KEYS[id as keyof typeof TOGGLE_DESCRIPTION_KEYS]).toMatch(/^ui\/(settings\/desc\/[a-z-]+|new-game\/rules\/[a-z-]+-hint)$/);
    }
  });

  it("renders a one-line description under every switch of every section", async () => {
    for (const section of ["audio", "messages", "combat", "display"] as const) {
      await opened(section);
      const switches = Array.from(host.querySelectorAll<HTMLInputElement>("input[type=checkbox]"));
      expect(switches.length).toBeGreaterThan(0);
      for (const input of switches) {
        const id = input.getAttribute("aria-describedby")!;
        const description = host.querySelector(`#${id}`);
        expect(description).toBeTruthy();
        const text = description!.textContent!.trim();
        expect(text.length).toBeGreaterThan(10);
        expect(text).not.toBe(input.parentElement!.textContent!.trim());
      }
    }
  });

  it("describes the accessibility fields too", async () => {
    await opened("accessibility");
    for (const field of ["scale", "text", "palette"]) {
      const described = host.querySelector(`[data-setting=${field}] .setting-desc`);
      expect(described).toBeTruthy();
      expect(described!.textContent!.trim().length).toBeGreaterThan(10);
    }
  });
});

describe("volume sliders (T-889)", () => {
  it("offers master, effects and music in the Audio section", async () => {
    await opened("audio");
    expect(VOLUME_FIELDS).toEqual(["master", "effects", "music"]);
    for (const field of VOLUME_FIELDS) {
      const row = host.querySelector(`[data-setting=volume-${field}]`);
      expect(row).toBeTruthy();
      expect(row!.querySelector(".setting-desc")!.textContent!.trim().length).toBeGreaterThan(10);
    }
    expect(slider(english.t("ui/settings/volume/master")).value).toBe("100");
  });

  it("drives the sfx-bus and the music gains and persists through OK", async () => {
    const gains: Array<{ value: number }> = [];
    const ctx: ContextLike = {
      state: "running",
      destination: {},
      currentTime: 0,
      createOscillator: () => ({ type: "sine", frequency: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined }, onended: null, connect: () => undefined, disconnect: () => undefined, start() {}, stop() {} }),
      createGain: () => {
        const g = { gain: { value: 1, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined }, connect: () => undefined, disconnect: () => undefined };
        gains.push(g.gain);
        return g;
      },
      resume: async () => undefined,
    };
    const engine = new AudioEngine(() => ctx);
    // The engine follows the session live, as the page does with the real engine.
    const page = mountSettingsPage(host, backend, () => (closed += 1));
    await page.ready;
    page.subscribe((s) => engine.setSettings(s as AudioSettings));
    page.open();
    await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/audio") }));
    fireEvent.click(tab("audio"));
    // A drag of the master slider is heard at once, before OK.
    fireEvent.change(slider(english.t("ui/settings/volume/master")), { target: { value: "40" } });
    fireEvent.change(slider(english.t("ui/settings/volume/effects")), { target: { value: "50" } });
    fireEvent.change(slider(english.t("ui/settings/volume/music")), { target: { value: "25" } });
    engine.unlock();
    // Music toggles start off by default, so music channels are muted until enabled.
    expect(gains[0]!.value).toBe(0.4);
    expect(gains[1]!.value).toBe(0.5);
    expect(gains[2]!.value).toBe(0);
    expect(gains[3]!.value).toBe(0);
    fireEvent.click(box(english.t("ui/settings/toggle/background-music")));
    fireEvent.click(box(english.t("ui/settings/toggle/event-music")));
    // The master gain is first, then the effects, background and event channels.
    expect(gains[0]!.value).toBe(0.4);
    expect(gains[1]!.value).toBe(0.5);
    expect(gains[2]!.value).toBe(0.25);
    expect(gains[3]!.value).toBe(0.25);
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/ok") }));
    await waitFor(() => expect(closed).toBe(1));
    const store = settingsStore(backend);
    const stored = await store.load();
    expect(stored.sound).toEqual({ master: 40, effects: 50, music: 25 });
    // The record survives a reload: the sliders come back where they were.
    const again = await store.load();
    expect(again.sound.master).toBe(40);
    expect(again.sound.effects).toBe(50);
    expect(again.sound.music).toBe(25);
  });

  it("keeps the core sound toggles beside the sliders", async () => {
    await opened("audio");
    for (const name of ["sound-effects", "background-music", "event-music"]) {
      expect(box(english.t(`ui/settings/toggle/${name}`))).toBeTruthy();
    }
  });
});

describe("reset to defaults (T-889, SYS-05)", () => {
  it("asks first, then restores the SYS-05 defaults", async () => {
    const page = await opened("messages");
    fireEvent.click(box(english.t("ui/settings/toggle/overland-spell-events")));
    expect(page.current().toggles.overland_spell_events).toBe(false);
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/reset") }));
    // Nothing changes until the confirmation is answered.
    expect(box(english.t("ui/settings/toggle/overland-spell-events")).checked).toBe(false);
    const confirm = await waitFor(() => getByRole(host, "button", { name: english.t("ui/confirm/yes") }));
    fireEvent.click(confirm);
    await waitFor(() => expect(box(english.t("ui/settings/toggle/overland-spell-events")).checked).toBe(true));
    const now = page.current();
    expect(now.toggles).toEqual(defaultSettings().toggles);
    expect(now.sound).toEqual(defaultSettings().sound);
    expect(now.display).toEqual(defaultSettings().display);
    expect(now.toggles.strategic_combat_only).toBe(false);
    expect(host.textContent).toContain(english.t("ui/settings/reset-done"));
  });

  it("cancelling the confirmation changes nothing", async () => {
    const page = await opened("messages");
    fireEvent.click(box(english.t("ui/settings/toggle/overland-spell-events")));
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/reset") }));
    const no = await waitFor(() => getByRole(host, "button", { name: english.t("ui/confirm/no") }));
    fireEvent.click(no);
    expect(box(english.t("ui/settings/toggle/overland-spell-events")).checked).toBe(false);
    expect(page.current().toggles.overland_spell_events).toBe(false);
  });

  it("the defaults are the SYS-05 ones (with music off by default)", () => {
    expect(DEFAULT_SETTINGS.toggles.strategic_combat_only).toBe(false);
    expect(DEFAULT_SETTINGS.toggles.background_music).toBe(false);
    expect(DEFAULT_SETTINGS.toggles.event_music).toBe(false);
    expect(Object.values(DEFAULT_SETTINGS.toggles).filter((on) => on).length).toBe(18);
    expect(DEFAULT_SETTINGS.sound).toEqual({ master: 100, effects: 100, music: 100 });
  });
});

describe("controls section (T-889)", () => {
  it("lists every hotkey grouped by screen", async () => {
    await opened("controls");
    const list = host.querySelector("[data-controls=hotkeys]")!;
    const groups = Array.from(list.querySelectorAll("[data-control-group]"));
    expect(groups.map((g) => g.getAttribute("data-control-group"))).toEqual(["map", "units", "spells", "advisors", "game"]);
    const listed = Array.from(list.querySelectorAll("[data-action]")).map((li) => li.getAttribute("data-action"));
    expect(listed.length).toBeGreaterThan(20);
    expect(new Set(listed).size).toBe(listed.length);
    for (const action of ACTIONS.filter((a) => !a.startsWith("debug"))) expect(listed).toContain(action);
    expect(listed.some((a) => a!.startsWith("debug"))).toBe(false);
    // Each row shows the key it is bound to and a rebind button.
    const first = list.querySelector("[data-action]")!;
    expect(first.querySelector("kbd")!.textContent!.length).toBeGreaterThan(0);
    expect(first.querySelector("button")!.textContent).toBe(english.t("ui/settings/controls/rebind"));
  });

  it("shows a binding the player changed", async () => {
    const settings: Settings = { ...defaultSettings(), keymap: { nextTurn: "F9" } };
    await backend.put(RECORD_KEY, settings);
    const page = mountSettingsPage(host, backend, () => (closed += 1));
    await page.ready;
    page.open();
    await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/controls") }));
    fireEvent.click(tab("controls"));
    const row = await waitFor(() => {
      const found = host.querySelector("[data-action=nextTurn]");
      expect(found?.querySelector("kbd")?.textContent).toBe("F9");
      return found;
    });
    expect(row!.querySelector("kbd")!.textContent).toBe("F9");
  });

  it("the default bindings are the ones keymap.json holds", () => {
    expect(DEFAULT_KEYS.nextTurn).toBe("Enter");
    expect(DEFAULT_KEYS.save).toBe("F10");
  });

  it("supports live key rebinding, Escape to cancel capture without closing, OK to persist, and Reset keys (T-913)", async () => {
    const page = await opened("controls");
    const nextTurnRow = host.querySelector("[data-action=nextTurn]")!;
    const rebindBtn = nextTurnRow.querySelector("button")!;
    expect(rebindBtn.disabled).toBe(false);
    expect(nextTurnRow.querySelector("kbd")!.textContent).toBe("Enter");

    // Clicking Rebind enters capture mode; Escape cancels capture without closing Settings
    fireEvent.click(rebindBtn);
    await waitFor(() => expect(rebindBtn.textContent).toBe(english.t("ui/settings/controls/press-key")));
    fireEvent.keyDown(window, { key: "Escape", bubbles: true, cancelable: true });
    await waitFor(() => expect(rebindBtn.textContent).toBe(english.t("ui/settings/controls/rebind")));
    expect(closed).toBe(0);

    // Rebind nextTurn to k -> keycap updates to K and live page state updates immediately
    fireEvent.click(rebindBtn);
    await waitFor(() => expect(rebindBtn.textContent).toBe(english.t("ui/settings/controls/press-key")));
    fireEvent.keyDown(window, { key: "k", bubbles: true, cancelable: true });
    await waitFor(() => expect(host.querySelector("[data-action=nextTurn] kbd")?.textContent).toBe("K"));
    await waitFor(() => expect(page.current().keymap.nextTurn).toBe("k"));

    // Reset keys restores default Enter
    fireEvent.click(host.querySelector("[data-reset=keys]")!);
    await waitFor(() => expect(host.querySelector("[data-action=nextTurn] kbd")?.textContent).toBe("Enter"));
    await waitFor(() => expect(page.current().keymap).toEqual({}));

    // Rebind again and save with OK -> persists to store
    fireEvent.click(host.querySelector("[data-action=nextTurn] button")!);
    await waitFor(() => expect(host.querySelector("[data-action=nextTurn] button")?.textContent).toBe(english.t("ui/settings/controls/press-key")));
    fireEvent.keyDown(window, { key: "k", bubbles: true, cancelable: true });
    await waitFor(() => expect(host.querySelector("[data-action=nextTurn] kbd")?.textContent).toBe("K"));
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/ok") }));
    await waitFor(() => expect(closed).toBe(1));
    const stored = await settingsStore(backend).load();
    expect(stored.keymap.nextTurn).toBe("k");
  });
});

describe("the screen applies and writes (T-889)", () => {
  it("OK writes the record with the volumes and the toggles", async () => {
    const page = await opened("audio");
    fireEvent.change(slider(english.t("ui/settings/volume/music")), { target: { value: "0" } });
    fireEvent.click(box(english.t("ui/settings/toggle/event-music")));
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/ok") }));
    await waitFor(() => expect(closed).toBe(1));
    const stored = await settingsStore(backend).load();
    expect(stored.sound.music).toBe(0);
    expect(stored.toggles.event_music).toBe(true);
  });
});

describe("the shared panel frame (T-873a)", () => {
  it("renders in a medium Panel whose header close cancels without saving and footer holds OK only", async () => {
    await opened("audio");
    const panel = host.querySelector<HTMLElement>("[data-panel]")!;
    expect(panel).toBeTruthy();
    expect(panel.getAttribute("data-panel-size")).toBe("m");
    expect(panel.classList.contains("panel-skin-settings")).toBe(true);
    expect(panel.querySelector(".panel-body")).toBeTruthy();
    const footer = panel.querySelector(".panel-footer")!;
    // UX-22: Reset to defaults is no longer beside OK.
    expect(within(footer as HTMLElement).queryByRole("button", { name: english.t("ui/settings/reset") })).toBeNull();
    expect(getByRole(panel as HTMLElement, "button", { name: english.t("ui/settings/reset") })).toBeTruthy();
    expect(getByRole(footer as HTMLElement, "button", { name: english.t("ui/settings/ok") })).toBeTruthy();

    fireEvent.change(slider(english.t("ui/settings/volume/music")), { target: { value: "0" } });
    const closeBtn = panel.querySelector<HTMLButtonElement>(".panel-header .panel-close")!;
    expect(closeBtn).toBeTruthy();
    fireEvent.click(closeBtn);
    await waitFor(() => expect(closed).toBe(1));
    const stored = await settingsStore(backend).load();
    expect(stored.sound.music).toBe(100);
  });

  it("keeps a fixed dialog width and height across tabs with scrolling inside .panel-body ()", async () => {
    const css = readFileSync(resolve(__dirname, "../src/ui.css"), "utf8");
    const settingsRule = css.match(/\.panel-skin-settings\s*\{([^}]*)\}/);
    expect(settingsRule).toBeTruthy();
    expect(settingsRule![1]).toMatch(/width:\s*min\(/);
    expect(settingsRule![1]).toMatch(/height:\s*min\(/);
    expect(settingsRule![1]).not.toMatch(/height:\s*fit-content/);

    const bodyRule = css.match(/\.panel-skin-settings\s+\.panel-body\s*\{([^}]*)\}/);
    expect(bodyRule).toBeTruthy();
    expect(bodyRule![1]).toMatch(/overflow-y:\s*auto/);
    expect(bodyRule![1]).toMatch(/scrollbar-gutter:\s*stable/);

    await opened("audio");
    const panel = host.querySelector<HTMLElement>("[data-panel]")!;
    for (const section of SETTINGS_TABS) {
      fireEvent.click(tab(section));
      expect(panel.classList.contains("panel-skin-settings")).toBe(true);
      expect(panel.querySelector(".panel-body")).toBeTruthy();
    }
  });
});