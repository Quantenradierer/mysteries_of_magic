// The overland-map settlements (six tiers): `node tools/gen-town-figures.ts` from this folder.
// Each is a dense, unified settlement on a soft ground patch that reads on grass, snow, sand and Lunarius terrain.
// Authored in a 100 x 100 box, shown in one 48 px tile; light from the top left. The owner's flag is drawn by the renderer.
import { grade } from "./figure-kit.ts";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Art, P } from "./city-kit.ts";
import { mix, n } from "./figure-kit.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOFS = [P.terra, P.slate, "#b9663f", P.thatch, "#8a4a3a"];
const WALLS = [P.plaster, "#d9c9a3", "#e8dcc2", "#cdbd9a"];

/** A soft earth patch with a pale rim: layered translucent ellipses (no filters). */
function patch(a: Art, cx: number, cy: number, rx: number, ry: number): void {
  const layers: Array<[number, string, number]> = [[1.0, "#2a2418", 0.12], [0.94, "#5c4c33", 0.22], [0.86, "#8a7650", 0.5], [0.72, "#a08a60", 0.55], [0.5, "#b39d72", 0.45]];
  for (const [k, c, o] of layers) a.add(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx * k)}" ry="${n(ry * k)}" fill="${c}" opacity="${o}"/>`);
  a.add(`<ellipse cx="${n(cx - rx * 0.12)}" cy="${n(cy - ry * 0.2)}" rx="${n(rx * 0.5)}" ry="${n(ry * 0.4)}" fill="#e6d6a8" opacity="0.22"/>`);
}

/** A cottage standing with its feet on gy. */
function home(a: Art, cx: number, gy: number, w: number, h: number, i: number, o: { roofH?: number; lit?: boolean } = {}): void {
  const x = cx - w / 2;
  const roofH = o.roofH ?? w * 0.6;
  a.add(`<ellipse cx="${n(cx + w * 0.22)}" cy="${n(gy + 0.8)}" rx="${n(w * 0.66)}" ry="${n(w * 0.16)}" fill="#1b2a18" opacity="0.28"/>`);
  a.block(x, w, h, WALLS[i % WALLS.length]!, gy);
  a.gable(x, w, gy - h, roofH, ROOFS[i % ROOFS.length]!, w * 0.14);
  a.door(cx - w * 0.1, w * 0.2, h * 0.62, "#4b3220", gy);
  if (w > 14) a.win(x + w * 0.1, gy - h * 0.8, w * 0.17, h * 0.34, o.lit === false ? "#c9b88a" : "#ffd982");
  if (w > 14) a.win(x + w * 0.73, gy - h * 0.8, w * 0.17, h * 0.34);
}

function tall(a: Art, cx: number, gy: number, w: number, h: number, roof: string, spire: number): void {
  const x = cx - w / 2;
  a.add(`<ellipse cx="${n(cx + w * 0.3)}" cy="${n(gy + 0.8)}" rx="${n(w * 0.9)}" ry="${n(w * 0.2)}" fill="#1b2a18" opacity="0.3"/>`);
  a.block(x, w, h, P.stone, gy);
  a.cone(cx, w + 3, gy - h, spire, roof);
  a.win(cx - 1.6, gy - h * 0.7, 3.2, 6);
  a.win(cx - 1.6, gy - h * 0.38, 3.2, 6);
}

function wallRun(a: Art, x1: number, x2: number, gy: number, h: number): void {
  a.block(x1, x2 - x1, h, P.stone, gy);
  for (let x = x1; x < x2 - 2; x += 5) a.add(`<rect x="${n(x)}" y="${n(gy - h - 2.4)}" width="2.8" height="2.6" fill="${a.side(P.stone)}" stroke="${mix(P.stone, "#000", 0.4)}" stroke-width="0.3"/>`);
}

function keepTower(a: Art, cx: number, gy: number, w: number, h: number, roof: string): void {
  const x = cx - w / 2;
  a.add(`<ellipse cx="${n(cx + w * 0.3)}" cy="${n(gy + 0.8)}" rx="${n(w * 0.85)}" ry="${n(w * 0.2)}" fill="#1b2a18" opacity="0.3"/>`);
  a.block(x, w, h, P.stone, gy);
  a.cone(cx, w + 4, gy - h, w * 0.9, roof);
  a.add(`<rect x="${n(cx - 0.8)}" y="${n(gy - h * 0.7)}" width="1.6" height="${n(h * 0.22)}" fill="#2b2218" opacity="0.8"/>`);
}

function tree(a: Art, x: number, gy: number, s: number): void {
  a.add(`<ellipse cx="${n(x + 3 * s)}" cy="${n(gy)}" rx="${n(6 * s)}" ry="${n(1.8 * s)}" fill="#1b2a18" opacity="0.3"/>`);
  a.add(`<rect x="${n(x - 0.8 * s)}" y="${n(gy - 6 * s)}" width="${n(1.6 * s)}" height="${n(6 * s)}" fill="#5b3c24"/>`);
  a.add(`<ellipse cx="${n(x)}" cy="${n(gy - 10 * s)}" rx="${n(5.6 * s)}" ry="${n(6.6 * s)}" fill="${a.grad([[0, "#7fb35e"], [1, "#2f6a34"]], 0.2, 0, 0.8, 1)}"/>`);
}

function crate(a: Art, x: number, gy: number): void {
  a.add(`<rect x="${n(x)}" y="${n(gy - 4)}" width="5" height="4" fill="${a.side(P.wood)}" stroke="#3a2614" stroke-width="0.4"/><path d="M${n(x)} ${n(gy - 2)}h5" stroke="#3a2614" stroke-width="0.3"/>`);
}

function well(a: Art, cx: number, gy: number): void {
  a.add(`<ellipse cx="${n(cx)}" cy="${n(gy)}" rx="4" ry="1.5" fill="#1b2a18" opacity="0.3"/>`);
  a.add(`<path d="M${n(cx - 3)} ${n(gy)}V${n(gy - 4)}A3 1.2 0 0 1 ${n(cx + 3)} ${n(gy - 4)}V${n(gy)}Z" fill="${a.side(P.stone)}" stroke="#555" stroke-width="0.4"/><ellipse cx="${n(cx)}" cy="${n(gy - 4)}" rx="3" ry="1.2" fill="#2a4e7a"/>`);
}

function fence(a: Art, x1: number, x2: number, gy: number): void {
  for (let x = x1; x <= x2; x += 3.2) a.add(`<rect x="${n(x)}" y="${n(gy - 4)}" width="1" height="4" fill="${P.wood}"/>`);
  a.add(`<path d="M${n(x1)} ${n(gy - 2.6)}H${n(x2 + 1)}" stroke="${P.woodD}" stroke-width="0.8"/>`);
}

const out: Record<string, string> = {};
const finish = (a: Art, name: string, file: string): void => {
  out[file] = a.svg(name).replace("<svg ", '<svg width="256" height="256" ');
};

{
  const a = new Art("o");
  patch(a, 50, 76, 46, 20);
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const x = 12 + t * 76;
    const y = 58 + Math.sin(t * Math.PI) * -5;
    a.add(`<path d="M${n(x - 1.8)} ${n(y + 6)}V${n(y - 5)}L${n(x)} ${n(y - 8)}L${n(x + 1.8)} ${n(y - 5)}V${n(y + 6)}Z" fill="${a.side(i % 2 ? P.woodD : P.wood)}" stroke="#2e1d10" stroke-width="0.4"/>`);
  }
  a.add(`<ellipse cx="50" cy="72" rx="22" ry="4" fill="#1b2a18" opacity="0.28"/>`);
  a.add(`<path d="M24 76L50 30L76 76Z" fill="${a.grad([[0, "#fbf3dc"], [1, "#d3c6a2"]], 0, 0, 1, 1)}" stroke="#7d6e4c" stroke-width="0.7" stroke-linejoin="round"/>`);
  a.add(`<path d="M50 30L76 76H56Z" fill="#a89a74" opacity="0.85"/>`);
  a.add(`<path d="M50 76L50.6 54L63 76Z" fill="#3b2a1a"/>`);
  a.add(`<path d="M50 30V20" stroke="#4b3a2a" stroke-width="1.2"/>`);
  crate(a, 14, 82);
  crate(a, 20, 85);
  a.add(`<circle cx="78" cy="84" r="9" fill="${a.rad([[0, "#ffb347", 0.7], [1, "#ffb347", 0]])}"/><path d="M75 86l3 -6l3 6Z" fill="#e9692c"/><path d="M76.5 86l1.5 -4l1.5 4Z" fill="#ffd36a"/>`);
  finish(a, "Outpost", "figures/city-outpost.svg");
}
{
  const a = new Art("h");
  patch(a, 50, 74, 46, 21);
  tree(a, 12, 70, 1.1);
  home(a, 62, 66, 22, 13, 1);
  home(a, 36, 76, 28, 16, 0);
  home(a, 70, 86, 24, 14, 2);
  tree(a, 90, 78, 0.9);
  fence(a, 12, 24, 88);
  crate(a, 46, 90);
  finish(a, "Hamlet", "figures/city-hamlet.svg");
}
{
  const a = new Art("v");
  patch(a, 50, 72, 47, 23);
  tree(a, 9, 66, 1);
  home(a, 28, 62, 18, 11, 1);
  home(a, 54, 60, 20, 12, 3);
  home(a, 80, 64, 18, 11, 2);
  home(a, 20, 80, 24, 14, 0);
  well(a, 50, 78);
  home(a, 78, 84, 28, 16, 4);
  tree(a, 92, 80, 0.9);
  tree(a, 40, 92, 0.7);
  finish(a, "Village", "figures/city-village.svg");
}
{
  const a = new Art("t");
  patch(a, 50, 70, 48, 25);
  tall(a, 50, 54, 11, 26, P.blue, 17);
  home(a, 22, 58, 18, 11, 1);
  home(a, 78, 58, 18, 11, 2);
  home(a, 36, 68, 18, 11, 3);
  home(a, 64, 68, 20, 12, 0);
  tree(a, 8, 70, 0.9);
  home(a, 16, 82, 22, 13, 4);
  home(a, 44, 84, 24, 14, 1);
  home(a, 74, 86, 26, 15, 2);
  tree(a, 93, 76, 0.8);
  well(a, 58, 92);
  finish(a, "Town", "figures/city-town.svg");
}
{
  const a = new Art("c");
  patch(a, 50, 68, 49, 28);
  wallRun(a, 6, 94, 52, 9);
  keepTower(a, 10, 54, 8, 17, P.terra);
  keepTower(a, 90, 54, 8, 17, P.terra);
  tall(a, 50, 50, 14, 30, P.blue, 20);
  home(a, 28, 62, 16, 10, 1);
  home(a, 72, 62, 16, 10, 2);
  tall(a, 30, 54, 8, 20, P.terra, 12);
  tall(a, 70, 54, 8, 20, P.terra, 12);
  home(a, 40, 72, 16, 10, 3);
  home(a, 62, 72, 16, 10, 0);
  home(a, 20, 80, 22, 13, 4);
  home(a, 80, 80, 22, 13, 1);
  wallRun(a, 4, 40, 92, 7);
  wallRun(a, 60, 96, 92, 7);
  a.block(40, 20, 12, P.stone, 94);
  a.add(`<path d="M44 94V86A6 6 0 0 1 56 86V94Z" fill="#3b2a1a" stroke="#241608" stroke-width="0.6"/><path d="M44 88H56M50 80V94" stroke="#6b4a2a" stroke-width="0.5"/>`);
  for (const x of [40, 46, 52, 57]) a.add(`<rect x="${x}" y="79.6" width="3" height="2.8" fill="${a.side(P.stone)}" stroke="#555" stroke-width="0.3"/>`);
  finish(a, "City", "figures/city-city.svg");
}
{
  const a = new Art("f");
  patch(a, 50, 70, 49, 27);
  // Outer curtain wall and gatehouse.
  wallRun(a, 4, 96, 80, 14);
  keepTower(a, 8, 84, 13, 32, P.slate);
  keepTower(a, 92, 84, 13, 32, P.slate);
  // Inner keep rising behind.
  a.block(30, 40, 22, P.stoneD, 66);
  for (const x of [30, 37, 44, 51, 58, 65]) a.add(`<rect x="${x}" y="61.6" width="4" height="3" fill="${a.side(P.stone)}" stroke="#444" stroke-width="0.3"/>`);
  keepTower(a, 32, 68, 11, 30, P.blue);
  keepTower(a, 68, 68, 11, 30, P.blue);
  tall(a, 50, 56, 14, 30, P.blue, 22);
  a.win(44, 48, 3, 6);
  a.win(53, 48, 3, 6);
  // Gatehouse.
  a.block(38, 24, 24, P.stone, 90);
  for (const x of [38, 44, 50, 56]) a.add(`<rect x="${x}" y="63.6" width="5" height="3" fill="${a.side(P.stone)}" stroke="#444" stroke-width="0.3"/>`);
  a.add(`<path d="M43 90V78A7 7 0 0 1 57 78V90Z" fill="#2c1e12" stroke="#1a0f06" stroke-width="0.7"/>`);
  for (const x of [46, 50, 54]) a.add(`<path d="M${x} 72V90" stroke="#7b7f88" stroke-width="0.7"/>`);
  a.add(`<path d="M43 80H57M43 85H57" stroke="#7b7f88" stroke-width="0.6"/>`);
  a.add(`<path d="M14 94H86" stroke="#1b2a18" stroke-width="1.6" opacity="0.2"/>`);
  finish(a, "Fortress", "figures/city-fortress.svg");
}

for (const [file, svg] of Object.entries(out)) writeFileSync(join(root, file), svg.replace(/#([0-9a-f]{6})\b/gi, grade));
console.log(`wrote ${Object.keys(out).length} town figures`);
