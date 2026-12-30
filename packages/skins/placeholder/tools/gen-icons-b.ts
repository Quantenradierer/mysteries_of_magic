// Draws the wizardTrait, resource and level-badge icons (drawings/), the sources of the 3D icons (docs/art/pictures-3d.md).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { framed } from "./icon-kit.ts";
import { WIZARD_TRAITS, WIZARD_TRAIT_LOOK, RESOURCES, BADGE_LOOKS, badgeMotif } from "./icon-motifs-misc.ts";

const OUT = new URL("../drawings/", import.meta.url).pathname;
const DATA = new URL("../../../../data/core-content/content/", import.meta.url).pathname;
const ids = (f: string): string[] => (JSON.parse(readFileSync(`${DATA}${f}`, "utf8")) as { id: string }[]).map((e) => e.id.replace(/^core:[A-Za-z]+\//, ""));
const wrap = (s: number, fn: (p: never) => void) => (p: { at: (x: number, y: number, s: number, r: number, f: () => void) => void }) => p.at(24, 24, s, 0, () => fn(p as never));
for (const d of ["wizardTraits", "ui"]) mkdirSync(`${OUT}${d}`, { recursive: true });

function same(label: string, have: string[], want: string[]): void {
  const a = [...have].sort().join(",");
  const b = [...want].sort().join(",");
  if (a !== b) throw new Error(`${label}: data ids differ from motif table\n data: ${a}\n table: ${b}`);
}
same("wizardTraits", ids("wizard-traits.json"), Object.keys(WIZARD_TRAITS));

for (const [id, [tint, m]] of Object.entries(WIZARD_TRAITS)) {
  writeFileSync(`${OUT}wizard-traits/${id}.svg`, framed(`r-${id}`, WIZARD_TRAIT_LOOK(tint), wrap(1.45, m as never) as never, "t"));
}
for (const [id, [look, m]] of Object.entries(RESOURCES)) {
  writeFileSync(`${OUT}ui/res-${id}.svg`, framed(`x-${id}`, look, wrap(1.35, m as never) as never, "x"));
}
BADGE_LOOKS.forEach((look, i) => {
  const lv = i + 1;
  writeFileSync(`${OUT}ui/badge-${lv}.svg`, framed(`g-${lv}`, look, wrap(1.5, badgeMotif(lv) as never) as never, "g"));
});
