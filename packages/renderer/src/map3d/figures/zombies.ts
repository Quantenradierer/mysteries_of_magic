// Zombies (docs/art/models-3d.md, E): green-grey corpses in torn clothes, the head fallen to one side, both arms stretched
// forward. One leg drags behind.
import { shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { bareFoot, boot, inHead, mix, neck, skull, tunic } from "./body";
import { clawHand, tint } from "./fiends";
import type { Finished } from "./finished";
import { lock } from "./pelt";
import { both, type EquipmentSet, type Race, shade, soldier } from "./soldier";

const SKIN = 0xa3c281;
const SORE = 0x6d8a5c;
const HAIR = 0x6b5d4c;
const TROUSERS = 0xa08a66;

const CORPSE: Race = {
  m: {
    unit: 1.04,
    hip: { x: 0.052, y: 0.205 },
    thigh: 0.09,
    shin: 0.083,
    shoulder: { x: 0.112, y: 0.368, z: 0.022 },
    upper: 0.1,
    fore: 0.104,
    head: { y: 0.462, z: 0.056, r: 0.08 },
    chest: { y: 0.32, w: 0.098, h: 0.074 },
    waist: { y: 0.238, w: 0.08, h: 0.062 },
    arm: 1,
    leg: 1,
    lean: 0.022,
  },
  skin: SKIN,
  cloth: { legs: TROUSERS, boots: 0x6f5a44, belt: 0x5d4a3a },

  head(k, m) {
    inHead(k, m, () => {
      k.group({ rx: 0.35, y: -0.01 }, () => neck(k, SKIN, 0.03));
      k.group({ rz: -0.3, rx: 0.12, ry: 0.1 }, () => {
        skull(k, (x, y, z) => tint(y > 0.03 && x > 0.01 && z < 0.05 ? SORE : SKIN, SORE, Math.sin(x * 70 + 1) * Math.cos(y * 55 + z * 40) * 0.8 - (y + 0.03) * 3), 11, 1.05);
        // The jaw hangs open.
        k.add(sweep([{ at: [0, -0.071, 0.05], w: 0.026, h: 0.014 }, { at: [0, -0.036, 0.054], w: 0.029, h: 0.014 }], { sides: 8, ends: [0.004, 0.004] }), 0x3a1a1c);
        for (const x of [-0.014, 0.004, 0.016]) k.add(shape.box(0.009, 0.011, 0.006), 0xf0e8c8, { x, y: -0.04, z: 0.069 });
        k.add(sweep([{ at: [0, -0.092, 0.046], w: 0.022, h: 0.018 }, { at: [0, -0.074, 0.048], w: 0.034, h: 0.026 }], { sides: 7, ends: [0.004, 0] }), shade(SKIN, 0.93));
        k.add(shape.cone(0.013, 0.026, 4), shade(SKIN, 0.86), { y: -0.012, z: 0.07 });
        // Dark rings, and one eye larger than the other.
        both((s) => {
          k.add(shape.rock(0.023), 0x4c5f48, { x: s * 0.029, y: 0.01, z: 0.054, s: [1, 1, 0.5] });
          k.add(shape.ball(s > 0 ? 0.0155 : 0.0115, 6), 0xf7ffc4, { x: s * 0.029, y: 0.01, z: 0.062, s: [1, 1, 0.65], glow: true });
          k.add(shape.gem(0.0045), 0x4c5f48, { x: s * 0.029 + 0.002, y: 0.007, z: s > 0 ? 0.072 : 0.0695 });
          k.add(shape.rock(0.017), shade(SKIN, 0.9), { x: s * 0.066, y: -0.002, z: -0.004, s: [0.5, 1, 0.8] });
        });
        // Hair is left on one side only.
        k.add(sweep([{ at: [-0.016, 0.002, -0.034], w: 0.062, h: 0.042 }, { at: [-0.014, 0.05, -0.016], w: 0.062, h: 0.056 }, { at: [-0.018, 0.076, -0.006], w: 0.036, h: 0.04 }], { sides: 8, ends: [0.012, 0.012] }), HAIR);
        // It hangs in strings, over the brow, the ear and the neck.
        for (const [x, y, z, long, dx, dz] of [[-0.066, 0.03, 0.008, 0.09, -0.2, 0.2], [-0.07, 0.026, -0.02, 0.1, -0.2, -0.1], [-0.05, 0.02, -0.058, 0.09, 0, -0.4], [-0.014, 0.022, -0.074, 0.1, 0, -0.3], [0.022, 0.024, -0.068, 0.08, 0.1, -0.3]] as const) { const r = Math.hypot(x, z); lock(k, { at: [x, y, z], out: [x / r, 0.15, z / r] }, { long, w: 0.019, flow: [dx, -1, dz], lift: 0.12, colour: shade(HAIR, 0.82), tip: HAIR }); }
        for (const [x, z, a] of [[-0.05, 0.036, 0.4], [-0.02, 0.052, 0.1]] as const) k.add(shape.cone(0.013, 0.046, 3), HAIR, { x, y: 0.05, z, rx: 2.8, rz: a });
      });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.085, trim: shade(dress.tunic, 0.8), torn: 0.03, neck: 0.044 });
    // A hole in the shirt, with ribs in it.
    k.group({ x: 0.04, y: 0.306, z: m.chest.h + 0.013, ry: 0.4, rx: -0.12 }, () => {
      k.add(sheet([[[-0.03, -0.028, 0], [0.006, -0.04, 0.001], [0.03, -0.02, -0.004]], [[-0.034, 0.014, 0], [0, 0.03, 0.002], [0.032, 0.018, -0.004]]], 0), SORE);
      for (const y of [-0.016, 0.004]) k.add(shape.box(0.046, 0.0075, 0.008), 0xeee3c4, { y, z: 0.002, rz: 0.08 });
    });
  },
  hand(k, m, at, from) {
    // Limp hands, the fingers hanging.
    clawHand(k, at[0] > 0 ? 1 : -1, at, from, { size: 0.031 * m.unit, skin: SKIN, claw: shade(SKIN, 0.8), long: 0.9, spread: 0.35, curl: [0, -1.5, -0.2] });
  },
  foot(k, m, ankle, knee) {
    if (ankle[0] > 0) boot(k, m, ankle, knee, 0x98795a, false);
    else bareFoot(k, m, ankle, knee, (_x, y) => (y > knee[1] - 0.03 ? TROUSERS : SKIN));
  },
};

const SHUFFLE: Gait = {
  walk: "march",
  strike: "chop",
  own: {
    // The left leg steps, the right one is pulled after it; the whole body sways over the standing leg.
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      const a = (at * 1.5 + offset * 0.4) * TAU;
      const s = Math.sin(a) * k;
      const late = Math.sin(a - 0.8) * k;
      return {
        body: { rz: s * 0.11, rx: 0.1 * k, y: Math.max(0, Math.cos(a)) * 0.012 * k },
        chest: { ry: -s * 0.12, rx: 0.06 * k + late * 0.05 },
        head: { rz: -late * 0.2, rx: 0.1 * k },
        legL: { rx: -s * 0.55 },
        shinL: { rx: Math.max(0, Math.cos(a)) * 0.6 * k },
        legR: { rx: s * 0.4 + 0.12 * k, rz: -0.08 * k },
        shinR: { rx: 0.12 * k },
        armL: { rx: late * 0.16 },
        armR: { rx: -s * 0.16 },
        foreL: { rx: s * 0.12 },
        foreR: { rx: -late * 0.12 },
      };
    },
    // It falls on its victim with both arms and its teeth.
    strike(p) {
      const arms = curve(p, [[0, 0], [0.36, -0.75], [0.56, 0.42], [0.72, 0.36], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.34, -0.2], [0.56, 0.36], [0.72, 0.34], [1, 0]]);
      return {
        body: { rx: lean * 0.7, z: lean * 0.16 },
        chest: { rx: lean * 0.6 },
        head: { rx: -lean * 0.9, rz: curve(p, [[0, 0], [0.4, 0.3], [0.7, 0.3], [1, 0]]) },
        armL: { rx: arms, ry: -Math.max(0, arms) * 0.5 },
        armR: { rx: arms * 0.9, ry: Math.max(0, arms) * 0.5 },
        legL: { rx: -lean * 1.3 },
        legR: { rx: lean * 1.2 },
      };
    },
    idle(p) {
      const k = envelope(p, 1, 0.3);
      const s = Math.sin(p * TAU) * k;
      return { body: { rz: s * 0.06 }, chest: { ry: -s * 0.08 }, head: { rz: s * 0.35, rx: -k * 0.1 }, armL: { rx: s * 0.14 }, armR: { rx: -s * 0.14 } };
    },
  },
};

const RAGS: EquipmentSet = {
  gait: SHUFFLE,
  stance: { handR: [0.02, -0.22, 0.94], handL: [0.02, 0.04, 0.96], elbowR: [-0.6, -1, 0], elbowL: [0.6, -1, 0], feet: { left: 0.05, right: -0.055 } },
  dress: (banner, skin) => ({ tunic: tint(banner, 0x8a7a5e, 0.22), sleeve: tint(banner, 0x8a7a5e, 0.22), cuff: skin }),
  covers: "none",
  chest(k, { m, handR, banner }) {
    // The right sleeve ends in a rag at the elbow.
    const from: V3 = [-m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
    const at = mix(from, handR, 0.42);
    k.add(shape.cone(0.03, 0.055, 4), tint(banner, 0x8a7a5e, 0.4), { x: at[0], y: at[1] - 0.03, z: at[2] - (m.lean ?? 0), rx: Math.PI });
  },
};

export const zombies: Finished = { gait: SHUFFLE, build: (k, banner) => soldier(k, CORPSE, RAGS, banner) };
