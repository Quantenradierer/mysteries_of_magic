// Models batch 7: creatures of Death (docs/art/models-3d.md).
import { deathKnights } from "../death-knights";
import { demon } from "../demon";
import { demonLord } from "../demon-lord";
import type { Finished } from "../finished";
import { ghouls } from "../ghouls";
import { shadowStalker } from "../shadow-stalker";
import { shadowDemons } from "../shadow-demons";
import { skeletons } from "../skeletons";
import { werewolves } from "../werewolves";
import { wraiths } from "../wraiths";
import { zombies } from "../zombies";

export const BATCH_7: Readonly<Record<string, Finished>> = {
  skeletons,
  ghouls,
  "shadow-stalker": shadowStalker,
  werewolves,
  "shadow-demons": shadowDemons,
  wraiths,
  "death-knights": deathKnights,
  "demon-lord": demonLord,
  demon,
  zombies,
};
