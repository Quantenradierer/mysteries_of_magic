/** Most triangles of a high model, by the number of figures of the unit (docs/art/high-detail.md). */
export const HIGH_LIMIT = { troop: 12000, four: 16000, pair: 20000, single: 24000 } as const;

const FOUR = ["unicorns", "ghouls", "shadow-demons", "wraiths", "death-knights", "hell-hounds", "gargoyles", "chimeras", "sprites", "cockatrices", "gorgons", "centaurs", "warlocks", "dire-riders", "starwardens", "paladins", "horsebowmen", "rangers", "war-trolls"];
const PAIR = ["battle-bears", "giant-spiders", "nagas", "manticores", "minotaurs", "nightmares", "ember-wyverns", "pegasai", "griffins", "wyvern-riders", "war-mammoths"];
const SINGLE = ["djinn", "efreet", "iron-beetle", "basilisk", "sea-leviathan", "hydra", "elder-wyrm", "behemoth", "phantom-beast", "storm-drake", "dread-bat", "earth-wyrm", "guardian-spirit", "angel", "seraph", "magic-spirit", "air-elemental", "fire-elemental", "shadow-stalker", "demon", "demon-lord", "fire-giant", "storm-giant", "stone-giant", "earth-elemental", "colossus", "golem", "trireme", "galley", "warship", "air-ship", "sky-isle", "catapult", "mortar", "rift-fiend", "dain", "torvald", "vaelen", "riven", "fenris", "elara", "urgok", "aurea", "kiri", "sylvi", "thorne", "ren", "zephyr", "cinder", "taro", "pip", "titus", "claw", "lilith", "gideon", "jin", "shade", "astrid", "vane", "enigma", "celestia", "shadowfang", "seraphina", "godfrey", "morte", "thalindra", "sir-gawain", "mordecai", "grom", "gabriel"];

/** The group a unit belongs to: 5 or more figures, 3 or 4, 2, or 1. */
export const groupOf = (name: string): keyof typeof HIGH_LIMIT => (SINGLE.includes(name) ? "single" : PAIR.includes(name) ? "pair" : FOUR.includes(name) ? "four" : "troop");
