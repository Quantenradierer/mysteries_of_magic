// The guided new-game flow's state machine (T-877): step order, Back keeps choices, the summary lists
// every choice, and the map-size presets. Pure unit tests, no React.
import { describe, expect, it } from "vitest";
import { GameMode, defaultOptions, type NewGameLists } from "./new-game";
import {
  MAP_PRESETS,
  SETUP_STEP_TOKENS,
  back,
  canStart,
  goTo,
  initialGuided,
  mapLimits,
  mapPresetFor,
  next,
  setOptions,
  setSetup,
  setWizard,
  stepIndex,
  summaryRows,
  type GuidedState,
} from "./guided-setup";

const lists: NewGameLists = {
  difficulties: [
    { id: "core:difficulty/intro", nameKey: "core/difficulty/intro", gold: 125 },
    { id: "core:difficulty/normal", nameKey: "core/difficulty/normal", gold: 75 },
  ],
  lands: [
    { id: "core:land/small", nameKey: "core/land/small", pct: 15 },
    { id: "core:land/medium", nameKey: "core/land/medium", pct: 20 },
  ],
  magics: [
    { id: "core:magic/weak", nameKey: "core/magic/weak", pct: 50 },
    { id: "core:magic/powerful", nameKey: "core/magic/powerful", pct: 150 },
  ],
  wizards: { min: 2, max: 14 },
  map: { maxWidth: 240, maxHeight: 160, defaultWidth: 60, defaultHeight: 40 },
};

const names = {
  mode: "Single player",
  difficulty: "Normal",
  land: "Medium",
  magic: "Powerful",
  wizard: "Corvus",
  race: "Mantids",
  banner: "Red",
};

describe("the guided new-game flow (T-877)", () => {
  it("walks the four steps in order and stops at the ends", () => {
    let s = initialGuided(defaultOptions(lists));
    expect(s.step).toBe(SETUP_STEP_TOKENS[0]);
    s = next(s);
    expect(s.step).toBe(SETUP_STEP_TOKENS[1]);
    s = next(s);
    expect(s.step).toBe(SETUP_STEP_TOKENS[2]);
    s = next(s);
    expect(s.step).toBe(SETUP_STEP_TOKENS[3]);
    // The last step has no next.
    expect(next(s).step).toBe(SETUP_STEP_TOKENS[3]);
    // Back from the first step stays put.
    expect(back(initialGuided(defaultOptions(lists))).step).toBe(SETUP_STEP_TOKENS[0]);
  });

  it("keeps every choice when going back", () => {
    let s = initialGuided(defaultOptions(lists));
    s = setOptions(s, { ...s.options, wizards: 6, width: 120, height: 80 });
    s = setWizard(s, { kind: "premade", id: "core:wizard/lyra" });
    s = setSetup(s, { spells: { "core:realm/chaos": ["core:spell/fireball"] }, race: "core:race/mantids", banner: "core:banner/red" });
    expect(s.step).toBe(SETUP_STEP_TOKENS[3]);
    // Back to the world step: the options are still there.
    s = back(s);
    s = back(s);
    expect(s.step).toBe(SETUP_STEP_TOKENS[1]);
    expect(s.options.wizards).toBe(6);
    expect(s.options.width).toBe(120);
    expect(s.wizard).toEqual({ kind: "premade", id: "core:wizard/lyra" });
    expect(s.setup?.race).toBe("core:race/mantids");
  });

  it("cannot start until the wizard and the setup choices are made", () => {
    let s = initialGuided(defaultOptions(lists));
    expect(canStart(s)).toBe(false);
    s = setWizard(s, { kind: "premade", id: "core:wizard/lyra" });
    expect(canStart(s)).toBe(false);
    s = setSetup(s, { spells: {}, race: "core:race/mantids", banner: "core:banner/red" });
    expect(canStart(s)).toBe(true);
  });

  it("lists every choice in the summary, each with the step its edit link opens", () => {
    let s = initialGuided(defaultOptions(lists));
    s = setOptions(s, { ...s.options, wizards: 5, width: 240, height: 160 });
    s = setWizard(s, { kind: "premade", id: "core:wizard/lyra" });
    s = setSetup(s, { spells: {}, race: "core:race/mantids", banner: "core:banner/red" });
    const rows = summaryRows(s, names);
    expect(rows.map((r) => r.key)).toEqual([
      "ui/new-game/summary/mode",
      "ui/new-game/summary/difficulty",
      "ui/new-game/summary/wizards",
      "ui/new-game/summary/land",
      "ui/new-game/summary/magic",
      "ui/new-game/summary/map",
      "ui/new-game/summary/wizard",
      "ui/new-game/summary/race",
      "ui/new-game/summary/banner",
    ]);
    expect(rows.find((r) => r.key === "ui/new-game/summary/wizards")?.value).toBe("4");
    expect(rows.find((r) => r.key === "ui/new-game/summary/map")?.value).toBe("240 × 160");
    expect(rows.find((r) => r.key === "ui/new-game/summary/wizard")?.value).toBe("Corvus");
    expect(rows.find((r) => r.key === "ui/new-game/summary/race")?.edit).toBe(SETUP_STEP_TOKENS[2]);
    expect(rows.find((r) => r.key === "ui/new-game/summary/mode")?.edit).toBe(SETUP_STEP_TOKENS[0]);
  });

  it("jumps to a step from the summary's edit links", () => {
    const s = initialGuided(defaultOptions(lists));
    expect(goTo(s, SETUP_STEP_TOKENS[1]).step).toBe(SETUP_STEP_TOKENS[1]);
    expect(stepIndex(SETUP_STEP_TOKENS[3])).toBe(3);
  });

  it("sets the width and height from the map-size presets, and Custom shows the boxes", () => {
    // Core 60x40, Large, Huge.
    expect(MAP_PRESETS[0]).toEqual({ width: 60, height: 40 });
    expect(MAP_PRESETS).toHaveLength(3);
    for (const p of MAP_PRESETS) expect(mapPresetFor(p.width, p.height)).toBeGreaterThanOrEqual(0);
    // A size no preset matches is Custom.
    expect(mapPresetFor(100, 100)).toBe(-1);
    // The custom boxes keep the NFR-01 limits.
    expect(mapLimits(lists)).toEqual({ maxWidth: 240, maxHeight: 160 });
  });

  it("starts from the summary with the recorded options", () => {
    let s: GuidedState = initialGuided(defaultOptions(lists));
    s = setOptions(s, { ...s.options, mode: GameMode.Single, wizards: 4 });
    s = setWizard(s, { kind: "premade", id: "core:wizard/lyra" });
    s = setSetup(s, { spells: {}, race: "core:race/mantids", banner: "core:banner/red" });
    expect(s.step).toBe(SETUP_STEP_TOKENS[3]);
    expect(canStart(s)).toBe(true);
    expect(s.options.wizards).toBe(4);
  });
});