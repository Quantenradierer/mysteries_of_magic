// High-detail battlefield volcanic lava vent (limit 2,000): jagged basalt caldera rim with inner magma
// underglow and fissures, swirling incandescent convection pool, flat ember-rimmed crust rafts, and bubbles.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { boulder } from "../places/parts";
import { plate, sheet, type V3 } from "../shapes";

const TAU = Math.PI * 2;

/** Adds a flat irregular cooled-lava crust slab drifting on the lava with ember-lit edges and dark basalt top. */
function crustSlab(k: Kit, x: number, z: number, r: number, sides: number, seed: number): void {
  const rot = seed * 1.1;
  const outline: [number, number][] = Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * TAU + rot;
    const rad = r * (0.78 + chance(i, seed) * 0.38);
    return [Math.cos(a) * rad, Math.sin(a) * rad];
  });
  k.add(
    plate(outline, 0.016, 0.004),
    (px, py, pz) => {
      const edge = Math.hypot(px, py) / r;
      if (pz < -0.002 || edge > 0.86) return 0xb83818;
      return tone(0x4c4042, 0.9 + chance(Math.round((px + 1) * 80), Math.round((py + 1) * 80)) * 0.2);
    },
    { x, y: 0.024, z, rx: -Math.PI / 2, facet: true },
  );
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("lava");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Swirling molten magma surface inside the vent.
    const n = 28;
    const ringOf = (r: number, y: number): V3[] =>
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const a = (i / n) * TAU;
        const w = r * (1 + (chance(i % n, 8) - 0.5) * 0.2 + Math.sin(a * 5 + 0.7) * 0.04);
        return [Math.cos(a) * w, y, Math.sin(a) * w * 0.88];
      });
    k.add(
      sheet([ringOf(0.0001, 0.022), ringOf(0.09, 0.0225), ringOf(0.17, 0.0215), ringOf(0.24, 0.0195), ringOf(0.305, 0.0155)], 0),
      (x, _y, z) => {
        const d = Math.hypot(x, z * 1.14) / 0.295;
        const a = Math.atan2(z, x);
        const swirl = Math.sin(a * 3 + d * 8.5) * 0.14 + Math.cos(a * 5 - d * 5) * 0.07;
        const heat = Math.min(1, Math.max(0, d + swirl));
        if (heat < 0.45) return between(0xfff5ad, 0xffad28, heat / 0.45);
        return between(0xffad28, 0xdc2c0a, (heat - 0.45) / 0.55);
      },
      { glow: true },
    );

    // Jagged dark basalt rim rocks ringing the pool, glowing warm orange ONLY on inner pool-facing edges.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + (chance(i, 5) - 0.5) * 0.12;
      const rx = 0.312 + (chance(i, 9) - 0.5) * 0.03;
      const rz = 0.272 + (chance(i, 10) - 0.5) * 0.025;
      const [x, z] = [Math.cos(a) * rx, Math.sin(a) * rz];
      const rad = 0.056 + chance(i, 3) * 0.034;
      const ry = a + 0.5;
      const [cr, sr] = [Math.cos(ry), Math.sin(ry)];
      k.add(
        boulder(rad, 70 + i, 1, { sunk: 0.38, size: [1.15, 0.78, 1.05] }),
        (px, py, pz, nrm) => {
          const wx = x + px * cr + pz * sr;
          const wz = z - px * sr + pz * cr;
          const dist = Math.hypot(wx, wz * 1.14);
          const grain = 0.92 + chance(Math.round((wx + 1) * 60), Math.round((wz + 1) * 60)) * 0.16;
          const base = between(0x3a3236, 0x766864, py / (rad * 1.2) + nrm.y * 0.3);
          if (dist < 0.295 && py < 0.022) return tone(between(base, 0xee4c16, 0.6), grain);
          return tone(base, grain);
        },
        { x, y: 0.015, z, ry, facet: true },
      );
    }

    // Small volcanic cinder pebbles around the outer crust skirt (strictly inside low's bounds).
    for (const [x, z, r, seed] of [
      [-0.3, 0.14, 0.026, 21],
      [0.31, -0.1, 0.024, 22],
      [-0.14, -0.27, 0.025, 23],
      [0.16, 0.26, 0.024, 24],
    ] as const) {
      k.add(boulder(r, seed, 1, { sunk: 0.45 }), 0x524648, { x, y: 0.008, z, ry: seed });
    }

    // Glowing magma fissure veins radiating into gaps between rim stones.
    for (const [a, len] of [
      [0.7, 0.075],
      [2.85, 0.08],
      [4.95, 0.07],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sheet(
          [
            [
              [c * 0.28 - s * 0.014, 0.018, s * 0.245 + c * 0.014],
              [c * (0.28 + len) - s * 0.004, 0.008, s * (0.245 + len * 0.88) + c * 0.004],
            ],
            [
              [c * 0.28 + s * 0.014, 0.018, s * 0.245 - c * 0.014],
              [c * (0.28 + len) + s * 0.004, 0.008, s * (0.245 + len * 0.88) - c * 0.004],
            ],
          ],
          0,
        ),
        (px, _py, pz) => between(0xff9a24, 0xb82406, (Math.hypot(px, pz) - 0.26) / len),
        { glow: true },
      );
    }

    // Drifting flat fractured slabs of cooled crust + smaller floating ember island.
    crustSlab(k, -0.09, 0.06, 0.062, 8, 31);
    crustSlab(k, 0.1, 0.09, 0.046, 7, 32);
    crustSlab(k, 0.05, -0.12, 0.052, 8, 33);
    crustSlab(k, -0.16, -0.07, 0.032, 6, 34);

    // Swelling molten lava bubbles.
    k.add(shape.ball(0.033, 8), (_px, py) => (py > 0.01 ? 0xfff09a : 0xffaa28), {
      x: -0.03,
      y: 0.021,
      z: -0.05,
      s: [1, 0.72, 1],
      glow: true,
    });
    k.add(shape.ball(0.018, 6), 0xffe074, { x: 0.028, y: 0.02, z: 0.015, s: [1, 0.7, 1], glow: true });
  });
