// Models batch 8: creatures of Chaos (docs/art/models-3d.md).
import { RIFT_FIEND_GAIT, riftFiend } from "../rift-fiend";
import { chimera, CHIMERA_GAIT } from "../chimeras";
import { dreadBat } from "../dread-bat";
import { efreet, EFREET_GAIT } from "../efreet";
import type { Finished } from "../finished";
import { FIRE_ELEMENTAL_GAIT, fireElemental } from "../fire-elemental";
import { FIRE_GIANT_GAIT, fireGiant } from "../fire-giant";
import { gargoyle, GARGOYLE_GAIT } from "../gargoyles";
import { hellHound } from "../hell-hounds";
import { HEADS, hydra, HYDRA_GAIT } from "../hydra";

export const BATCH_8: Readonly<Record<string, Finished>> = {
  "hell-hounds": { gait: { walk: "ride", strike: "bite", before: "breathe" }, build: hellHound, plain: true },
  "fire-elemental": { gait: FIRE_ELEMENTAL_GAIT, build: fireElemental, plain: true },
  "fire-giant": { gait: FIRE_GIANT_GAIT, build: fireGiant },
  gargoyles: { gait: GARGOYLE_GAIT, build: gargoyle, plain: true, wide: true, lift: 0.14 },
  "dread-bat": { gait: { walk: "fly", strike: "bite" }, build: dreadBat, plain: true, wide: true, lift: 0.18 },
  chimeras: { gait: CHIMERA_GAIT, build: chimera, plain: true, wide: true, lift: 0.14 },
  "rift-fiend": { gait: RIFT_FIEND_GAIT, build: riftFiend, plain: true, lift: 0.14 },
  efreet: { gait: EFREET_GAIT, build: efreet, lift: 0.14 },
  hydra: { gait: HYDRA_GAIT, build: hydra, plain: true, wide: true, whole: HEADS },
};
