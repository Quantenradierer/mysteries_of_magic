// Every model of the high-detail set by what the views ask for (docs/art/high-detail.md). Only the worker loads this: it is large.
import { Color } from "three";
import { ROOFS } from "../battle3d/town";
import type { Cover } from "../battle3d/scenery";
import type { CityTier } from "../sprites";
import { MOUNTS, troopOf } from "./figures";
import type { Finished } from "./figures/finished";
import { HIGH } from "./figures/high";
import { VERY_HIGH } from "./figures/very-high";
import { highMenFine, swordsmenFine } from "./figures/human-fine";
import { SADDLE } from "./figures/horse";
import { type EquipmentSet, outfit, type Race, shade, soldier } from "./figures/soldier";
import { wallsHi } from "./high/cities-shared";
import { buildFortress } from "./high/city-fortress";
import { buildHighHamlet } from "./high/city-hamlet";
import { buildHighOutpost } from "./high/city-outpost";
import { buildHighVillage } from "./high/city-village";
import { high as flag } from "./high/field-flag";
import { high as house } from "./high/field-house";
import { type FineHorseLook, fineHorse } from "./high/fine-horse";
import { clansfolkHorseLook } from "./high/horse-clansfolk";
import { darkElvesHorseLook } from "./high/horse-dark-elves";
import { highElvesHorseLook } from "./high/horse-high-elves";
import { highMenHorseLook } from "./high/horse-human";
import { orcsHorseLook } from "./high/horse-orcs";
import { fineSettlers } from "./high/set-settlers";
import type { Kit, ModelGeometry } from "./kit";
import type { Look } from "./looks";
import { unitModel } from "./models";
import { still } from "./places/parts";

/** What a view asks for. Plain data: it goes to the worker as a message. */
export type HighSpec =
  | { is: "unit"; look: Look; banner: number; base: boolean }
  | { is: "city"; tier: CityTier; banner: number; walls: boolean }
  | { is: "wall"; mask: number; gate: boolean; manned: boolean; broken: boolean }
  | { is: "prop"; name: string; cover: Cover }
  | { is: "house"; variant: number }
  | { is: "flag"; side: number; banner: number }
  /** Any other file of `high/`. */
  | { is: "thing"; name: string };

interface Thing { high(banner: number): ModelGeometry; race?: Race; set?: EquipmentSet }
const FILES = (import.meta as unknown as { glob(pattern: string, options: { eager: true }): Record<string, Thing> }).glob("./high/*.ts", { eager: true });
const file = (name: string): Thing | undefined => FILES[`./high/${name}.ts`];

const RIDES: Readonly<Record<string, (banner: number) => FineHorseLook>> = {
  "human": highMenHorseLook,
  clansfolk: clansfolkHorseLook,
  "dark-elves": darkElvesHorseLook,
  "high-elves": highElvesHorseLook,
  orcs: orcsHorseLook,
};

/** The high-detail race body for `name`, if one exists. */
export function highRace(name: string): Race | undefined {
  return name === "human" ? highMenFine(2) : file(`race-${name}`)?.race;
}

/** The high (or very-high) version of `finished`: a unit of its own, or a race with a set. */
export function highFinished(name: string, veryHigh = false): Finished | undefined {
  if (veryHigh && VERY_HIGH[name]) return VERY_HIGH[name];
  if (HIGH[name]) return HIGH[name];
  const { race: of = "", set: troop = "" } = troopOf(name) ?? {};
  const race = highRace(of);
  if (!race) return undefined;
  if (troop === "settlers") return { gait: { walk: "haul", strike: "slash" }, build: (k, banner) => fineSettlers(k, race, banner) };
  const plain = troop === "swordsmen" ? swordsmenFine(2) : file(`set-${troop}`)?.set;
  if (!plain) return undefined;
  const set = outfit(race, troop, plain);
  if (troop !== "cavalry") return { gait: set.gait, build: (k, banner) => soldier(k, race, set, banner) };
  const ride = MOUNTS[of] && RIDES[of];
  return ride && { gait: set.gait, build: (k, banner) => { fineHorse(k, { ...ride(banner), stirrupY: 0.305 }); soldier(k, race, set, banner, SADDLE); } };
}

/** The sizes without walls in their own file: how far they reach and how they are scaled, as in `places/cities.ts`. */
const WALLED: Partial<Record<CityTier, { build(k: Kit, banner: number): void; wide: number }>> = {
  outpost: { build: buildHighOutpost, wide: 0.3 },
  hamlet: { build: buildHighHamlet, wide: 0.36 },
  village: { build: buildHighVillage, wide: 0.4 },
  fortress: { build: buildFortress, wide: 0.49 },
};
function city(tier: CityTier, banner: number, walls: boolean): ModelGeometry | undefined {
  const own = file(`city-${tier}${walls ? "-walls" : ""}`);
  if (own) return own.high(banner);
  const plain = WALLED[tier];
  if (!plain) return undefined;
  const r = Math.min(0.47, plain.wide + 0.05);
  return still((k) => {
    k.group({ s: Math.min(1, (r - 0.035) / plain.wide) }, () => plain.build(k, banner));
    wallsHi(k, r, shade(banner, 0.95), banner);
  });
}

/** A model turned about the vertical axis by quarter turns to the left. */
function turned(m: ModelGeometry, quarters: number): ModelGeometry {
  for (const g of [m.lit, m.glow]) g?.rotateY(quarters * (Math.PI / 2));
  return m;
}

/** The straight wall and the corner exist once and are turned; walls that end or fork stay as they are in the ordinary set. */
function wall({ mask, gate, manned, broken }: Extract<HighSpec, { is: "wall" }>): ModelGeometry | undefined {
  const straight = mask === 5 || mask === 10;
  if (broken) return straight && !gate ? turned(file("field-broken-wall")!.high(0), mask === 5 ? 1 : 0) : undefined;
  if (gate || straight) return turned(file(gate ? "field-gate" : "field-wall-straight")!.high(0), mask & 5 ? 1 : 0);
  const quarters = [3, 6, 12, 9].indexOf(mask);
  return quarters < 0 ? undefined : turned(file(manned ? "field-wall-corner" : "field-corner-tower")!.high(0), -quarters);
}

const STONES = { snow: [0x747c88, 0xa9b3bf], sand: [0xa9784e, 0xdcb482], ash: [0x4a4244, 0x7d7370] } as const;

/** Scenery as its ground colours it: snow lies on what faces up, stones take the colour of the land, and grass does not grow in snow or ash. */
function prop(name: string, cover: Cover): ModelGeometry | undefined {
  const m = file(`field-${name}`)?.high(0);
  if (!m || cover === "plain") return m;
  const [colour, normal] = [m.lit.getAttribute("color"), m.lit.getAttribute("normal")];
  const stony = name === "rock" || name === "boulder";
  const [dark, bright] = STONES[cover].map((c) => new Color(c)) as [Color, Color];
  const [snow, sand, ash] = [new Color(0xf3f8fc), new Color(0xc4b060), new Color(0x8f7f78)];
  const c = new Color();
  for (let i = 0; i < colour.count; i++) {
    c.fromBufferAttribute(colour as never, i);
    const up = normal.getY(i);
    const light = Math.sqrt(c.r * 0.3 + c.g * 0.59 + c.b * 0.11);
    if (stony) {
      const grass = c.g > c.r * 1.25 && c.g > c.b * 1.25;
      if (grass && cover === "sand") c.copy(sand).multiplyScalar(0.6 + light * 0.7);
      else c.copy(dark).lerp(bright, Math.min(1, Math.max(0, (light - 0.42) / 0.27)));
      if (cover === "snow") c.lerp(snow, Math.min(1, Math.max(0, (up - 0.35) * 2.2)) * 0.9);
    } else if (cover === "ash") c.lerp(ash, 0.45);
    else if (name === "pine") {
      // The boughs hang: their tips and what faces down stay green under the snow.
      if (c.g > c.r && up > 0) c.lerp(snow, 0.35 + Math.min(1, up * 1.6) * 0.45 * (1 - light * 0.35));
    } else c.lerp(snow, Math.min(1, Math.max(0, (up - 0.5) * 3)) * 0.95);
    colour.setXYZ(i, c.r, c.g, c.b);
  }
  return m;
}

/** The high (or very-high) model for `spec`, or undefined where only the ordinary one exists. */
export function highModelOf(spec: HighSpec, veryHigh = false): ModelGeometry | undefined {
  switch (spec.is) {
    case "unit": {
      const made = spec.look.made === undefined ? undefined : highFinished(spec.look.made, veryHigh);
      return made && unitModel(spec.look, spec.banner, spec.base, made);
    }
    case "city": return city(spec.tier, spec.banner, spec.walls);
    case "wall": return wall(spec);
    case "prop": return prop(spec.name, spec.cover);
    case "house": return house(0, ROOFS[spec.variant % ROOFS.length]);
    case "flag": return flag(spec.banner, spec.side);
    case "thing": return file(spec.name)?.high(0);
  }
}
