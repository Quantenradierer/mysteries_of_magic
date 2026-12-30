// The guided new-game flow (T-877): a stepper over World, Wizard, Spells/race/banner and Summary.
// Pure state: no React, no core. The page owns the mount; this module owns the step order, what Back
// keeps, and what the summary lists. Step and preset ids are protocol tokens (the string lint).

import { GameMode, type NewGameLists, type NewGameOptions } from "./new-game";
import type { WizardChoice } from "./wizard-creation";
import type { SetupChoice } from "./setup-choices";

/** The step ids, in order (protocol tokens). */
export const SETUP_STEP_TOKENS = ["world", "wizard", "spells", "summary"] as const;
export type SetupStepId = (typeof SETUP_STEP_TOKENS)[number];

/** The catalogue key of a step's name. */
export const SETUP_STEP_KEYS: Record<SetupStepId, string> = {
  world: "ui/new-game/step/world",
  wizard: "ui/new-game/step/wizard",
  spells: "ui/new-game/step/spells",
  summary: "ui/new-game/step/summary",
};

/** The step index of a step id. */
export function stepIndex(step: SetupStepId): number {
  return SETUP_STEP_TOKENS.indexOf(step);
}

/** The whole guided state: the step shown plus every choice made so far. */
export interface GuidedState {
  step: SetupStepId;
  options: NewGameOptions;
  wizard?: WizardChoice;
  setup?: SetupChoice;
}

/** The initial state: the world step with the preselected options. */
export function initialGuided(options: NewGameOptions): GuidedState {
  return { step: SETUP_STEP_TOKENS[0]!, options };
}

/** Moves to the next step; the last step has no next. */
export function next(state: GuidedState): GuidedState {
  const i = stepIndex(state.step);
  if (i < 0 || i >= SETUP_STEP_TOKENS.length - 1) return state;
  return { ...state, step: SETUP_STEP_TOKENS[i + 1]! };
}

/** Moves to the previous step, keeping every choice made so far. */
export function back(state: GuidedState): GuidedState {
  const i = stepIndex(state.step);
  if (i <= 0) return state;
  return { ...state, step: SETUP_STEP_TOKENS[i - 1]! };
}

/** Jumps straight to a step (the summary's edit links). */
export function goTo(state: GuidedState, step: SetupStepId): GuidedState {
  return { ...state, step };
}

/** Records the world options and stays on the world step. */
export function setOptions(state: GuidedState, options: NewGameOptions): GuidedState {
  return { ...state, options };
}

/** Records the wizard choice and moves on to the spells step. */
export function setWizard(state: GuidedState, wizard: WizardChoice): GuidedState {
  return { ...state, wizard, step: SETUP_STEP_TOKENS[2]! };
}

/** Records the spells, race and banner choice and moves on to the summary. */
export function setSetup(state: GuidedState, setup: SetupChoice): GuidedState {
  return { ...state, setup, step: SETUP_STEP_TOKENS[3]! };
}

/** Whether the wizard step is complete (a wizard was chosen). */
export function wizardDone(state: GuidedState): boolean {
  return state.wizard !== undefined;
}

/** Whether the spells step is complete (spells, race and banner were chosen). */
export function setupDone(state: GuidedState): boolean {
  return state.setup !== undefined;
}

/** Whether the game can start: the wizard and the setup choices are both made. */
export function canStart(state: GuidedState): boolean {
  return wizardDone(state) && setupDone(state);
}

/** One row of the summary: a label key, the chosen value, and the step its edit link opens. */
export interface SummaryRow {
  key: string;
  value: string;
  edit: SetupStepId;
}

/** The summary rows: every world choice, the wizard, and the spells/race/banner, each with its edit step. */
/** The opponent count the screens show: rivals besides you, all wizards when the AIs play alone, the AI seats in hotseat. */
export function opponentCount(options: GuidedState["options"]): number {
  if (options.mode === GameMode.AiVsAi) return options.wizards;
  if (options.mode === GameMode.Hotseat) return options.autoSeats.length;
  return options.wizards - 1;
}

export function summaryRows(
  state: GuidedState,
  names: {
    mode: string;
    difficulty: string;
    land: string;
    magic: string;
    wizard: string;
    race: string;
    banner: string;
  },
): SummaryRow[] {
  const { options } = state;
  const world = SETUP_STEP_TOKENS[0]!;
  const wizardStep = SETUP_STEP_TOKENS[1]!;
  const spells = SETUP_STEP_TOKENS[2]!;
  return [
    { key: "ui/new-game/summary/mode", value: names.mode, edit: world },
    { key: "ui/new-game/summary/difficulty", value: names.difficulty, edit: world },
    { key: "ui/new-game/summary/wizards", value: String(opponentCount(options)), edit: world },
    { key: "ui/new-game/summary/land", value: names.land, edit: world },
    { key: "ui/new-game/summary/magic", value: names.magic, edit: world },
    { key: "ui/new-game/summary/map", value: `${options.width} × ${options.height}`, edit: world },
    { key: "ui/new-game/summary/wizard", value: names.wizard, edit: wizardStep },
    { key: "ui/new-game/summary/race", value: names.race, edit: spells },
    { key: "ui/new-game/summary/banner", value: names.banner, edit: spells },
  ];
}

/** The map-size presets (T-877): Core 60x40, Large, Huge. Custom shows the boxes. */
export const MAP_PRESETS: { width: number; height: number }[] = [
  { width: 60, height: 40 },
  { width: 120, height: 80 },
  { width: 240, height: 160 },
];

/** The catalogue key of a preset's label. */
export const MAP_PRESET_KEYS = [
  "ui/new-game/map-preset/core",
  "ui/new-game/map-preset/large",
  "ui/new-game/map-preset/huge",
];

/** The index of the preset matching a width/height pair, or -1 when neither preset matches (custom). */
export function mapPresetFor(width: number, height: number): number {
  return MAP_PRESETS.findIndex((p) => p.width === width && p.height === height);
}

/** The NFR-01 limits for the custom map boxes. */
export function mapLimits(lists: NewGameLists): { maxWidth: number; maxHeight: number } {
  return { maxWidth: lists.map.maxWidth, maxHeight: lists.map.maxHeight };
}