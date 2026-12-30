// The developer page of the two planes (`/planes.html` on the dev server; not part of the built game): one made-up land
// with every terrain, drawn as Solarius and as Lunarius. `?plane=lunarius` shows one plane alone, `?x=`, `?y=` and `?zoom=`
// set the view. `?models=high` or `low` sets the detail; `window.mystDetail` switches it and tells how far it is.
// `?battle=grassland` (or another terrain) shows a battle on it instead. `document.title` becomes "ready" when all is drawn.
import { createBattle3D, createMap3D, setModelDetail, type ModelDetail, type MapFeature, type MapPiece } from "../index";
import { TERRAIN_IDS, type PlaneName } from "../src/terrain-art";
import { WAY_RIVER, WAY_ROAD } from "../src/way-art";

const [W, H] = [48, 32];
const ask = new URLSearchParams(location.search);
const number = (name: string, or: number): number => Number(ask.get(name) ?? or);

const land = (x: number, y: number): (typeof TERRAIN_IDS)[number] => {
  const sea = Math.hypot((x - 13) / 11.5, (y - 12) / 9.5) + Math.sin(x * 0.9) * 0.06 + Math.cos(y * 1.1 + x * 0.4) * 0.07;
  if (sea > 1.12) return "ocean";
  if (sea > 0.98) return "shore";
  if (x === 16 && y === 7) return "volcano";
  if (y < 5) return "tundra";
  if (Math.abs(y - 8 - Math.sin(x * 0.8)) < 1.1 && x > 6 && x < 19) return "mountains";
  if (Math.abs(y - 10.5 - Math.sin(x * 0.8)) < 1.1 && x > 5 && x < 18) return "hills";
  if (Math.hypot(x - 8, y - 14) < 2.7) return "forest";
  if (Math.hypot(x - 19, y - 14) < 2.6) return "desert";
  if (Math.hypot(x - 13, y - 18) < 1.8) return "swamp";
  return "grassland";
};

function model(planeName: PlaneName) {
  const plane = planeName === "lunarius" ? 1 : 0;
  const terrain = new Map<number, number>();
  const visible: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (x > 27) continue;
      terrain.set(y * W + x, TERRAIN_IDS.indexOf(land(x, y)));
      if (x < 23) visible.push(y * W + x);
    }
  const blue = "#3a6fd8";
  const red = "#c23b3b";
  const piece = (id: number, x: number, y: number, more: Partial<MapPiece>): MapPiece => ({ id, x, y, plane, owner: 0, ...more }) as MapPiece;
  const units = [
    piece(1, 12, 13, { banner: blue, unit: "core:unit/human-spearmen" }), piece(2, 14, 15, { banner: blue, unit: "core:unit/human-cavalry" }),
    piece(3, 16, 12, { banner: red, unit: "core:unit/dark-elves-warlocks" }), piece(4, 9, 13, { banner: red, unit: "core:unit/trolls-spearmen" }),
    piece(5, 19, 14, { banner: blue, unit: "core:unit/elder-wyrm" }), piece(6, 10, 10, { banner: red, unit: "core:unit/dwarves-ironfists" }),
  ];
  const cities = [piece(100, 12, 15, { banner: blue, tier: "city" as never, walls: true }), piece(101, 16, 16, { banner: red })];
  const features = [["node-sorcery", 15, 13], ["node-nature", 10, 16], ["node-chaos", 18, 11], ["tower", 14, 12], ["lair", 18, 17]].map(([kind, x, y]) => ({ kind, x, y, plane }) as MapFeature);
  const ways = new Map<number, number>();
  for (let x = 12; x <= 16; x++) ways.set((x < 14 ? 15 : 16) * W + x, WAY_ROAD);
  ways.set(15 * W + 14, WAY_ROAD);
  for (let y = 12; y <= 22; y++) ways.set(y * W + 11, WAY_RIVER);
  return { width: W, height: H, terrain, visible, units, cities, ways, features, planeName, turn: number("turn", 1) };
}

/** Two small armies on a field of one terrain, with water in a corner. */
function battle(terrain: string, plane: number) {
  const [width, height] = [12, 10];
  const code = (id: string): number => TERRAIN_IDS.indexOf(id as (typeof TERRAIN_IDS)[number]);
  const field = { width, height, terrain: Array.from({ length: width * height }, (_, i) => code((i % width) + Math.floor(i / width) < 3 ? "shore" : terrain)), walls: [], gates: [] };
  const names = ["human-spearmen", "human-cavalry", "elder-wyrm", "trolls-spearmen", "dark-elves-warlocks", "dwarves-ironfists"];
  const combatants = names.map((_, i) => ({ unit: i + 1, side: i < 3 ? 0 : 1, at: { x: 3 + (i % 3) * 2, y: i < 3 ? 7 : 3 }, moves: 4, waiting: false, done: false, figures: i === 2 ? 1 : 4, wounds: 0, hits: 3, melee: 4, defence: 3, struck: false, ammo: 0 }));
  const view = { battle: 1, plane, x: 0, y: 0, field, sides: [{ seat: 0, units: [1, 2, 3] }, { seat: 1, units: [4, 5, 6] }], active: 0, turn: 1, combatants };
  return { view, kinds: new Map(names.map((n, i) => [i + 1, `core:unit/${n}`])) };
}

setModelDetail((ask.get("models") ?? "low") as ModelDetail);
const views: { modelProgress(): { high: number; waiting: number; land?: number } }[] = [];
Object.assign(window, { mystDetail: { set: setModelDetail, progress: () => views.map((v) => v.modelProgress()) } });
const planes = (ask.get("plane") ? [ask.get("plane")] : ["solarius", "lunarius"]) as PlaneName[];
document.body.style.cssText = "margin:0;display:flex;gap:4px;height:100vh;background:#000";
for (const plane of planes) {
  const host = document.createElement("div");
  host.style.cssText = "flex:1;min-width:0;height:100%;overflow:hidden;position:relative;--map-fit:1";
  document.body.append(host);
  const terrain = ask.get("battle");
  if (terrain) {
    const { view, kinds } = battle(terrain, plane === "lunarius" ? 1 : 0);
    const field = await createBattle3D(host);
    views.push(field);
    field.update(view as never, { unit: 1, kinds } as never);
    continue;
  }
  const map = await createMap3D(host, { tilesX: 20, tilesY: 14, skin: { assets: {} } as never, urls: {}, fitHost: true });
  views.push(map);
  map.update(model(plane));
  map.setView(number("x", 4), number("y", 4), number("zoom", 1));
}
setTimeout(() => (document.title = "ready"), 1500);
