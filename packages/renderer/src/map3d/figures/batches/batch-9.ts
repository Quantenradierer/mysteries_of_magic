// Models batch 9: creatures of Nature (docs/art/models-3d.md).
import { BASILISK } from "../basilisk";
import { BEHEMOTH } from "../behemoth";
import { COCKATRICES } from "../cockatrices";
import { COLOSSUS } from "../colossus";
import { EARTH_ELEMENTAL } from "../earth-elemental";
import type { Finished } from "../finished";
import { GIANT_SPIDERS } from "../giant-spiders";
import { GORGONS } from "../gorgons";
import { EARTH_WYRM } from "../earth-wyrm";
import { SPRITES } from "../sprites";
import { STONE_GIANT } from "../stone-giant";
import { BATTLE_BEARS } from "../battle-bears";

export const BATCH_9: Readonly<Record<string, Finished>> = {
  "battle-bears": BATTLE_BEARS,
  sprites: SPRITES,
  "giant-spiders": GIANT_SPIDERS,
  cockatrices: COCKATRICES,
  basilisk: BASILISK,
  "earth-elemental": EARTH_ELEMENTAL,
  "stone-giant": STONE_GIANT,
  gorgons: GORGONS,
  behemoth: BEHEMOTH,
  colossus: COLOSSUS,
  "earth-wyrm": EARTH_WYRM,
};
