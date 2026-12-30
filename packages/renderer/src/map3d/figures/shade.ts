// Shade, the rogue captain (docs/art/models-3d.md, F): a long wine-red coat, a three-cornered hat with feathers, an eyepatch,
// and a sword in each hand.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Gait, Turn } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { byCell, combed } from "./hero-form";
import { along, band, face, fineBoot, gown, HALF, poised, strand, trunkOf } from "./heroes-16";
import { both, CREAM, DARK_LEATHER, type Dress, type EquipmentSet, fist, GOLD, LEATHER, type Measures, type Race, shade as shadeColor } from "./soldier";

const SKIN = 0xd9a279;
const HAIR = 0x4a3833;
const COAT = 0x8a2f49;
const M: Measures = { unit: 1.18, hip: { x: 0.053, y: 0.25 }, thigh: 0.108, shin: 0.1, shoulder: { x: 0.118, y: 0.442 }, upper: 0.104, fore: 0.1, head: { y: 0.565, z: 0.016, r: 0.08 }, chest: { y: 0.39, w: 0.104, h: 0.076 }, waist: { y: 0.302, w: 0.08, h: 0.063 }, arm: 1.16, leg: 1.12 };

const BODY: Race = {
  m: M,
  skin: SKIN,
  cloth: { legs: 0x6c6470, boots: 0x7a4e30, belt: DARK_LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: HAIR, tilt: -0.1, nose: 1.15 });
      // A patch over his left eye.
      k.add(shape.ball(0.021, 8), 0x2a2526, { x: 0.028, y: 0, z: 0.056, s: [1, 1.05, 0.62] });
      k.add(sweep([[-0.064, 0.036, 0.026], [-0.02, 0.026, 0.067], [0.028, 0.012, 0.066], [0.066, -0.012, 0.024], [0.07, -0.02, -0.01]].map((at) => ({ at: at as unknown as V3, w: 0.005, h: 0.0025 })), { sides: 4, side: [0, 1, 0] }), 0x2a2526);
      // Moustache with turned-up ends, and a pointed beard.
      both((s) => strand(k, [[s * 0.002, -0.034, 0.071], [s * 0.026, -0.042, 0.064], [s * 0.046, -0.034, 0.056], [s * 0.058, -0.016, 0.054]], 0.0085, HAIR, { flat: 0.8, side: [0, 1, 0], root: 0.7 }));
      k.add(sweep([{ at: [0, -0.06, 0.056], w: 0.014, h: 0.01 }, { at: [0, -0.083, 0.05], w: 0.017, h: 0.013 }, { at: [0, -0.118, 0.05], w: 0.003, h: 0.003 }], { sides: 7, ends: [0.003, 0.002] }), HAIR);
      // Hair to the shoulders, tied behind.
      k.add(combed(sweep([{ at: [0, -0.07, -0.034], w: 0.054, h: 0.032 }, { at: [0, -0.03, -0.024], w: 0.072, h: 0.051 }, { at: [0, 0.03, -0.012], w: 0.075, h: 0.067 }], { sides: 14, ends: ["open", "open"] }), 14, 3, 0.1), byCell(14, (_j, i) => (i % 4 < 2 ? HAIR : shadeColor(HAIR, 1.2))));
      strand(k, [[0, -0.05, -0.062], [0.006, -0.1, -0.088], [-0.004, -0.165, -0.086]], 0.023, HAIR, { flat: 0.8 });
      k.add(sweep([{ at: [0, -0.066, -0.073], w: 0.02 }, { at: [0.002, -0.08, -0.079], w: 0.02 }], { sides: 7, ends: ["open", "open"] }), GOLD, { shine: 0.7 });
      k.add(shape.ring(0.0105, 0.003), GOLD, { x: -0.071, y: -0.032, z: 0, ry: HALF, shine: 0.7, s: 1 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    // Shirt and waistcoat, seen where the coat stands open.
    trunkOf(k, [[w.y - 0.05, w.w * 1.05, w.h * 1.05], [w.y, w.w * 0.96, w.h * 0.98], [c.y, c.w * 0.92, c.h * 0.98, 0.004], [s.y + 0.008, c.w * 0.9, c.h * 0.8], [s.y + 0.04, 0.044, 0.042]], CREAM, { sides: 14 });
    // The coat's body: open in front in a V.
    const at = (t: number, a: number): V3 => {
      const y = w.y - 0.004 + t * (s.y + 0.03 - w.y);
      const [rx, rz] = t < 0.62 ? [w.w * 1.08 + (c.w * 1.06 - w.w * 1.08) * (t / 0.62), w.h * 1.12 + (c.h * 1.12 - w.h * 1.12) * (t / 0.62)] : [c.w * 1.06 - (t - 0.62) * c.w * 0.5, c.h * 1.12 - (t - 0.62) * c.h * 0.7];
      return [Math.sin(a) * rx, y, Math.cos(a) * rz + 0.003];
    };
    const open = (t: number): number => 0.16 + t * 0.42;
    k.add(sheet([0, 0.3, 0.62, 0.85, 1].map((t) => Array.from({ length: 15 }, (_, i) => at(t, open(t) + ((Math.PI * 2 - open(t) * 2) * i) / 14))), 0.006), dress.tunic);
    // Lapels edged with gold.
    both((e) => {
      const line = (o: number, out: number): V3[] => [0, 0.3, 0.62, 0.9].map((t) => { const [x, y, z] = at(t, open(t) + o * (0.5 + t)); return [e * x, y, z + out]; });
      const lap = (a: number, b: number, out: number, c0: number, shine = 0): void => { const rows = [line(a, out), line(b, out)]; k.add(sheet(e > 0 ? rows : rows.reverse(), 0.004), c0, { shine }); };
      lap(-0.04, 0.24, 0.009, shadeColor(COAT, 0.72));
      lap(-0.08, -0.02, 0.011, GOLD, 0.7);
      for (const t of [0.12, 0.34, 0.56]) { const [x, y, z] = at(t, open(t) + 0.2 + t * 0.2); k.add(shape.gem(0.0085), GOLD, { x: e * x, y, z: z + 0.013, shine: 0.8 }); }
    });
  },
  hand(k, _m, at, from) {
    const on = along(at, from);
    // Broad turned-back cuffs with lace.
    k.add(sweep([{ at: on(0.74), w: 0.043 }, { at: on(0.7), w: 0.047 }, { at: on(0.36), w: 0.043 }, { at: on(0.34), w: 0.034 }], { sides: 10, ends: ["open", "open"] }), COAT_CUFF);
    k.add(sweep([{ at: on(0.73), w: 0.048 }, { at: on(0.66), w: 0.05 }], { sides: 10, ends: ["open", "open"] }), GOLD, { shine: 0.7 });
    k.add(sweep([{ at: on(0.42), w: 0.027 }, { at: on(0.2), w: 0.037 }], { sides: 10, ends: ["open", -0.01] }), CREAM);
    fist(k, 0x8a5c3c, 0.036, at, 8);
  },
  foot: (k, m, ankle, knee, dress) => fineBoot(k, m, ankle, knee, { colour: dress.boots, cuff: shadeColor(LEATHER, 1.25), wide: 1.0, top: 0.8 }),
};
const COAT_CUFF = shadeColor(COAT, 0.72);

/** A slender sabre with a basket of gold round the hand. */
function sabre(k: Kit, s: 1 | -1): void {
  k.group({ rx: 0.35, rz: s * 0.1, ry: s * 0.5 }, () => {
    const at = (t: number): V3 => [0, 0.03 + t * 0.4, -0.075 * t * t + 0.028 * t];
    k.add(sweep([...[0, 0.35, 0.65, 0.86].map((t) => ({ at: at(t), w: 0.0065, h: 0.0175 - t * 0.003 })), { at: at(1), w: 0.002, h: 0.002 }], { sides: 4 }), 0xccd5de, { facet: true, shine: 0.95 });
    k.add(lathe([[0.012, -0.045], [0.0135, -0.01], [0.012, 0.03]], 7), DARK_LEATHER);
    k.add(lathe([[0.034, 0.02], [0.034, 0.028], [0.014, 0.036]], 10, { ends: [0, 0] }), GOLD, { shine: 0.85 });
    k.add(sweep([[0, 0.024, 0.031], [0, 0.0, 0.046], [0, -0.03, 0.036], [0, -0.05, 0.006]].map((p) => ({ at: p as unknown as V3, w: 0.0085, h: 0.004 })), { sides: 5, ends: [0.002, 0.004] }), GOLD, { shine: 0.85 });
    k.add(shape.ball(0.0155, 7), GOLD, { y: -0.052, shine: 0.85 });
  });
}

/** Both swords fall one after the other and cross before him. */
const GAIT: Gait = {
  walk: "march", strike: "slash", stride: 0.85,
  own: {
    strike(p) {
      const cut = (from: number): { arm: Turn; blade: Turn } => {
        const at = (keys: [number, number][]): number => curve(p, keys);
        const [a, b, c] = [from - 0.2, from, from + 0.16];
        const arm = at([[0, 0], [a, -1.35], [b, -0.1], [c, 0], [1, 0]]);
        return { arm: { rx: arm, rz: at([[0, 0], [a, -0.35], [b, 0.55], [c, 0.55], [1, 0]]) }, blade: { rx: at([[0, 0], [a, -0.5], [b, 1.15], [c, 1.2], [1, 0]]) - arm * 0.7 } };
      };
      const [r, l] = [cut(0.5), cut(0.66)];
      const turn = curve(p, [[0, 0], [0.3, -0.45], [0.5, 0.5], [0.68, -0.4], [0.82, -0.35], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.3, -0.08], [0.52, 0.22], [0.8, 0.2], [1, 0]]);
      return { body: { rx: lean, z: Math.max(0, lean) * 0.2 }, chest: { ry: turn }, head: { ry: -turn * 0.8 }, armR: r.arm, weapon: r.blade, armL: { rx: l.arm.rx!, rz: -l.arm.rz! }, x1: l.blade, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
    },
  },
};

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.18, handR: [-0.6, -0.42, 0.42], handL: [0.55, -0.2, 0.58], elbowR: [-1, -0.7, -0.5], elbowL: [1, -0.8, -0.3], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: COAT, sleeve: COAT, cuff: COAT }),
  covers: "none",
  head(k, f) {
    inHead(k, f.m, () => k.group({ rx: -0.08, rz: -0.09, y: 0.008 }, () => {
      // The hat: its brim turned up on three sides, edged with gold.
      k.add(sweep([{ at: [0, 0.026, -0.006], w: 0.077, h: 0.076 }, { at: [0, 0.066, -0.008], w: 0.07, h: 0.069 }, { at: [0, 0.098, -0.01], w: 0.046, h: 0.046 }], { sides: 14, ends: ["open", 0.012] }), HAT);
      const edge = (r: number, up: number): V3[] => Array.from({ length: 25 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const corner = (0.5 + 0.5 * Math.cos(3 * a)) ** 1.6;
        const far = 0.076 + (r - 0.076) * (0.42 + corner * 0.95);
        return [Math.sin(a) * far, 0.034 + up * (1 - corner * 0.72), Math.cos(a) * far - 0.006];
      });
      k.add(sheet([edge(0.076, 0), edge(0.118, 0.03), edge(0.13, 0.078)], 0.005), HAT);
      k.add(sheet([edge(0.13, 0.074), edge(0.133, 0.086)], 0.007), GOLD, { shine: 0.7 });
      // Feathers, the largest in the owner's colour.
      for (const [c, x, z, y] of [[f.banner, 0.05, -0.2, 0.2], [f.banner, 0.085, -0.16, 0.16], [0xe8b13c, 0.1, -0.1, 0.125], [CREAM, 0.03, -0.17, 0.135]] as const) strand(k, [[0.066, 0.06, 0.012], [0.05 + x * 0.55, 0.07 + y * 0.52, -0.02 + z * 0.2], [0.05 + x * 0.8, 0.055 + y * 0.8, -0.02 + z * 0.62], [0.05 + x, y * 0.78, z]], 0.024, c, { flat: 0.3, root: 0.35, side: [0.5, 0.6, 0.6] });
      k.add(shape.ball(0.015, 8), GOLD, { x: 0.073, y: 0.062, z: 0.02, shine: 0.85 });
    }));
  },
  chest(k, { m, banner, trunk }) {
    const { waist: w, shoulder: s, chest: c } = m;
    k.group({ ry: trunk }, () => {
      // A broad sash in the owner's colour with hanging ends, a belt over it.
      band(k, w.y + 0.004, [w.w * 1.17, w.h * 1.22], 0.034, banner, 0, 16);
      for (const [x, l] of [[0.052, 0.17], [0.026, 0.13]] as const) k.add(sheet([0, 0.5, 0.9, 1].map((t): V3[] => [-0.017, 0.017].map((o): V3 => [x + o * (1 + t * 0.5) + t * 0.012, w.y - 0.01 - t * l - (o < 0 ? t * 0.014 : 0), w.h * 1.24 + t * 0.045])), 0.006), (_x, y) => (y < w.y - 0.01 - l * 0.88 ? GOLD : banner), { crisp: true });
      k.add(shape.ball(0.019, 8), shadeColor(banner, 0.85), { x: 0.04, y: w.y - 0.002, z: w.h * 1.24, s: [1.1, 1, 0.7] });
      band(k, w.y - 0.018, [w.w * 1.24, w.h * 1.28], 0.008, DARK_LEATHER, 0, 16);
      k.add(shape.box(0.03, 0.026, 0.01), GOLD, { x: -0.004, y: w.y - 0.018, z: w.h * 1.33, shine: 0.8 });
      // A spider of gold on the back of the coat.
      const z = -c.h * 1.12 - 0.006;
      k.add(shape.ball(0.019, 8), GOLD, { y: c.y - 0.012, z, s: [0.9, 1.25, 0.4], shine: 0.8 });
      k.add(shape.ball(0.011, 7), GOLD, { y: c.y + 0.019, z, s: [1, 1, 0.45], shine: 0.8 });
      both((e) => {
        for (const [y1, y2] of [[0.042, 0.024], [0.02, 0.006], [-0.006, -0.028], [-0.028, -0.062]] as const) k.add(sweep([{ at: [e * 0.008, c.y + 0.004 + y1 * 0.25, z], w: 0.0035 }, { at: [e * 0.034, c.y + 0.004 + y1, z + 0.001], w: 0.0035 }, { at: [e * 0.053, c.y + 0.004 + y2, z + 0.014], w: 0.0015 }], { sides: 4, side: [0, 1, 0] }), GOLD, { shine: 0.8 });
      });
    });
    // A high collar, and fringed shoulder pieces.
    k.add(sheet([0, 1].map((t) => Array.from({ length: 11 }, (_, i): V3 => { const a = 0.75 + ((Math.PI * 2 - 1.5) * i) / 10; return [Math.sin(a) * (0.056 + t * 0.022), s.y + 0.02 + t * 0.052 - Math.max(0, Math.cos(a)) * t * 0.02, Math.cos(a) * (0.052 + t * 0.022)]; })), 0.006), COAT);
    both((e) => k.group({ x: e * s.x * 1.02, y: s.y + 0.022, rz: -e * 0.32 }, () => {
      k.add(sweep([{ at: [0, 0, 0], w: 0.046, h: 0.044 }, { at: [0, 0.014, 0], w: 0.043, h: 0.041 }], { sides: 12, ends: [0, 0.004] }), GOLD, { shine: 0.8 });
      for (let i = 0; i < 7; i++) { const a = e * (0.1 + i * 0.49); k.add(shape.cone(0.0095, 0.034, 4), shadeColor(GOLD, 0.92), { x: Math.sin(a) * 0.042, y: -0.014, z: Math.cos(a) * 0.041, rx: Math.PI }); }
    }));
    k.add(strandTie(s.y), CREAM, { z: 0 });
  },
  weapon: (k) => sabre(k, 1),
  left(k) {
    k.part("x1", [0, 0, 0], () => sabre(k, -1));
  },
};
const HAT = 0x4a3a44;
/** A knotted neckcloth. */
const strandTie = (y: number): ReturnType<typeof sweep> => sweep([{ at: [0, y + 0.036, 0.04], w: 0.024, h: 0.014 }, { at: [0, y + 0.008, 0.066], w: 0.017, h: 0.012 }, { at: [0, y - 0.038, 0.078], w: 0.03, h: 0.008 }], { sides: 7, ends: [0.004, 0.002] });
const DRESS: Dress = { tunic: COAT, sleeve: COAT, cuff: COAT, ...BODY.cloth };

export const shade = {
  gait: GAIT,
  build: (k: Kit, banner: number): void =>
    poised(k, BODY, SET, banner, { L: { x: 0.095, z: 0.07, knee: [0.3, 0, 1] }, R: { x: -0.095, z: -0.045, knee: [-0.6, 0, 1] } }, DRESS, (kit, _hip, _knee, side) => {
      // The skirts of the coat, open in front, lined with a darker cloth and edged with gold.
      const { waist: w } = M;
      gown(kit, M, side, { colour: (_x, y) => (y < 0.115 ? GOLD : COAT), wide: 0.158, deep: 0.135, top: w.y + 0.004, hem: 0.096, from: 0.62, folds: 4, fold: 0.1, thick: 0.007, bell: 0.75 });
    }),
};
