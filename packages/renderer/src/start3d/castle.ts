// The castle behind the towers of the start screen: about eight times the triangles of the game's walled city, in whose place
// it stands. A ring of walls and towers with a gatehouse, houses in the ward, and a high hall among towers in the middle.
import type { Kit, ModelGeometry, Placed } from "../map3d/kit";
import { around, block, cottage, crystal, drum, faces, gable, gardenTree, GOLD, ground, HALF, LIGHT, outward, panel, pitched, shade, still, TAU, tiles, way, WOOD } from "../map3d/places/parts";
import { sheet, type V3 } from "../map3d/shapes";
import { lancet, roundTower, rubble } from "./stonework";

const WALL = [0xa89c94, 0xf4ecdf] as const;
const RING = 0.415;
const SIDES = 8;

function gatehouse(k: Kit, roof: readonly [number, number], banner: number): void {
  k.group({ z: RING * Math.cos(TAU / SIDES / 2) }, () => {
    rubble(k, 0.13, 0.23, 0.085, [0.026, 0.02], ...WALL, 71, 0.6);
    k.add(block(0.142, 0.012, 0.097), WALL[1], { y: 0.226 });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.add(block(0.017, 0.022, 0.012), WALL[1], { x: (i - 2) * 0.03, y: 0.238, z: s * 0.041 });
    for (const s of [-1, 1]) roundTower(k, { x: s * 0.083, z: 0.022, r: 0.036, h: 0.27, peak: 0.12, n: 8, wall: WALL, roof, windows: [[HALF, 0.45], [HALF, 0.68]] });
    // The gate: arch stones, the dark behind them, a grille half way up, and the bridge before it.
    k.add(faces([[[-0.033, 0, 0], [0.033, 0, 0], [0.033, 0.08, 0], [0.02, 0.112, 0], [0, 0.124, 0], [-0.02, 0.112, 0], [-0.033, 0.08, 0]]]), 0x2a1c20, { z: 0.0495 });
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      k.add(block(0.014, 0.016, 0.014), shade(WALL[1], i % 2 ? 0.9 : 1.02), { x: Math.cos(a) * 0.037, y: 0.076 + Math.sin(a) * 0.046, z: 0.049, rz: a - HALF });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add(block(0.013, 0.018, 0.014), shade(WALL[1], i % 2 ? 0.9 : 1.02), { x: s * 0.037, y: i * 0.02, z: 0.049 });
    for (let i = -3; i <= 3; i++) k.add(block(0.0028, 0.07, 0.003), 0x6b7079, { x: i * 0.009, y: 0.048, z: 0.0505, shine: 0.4 });
    for (let i = 0; i < 3; i++) k.add(block(0.064, 0.0028, 0.003), 0x6b7079, { y: 0.056 + i * 0.018, z: 0.051, shine: 0.4 });
    for (const s of [-1, 1]) k.add(panel(0.02, 0.07), banner, { x: s * 0.022, y: 0.145, z: 0.0515, glow: true });
    lancetAt(k, 0, 0.158, 0.049, 0.018, 0.045);
  });
}

const lancetAt = (k: Kit, x: number, y: number, z: number, w: number, h: number, ry = 0): void => void k.group({ x, y, z, ry }, () => lancet(k, w, h, shade(WALL[1], 0.94), LIGHT));

/** The hall with its steep roof, buttresses and tall windows. */
function hall(k: Kit, roof: readonly [number, number]): void {
  k.group({ y: 0.06, z: -0.02 }, () => {
    const [w, d, h] = [0.15, 0.25, 0.19];
    for (const [ry, wide, deep, seed] of [[0, w, d, 1], [Math.PI, w, d, 2], [HALF, d, w, 3], [-HALF, d, w, 4]] as const) k.group({ ry }, () => rubble(k, wide, h, deep, [0.03, 0.024], ...WALL, seed, 0.4));
    k.group({ y: h, ry: HALF }, () => k.add(pitched(d * 1.06, 0.15, w * 1.3, 8, true, 0.008), tiles(roof[1], 0.15, 8, shade(WOOD, 1.1)), { crisp: true, shine: 0.15 }));
    k.add(gable(w, 0.135, 0.02), WALL[1], { y: h, z: d / 2 - 0.012 });
    for (const s of [-1, 1])
      for (const z of [-0.09, -0.03, 0.03, 0.09]) {
        k.add(block(0.016, h * 0.86, 0.016), shade(WALL[1], 0.95), { x: s * (w / 2 + 0.006), z: z + 0.03 });
        k.add(block(0.022, 0.05, 0.02), shade(WALL[0], 1.1), { x: s * (w / 2 + 0.007), z: z + 0.03 });
        lancetAt(k, s * (w / 2 + 0.001), 0.06, z, 0.02, 0.085, s * HALF);
      }
    for (const x of [-0.042, 0, 0.042]) lancetAt(k, x, 0.095 + (x ? 0 : 0.012), d / 2 + 0.001, 0.022, 0.08);
    lancetAt(k, 0, h + 0.026, d / 2 + 0.001, 0.017, 0.05);
    k.add(panel(0.04, 0.062), 0x5b3a22, { z: d / 2 + 0.0075 });
    // Steps up to its door.
    for (let i = 0; i < 6; i++) k.add(block(0.085 - i * 0.004, 0.012, 0.014), shade(WALL[1], 0.86 + (i % 2) * 0.06), { y: -0.06 + i * 0.01, z: d / 2 + 0.075 - i * 0.012 });
  });
}

const FLAG_COLS = [0, 0.14, 0.28, 0.42, 0.56, 0.71, 0.86, 1];

/** A castle flag with extra segments along its length so it ripples smoothly in the wind. */
function flowingFlag(k: Kit, banner: number, h: number, at: Placed = {}, w = 0.16): void {
  k.group(at, () => {
    k.add(drum(0.009, 0.007, h, 4, true), WOOD);
    const row = (y: number): V3[] => FLAG_COLS.map((t) => [0.006 + t * w, y - t * w * 0.12 + Math.sin(t * 5.5) * w * 0.03, Math.sin(t * 5.5) * w * 0.12]);
    k.add(sheet([row(h), row(h - w * 0.62)], 0), (x) => shade(banner, 1.04 - Math.max(0, Math.sin(((x - 0.006) / w) * 5.5 + 0.6)) * 0.26), { glow: true });
    k.add(sheet([row(h).reverse(), row(h - w * 0.62).reverse()], 0), (x) => shade(banner, 0.84 + Math.max(0, Math.sin(((x - 0.006) / w) * 5.5 + 0.6)) * 0.2), { glow: true });
    k.add(crystal(0.013, 0.03, 4, 0.6), GOLD, { y: h - 0.004 });
  });
}
/** One unit wide, standing at y = 0, its gate towards +z. */
export function buildCastle(k: Kit, banner: number): void {
  const roof = [shade(banner, 0.72), shade(banner, 1.18)] as const;
  ground(k, 0.47, 0x8f9a58, { sides: 48, seed: 12, wild: 0.03 });
  way(k, [[0, 0.46], [0, 0.4], [0.01, 0.32], [0, 0.24], [0, 0.18]], 0.07, 0xcbbd9d, 0.034);
  k.group({ y: 0.02 }, () => {
    const far = RING * Math.cos(TAU / SIDES / 2);
    const long = 2 * RING * Math.sin(TAU / SIDES / 2);
    around(SIDES, 1, (x, z, a, i) => {
      roundTower(k, { x: x * RING, z: z * RING, r: 0.041, h: 0.2 + (i % 2) * 0.03, peak: 0.13, n: 8, rows: 6, wall: WALL, roof, windows: [[a - 0.45, 0.55], [a + 0.45, 0.55]] });
      const b = a + TAU / SIDES / 2;
      if (i === 1) return;
      k.group({ x: Math.cos(b) * far, z: Math.sin(b) * far, ry: outward(b) }, () => {
        rubble(k, long, 0.135, 0.034, [0.036, 0.024], ...WALL, 20 + i);
        k.add(block(long, 0.008, 0.044), WALL[1], { y: 0.133 });
        for (let j = 0; j < 9; j++) k.add(block(0.017, 0.02, 0.01), WALL[1], { x: ((j + 0.5) / 9 - 0.5) * long * 0.86, y: 0.141, z: 0.016 });
        for (const x of [-0.05, 0.05]) k.add(panel(0.0055, 0.034), 0x2c2622, { x, y: 0.07, z: 0.0232 });
      });
    }, HALF - (TAU * 1.5) / SIDES);
    gatehouse(k, roof, banner);

    // The ward: houses against the walls, trees between them.
    for (const [a, r, w] of [[0.15, 0.29, 0.1], [2.4, 0.3, 0.1], [3.8, 0.29, 0.1], [5.5, 0.29, 0.095]] as const)
      cottage(k, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: outward(a) + Math.PI, y: 0.01 }, { w, d: 0.075, h: 0.06, rise: 0.06, roof: shade(banner, 0.9 + w), chimney: true, fine: 2 });
    for (const [x, z, h] of [[0.12, 0.27, 0.1], [-0.13, 0.25, 0.11], [-0.24, 0.02, 0.1], [0.25, -0.03, 0.09], [0.1, -0.31, 0.1]] as const) gardenTree(k, x, z, h);

    // The rock in the middle carries the hall and its towers, each of another height.
    k.group({ y: -0.02 }, () => ground(k, 0.19, 0xa59a8c, { sides: 28, top: 0.085, seed: 4, wild: 0.05 }));
    hall(k, roof);
    const windows = (h: number): [number, number][] => [[HALF, 0.35], [HALF + 0.5, 0.6], [HALF, 0.78], [HALF - 1.2, 0.66], ...(h > 0.45 ? [[HALF + 1.6, 0.7] as [number, number]] : [])];
    for (const [x, z, r, h, peak] of [[0, -0.15, 0.062, 0.5, 0.24], [-0.095, 0.085, 0.036, 0.36, 0.17], [0.095, 0.085, 0.036, 0.4, 0.18], [0.115, -0.11, 0.032, 0.32, 0.15], [-0.115, -0.09, 0.034, 0.44, 0.17]] as const)
      roundTower(k, { x, y: 0.04, z, r, h, peak, wall: WALL, roof, n: r > 0.05 ? 12 : 8, rows: Math.round(h / 0.033), windows: windows(h) });
  });
  flowingFlag(k, banner, 0.12, { y: 0.8, z: -0.15 }, 0.11);
  for (const s of [-1, 1]) flowingFlag(k, banner, 0.09, { x: s * 0.083, y: 0.41, z: RING * Math.cos(TAU / SIDES / 2) + 0.022 }, 0.07);
  k.add(block(0.01, 0.01, 0.01), GOLD, { y: 0.8, z: -0.15 });
}

export const castle = (banner: number): ModelGeometry => still((k) => buildCastle(k, banner));
