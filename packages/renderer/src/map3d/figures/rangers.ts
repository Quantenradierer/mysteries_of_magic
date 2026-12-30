// Rangers (docs/art/models-3d.md, D): steppefolk scouts in long moss-green cloaks, hooded, the face half behind a scarf.
import { type Kit, shape } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import type { Finished } from "./finished";
import { STEPPEFOLK } from "./steppefolk";
import { BOWMEN } from "./sets";
import { both, type EquipmentSet, GOLD, shade, soldier } from "./soldier";
import { bow, type BowLook, cape, drawn, quiver } from "./special-archery";
import { feather } from "./special-wings";

const MOSS = 0x5c7a3a;
const HIDE = 0xa06c40;
const RECURVE: BowLook = { tip: 0.225, back: 0.07, wood: 0x8a4a28, recurve: 0.045, thick: 1.3, fletch: 0xe8d8a8 };
const { m } = STEPPEFOLK;
const TWIST = -0.55;

const SET: EquipmentSet = {
  ...BOWMEN,
  stance: { ...BOWMEN.stance, twist: TWIST, ...drawn(m, TWIST, [0.026, m.shoulder.y + 0.004, 0.204], RECURVE), feet: { left: 0.06, right: -0.05 } },
  dress: () => ({ tunic: 0xb98a55, sleeve: 0x8a6a42, legs: 0x8a7048, boots: 0x7a4e30 }),
  head(k, f) {
    inHead(k, f.m, () => {
      // A deep hood that stands up in a point, and the scarf over nose and chin.
      k.add(sweep([{ at: [0, -0.05, -0.03], w: 0.078, h: 0.06 }, { at: [0, 0.024, -0.016], w: 0.089, h: 0.082 }, { at: [0, 0.074, -0.012], w: 0.07, h: 0.08 }, { at: [0, 0.12, -0.034], w: 0.037, h: 0.05 }, { at: [0, 0.15, -0.086], w: 0.01, h: 0.012 }], { sides: 14, ends: ["open", 0.01] }), shade(MOSS, 1.1));
      // Its rolled edge round the face.
      k.add(sweep(Array.from({ length: 11 }, (_, i) => { const a = -2.5 + i * 0.5; return { at: [Math.sin(a) * 0.075, 0.01 + Math.cos(a) * 0.075, 0.052 - Math.sin(a) ** 2 * 0.022 + Math.cos(a) * 0.014] as V3, w: 0.0095 }; }), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), shade(MOSS, 1.36));
      k.add(sweep([{ at: [0, -0.12, 0.006], w: 0.062, h: 0.056 }, { at: [0, -0.075, 0.014], w: 0.06, h: 0.062 }, { at: [0, -0.02, 0.008], w: 0.066, h: 0.069 }], { sides: 9, ends: ["open", "open"] }), f.banner);
      // A hawk's feather on the hood.
      const at: V3 = [0.085, 0.03, -0.012];
      k.add(feather(at, [0.28, 1, -0.55], 0.17, 0.021, [1, 0, 0.4]), (_x, y) => (y > 0.13 ? 0x5a3a26 : 0xf4ead2), { crisp: true });
    });
  },
  chest(k, f) {
    cape(k, f, MOSS, { drop: 0.335, back: 0.1, wide: 0.165, trim: 0xc9a860 });
    quiver(k, { x: -m.chest.w * 0.35, y: m.chest.y + 0.022, z: -m.chest.h - 0.066, rz: 0.42, rx: -0.14, s: 1.02 }, { hide: HIDE, vanes: 0xe8d8a8 });
    k.group({ ry: f.trunk }, () => {
      // A jerkin of dark leather, laced in front, over the long coat.
      const { waist, chest, shoulder } = m;
      k.add(sweep([{ at: [0, waist.y - 0.034, 0], w: waist.w * 1.3, h: waist.h * 1.34 }, { at: [0, waist.y - 0.024, 0], w: waist.w * 1.26, h: waist.h * 1.3 }, { at: [0, waist.y, 0], w: waist.w * 1.09, h: waist.h * 1.1 }, { at: [0, chest.y, 0.003], w: chest.w * 1.07, h: chest.h * 1.1 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.03, h: chest.h * 0.98 }, { at: [0, shoulder.y + 0.036, 0], w: 0.05, h: 0.046 }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < waist.y - 0.024 ? 0xc9a860 : 0x7d5534), { crisp: true });
      for (const y of [chest.y - 0.026, chest.y + 0.002, chest.y + 0.03]) both((s) => k.add(shape.box(0.036, 0.007, 0.006), 0xe8d8a8, { y, z: chest.h * 1.1, rz: s * 0.5 }));
      // A hunting knife and a pouch at the belt.
      k.group({ x: -waist.w * 1.2, y: waist.y - 0.012, z: 0.026, rx: -0.35, rz: -0.1 }, () => {
        k.add(sweep([{ at: [0, 0.01, 0], w: 0.011, h: 0.017 }, { at: [0, -0.06, 0.004], w: 0.01, h: 0.015 }, { at: [0, -0.088, 0.008], w: 0.003, h: 0.004 }], { sides: 6 }), 0x5c3e2a);
        k.add(lathe([[0.009, 0.012], [0.008, 0.05]], 6), 0xe9dcc0).add(shape.box(0.014, 0.008, 0.036), GOLD, { y: 0.013, shine: 0.7 });
      });
      k.add(sweep([{ at: [waist.w * 1.2, waist.y - 0.058, 0.02], w: 0.018, h: 0.028 }, { at: [waist.w * 1.24, waist.y - 0.034, 0.02], w: 0.023, h: 0.035 }, { at: [waist.w * 1.18, waist.y - 0.008, 0.02], w: 0.017, h: 0.03 }], { sides: 7, ends: [0.006, 0.004] }), (_x, y) => (y > waist.y - 0.03 ? 0x6b4228 : 0x9a6a40), { crisp: true });
    });
    // The cloak is pinned with a leaf of gold.
    k.add(plate([[0, -0.026], [0.017, -0.004], [0.01, 0.016], [0, 0.026], [-0.01, 0.016], [-0.017, -0.004]], 0.008, 0.002), GOLD, { y: m.shoulder.y + 0.012, z: m.chest.h * 1.16, rx: -0.35, shine: 0.7 });
    // The owner's sash hangs down in front.
    k.group({ ry: f.trunk }, () => {
      const { waist } = m;
      k.add(lathe([[1.1, -0.022], [1.1, 0.02]], 10, { square: 2.3, ends: ["open", "open"] }), f.banner, { y: waist.y + 0.012, s: [waist.w * 1.05, 1, waist.h * 1.05] });
      k.add(sheet(([[[0.004, waist.y, waist.h * 1.2], [0.05, waist.y, waist.h * 1.12]], [[-0.002, waist.y - 0.075, waist.h * 1.6], [0.066, waist.y - 0.075, waist.h * 1.5]], [[0.006, waist.y - 0.145, waist.h * 1.86], [0.06, waist.y - 0.135, waist.h * 1.78]]] as V3[][]).reverse(), 0.004), f.banner);
      k.add(lathe([[0.018, -0.006], [0.018, 0.006]], 8), GOLD, { x: 0.025, y: waist.y + 0.012, z: waist.h * 1.24, rx: Math.PI / 2, shine: 0.7 });
    });
  },
  left: (k: Kit) => k.group({ rz: 0.12 }, () => bow(k, RECURVE)),
};

export const rangers: Finished = { gait: SET.gait, build: (k, banner) => void k.group({ s: 1.14 }, () => soldier(k, STEPPEFOLK, SET, banner)) };
