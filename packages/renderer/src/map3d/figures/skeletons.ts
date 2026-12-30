// Skeletons (docs/art/models-3d.md, E): bare bones with a big skull, a rusty notched sword and half a round shield.
import { type Kit, shape } from "../kit";
import { dome, lathe, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, mix } from "./body";
import { strapped } from "./sets";
import type { Finished } from "./finished";
import { tone } from "./pelt";
import { both, DARK_LEATHER, type EquipmentSet, type Race, shade, soldier, WOOD } from "./soldier";

const BONE = 0xf3ead0;
/** Old bone, yellow and stained where dirt has stayed. */
const OLD = 0xc9b48a;
const HOLLOW = 0x453a30;
const SOCKET = 0x2c2520;
const RUST = 0xb8693a;

export const BONES: Race = {
  m: {
    unit: 1.02,
    hip: { x: 0.05, y: 0.208 },
    thigh: 0.096,
    shin: 0.086,
    shoulder: { x: 0.112, y: 0.376 },
    upper: 0.1,
    fore: 0.1,
    head: { y: 0.48, z: 0.018, r: 0.081 },
    chest: { y: 0.33, w: 0.088, h: 0.07 },
    waist: { y: 0.244, w: 0.062, h: 0.05 },
    arm: 0.56,
    leg: 0.58,
  },
  skin: BONE,
  cloth: { legs: BONE, boots: BONE, belt: DARK_LEATHER },
  wears: { sleeve: BONE, cuff: BONE },

  head(k, m) {
    inHead(k, m, () => {
      // A round brain case, cheek bones drawn in below it, and a jaw with a row of teeth.
      k.add(sweep([{ at: [0, -0.034, 0.012], w: 0.046, h: 0.05 }, { at: [0, -0.012, 0.006], w: 0.063, h: 0.062 }, { at: [0, 0.03, -0.004], w: 0.071, h: 0.072 }, { at: [0, 0.066, -0.008], w: 0.052, h: 0.056 }], { sides: 12, ends: ["open", 0.016] }), (x, y, z) => tone(BONE, OLD, (-0.004 - y) * 22 + (Math.abs(x) > 0.05 && y < 0.03 ? 0.45 : 0) - z * 3));
      k.add(sweep([{ at: [0, -0.052, 0.038], w: 0.04, h: 0.03 }, { at: [0, -0.03, 0.034], w: 0.042, h: 0.034 }], { sides: 8, ends: ["open", "open"], square: 2.6 }), SOCKET);
      k.add(sweep([{ at: [0, -0.082, 0.034], w: 0.032, h: 0.026 }, { at: [0, -0.055, 0.03], w: 0.045, h: 0.04 }], { sides: 8, ends: [0.004, 0], square: 2.6 }), shade(BONE, 0.94));
      for (const x of [-0.024, -0.008, 0.008, 0.024]) k.add(shape.box(0.011, 0.017, 0.008), 0xfff8e4, { x, y: -0.042, z: 0.07 - x * x * 14 });
      both((s) => {
        k.add(shape.rock(0.0235), SOCKET, { x: s * 0.03, y: 0.006, z: 0.056, s: [0.95, 1.05, 0.55] });
        k.add(shape.ball(0.0125, 6), 0x7dffb0, { x: s * 0.029, y: 0.005, z: 0.066, s: [1, 1, 0.6], glow: true });
        // Brows of bone, drawn down: it is angry even without a face.
        k.add(sweep([{ at: [s * 0.008, 0.021, 0.071], w: 0.006 }, { at: [s * 0.034, 0.034, 0.063], w: 0.0085 }, { at: [s * 0.06, 0.028, 0.034], w: 0.004 }], { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), BONE);
      });
      k.add(shape.cone(0.0095, 0.02, 3), SOCKET, { y: -0.018, z: 0.069, s: [1, 1, 0.5] });
      k.add(sweep([{ at: [0, -0.13, -0.012], w: 0.017 }, { at: [0, -0.03, -0.01], w: 0.016 }], { sides: 5, ends: ["open", "open"] }), shade(BONE, 0.86));
    });
  },
  trunk(k, m) {
    // The dark inside, with pale ribs round it: hollow from any distance.
    k.add(sweep([{ at: [0, 0.262, -0.002], w: 0.032, h: 0.03 }, { at: [0, 0.3, 0], w: 0.069, h: 0.053 }, { at: [0, 0.375, 0], w: 0.066, h: 0.05 }], { sides: 8, ends: [0.004, 0.01] }), HOLLOW);
    for (const [y, w] of [[0.292, 0.078], [0.322, 0.087], [0.352, 0.084]] as const) k.add(lathe([[w, -0.0085], [w * 0.98, 0.0085]], 9, { ends: ["open", "open"] }), (_x, _y, z) => (z < 0 ? tone(BONE, OLD, 0.7) : BONE), { y, s: [1, 1, 0.8] });
    k.add(shape.box(0.018, 0.085, 0.012), BONE, { y: 0.334, z: 0.07, rx: -0.04 });
    k.add(sweep([{ at: [0, 0.21, -0.014], w: 0.017 }, { at: [0, 0.3, -0.036], w: 0.019 }, { at: [0, 0.4, -0.014], w: 0.018 }], { sides: 5, ends: ["open", "open"] }), BONE);
    // Collar bones from shoulder to shoulder, and the hip bones.
    k.add(sweep([{ at: [-m.shoulder.x, 0.384, 0], w: 0.018 }, { at: [0, 0.387, 0.03], w: 0.015 }, { at: [m.shoulder.x, 0.384, 0], w: 0.018 }], { sides: 5, ends: [0.01, 0.01], side: [0, 1, 0] }), BONE);
    k.add(sweep([{ at: [0, 0.188, 0], w: 0.034, h: 0.026 }, { at: [0, 0.214, 0], w: 0.066, h: 0.042 }, { at: [0, 0.24, -0.004], w: 0.06, h: 0.04 }], { sides: 8, ends: [0.004, 0.004] }), (_x, y) => tone(OLD, BONE, (y - 0.18) * 20));
  },
  hand(k, _m, at, from) {
    k.add(shape.rock(0.021), BONE, { x: from[0], y: from[1], z: from[2] });
    k.add(shape.rock(0.027), BONE, { x: at[0], y: at[1], z: at[2] });
  },
  foot(k, _m, ankle, knee) {
    const [x, y, z] = ankle;
    k.add(shape.rock(0.023), BONE, { x: knee[0], y: knee[1], z: knee[2] });
    k.add(sweep([{ at: [x, y - 0.014, z], w: 0.013 }, { at: mix(ankle, knee, 0.5), w: 0.0145 }, { at: knee, w: 0.017 }], { sides: 5, ends: ["open", "open"] }), BONE);
    k.group({ x, z, ry: Math.sign(x) * 0.25 }, () => k.add(sweep([{ at: [0, 0.018, -0.032], w: 0.015, h: 0.017 }, { at: [0, 0.02, 0.012], w: 0.02, h: 0.018 }, { at: [0, 0.009, 0.068], w: 0.031, h: 0.009 }], { sides: 5, ends: [0.006, 0.006] }), BONE));
  },
};

export const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { twist: -0.12, handR: [-0.56, -0.3, 0.55], handL: [0.3, -0.42, 0.62], elbowR: [-1, -0.6, -0.4], elbowL: [1, -0.6, -0.1], feet: { left: 0.045, right: -0.045 } },
  dress: () => ({}),
  covers: "none",
  chest(k, { m }) {
    // What is left of a belt and a rag.
    k.add(lathe([[0.068, -0.012], [0.066, 0.012]], 8, { ends: ["open", "open"] }), DARK_LEATHER, { y: m.waist.y - 0.012, s: [1, 1, 0.72], ry: 0.1 });
    k.add(sheet([[[-0.03, 0.234, 0.05], [0.004, 0.234, 0.054], [0.036, 0.234, 0.048]], [[-0.042, 0.17, 0.062], [0, 0.178, 0.07], [0.042, 0.172, 0.06]], [[-0.03, 0.112, 0.064], [0.004, 0.142, 0.072], [0.036, 0.1, 0.062]]].reverse() as unknown as V3[][], 0.004), 0x8b7a58);
  },
  weapon(k) {
    k.group({ rx: 0.3, rz: 0.16 }, () => {
      // Notches along both edges, the tip broken off aslant.
      const edge: [number, number][] = [[-0.024, 0.04], [0.024, 0.04], [0.026, 0.12], [0.014, 0.135], [0.026, 0.15], [0.027, 0.24], [0.016, 0.252], [0.026, 0.268], [0.024, 0.315], [-0.004, 0.345], [-0.025, 0.29], [-0.026, 0.205], [-0.013, 0.19], [-0.026, 0.176]];
      k.add(plate(edge, 0.013, 0.004), (x, y) => (Math.sin(y * 60 + x * 40) > 0.1 ? RUST : 0xb9a898), { shine: 0.35, crisp: true });
      k.add(shape.box(0.1, 0.02, 0.022), shade(RUST, 0.75), { y: 0.036, rz: 0.08, shine: 0.3 });
      k.add(lathe([[0.012, -0.045], [0.012, 0.03]], 5), DARK_LEATHER);
    });
  },
  left(k, f) {
    strapped(k, f, 0.42, -0.3, () => {
      // A bite is out of its upper edge.
      const bite: Record<number, number> = { 1: 0.8, 2: 0.42, 3: 0.62, 4: 0.36, 5: 0.86 };
      const edge = oval(0.118, 0.118, 15).map(([x, y], i): [number, number] => { const r = bite[i] ?? 1; return [x * r, y * r]; });
      k.add(dome(edge, 0.026, 0.014, 1), f.banner);
      const rim = Array.from({ length: 10 }, (_, i) => edge[(i + 6) % 15]!);
      k.add(sweep(rim.map(([x, y]) => ({ at: [x, y, 0.002] as V3, w: 0.0115 })), { sides: 4, ends: [0, 0], side: [0, 0, 1] }), RUST, { shine: 0.3 });
      k.add(lathe([[0.034, 0], [0.024, 0.02]], 7, { ends: ["open", 0.006] }), RUST, { z: 0.018, rx: Math.PI / 2, shine: 0.4 });
      k.add(shape.box(0.012, 0.11, 0.006), WOOD, { x: -0.052, y: -0.02, z: 0.021, rz: 0.1 });
    });
  },
};

export const skeletons: Finished = { gait: KIT.gait, build: (k: Kit, banner) => soldier(k, BONES, KIT, banner) };
