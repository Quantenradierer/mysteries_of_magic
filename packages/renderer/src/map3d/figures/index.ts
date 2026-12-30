// The finished models (docs/art/models-3d.md) by the ID a look names in `made`. What is not here is still a stand-in.
import { Kit } from "../kit";
import { CLANSFOLK } from "./clansfolk";
import { BEASTBORN } from "./beastborn";
import { dain } from "./dain";
import { BATCH_6 } from "./batches/batch-6";
import { BATCH_7 } from "./batches/batch-7";
import { BATCH_8 } from "./batches/batch-8";
import { BATCH_9 } from "./batches/batch-9";
import { BATCH_10 } from "./batches/batch-10";
import { BATCH_11 } from "./batches/batch-11";
import { BATCH_12 } from "./batches/batch-12";
import { BATCH_13 } from "./batches/batch-13";
import { BATCH_14 } from "./batches/batch-14";
import { BATCH_15 } from "./batches/batch-15";
import { BATCH_16 } from "./batches/batch-16";
import { BATCH_17 } from "./batches/batch-17";
import { DARK_ELVES } from "./dark-elves";
import { DRAKES } from "./drakes";
import { DWARVES } from "./dwarves";
import type { Finished } from "./finished";
import { GNASHERS } from "./gnashers";
import { elderWyrm } from "./elder-wyrm";
import { HALFLINGS } from "./halflings";
import { HIGH_ELVES } from "./high-elves";
import { HUMAN } from "./human";
import { type HorseLook, HUMAN_HORSE, horse, SADDLE } from "./horse";
import { MOUNT_LOOKS } from "./mounts";
import { ENGINEERS, HALBERDIERS, PIKEMEN } from "./sets-arms";
import { MAGICIANS, PRIESTS, SHAMAN } from "./sets-magic";
import { settlers, WALKER } from "./settlers";
import { MANTIDS } from "./mantids";
import { REPTILIANS } from "./reptilians";
import { STEPPEFOLK } from "./steppefolk";
import { ORCS } from "./orcs";
import { BOWMEN, CAVALRY, SPEARMEN, SWORDSMEN } from "./sets";
import { type EquipmentSet, outfit, type Race, soldier } from "./soldier";
import { TROLLS } from "./trolls";

export const RACE_BODIES: Readonly<Record<string, Race>> = {
  "human": HUMAN,
  clansfolk: CLANSFOLK,
  beastborn: BEASTBORN,
  "dark-elves": DARK_ELVES,
  drakes: DRAKES,
  dwarves: DWARVES,
  gnashers: GNASHERS,
  halflings: HALFLINGS,
  "high-elves": HIGH_ELVES,
  mantids: MANTIDS,
  reptilians: REPTILIANS,
  steppefolk: STEPPEFOLK,
  orcs: ORCS,
  trolls: TROLLS,
};
export const EQUIPMENT: Readonly<Record<string, EquipmentSet>> = { spearmen: SPEARMEN, swordsmen: SWORDSMEN, bowmen: BOWMEN, halberdiers: HALBERDIERS, pikemen: PIKEMEN, engineers: ENGINEERS, shaman: SHAMAN, priests: PRIESTS, magicians: MAGICIANS };
export const MOUNTS: Readonly<Record<string, (banner: number) => HorseLook>> = { "human": HUMAN_HORSE, ...MOUNT_LOOKS };

export type { Finished };

const SINGLE: Readonly<Record<string, Finished>> = {
  dain: { gait: { walk: "march", strike: "chop" }, build: dain },
  "elder-wyrm": { gait: { walk: "fly", strike: "bite", before: "breathe" }, build: elderWyrm, plain: true, wide: true },
  ...BATCH_6,
  ...BATCH_7,
  ...BATCH_8,
  ...BATCH_9,
  ...BATCH_10,
  ...BATCH_11,
  ...BATCH_12,
  ...BATCH_13,
  ...BATCH_14,
  ...BATCH_15,
  ...BATCH_16,
  ...BATCH_17,
};

/** Units with a finished model of their own; ordinary troops are put together from a race and a set instead. */
export const MADE: ReadonlySet<string> = new Set(Object.keys(SINGLE));

/** The race and the equipment of an ordinary troop: `high-elves-magicians` is `high-elves` with `magicians`. */
export function troopOf(name: string): { race: string; set: string } | undefined {
  const [, race, set] = /^(.*)-([a-z]+)$/.exec(name) ?? [];
  return race && set ? { race, set } : undefined;
}

/** The finished model of a unit by its name (`human-spearmen`), or undefined while it is still a stand-in. */
export function finished(name: string): Finished | undefined {
  const single = SINGLE[name];
  if (single) return single;
  const { race = "", set: troop = "" } = troopOf(name) ?? {};
  const body = RACE_BODIES[race];
  if (!body) return undefined;
  if (troop === "cavalry") {
    const mount = MOUNTS[race];
    const rider = outfit(body, troop, CAVALRY);
    return mount && { gait: rider.gait, build: (k, banner) => { horse(k, mount(banner)); soldier(k, body, rider, banner, SADDLE); } };
  }
  if (troop === "settlers") return { gait: WALKER.gait, build: (k, banner) => settlers(k, body, banner) };
  const plain = EQUIPMENT[troop];
  const set = plain && outfit(body, troop, plain);
  return set && { gait: set.gait, build: (k, banner) => soldier(k, body, set, banner) };
}
