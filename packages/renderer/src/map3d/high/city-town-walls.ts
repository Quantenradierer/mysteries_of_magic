// High-detail walled town (docs/art/high-detail.md): octagonal fortified curtain wall with 10-sided towers and arched
// gatehouse enclosing half-timbered houses, striped market stalls, garden trees, and a town hall with gilded clock tower.
import type { Kit, ModelGeometry } from "../kit";
import { cityModel } from "../places";
import { gable, still } from "../places/parts";
import {
  blend,
  block,
  CircleGeometry,
  COBBLE,
  crystal,
  drum,
  flagHi,
  framedWindow,
  gardenTreeHi,
  GOLD,
  gothicWindow,
  ground,
  HALF,
  IRON,
  LIGHT,
  panel,
  pitched,
  quarterHi,
  shade,
  shape,
  steepleHi,
  tiles,
  wallsHi,
  way,
  WOOD,
} from "./cities-shared";

export const limit = 8000;
export const low = (banner: number): ModelGeometry => cityModel("town", banner, true);

function buildTown(k: Kit, banner: number, roof: number, hidden: boolean): void {
  ground(k, 0.47, COBBLE, { sides: 30, seed: 36, wild: 0.012 });
  k.group({ y: 0.028 }, () => {
    // Paved market street from gate to town hall with flagstones & street lanterns.
    way(k, [[0, 0.46], [0.01, 0.34], [0, 0.22], [0, 0.06]], 0.1, 0xd6cab2);
    for (let i = 0; i < 6; i++) {
      const z = 0.085 + i * 0.052;
      k.add(block(0.068, 0.006, 0.036), i % 2 ? 0xe0d5bf : 0xd0c4ac, { x: i % 2 ? 0.004 : -0.004, y: 0.004, z });
    }
    for (const s of [-1, 1]) {
      k.group({ x: s * 0.056, z: 0.155 }, () => {
        k.add(drum(0.005, 0.004, 0.052, 4, true), IRON);
        k.add(shape.gem(0.008), LIGHT, { y: 0.056, glow: true });
      });
    }

    quarterHi(k, 13, 0.385, HALF, 1, 0.108, roof, 37, { hidden }, (a) => Math.abs(a - HALF) < 0.3);
    quarterHi(k, 7, 0.23, HALF + 0.45, 0.95, 0.13, roof, 41, { hidden: false }, (a) => Math.abs(a - HALF) < 0.35);

    // Town Hall with stone plinth, corner pilasters, pitched roof, banners, and grand clock tower.
    k.group({ z: -0.05 }, () => {
      k.add(block(0.208, 0.022, 0.128), 0xb8af9c);
      k.add(block(0.2, 0.17, 0.12), 0xf0e2c2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(block(0.016, 0.165, 0.016), 0xe0d4bc, { x: sx * 0.095, z: sz * 0.055 });
      k.group({ y: 0.165 }, () => {
        k.add(pitched(0.224, 0.115, 0.16, 3, false, 0.012), tiles(roof, 0.115, 3, 0xe9dab8), { crisp: true });
        k.add(gable(0.23, 0.012, 0.02), shade(roof, 0.8), { y: 0.11 });
      });
      // Front hall portal, framed windows, and hanging banners.
      k.add(panel(0.036, 0.062), 0x5c381c, { z: 0.061 });
      k.add(panel(0.003, 0.06), 0x2a180c, { z: 0.0615 });
      for (const x of [-0.075, 0.075]) {
        framedWindow(k, 0.022, 0.05, WOOD, { x, y: 0.1, z: 0.0605 });
        k.add(block(0.03, 0.004, 0.005), GOLD, { x: x * 0.6, y: 0.15, z: 0.0615, shine: 0.5 });
        k.add(panel(0.026, 0.095), banner, { x: x * 0.6, y: 0.055, z: 0.0615 });
      }
      // Clock tower shaft, string courses, corbelled belfry parapet, corner spirelets, steeple, and 4 clock faces.
      k.add(block(0.09, 0.52, 0.09), (_x, y) => blend(0xb9b2a4, 0xe6e0d2, y / 0.4));
      for (const [y, w] of [[0.24, 0.098], [0.37, 0.102], [0.51, 0.114]] as const) {
        k.add(block(w, 0.018, w), 0xeee8da, { y });
      }
      for (const s of [-1, 1]) {
        for (const ox of [-0.028, 0.028]) {
          k.add(block(0.01, 0.018, 0.012), 0xcac2b2, { x: ox, y: 0.494, z: s * 0.048 });
          k.add(block(0.012, 0.018, 0.01), 0xcac2b2, { x: s * 0.048, y: 0.494, z: ox });
        }
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          k.add(crystal(0.011, 0.062, 4, 0.6), 0xe6e0d2, { x: sx * 0.046, y: 0.52, z: sz * 0.046 });
        }
      }
      steepleHi(k, 0, 0.528, 0, 0.08, 0.225, roof);
      // 4 gilded clock faces with hour & minute hands + lower belfry arched windows.
      for (let i = 0; i < 4; i++) {
        k.group({ ry: i * HALF }, () => {
          k.add(new CircleGeometry(0.035, 12), GOLD, { y: 0.445, z: 0.0455, shine: 0.45 });
          k.add(new CircleGeometry(0.028, 12), 0xfff0b8, { y: 0.445, z: 0.0465, glow: true });
          k.add(panel(0.004, 0.02), 0x4a3420, { y: 0.445, z: 0.0472, rz: 0.5 });
          k.add(panel(0.0035, 0.014), 0x4a3420, { y: 0.445, z: 0.0473, rz: -1.1 });
          gothicWindow(k, 0.022, 0.048, 0xd8d0be, { y: 0.29, z: 0.046 });
        });
      }
    });

    // 4 Market Stalls with striped canopies, wooden counters, corner posts, and wares.
    for (const [x, z, c, t] of [
      [0.095, 0.125, banner, 0.2],
      [-0.095, 0.115, 0xf4ecd8, -0.2],
      [0.075, 0.215, 0xf4ecd8, -0.1],
      [-0.085, 0.21, banner, 0.15],
    ] as const) {
      k.group({ x, z, ry: t }, () => {
        for (let i = 0; i < 4; i++) k.add(gable(0.022, 0.028, 0.074), i % 2 ? 0xfff6e4 : c, { x: (i - 1.5) * 0.022, y: 0.052 });
        k.add(block(0.074, 0.03, 0.046), WOOD);
        k.add(block(0.078, 0.006, 0.05), 0xb88652, { y: 0.028 });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(block(0.006, 0.054, 0.006), shade(WOOD, 0.8), { x: sx * 0.034, z: sz * 0.02 });
      });
    }

    for (const [x, z, h] of [
      [0.16, 0.12, 0.13],
      [-0.155, 0.13, 0.14],
      [0.14, -0.14, 0.14],
      [-0.15, -0.13, 0.13],
    ] as const) {
      gardenTreeHi(k, x, z, h);
    }
  });
  flagHi(k, banner, 0.88, { z: -0.05 }, 0.18);
  for (const s of [-1, 1]) flagHi(k, banner, 0.3, { x: s * 0.075, z: 0.42 }, 0.12);
}

export const high = (banner: number): ModelGeometry =>
  still((k) => {
    const r = 0.47;
    const roof = shade(banner, 0.95);
    const scale = 0.94 * Math.min(1, (r - 0.035) / 0.44);
    k.group({ s: scale }, () => buildTown(k, banner, roof, true));
    wallsHi(k, r, roof, banner);
  });
