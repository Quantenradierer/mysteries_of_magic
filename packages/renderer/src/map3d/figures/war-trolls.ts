// War trolls (docs/art/models-3d.md, D): the biggest of the trolls, in riveted iron plates, with an axe for both hands.
import { type Kit, shape } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import type { Finished } from "./finished";
import { HALBERDIERS } from "./sets-arms";
import { both, cap, DARK_STEEL, type EquipmentSet, type Fit, pauldron, type Race, shade, soldier, STEEL, WOOD } from "./soldier";
import { TROLLS } from "./trolls";

const IRON = 0x9298a2;
const RUST = 0xa5673c;
const BONE = 0xf0e6c8;

const TROLL: Race = {
  ...TROLLS,
  // The head stands a little higher, so that the ears clear the shoulder plates.
  m: { ...TROLLS.m, head: { y: 0.604, z: 0.122, r: 0.073 } },
  gear: { ...TROLLS.gear, steel: IRON, darkSteel: 0x666c77, mail: 0x7c828c, shine: 0.75 },
  wears: { sleeve: TROLLS.skin, cuff: 0x7c828c },
  // Only a leather coat's edges show between the plates.
  trunk(k, { waist, chest, shoulder, unit, lean = 0 }, dress) {
    k.add(sweep([{ at: [0, waist.y - 0.05 * unit, 0], w: waist.w * 1.24, h: waist.h * 1.26 }, { at: [0, waist.y, 0], w: waist.w * 1.1, h: waist.h * 1.1 }, { at: [0, chest.y, lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.04 * unit, lean * 1.3], w: 0.05 * unit, h: 0.046 * unit }], { sides: 8, ends: ["open", "open"], square: 2.3 }), dress.tunic);
  },
  foot(k, m, ankle, knee, dress, mounted) {
    TROLLS.foot(k, m, ankle, knee, dress, mounted);
    // Greaves with a spiked knee.
    const at = (t: number, out: number): V3 => [ankle[0] + (knee[0] - ankle[0]) * t, ankle[1] + (knee[1] - ankle[1]) * t, ankle[2] + (knee[2] - ankle[2]) * t + out];
    k.add(sweep([{ at: at(0.1, 0.004), w: 0.038 * m.leg }, { at: at(0.24, 0.003), w: 0.036 * m.leg }, { at: at(0.62, -0.002), w: 0.043 * m.leg }, { at: at(0.86, 0), w: 0.042 * m.leg }, { at: at(0.98, 0.002), w: 0.045 * m.leg }], { sides: 8, ends: ["open", "open"] }), (_x, y) => (y > at(0.86, 0)[1] || y < at(0.24, 0)[1] ? RUST : IRON), { crisp: true, shine: 0.6 });
    k.add(cap(0.044, 0.04, 7), STEEL, { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.034, rx: 1.3, shine: 0.7 });
    k.add(shape.cone(0.017, 0.055, 5), BONE, { x: knee[0], y: knee[1] + 0.012, z: knee[2] + 0.085, rx: 1.3 });
  },
};

function axe(k: Kit, f: Fit): void {
  // The left hand holds the lower end, so the head of the axe is up beside the troll's own.
  const [x, y, z] = f.twoHands ? f.shaft.map((c) => -c) as [number, number, number] : [0, 1, 0];
  const long = Math.hypot(x, y, z);
  k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, () => k.group({ y: -0.09 }, () => {
    k.add(sweep([{ at: [0, -0.17, 0], w: 0.018 }, { at: [0, 0.4, 0], w: 0.0165 }], { sides: 6 }), WOOD);
    k.add(lathe([[0.024, -0.19], [0.026, -0.15]], 6), DARK_STEEL, { shine: 0.6 });
    // Two broad blades, notched, with bright edges.
    k.group({ y: 0.31, ry: 1.3 }, () => {
      for (const s of [1, -1]) k.group({ ry: s > 0 ? 0 : Math.PI }, () => k.add(plate([[0.01, -0.036], [0.06, -0.05], [0.125, -0.115], [0.155, -0.05], [0.164, 0.012], [0.146, 0.026], [0.156, 0.05], [0.128, 0.116], [0.06, 0.05], [0.01, 0.036]], 0.024, 0.007), (px) => (px > 0.118 ? 0xe3e7ea : STEEL), { shine: 0.85 }));
      k.add(lathe([[0.03, -0.055], [0.03, 0.055]], 6), RUST, { shine: 0.5 });
    });
    k.add(shape.cone(0.02, 0.085, 4), STEEL, { y: 0.43, shine: 0.8 });
  }));
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "chop" },
  stance: { ...HALBERDIERS.stance, twist: -0.5, handR: [0.14, -0.26, 0.62], onShaft: [0.24, -0.43, 0.04], feet: { left: 0.07, right: -0.06 } },
  dress: () => ({ tunic: 0x7a5a3c }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    // An iron pot with a riveted comb, a nose guard, mail over the neck and two horns of bone in rusty sockets.
    inHead(k, f.m, () => {
      k.add(sweep([{ at: [0, 0.018, -0.006], w: 0.074, h: 0.076 }, { at: [0, 0.05, -0.008], w: 0.072, h: 0.074 }, { at: [0, 0.08, -0.01], w: 0.054, h: 0.057 }, { at: [0, 0.098, -0.01], w: 0.028, h: 0.03 }], { sides: 12, ends: ["open", 0.006] }), STEEL, { shine: 0.8 });
      k.add(lathe([[0.076, 0.01], [0.085, 0.022], [0.076, 0.036]], 12, { ends: ["open", "open"] }), RUST, { z: -0.006, shine: 0.5 });
      const arc = [0.3, 0.8, 1.35, 1.9, 2.5, 3.0].map((a): V3 => [0, 0.018 + Math.sin(a) * 0.088, -0.008 + Math.cos(a) * 0.082]);
      k.add(sweep(arc.map((at) => ({ at, w: 0.011, h: 0.007 })), { sides: 4, turn: Math.PI / 4, ends: [0, 0] }), RUST, { shine: 0.5 });
      k.add(sweep([{ at: [0, -0.1, -0.03], w: 0.078, h: 0.056 }, { at: [0, -0.05, -0.026], w: 0.072, h: 0.056 }, { at: [0, 0.02, -0.022], w: 0.073, h: 0.061 }], { sides: 10, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
      both((s) => {
        k.add(sweep([{ at: [s * 0.062, 0.05, -0.006], w: 0.024 }, { at: [s * 0.104, 0.058, 0], w: 0.022 }, { at: [s * 0.138, 0.09, 0.012], w: 0.0165 }, { at: [s * 0.152, 0.138, 0.024], w: 0.0095 }, { at: [s * 0.144, 0.188, 0.036], w: 0.001 }], { sides: 7, ends: ["open", "open"], side: [0, 0, 1] }), (x) => (Math.abs(x) < 0.09 ? shade(BONE, 0.78) : BONE), { shine: 0.25 });
        k.add(sweep([{ at: [s * 0.062, 0.049, -0.006], w: 0.03 }, { at: [s * 0.084, 0.054, -0.003], w: 0.027 }], { sides: 7, ends: ["open", 0], side: [0, 0, 1] }), RUST, { shine: 0.5 });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    const { chest, waist, shoulder, unit: u, lean = 0 } = m;
    k.group({ ry: f.trunk }, () => {
      // Three hoops of iron that lap each other over the belly, and a breastplate with a worn edge above them.
      const back = (y: number): number => lean * (Math.min(1, (y - waist.y) / (chest.y - waist.y)) - 1);
      const hoops = [waist.y - 0.024, waist.y + 0.008, waist.y + 0.04];
      hoops.forEach((y, i) => k.add(sweep([{ at: [0, y, back(y)], w: waist.w * (1.27 + i * 0.05), h: waist.h * (1.3 + i * 0.07) }, { at: [0, y + 0.01, back(y)], w: waist.w * (1.27 + i * 0.05), h: waist.h * (1.3 + i * 0.07) }, { at: [0, y + 0.044, back(y)], w: waist.w * (1.16 + i * 0.08), h: waist.h * (1.18 + i * 0.1) }], { sides: 12, ends: ["open", "open"], square: 2.4 }), (_x, py) => (py < y + 0.011 ? RUST : i === 1 ? shade(STEEL, 0.9) : STEEL), { crisp: true, shine: 0.65 }));
      const low = waist.y + 0.074;
      k.add(sweep([{ at: [0, low, back(low)], w: chest.w * 1.02, h: chest.h * 1.1 }, { at: [0, low + 0.013, back(low) * 0.8], w: chest.w * 1.05, h: chest.h * 1.14 }, { at: [0, chest.y + 0.006, 0.004], w: chest.w * 1.11, h: chest.h * 1.24 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.03, h: chest.h * 1.06 }, { at: [0, shoulder.y + 0.036, 0], w: 0.078 * u, h: 0.072 * u }, { at: [0, shoulder.y + 0.05, 0.004], w: 0.07 * u, h: 0.066 * u }], { sides: 12, ends: ["open", "open"], square: 2.4 }), (_x, y) => (y < low + 0.013 || y > shoulder.y + 0.037 ? RUST : STEEL), { crisp: true, shine: 0.75 });
      // A ridge of iron down the middle, and rivets.
      k.add(plate([[-0.013, -0.062], [0.013, -0.062], [0.019, 0.05], [0, 0.066], [-0.019, 0.05]], 0.014, 0.004), DARK_STEEL, { y: chest.y - 0.002, z: chest.h * 1.21, shine: 0.6 });
      both((s) => { for (const y of [chest.y + 0.042, chest.y - 0.028]) k.add(shape.gem(0.014), RUST, { x: s * chest.w * 0.6, y, z: chest.h * 1.1, shine: 0.6 }); });
      // The owner's cloth before and behind, in folds, over the belt.
      for (const s of [1, -1]) k.add(sheet([0, 0.42, 0.88, 1].map((t) => [-1, -0.5, 0, 0.5, 1].map((a, i): V3 => [a * s * (0.056 + t * 0.018) * u, waist.y + 0.004 - t * 0.16 * u - (t === 1 ? (i % 2 ? 0 : 0.02) : 0), s * (waist.h * 1.36 + 0.004 + t * 0.05 + (i % 2 ? 0.01 * t : 0))])).reverse(), 0), (_x, y) => (y < waist.y - 0.141 * u ? shade(f.banner, 0.7) : f.banner), { crisp: true });
      k.add(plate([[-0.03, -0.022], [0.03, -0.022], [0.034, 0.012], [0, 0.03], [-0.034, 0.012]], 0.016, 0.005), RUST, { y: waist.y + 0.012, z: waist.h * 1.38, s: u, shine: 0.6 });
    });
    both((s) => {
      // Shoulder plates in two lames, the upper one with two spikes of bone.
      k.group({ x: s * shoulder.x * 1.08, y: shoulder.y + 0.012, rz: -s * 0.42 }, () => pauldron(k, 0.097, 0.092, STEEL, RUST, 10));
      k.group({ x: s * shoulder.x * 0.98, y: shoulder.y + 0.05, rz: -s * 0.26 }, () => pauldron(k, 0.072, 0.066, shade(STEEL, 1.1), DARK_STEEL, 9));
      k.add(sweep([{ at: [s * (shoulder.x + 0.012), shoulder.y + 0.09, 0], w: 0.023 }, { at: [s * (shoulder.x + 0.042), shoulder.y + 0.142, 0], w: 0.016 }, { at: [s * (shoulder.x + 0.054), shoulder.y + 0.2, 0.004], w: 0.001 }], { sides: 6, ends: ["open", "open"] }), BONE);
      k.add(sweep([{ at: [s * (shoulder.x + 0.07), shoulder.y + 0.052, 0], w: 0.02 }, { at: [s * (shoulder.x + 0.118), shoulder.y + 0.086, 0], w: 0.013 }, { at: [s * (shoulder.x + 0.15), shoulder.y + 0.134, 0.004], w: 0.001 }], { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), BONE);
    });
  },
  leg(k, { m }, s) {
    // Two plates that lap over each hip and thigh.
    for (const [y, w, c] of [[-0.058, 0.066, IRON], [-0.004, 0.071, DARK_STEEL]] as const) k.add(sweep([{ at: [s * m.hip.x * 1.24, m.hip.y + y - 0.04, 0.006], w: w * 1.08, h: w * 1.14 }, { at: [s * m.hip.x * 1.23, m.hip.y + y - 0.03, 0.006], w: w * 1.08, h: w * 1.14 }, { at: [s * m.hip.x * 1.14, m.hip.y + y + 0.034, 0], w: w * 0.92, h: w }], { sides: 8, ends: ["open", "open"] }), (_x, py) => (py < m.hip.y + y - 0.03 ? RUST : c), { crisp: true, shine: 0.6 });
  },
  weapon: axe,
};

export const warTrolls: Finished = { gait: SET.gait, build: (k, banner) => void k.group({ s: 1.2 }, () => soldier(k, TROLL, SET, banner)) };
