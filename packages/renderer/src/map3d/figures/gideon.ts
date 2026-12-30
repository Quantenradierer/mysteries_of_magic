// Gideon, the Golden One (docs/art/models-3d.md, F): a giant of living gold with a crown of rays, who casts from open hands.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait } from "../rig";
import { dome, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { smoothSkull } from "./hero-form";
import { along, band, fineBoot, HALF, mirrored, openHand, PALE_GOLD, poised, trunkOf } from "./heroes-16";
import { both, type Dress, type EquipmentSet, limb, type Race, shade } from "./soldier";

const SKIN = 0xf0c65a;
const ARMOUR = 0xc98a22;
const LIGHT = 0x86f0ff;

const BODY: Race = {
  m: { unit: 1.28, hip: { x: 0.066, y: 0.255 }, thigh: 0.112, shin: 0.105, shoulder: { x: 0.158, y: 0.475 }, upper: 0.115, fore: 0.112, head: { y: 0.612, z: 0.018, r: 0.08 }, chest: { y: 0.42, w: 0.14, h: 0.094 }, waist: { y: 0.312, w: 0.09, h: 0.07 }, arm: 1.42, leg: 1.4 },
  skin: SKIN,
  cloth: { legs: SKIN, boots: ARMOUR, belt: ARMOUR },
  head(k, m) {
    inHead(k, m, () => {
      // A statue's head: smooth, hard brows, no hair.
      smoothSkull(k, SKIN, 1.18, 0.45);
      k.add(sweep([{ at: [0, -0.15, -0.012], w: 0.054, h: 0.046 }, { at: [0, -0.05, -0.006], w: 0.042 }], { sides: 10, ends: ["open", "open"] }), shade(SKIN, 0.9), { shine: 0.45 });
      k.add(sweep([{ at: [0, 0.022, 0.064], w: 0.0075 }, { at: [0, -0.016, 0.08], w: 0.0115, h: 0.01 }, { at: [0, -0.024, 0.066], w: 0.01, h: 0.005 }], { sides: 6, ends: [0.002, 0.003] }), shade(SKIN, 1.05), { shine: 0.45 });
      k.add(shape.box(0.034, 0.005, 0.008), shade(ARMOUR, 0.7), { y: -0.047, z: 0.058 });
      both((s) => {
        k.add(shape.ball(0.0125, 8), LIGHT, { x: s * 0.029, y: -0.001, z: 0.058, s: [1.25, 0.8, 0.6], glow: true });
        k.add(sweep([{ at: [s * 0.006, 0.015, 0.072], w: 0.006 }, { at: [s * 0.03, 0.021, 0.068], w: 0.0085 }, { at: [s * 0.055, 0.022, 0.044], w: 0.004 }], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), ARMOUR, { shine: 0.6 });
        k.add(shape.ball(0.016, 7), SKIN, { x: s * 0.067, y: -0.01, z: -0.004, s: [0.5, 1.1, 0.8], shine: 0.4 });
      });
      // The crown: a band with rays that stand up like the sun's, the middle one highest.
      k.add(sweep([{ at: [0, 0.03, -0.002], w: 0.071, h: 0.071 }, { at: [0, 0.036, -0.002], w: 0.076, h: 0.076 }, { at: [0, 0.052, -0.004], w: 0.073, h: 0.073 }], { sides: 18, ends: ["open", "open"] }), ARMOUR, { shine: 0.9 });
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.42;
        const high = i % 2 === 0 ? 0.1 - Math.abs(i) * 0.009 : 0.058;
        k.group({ x: Math.sin(a) * 0.072, y: 0.046, z: Math.cos(a) * 0.072 - 0.004, ry: a, rx: 0.16 }, () => k.add(plate([[-0.0125, 0], [0.0125, 0], [0.009, high * 0.45], [0, high], [-0.009, high * 0.45]], 0.009, 0.002), PALE_GOLD, { shine: 0.8 }));
      }
      k.add(shape.gem(0.0125), LIGHT, { y: 0.046, z: 0.078, s: [0.9, 1.3, 0.6], glow: true });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    trunkOf(k, [[w.y - 0.07, w.w * 1.16, w.h * 1.2], [w.y - 0.02, w.w * 1.04, w.h * 1.04], [w.y + 0.03, w.w * 0.98, w.h, 0.002], [c.y - 0.02, c.w * 0.9, c.h * 0.92, 0.004], [c.y + 0.02, c.w * 1.02, c.h * 1.02, 0.006], [s.y + 0.01, c.w * 0.98, c.h * 0.84], [s.y + 0.045, 0.062, 0.056]], SKIN, { shine: 0.45, square: 2.5 });
    band(k, w.y - 0.006, [w.w * 1.08, w.h * 1.12], 0.017, dress.belt, 0.9, 16);
  },
  hand(k, _m, at, from) {
    const side = at[0] > 0 ? 1 : -1;
    const on = along(at, from);
    // A flared bracer, then the open palm.
    k.add(sweep([{ at: on(0.92), w: 0.052, h: 0.05 }, { at: on(0.78), w: 0.052, h: 0.05 }, { at: on(0.34), w: 0.036 }], { sides: 12, ends: [0, 0] }), ARMOUR, { shine: 0.9 });
    k.add(sweep([{ at: on(0.98), w: 0.052 }, { at: on(0.95), w: 0.057 }, { at: on(0.89), w: 0.053 }], { sides: 12, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.8 });
    openHand(k, SKIN, at, from, { size: 0.045, palm: [side * -0.25, 1, 0.35], curl: 0.75, shine: 0.45, side });
    // The light it holds.
    const [x, y, z] = [at[0] - side * 0.004, at[1] + 0.06, at[2] + 0.034];
    k.part(side > 0 ? "x1" : "spark", [x, y, z], () => {
      k.add(shape.ball(0.034, 12), 0xd8fbff, { x, y, z, glow: true });
      for (let i = 0; i < 6; i++) k.add(shape.cone(0.013, 0.046, 4), LIGHT, { x: x + Math.cos(i * 1.047) * 0.038, y: y + Math.sin(i * 1.047) * 0.038, z, rz: i * 1.047 - HALF, glow: true });
    });
  },
  foot(k, m, ankle, knee, dress) {
    fineBoot(k, m, ankle, knee, { colour: dress.boots, shine: 0.85, wide: 1.12 });
    k.add(dome(oval(0.031, 0.037, 10), 0.016, 0.02, 1), PALE_GOLD, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.044, rx: -0.1, shine: 0.8 });
  },
};

/** Both hands draw the light in and thrust it forward. */
const GAIT: Gait = {
  walk: "march", strike: "slash", shoot: "cast",
  own: {
    shoot(p) {
      const arm = curve(p, [[0, 0], [LOOSE * 0.72, 0.5], [LOOSE + 0.03, -0.95], [0.64, -0.9], [1, 0]]);
      const fore = curve(p, [[0, 0], [LOOSE * 0.72, -0.75], [LOOSE + 0.03, 0.72], [0.64, 0.68], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.72, -0.16], [LOOSE + 0.03, 0.2], [0.64, 0.18], [1, 0]]);
      const inward = curve(p, [[0, 0], [LOOSE + 0.03, 0.34], [0.64, 0.32], [1, 0]]);
      const s = curve(p, [[0, 1], [LOOSE * 0.9, 1.7], [LOOSE + 0.04, 0.02], [0.7, 0.02], [1, 1]]);
      return { body: { rx: lean, z: lean * 0.12 }, head: { rx: -lean * 0.6 }, armL: { rx: arm, ry: -inward }, armR: { rx: arm, ry: inward }, foreL: { rx: fore }, foreR: { rx: fore }, x1: { s }, spark: { s }, x2: { s: curve(p, [[0, 1], [LOOSE * 0.8, 1.35], [1, 1]]) }, legL: { rx: -lean * 1.8 }, legR: { rx: lean * 1.6 } };
    },
    /** A blow with the burning right fist. */
    strike(p) {
      const turn = curve(p, [[0, 0], [0.34, -0.6], [0.54, 0.65], [0.7, 0.6], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.34, -0.1], [0.54, 0.26], [0.7, 0.22], [1, 0]]);
      const arm = curve(p, [[0, 0], [0.34, 0.7], [0.54, -1.05], [0.7, -0.95], [1, 0]]);
      return { body: { rx: lean, z: Math.max(0, lean) * 0.2 }, chest: { ry: turn }, head: { ry: -turn * 0.8 }, armR: { rx: arm, ry: Math.max(0, turn) * 0.4 }, foreR: { rx: curve(p, [[0, 0], [0.34, -0.8], [0.54, 0.85], [0.7, 0.8], [1, 0]]) }, spark: { s: curve(p, [[0, 1], [0.5, 1.5], [1, 1]]) }, armL: { rx: lean * 1.4 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
    },
  },
};

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { handR: [-0.42, -0.4, 0.52], handL: [0.42, -0.4, 0.52], elbowR: [-1, -0.7, -0.6], elbowL: [1, -0.7, -0.6], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: SKIN, sleeve: SKIN, cuff: SKIN }),
  covers: "none",
  shoulders: true,
  chest(k, { m, banner }) {
    const { waist: w, chest: c, shoulder: s } = m;
    // Breast plates with a bright edge, and the light of his heart between them.
    trunkOf(k, [[c.y - 0.04, c.w * 0.9, c.h * 1.02, 0.004], [c.y + 0.012, c.w * 1.06, c.h * 1.14, 0.007], [s.y + 0.006, c.w * 1.02, c.h * 0.98, 0.002], [s.y + 0.044, 0.078, 0.07]], ARMOUR, { shine: 0.95, square: 2.6 });
    band(k, c.y - 0.036, [c.w * 0.94, c.h * 1.06], 0.007, PALE_GOLD, 0.85, 16, 2.6);
    k.add(sweep([{ at: [0, s.y + 0.03, 0.002], w: 0.084, h: 0.076 }, { at: [0, s.y + 0.05, 0.002], w: 0.09, h: 0.08 }, { at: [0, s.y + 0.062, 0.002], w: 0.078, h: 0.07 }], { sides: 14, ends: ["open", 0] }), PALE_GOLD, { shine: 0.85 });
    const front = c.h * 1.14;
    k.add(sweep([...oval(0.031, 0.031, 12), [0.031, 0] as [number, number]].map(([x, y]) => ({ at: [x, y + c.y + 0.006, front + 0.008] as V3, w: 0.008 })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), PALE_GOLD, { shine: 0.85 });
    k.part("x2", [0, c.y + 0.006, front], () => k.add(shape.ball(0.026, 10), 0xc4f8ff, { y: c.y + 0.006, z: front + 0.006, s: [1, 1, 0.6], glow: true }));
    both((e) => {
      // Three lapped shoulder plates that rise to a point.
      k.group({ x: e * s.x * 1.03, y: s.y + 0.012, rz: -e * 0.36 }, () => {
        for (let i = 2; i >= 0; i--) k.add(sweep([{ at: [e * i * 0.006, -0.028 - i * 0.026, 0], w: 0.08 - i * 0.005, h: 0.082 - i * 0.006 }, { at: [e * i * 0.006, -0.002 - i * 0.024, 0], w: 0.076 - i * 0.005, h: 0.078 - i * 0.006 }, { at: [e * i * 0.006, 0.03 - i * 0.022, 0], w: 0.046, h: 0.05 }], { sides: 12, ends: ["open", 0.012] }), i === 1 ? PALE_GOLD : ARMOUR, { shine: 0.9 });
        k.add(plate(mirrored([[0, 0], [0.05, 0.012], [0.105, 0.075], [0.04, 0.052], [0, 0.044]], e), 0.014, 0.004), PALE_GOLD, { x: -e * 0.01, shine: 0.85 });
      });
      // Ridges of the belly.
      for (const y of [0.032, 0.056]) k.add(shape.ball(0.02, 7), SKIN, { x: e * 0.022, y: w.y + y, z: w.h * 0.97, s: [1, 0.62, 0.5], shine: 0.45 });
    });
    // Long cloths in the owner's colour before and behind.
    for (const f of [1, -1]) {
      const row = (t: number): V3[] => [-1, -0.33, 0.33, 1].map((a, i) => [f * a * (0.062 + t * 0.016), w.y - 0.012 - t * (0.205 + (Math.abs(a) < 0.5 ? 0.022 : 0)), f * (w.h * 1.14 + t * 0.04 - (i % 3 === 0 ? 0.01 : 0))]);
      k.add(sheet([0, 0.35, 0.7, 0.9].map(row), 0.006), banner);
      k.add(sheet([0.9, 1].map(row), 0.008), PALE_GOLD, { shine: 0.5 });
    }
    k.add(dome(oval(0.034, 0.03, 10), 0.014, 0.012, 1), PALE_GOLD, { y: w.y - 0.006, z: w.h * 1.16, shine: 0.9 });
  },
};

const DRESS: Dress = { tunic: SKIN, sleeve: SKIN, cuff: SKIN, ...BODY.cloth };
export const gideon = {
  gait: GAIT,
  build: (k: Kit, banner: number): void =>
    poised(k, BODY, SET, banner, { L: { x: 0.105, z: 0.02, knee: [0.35, 0, 1] }, R: { x: -0.105, z: -0.01, knee: [-0.35, 0, 1] } }, DRESS, (kit, hip, knee) => limb(kit, hip, knee, [[0.02, 0.066], [0.5, 0.068]], ARMOUR, 0.9, 10)),
};
