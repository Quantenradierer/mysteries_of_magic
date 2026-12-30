// High-detail battlefield lightning shot (docs/art/high-detail.md): faceted spark origin,
// bold unbroken crackling white core bolt from z=0 to z=1, electric-blue plasma sheath,
// delicate secondary arc, and four needle-tipped forked discharges.
import { type ModelGeometry, shape } from "../kit";
import { sweep, type V3 } from "../shapes";
import { chance, scenic } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("lightning");

const { rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Lit spark node at origin matching the ordinary model's lit bounding box.
    k.add(rock(0.02, 1), 0xffffff);

    // 16-segment bold jagged main lightning path from z = 0 to z = 1 (staying above y = -0.015 so it never breaks).
    const steps = 16;
    const zig: V3[] = Array.from({ length: steps + 1 }, (_, i) =>
      i === 0 || i === steps
        ? [0, 0.01, i / steps]
        : [
            (chance(i, 1) - 0.5) * 0.19,
            0.01 + Math.max(-0.02, (chance(i, 2) - 0.35) * 0.11),
            (i + (chance(i, 3) - 0.5) * 0.4) / steps,
          ],
    );

    const bolt = (pts: readonly V3[], w: number, colour: number, sides = 5, tip = 0): void => {
      k.add(
        sweep(
          pts.map((at, i) => ({ at, w: w * (1 - (i / pts.length) * 0.38) })),
          { sides, ends: [0, tip] },
        ),
        colour,
        { glow: true },
      );
    };

    // Bold blinding white inner core + crisp offset electric-blue sheath.
    bolt(
      zig.map(([x, y, z]) => [x, y + 0.008, z]),
      0.023,
      0xffffff,
      6,
    );
    bolt(
      zig.map(([x, y, z]) => [x * 1.04 + 0.014, y - 0.014, z]),
      0.022,
      0x68adff,
      5,
    );

    // Delicate secondary electric filament arcing smoothly alongside the main stroke.
    const arc: V3[] = zig.map(([x, y, z], i) => {
      if (i === 0 || i === steps) return [x, y, z];
      const a = i * 0.85;
      const r = 0.044 * Math.sin((i / steps) * Math.PI);
      return [x * 0.72 + Math.cos(a) * r, Math.max(0.002, y + Math.abs(Math.sin(a)) * r * 0.6), z];
    });
    bolt(arc, 0.008, 0xcce6ff, 4);

    // Four bold needle-tipped lightning forks splitting cleanly off elbow bends.
    const forks: readonly [idx: number, sx: number, sy: number][] = [
      [3, 1, 0.02],
      [6, -1, 0.03],
      [10, 0.9, 0.04],
      [13, -0.9, 0.02],
    ];
    for (const [idx, sx, sy] of forks) {
      const [x, y, z] = zig[idx]!;
      const p1: V3 = [x + sx * 0.09, y + sy * 0.4, Math.min(0.98, z + 0.05)];
      const p2: V3 = [x + sx * 0.14, y + sy * 0.7, Math.min(0.99, z + 0.09)];
      const p3: V3 = [x + sx * 0.21, y + sy, Math.min(1, z + 0.14)];
      bolt([[x, y + 0.005, z], p1, p2, p3], 0.01, 0xffffff, 4, 0.022);
      bolt([[x + 0.008, y - 0.008, z], [p1[0] + 0.008, p1[1] - 0.008, p1[2]], [p2[0] + 0.008, p2[1] - 0.008, p2[2]]], 0.011, 0x74b4ff, 4, 0.015);
    }

    // Bright corona discharge nodes at main elbows.
    for (const idx of [3, 6, 10, 13]) {
      const [x, y, z] = zig[idx]!;
      k.add(rock(0.014), 0xffffff, { x, y: y + 0.008, z, glow: true });
    }
  });
