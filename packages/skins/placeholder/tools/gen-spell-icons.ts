// Draws drawings/spells/<id>.svg, the sources of the 3D icons (docs/art/pictures-3d.md), for all spells of the six realms and registers spell/<id>/icon plus spell/<realm>/icon in manifest.json.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { icon, type RealmId } from "./spell-kit.ts";
import { ARCANE } from "./spell-motifs-arcane.ts";
import { LIFE } from "./spell-motifs-life.ts";
import { DEATH } from "./spell-motifs-death.ts";
import { CHAOS } from "./spell-motifs-chaos.ts";
import { NATURE } from "./spell-motifs-nature.ts";
import { SORCERY } from "./spell-motifs-sorcery.ts";

const ROOT = new URL("../", import.meta.url).pathname;
const DATA = new URL("../../../../data/core-content/content/", import.meta.url).pathname;
const TABLES: Record<RealmId, Record<string, (p: never) => void>> = { arcane: ARCANE, life: LIFE, death: DEATH, chaos: CHAOS, nature: NATURE, sorcery: SORCERY } as never;

mkdirSync(`${ROOT}drawings/spells`, { recursive: true });
const keys: Record<string, string> = {};
for (const realm of Object.keys(TABLES) as RealmId[]) {
  const list = JSON.parse(readFileSync(`${DATA}spells-${realm}.json`, "utf8")) as { id: string }[];
  const table = TABLES[realm];
  const seen = new Set<string>();
  for (const s of list) {
    const id = s.id.replace("core:spell/", "");
    const m = table[id];
    if (!m) throw new Error(`no motif for ${realm}/${id}`);
    seen.add(id);
    writeFileSync(`${ROOT}drawings/spells/${id}.svg`, icon(id, realm, m as never));
    keys[`spell/${id}/icon`] = `spells/${id}.webp`;
  }
  for (const id of Object.keys(table)) if (!seen.has(id)) throw new Error(`motif for unknown spell ${realm}/${id}`);
  // realm fallback: a bare frame with the realm emblem is the first spell of the realm table; use a dedicated file
  writeFileSync(`${ROOT}drawings/spells/realm-${realm}.svg`, icon(`realm-${realm}`, realm, (p) => { const c = realm === "life" ? "#a8741a" : "#ffffff"; p.rune(24, 24, 13, c); p.star(24, 24, 5, 5, c); }));
  keys[`spell/${realm}/icon`] = `spells/realm-${realm}.webp`;
}

const mp = `${ROOT}manifest.json`;
const lines = readFileSync(mp, "utf8").split("\n");
if (Object.entries(keys).every(([k, v]) => lines.some((l) => l.includes(`"${k}": "${v}"`)))) process.exit(0);
const own = /^\s*"spell\//;
const kept = lines.filter((l) => !own.test(l));
const last = kept.reduce((a, l, i) => (/^\s*"(unit|city|terrain|ui|sfx|feature)\/[^"]*":\s*"[^"]*",?\s*$/.test(l) ? i : a), -1);
const indent = (kept[last].match(/^\s*/) ?? [""])[0];
const add = Object.entries(keys).map(([k, v]) => `${indent}"${k}": "${v}",`);
if (!/,\s*$/.test(kept[last])) kept[last] = kept[last].replace(/\s*$/, ",");
kept.splice(last + 1, 0, ...add);
let out = kept.join("\n");
// the last entry in the object must not carry a comma
out = out.replace(/,(\s*\n\s*\})/, "$1");
JSON.parse(out);
writeFileSync(mp, out);
console.log(`wrote ${Object.keys(keys).length} spell keys`);
