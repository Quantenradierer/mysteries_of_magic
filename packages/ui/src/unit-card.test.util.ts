// Test helper: a unit's numbers as the core sends them, with what a test wants to change.
import type { UnitCard } from "client-sdk";

export function unitCard(over: Partial<UnitCard> = {}): UnitCard {
  return {
    id: 1,
    record: "test:unit/spearman",
    hero: false,
    figures: 8,
    max_figures: 8,
    hits: 1,
    hp: 8,
    max_hp: 8,
    melee: 3,
    ranged: 0,
    magic_ranged: false,
    ammo: 0,
    max_ammo: 0,
    defence: 2,
    resistance: 4,
    moves_left: 2,
    moves: 2,
    upkeep: { gold: 1, food: 1, mana: 0 },
    xp: 0,
    next_xp: 20,
    level: 0,
    level_label: null,
    abilities: [],
    ...over,
  };
}
