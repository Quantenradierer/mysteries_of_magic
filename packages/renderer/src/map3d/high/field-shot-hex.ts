// High-detail battlefield dark-elf hex bolt shot (docs/art/high-detail.md): faceted crystal core,
// pointed blazing plasma lance-head, tilted glowing violet halo rings, four spiraling amethyst
// tendrils, and diamond rune-sparks.
import { TorusGeometry } from "three";
import { type ModelGeometry, shape } from "../kit";
import { lathe, smooth, sweep, type V3 } from "../shapes";
import { between, scenic } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("hex");

const HALF = Math.PI / 2;
const SHELL = 0xc46bff;
const NEAR = 0xe3b0ff;
const FAR = 0x6a22c8;
const SPARK = 0xe9c4ff;

const { rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Lit crystal core matching the ordinary model's lit bounding box at the origin.
    k.add(rock(0.02, 1), 0xffffff);

    // Pointed blazing white-violet plasma lance-head pointing toward +z.
    k.add(
      lathe(
        [
          [0.018, -0.04],
          [0.048, -0.005],
          [0.056, 0.035],
          [0.034, 0.075],
        ],
        10,
        { ends: [0.01, 0.045] },
      ),
      (_x, y) => between(NEAR, 0xffffff, Math.max(0, (y + 0.02) / 0.1)),
      { rx: HALF, glow: true },
    );

    // Translucent teardrop violet shroud wrapping behind the lance-head.
    k.add(
      lathe(
        [
          [0.024, -0.15],
          [0.068, -0.08],
          [0.088, -0.015],
          [0.078, 0.035],
        ],
        12,
        { ends: [0.02, 0.02] },
      ),
      (_x, y) => between(FAR, SHELL, (y + 0.15) / 0.19),
      { rx: HALF, z: -0.01, glow: true },
    );

    // Two tilted amethyst energy halo rings orbiting the head collar.
    k.add(new TorusGeometry(0.086, 0.007, 4, 16), 0xf6dcff, { z: 0.01, rx: 0.35, ry: 0.45, glow: true });
    k.add(new TorusGeometry(0.072, 0.006, 4, 14), SHELL, { z: -0.05, rx: -0.42, ry: -0.35, glow: true });

    // Four intertwined helical violet energy tendrils trailing behind along -z.
    for (let i = 0; i < 4; i++) {
      const a0 = (i * Math.PI) / 2;
      const pts: V3[] = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const a = a0 + t * 4.0;
        const r = 0.064 * (1 - t * 0.48);
        return [Math.cos(a) * r, Math.sin(a) * r, -0.025 - t * 0.375];
      });
      k.add(
        sweep(
          smooth(
            pts.map((at, idx) => ({ at, w: 0.028 * (1 - idx * 0.19) })),
            14,
          ),
          { sides: 6, ends: ["open", 0.04] },
        ),
        (_x, _y, z) => between(NEAR, FAR, Math.max(0, -z / 0.4)),
        { glow: true },
      );
    }

    // Swirling violet diamond sparks along the tail.
    for (let i = 0; i < 10; i++) {
      const a = i * 1.9;
      const r = 0.1 - i * 0.004;
      k.add(rock(0.012 - i * 0.0005), i % 2 ? 0xffffff : SPARK, {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        z: -0.045 - i * 0.036,
        ry: i * 0.7,
        s: [0.75, 0.75, 1.5],
        glow: true,
      });
    }
  });
