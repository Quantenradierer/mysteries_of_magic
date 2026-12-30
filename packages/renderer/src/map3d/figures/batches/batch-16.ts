// Models batch 16: heroes, third part (docs/art/models-3d.md).
import { celestia } from "../celestia";
import { gideon } from "../gideon";
import { shadowfang } from "../shadowfang";
import type { Finished } from "../finished";
import { enigma } from "../enigma";
import { astrid } from "../astrid";
import { jin } from "../jin";
import { shade } from "../shade";
import { vane } from "../vane";

export const BATCH_16: Readonly<Record<string, Finished>> = { "gideon": gideon, "jin": jin, "shade": shade, "astrid": astrid, "vane": vane, "enigma": enigma, "celestia": celestia, "shadowfang": shadowfang };
