// Models batch 12: special troops, second part (docs/art/models-3d.md).
import { starwardens } from "../starwardens";
import type { Finished } from "../finished";
import { griffins } from "../griffins";
import { horsebowmen } from "../horsebowmen";
import { javelineers } from "../javelineers";
import { longbowmen } from "../longbowmen";
import { paladins } from "../paladins";
import { pegasai } from "../pegasai";
import { rangers } from "../rangers";
import { warTrolls } from "../war-trolls";
import { direRiders } from "../dire-riders";
import { wyvernRiders } from "../wyvern-riders";

export const BATCH_12: Readonly<Record<string, Finished>> = {
  longbowmen,
  "starwardens": starwardens,
  pegasai,
  paladins,
  horsebowmen,
  rangers,
  griffins,
  "dire-riders": direRiders,
  "wyvern-riders": wyvernRiders,
  javelineers,
  "war-trolls": warTrolls,
};
