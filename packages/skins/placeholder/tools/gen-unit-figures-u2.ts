// Batch U2: creature, hero and vehicle figures for every unit without a U1 figure.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Doc } from "./figure-kit.ts";
import { CREATURES_A } from "./unit-creatures.ts";
import { CREATURES_B } from "./unit-creatures-wild.ts";
import { HEROES } from "./unit-heroes.ts";
import { addEntries } from "./manifest-kit.ts";
import { VEHICLES } from "./unit-vehicles.ts";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const TABLE: Record<string, (d: Doc) => void> = { ...CREATURES_A, ...CREATURES_B, ...HEROES, ...VEHICLES };

function build(id: string, draw: (d: Doc) => void): void {
  const d = new Doc(`u${id.replace(/[^a-z0-9]/g, "").slice(0, 10)}${(id.length * 7) % 97}-`);
  draw(d);
  writeFileSync(join(root, "figures", `unit-${id}.svg`), d.svg(id));
}
const all = Object.keys(TABLE).sort();
for (const id of all) build(id, TABLE[id]!);

addEntries(Object.fromEntries(all.map((id) => [`unit/${id}/figure`, `figures/unit-${id}.svg`])));
console.log(`wrote ${all.length} U2 unit figures`);
