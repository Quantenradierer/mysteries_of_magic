// Ironfists (docs/art/models-3d.md, D): dwarves in full plate behind a closed helmet, a great hammer in both hands.
import { type Kit, shape } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { hair, inHead } from "./body";
import { DWARVES } from "./dwarves";
import type { Finished } from "./finished";
import { breastplate } from "./sets-arms";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL, WOOD } from "./soldier";
import { alongShaft } from "./war-gear";

const BEARD = 0xc4672a;

const RACE: Race = {
  ...DWARVES,
  cloth: { ...DWARVES.cloth, legs: 0x77818c, boots: 0x86909b },
  gear: { ...DWARVES.gear, wood: 0x7d5232 },
  // Only the beard shows under the helmet.
  head(k, m) {
    inHead(k, m, () => {
      hair(k, [{ at: [0, -0.2, 0.07], w: 0.014, h: 0.012 }, { at: [0, -0.15, 0.08], w: 0.05, h: 0.026 }, { at: [0, -0.09, 0.062], w: 0.066, h: 0.036 }, { at: [0, -0.04, 0.034], w: 0.066, h: 0.036 }], BEARD, 10, [0.008, "open"], 0.14);
      both((s) => k.add(lathe([[0.013, -0.012], [0.013, 0.012]], 6), GOLD, { x: s * 0.03, y: -0.165, z: 0.092, shine: 0.7 }));
    });
  },
};

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "chop" },
  stance: { twist: -0.4, handR: [0.15, 0.07, 0.92], onShaft: [0.72, -0.6, 0.18], handL: [-0.5, -0.5, 0.6], elbowR: [-1, -0.3, -0.4], elbowL: [1, -0.4, 0.2], feet: { left: 0.045, right: -0.04 } },
  dress: () => ({ tunic: 0x828c97, sleeve: STEEL, cuff: STEEL, belt: DARK_LEATHER }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    inHead(k, f.m, () => {
      // A bucket of iron with a face plate that comes to a ridge, a slit for the eyes and a band of the owner's colour.
      k.add(lathe([[0.083, -0.05], [0.087, 0.01], [0.084, 0.05], [0.058, 0.088]], 10, { ends: ["open", 0.012] }), STEEL, { z: -0.002, shine: 0.85 });
      const half = (s: number): V3[][] => [[[s * 0.002, -0.066, 0.106], [s * 0.066, -0.05, 0.068]], [[s * 0.002, 0.002, 0.108], [s * 0.074, 0.002, 0.062]]];
      both((s) => {
        k.add(sheet(half(s).map((r) => (s > 0 ? r : [...r].reverse())), 0.006), shade(STEEL, 1.08), { shine: 0.9 });
        // The slit lies on the faces of the bucket, over the edge of its plate.
        const slit = [0.007, 0.02].map((y) => [[0.009, 0.0845], [0.0275, 0.0845], [0.052, 0.0665]].map(([x, z]): V3 => [s * x!, y, z!]));
        k.add(sheet(s > 0 ? slit : slit.map((r) => r.reverse()), 0), 0x1c1614);
        // Slits to breathe through.
        for (const [x, y] of [[0.024, -0.02], [0.024, -0.038], [0.044, -0.029]] as const) k.add(shape.box(0.014, 0.007, 0.003), 0x2a2220, { x: s * x, y, z: 0.1095 - x * 0.6, ry: s * 0.55 });
        // Short horns of iron.
        k.add(sweep([{ at: [s * 0.078, 0.03, 0], w: 0.022 }, { at: [s * 0.114, 0.048, 0.004], w: 0.017 }, { at: [s * 0.128, 0.096, 0.012], w: 0.002 }], { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.7 });
      });
      k.add(lathe([[0.089, 0.022], [0.092, 0.03], [0.087, 0.044]], 10, { ends: ["open", "open"] }), GOLD, { z: -0.002, shine: 0.75 });
      const row = (r: number, x: number): V3[] => [0.55, 1.0, 1.45, 1.95, 2.5].map((a) => [x, 0.012 + Math.sin(a) * r, -0.002 + Math.cos(a) * r]);
      k.add(sheet([row(0.082, 0.016), row(0.118, 0)], 0), f.banner).add(sheet([row(0.118, 0), row(0.082, -0.016)], 0), f.banner);
    });
  },
  chest(k, f) {
    const { m } = f;
    breastplate(k, f);
    // A gold anvil on the back plate.
    k.group({ ry: f.trunk }, () => k.add(plate([[-0.03, -0.03], [0.03, -0.03], [0.014, -0.006], [0.016, 0.008], [0.044, 0.024], [-0.036, 0.024], [-0.014, 0.004], [-0.014, -0.006]], 0.008), GOLD, { y: m.chest.y + 0.006, z: -m.chest.h * 1.2, ry: Math.PI, shine: 0.7 }));
    // Great shoulder plates in the owner's colour, rimmed with steel and studded.
    both((s) => k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.012, rz: -s * 0.4 }, () => {
      k.add(sweep([{ at: [0, -0.03, 0], w: 0.083, h: 0.088 }, { at: [0, -0.012, 0], w: 0.083, h: 0.088 }, { at: [0, 0.026, 0], w: 0.064, h: 0.068 }, { at: [0, 0.052, 0], w: 0.026, h: 0.028 }], { sides: 8, ends: ["open", 0.006] }), (_x, y) => (y < -0.012 ? STEEL : f.banner), { crisp: true, shine: 0.45 });
      k.add(shape.cone(0.018, 0.05, 5), STEEL, { y: 0.066, shine: 0.8 });
    }));
  },
  leg(k, f, side) {
    // Behind, two rows of steel scales.
    const { waist: w, unit: u } = f.m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (w.y - y) / 0.09)) * 0.8, () => {
      for (const [t0, t1, c] of [[0.42, 1, shade(STEEL, 0.86)], [0, 0.55, STEEL]] as const) {
        const row = (t: number, out: number): V3[] => [0.02, 0.36, 0.7, 1.0].map((a, i) => [side * w.w * a * (1.06 + t * 0.34), w.y - 0.006 - t * 0.088 * u - (t === t1 && i % 2 ? 0.01 : 0), -w.h * Math.sqrt(1 - a * a * 0.86) * (1.18 + t * 0.42) - out]);
        const rows = [row(t0, 0.008), row(t1, 0.014)];
        k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), c, { shine: 0.8 });
      }
    });
    // Plates over the thighs, and the cloth between them.
    const { waist, unit } = f.m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.09)) * 0.8, () => {
      const row = (t: number, w0: number, w1: number, out: number): V3[] => [w0, (w0 + w1) / 2, w1].map((a) => [side * waist.w * a * (1.05 + t * 0.4), waist.y - 0.006 - t * 0.088 * unit, waist.h * Math.sqrt(1 - Math.min(0.96, a * a * 0.86)) * (1.18 + t * 0.46) + out]);
      const piece = (w0: number, w1: number, out: number, long: number, c: number, shine: number): void => {
        const rows = [row(long, w0, w1, out), row(0, w0, w1, out)];
        k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.004), c, { shine });
      };
      piece(0.26, 1.02, 0.012, 1, STEEL, 0.8);
      piece(0, 0.28, 0.016, 1.15, f.banner, 0);
    });
  },
  weapon(k, f) {
    alongShaft(k, f, () => {
      k.add(lathe([[0.0155, -0.24], [0.0145, 0.24]], 6), WOOD);
      k.add(lathe([[0.02, -0.26], [0.02, -0.23]], 6), DARK_STEEL, { shine: 0.6 });
      // The head: a block of steel with gold bands, a spike on top.
      k.group({ y: 0.26, ry: 0.5 }, () => {
        const block = (z0: number, z1: number, w: number, c: number, shine: number): void => void k.add(sweep([{ at: [0, 0, z0], w: w * 0.9 }, { at: [0, 0, z0 + 0.012], w }, { at: [0, 0, z1 - 0.012], w }, { at: [0, 0, z1], w: w * 0.9 }], { sides: 4, turn: Math.PI / 4, square: 6, ends: [0, 0] }), c, { facet: true, shine });
        block(-0.125, 0.125, 0.062, STEEL, 0.85);
        both((s) => k.add(sweep([{ at: [0, 0, s * 0.07 - 0.013], w: 0.067 }, { at: [0, 0, s * 0.07 + 0.013], w: 0.067 }], { sides: 4, turn: Math.PI / 4, square: 6, ends: [0, 0] }), GOLD, { facet: true, shine: 0.7 }));
        both((s) => k.add(plate([[-0.03, 0], [0, -0.03], [0.03, 0], [0, 0.03]], 0.006), GOLD, { x: s * 0.063, ry: (s * Math.PI) / 2, shine: 0.7 }));
        k.add(shape.cone(0.022, 0.07, 5), DARK_STEEL, { y: 0.09, shine: 0.8 });
      });
    });
  },
};

export const ironfists: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, RACE, SET, banner) };
