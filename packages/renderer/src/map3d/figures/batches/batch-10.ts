// Models batch 10: creatures of Sorcery (docs/art/models-3d.md).
import { airElemental } from "../air-elemental";
import { djinn } from "../djinn";
import type { Finished } from "../finished";
import { skyIsle } from "../sky-isle";
import { nagas } from "../nagas";
import { phantomBeast } from "../phantom-beast";
import { phantomWarriors } from "../phantom-warriors";
import { stormDrake } from "../storm-drake";
import { stormGiant } from "../storm-giant";

export const BATCH_10: Readonly<Record<string, Finished>> = {
  nagas,
  "sky-isle": skyIsle,
  "phantom-warriors": phantomWarriors,
  "phantom-beast": phantomBeast,
  "air-elemental": airElemental,
  "storm-giant": stormGiant,
  djinn,
  "storm-drake": stormDrake,
};
