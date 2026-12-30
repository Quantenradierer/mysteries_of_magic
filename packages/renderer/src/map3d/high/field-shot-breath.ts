// High-detail battlefield fire breath shot (docs/art/high-detail.md): white-hot nozzle core jet,
// inner golden vortex flames, wide flaring crimson-orange billowing plumes along +z, glowing embers,
// and chiseled ash-smoke clouds at the trailing tip.
import { type ModelGeometry, shape } from "../kit";
import { boulder, cut } from "../places/parts";
import { smooth, sweep } from "../shapes";
import { between, scenic } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("breath");

const { rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Blazing white-yellow incandescent core jet at the nozzle.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.01, 0.02], w: 0.026 },
            { at: [0, 0.014, 0.22], w: 0.046 },
            { at: [0, 0.008, 0.44], w: 0.038 },
            { at: [0, 0.01, 0.64], w: 0.014 },
          ],
          9,
        ),
        { sides: 8, ends: [0.02, 0.05] },
      ),
      (_x, _y, z) => between(0xfffde0, 0xffaa28, Math.max(0, (z - 0.02) / 0.6)),
      { glow: true },
    );

    // Three dramatic wide-flaring outer dragonfire vortex plumes (vivid crimson-orange edges framing golden inner fire).
    for (let i = 0; i < 3; i++) {
      const a0 = (i * Math.PI * 2) / 3 + 0.35;
      const pts = [0.08, 0.34, 0.62, 0.88].map((t) => {
        const a = a0 + t * 1.45;
        const r = 0.02 + t * 0.145;
        return [Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.68 + 0.01, t];
      });
      k.add(
        sweep(
          smooth(
            pts.map((at, idx) => ({
              at: at as [number, number, number],
              w: [0.024, 0.052, 0.068, 0.034][idx]!,
            })),
            12,
          ),
          { sides: 7, ends: [0.02, 0.075] },
        ),
        (_x, _y, z) => (z < 0.32 ? between(0xfff0a0, 0xff9a20, z / 0.32) : between(0xff8e1c, 0xd82806, (z - 0.32) / 0.58)),
        { glow: true },
      );
    }

    // Eight bright inner golden flame tongues licking outward inside the vortex.
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.6) / 8;
      const r = 0.018 + t * 0.105;
      const a = i * 2.39996;
      const x = Math.cos(a) * r * 0.84;
      const y = Math.sin(a) * r * 0.66 + 0.01;
      k.add(
        sweep(
          smooth(
            [
              { at: [x * 0.25, y * 0.25, t * 0.42], w: 0.02 },
              { at: [x * 0.72, y * 0.72, t * 0.66], w: 0.034 + t * 0.032 },
              { at: [x * 0.98, y * 0.98, t * 0.84], w: 0.02 + t * 0.022 },
            ],
            7,
          ),
          { sides: 6, ends: [0.018, 0.055 + t * 0.03] },
        ),
        (_x, _y, z) => (z < 0.38 ? between(0xfff8c8, 0xffc844, z / 0.38) : between(0xffb430, 0xf2440c, (z - 0.38) / 0.56)),
        { glow: true },
      );
    }

    // Crisp diamond glowing cinders thrown around the cone.
    for (let i = 0; i < 10; i++) {
      const a = i * 1.8;
      const r = 0.12 + (i % 3) * 0.028;
      k.add(rock(0.014), i % 2 ? 0xffe470 : 0xff6e18, {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r * 0.78 + 0.01,
        z: 0.42 + i * 0.05,
        s: [0.8, 0.8, 1.5],
        glow: true,
      });
    }

    // Chiseled rolling ash-smoke billows at the trailing tip (matching ordinary lit bounds).
    const puffs: readonly [x: number, y: number, z: number, r: number][] = [
      [-0.068, 0.132, 0.855, 0.034],
      [-0.01, 0.155, 0.885, 0.034],
      [0.068, 0.145, 0.925, 0.032],
    ];
    for (const [i, [sx, sy, sz, sr]] of puffs.entries()) {
      k.add(
        cut(boulder(sr, 70 + i, 1, { sunk: 9, size: [1.15, 0.92, 1.08] })),
        (_x, py, pz) => between(0x886b5c, 0x5c504d, (py + sr) / (sr * 2) - (pz < 0 ? 0.18 : 0)),
        { x: sx, y: sy, z: sz },
      );
    }
  });
