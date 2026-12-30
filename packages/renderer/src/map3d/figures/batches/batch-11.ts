// Models batch 11: special troops, first part (docs/art/models-3d.md).
import { berserkers } from "../berserkers";
import { centaurs } from "../centaurs";
import { emberWyverns } from "../ember-wyverns";
import type { Finished } from "../finished";
import { ironfists } from "../ironfists";
import { manticores } from "../manticores";
import { minotaurs } from "../minotaurs";
import { shadowblades } from "../shadowblades";
import { nightmares } from "../nightmares";
import { slingers } from "../slingers";
import { warlocks } from "../warlocks";

export const BATCH_11: Readonly<Record<string, Finished>> = { berserkers, centaurs, "ember-wyverns": emberWyverns, "ironfists": ironfists, manticores, minotaurs, "shadowblades": shadowblades, nightmares, slingers, warlocks };
