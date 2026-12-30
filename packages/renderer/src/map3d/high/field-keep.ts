// High-detail battlefield keep (docs/art/high-detail.md): battered plinth, staggered corner quoins, protruding
// ashlar masonry, corbelled parapet over a recessed flagstone roof deck with timber hatch, bevelled merlons,
// stone-framed glowing windows, iron-strapped oak gate, and sculpted crossed broadswords.
import { type Kit, type ModelGeometry, shape } from "../kit";
import { block, shade } from "../places/parts";
import { lathe, sweep } from "../shapes";
import { chance, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { townModel } from "../../battle3d/town";

export const low = (_banner: number): ModelGeometry => townModel("keep");

const HALF = Math.PI / 2;
const PLINTH = 0x9b9588;
const WALL = 0xb9b3a8;
const TRIM = 0xd2ccbe;
const QUOIN = 0xcac3b5;
const OAK = 0x94643a;
const IRON = 0x6e757e;
const STEEL = 0xd4dbe3;
const GOLD = 0xf0c14e;
const LIGHT = 0xffd37a;

const { box, rock } = shape;

/** A sculpted broadsword centered at origin along x, used for the crossed-swords crest. */
function crestSword(k: Kit, x: number, y: number, z: number, rz: number): void {
  k.group({ x, y, z, rz }, () => {
    // Tapered diamond blade along +x, grip along -x.
    k.add(
      sweep(
        [
          { at: [-0.032, 0, 0], w: 0.0085, h: 0.0045 },
          { at: [0.055, 0, 0], w: 0.0072, h: 0.004 },
          { at: [0.075, 0, 0], w: 0.001, h: 0.001 },
        ],
        { sides: 4, side: [0, 1, 0], ends: ["open", 0.002] },
      ),
      STEEL,
      { shine: 1, facet: true },
    );
    // Crossguard, grip and pommel.
    k.add(box(0.007, 0.038, 0.009), GOLD, { x: -0.034, shine: 0.85 });
    k.add(box(0.028, 0.009, 0.008), OAK, { x: -0.051 });
    k.add(rock(0.007), GOLD, { x: -0.068, shine: 0.85 });
  });
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Battered stone foundation plinth.
    k.add(block(0.51, 0.032, 0.51), shade(PLINTH, 0.92));
    k.add(block(0.47, 0.026, 0.47), shade(PLINTH, 1.04), { y: 0.03 });

    // Main keep tower body.
    k.add(block(0.42, 0.36, 0.42), (_x, y) => tone(WALL, 0.86 + (y / 0.36) * 0.16));

    // Recessed parapet deck + parapet corbel base.
    k.add(box(0.476, 0.028, 0.476), TRIM, { y: 0.372 });
    k.add(box(0.488, 0.014, 0.488), shade(TRIM, 1.04), { y: 0.391 });

    // Flagstone pavers & timber stairwell hatch on the top roof deck (most seen from above!).
    k.group({ y: 0.398 }, () => {
      const n = 3;
      const step = 0.34 / n;
      for (let ix = 0; ix < n; ix++) {
        for (let iz = 0; iz < n; iz++) {
          const px = -0.17 + (ix + 0.5) * step;
          const pz = -0.17 + (iz + 0.5) * step;
          k.add(block(step - 0.012, 0.007, step - 0.012), tone(WALL, 0.88 + chance(ix, iz + 4) * 0.18), {
            x: px,
            z: pz,
          });
        }
      }
      // Timber roof hatch with iron strap hinges.
      k.add(block(0.11, 0.016, 0.095), tone(OAK, 0.92), { x: 0.08, z: -0.07 });
      for (const hz of [-0.095, -0.045]) {
        k.add(box(0.095, 0.005, 0.01), IRON, { x: 0.08, y: 0.018, z: hz, shine: 0.55 });
      }
    });

    // Four corner turret merlons (clean square piers so adjacent walls never overlap).
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.add(block(0.068, 0.058, 0.068), TRIM, { x: sx * 0.206, y: 0.398, z: sz * 0.206 });
        k.add(block(0.078, 0.014, 0.078), shade(TRIM, 1.05), { x: sx * 0.206, y: 0.456, z: sz * 0.206 });
      }
    }

    // Four symmetric faces: middle merlons with coping, corbels, stone-framed glowing window, quoins and ashlar blocks.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        // Parapet wall rim + two central crenellated merlons with bevelled coping caps.
        k.add(block(0.47, 0.016, 0.052), shade(TRIM, 0.96), { y: 0.395, z: 0.21 });
        for (const x of [-0.068, 0.068]) {
          k.add(block(0.074, 0.058, 0.052), TRIM, { x, y: 0.398, z: 0.21 });
          k.add(block(0.084, 0.014, 0.06), shade(TRIM, 1.05), { x, y: 0.456, z: 0.21 });
        }
        // Four stone corbel brackets supporting the overhanging parapet.
        for (const cx of [-0.15, -0.05, 0.05, 0.15]) {
          k.add(box(0.024, 0.032, 0.032), shade(QUOIN, 0.92), { x: cx, y: 0.348, z: 0.222, rx: 0.35 });
        }

        // Glowing gothic-framed window with sill & lintel.
        k.group({ x: 0.1, y: 0.24, z: 0.212 }, () => {
          k.add(box(0.048, 0.088, 0.012), LIGHT, { glow: true });
          k.add(box(0.008, 0.086, 0.015), IRON, { z: 0.002 });
          k.add(box(0.048, 0.008, 0.015), IRON, { y: 0.008, z: 0.002 });
          k.add(box(0.074, 0.018, 0.032), TRIM, { y: -0.05, z: 0.004 });
          k.add(box(0.07, 0.016, 0.024), TRIM, { y: 0.05, z: 0.003 });
          for (const s of [-1, 1]) {
            k.add(box(0.012, 0.088, 0.018), QUOIN, { x: s * 0.028, z: 0.002 });
          }
        });

        // Staggered ashlar corner quoins on the right corner (+x, +z).
        for (let q = 0; q < 5; q++) {
          const longX = q % 2 === 0;
          k.add(block(longX ? 0.072 : 0.054, 0.052, longX ? 0.054 : 0.072), tone(QUOIN, 0.94 + (q % 2) * 0.08), {
            x: longX ? 0.186 : 0.195,
            y: 0.048 + q * 0.06,
            z: longX ? 0.195 : 0.186,
          });
        }

        // Protruding carved ashlar wall stones.
        for (const [n, [x, y, w]] of (
          [
            [-0.13, 0.3, 0.068],
            [0.02, 0.32, 0.058],
            [0.1, 0.12, 0.076],
            [-0.145, 0.08, 0.052],
            [0.035, 0.075, 0.052],
          ] as const
        ).entries()) {
          k.add(block(w, 0.032, 0.014), tone(WALL, 0.88 + chance(n, i) * 0.28), {
            x,
            y: y - 0.016,
            z: 0.212,
          });
        }
      });
    }

    // Iron-strapped oak double gate, stone architrave, step and crossed broadswords crest on +z.
    k.group({ x: -0.06, z: 0.214 }, () => {
      k.add(block(0.16, 0.024, 0.056), tone(PLINTH, 1.04), { z: 0.02 });
      k.add(box(0.16, 0.024, 0.032), TRIM, { y: 0.2, z: 0.004 });
      for (const s of [-1, 1]) {
        k.add(block(0.02, 0.188, 0.028), QUOIN, { x: s * 0.07, z: 0.004 });
      }
      for (let p = 0; p < 4; p++) {
        k.add(block(0.03, 0.182, 0.02), tone(OAK, 0.92 + (p % 2) * 0.14), {
          x: -0.048 + p * 0.032,
          y: 0.012,
        });
      }
      for (const hy of [0.065, 0.14]) {
        k.add(box(0.126, 0.016, 0.026), IRON, { y: hy, z: 0.004, shine: 0.5 });
      }
    });

    // Sculpted crossed swords emblem above the gate (matching y = 0.265).
    k.add(lathe([[0.026, 0], [0.026, 0.008]], 8), shade(QUOIN, 0.92), { x: -0.06, y: 0.265, z: 0.214, rx: HALF });
    crestSword(k, -0.06, 0.265, 0.222, 0.7);
    crestSword(k, -0.06, 0.265, 0.226, -0.7);
  });
