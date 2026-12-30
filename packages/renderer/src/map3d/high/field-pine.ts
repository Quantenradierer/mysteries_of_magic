// High-detail battlefield pine tree (limit 2,000): fluted trunk with flared roots and fallen pinecones,
// visible under-boughs, and eight overlapping whorls of arched, volume-sculpted evergreen boughs.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type ModelGeometry, type Paint } from "../kit";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const BARK = 0x7a5638;

const barkPaint: Paint = (x, y, z, n) => {
  const angle = Math.atan2(z, x);
  const plates = Math.sin(angle * 8 + y * 14) * 0.09 + (chance(Math.round(angle * 16), Math.round(y * 36)) - 0.5) * 0.14;
  return tone(BARK, 0.9 + plates + n.y * 0.12);
};

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("pine");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Fluted pine trunk extending up into the crown.
    const trunkGeo = sweep(
      smooth([
        { at: [0, -0.02, 0], w: 0.072 },
        { at: [0, 0.05, 0], w: 0.048 },
        { at: [0.002, 0.18, -0.002], w: 0.041 },
        { at: [0.002, 0.36, 0.001], w: 0.032 },
        { at: [0, 0.58, 0], w: 0.018 },
      ], 7),
      { sides: 10, ends: ["open", "open"] },
    );
    const tp = trunkGeo.getAttribute("position");
    for (let i = 0; i < tp.count; i++) {
      const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      const flare = Math.max(0, 1 - y / 0.12) ** 1.4;
      const flute = 1 + flare * 0.18 * Math.cos(Math.atan2(z, x) * 5);
      tp.setXYZ(i, x * flute, y, z * flute);
    }
    trunkGeo.computeVertexNormals();
    k.add(trunkGeo, barkPaint);

    // Flared roots gripping the ground.
    for (const [a, reach] of [
      [0.4, 0.125],
      [1.95, 0.12],
      [3.55, 0.13],
      [5.05, 0.118],
    ] as const) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          smooth([
            { at: [c * 0.026, 0.06, s * 0.026], w: 0.02, h: 0.022 },
            { at: [c * 0.065, 0.025, s * 0.065], w: 0.014, h: 0.016 },
            { at: [c * reach, -0.018, s * reach], w: 0.006, h: 0.007 },
          ], 4),
          { sides: 5, ends: ["open", "open"], side: [-s, 0, c] },
        ),
        barkPaint,
      );
    }

    // Small fallen pinecones nestled between roots.
    for (const [x, z, ry] of [
      [0.088, 0.072, 0.6],
      [-0.08, 0.082, 2.1],
      [0.036, -0.095, 4.2],
    ] as const) {
      k.add(
        lathe([[0.004, -0.014], [0.013, -0.004], [0.012, 0.012], [0.003, 0.022]], 6, { ends: [0.003, 0.004] }),
        (_px, py) => (py > 0.008 ? 0x9b6b42 : 0x6b4528),
        { x, y: 0.012, z, rx: 1.35, ry },
      );
    }

    // Wooden under-boughs carrying the lowest tier.
    for (let b = 0; b < 7; b++) {
      const a = (b / 7) * TAU + 0.35;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          [
            { at: [c * 0.024, 0.195, s * 0.024], w: 0.011 },
            { at: [c * 0.12, 0.155, s * 0.12], w: 0.008 },
            { at: [c * 0.2, 0.142, s * 0.2], w: 0.004 },
          ],
          { sides: 4, ends: ["open", "open"], side: [-s, 0, c] },
        ),
        barkPaint,
      );
    }

    // Seven generously overlapping whorls; each bough has 3 cross-points (shoulder-spine-shoulder)
    // so boughs curve smoothly with real thickness, and the underside closes cleanly back to the trunk.
    const counts = [8, 8, 7, 6, 6, 5, 4] as const;
    const tiers = counts.length;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const r = 0.296 * (1 - 0.72 * t ** 0.9);
      const h = 0.22 - t * 0.04;
      const y = 0.122 + t * 0.552;
      const boughs = counts[i]!;
      const subs = 4; // per bough: shoulderL, spine, shoulderR, valley
      const sides = boughs * subs;
      const phase = i * 0.72;

      const sample = (b: number, f: number): V3 => {
        const idx = b % sides;
        const bi = Math.floor(idx / subs);
        const sub = idx % subs;
        const a = (idx / sides) * TAU + phase;
        const jitter = 1 + (chance(bi, i + 17) - 0.5) * 0.12;
        const droopJ = (chance(bi, i + 43) - 0.5) * 0.012;

        // Radial profile: spine reaches furthest, shoulders slightly less, valley tucks inward.
        const shapeR = sub === 1 ? 1.05 * jitter : sub === 3 ? 0.74 : 0.92 * jitter;
        const rad = r * f * (f > 0.5 ? shapeR : 0.85 + 0.15 * shapeR);

        // Vertical profile: spine arches high in mid-bough and sweeps down/slightly up at tip; valley sits higher.
        const arch = sub === 1 ? 0.018 : sub === 3 ? -0.008 : 0.007;
        let py: number;
        if (f < 0.5) {
          py = y + h * 0.56 + arch * 0.6;
        } else if (f < 0.85) {
          py = y + h * 0.25 + arch;
        } else {
          py = y + (sub === 3 ? 0.036 : sub === 1 ? -0.012 + droopJ : 0.008 + droopJ);
        }
        return [Math.cos(a) * rad, py, Math.sin(a) * rad];
      };

      const apex: V3[] = Array.from({ length: sides + 1 }, (): V3 => [0, y + h, 0]);
      const under: V3[] = Array.from({ length: sides + 1 }, (): V3 => [0, y + 0.05, 0]);
      const rows: V3[][] = [
        apex,
        Array.from({ length: sides + 1 }, (_, b) => sample(b, 0.4)),
        Array.from({ length: sides + 1 }, (_, b) => sample(b, 0.74)),
        Array.from({ length: sides + 1 }, (_, b) => sample(b, 1)),
        under,
      ];

      // The underside is a surface of its own: sharing corners with it would turn the light on the rims downwards.
      const baseCol = between(0x3f8a50, 0x7fbf6c, t);
      k.add(
        sheet(rows.slice(0, 4), 0),
        (x, py, z) => {
          const dist = Math.hypot(x, z) / r;
          const noise = 0.95 + chance(Math.round(x * 80), Math.round((py + z) * 80)) * 0.1;
          if (i === tiers - 1 && dist < 0.3) return tone(0x8ccb77, noise);
          if (dist < 0.36) return tone(baseCol, 0.74 * noise);
          if (dist > 0.82) return tone(baseCol, 1.18 * noise);
          return tone(baseCol, (0.84 + dist * 0.32) * noise);
        },
        { thin: 0.35 },
      );
      k.add(sheet(rows.slice(3), 0), 0x2f6a45);
    }
  });
