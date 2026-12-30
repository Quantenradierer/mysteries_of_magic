// Thalindra, the elven archer (docs/art/models-3d.md, F): tall and slender, leaf armour of green and gold, a long golden plait, a
// winged circlet, and a bow longer than a troop's, curved twice.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Gait } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, point } from "./body";
import { hair } from "./hero-form";
import { cloak, face, flowing, HALF, hand, lock, measures } from "./heroes-17";
import { both, CREAM, type EquipmentSet, GOLD, limb, type Race, shade, soldier } from "./soldier";

const SKIN = 0xf5d5b6;
const HAIR = 0xf0c65a;
const GREEN = 0x4f9558;
const LEAF = 0x6fb56a;

/** A leaf with a ridge, hanging from 0. */
function leaf(k: Kit, long: number, w: number, colour: number, bulge = 0.008): void {
  const row = (t: number, wide: number, up: number): V3[] => [-1, 0, 1].map((a) => [a * wide * w, -long * t, a ? 0 : bulge * up]);
  k.add(sheet([row(1, 0.05, 0), row(0.72, 0.75, 0.8), row(0.4, 1, 1), row(0, 0.7, 0.6)], 0), colour, { shine: 0.5 });
  // The gold vein in its middle.
  k.add(sheet([[[-0.001, -long * 1.04, 0.002], [0.001, -long * 1.04, 0.002]], [[-w * 0.13, -long * 0.4, bulge + 0.0025], [w * 0.13, -long * 0.4, bulge + 0.0025]], [[-w * 0.1, 0, bulge * 0.6 + 0.0025], [w * 0.1, 0, bulge * 0.6 + 0.0025]]], 0), GOLD, { shine: 0.8 });
}

const ELF: Race = {
  m: measures({ unit: 1.18, legs: 1.36, wide: 0.86, waist: 0.76, deep: 0.88, head: 0.93, arms: 1.1, arm: 0.78, leg: 0.86 }),
  skin: SKIN,
  cloth: { legs: 0xe9e2c8, boots: 0x5c9150, belt: 0xb98a3a },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: 0x2f8a5a, brow: shade(HAIR, 0.72), tilt: 0.05, jaw: 0.78, nose: 0.78, soft: true, ears: false, neck: 0.025 });
      hair(k, [{ at: [0, -0.056, -0.034], w: 0.05, h: 0.034 }, { at: [0, -0.02, -0.022], w: 0.07, h: 0.05 }, { at: [0, 0.03, -0.012], w: 0.0755, h: 0.07 }, { at: [0, 0.066, -0.004], w: 0.06, h: 0.064 }, { at: [0, 0.088, -0.006], w: 0.026, h: 0.03 }], HAIR, { sides: 18, steps: 6, depth: 0.07, tips: 0 });
      both((s) => {
        lock(k, [[s * 0.01, 0.074, 0.046], [s * 0.042, 0.05, 0.056], [s * 0.066, 0.006, 0.038], [s * 0.066, -0.06, 0.032], [s * 0.058, -0.12, 0.036]], 0.016, shade(HAIR, 1.08), { side: [0, 0, 1] });
        k.add(point([s * 0.058, -0.014, 0.0], [s * 0.106, 0.018, -0.022], [s * 0.168, 0.078, -0.052], 0.019, { flat: 0.4, full: 0.85, sides: 6 }), SKIN);
        k.add(shape.gem(0.007), GOLD, { x: s * 0.071, y: -0.034, z: 0.004, shine: 0.8 });
        // Wings of beaten gold on the circlet.
        for (let i = 0; i < 3; i++) k.group({ x: s * 0.075, y: 0.042, z: 0.022, rx: -0.55 - i * 0.42, rz: -s * 0.2 }, () => k.add(sweep([{ at: [0, 0, 0], w: 0.004, h: 0.009 }, { at: [0, 0.05 - i * 0.006, 0], w: 0.005, h: 0.014 }, { at: [0, 0.105 - i * 0.02, -0.006], w: 0.0015, h: 0.002 }], { sides: 5 }), GOLD, { shine: 0.8 }));
      });
      k.add(lathe([[0.077, 0.032], [0.0795, 0.038], [0.077, 0.045]], 16, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.85 });
      k.add(plate([[0, -0.014], [0.011, 0.006], [0, 0.032], [-0.011, 0.006]], 0.008, 0.002), 0x58d08a, { y: 0.034, z: 0.075, shine: 0.7 });
      // The plait down her back, with gold rings.
      const plait = Array.from({ length: 13 }, (_, i): { at: V3; w: number; h: number } => ({ at: [Math.sin(i * 1.1) * 0.004, -0.03 - i * 0.025, -0.078 - Math.sin(Math.min(1, i / 3) * HALF) * 0.03 - i * 0.0085], w: (i % 2 ? 0.0155 : 0.022) * (1 - i * 0.026), h: (i % 2 ? 0.0125 : 0.018) * (1 - i * 0.026) }));
      k.add(sweep(plait, { sides: 7, ends: [0.01, 0.02] }), (_x, _y, _z, n) => (n.x > 0 ? shade(HAIR, 1.1) : HAIR));
      k.add(lathe([[0.02, -0.009], [0.022, 0], [0.02, 0.009]], 8), GOLD, { y: -0.31, z: -0.203, rx: 0.33, shine: 0.8 });
      k.add(lathe([[0.024, -0.007], [0.025, 0.007]], 8), GOLD, { y: -0.1, z: -0.131, rx: 0.33, shine: 0.8 });
    });
  },
  trunk(k, m) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    // Cream tunic; over it a fitted cuirass whose gold edges run to the waist like the veins of a leaf.
    k.add(sweep([{ at: [0, w.y - 0.06 * u, 0], w: w.w * 1.48, h: w.h * 1.5 }, { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.24, h: w.h * 1.26 }, { at: [0, w.y, 0], w: w.w, h: w.h }], { sides: 14, ends: ["open", "open"], square: 2.2 }), 0xf0e9d2);
    k.add(sweep([{ at: [0, w.y - 0.006, 0], w: w.w * 1.04, h: w.h * 1.06 }, { at: [0, w.y + 0.03 * u, 0.001], w: w.w * 1.08, h: w.h * 1.08 }, { at: [0, c.y - 0.006, 0.005], w: c.w * 0.96, h: c.h * 1.12 }, { at: [0, c.y + 0.016, 0.009], w: c.w * 1.0, h: c.h * 1.2 }, { at: [0, s.y + 0.004, 0.002], w: c.w * 0.97, h: c.h * 0.94 }, { at: [0, s.y + 0.03 * u, 0], w: 0.036 * u, h: 0.034 * u }], { sides: 16, ends: ["open", "open"], square: 2.2 }), (x, y, z) => (y > s.y + 0.012 || (z > 0 && Math.abs(Math.abs(x) - (y - w.y) * 0.5) < 0.008) ? GOLD : y > c.y + 0.03 ? LEAF : GREEN), { crisp: true, shine: 0.6 });
    k.add(sweep([{ at: [0, w.y - 0.014, 0], w: w.w * 1.1, h: w.h * 1.12 }, { at: [0, w.y + 0.01, 0], w: w.w * 1.09, h: w.h * 1.11 }], { sides: 14, ends: ["open", "open"], square: 2.2 }), GOLD, { shine: 0.75 });
    // Two rows of leaves as a skirt.
    for (const [n, y, r, long, c0] of [[10, -0.034, 1.24, 0.085, shade(GREEN, 0.92)], [9, -0.008, 1.12, 0.066, LEAF]] as const)
      for (let i = 0; i < n; i++) {
        const a = ((i + (n % 2 ? 0 : 0.5)) / n) * Math.PI * 2;
        k.group({ x: Math.sin(a) * w.w * r, y: w.y + y, z: Math.cos(a) * w.h * r, ry: a }, () => k.group({ rx: -0.36 }, () => leaf(k, long * u, 0.03 * u, c0)));
      }
  },
  hand: (k, m, at) => hand(k, 0.026 * m.unit, at, SKIN),
  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    const u = m.unit;
    // High boots with a leaf over the knee.
    k.add(sweep([{ at: [x, y - 0.012 * u, z], w: 0.024 * m.leg }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2 + 0.01, (z + knee[2]) / 2 - 0.004], w: 0.034 * m.leg }, { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.037 * m.leg }], { sides: 9, ends: ["open", 0] }), 0x5c9150);
    k.group({ x: knee[0], y: knee[1] - 0.045, z: knee[2] + 0.036 * m.leg, rx: Math.PI - 0.12 }, () => leaf(k, 0.085 * u, 0.026 * u, LEAF));
    k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => k.add(sweep([{ at: [0, 0.02, -0.03], w: 0.018, h: 0.018 }, { at: [0, 0.024, 0.004], w: 0.023, h: 0.024 }, { at: [0, 0.014, 0.046], w: 0.022, h: 0.014 }, { at: [0, 0.016, 0.074], w: 0.005, h: 0.006 }], { sides: 8, ends: [0.008, 0.004], square: 2.4 }), shade(0x5c9150, 0.86)));
  },
};

const GAIT = flowing({ walk: "march", strike: "sweep", shoot: "bow" });
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.55, handR: [0.62, 0.04, 0.68], handL: [-0.34, 0.06, 0.93], elbowR: [-1, 0.2, 0.3], elbowL: [1, -0.7, 0], feet: { left: 0.075, right: -0.06 } },
  dress: () => ({ sleeve: 0xf0e9d2, cuff: GREEN }),
  covers: "none",
  chest(k, f) {
    const { m, banner } = f;
    both((s) => {
      // Lapped leaves on the shoulders.
      for (let i = 1; i >= 0; i--) k.group({ x: s * (m.shoulder.x * 0.92 + i * 0.012), y: m.shoulder.y + 0.042 - i * 0.024, ry: s * HALF }, () => k.group({ rx: -0.62 + i * 0.2 }, () => leaf(k, 0.09, 0.05, i ? GREEN : LEAF, 0.018)));
    });
    // The cloak in the owner's colour, thrown back, held by a gold leaf.
    cloak(k, m, { colour: banner, trim: GOLD, edge: 0.06, lining: GREEN, end: 0.18, top: 0.09, hem: 0.165, back: 0.13, depth: 0.014, wrap: 0.03 });
    k.add(sweep([[-0.1, 0.012, 0.01], [-0.07, 0.036, -0.03], [0, 0.042, -0.05], [0.07, 0.036, -0.03], [0.1, 0.012, 0.01], [0.05, 0.004, 0.056], [0, -0.008, 0.066], [-0.05, 0.004, 0.056], [-0.1, 0.012, 0.01]].map(([x, y, z]) => ({ at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.013 })), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), banner);
    k.group({ y: m.shoulder.y + 0.014, z: 0.078 }, () => leaf(k, 0.045, 0.017, 0x58d08a));
    // The quiver high on the right.
    k.group({ x: -0.055, y: m.chest.y + 0.03, z: -m.chest.h - 0.052, rz: 0.36, rx: -0.12, s: m.unit }, () => {
      k.add(lathe([[0.012, -0.13], [0.024, -0.1], [0.03, 0.08]], 9), GREEN);
      for (const y of [-0.075, 0.0, 0.074]) k.add(lathe([[0.03 + y * 0.03, y - 0.007], [0.034 + y * 0.03, y], [0.03 + y * 0.03, y + 0.007]], 9, { ends: ["open", y > 0.05 ? 0 : "open"] }), GOLD, { shine: 0.8 });
      for (const [x, z, h] of [[-0.013, 0.008, 0.006], [0.013, 0.01, 0], [0.0, -0.013, 0.014], [0.002, 0.002, 0.022]] as const) {
        k.add(shape.box(0.004, 0.06, 0.004), 0xd9b27a, { x, y: 0.1 + h, z });
        for (const ry of [0.4, 0.4 + HALF]) k.add(plate([[-0.011, -0.024], [0.011, -0.024], [0.011, 0.016], [0, 0.03], [-0.011, 0.016]], 0.003), h > 0.01 ? LEAF : CREAM, { x, y: 0.14 + h, z, ry });
      }
    });
  },
  leg: (k, f, s) => limb(k, [s * f.m.hip.x, f.m.hip.y, 0], [s * f.m.hip.x * 1.15, f.m.hip.y - f.m.thigh * 0.4, 0.01], [[0, 0.036 * f.m.leg], [1, 0.036 * f.m.leg]], 0xe9e2c8),
  left(k) {
    // Twice curved, its tips turned forward; white wood with gold.
    const [tip, back, nock] = [0.3, -0.066, -0.122];
    k.group({ rz: 0.12 }, () => {
      const line: readonly (readonly [number, number])[] = [[0, 0.012], [0.05, 0.016], [0.11, 0.004], [0.18, -0.034], [0.24, -0.062], [0.285, -0.064], [0.312, -0.036]];
      const at = (i: number): V3 => { const [y, z] = line[Math.abs(i)]!; return [0, Math.sign(i) * y, z]; };
      k.add(sweep(Array.from({ length: 13 }, (_, j) => j - 6).map((i) => ({ at: at(i), w: 0.0135 - Math.abs(i) * 0.0011, h: 0.0125 - Math.abs(i) * 0.0012 })), { sides: 7, ends: [0.006, 0.006] }), 0xe9d9ae, { shine: 0.2 });
      k.add(lathe([[0.017, -0.034], [0.0185, 0], [0.017, 0.034]], 8), GREEN, { z: 0.014 });
      both((s) => {
        for (const i of [1.55, 3.2]) { const y = 0.05 * i + (i > 2 ? 0.02 : 0); k.add(lathe([[0.0165, -0.006], [0.018, 0], [0.0165, 0.006]], 7), GOLD, { y: s * y, z: i > 2 ? -0.034 : 0.012, rx: i > 2 ? -s * 0.45 : -s * 0.1, shine: 0.8 }); }
        k.add(shape.rock(0.0105), GOLD, { y: s * 0.312, z: -0.036, shine: 0.8 });
      });
      k.part("string", [0, 0, nock], () => {
        k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.003 }, { at: [0, s * 0.285, back], w: 0.003 }], { sides: 4, ends: ["open", "open"] }), 0xfff6da)));
        k.part("arrow", [0, 0, nock], () => {
          k.add(sweep([{ at: [0, 0, nock], w: 0.0052 }, { at: [0, 0.004, 0.11], w: 0.0052 }], { sides: 5 }), CREAM);
          k.add(sweep([{ at: [0, 0.004, 0.105], w: 0.005 }, { at: [0, 0.004, 0.12], w: 0.0155, h: 0.006 }, { at: [0, 0.004, 0.165], w: 0.001 }], { sides: 4 }), GOLD, { shine: 0.85, facet: true });
          for (const rz of [0, 2.1, 4.2]) k.group({ rz, z: nock + 0.03 }, () => k.add(sheet([[[0, 0.004, -0.024], [0, 0.004, 0.024]], [[0, 0.02, -0.028], [0, 0.017, 0.01]]], 0), LEAF));
        });
      });
    });
  },
};

export const thalindra = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, ELF, KIT, banner) };
