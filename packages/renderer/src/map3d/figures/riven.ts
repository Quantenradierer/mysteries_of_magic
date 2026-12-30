// Riven, the dervish (docs/art/models-3d.md, F): a whirl of plum and sand, a skirt like a bell, a great turban with a jewel
// and plumes, a pointed beard and a short bow of horn.
import { type Kit, shape } from "../kit";
import { curve, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, mix } from "./body";
import { drape } from "./hero-form";
import { bow, bracer, face, hand, person, quiver, robe, strand } from "./hero-kit-14";
import { both, CREAM, type EquipmentSet, type Fit, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0x9c6540;
const PLUM = 0x8a3f72;
const DEEP = 0x6d3060;
const SAND = 0xf2e0b6;
const HAIR = 0x35262a;

const BODY: Race = {
  m: person({ s: 1.2, legs: 1.06, shoulder: 0.094, chest: [0.084, 0.06], waist: [0.064, 0.05], hip: 0.044, head: 0.069, arm: 1.02, leg: 1.05, reach: 1.02 }),
  skin: SKIN,
  cloth: { legs: SAND, boots: 0xb8763c, belt: SAND },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: HAIR, jaw: 0.9, nose: 1.2, frown: 0.5, ears: false, mouth: false });
      // A pointed black beard under a thin moustache.
      k.add(sweep([{ at: [0, -0.142, 0.066], w: 0.003 }, { at: [0, -0.105, 0.052], w: 0.021, h: 0.016 }, { at: [0, -0.07, 0.036], w: 0.041, h: 0.032 }, { at: [0, -0.042, 0.02], w: 0.057, h: 0.05 }], { sides: 10, ends: [0.002, "open"] }), HAIR);
      both((s) => strand(k, [[s * 0.002, -0.034, 0.075], [s * 0.026, -0.038, 0.069], [s * 0.046, -0.026, 0.057]], [0.006, 0.0065, 0.0015], HAIR, { side: [0, 1, 0] }));
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    k.add(sweep([{ at: [0, w.y - 0.02 * u, 0], w: w.w * 1.04, h: w.h * 1.04 }, { at: [0, w.y + 0.01, 0], w: w.w, h: w.h }, { at: [0, c.y, 0.003], w: c.w, h: c.h }, { at: [0, s.y + 0.004, 0], w: c.w * 0.97, h: c.h * 0.88 }, { at: [0, s.y + 0.036 * u, 0], w: 0.042 * u, h: 0.038 * u }], { sides: 16, ends: ["open", "open"], square: 2.2 }), dress.tunic);
    // The open neck: two borders that cross over the breast.
    both((x) => strand(k, [[x * 0.036 * u, s.y + 0.03 * u, 0.026 * u], [x * 0.03 * u, s.y - 0.02 * u, c.h * 0.98], [-x * 0.018 * u, c.y - 0.03 * u, c.h * 1.05], [-x * 0.05 * u, w.y + 0.014, w.h * 0.86]], [0.012, 0.012, 0.012, 0.011], SAND, { flat: 0.45 }));
    // A broad sash wound three times.
    for (const [y, g] of [[-0.018, 1.09], [0.0, 1.07], [0.018, 1.06]] as const) k.add(lathe([[1, -0.013 * u], [1.06, 0], [1, 0.013 * u]], 14, { ends: ["open", "open"], square: 2.2 }), y === 0 ? shade(dress.belt, 0.9) : dress.belt, { y: w.y + y * u, s: [w.w * g, 1, w.h * g] });
  },
  hand(k, m, at, from) {
    hand(k, SKIN, 0.027 * m.unit, at, Math.sign(at[0]));
    bracer(k, at, from, 0.3, 0.46, 0.029 * m.arm, GOLD, 0.75, 0.9);
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    // Baggy trousers tied over slippers that curl up.
    k.add(sweep([{ at: [x, y + 0.004, z], w: 0.026 }, { at: mix(ankle, knee, 0.4), w: 0.052 }, { at: knee, w: 0.054 }], { sides: 10, ends: ["open", 0.02] }), SAND);
    k.add(lathe([[0.029, -0.008], [0.031, 0], [0.029, 0.008]], 9, { ends: ["open", "open"] }), GOLD, { x, y: y + 0.006, z, shine: 0.7 });
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.25, s: m.unit }, () => k.add(sweep([{ at: [0, 0.022, -0.03], w: 0.022, h: 0.02 }, { at: [0, 0.026, 0.004], w: 0.028, h: 0.025 }, { at: [0, 0.018, 0.05], w: 0.024, h: 0.016 }, { at: [0, 0.03, 0.082], w: 0.011, h: 0.01 }, { at: [0, 0.055, 0.082], w: 0.004, h: 0.004 }], { sides: 9, ends: [0.01, 0.003] }), dress.boots));
  },
};

/** The turban: rolls laid over one another, a jewel with plumes, and a long end that flies. */
function turban(k: Kit, f: Fit): void {
  inHead(k, f.m, () => {
    k.add(sweep([{ at: [0, 0.018, -0.008], w: 0.076, h: 0.073 }, { at: [0, 0.05, -0.014], w: 0.1, h: 0.096 }, { at: [0, 0.092, -0.02], w: 0.098, h: 0.094 }, { at: [0, 0.126, -0.022], w: 0.068, h: 0.066 }, { at: [0, 0.144, -0.022], w: 0.026, h: 0.026 }], { sides: 16, ends: ["open", 0.008] }), f.banner);
    for (const [tilt, y, r, c] of [[0.34, 0.052, 0.1, f.banner], [-0.34, 0.056, 0.1, shade(f.banner, 1.1)], [0.2, 0.09, 0.097, SAND], [-0.16, 0.112, 0.086, f.banner]] as const) k.group({ y, z: -0.016, rz: tilt, rx: -0.08 }, () => k.add(sweep(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return { at: [Math.sin(a) * r, 0, Math.cos(a) * r * 0.95] as V3, w: 0.017, h: 0.013 }; }), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), c));
    k.add(plate([[0, -0.028], [0.021, 0], [0, 0.028], [-0.021, 0]], 0.016, 0.005), GOLD, { y: 0.066, z: 0.093, rx: -0.12, shine: 0.8 });
    k.add(shape.gem(0.014), 0xd8344a, { y: 0.067, z: 0.103, s: [0.8, 1.2, 0.6], shine: 0.6 });
    for (const [x, rz, long, c] of [[0, 0.02, 0.155, CREAM], [-0.012, 0.32, 0.12, PLUM], [0.012, -0.3, 0.12, PLUM]] as const) k.group({ x, y: 0.09, z: 0.086, rz, rx: -0.2 }, () => k.add(sheet([[[-0.004, 0, 0], [0, 0, 0.003], [0.004, 0, 0]], [[-0.019, long * 0.55, -0.004], [0, long * 0.55, 0.005], [0.019, long * 0.55, -0.004]], [[-0.014, long * 0.85, -0.02], [0, long * 0.88, -0.014], [0.014, long * 0.85, -0.02]], [[-0.002, long, -0.045], [0, long, -0.045], [0.002, long, -0.045]]], 0.003), c));
    // A neck cloth falls from it down the back, striped and edged with gold.
    drape(k, { y: 0.03, end: -0.262, top: 0.058, hem: 0.125, z: 0.072, back: 0.075, wrap: [0.03, 0.03], folds: 3, depth: 0.011, from: 0, colour: SAND, edge: 0.1, lining: shade(SAND, 0.7), pattern: (a, t) => (t > 0.9 || Math.abs(a) > 0.82 ? GOLD : t > 0.7 ? f.banner : SAND) });
  });
}

const GAIT: Gait = { walk: "march", strike: "sweep", shoot: "bow" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.5, handR: [0.6, -0.04, 0.6], handL: [-0.3, 0.02, 0.94], elbowR: [-1, 0.05, 0.3], elbowL: [1, -0.7, 0], feet: { left: 0.05, right: -0.05 } },
  dress: () => ({ tunic: PLUM, sleeve: PLUM, cuff: SAND }),
  covers: "hair",
  head: turban,
  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    k.group({ x: -m.waist.w * 1.05 - 0.05, y: m.waist.y + 0.005, z: -0.03, rz: 0.3, rx: -0.5, ry: f.trunk, s: u }, () => quiver(k, DEEP, GOLD, [SAND, 0xc8402f, SAND, 0xc8402f, SAND]));
    // The sash ends in two tails at the hip.
    for (const [x, long, z] of [[0.042, 0.15, 0], [0.062, 0.115, -0.01]] as const) strand(k, [[x * u, m.waist.y - 0.01, m.waist.h * 1.05 + z], [x * 1.25 * u, m.waist.y - long * 0.5 * u, m.waist.h * 1.7 + z], [x * 1.4 * u, m.waist.y - long * u, m.waist.h * 2 + z]], [0.012, 0.019, 0.025], (_a, y) => (y < m.waist.y - long * 0.9 * u ? GOLD : f.banner), { flat: 0.3 });
  },
  leg(k, f, side) {
    // Two skirts, the upper one like a bell.
    const { m } = f;
    robe(k, f, side, { colour: PLUM, trim: GOLD, wide: 2.75, deep: 3.1, hem: m.waist.y - 0.165 * m.unit, edge: 0.1, fold: 0.11, follow: 0.4, bell: 0.7, gore: DEEP });
    robe(k, f, side, { colour: SAND, trim: DEEP, wide: 2.15, deep: 2.45, hem: m.waist.y - 0.2 * m.unit, edge: 0.12, fold: 0.07, follow: 0.55, bell: 0.7 });
  },
  left: (k, f) => bow(k, f, { tip: 0.19, sweep: 0.115, recurve: 0.075, wood: 0x7a4a34, thick: 1.15 }),
};

export const RIVEN: Finished = { gait: GAIT, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
