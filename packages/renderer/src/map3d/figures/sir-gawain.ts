// Sir Gawain, the knight (docs/art/models-3d.md, F): an old, stout knight of the king: a great white moustache and beard, a
// crown round his helm, a checked banner for a cloak on a pole at his back, a big shield with a crown and a plain sword.
import { type Kit, shape } from "../kit";
import { envelope, TAU } from "../motion";
import { dome, lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { blade, cloak, cuirass, cuisse, face, flowing, gauntlet, greave, HALF, lock, measures, pauldron, tabard } from "./heroes-17";
import { strapped } from "./sets";
import { both, CREAM, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";

const SKIN = 0xe6ab8a;
const BEARD = 0xf2efe8;
const GREY = 0x98a3af;
const RED = 0xb5342e;

const OLD_KNIGHT: Race = {
  m: measures({ unit: 1.2, legs: 0.96, trunk: 1.04, wide: 1.14, waist: 1.28, deep: 1.3, head: 1.08, arm: 1.12, leg: 1.1 }),
  skin: SKIN,
  cloth: { legs: 0x7c8692, boots: GREY, belt: 0x7a4a2c },
  gear: { steel: GREY },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: 0x3a5a78, brow: BEARD, tilt: -0.04, jaw: 1.1, nose: 1.35, ears: false });
      both((s) => {
        k.add(shape.ball(0.014, 7), shade(0xd98a70, 1.05), { x: s * 0.036, y: -0.024, z: 0.049, s: [1, 0.8, 0.6] });
        // Bushy brows, and a moustache that sweeps out to both sides.
        lock(k, [[s * 0.008, 0.024, 0.07], [s * 0.03, 0.034, 0.069], [s * 0.056, 0.022, 0.052]], 0.0085, BEARD, { side: [0, 1, 0] });
        lock(k, [[s * 0.002, -0.032, 0.078], [s * 0.03, -0.042, 0.078], [s * 0.062, -0.046, 0.062], [s * 0.088, -0.026, 0.05], [s * 0.096, -0.008, 0.046]], 0.0155, 0xffffff, { side: [0, 1, 0], sides: 7, tip: 0.1 });
        lock(k, [[s * 0.06, -0.006, 0.026], [s * 0.056, -0.056, 0.046], [s * 0.04, -0.1, 0.066], [s * 0.028, -0.142, 0.072]], 0.024, BEARD);
      });
      lock(k, [[0, -0.05, 0.05], [0, -0.086, 0.072], [0, -0.132, 0.084], [0, -0.17, 0.08]], 0.033, shade(BEARD, 0.97), { sides: 8 });
      // The helm: a round bowl, mail behind, and the crown.
      k.add(sweep([{ at: [0, -0.115, -0.018], w: 0.078, h: 0.06 }, { at: [0, -0.05, -0.03], w: 0.069, h: 0.05 }, { at: [0, 0.03, -0.012], w: 0.074, h: 0.066 }], { sides: 12, ends: ["open", "open"] }), 0x98a1ac, { shine: 0.4 });
      k.add(lathe([[0.076, 0.026], [0.078, 0.05], [0.066, 0.084], [0.04, 0.106], [0.01, 0.116]], 16, { ends: ["open", 0.003] }), GREY, { z: -0.004, shine: 0.95 });
      k.add(lathe([[0.079, 0.02], [0.086, 0.028], [0.086, 0.05], [0.081, 0.054]], 20, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.85 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.group({ x: Math.sin(a) * 0.085, z: Math.cos(a) * 0.085 - 0.004, y: 0.05, ry: a }, () => k.group({ rx: 0.2 }, () => {
          k.add(plate([[-0.03, 0], [0.03, 0], [0.013, 0.016], [0, 0.056], [-0.013, 0.016]], 0.008, 0.002), GOLD, { shine: 0.85 });
          k.add(shape.rock(0.0085), GOLD, { y: 0.06, shine: 0.85 });
          k.add(shape.gem(0.009), i % 2 ? 0x3f7fd0 : 0xd0362e, { y: -0.012, z: 0.004, s: [1, 1, 0.6], shine: 0.6 });
        }));
      }
    });
  },
  trunk: (k, m) => cuirass(k, m, { plate: GREY, lames: 2, flare: 1.18, ridge: 0.06, belt: 0x7a4a2c }),
  hand: (k, m, at, from) => gauntlet(k, m, at, from, GREY),
  foot: (k, m, ankle, knee) => greave(k, m, ankle, knee, GREY, GOLD, { toe: 0.4 }),
};

// The small banner (`x2`) flies back from its pole.
const GAIT = flowing(
  { walk: "march", strike: "slash" },
  {
    walk: (k, at) => ({ x2: { ry: k * (0.7 + Math.sin(at * 3 * TAU) * 0.22) } }),
    strike: (p) => ({ x2: { ry: Math.sin(p * Math.PI) ** 2 * 0.7 } }),
    idle: (p) => ({ x2: { ry: envelope(p, 1, 0.3) * (0.3 + Math.sin(p * 2 * TAU) * 0.25) } }),
  },
);
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.3, handR: [-0.62, -0.32, 0.5], handL: [0.0, -0.42, 0.66], elbowR: [-0.8, -0.7, -0.4], elbowL: [1, -0.5, 0.1], feet: { left: 0.055, right: -0.045 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    both((s) => pauldron(k, f, s, { plate: GREY, lames: 2, size: 1.08, out: 0.5 }));
    // A long surcoat of the owner's colour under the belt.
    for (const way of [1, -1] as const) tabard(k, m, (_x, y) => (y < m.waist.y - 0.115 ? GOLD : banner), { wide: 0.082, long: 0.13, out: 1.3, way, point: 0 });
    // The chain of his office.
    k.add(sweep([-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((a) => ({ at: [a * 0.082, m.shoulder.y + 0.012 - (1 - a * a) * 0.066, m.chest.h * (1.17 - a * a * 0.42) + 0.004] as V3, w: 0.0065 })), { sides: 5, side: [0, 1, 0] }), GOLD, { shine: 0.85 });
    k.add(lathe([[0.019, -0.004], [0.016, 0.006]], 10), GOLD, { y: m.shoulder.y - 0.068, z: m.chest.h * 1.2, rx: HALF, shine: 0.85 });
    // The banner cloak: quarters of the owner's colour and cream, a gold border, tails at the hem.
    const from = m.shoulder.y;
    cloak(k, m, { pattern: (a, t) => (Math.abs(a) > 0.9 || t > 0.88 ? GOLD : a > 0 === t < 0.5 ? banner : CREAM), end: 0.06, top: 0.142, hem: 0.23, back: 0.12, colour: CREAM, lining: 0xa3423a, depth: 0.012, edge: 0.12, torn: 0.03, wrap: 0.045 });
    k.add(sweep([[-0.13, 0.03, -0.05], [0, 0.05, -0.098], [0.13, 0.03, -0.05]].map(([x, y, z]) => ({ at: [x!, from + y!, z!] as V3, w: 0.022 })), { sides: 7, ends: [0.014, 0.014], side: [0, 1, 0] }), 0xf4efe4);
    // His own small banner stands on his back.
    k.group({ x: 0.07, y: from - 0.06, z: -m.chest.h * 1.12 - 0.028, rz: -0.12, rx: -0.1 }, () => {
      k.add(lathe([[0.0085, -0.05], [0.0075, 0.45]], 6), 0x9a6a3a);
      k.add(shape.cone(0.0125, 0.045, 6), GOLD, { y: 0.47, shine: 0.85 });
      const row = (t: number): V3[] => [0, 0.35, 0.7, 1].map((a): V3 => [0.008 + a * 0.15, 0.43 - t * 0.13 + (a === 1 ? (t - 0.5) * 0.05 : 0), Math.sin(a * 4) * 0.012]);
      k.part("x2", [0, 0.36, 0], () => k.add(sheet([row(1), row(0.86), row(0.5), row(0.14), row(0)], 0.004), (_x, y) => (y < 0.318 || y > 0.412 ? GOLD : banner), { crisp: true }));
    });
  },
  leg: (k, f, s) => cuisse(k, f, s, GREY),
  weapon(k) {
    k.group({ rx: 0.26, rz: 0.2 }, () => {
      blade(k, 0.045, 0.33, 0.0255, 0xc6cfd8, 0xe8eef4);
      k.add(sweep([{ at: [-0.066, 0.034, 0], w: 0.0125 }, { at: [0, 0.042, 0], w: 0.0105 }, { at: [0.066, 0.034, 0], w: 0.0125 }], { sides: 6, ends: [0.005, 0.005], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
      k.add(lathe([[0.0115, -0.042], [0.0115, 0.034]], 7), RED);
      k.add(lathe([[0.02, -0.008], [0.02, 0.008]], 10, { ends: [0.004, 0.004] }), GOLD, { y: -0.054, rx: HALF, shine: 0.8 });
    });
  },
  left(k, f) {
    // Tall and broad, white with a border and a crown in gold; its field is the owner's.
    const outline: [number, number][] = [[0, -0.17], [0.045, -0.135], [0.082, -0.08], [0.102, -0.01], [0.108, 0.06], [0.108, 0.118], [0.056, 0.11], [0, 0.124], [-0.056, 0.11], [-0.108, 0.118], [-0.108, 0.06], [-0.102, -0.01], [-0.082, -0.08], [-0.045, -0.135]];
    const scaled = (s: number): [number, number][] => outline.map(([x, y]) => [x * s, y * s]);
    strapped(k, f, 0.42, -0.25, () => {
      k.add(dome(scaled(1.05), 0.04, 0.014, 1), GOLD, { z: -0.004, shine: 0.75 });
      k.add(dome(scaled(0.94), 0.04, 0.008, 2), CREAM, { z: 0.004 });
      k.add(dome(scaled(0.76), 0.026, 0.006, 2), f.banner, { z: 0.0225 });
      k.group({ y: 0.004, z: 0.049 }, () => {
        k.add(plate([[-0.046, -0.03], [0.046, -0.03], [0.056, 0.036], [0.028, 0.002], [0, 0.05], [-0.028, 0.002], [-0.056, 0.036]], 0.009, 0.0025), GOLD, { shine: 0.85 });
        k.add(plate([[-0.046, -0.05], [0.046, -0.05], [0.046, -0.037], [-0.046, -0.037]], 0.009, 0.002), GOLD, { shine: 0.85 });
        for (const [x, y] of [[-0.056, 0.042], [0, 0.056], [0.056, 0.042]] as const) k.add(shape.rock(0.0085), GOLD, { x, y, shine: 0.85 });
      });
    });
  },
};

export const sirGawain = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, OLD_KNIGHT, KIT, banner) };
