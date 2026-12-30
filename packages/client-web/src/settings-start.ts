// The Settings record and the start path (T-500, SYS-02): the stored last new-game options seed the
// new-game screen, the options chosen at start are saved back, and the stored rule toggles go to the
// core as `SetOption` for the human's wizard. Pure apart from the core calls.
import { ruleOptionCommands, type CoreClient, type NewGameOptions as StoredNewGame, type Settings } from "client-sdk";
import { DEFAULT_RULES, clampInt, type GameRules, type NewGameLists, type NewGameOptions } from "ui";
import { english } from "i18n";
import { landId, landToken, magicId, magicToken } from "./new-game-lists";

/** The new-game screen's options from the stored last options; a value the lists lack is left out. */
export function seedFromSettings(s: StoredNewGame, lists: NewGameLists): Partial<NewGameOptions> {
  const out: Partial<NewGameOptions> = {
    wizards: clampInt(s.opponents + 1, lists.wizards.min, lists.wizards.max),
  };
  if (lists.difficulties.some((d) => d.id === s.difficulty)) out.difficulty = s.difficulty;
  const land = landId(s.land);
  if (land && lists.lands.some((c) => c.id === land)) out.land = land;
  const magic = magicId(s.magic);
  if (magic && lists.magics.some((c) => c.id === magic)) out.magic = magic;
  return out;
}

/** The stored last options after a start: the screen's choices, in the record's tokens. */
export function storedFromOptions(o: NewGameOptions, previous: StoredNewGame): StoredNewGame {
  return {
    intro: previous.intro,
    difficulty: o.difficulty,
    opponents: o.wizards - 1,
    land: landToken(o.land) ?? previous.land,
    magic: magicToken(o.magic) ?? previous.magic,
  };
}

/** The game rules the New Game screen shows: the stored rule toggles (a stored toggle that is off stays off). */
export function rulesFromSettings(settings: Settings): GameRules {
  const t = settings.toggles;
  return {
    raze: t.raze_city ?? DEFAULT_RULES.raze,
    randomEvents: t.random_events ?? DEFAULT_RULES.randomEvents,
    strategic: t.strategic_combat_only ?? DEFAULT_RULES.strategic,
    fogOfWar: t.fog_of_war ?? DEFAULT_RULES.fogOfWar,
  };
}

/** The settings with the rule toggles replaced by the rules chosen for this game (UX-22). */
export function applyRules(settings: Settings, options: Pick<NewGameOptions, "rules">): Settings {
  const rules = options.rules ?? rulesFromSettings(settings);
  return {
    ...settings,
    toggles: {
      ...settings.toggles,
      raze_city: rules.raze,
      random_events: rules.randomEvents,
      strategic_combat_only: rules.strategic,
      fog_of_war: rules.fogOfWar,
    },
  };
}

/** The start request with the Settings' random-events and fog-of-war toggles: off is sent, on is left to the default (T-854). */
export function withSettings<T extends { random_events?: boolean; fog_of_war?: boolean }>(request: T, settings: Settings): T {
  let out = request;
  if (settings.toggles.random_events === false) out = { ...out, random_events: false };
  if (settings.toggles.fog_of_war === false) out = { ...out, fog_of_war: false };
  return out;
}

/**
 * Sends the stored rule toggles as `SetOption` for the wizard of `seat` (the human's). A refused
 * command throws: the game would otherwise run with the wrong rules.
 */
export async function sendRuleOptions(core: Pick<CoreClient, "seatSummary" | "submit">, settings: Settings, seat: number): Promise<void> {
  const { wizard } = await core.seatSummary(seat);
  if (wizard === undefined || wizard === null) throw new Error(english.t("ui/game/error/no-wizard"));
  for (const cmd of ruleOptionCommands(settings, wizard)) {
    const reply = await core.submit(seat, cmd);
    if (reply.t !== "Ok") throw new Error(english.t("ui/game/error/rule-refused", { reply: JSON.stringify(reply) }));
  }
}
