// Models batch 14: heroes, first part (docs/art/models-3d.md).
import { URGOK } from "../urgok";
import { RIVEN } from "../riven";
import type { Finished } from "../finished";
import { TORVALD } from "../torvald";
import { FENRIS } from "../fenris";
import { AUREA } from "../aurea";
import { KIRI } from "../kiri";
import { SYLVI } from "../sylvi";
import { ELARA } from "../elara";
import { VAELEN } from "../vaelen";

export const BATCH_14: Readonly<Record<string, Finished>> = {
  "torvald": TORVALD,
  "vaelen": VAELEN,
  "riven": RIVEN,
  "fenris": FENRIS,
  "elara": ELARA,
  "urgok": URGOK,
  "aurea": AUREA,
  "kiri": KIRI,
  "sylvi": SYLVI,
};
