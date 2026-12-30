// Slingers (docs/art/models-3d.md, D): halflings in straw hats, a bag of stones at the hip; the sling turns over the head
// before the stone leaves it.
import { type Kit, shape } from "../kit";
import { curve, LOOSE, TAU } from "../motion";
import type { Pose } from "../rig";
import { lathe, plate, sweep, type V3 } from "../shapes";
import { hair, inHead } from "./body";
import type { Finished } from "./finished";
import { HALFLINGS } from "./halflings";
import { baldric } from "./sets";
import { CREAM, DARK_LEATHER, type EquipmentSet, LEATHER, shade, soldier } from "./soldier";

const STRAW = 0xeccb6e;
const STONE = 0xb9bcc2;
const HAIR = 0xa0622c;
/** How far to the front the pouch hangs at rest, from straight out to the right. */
const ASIDE = 1.2;

/** Turns of the sling, sped up to `most` (per unit of p) by `up`, held till `to`, then running out by `end`. */
function turns(p: number, most: number, up: number, to: number, end: number): number {
  const at = Math.min(p, end);
  const [a, b, c] = [Math.min(at, up), Math.min(Math.max(at - up, 0), to - up), Math.max(0, at - to)];
  return most * ((a * a) / (2 * up) + b + c - (c * c) / (2 * (end - to)));
}
/** The same place counted from half a turn back to half a turn on, so that whole turns end where they began. */
const wrap = (t: number): number => (t - Math.round(t)) * TAU;

/** Two rounds over the head, the sling whips flat and the stone leaves towards the front, and one more round while the arm sinks. */
function sling(p: number): Pose {
  const [up, to] = [0.03, 0.43];
  // Two rounds by the shot; with the turn of the chest the pouch points forward as it opens. Three rounds in all: what is left after the shot fixes when the sling hangs still.
  const most = 2 / (LOOSE - up / 2);
  const end = to + (2 * (3 - most * (to - up / 2))) / most;
  const hold = curve(p, [[0, 0], [0.12, 1], [0.5, 1], [0.95, 0]]);
  const throwing = curve(p, [[0, 0], [LOOSE - 0.12, -0.3], [LOOSE + 0.04, 0.5], [0.6, 0.45], [1, 0]]);
  const flat = curve(p, [[0, 0], [LOOSE - 0.07, 0], [LOOSE, 0.75], [LOOSE + 0.03, 0.6], [LOOSE + 0.1, 0], [1, 0]]);
  return {
    body: { rx: throwing * 0.24 },
    chest: { ry: throwing * 0.7 },
    head: { ry: -throwing * 0.6 },
    armR: { rx: throwing * 0.5, y: hold * 0.012 },
    foreR: { rx: -hold * 0.12 },
    armL: { rx: -hold * 0.5 },
    weapon: { ry: wrap(turns(p, most, up, to, end)), rx: flat * Math.sin(ASIDE), rz: flat * Math.cos(ASIDE) },
    arrow: { s: p > LOOSE && p < 0.92 ? 0 : 1 },
    legL: { rx: -throwing * 0.45 },
    legR: { rx: throwing * 0.4 },
  };
}

/** At close quarters the loaded sling is a flail: once round, and down on the foe. */
function flail(p: number): Pose {
  const down = curve(p, [[0, 0], [0.34, -0.35], [0.56, 1], [0.7, 0.95], [1, 0]]);
  return {
    body: { rx: down * 0.26 },
    chest: { ry: down * 0.5 },
    head: { ry: -down * 0.4 },
    armR: { rx: down * 0.95 },
    weapon: { ry: wrap(turns(p, 3, 0.1, 0.24, 0.24 + (2 * (1 - 3 * 0.19)) / 3)), rx: Math.max(0, down) * 0.5 },
    armL: { rx: -down * 0.3 },
    legL: { rx: -down * 0.5 },
    legR: { rx: down * 0.45 },
  };
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "slash", shoot: "bow", own: { shoot: sling, strike: flail } },
  stance: { twist: -0.2, handR: [-0.62, 0.66, 0.3], handL: [0.36, -0.42, 0.74], elbowR: [-1, 0, -0.3], elbowL: [1, -0.6, 0], feet: { left: 0.035, right: -0.03 } },
  dress: (banner) => ({ sleeve: shade(banner, 0.86) }),
  covers: "hair",
  head(k, f) {
    inHead(k, f.m, () => {
      // A straw hat with a broad brim; curls below it.
      k.add(lathe([[0.076, 0.03], [0.07, 0.07], [0.048, 0.094]], 9, { ends: ["open", 0.01] }), STRAW, { z: -0.004, facet: true });
      k.add(lathe([[0.074, 0.018], [0.11, 0.011], [0.13, 0.008], [0.129, 0.014], [0.076, 0.036]], 14, { ends: ["open", "open"] }), (x, y, z) => (y < 0.012 || Math.hypot(x, z) > 0.118 ? shade(STRAW, 0.82) : STRAW), { z: -0.002, rx: -0.08 });
      k.add(lathe([[0.0785, 0.034], [0.0755, 0.052]], 9, { ends: ["open", "open"] }), f.banner, { z: -0.004 });
      hair(k, [{ at: [0, -0.064, -0.028], w: 0.06, h: 0.036 }, { at: [0, 0.024, -0.016], w: 0.077, h: 0.06 }], HAIR, 10, [0.006, "open"], 0.12);
      for (const [x, z, r] of [[-0.058, 0.03, 0.02], [0.06, 0.026, 0.022], [0.026, 0.056, 0.017], [-0.02, 0.06, 0.016]] as const) k.add(shape.rock(r), shade(HAIR, 1.12), { x, y: 0.02, z });
      // A pheasant's feather in the band.
      k.add(sweep([{ at: [-0.074, 0.036, -0.012], w: 0.007, h: 0.004 }, { at: [-0.092, 0.092, -0.05], w: 0.019, h: 0.004 }, { at: [-0.088, 0.14, -0.108], w: 0.002 }], { sides: 4, side: [0, 0, 1] }), 0xc8573a);
    });
  },
  chest(k, f) {
    const { m } = f;
    // A sheepskin waistcoat, open in front, and a kerchief at the neck.
    const { chest, shoulder, waist } = m;
    k.group({ ry: f.trunk }, () => {
      k.add(sweep([{ at: [0, waist.y + 0.016, 0], w: (waist.w + chest.w) * 0.58, h: (waist.h + chest.h) * 0.62 }, { at: [0, waist.y + 0.026, 0], w: (waist.w + chest.w) * 0.58, h: (waist.h + chest.h) * 0.62 }, { at: [0, chest.y, 0.003], w: chest.w * 1.08, h: chest.h * 1.11 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.04, h: chest.h * 0.99 }, { at: [0, shoulder.y + 0.027, 0], w: 0.038, h: 0.035 }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (x, y, z) => (z > 0 && Math.abs(x) < chest.w * 0.28 ? f.banner : y < waist.y + 0.031 ? CREAM : 0xa06c40), { crisp: true });
    });
    k.add(lathe([[0.034, -0.012], [0.046, 0.0], [0.034, 0.014]], 9, { ends: ["open", "open"] }), 0xd8573c, { y: shoulder.y + 0.026, s: [1.1, 1, 1.05] });
    k.add(plate([[-0.02, 0.012], [-0.004, -0.032], [0.02, 0.012]], 0.007), 0xd8573c, { y: shoulder.y + 0.012, z: chest.h * 0.98, rx: -0.3 });
    baldric(k, f, LEATHER);
    // The bag on the left hip, full of stones.
    k.group({ x: m.waist.w * 1.16, y: m.waist.y - 0.026, z: 0.012, ry: 0.35, rz: 0.1, s: m.unit }, () => {
      k.add(sweep([{ at: [0, -0.052, 0], w: 0.034, h: 0.046 }, { at: [0, -0.02, 0], w: 0.044, h: 0.06 }, { at: [0, 0.024, 0], w: 0.034, h: 0.05 }], { sides: 7, ends: [0.012, 0] }), 0xa8794a);
      k.add(lathe([[1, 0.014], [1, 0.03]], 7, { ends: ["open", "open"] }), DARK_LEATHER, { s: [0.039, 1, 0.055] });
      for (const [x, y, z] of [[0.004, 0.036, 0.022], [-0.008, 0.038, -0.02], [0.014, 0.046, 0]] as const) k.add(shape.rock(0.023), STONE, { x, y, z });
    });
  },
  weapon: (k) => k.group({ ry: ASIDE }, () => {
    // Caught in the turn: two cords from the hand, up and out to the pouch.
    const far: V3 = [-0.2, 0.2, 0];
    for (const d of [-1, 1]) k.add(sweep([{ at: [0, 0.01, 0], w: 0.006 }, { at: [far[0] * 0.55 + d * 0.013, far[1] * 0.55 + d * 0.013, 0], w: 0.0055 }, { at: [far[0] + d * 0.026, far[1] + d * 0.026, 0], w: 0.0075 }], { sides: 3, ends: ["open", "open"], side: [0, 0, 1] }), 0x9a6a3c);
    k.add(sweep([{ at: [far[0] - 0.034, far[1] - 0.034, 0], w: 0.01 }, { at: [far[0] - 0.012, far[1] + 0.012, 0], w: 0.026, h: 0.01 }, { at: [far[0] + 0.034, far[1] + 0.034, 0], w: 0.01 }], { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] }), LEATHER);
    k.part("arrow", far, () => k.add(shape.rock(0.034), STONE, { x: far[0] + 0.004, y: far[1] - 0.004 }));
    k.add(lathe([[0.008, -0.05], [0.008, 0.02]], 4), 0x9a6a3c);
  }),
};

export const slingers: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, HALFLINGS, SET, banner) };
