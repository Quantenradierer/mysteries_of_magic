// Shadowfang, the swordsman (docs/art/models-3d.md, F): heavy dark plate with spiked shoulders, bare grim head with a black
// beard, a long cloak, and a two-handed sword as tall as a man.
import { type Kit, shape } from "../kit";
import type { Gait } from "../rig";
import { cap, both, DARK_LEATHER, type Dress, type EquipmentSet, fist, type Fit, GOLD, limb, type Race, shade } from "./soldier";
import { dome, lathe, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { CREST } from "./hero-form";
import { along, band, cloak, face, fineBoot, HALF, mirrored, poised, strand, trunkOf } from "./heroes-16";

const SKIN = 0xd6a07c;
const HAIR = 0x2e2a30;
const GREY = 0x8e8c94;
const PLATE = 0x76808f;
const DEEP = 0x565e6d;
const RED = 0x9c2f2c;

export const BODY: Race = {
  m: { unit: 1.28, hip: { x: 0.066, y: 0.25 }, thigh: 0.112, shin: 0.106, shoulder: { x: 0.146, y: 0.462 }, upper: 0.118, fore: 0.116, head: { y: 0.594, z: 0.022, r: 0.08 }, chest: { y: 0.4, w: 0.134, h: 0.1 }, waist: { y: 0.302, w: 0.104, h: 0.082 }, arm: 1.36, leg: 1.36 },
  skin: SKIN,
  cloth: { legs: DEEP, boots: PLATE, belt: DARK_LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: HAIR, jaw: 1.3, nose: 1.2, tilt: -0.35, neck: 0.045 });
      // A scar over the right eye.
      k.add(sweep([{ at: [-0.036, 0.042, 0.056], w: 0.002 }, { at: [-0.031, 0.02, 0.0655], w: 0.0032 }, { at: [-0.035, -0.022, 0.0605], w: 0.0032 }, { at: [-0.04, -0.034, 0.053], w: 0.0015 }], { sides: 4 }), 0xa65a4c);
      // Hair combed back, grey at the temples, and a knot behind.
      k.add(sweep([{ at: [0, -0.055, -0.03], w: 0.056, h: 0.038 }, { at: [0, -0.01, -0.022], w: 0.072, h: 0.056 }, { at: [0, 0.036, -0.012], w: 0.0755, h: 0.069 }, { at: [0, 0.07, -0.008], w: 0.062, h: 0.066 }, { at: [0, 0.092, -0.014], w: 0.034, h: 0.038 }], { sides: 14, ends: [0.004, 0.006] }), (x, y) => (Math.abs(x) > 0.06 && y < 0.04 ? GREY : HAIR), { crisp: true });
      strand(k, [[0, 0.086, -0.05], [0, 0.1, -0.09], [0.004, 0.05, -0.122], [0, -0.04, -0.116]], 0.024, HAIR, { flat: 0.9, sides: 7, root: 0.7 });
      k.add(lathe([[0.017, -0.009], [0.021, 0], [0.017, 0.009]], 8, { ends: ["open", "open"] }), GOLD, { y: 0.096, z: -0.07, rx: 1.2, shine: 0.8 });
      // A square beard, with a grey streak on either side of the chin.
      k.add(sweep([{ at: [0, -0.034, 0.026], w: 0.067, h: 0.036 }, { at: [0, -0.062, 0.036], w: 0.058, h: 0.036 }, { at: [0, -0.1, 0.046], w: 0.044, h: 0.028 }, { at: [0, -0.132, 0.05], w: 0.026, h: 0.017 }], { sides: 12, ends: ["open", 0.006], square: 2.5 }), (x, y) => (y < -0.06 && Math.abs(Math.abs(x) - 0.022) < 0.0085 ? GREY : HAIR), { crisp: true });
      both((s) => strand(k, [[s * 0.002, -0.03, 0.074], [s * 0.026, -0.036, 0.069], [s * 0.044, -0.058, 0.06]], 0.011, HAIR, { flat: 0.8, side: [0, 1, 0] }));
      k.add(shape.box(0.024, 0.0045, 0.006), 0x8d5146, { y: -0.05, z: 0.0725 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    trunkOf(k, [[w.y - 0.07, w.w * 1.12, w.h * 1.14], [w.y, w.w, w.h], [w.y + 0.05, c.w * 0.92, c.h * 0.96, 0.004], [c.y + 0.02, c.w * 1.03, c.h * 1.12, 0.008], [s.y + 0.008, c.w * 0.96, c.h * 0.94, 0.002], [s.y + 0.05, 0.078, 0.072, 0.004]], PLATE, { shine: 0.9, square: 2.6 });
    // The ridge of the breastplate, and rows of plates over the belly.
    for (const y of [0.022, 0.044]) band(k, w.y + y, [w.w * (1.02 + y * 1.5), w.h * (1.06 + y * 1.5)], 0.013, DEEP, 0.85, 16, 2.6);
    band(k, w.y - 0.004, [w.w * 1.07, w.h * 1.1], 0.016, dress.belt, 0, 16);
  },
  hand(k, _m, at, from) {
    const on = along(at, from);
    k.add(sweep([{ at: on(0.8), w: 0.056 }, { at: on(0.7), w: 0.054 }, { at: on(0.24), w: 0.037 }], { sides: 10, ends: [0, "open"] }), PLATE, { shine: 0.9 });
    k.add(sweep([{ at: on(0.84), w: 0.054 }, { at: on(0.77), w: 0.059 }], { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.8 });
    fist(k, DEEP, 0.041, at, 8);
  },
  foot(k, m, ankle, knee, dress) {
    fineBoot(k, m, ankle, knee, { colour: dress.boots, shine: 0.9, wide: 1.15 });
    k.add(cap(0.045, 0.034, 9), DEEP, { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.024, rx: HALF, shine: 0.9 });
    k.add(shape.cone(0.013, 0.04, 6), GOLD, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.066, rx: HALF, shine: 0.8 });
  },
};
const GAIT: Gait = { walk: "march", strike: "chop" };

/** Three lapped plates and a crest of spikes. */
function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.018, rz: -s * 0.34 }, () => {
    for (let i = 2; i >= 0; i--) {
      const [w, h, y] = [0.088 - i * 0.006, 0.09 - i * 0.007, -i * 0.027];
      k.add(sweep([{ at: [s * i * 0.006, y - 0.034, 0], w, h }, { at: [s * i * 0.006, y - 0.004, 0], w: w * 0.97, h: h * 0.97 }, { at: [s * i * 0.006, y + 0.03, 0], w: w * 0.62, h: h * 0.64 }], { sides: 12, ends: ["open", 0.014] }), i === 1 ? DEEP : PLATE, { shine: 0.9 });
    }
    k.add(sweep([{ at: [0, -0.041, 0], w: 0.0905, h: 0.0925 }, { at: [0, -0.03, 0], w: 0.0915, h: 0.0935 }], { sides: 12, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    for (const [x, high, a] of [[-0.024, 0.06, 0.1], [0.022, 0.08, 0.45], [0.062, 0.066, 0.95]] as const) k.group({ x: s * x, y: 0.034 - Math.max(0, x) * 0.42, rz: -s * a }, () => k.add(sweep([{ at: [0, 0, 0], w: 0.0175 }, { at: [0, high * 0.45, 0], w: 0.011 }, { at: [0, high, 0], w: 0.001 }], { sides: 6 }), 0xb9c1cb, { shine: 0.9 }));
  });
}

export const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.5, handR: [0.2, -0.42, 0.74], onShaft: [0.2, -0.31, 0.02], handL: [-0.1, -0.7, 0.6], elbowR: [-1, -0.5, -0.4], elbowL: [1, -0.4, -0.1], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: PLATE, sleeve: DEEP, cuff: DEEP }),
  covers: "none",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    const { waist: w, chest: c, shoulder: s } = m;
    both((e) => pauldron(k, f, e));
    k.group({ ry: f.trunk }, () => {
      // A high collar of steel, and gold lines that meet on the breast.
      k.add(sheet([0, 1].map((t) => Array.from({ length: 13 }, (_, i): V3 => { const a = 0.5 + ((Math.PI * 2 - 1) * i) / 12; return [Math.sin(a) * (0.084 + t * 0.026), s.y + 0.026 + t * (0.05 - Math.cos(a) * 0.024), Math.cos(a) * (0.076 + t * 0.03) + 0.004]; })), 0.008), DEEP, { shine: 0.85 });
      both((e) => {
        const line = (up: number): V3[] => [[0, c.y - 0.042 + up, c.h * 1.12 + 0.006], [e * 0.05, c.y - 0.012 + up, c.h * 1.1 + 0.005], [e * 0.105, c.y + 0.03 + up, c.h * 0.86 + 0.01]];
        k.add(sheet(e > 0 ? [line(0), line(0.013)] : [line(0.013), line(0)], 0.004), GOLD, { shine: 0.8 });
      });
      // Plates over the hips, and a red cloth between them.
      both((e) => {
        for (const [i, y] of [[1, -0.055], [0, -0.018]] as const) k.group({ x: e * 0.076, y: w.y + y, z: 0.012, rz: e * 0.24, ry: e * 0.75 }, () => k.add(dome(mirrored([[-0.05, 0.02], [-0.054, -0.036], [0, -0.052], [0.054, -0.036], [0.05, 0.02]], e).reverse().map(([x, yy]) => [x, yy - 0.002] as [number, number]), 0.03, 0.01, 2), i ? DEEP : PLATE, { z: 0.052, shine: 0.9 }));
      });
      for (const e of [1, -1]) k.add(sheet([0, 0.5, 0.9, 1].map((t): V3[] => [-1, 0, 1].map((a) => [e * a * (0.04 + t * 0.012), w.y - 0.012 - t * (0.165 + (a === 0 ? 0.026 : 0)), e * (w.h * 1.14 + t * 0.045 + (a === 0 ? 0.008 : 0))])), 0.006), (_x, y) => (y < w.y - 0.165 ? GOLD : RED), { crisp: true });
      k.add(dome(oval(0.034, 0.03, 8), 0.014, 0.012, 1), GOLD, { y: w.y - 0.004, z: w.h * 1.12, shine: 0.85 });
    });
    cloak(k, m, { colour: banner, trim: GOLD, edge: 0.07, lining: RED, crest: { outline: CREST.sword, colour: GOLD, at: 0.44, size: 0.068 }, wide: [0.125, 0.215], long: s.y - 0.055, torn: 0.034, folds: 5, back: [c.h * 1.15, c.h + 0.1], fold: 0.02 });
    both((e) => k.add(shape.ball(0.021, 8), GOLD, { x: e * 0.088, y: s.y + 0.034, z: 0.058, s: [1, 1, 0.6], shine: 0.85 }));
  },
  weapon(k, f) {
    // Along the line of both hands, the blade over the upper one; the flat of it turned to the front.
    const [x, y, z] = f.twoHands ? f.shaft.map((v) => -v) as [number, number, number] : [0, 1, 0];
    const long = Math.hypot(x, y, z);
    k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, () => k.group({ ry: -0.35 }, () => {
      k.add(lathe([[0.0125, -0.15], [0.0145, -0.06], [0.013, 0.048]], 8), DARK_LEATHER);
      for (let i = 0; i < 4; i++) k.add(lathe([[0.0165, -0.006], [0.0165, 0.006]], 8, { ends: ["open", "open"] }), GOLD, { y: -0.115 + i * 0.047 - (i > 2 ? 0.004 : 0), shine: 0.7 });
      k.add(lathe([[0.012, -0.184], [0.024, -0.17], [0.022, -0.155], [0.012, -0.146]], 9, { ends: [0.006, 0] }), GOLD, { shine: 0.85 });
      // The guard bends towards the blade and ends in points.
      both((s) => k.add(sweep([{ at: [0, 0.052, 0], w: 0.019, h: 0.017 }, { at: [s * 0.058, 0.056, 0], w: 0.015, h: 0.014 }, { at: [s * 0.105, 0.082, 0], w: 0.004, h: 0.005 }], { sides: 7, side: [0, 1, 0] }), GOLD, { shine: 0.85 }));
      k.add(shape.gem(0.02), RED, { y: 0.054, s: [0.9, 1, 1.25], shine: 0.5 });
      // A blade as broad as a hand, with a groove and two spikes above the guard.
      const blade: [number, number][] = [[0.026, 0.066], [0.03, 0.1], [0.054, 0.132], [0.034, 0.142], [0.0385, 0.3], [0.041, 0.5], [0.034, 0.56], [0, 0.625]];
      const outline = [...blade, ...blade.slice(0, -1).reverse().map(([px, py]) => [-px, py] as [number, number])];
      k.add(plate(outline, 0.016, 0.0068), (px) => (Math.abs(px) > 0.031 ? 0xe4eaf0 : 0xa9b4c0), { shine: 0.95 });
      k.add(plate([[-0.0085, 0.08], [0.0085, 0.08], [0.0065, 0.44], [0, 0.47], [-0.0065, 0.44]], 0.0185, 0.001), 0x6d7684, { shine: 0.8 });
    }));
  },
};
export const DRESS: Dress = { tunic: PLATE, sleeve: DEEP, cuff: DEEP, ...BODY.cloth };

export const shadowfang = {
  gait: GAIT,
  build: (k: Kit, banner: number): void => poised(k, BODY, SET, banner, { L: { x: 0.115, z: 0.075, knee: [0.4, 0, 1] }, R: { x: -0.12, z: -0.055, knee: [-0.7, 0, 1] } }, DRESS, (kit, hip, knee) => limb(kit, hip, knee, [[0.05, 0.063], [0.5, 0.066], [0.9, 0.056]], PLATE, 0.9, 10)),
};
