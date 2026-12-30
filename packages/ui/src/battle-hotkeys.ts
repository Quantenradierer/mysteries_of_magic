// The combat screen's hotkeys (design docs Combat and Spellbook (combat)): Spell, Wait, Done, Flee, Auto.
import data from "./battle-hotkeys.json";

export const HOTKEYS = data as { cast: string; wait: string; done: string; endTurn: string; flee: string; auto: string; next: string; unit: string; explain: string; skip: string; esc: string; autoStatus: string; sides: string[] };
