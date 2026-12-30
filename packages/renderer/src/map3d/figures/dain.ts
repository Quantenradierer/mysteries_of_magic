// Dain, the dwarf hero (docs/art/models-3d.md, F): broad, in full plate with gold edges, a great beard, axe and oval shield.
import { type Kit, shape } from "../kit";
import { dome, lathe, oval, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { CREST, drape, gaze } from "./hero-form";
import { strapped } from "./sets";
import { both, cap, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, fist, type Fit, GOLD, type Race, shade, soldier, STEEL, WOOD } from "./soldier";

const SKIN = 0xd99a74;
const BEARD = 0x9c4a1c;
const PLATE = 0x9aa5b1;
const HALF = Math.PI / 2;

const DWARF: Race = {
  m: {
    unit: 1.25,
    hip: { x: 0.072, y: 0.175 },
    thigh: 0.075,
    shin: 0.068,
    shoulder: { x: 0.152, y: 0.37, z: -0.005 },
    upper: 0.1,
    fore: 0.1,
    head: { y: 0.478, z: 0.03, r: 0.088 },
    chest: { y: 0.315, w: 0.142, h: 0.108 },
    waist: { y: 0.222, w: 0.122, h: 0.1 },
    arm: 1.28,
    leg: 1.25,
  },
  skin: SKIN,
  cloth: { legs: DARK_STEEL, boots: PLATE, belt: DARK_LEATHER },

  head(k, m) {
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      k.add(sweep([{ at: [0, -0.06, 0.006], w: 0.05, h: 0.046 }, { at: [0, -0.02, 0.004], w: 0.066, h: 0.062 }, { at: [0, 0.02, 0], w: 0.069, h: 0.066 }, { at: [0, 0.055, -0.004], w: 0.055, h: 0.054 }], { sides: 12, ends: [0.01, 0.014] }), SKIN);
      // A big nose, deep eyes under thick brows.
      k.add(shape.ball(0.0165, 8), shade(SKIN, 0.92), { y: -0.012, z: 0.071, s: [1, 1.1, 1.05] });
      both((s) => {
        k.add(shape.gem(0.0135), shade(SKIN, 0.92), { x: s * 0.0135, y: -0.017, z: 0.065 });
        gaze(k, s, [0.028, 0.004, 0.0595], 0.0125, 0x4a3020, { tall: 0.95 });
        k.add(sweep([{ at: [s * 0.009, 0.016, 0.071], w: 0.0065 }, { at: [s * 0.032, 0.022, 0.067], w: 0.0085 }, { at: [s * 0.057, 0.013, 0.048], w: 0.004 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), BEARD);
        k.add(shape.ball(0.017, 7), shade(SKIN, 0.95), { x: s * 0.069, y: -0.006, z: -0.004, s: [0.5, 1, 0.8] });
      });
      // The beard: one broad mass cut into locks, a moustache over it and two braids with gold rings.
      const lock = (x: number, w: number, end: number, out: number): void => {
        const rings: Ring[] = [
          { at: [x * 0.7, -0.02, 0.05 - Math.abs(x) * 0.42], w: w * 0.8, h: 0.018 },
          { at: [x, -0.06, 0.066 - Math.abs(x) * 0.4], w, h: 0.027 },
          { at: [x * 0.95, (-0.06 + end) / 2, 0.082 + out - Math.abs(x) * 0.3], w: w * 0.86, h: 0.027 },
          { at: [x * 0.8, end, 0.074 + out - Math.abs(x) * 0.2], w: w * 0.3, h: 0.01 },
        ];
        k.add(sweep(rings, { sides: 7, ends: [0.004, 0.012] }), (_x, y) => (y < -0.09 ? shade(BEARD, 1.14) : BEARD));
      };
      lock(0, 0.031, -0.182, 0.006);
      both((s) => {
        lock(s * 0.037, 0.026, -0.152, 0.002);
        lock(s * 0.063, 0.021, -0.112, -0.006);
        k.add(sweep([{ at: [s * 0.003, -0.034, 0.081], w: 0.013 }, { at: [s * 0.03, -0.043, 0.079], w: 0.0155 }, { at: [s * 0.058, -0.066, 0.062], w: 0.009 }, { at: [s * 0.07, -0.09, 0.056], w: 0.002 }], { sides: 6, ends: [0.004, 0.003], side: [0, 1, 0] }), shade(BEARD, 1.22));
        const plait: [number, number][] = [];
        for (let i = 0; i < 4; i++) plait.push([0.0085, -0.139 - i * 0.017], [0.0145 - i * 0.0012, -0.131 - i * 0.017]);
        k.add(lathe(plait.sort((p, q) => p[1] - q[1]), 6, { ends: [0.004, "open"] }), shade(BEARD, 1.12), { x: s * 0.043, z: 0.088, rx: 0.12, y: 0.012 });
        k.add(lathe([[0.0125, -0.008], [0.0135, 0], [0.0125, 0.008]], 7), GOLD, { x: s * 0.036, y: -0.2, z: 0.077, shine: 0.8 });
      });
      // The helm: a steel bowl with gold bands, cheek plates and a nose guard. Its crest comes with the set.
      const up = 0.016;
      k.add(lathe([[0.076, 0.014], [0.079, 0.036], [0.07, 0.07], [0.045, 0.098], [0.014, 0.111]], 14, { ends: ["open", 0.004] }), PLATE, { y: up, z: -0.004, shine: 0.95 });
      k.add(lathe([[0.078, 0.004], [0.086, 0.01], [0.086, 0.026], [0.078, 0.032]], 14, { ends: ["open", "open"] }), GOLD, { y: up, z: -0.004, shine: 0.8 });
      k.add(plate([[-0.011, -0.046], [0.011, -0.046], [0.0085, 0.02], [-0.0085, 0.02]], 0.012, 0.003), PLATE, { y: 0.012, z: 0.09, shine: 0.95 });
      both((s) => {
        k.add(plate([[-0.02, -0.066], [0.006, -0.058], [0.02, 0.01], [-0.022, 0.01]], 0.01, 0.003), shade(PLATE, 0.92), { x: s * 0.077, y: 0.012, z: 0.012, ry: s * HALF, shine: 0.9 });
        k.add(shape.ball(0.0075, 6), GOLD, { x: s * 0.084, y: 0.034, z: 0.012, shine: 0.8 });
      });
      k.add(sweep([{ at: [0, -0.052, -0.03], w: 0.056, h: 0.036 }, { at: [0, 0.028, -0.014], w: 0.073, h: 0.062 }], { sides: 10, ends: [0.005, "open"] }), BEARD);
    });
  },

  trunk(k, m, dress) {
    const { waist, chest, shoulder } = m;
    const hem = waist.y - 0.1;
    // Mail skirt, cloth in the owner's colour over it, and the breastplate.
    k.add(sweep([{ at: [0, hem, 0], w: waist.w * 1.2, h: waist.h * 1.2 }, { at: [0, waist.y - 0.04, 0], w: waist.w * 1.12, h: waist.h * 1.1 }, { at: [0, waist.y + 0.01, 0], w: waist.w, h: waist.h }], { sides: 16, ends: [0.008, "open"], square: 2.3 }), (_x, y) => (y < hem + 0.01 ? 0x59636e : 0x7b8590), { shine: 0.45 });
    k.add(sweep([{ at: [0, waist.y - 0.008, 0], w: waist.w * 1.02, h: waist.h * 1.02 }, { at: [0, waist.y + 0.045, 0.006], w: chest.w * 1.0, h: chest.h * 1.06 }, { at: [0, chest.y + 0.02, 0.008], w: chest.w * 1.02, h: chest.h * 1.1 }, { at: [0, shoulder.y + 0.006, 0.002], w: chest.w * 0.94, h: chest.h * 0.92 }, { at: [0, shoulder.y + 0.045, 0.004], w: 0.076, h: 0.066 }], { sides: 16, ends: ["open", 0.004], square: 2.5 }), PLATE, { shine: 0.95 });
    k.add(sweep([{ at: [0, shoulder.y + 0.03, 0.004], w: 0.09, h: 0.078 }, { at: [0, shoulder.y + 0.044, 0.004], w: 0.094, h: 0.082 }, { at: [0, shoulder.y + 0.056, 0.004], w: 0.082, h: 0.072 }], { sides: 14, ends: ["open", 0] }), GOLD, { shine: 0.8 });
    k.add(lathe([[1, -0.018], [1.07, -0.006], [1.07, 0.008], [1, 0.018]], 16, { ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
    k.add(plate(oval(0.034, 0.028, 10), 0.016, 0.005), GOLD, { y: waist.y, z: waist.h * 1.13, shine: 0.85 });
  },

  hand(k, _m, at, from) {
    // A gauntlet with a flared cuff.
    const back = (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];
    k.add(sweep([{ at: back(0.62), w: 0.051 }, { at: back(0.54), w: 0.052 }, { at: back(0.22), w: 0.036 }], { sides: 10, ends: [0, "open"] }), PLATE, { shine: 0.95 });
    k.add(sweep([{ at: back(0.66), w: 0.053 }, { at: back(0.58), w: 0.055 }], { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.8 });
    fist(k, shade(PLATE, 0.8), 0.041, at, 8);
  },

  foot(k, _m, ankle, knee) {
    const [x, y, z] = ankle;
    k.add(sweep([{ at: [x, y - 0.012, z], w: 0.042 }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.004], w: 0.052 }, { at: [knee[0], knee[1] - 0.006, knee[2]], w: 0.046 }], { sides: 10, ends: ["open", 0.01] }), PLATE, { shine: 0.95 });
    k.add(cap(0.036, 0.034, 9), GOLD, { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.03, rx: HALF, shine: 0.8 });
    k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.28 }, () => {
      k.add(sweep([{ at: [0, 0.03, -0.045], w: 0.034, h: 0.03 }, { at: [0, 0.035, 0.01], w: 0.045, h: 0.036 }, { at: [0, 0.026, 0.06], w: 0.044, h: 0.026 }, { at: [0, 0.018, 0.088], w: 0.028, h: 0.016 }], { sides: 10, ends: [0.01, 0.008], square: 2.8 }), shade(PLATE, 0.88), { shine: 0.9 });
      k.add(sweep([{ at: [0, 0.028, 0.05], w: 0.048, h: 0.03 }, { at: [0, 0.027, 0.062], w: 0.048, h: 0.029 }], { sides: 10, ends: [0, 0], square: 2.8 }), GOLD, { shine: 0.8 });
    });
  },
};
/** A shoulder piece of three lapped plates. */
function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.012, z: m.shoulder.z ?? 0, rz: -s * 0.42 }, () => {
    for (let i = 2; i >= 0; i--) k.add(sweep([{ at: [s * i * 0.005, -0.03 - i * 0.026, 0], w: 0.077 - i * 0.004, h: 0.08 - i * 0.005 }, { at: [s * i * 0.005, -0.004 - i * 0.022, 0], w: 0.074 - i * 0.004, h: 0.077 - i * 0.005 }, { at: [s * i * 0.005, 0.026 - i * 0.022, 0], w: 0.05, h: 0.052 }], { sides: 12, ends: ["open", 0.012] }), i % 2 ? shade(PLATE, 0.9) : PLATE, { shine: 0.95 });
    k.add(sweep([{ at: [0, -0.036, 0], w: 0.08, h: 0.083 }, { at: [0, -0.024, 0], w: 0.081, h: 0.084 }], { sides: 12, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    k.add(shape.ball(0.012, 7), GOLD, { y: 0.036, shine: 0.8 });
  });
}

const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "chop" },
  stance: { twist: -0.2, handR: [-0.56, -0.42, 0.58], handL: [0.42, -0.5, 0.7], elbowR: [-1, -0.6, -0.4], elbowL: [1, -0.5, -0.1], feet: { left: 0.05, right: -0.045 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    // The crest: a comb of the owner's colour from brow to neck.
    k.group({ y: f.m.head.y, z: f.m.head.z, s: f.m.head.r / 0.07 }, () => {
      const row = (r: number, x: number): V3[] => [0.2, 0.62, 1.04, 1.46, 1.88, 2.3, 2.75].map((a, i) => [x, 0.048 + Math.sin(a) * (0.082 + r * (1 - i * 0.04)), -0.004 + Math.cos(a) * (0.082 + r * (1 - i * 0.04))] as V3);
      k.add(sheet([row(-0.022, 0.011), row(0.03, 0.009), row(0.043, 0)], 0.002), f.banner);
      k.add(sheet([row(0.043, 0), row(0.03, -0.009), row(-0.022, -0.011)], 0.002), f.banner);
    });
  },
  chest(k, f) {
    const { m, banner } = f;
    both((s) => pauldron(k, f, s));
    // Gold edges on the breastplate, from the belt to the arms.
    both((s) => {
      const line = (up: number): V3[] => [[s * 0.02, m.waist.y + 0.03 + up, m.chest.h * 1.17], [s * 0.074, m.chest.y - 0.006 + up, m.chest.h * 1.1], [s * 0.112, m.chest.y + 0.045 + up, m.chest.h * 0.8]];
      k.add(sheet(s > 0 ? [line(0.012), line(0)] : [line(0), line(0.012)], 0.004), GOLD, { shine: 0.8 });
    });
    // The tabard in front, and a short cloak behind.
    const y0 = m.waist.y - 0.012;
    k.add(sheet([[[-0.046, y0, 0.118], [0, y0, 0.124], [0.046, y0, 0.118]], [[-0.054, y0 - 0.06, 0.134], [0, y0 - 0.06, 0.142], [0.054, y0 - 0.06, 0.134]], [[-0.05, y0 - 0.108, 0.136], [0, y0 - 0.132, 0.146], [0.05, y0 - 0.108, 0.136]]].reverse() as unknown as V3[][], 0.008), banner);
    drape(k, { y: m.shoulder.y + 0.03, end: m.shoulder.y - 0.262, top: 0.122, hem: 0.196, z: 0.112, back: 0.062, wrap: [0.03, 0.06], folds: 5, depth: 0.013, from: 0.2, colour: banner, trim: GOLD, edge: 0.09, crest: { outline: CREST.hammer, colour: GOLD, at: 0.5, size: 0.072 } });
    k.add(sweep([{ at: [-0.11, m.shoulder.y + 0.036, -0.078], w: 0.018 }, { at: [0, m.shoulder.y + 0.038, -0.112], w: 0.03 }, { at: [0.11, m.shoulder.y + 0.036, -0.078], w: 0.018 }], { sides: 7, ends: [0.016, 0.016], side: [0, 1, 0] }), 0x7d5f45);
  },
  weapon(k) {
    // A double-bladed axe, held ready.
    k.group({ rx: 0.22, rz: 0.16 }, () => {
      k.add(lathe([[0.0145, -0.14], [0.0125, 0], [0.0135, 0.29]], 8), WOOD);
      for (const y of [-0.03, 0.02, 0.07]) k.add(lathe([[0.0165, y - 0.007], [0.0165, y + 0.007]], 8, { ends: ["open", "open"] }), DARK_LEATHER);
      k.add(lathe([[0.012, -0.165], [0.021, -0.15], [0.019, -0.132]], 8, { ends: [0.006, 0] }), GOLD, { shine: 0.8 });
      k.add(lathe([[0.022, 0.178], [0.026, 0.19], [0.026, 0.262], [0.02, 0.275]], 8), GOLD, { shine: 0.8 });
      k.add(shape.cone(0.017, 0.06, 6), STEEL, { y: 0.318, shine: 0.95 });
      // The edges point forward and back, so that a chop lands on one.
      k.group({ ry: 1.3 }, () => both((s) => {
        const blade: [number, number][] = [[0.012, -0.026], [0.05, -0.04], [0.104, -0.092], [0.128, -0.05], [0.136, 0], [0.128, 0.05], [0.104, 0.092], [0.05, 0.04], [0.012, 0.026]];
        const outline = s > 0 ? blade : blade.map(([x, y]) => [-x, y] as [number, number]).reverse();
        k.add(plate(outline, 0.022, 0.0085), (x) => (Math.abs(x) > 0.1 ? 0xdfe6ec : 0x98a3af), { y: 0.226, shine: 0.95 });
        k.add(plate(outline.map(([x, y]) => [s * 0.02 + (x - s * 0.02) * 0.5, y * 0.42]), 0.026, 0.003), GOLD, { y: 0.226, shine: 0.8 });
      }));
    });
  },
  left(k, f) {
    // The oval shield: planks in the owner's colour, a gold edge and ring, a steel boss.
    strapped(k, f, 0.4, -0.6, () => k.group({ s: 0.8 }, () => {
      const edge = (w: number, h: number, z: number, thick: number, colour: number, n: number): void => void k.add(sweep([...oval(w, h, n), [w, 0] as [number, number]].map(([x, y]) => ({ at: [x, y, z] as V3, w: thick })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), colour, { shine: 0.8 });
      k.add(dome(oval(0.122, 0.152, 20), 0.04, 0.014, 3), f.banner);
      edge(0.121, 0.151, 0, 0.0105, GOLD, 20);
      edge(0.072, 0.09, 0.0305, 0.0055, GOLD, 14);
      k.add(sweep([{ at: [0, 0, 0.03], w: 0.044, h: 0.05 }, { at: [0, 0, 0.044], w: 0.04, h: 0.046 }, { at: [0, 0, 0.064], w: 0.022, h: 0.026 }], { sides: 12, ends: ["open", 0.006] }), STEEL, { shine: 0.95 });
      for (let i = 0; i < 8; i++) k.add(shape.gem(0.0105), CREAM, { x: Math.cos((i + 0.5) * 0.7854) * 0.1, y: Math.sin((i + 0.5) * 0.7854) * 0.125, z: 0.017, shine: 0.6 });
    }));
  },
};

export const dain = (k: Kit, banner: number): void => soldier(k, DWARF, KIT, banner);
