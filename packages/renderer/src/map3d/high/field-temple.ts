// High-detail battlefield temple (docs/art/high-detail.md): stepped marble stylobate with front stair,
// cella with corner pilasters and studded bronze doors, eight fluted columns with carved bases and capitals,
// triglyph frieze, recessed pediment tympanum, ribbed verdigris-copper roof tiles, and glowing apex orb.
import { type Kit, type ModelGeometry, shape } from "../kit";
import { block, shade } from "../places/parts";
import { lathe, plate, sweep } from "../shapes";
import { scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { townModel } from "../../battle3d/town";

export const low = (_banner: number): ModelGeometry => townModel("temple");

const HALF = Math.PI / 2;
const MARBLE = 0xefe9dc;
const CREAM_STONE = 0xdbd4c4;
const BASE_STONE = 0xc9c2b2;
const COLUMN = 0xfaf5ea;
const ROOF_TEAL = 0x6fae9f;
const BRONZE = 0xa9743c;
const GOLD = 0xf0c14e;
const ORB_GLOW = 0xffd86b;

const { box, rock } = shape;

/** A single fluted column standing from y = 0 to y = 0.24 with plinth, torus base, tapered shaft and capital. */
function column(k: Kit, x: number, z: number): void {
  k.group({ x, y: 0.065, z }, () => {
    // Square plinth & abacus.
    k.add(block(0.072, 0.014, 0.072), CREAM_STONE);
    k.add(block(0.07, 0.014, 0.07), COLUMN, { y: 0.226 });
    // Fluted shaft painted with vertical flute shadows on a 10-sided lathe.
    k.add(
      lathe(
        [
          [0.036, 0.012],
          [0.028, 0.028],
          [0.025, 0.12],
          [0.023, 0.205],
          [0.035, 0.228],
        ],
        10,
        { ends: ["open", "open"] },
      ),
      (px, py, pz) => {
        if (py < 0.026 || py > 0.21) return shade(COLUMN, 0.96);
        const a = Math.atan2(pz, px);
        return shade(COLUMN, 0.94 + Math.cos(a * 10) * 0.06);
      },
    );
  });
}

/** Verdigris-copper roof with stepped tile courses, raised cover-tile ribs (imbrices) and ridge caps. */
function templeRoof(k: Kit, long: number, half: number, rise: number, colour: number): void {
  const slope = Math.hypot(half, rise);
  const pitch = Math.atan2(rise, half);
  const courses = 4;
  for (const s of [-1, 1]) {
    // Overlapping flat pan-tile courses.
    for (let i = 0; i < courses; i++) {
      const t = (i + 0.5) / courses;
      k.add(box(long, 0.016, slope / courses + 0.018), tone(colour, 0.9 + ((i + (s > 0 ? 1 : 0)) % 2) * 0.11), {
        y: rise * (1 - t) + 0.008,
        z: s * half * t,
        rx: s * (pitch - 0.07),
        shine: 0.2,
      });
    }
    // Raised cover-tile ribs running from ridge down to eaves.
    const ribCount = 6;
    for (let i = 0; i < ribCount; i++) {
      const x = -long / 2 + 0.042 + (i / (ribCount - 1)) * (long - 0.084);
      k.add(
        sweep(
          [
            { at: [x, rise + 0.016, 0], w: 0.011, h: 0.01 },
            { at: [x, 0.012, s * half], w: 0.013, h: 0.012 },
          ],
          { sides: 4, ends: ["open", 0.006], side: [1, 0, 0] },
        ),
        tone(colour, 0.8 + (i % 2) * 0.08),
        { shine: 0.22 },
      );
    }
  }
  // Segmented ridge beam and clean corner plinth acroteria seated on the cornice.
  for (let i = 0; i < 6; i++) {
    const segLen = (long + 0.024) / 6;
    const x = -(long + 0.024) / 2 + (i + 0.5) * segLen;
    k.add(
      lathe(
        [
          [0.022, -segLen * 0.51],
          [0.02, segLen * 0.51],
        ],
        6,
        { ends: [i === 0 ? 0 : "open", i === 5 ? 0 : "open"] },
      ),
      tone(colour, 0.78 + (i % 2) * 0.08),
      {
        x,
        y: rise + 0.014,
        rz: HALF,
      },
    );
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.add(block(0.028, 0.022, 0.028), CREAM_STONE, { x: sx * (long / 2 - 0.008), y: 0.01, z: sz * (half - 0.006) });
    }
  }
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Two-tiered marble stylobate with front ceremonial stair steps.
    k.add(block(0.72, 0.034, 0.6), (_x, y) => tone(BASE_STONE, y > 0.02 ? 1.04 : 0.9), { y: 0 });
    k.add(block(0.64, 0.034, 0.52), (_x, y) => tone(CREAM_STONE, y > 0.02 ? 1.04 : 0.94), { y: 0.033 });
    // Front stair approach at +z.
    k.add(block(0.24, 0.022, 0.06), tone(BASE_STONE, 1.04), { z: 0.305 });
    k.add(block(0.22, 0.038, 0.045), tone(CREAM_STONE, 1.05), { y: 0.016, z: 0.275 });

    // Inner sanctuary (cella) with plinth, corner pilasters, back pilaster ribs and double bronze doors.
    k.group({ z: -0.04 }, () => {
      k.add(block(0.44, 0.022, 0.32), CREAM_STONE, { y: 0.06 });
      k.add(block(0.42, 0.23, 0.3), (_x, y) => tone(MARBLE, 0.94 + (y / 0.23) * 0.08), { y: 0.07 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          k.add(block(0.036, 0.23, 0.036), COLUMN, { x: sx * 0.198, y: 0.07, z: sz * 0.138 });
        }
        k.add(block(0.022, 0.225, 0.012), COLUMN, { x: sx * 0.075, y: 0.07, z: -0.148 });
      }
      // Double bronze sanctuary doors with stone lintel and gold bosses.
      k.group({ y: 0.068, z: 0.152 }, () => {
        k.add(box(0.135, 0.022, 0.026), CREAM_STONE, { y: 0.172 });
        for (const s of [-1, 1]) {
          k.add(box(0.014, 0.17, 0.022), CREAM_STONE, { x: s * 0.062, y: 0.085 });
          k.add(box(0.052, 0.162, 0.018), tone(BRONZE, s > 0 ? 1.04 : 0.94), { x: s * 0.027, y: 0.081, shine: 0.45 });
          k.add(rock(0.007), GOLD, { x: s * 0.014, y: 0.082, z: 0.012, shine: 0.8 });
        }
      });
    });

    // Eight fluted columns matching ordinary temple coordinates.
    for (const x of [-0.25, -0.085, 0.085, 0.25]) {
      for (const z of x === -0.25 || x === 0.25 ? [-0.2, 0, 0.2] : [0.2]) {
        column(k, x, z);
      }
    }

    // Entablature: architrave, triglyph frieze and projecting cornice.
    k.add(box(0.59, 0.022, 0.48), MARBLE, { y: 0.308 });
    k.add(box(0.63, 0.018, 0.51), CREAM_STONE, { y: 0.326 });
    // Triglyph blocks along front/back and sides.
    for (const sz of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        k.add(box(0.02, 0.02, 0.012), tone(CREAM_STONE, 0.88), { x: i * 0.088, y: 0.312, z: sz * 0.244 });
      }
    }
    for (const sx of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        k.add(box(0.012, 0.02, 0.02), tone(CREAM_STONE, 0.88), { x: sx * 0.298, y: 0.312, z: i * 0.1 });
      }
    }

    // Pediment gables with recessed tympanum, raking cornices and golden front emblem.
    k.group({ y: 0.335 }, () => {
      k.group({ ry: HALF }, () => {
        k.add(plate([[-0.245, 0], [0.245, 0], [0, 0.128]], 0.54), tone(MARBLE, 0.94));
      });
      // Outer pediment raking cornice beams seated neatly below the roof slope.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          k.add(box(0.018, 0.018, 0.258), CREAM_STONE, {
            x: sx * 0.275,
            y: 0.058,
            z: sz * 0.122,
            rx: sz * Math.atan2(0.122, 0.245),
          });
        }
        k.add(lathe([[0.022, -0.006], [0.022, 0.006]], 8), GOLD, { x: sx * 0.278, y: 0.048, rz: HALF, shine: 0.75 });
      }
    });

    // Ribbed verdigris-copper roof.
    k.group({ y: 0.332 }, () => {
      templeRoof(k, 0.62, 0.275, 0.14, ROOF_TEAL);
    });

    // Ornate apex pedestal + glowing golden sun-orb finial (matching y = 0.525).
    k.add(lathe([[0.032, 0], [0.024, 0.016], [0.03, 0.03]], 8), GOLD, { y: 0.474, shine: 0.8 });
    k.add(rock(0.036, 1), ORB_GLOW, { y: 0.525, glow: true });
  });
