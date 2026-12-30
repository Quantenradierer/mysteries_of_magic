// High-detail battlefield sling stone shot (docs/art/high-detail.md): chiseled faceted river-worn sling stone
// with mineral veining and a sleek, unbroken multi-layered glowing slipstream wake trailing along -z.
import { type ModelGeometry, shape } from "../kit";
import { boulder, cut, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";
import { between, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("stone");

const { rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Chiseled ovoid sling stone with crisp stone facets and a subtle quartz vein.
    const stonePaint = stony(0x888076, 0xe4ddd0, 0.064);
    k.add(
      cut(boulder(0.065, 2, 3, { sunk: 9, size: [0.96, 0.9, 1.18] })),
      (x, y, z, n) => {
        const base = typeof stonePaint === "function" ? stonePaint(x, y, z, n) : stonePaint;
        const vein = Math.abs(Math.sin(x * 55 + y * 35 + z * 25)) > 0.92;
        return vein ? tone(base, 1.15) : base;
      },
      { shine: 0.14 },
    );

    // Sleek central luminous slipstream wake trailing cleanly behind the stone.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.002, -0.042], w: 0.036, h: 0.028 },
            { at: [0, 0.002, -0.105], w: 0.024, h: 0.019 },
            { at: [0, 0.002, -0.175], w: 0.011, h: 0.009 },
            { at: [0, 0.002, -0.235], w: 0.002, h: 0.002 },
          ],
          10,
        ),
        { sides: 10, ends: ["open", 0.025] },
      ),
      (_x, _y, z) => between(0xfffdf6, 0xd8d2c6, Math.max(0, (-z - 0.042) / 0.22)),
      { glow: true },
    );

    // Two smooth flanking wind-stream ribbons hugging the core without dipping below y = 0.
    for (const s of [-1, 1]) {
      const pts: V3[] = [
        [s * 0.034, 0.008, -0.042],
        [s * 0.026, 0.016, -0.095],
        [s * 0.016, 0.012, -0.155],
        [s * 0.006, 0.005, -0.215],
      ];
      k.add(
        sweep(
          smooth(
            pts.map((at, idx) => ({ at, w: 0.0085 * (1 - idx * 0.2) })),
            10,
          ),
          { sides: 6, ends: [0.006, 0.015] },
        ),
        (_x, _y, z) => between(0xffffff, 0xcac4b8, Math.max(0, (-z - 0.042) / 0.19)),
        { glow: true },
      );
    }

    // Crisp trailing air-spark motes.
    for (let i = 0; i < 4; i++) {
      k.add(rock(0.0065), i % 2 ? 0xffffff : 0xede6d8, {
        x: (i % 2 ? 1 : -1) * (0.028 - i * 0.004),
        y: 0.016 + (i % 2) * 0.008,
        z: -0.09 - i * 0.036,
        glow: true,
      });
    }
  });
