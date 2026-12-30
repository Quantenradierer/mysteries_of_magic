// Vaelen, the sage (docs/art/models-3d.md, F): old, thin and bent, a grey robe, a white beard down to the belt, spectacles, a
// great book open in his hand and a staff with a caged light.
import { type Kit, shape } from "../kit";
import { poseOf } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { boot, inHead } from "./body";
import { CREST } from "./hero-form";
import { cloak, face, flowing, hand, person, robe, strand } from "./hero-kit-14";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xecc3a0;
const WHITE = 0xf4f3ee;
const ROBE = 0xb4bac4;
const DARK = 0x737f98;
const HALF = Math.PI / 2;

const BODY: Race = {
  m: person({ s: 1.2, legs: 1, torso: 1.02, reach: 1.06, shoulder: 0.088, chest: [0.08, 0.066], waist: [0.068, 0.056], hip: 0.042, head: 0.07, headZ: 0.056, arm: 1, leg: 0.95, lean: 0.022, neck: 0.088 }),
  skin: SKIN,
  cloth: { legs: DARK, boots: 0x7a6a5a, belt: 0x8a6238 },
  head(k, m) {
    inHead(k, m, () => k.group({ rx: 0.1 }, () => {
      face(k, { skin: SKIN, hair: WHITE, jaw: 0.95, nose: 1.45, frown: -0.2, mouth: false });
      both((s) => {
        // Bushy brows and round spectacles.
        strand(k, [[s * 0.01, 0.03, 0.068], [s * 0.032, 0.041, 0.069], [s * 0.06, 0.034, 0.052]], [0.007, 0.011, 0.003], WHITE, { side: [0, 1, 0], flat: 0.8 });
        k.add(shape.ring(0.0205, 0.0032), GOLD, { x: s * 0.0285, y: -0.003, z: 0.071, ry: s * 0.24, shine: 0.6 });
        k.add(sweep([{ at: [s * 0.048, 0, 0.066], w: 0.0028 }, { at: [s * 0.071, 0.002, 0.004], w: 0.0028 }], { sides: 4 }), GOLD, { shine: 0.6 });
        // White hair in tufts over the ears.
        for (const [y, z, r] of [[0.008, -0.012, 0.026], [-0.022, -0.03, 0.028], [0.026, -0.036, 0.026]] as const) k.add(shape.ball(r, 6), WHITE, { x: s * 0.066, y, z, s: [0.75, 1, 1] });
        strand(k, [[s * 0.004, -0.033, 0.077], [s * 0.028, -0.045, 0.072], [s * 0.044, -0.085, 0.066], [s * 0.044, -0.125, 0.07]], [0.009, 0.0125, 0.0105, 0.002], shade(WHITE, 1.02), { side: [0, 1, 0] });
      });
      k.add(shape.box(0.018, 0.003, 0.003), GOLD, { y: -0.001, z: 0.077, shine: 0.6 });
      k.add(sweep([{ at: [0, -0.07, -0.042], w: 0.05, h: 0.028 }, { at: [0, -0.02, -0.032], w: 0.069, h: 0.044 }, { at: [0, 0.03, -0.022], w: 0.07, h: 0.056 }], { sides: 11, ends: [0.012, 0.01] }), WHITE);
      // The beard: a long fall to the belt, parted into locks.
      strand(k, [[0, -0.05, 0.05], [0, -0.095, 0.064], [0, -0.17, 0.07], [0, -0.25, 0.062], [0, -0.29, 0.066]], [0.05, 0.049, 0.036, 0.02, 0.003], WHITE, { flat: 0.52, sides: 10 });
      both((s) => strand(k, [[s * 0.05, -0.02, 0.026], [s * 0.05, -0.075, 0.046], [s * 0.04, -0.15, 0.064], [s * 0.026, -0.225, 0.068]], [0.015, 0.024, 0.02, 0.003], shade(WHITE, 0.94), { sides: 8 }));
      // A scholar's cap in the owner's colour, soft, with a gold button.
      k.add(sweep([{ at: [0, 0.034, -0.012], w: 0.071, h: 0.069 }, { at: [0, 0.052, -0.013], w: 0.074, h: 0.072 }], { sides: 14, ends: ["open", "open"] }), GOLD, { shine: 0.65 });
    }));
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, w.y - 0.02 * u, 0], w: w.w * 1.02, h: w.h * 1.04 }, { at: [0, w.y, 0], w: w.w, h: w.h }, { at: [0, c.y, lean], w: c.w, h: c.h }, { at: [0, s.y, lean], w: c.w * 0.97, h: c.h * 0.86 }, { at: [0, s.y + 0.036 * u, lean * 1.4], w: 0.045 * u, h: 0.042 * u }], { sides: 14, ends: ["open", "open"], square: 2.2 }), dress.tunic);
    k.add(lathe([[1, -0.014], [1.06, -0.004], [1.06, 0.006], [1, 0.016]], 14, { ends: ["open", "open"], square: 2.2 }), dress.belt, { y: w.y, s: [w.w * 1.06, 1, w.h * 1.08] });
  },
  hand: (k, m, at) => hand(k, SKIN, 0.027 * m.unit, at, Math.sign(at[0])),
  foot: (k, m, ankle, knee, dress) => boot(k, m, ankle, knee, dress.boots, false),
};

const GAIT: Gait = { walk: "march", strike: "chop", shoot: "cast" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.06, handR: [-0.42, -0.28, 0.62], handL: [0.02, -0.46, 0.66], elbowR: [-0.8, -0.6, -0.4], elbowL: [0.8, -0.8, -0.2], feet: { left: 0.03, right: -0.02 } },
  dress: () => ({ tunic: ROBE, sleeve: ROBE, cuff: ROBE }),
  covers: "none",
  robe: true,
  wide: true,
  head(k, f) {
    inHead(k, f.m, () => k.group({ rx: 0.1 }, () => {
      k.add(sweep([{ at: [0, 0.046, -0.016], w: 0.072, h: 0.071 }, { at: [0.004, 0.066, -0.022], w: 0.088, h: 0.086 }, { at: [0.008, 0.09, -0.028], w: 0.074, h: 0.074 }, { at: [0.01, 0.102, -0.03], w: 0.034, h: 0.034 }], { sides: 14, ends: ["open", 0.004] }), f.banner);
      k.add(shape.ball(0.011, 8), GOLD, { x: 0.01, y: 0.11, z: -0.03, shine: 0.8 });
      strand(k, [[0.01, 0.108, -0.03], [0.07, 0.094, -0.01], [0.094, 0.05, 0.0], [0.096, 0.0, 0.004]], [0.0035, 0.0035, 0.0035, 0.0035], GOLD, { flat: 1, sides: 4, side: [0, 0, 1] });
      k.add(shape.cone(0.0115, 0.04, 6), GOLD, { x: 0.096, y: -0.012, z: 0.004 });
    }));
  },
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    // A short cape, and a stole of the owner's colour down both sides of the beard.
    k.add(sweep([{ at: [0, m.shoulder.y - 0.05 * u, 0], w: (m.shoulder.x + 0.045) * 1.02, h: m.chest.h * 1.52 }, { at: [0, m.shoulder.y - 0.036 * u, 0], w: (m.shoulder.x + 0.045) * 1.01, h: m.chest.h * 1.46 }, { at: [0, m.shoulder.y + 0.014 * u, 0], w: m.shoulder.x + 0.012, h: m.chest.h * 1.12 }, { at: [0, m.shoulder.y + 0.05 * u, 0.012], w: 0.056 * u, h: 0.052 * u }], { sides: 14, ends: ["open", "open"], square: 2.2 }), (_x, y) => (y < m.shoulder.y - 0.037 * u ? GOLD : DARK), { crisp: true });
    both((s) => {
      const line: V3[] = [[0.045, 0.045, 0.03], [0.05, 0.0, m.chest.h * 1.3], [0.044, -0.055, m.chest.h * 1.52]].map(([x, y, z]) => [s * x! * u, m.shoulder.y + y! * u, z!] as V3);
      k.add(sweep([...line.map((at) => ({ at, w: 0.019 * u, h: 0.006 })), { at: [s * 0.036 * u, m.waist.y + 0.01, m.waist.h * 1.42], w: 0.019 * u, h: 0.006 }, { at: [s * 0.042 * u, m.waist.y - 0.085 * u, m.waist.h * 1.7], w: 0.021 * u, h: 0.006 }, { at: [s * 0.043 * u, m.waist.y - 0.1 * u, m.waist.h * 1.76], w: 0.021 * u, h: 0.006 }], { sides: 6 }), (_x, y) => (y < m.waist.y - 0.08 * u ? GOLD : banner), { crisp: true });
    });
    cloak(k, f, { colour: DARK, trim: GOLD, top: m.shoulder.x * 0.9, bottom: m.shoulder.x * 1.5, hem: 0.03, out: 0.1, fold: 0.017, lining: banner, from: 0.2, crest: { outline: CREST.star, colour: GOLD, at: 0.5, size: 0.06 } });
    // Scrolls at the belt.
    for (const [x, c] of [[0.02, 0xf0e4c4], [0.045, 0xe6d6ae]] as const) k.group({ x: -m.waist.w * 1.08 - 0.012, y: m.waist.y - 0.03, z: x - 0.01, rx: 0.2 }, () => k.add(lathe([[0.012, -0.045], [0.012, 0.045]], 8), c).add(lathe([[0.0135, -0.008], [0.0135, 0.008]], 8), 0xb8402f));
  },
  leg: (k, f, side) => robe(k, f, side, { colour: ROBE, trim: DARK, front: shade(ROBE, 0.86), wide: 2.1, deep: 2.2 }),
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0125 }, { at: [0.004, foot * 0.4, 0.003], w: 0.0115 }, { at: [-0.002, 0.08, -0.002], w: 0.0125 }, { at: [0, 0.27, 0], w: 0.0145 }], { sides: 8 }), 0x9a7650);
    k.add(lathe([[0.017, 0.255], [0.024, 0.268], [0.018, 0.284]], 9), GOLD, { shine: 0.8 });
    // The light in its cage of gold.
    k.group({ y: 0.342 }, () => {
      for (let i = 0; i < 3; i++) k.add(shape.ring(0.054, 0.0045), GOLD, { ry: (i * Math.PI) / 3, shine: 0.75 });
      k.part("spark", [0, 0, 0], () => k.add(shape.rock(0.035, 1), 0x9fdcff, { glow: true }));
      k.add(shape.cone(0.012, 0.045, 6), GOLD, { y: 0.074, shine: 0.8 });
    });
  },
  left(k) {
    // The book lies open on his palm, tilted towards his eyes.
    k.group({ y: 0.036, z: 0.012, rx: 0.5, s: 1.12 }, () => {
      both((s) => {
        k.group({ rz: s * 0.16 }, () => {
          k.add(shape.box(0.088, 0.008, 0.118), 0xa8482f, { x: s * 0.045, y: 0 });
          const page = (y: number): V3[] => [0, 0.25, 0.6, 1].map((t) => [s * t * 0.08, 0.008 + Math.sin(t * 2.6) * 0.014, y]);
          const rows = [page(0.052), page(-0.052)];
          k.add(sheet(s > 0 ? rows : rows.map((r) => r.reverse()), 0.012), 0xfaf3dc);
          for (const z of [-0.028, -0.01, 0.008, 0.026]) k.add(shape.box(0.046, 0.002, 0.005), 0x8a7a68, { x: s * 0.04, y: 0.0225, z });
          for (const z of [-0.054, 0.054]) k.add(shape.box(0.018, 0.012, 0.014), GOLD, { x: s * 0.082, y: 0, z, shine: 0.7 });
        });
      });
      k.add(plate([[-0.006, -0.05], [0.006, -0.05], [0.006, 0.05], [-0.006, 0.05]], 0.003), 0xc8402f, { y: 0.012, z: 0.02, rx: HALF });
    });
  },
};

/** The common spell, but the book stays low and open before him, clear of his beard. */
function recite(p: number): Pose {
  const pose = poseOf(GAIT, { shoot: p });
  const lift = pose.armL!.rx!;
  return { ...pose, armL: { rx: lift * 0.22, rz: -lift * 0.3 } };
}

export const VAELEN: Finished = { gait: { ...GAIT, stride: 0.5, own: { walk: flowing(GAIT, 0.14), shoot: recite } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
