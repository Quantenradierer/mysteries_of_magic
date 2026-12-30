// Vitest: the MAGIC.SET record (T-115, AT-SYS-03).
import { describe, expect, it } from "vitest";
import { defaultSettings, normalizeSettings, ruleOptionCommands, settingsStore, toggleGroups, type RecordBackend } from "./settings";

function memory(): RecordBackend & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return { map, get: async (k) => map.get(k), put: async (k, v) => void map.set(k, structuredClone(v)) };
}

describe("settings", () => {
  it("AT-SYS-03: with no stored settings the 20 toggles are on except Strategic Combat Only and music toggles", async () => {
    const s = await settingsStore(memory()).load();
    const ids = Object.keys(s.toggles);
    expect(ids).toHaveLength(21);
    expect(toggleGroups.map((g) => g.toggles.length)).toEqual([3, 7, 3, 7]);
    const offByDefault = new Set(["strategic_combat_only", "background_music", "event_music"]);
    for (const id of ids) expect(s.toggles[id as keyof typeof s.toggles]).toBe(!offByDefault.has(id));
    expect(s.newGame).toEqual({ intro: true, difficulty: "core:difficulty/normal", opponents: 4, magic: "normal", land: "medium" });
  });

  it("saves and reloads, and keeps fields it does not know", async () => {
    const backend = memory();
    backend.map.set("MAGIC.SET", { hallOfFame: [1] });
    const store = settingsStore(backend);
    const s = defaultSettings();
    s.toggles.sound_effects = false;
    s.newGame.opponents = 2;
    await store.save(s);
    expect((await store.load()).toggles.sound_effects).toBe(false);
    expect((await store.load()).newGame.opponents).toBe(2);
    expect((backend.map.get("MAGIC.SET") as { hallOfFame: unknown }).hallOfFame).toEqual([1]);
  });

  it("keeps the key bindings (UI-04, T-106a) through a save and a load, and drops damaged ones", async () => {
    const store = settingsStore(memory());
    const s = defaultSettings();
    expect(s.keymap).toEqual({});
    s.keymap = { nextTurn: "t" };
    await store.save(s);
    expect((await store.load()).keymap).toEqual({ nextTurn: "t" });
    expect(normalizeSettings({ keymap: { wait: 5, done: "", patrol: "x" } }).keymap).toEqual({ patrol: "x" });
    expect(normalizeSettings({ keymap: "bad" }).keymap).toEqual({});
  });

  it("repairs a damaged record from the defaults", () => {
    const s = normalizeSettings({ toggles: { sound_effects: "x", event_music: false }, newGame: { opponents: 1.5 }, sound: { music: 500 } });
    expect(s.toggles.sound_effects).toBe(true);
    expect(s.toggles.event_music).toBe(false);
    expect(s.newGame.opponents).toBe(4);
    expect(s.sound.music).toBe(100);
  });

  it("sends the rule toggles through SetOption", () => {
    const s = defaultSettings();
    s.toggles.raze_city = false;
    s.toggles.strategic_combat_only = true;
    expect(ruleOptionCommands(s, 3)).toEqual([
      { t: "SetOption", wizard: 3, option: "core:option/raze-city", value: { Bool: false } },
      { t: "SetOption", wizard: 3, option: "core:option/strategic-combat-only", value: { Bool: true } },
    ]);
  });

  it("persists deduplicated favouriteSpells and ignores damaged entries (T-886)", async () => {
    const store = settingsStore(memory());
    const s = defaultSettings();
    s.favouriteSpells = ["core:spell/bless", "core:spell/fireball"];
    await store.save(s);
    expect((await store.load()).favouriteSpells).toEqual(["core:spell/bless", "core:spell/fireball"]);
    expect(normalizeSettings({ favouriteSpells: ["core:spell/bless", "", 42, "core:spell/bless"] }).favouriteSpells).toEqual([
      "core:spell/bless",
    ]);
  });
});
