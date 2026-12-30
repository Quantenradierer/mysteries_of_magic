// Models batch 6: creatures of Life and Arcane (docs/art/models-3d.md).
import { angel, ANGEL_GAIT, ARCH_GAIT, seraph } from "../angels";
import type { Finished } from "../finished";
import { GUARDIAN_GAIT, guardianSpirit } from "../guardian-spirit";
import { MAGIC_SPIRIT_GAIT, magicSpirit } from "../magic-spirit";
import { unicorn, UNICORN_GAIT } from "../unicorn";

export const BATCH_6: Readonly<Record<string, Finished>> = {
  "guardian-spirit": { gait: GUARDIAN_GAIT, build: guardianSpirit },
  unicorns: { gait: UNICORN_GAIT, build: unicorn, plain: true },
  angel: { gait: ANGEL_GAIT, build: angel, wide: true },
  "seraph": { gait: ARCH_GAIT, build: seraph, wide: true },
  "magic-spirit": { gait: MAGIC_SPIRIT_GAIT, build: magicSpirit, plain: true },
};
