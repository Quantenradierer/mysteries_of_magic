// Astrid, the amazon (docs/art/models-3d.md, F): tall and long-legged, bronze armour, a high plume of hair, a crescent shield
// and a throwing spear raised over the shoulder.
import { type Kit, shape } from "../kit";
import { curve, drawnBack, letGo } from "../motion";
import type { Gait } from "../rig";
import { dome, lathe, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { along, band, cloak, face, fineBoot, mirrored, PALE_GOLD, poised, strand, trunkOf } from "./heroes-16";
import { spearHead, strapped } from "./sets";
import { both, type Dress, type EquipmentSet, fist, GOLD, LEATHER, type Race, shade, WOOD } from "./soldier";

const SKIN = 0xc2855a;
const HAIR = 0x5a2c1e;
const BRONZE = 0xd08a45;
const KILT = 0xa8563a;

const BODY: Race = {
  m: { unit: 1.2, hip: { x: 0.052, y: 0.305 }, thigh: 0.134, shin: 0.128, shoulder: { x: 0.112, y: 0.51 }, upper: 0.108, fore: 0.104, head: { y: 0.63, z: 0.014, r: 0.074 }, chest: { y: 0.462, w: 0.094, h: 0.072 }, waist: { y: 0.37, w: 0.067, h: 0.054 }, arm: 1.1, leg: 1.2 },
  skin: SKIN,
  cloth: { legs: SKIN, boots: BRONZE, belt: LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: HAIR, lips: 0x9e3f38, jaw: 0.94, nose: 0.85, lashes: true, neck: 0.029 });
      // Hair drawn tight to the crown, and from there a mane down to the hips.
      k.add(sweep([{ at: [0, -0.05, -0.03], w: 0.048, h: 0.032 }, { at: [0, -0.02, -0.02], w: 0.0695, h: 0.053 }, { at: [0, 0.03, -0.01], w: 0.074, h: 0.069 }, { at: [0, 0.064, -0.008], w: 0.061, h: 0.064 }, { at: [0, 0.086, -0.012], w: 0.032, h: 0.036 }], { sides: 14, ends: [0.004, 0.006] }), HAIR);
      k.add(sweep([{ at: [0, 0.078, -0.034], w: 0.026 }, { at: [0, 0.112, -0.05], w: 0.023 }], { sides: 9, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      for (const [x, w, end, c] of [[0, 0.034, -0.25, HAIR], [0.026, 0.024, -0.19, shade(HAIR, 1.25)], [-0.026, 0.024, -0.205, shade(HAIR, 1.15)]] as const) strand(k, [[x * 0.3, 0.1, -0.044], [x * 0.7, 0.15, -0.082], [x, 0.12, -0.142], [x * 1.3, 0.02, -0.158], [x * 1.5, -0.1, -0.13], [x * 1.1, end, -0.142]], w, c, { flat: 0.85, sides: 7, root: 0.5 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    // Bare middle between the breastplate and the kilt.
    trunkOf(k, [[w.y - 0.075, w.w * 1.28, w.h * 1.3], [w.y - 0.03, w.w * 1.16, w.h * 1.14], [w.y + 0.012, w.w * 0.98, w.h * 0.98], [c.y - 0.03, c.w * 0.82, c.h * 0.84, 0.003], [c.y + 0.02, c.w * 0.94, c.h * 0.94, 0.004], [s.y + 0.006, c.w * 0.92, c.h * 0.74], [s.y + 0.036, 0.044, 0.042]], SKIN);
    k.add(shape.gem(0.005), shade(SKIN, 0.6), { y: w.y + 0.004, z: w.h * 0.98, s: [0.7, 1.2, 0.5] });
    band(k, w.y - 0.03, [w.w * 1.22, w.h * 1.24], 0.015, dress.belt, 0, 16);
  },
  hand(k, m, at, from) {
    const on = along(at, from);
    k.add(sweep([{ at: on(0.8), w: 0.034 * m.arm }, { at: on(0.55), w: 0.035 * m.arm }, { at: on(0.24), w: 0.027 * m.arm }], { sides: 10, ends: [0, 0] }), BRONZE, { shine: 0.85 });
    for (const t of [0.78, 0.26]) k.add(sweep([{ at: on(t + 0.03), w: (0.031 + (t - 0.26) * 0.013) * m.arm }, { at: on(t - 0.03), w: (0.031 + (t - 0.26) * 0.013) * m.arm }], { sides: 10, ends: [0, 0] }), PALE_GOLD, { shine: 0.8 });
    fist(k, SKIN, 0.033, at, 8);
  },
  foot(k, m, ankle, knee) {
    // Sandals, and greaves with a knee plate.
    fineBoot(k, m, ankle, knee, { colour: shade(LEATHER, 1.2), top: 0.3, wide: 0.92 });
    const on = along(ankle, knee);
    k.add(sweep([{ at: on(0.18), w: 0.0315 * m.leg }, { at: on(0.6), w: 0.0375 * m.leg }, { at: on(0.92), w: 0.0345 * m.leg }], { sides: 10, ends: ["open", 0] }), BRONZE, { shine: 0.85 });
    k.add(sweep([{ at: on(0.17), w: 0.0325 * m.leg }, { at: on(0.23), w: 0.034 * m.leg }], { sides: 10, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.8 });
    const out = knee[0] < 0 ? -0.46 : 0.2;
    k.add(plate([[-0.022, -0.03], [0.022, -0.03], [0.026, 0.012], [0, 0.044], [-0.026, 0.012]], 0.014, 0.004), PALE_GOLD, { x: knee[0] + Math.sin(out) * 0.044, y: knee[1] - 0.004, z: knee[2] + Math.cos(out) * 0.044, ry: out, shine: 0.8 });
  },
};

/** The spear goes back and is driven forward from the shoulder, level all the way. */
const GAIT: Gait = {
  walk: "march", strike: "thrust", before: "throw",
  own: {
    // The throw: further back than for the thrust, and the arm follows through.
    before(p) {
      const [back, out] = [drawnBack(p), letGo(p)];
      const [arm, turn, lean] = [out * 0.95 - back * 0.55, out * 0.75 - back * 0.55, out * 0.3 - back * 0.2];
      const fore = out * 0.45 - back * 0.25;
      return { body: { rx: lean, z: Math.max(0, lean) * 0.25 }, chest: { ry: turn }, head: { ry: -turn * 0.85, rx: -lean * 0.4 }, armR: { rx: arm }, foreR: { rx: fore }, weapon: { rx: -arm - lean - fore, ry: -turn * 0.75 }, armL: { rx: lean, ry: -turn * 0.4 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.7 } };
    },
    strike(p) {
      const arm = curve(p, [[0, 0], [0.32, -0.4], [0.54, 0.85], [0.68, 0.8], [1, 0]]);
      const turn = curve(p, [[0, 0], [0.32, -0.4], [0.54, 0.7], [0.68, 0.65], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.32, -0.16], [0.54, 0.3], [0.68, 0.26], [1, 0]]);
      return { body: { rx: lean, z: Math.max(0, lean) * 0.25 }, chest: { ry: turn }, head: { ry: -turn * 0.85, rx: -lean * 0.4 }, armR: { rx: arm }, foreR: { rx: curve(p, [[0, 0], [0.32, -0.2], [0.54, 0.45], [0.68, 0.4], [1, 0]]) }, weapon: { rx: -arm - lean - curve(p, [[0, 0], [0.32, -0.2], [0.54, 0.45], [0.68, 0.4], [1, 0]]) + curve(p, [[0, 0], [0.54, 0.16], [1, 0]]), ry: -turn * 0.75 }, armL: { rx: lean, ry: -turn * 0.4 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.7 }, tail: { rx: Math.max(0, lean) } };
    },
  },
};

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.5, handR: [-0.52, 0.5, -0.12], handL: [0.68, -0.52, 0.32], elbowR: [-1, 0, -0.1], elbowL: [1, -0.6, -0.2], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: BRONZE, sleeve: SKIN, cuff: SKIN }),
  covers: "none",
  shoulders: false,
  head(k, f) {
    // A bronze diadem that rises to a point, with a small swept wing over each ear.
    inHead(k, f.m, () => {
      const row = (up: number, out: number): V3[] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 3.6 - 1.8; const peak = Math.max(0, 1 - Math.abs(a) / 0.8); return [Math.sin(a) * (0.075 + out), 0.03 + up * (0.02 + peak * 0.036), Math.cos(a) * (0.074 + out) - 0.006]; });
      k.add(sheet([row(0, 0), row(0.5, 0.004), row(1, 0.002)], 0.005), BRONZE, { shine: 0.9 });
      k.add(sheet([row(0, 0.004), row(0.22, 0.005)], 0.004), PALE_GOLD, { shine: 0.8 });
      k.add(shape.gem(0.0115), f.banner, { y: 0.054, z: 0.077, s: [0.9, 1.3, 0.5], shine: 0.5 });
      both((s) => {
        k.group({ x: s * 0.073, y: 0.026, z: 0.004, ry: s * 1.25 }, () => {
          for (const [a, long] of [[0.1, 0.064], [0.5, 0.054], [0.9, 0.042]] as const) k.group({ rz: s * (0.35 + a) }, () => k.add(plate(mirrored([[-0.012, 0], [0.012, 0], [0.014, long * 0.55], [0.002, long], [-0.011, long * 0.5]], s), 0.007, 0.002), a > 0.3 ? BRONZE : PALE_GOLD, { shine: 0.85 }));
        });
      });
    });
  },
  chest(k, f) {
    const { m, banner } = f;
    const { waist: w, chest: c, shoulder: s } = m;
    k.group({ ry: f.trunk }, () => {
      // A short breastplate with gold edges, and straps over the shoulders.
      trunkOf(k, [[c.y - 0.05, c.w * 0.85, c.h * 0.95, 0.003], [c.y - 0.02, c.w * 0.98, c.h * 1.06, 0.004], [c.y + 0.012, c.w * 1.06, c.h * 1.1, 0.005], [c.y + 0.034, c.w * 0.98, c.h * 0.98, 0.004]], BRONZE, { shine: 0.9 });
      both((e) => k.add(shape.ball(0.034, 10), BRONZE, { x: e * 0.036, y: c.y + 0.002, z: c.h * 0.86, s: [1, 0.95, 0.75], shine: 0.9 }));
      band(k, c.y - 0.05, [c.w * 0.89, c.h * 1.0], 0.007, PALE_GOLD, 0.8, 16);
      band(k, c.y + 0.036, [c.w * 0.98, c.h * 0.98], 0.006, PALE_GOLD, 0.8, 16);
      // The kilt: strips of leather with bronze ends over a skirt in the owner's colour.
      const skirt = (t: number, i: number, r = 1): V3 => { const a = (i / 28) * Math.PI * 2; return [Math.sin(a) * w.w * (1.24 + t * 0.62) * r, w.y - 0.036 - t * 0.115, Math.cos(a) * w.h * (1.28 + t * 0.75) * r]; };
      k.add(sheet([1, 0.85, 0.4, 0].map((t) => Array.from({ length: 29 }, (_, i) => skirt(t, i, i % 2 ? 1.05 : 0.97))), 0.004), (_x, y) => (y < w.y - 0.036 - 0.1 ? PALE_GOLD : banner), { crisp: true });
      for (let i = 0; i < 14; i += 2) {
        k.add(sheet([0.86, 0.66, 0.3, 0].map((t) => [i * 2 - 0.62, i * 2 + 0.62].map((j) => skirt(t, j, 1.1))), 0.005), (_x, y) => (y < w.y - 0.036 - 0.08 ? BRONZE : KILT), { crisp: true, shine: 0.3 });
      }
      k.add(dome(oval(0.026, 0.026, 10), 0.012, 0.01, 1), GOLD, { y: w.y - 0.03, z: w.h * 1.25, shine: 0.85 });
    });
    // One bronze shoulder, on the shield side, and a short cape from it.
    k.group({ x: s.x * 1.02, y: s.y + 0.008, rz: -0.4 }, () => {
      for (let i = 1; i >= 0; i--) k.add(sweep([{ at: [0, -0.026 - i * 0.024, 0], w: 0.054, h: 0.057 }, { at: [0, 0.002 - i * 0.022, 0], w: 0.05, h: 0.053 }, { at: [0, 0.026 - i * 0.02, 0], w: 0.03, h: 0.032 }], { sides: 10, ends: ["open", 0.008] }), i ? PALE_GOLD : BRONZE, { shine: 0.9 });
    });
    k.add(sheet([-1, 1].map((o) => [[-0.09, s.y - 0.028, c.h * 0.74], [-0.02, s.y + 0.012, c.h * 0.82], [0.05, s.y + 0.034, 0.046], [0.078, s.y + 0.036, 0], [0.05, s.y + 0.03, -0.05]].map(([x, y, z]): V3 => [x!, y! + o * 0.011, z! + 0.006])), 0.006), banner);
    cloak(k, m, { colour: banner, trim: PALE_GOLD, edge: 0.09, lining: KILT, wide: [0.05, 0.09], x: 0.055, long: 0.24, folds: 3, back: [c.h * 0.95, c.h + 0.045] });
  },
  weapon(k) {
    // Held at its middle, the point forward and a little up.
    k.group({ rx: 1.22, rz: 0 }, () => {
      k.add(sweep([{ at: [0, -0.36, 0], w: 0.0095 }, { at: [0, 0, 0], w: 0.0125 }, { at: [0, 0.31, 0], w: 0.0105 }], { sides: 8, ends: [0.004, 0] }), WOOD);
      for (const y of [-0.03, 0.03]) k.add(lathe([[0.0145, y - 0.012], [0.0145, y + 0.012]], 8, { ends: ["open", "open"] }), LEATHER);
      spearHead(k, 0.3, 1.2);
      k.add(lathe([[0.012, 0.27], [0.019, 0.285], [0.017, 0.305]], 8), GOLD, { shine: 0.85 });
      k.add(shape.cone(0.013, 0.045, 6), BRONZE, { y: -0.378, rx: Math.PI, shine: 0.8 });
    });
  },
  left(k, f) {
    // The crescent shield of the amazons.
    strapped(k, f, 0.35, -0.55, () => {
      const arc = Array.from({ length: 13 }, (_, i): [number, number] => { const a = Math.PI * (0.86 + (i / 12) * 1.28); return [Math.cos(a) * 0.132, Math.sin(a) * 0.132]; });
      const inner: [number, number][] = [[0.066, 0.036], [0.03, 0.012], [0, 0.044], [-0.03, 0.012], [-0.066, 0.036]];
      const outline = [...arc, ...inner];
      const small = outline.map(([x, y]): [number, number] => [x * 0.84, y * 0.86 - 0.006]);
      k.group({ y: 0.035 }, () => {
        // Its back in the owner's colour too. She holds it out to her side: before her, its points showed over her head from
        // behind and looked like ears.
        k.add(plate(outline, 0.016, 0.005), (_x, _y, _z, n) => (n.z < -0.7 ? shade(f.banner, 0.85) : BRONZE), { z: 0.004, shine: 0.9 });
        k.add(plate(small, 0.014, 0.003), f.banner, { z: 0.013 });
        k.add(dome(oval(0.036, 0.036, 12), 0.024, 0.008, 2), PALE_GOLD, { y: -0.052, z: 0.018, shine: 0.9 });
        both((s) => k.add(shape.ball(0.009, 6), PALE_GOLD, { x: s * 0.082, y: -0.03, z: 0.021, shine: 0.8 }));
      });
    });
  },
};
const DRESS: Dress = { tunic: BRONZE, sleeve: SKIN, cuff: SKIN, ...BODY.cloth };

export const astrid = {
  gait: GAIT,
  build: (k: Kit, banner: number): void => poised(k, BODY, SET, banner, { L: { x: 0.082, z: 0.095, knee: [0.2, 0, 1] }, R: { x: -0.082, z: -0.075, knee: [-0.5, 0, 1] } }, DRESS),
};
