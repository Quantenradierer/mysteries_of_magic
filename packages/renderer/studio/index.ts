// The picture studio (docs/art/pictures-3d.md): `/studio.html` on the dev server. `window.mystStudio.shoot(file)` returns one
// picture as a data URL; `packages/client-web/scripts/render-pictures.mjs` writes them all into the skin.
import { model, type Shot, shoot } from "./stage";
import { catalogue, type Entry } from "../src/map3d/catalogue";
import { BUILDINGS, buildUnit, buildingIcon, citizen, ITEMS, itemShot, RACES, raceShot, spriteShot, summonShot, unitShot } from "./figures";
import { DRAWINGS, reliefShot } from "./relief";
import { type Cast, EVENTS, SCENES } from "./scenes";
import { portrait, portraitAnimation, type PortraitLoop, STRANGERS, WIZARDS, type Wizard } from "./wizards";

/** File in `packages/skins/placeholder/` to its picture. */
export const PICTURES = new Map<string, () => Shot | Promise<Shot>>();
const WIZARD_LOOPS = new Map<string, { wizard: Wizard; seed: number }>();
Object.entries(WIZARDS).forEach(([id, w], i) => {
  PICTURES.set(`wizards/${id}.webp`, () => portrait(w, i));
  WIZARD_LOOPS.set(`wizards/${id}.webp`, { wizard: w, seed: i });
});
STRANGERS.forEach((w, i) => {
  PICTURES.set(`wizards/stranger-${i}.webp`, () => portrait(w, i + 40));
  WIZARD_LOOPS.set(`wizards/stranger-${i}.webp`, { wizard: w, seed: i + 40 });
});


const content = (import.meta as unknown as { glob(pattern: string, options: object): Record<string, unknown> }).glob("../../../data/core-content/content/*.json", { eager: true, import: "default" });
const ids = new Set<string>();
const search = (v: unknown): void => {
  if (Array.isArray(v)) v.forEach(search);
  else if (v && typeof v === "object") {
    const { id } = v as { id?: unknown };
    if (typeof id === "string" && /^core:unit\/[^/]+$/.test(id)) ids.add(id);
    Object.values(v).forEach(search);
  }
};
Object.values(content).forEach(search);
const entries = new Map<string, Entry>(catalogue([...ids].map((id) => ({ id, figures: 1 }))).map((e) => [`${e.group}/${e.name}`, e]));
for (const [key, e] of entries) if (key.startsWith("Units/")) PICTURES.set(`units/${e.name}.webp`, () => unitShot(e));
for (const race of RACES) PICTURES.set(`races/${race}.webp`, () => raceShot(race, entries.get(`Building blocks/body ${race}`)!));
for (const name of DRAWINGS.keys()) {
  const [folder, id] = name.split("/") as [string, string];
  const beast = folder === "spells" ? entries.get(`Units/${id}`) : undefined;
  PICTURES.set(`${name}.webp`, () => (beast ? summonShot(id, beast) : reliefShot(name)));
}
/** Spires and wide yards that do not fit the picture at the scale of the others. */
const WIDE = new Set(["wizards-guild", "cathedral", "parthenon", "sawmill", "stables"]);
for (const [id, make] of Object.entries(BUILDINGS)) {
  PICTURES.set(`buildings/${id}.webp`, () => buildingIcon(id, make));
  if (id !== "housing" && id !== "trade-goods") PICTURES.set(`city/sprites/${id}.webp`, () => spriteShot(make, WIDE.has(id) ? 1.52 : undefined));
}
for (const id of Object.keys(ITEMS)) PICTURES.set(`item/${id}.webp`, () => itemShot(id));
const troops = new Map<string, ReturnType<typeof model>>();
const cast: Cast = {
  unit(name, banner = 0x3a6fd8) {
    const key = `${name} ${banner}`;
    if (!troops.has(key)) troops.set(key, model(buildUnit(entries.get(`Units/${name}`)!, banner)));
    return troops.get(key)!.clone();
  },
  citizen(kind) {
    if (!troops.has(kind)) troops.set(kind, citizen(kind));
    return troops.get(kind)!.clone();
  },
};
for (const [id, make] of Object.entries(EVENTS)) PICTURES.set(`event/${id}.webp`, () => make(cast));
for (const [id, make] of Object.entries(SCENES)) PICTURES.set(`scene/${id}.webp`, () => make(cast));

let activeLoop: PortraitLoop | undefined;

const api = {
  names: (): string[] => [...PICTURES.keys()],
  wizardNames: (): string[] => [...WIZARD_LOOPS.keys()],
  shoot: async (name: string, quality = 0.86): Promise<string> => shoot(await PICTURES.get(name)!()).toDataURL("image/webp", quality),
  beginLoop: (name: string): void => {
    activeLoop?.dispose();
    const spec = WIZARD_LOOPS.get(name);
    if (!spec) throw new Error(`Unknown wizard loop: ${name}`);
    activeLoop = portraitAnimation(spec.wizard, spec.seed);
  },
  shootFrame: (t: number): string => {
    if (!activeLoop) throw new Error("No active wizard loop");
    return shoot(activeLoop.frame(t)).toDataURL("image/png");
  },
  endLoop: (): void => {
    activeLoop?.dispose();
    activeLoop = undefined;
  },
};
(window as unknown as { mystStudio: typeof api }).mystStudio = api;
document.body.textContent = `Picture studio: ${PICTURES.size} pictures`;
