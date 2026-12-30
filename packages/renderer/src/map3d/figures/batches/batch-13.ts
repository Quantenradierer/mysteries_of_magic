// Models batch 13: engines, ships and giant beasts (docs/art/models-3d.md).
import type { Finished } from "../finished";
import { AIR_SHIP, airShip } from "../air-ship";
import { CATAPULT, catapult } from "../catapult";
import { SEA_LEVIATHAN, seaLeviathan } from "../sea-leviathan";
import { GALLEY, galley } from "../galley";
import { GOLEM, golem } from "../golem";
import { IRON_BEETLE, ironBeetle } from "../iron-beetle";
import { MORTAR, mortar } from "../mortar";
import { TRIREME, trireme } from "../trireme";
import { WAR_MAMMOTHS, warMammoths } from "../war-mammoths";
import { WARSHIP, warship } from "../warship";

export const BATCH_13: Readonly<Record<string, Finished>> = {
  "air-ship": { gait: AIR_SHIP, build: airShip, wide: true, lift: 0.24 },
  golem: { gait: GOLEM, build: golem },
  "mortar": { gait: MORTAR, build: mortar },
  "iron-beetle": { gait: IRON_BEETLE, build: ironBeetle, wide: true },
  "sea-leviathan": { gait: SEA_LEVIATHAN, build: seaLeviathan, wide: true },
  "war-mammoths": { gait: WAR_MAMMOTHS, build: warMammoths, wide: true },
  catapult: { gait: CATAPULT, build: catapult },
  trireme: { gait: TRIREME, build: trireme, wide: true },
  galley: { gait: GALLEY, build: galley, wide: true },
  warship: { gait: WARSHIP, build: warship, wide: true },
};
