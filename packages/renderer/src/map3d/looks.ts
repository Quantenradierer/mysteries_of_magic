// Which 3D model a unit gets. Pure. The models are built from simple shapes; a unit's ID picks the body and
// its race the skin. `looks.test.ts` checks that every Core unit has a look of its own kind.

import { finished } from "./figures";

export const BODIES = [
  "spear", "sword", "halberd", "bow", "staff", "hammer", "rider", "wagon", "ship", "airship", "engine", "dragon", "serpent", "beast", "spider", "bird", "giant", "elemental", "wraith", "demon", "island",
] as const;
export type Body = (typeof BODIES)[number];

export interface Look {
  body: Body;
  /** Skin, hide or stone. */
  skin: number;
  /** Clothes of a unit without a banner, or the second colour of a creature. */
  trim: number;
  /** Heroes stand out by size and a gold trim. */
  hero?: boolean;
  wings?: boolean;
  /** The finished model (`figures/index.ts`) that takes the place of the body's stand-in. */
  made?: string;
  /** How high it floats, in tiles, where its finished model says so. */
  lift?: number;
}

/** Race prefix to skin colour. */
const RACES: ReadonlyArray<readonly [string, number]> = [
  ["clansfolk", 0xd9a27a], ["beastborn", 0x8a5f3c], ["dark-elves", 0x6a5a86], ["drakes", 0x4aa08a], ["dwarves", 0xd79a72], ["gnashers", 0xa98650], ["halflings", 0xe6b58c],
  ["high-elves", 0xf0d2b4], ["human", 0xe0ac7e], ["mantids", 0x9a5a2a], ["reptilians", 0x5f9a4a], ["steppefolk", 0xb98052], ["orcs", 0x6f9a4a], ["trolls", 0x7fa08a],
];

const HEROES = new Set(
  "thalindra gideon urgok dain riven shadowfang seraphina claw thorne torvald pip cinder titus lilith morte enigma fenris mordecai zephyr godfrey aurea astrid jin kiri sir-gawain shade ren sylvi gabriel taro elara grom vane vaelen celestia".split(" "),
);
const HERO_BOW = new Set(["thalindra", "riven", "titus", "zephyr", "kiri", "elara"]);
const HERO_STAFF = new Set(["gideon", "seraphina", "thorne", "pip", "cinder", "lilith", "enigma", "mordecai", "aurea", "sylvi", "gabriel", "taro", "grom", "vane", "vaelen", "astrid", "celestia"]);

/** Creatures by name. */
const CREATURES: Readonly<Record<string, Look>> = {
  "elder-wyrm": { body: "dragon", skin: 0xb5352a, trim: 0xe2b26a },
  "storm-drake": { body: "dragon", skin: 0x3f86c8, trim: 0xcfe6f5 },
  "ember-wyverns": { body: "dragon", skin: 0x5a2030, trim: 0xd06a3a },
  "wyvern-riders": { body: "dragon", skin: 0x4f7a4a, trim: 0xc9c08a },
  hydra: { body: "serpent", skin: 0x4a8a5a, trim: 0xc8d08a },
  "earth-wyrm": { body: "serpent", skin: 0x9a7a4a, trim: 0xe0cfa0 },
  nagas: { body: "serpent", skin: 0x3f8f8f, trim: 0xd8e0a8 },
  basilisk: { body: "serpent", skin: 0x6f8a3a, trim: 0xe0d890 },
  gorgons: { body: "beast", skin: 0x6a6f7a, trim: 0xd0b060 },
  "sea-leviathan": { body: "beast", skin: 0x4a7a5a, trim: 0x8a6a3a },
  behemoth: { body: "beast", skin: 0x6f6048, trim: 0xe8dcc0 },
  "war-mammoths": { body: "beast", skin: 0x7a5236, trim: 0xf0e6d0 },
  "battle-bears": { body: "beast", skin: 0x5f4028, trim: 0x2a1c12 },
  "hell-hounds": { body: "beast", skin: 0x8a2a1a, trim: 0xffa040 },
  "iron-beetle": { body: "spider", skin: 0x3a4a6a, trim: 0xb08a3a },
  "giant-spiders": { body: "spider", skin: 0x3a2f2a, trim: 0xb03a2a },
  unicorns: { body: "beast", skin: 0xf4f2ee, trim: 0xe8c85a },
  nightmares: { body: "beast", skin: 0x2a2530, trim: 0xff7a30, wings: true },
  pegasai: { body: "beast", skin: 0xf4f2ee, trim: 0xd8c8a0, wings: true },
  griffins: { body: "beast", skin: 0xb98a4a, trim: 0xf0e8d8, wings: true },
  manticores: { body: "beast", skin: 0xb0643a, trim: 0x5a2a1a, wings: true },
  chimeras: { body: "beast", skin: 0xa8743a, trim: 0x5a8a4a, wings: true },
  centaurs: { body: "rider", skin: 0x8a5f3c, trim: 0x5a7a3a },
  cockatrices: { body: "bird", skin: 0xa0803a, trim: 0xc03a2a },
  "dread-bat": { body: "bird", skin: 0x4a1f1f, trim: 0xff6a2a },
  "air-elemental": { body: "elemental", skin: 0xcfe4f2, trim: 0x9fc4e4 },
  "fire-elemental": { body: "elemental", skin: 0xff6a1e, trim: 0xffd040 },
  "earth-elemental": { body: "giant", skin: 0x7a6a50, trim: 0x5a8a3a },
  "phantom-beast": { body: "beast", skin: 0x8fb0e8, trim: 0xdce8ff },
  "phantom-warriors": { body: "wraith", skin: 0x9fc0f0, trim: 0xe8f2ff },
  "storm-giant": { body: "giant", skin: 0x7a9ad0, trim: 0xe8f0ff },
  "fire-giant": { body: "giant", skin: 0xa8401e, trim: 0xffb040 },
  "stone-giant": { body: "giant", skin: 0x8a8680, trim: 0x6a665f },
  colossus: { body: "giant", skin: 0xa8a49a, trim: 0x5a8a4a },
  golem: { body: "giant", skin: 0x9a8f86, trim: 0x5a5450 },
  minotaurs: { body: "giant", skin: 0x7a4a2a, trim: 0xe8dcc0 },
  "war-trolls": { body: "giant", skin: 0x7fa08a, trim: 0x5a4028 },
  gargoyles: { body: "demon", skin: 0x7a7a82, trim: 0x55555c },
  demon: { body: "demon", skin: 0x9a2a2a, trim: 0x2a1518 },
  "demon-lord": { body: "demon", skin: 0x6a1420, trim: 0xffa030 },
  efreet: { body: "demon", skin: 0xd0502a, trim: 0xffd060 },
  djinn: { body: "demon", skin: 0x4a86d0, trim: 0xf0d070 },
  "rift-fiend": { body: "demon", skin: 0x8a3a6a, trim: 0xf0b040 },
  "shadow-demons": { body: "demon", skin: 0x2a2438, trim: 0x6a4a9a },
  "shadow-stalker": { body: "demon", skin: 0x201c2c, trim: 0x8a2a3a },
  angel: { body: "sword", skin: 0xf0d2b4, trim: 0xf4ecd0, wings: true },
  "seraph": { body: "sword", skin: 0xf0d2b4, trim: 0xf6dc80, wings: true },
  "guardian-spirit": { body: "wraith", skin: 0xf4ecc0, trim: 0xffe890 },
  "magic-spirit": { body: "wraith", skin: 0x9ad0e8, trim: 0xe0f4ff },
  wraiths: { body: "wraith", skin: 0x4a4460, trim: 0x9a80d0 },
  sprites: { body: "staff", skin: 0xb8e08a, trim: 0x7ac05a, wings: true },
  skeletons: { body: "sword", skin: 0xe8e2d0, trim: 0x8a8474 },
  zombies: { body: "sword", skin: 0x7f9a6a, trim: 0x5a5040 },
  ghouls: { body: "sword", skin: 0x9aa88a, trim: 0x3f3a48 },
  "death-knights": { body: "rider", skin: 0x2a2530, trim: 0x8a2a3a, wings: true },
  werewolves: { body: "giant", skin: 0x5a5058, trim: 0x2f2a30 },
  "sky-isle": { body: "island", skin: 0x8a7a60, trim: 0x5a9a4a },
};

/** Named troops that belong to one race. */
const TROOPS: Readonly<Record<string, Look>> = {
  berserkers: { body: "hammer", skin: 0xd9a27a, trim: 0x8a4a2a },
  shadowblades: { body: "sword", skin: 0x6a5a86, trim: 0x2a2438 },
  warlocks: { body: "staff", skin: 0x6a5a86, trim: 0x5a2a6a },
  ironfists: { body: "hammer", skin: 0xd79a72, trim: 0x7a5a3a },
  slingers: { body: "bow", skin: 0xe6b58c, trim: 0x6a8a3a },
  "starwardens": { body: "rider", skin: 0xf4f2ee, trim: 0xe8c85a },
  longbowmen: { body: "bow", skin: 0xf0d2b4, trim: 0x3a7a4a },
  paladins: { body: "rider", skin: 0xe8e4da, trim: 0xf0e0a0 },
  horsebowmen: { body: "rider", skin: 0x9a6a3a, trim: 0xb98052 },
  rangers: { body: "bow", skin: 0xb98052, trim: 0x4a6a3a },
  javelineers: { body: "spear", skin: 0x5f9a4a, trim: 0x8a6a3a },
  "dire-riders": { body: "rider", skin: 0x6a6460, trim: 0x6f9a4a },
};

const RACE_BODY: ReadonlyArray<readonly [RegExp, Body]> = [
  [/bowmen$/, "bow"], [/cavalry$/, "rider"], [/settlers$/, "wagon"], [/(shaman|priests|magicians)$/, "staff"], [/engineers$/, "hammer"], [/(halberdiers|pikemen)$/, "halberd"], [/swordsmen$/, "sword"], [/spearmen$/, "spear"],
];

/** The look of a unit by its content ID (`core:unit/human-spearmen`), or undefined for one nobody has listed. */
export function lookOf(unit: string | undefined): Look | undefined {
  const name = unit?.slice(unit.indexOf("/") + 1);
  const look = name ? standIn(name) : undefined;
  const made = look && finished(name!);
  return made ? { ...look, made: name!, ...(made.lift === undefined ? {} : { lift: made.lift }) } : look;
}

function standIn(name: string): Look | undefined {
  const own = CREATURES[name] ?? TROOPS[name];
  if (own) return own;
  if (HEROES.has(name)) return { body: HERO_BOW.has(name) ? "bow" : HERO_STAFF.has(name) ? "staff" : "sword", skin: 0xe0ac7e, trim: 0xe8c85a, hero: true };
  if (/^(trireme|galley|warship)$/.test(name)) return { body: "ship", skin: 0x8a5528, trim: 0xf2ead6 };
  if (name === "air-ship") return { body: "airship", skin: 0xdba33c, trim: 0x7a4a25 };
  if (name === "catapult" || name === "mortar") return { body: "engine", skin: 0x8a5a2e, trim: 0x6a6f78 };
  const race = RACES.find(([prefix]) => name.startsWith(`${prefix}-`));
  const body = RACE_BODY.find(([re]) => re.test(name))?.[1];
  if (!race || !body) return undefined;
  // Drakes fly. A rider's skin is the horse's; the race shows in the rider's own colour.
  return { body, skin: body === "rider" ? 0xb09a80 : race[1], trim: race[1], ...(race[0] === "drakes" && body !== "wagon" ? { wings: true } : {}) };
}

/** The look of a unit without a listed ID, by its category. */
export function categoryLook(category: string | undefined): Look {
  const body: Record<string, Body> = { archer: "bow", cavalry: "rider", flyer: "bird", ship: "ship", hero: "sword", fantastic: "beast", settler: "wagon" };
  return { body: body[category ?? ""] ?? "spear", skin: 0xe0ac7e, trim: 0xc9a86a, ...(category === "hero" ? { hero: true } : {}) };
}

/** Bodies that float over the ground, in tiles. */
export function lift(look: Look): number {
  if (look.lift !== undefined) return look.lift;
  if (look.body === "airship") return 0.35;
  if (look.body === "island") return 0.3;
  if (look.body === "dragon" || look.body === "bird" || (look.wings === true && look.body !== "rider")) return 0.16;
  return 0;
}
