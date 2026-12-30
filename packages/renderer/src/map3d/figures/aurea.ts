// Aurea, the healer (docs/art/models-3d.md, F): a white gown with a green mantle, long chestnut hair under a wreath of leaves
// and flowers, and a light in her raised hand. She carries no weapon.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sweep, type V3 } from "../shapes";
import { inHead, mix } from "./body";
import { CREST, hair } from "./hero-form";
import { cloak, face, flowing, hand, person, robe, strand } from "./hero-kit-14";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xf4cdae;
const HAIR = 0x9a5f38;
const WHITE = 0xf6f3ea;
const GREEN = 0x62ad72;
const LEAF = 0x7cc36a;

const BODY: Race = {
  m: person({ s: 1.18, legs: 1.12, shoulder: 0.077, chest: [0.071, 0.058], waist: [0.052, 0.043], hip: 0.04, head: 0.069, arm: 0.82, leg: 0.9, reach: 1, neck: 0.108 }),
  skin: SKIN,
  cloth: { legs: WHITE, boots: 0xc8a878, belt: GOLD },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: shade(HAIR, 0.8), iris: 0x3f7a58, jaw: 0.82, woman: true, nose: 0.75, frown: -0.25 });
      // Chestnut hair, parted in the middle, long over the back and in two strands before the shoulders.
      hair(k, [{ at: [0, -0.33, -0.094], w: 0.034, h: 0.014 }, { at: [0, -0.23, -0.1], w: 0.076, h: 0.03 }, { at: [0, -0.12, -0.076], w: 0.08, h: 0.038 }, { at: [0, -0.03, -0.036], w: 0.071, h: 0.05 }, { at: [0, 0.034, -0.01], w: 0.076, h: 0.07 }, { at: [0, 0.086, -0.006], w: 0.032, h: 0.036 }], HAIR, { sides: 20, steps: 8, depth: 0.13, tips: 0.04 });
      both((s) => {
        strand(k, [[s * 0.004, 0.078, 0.034], [s * 0.034, 0.05, 0.056], [s * 0.063, 0.01, 0.04], [s * 0.068, -0.05, 0.03], [s * 0.062, -0.12, 0.042], [s * 0.056, -0.19, 0.056], [s * 0.05, -0.235, 0.052]], [0.012, 0.018, 0.019, 0.017, 0.02, 0.017, 0.003], shade(HAIR, 1.12), { side: [0, 0, 1], sides: 8, flat: 0.75 });
      });
      // The wreath: leaves in pairs, white flowers with gold hearts.
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const at = { x: Math.sin(a) * 0.079, y: 0.046 + Math.cos(a) * 0.006, z: Math.cos(a) * 0.076 - 0.008 };
        if (i % 7 === 0 || i === 2 || i === 12 || i === 5 || i === 9) k.group({ ...at, ry: a, rx: -0.2 }, () => {
          for (let j = 0; j < 5; j++) k.add(shape.gem(0.0115), 0xffffff, { x: Math.cos(j * 1.257) * 0.0125, y: Math.sin(j * 1.257) * 0.0125, z: 0.004, s: [1, 1, 0.5] });
          k.add(shape.gem(0.0085), 0xf2c23e, { z: 0.01 });
        });
        else for (const t of [-1, 1]) k.group({ ...at, ry: a, rz: t * 0.8 + 1.57 * (t > 0 ? 0 : 0), rx: -0.25 }, () => k.add(sweep([{ at: [0, -0.012, 0], w: 0.004, h: 0.003 }, { at: [0, 0.012, 0.003], w: 0.0135, h: 0.005 }, { at: [0, 0.042, 0.0], w: 0.001, h: 0.001 }], { sides: 5, ends: ["open", "open"] }), t > 0 ? LEAF : GREEN));
      }
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    // A green bodice over the white gown.
    k.add(sweep([{ at: [0, w.y - 0.012 * u, 0], w: w.w * 1.04, h: w.h * 1.04 }, { at: [0, w.y + 0.012 * u, 0], w: w.w, h: w.h }, { at: [0, c.y - 0.02 * u, 0.003], w: c.w * 0.88, h: c.h * 0.9 }, { at: [0, c.y + 0.008 * u, 0.008], w: c.w, h: c.h * 1.1 }, { at: [0, c.y + 0.026 * u, 0.005], w: c.w * 1.0, h: c.h * 1.02 }, { at: [0, s.y - 0.002, 0], w: c.w * 0.97, h: c.h * 0.82 }, { at: [0, s.y + 0.03 * u, 0], w: 0.036 * u, h: 0.032 * u }], { sides: 16, ends: ["open", "open"], square: 2.15 }), (_x, y) => (y > c.y + 0.016 * u ? WHITE : dress.tunic), { crisp: true });
    k.add(sweep([{ at: [0, c.y + 0.012 * u, 0.007], w: c.w * 1.025, h: c.h * 1.11 }, { at: [0, c.y + 0.022 * u, 0.006], w: c.w * 1.02, h: c.h * 1.08 }], { sides: 16, ends: [0, 0], square: 2.15 }), GOLD, { shine: 0.6 });
    // A girdle that falls to a point.
    k.add(lathe([[1, -0.01 * u], [1.07, 0], [1, 0.01 * u]], 14, { ends: ["open", "open"], square: 2.15 }), dress.belt, { y: w.y - 0.006, rx: 0.12, s: [w.w * 1.08, 1, w.h * 1.12], shine: 0.7 });
  },
  hand(k, m, at, from) {
    const u = m.unit;
    const side = Math.sign(at[0]);
    // Open hands: a palm with fingers, not a fist.
    k.add(sweep([{ at: mix(at, from, 0.24), w: 0.016 }, { at, w: 0.025, h: 0.017 }, { at: mix(at, from, -0.2), w: 0.024, h: 0.012 }, { at: mix(at, from, -0.5), w: 0.013, h: 0.007 }], { sides: 9, ends: ["open", 0.008] }), SKIN, {});
    k.add(shape.ball(0.0105 * u, 6), shade(SKIN, 0.96), { x: at[0] - side * 0.024, y: at[1] + 0.008, z: at[2] + 0.01, s: [1.3, 0.8, 0.8] });
  },
  foot(k, m, ankle, _knee, dress) {
    const [x, y, z] = ankle;
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.2, s: m.unit }, () => k.add(sweep([{ at: [0, 0.022, -0.026], w: 0.019, h: 0.018 }, { at: [0, 0.024, 0.004], w: 0.023, h: 0.022 }, { at: [0, 0.013, 0.05], w: 0.02, h: 0.013 }], { sides: 9, ends: [0.008, 0.014] }), dress.boots));
  },
};

const GAIT: Gait = { walk: "march", strike: "thrust", shoot: "cast" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.1, handR: [-0.42, 0.02, 0.72], handL: [0.62, -0.5, 0.42], elbowR: [-0.8, -0.9, -0.2], elbowL: [0.8, -0.7, -0.5], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({ tunic: GREEN, sleeve: WHITE, cuff: WHITE }),
  covers: "none",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    // The mantle in the owner's colour, held by a gold clasp in the shape of a leaf.
    cloak(k, f, { colour: banner, trim: GOLD, top: m.shoulder.x * 1.12, bottom: m.shoulder.x * 1.75, hem: 0.045, out: 0.12, fold: 0.018, lining: GREEN, crest: { outline: CREST.leaf, colour: GOLD, at: 0.72, size: 0.05 } });
    both((s) => {
      strand(k, [[s * m.shoulder.x * 1.12, m.shoulder.y + 0.012, -m.chest.h * 0.6], [s * m.shoulder.x * 0.98, m.shoulder.y + 0.04 * u, 0.0], [s * m.shoulder.x * 0.6, m.shoulder.y + 0.014 * u, m.chest.h * 0.86], [s * 0.012, m.chest.y + 0.022 * u, m.chest.h * 1.14]], [0.026 * u, 0.028 * u, 0.02 * u, 0.012 * u], banner, { side: [0, 1, 0.3], flat: 0.5, sides: 8 });
      // A sash of the same cloth from the girdle.
      strand(k, [[s * 0.008, m.waist.y - 0.01, m.waist.h * 1.2], [s * 0.016 * u, m.waist.y - 0.09 * u, m.waist.h * 1.86], [s * 0.026 * u, m.waist.y - 0.165 * u, m.waist.h * 2.15]], [0.012, 0.016, 0.021], (_x, y) => (y < m.waist.y - 0.145 * u ? GOLD : banner), { flat: 0.3 });
    });
    k.add(plate([[0, -0.03], [0.018, -0.006], [0.014, 0.012], [0, 0.026], [-0.014, 0.012], [-0.018, -0.006]], 0.012, 0.004), GOLD, { y: m.chest.y + 0.02 * u, z: m.chest.h * 1.2, s: u, shine: 0.8 });
    k.add(shape.gem(0.009), 0x8ff0b0, { y: m.chest.y + 0.02 * u, z: m.chest.h * 1.2 + 0.008, glow: true });
    // A satchel of herbs at her hip.
    k.group({ x: m.waist.w * 1.2 + 0.014, y: m.waist.y - 0.055, z: 0.024, rz: 0.2, ry: 1.2, s: u }, () => {
      k.add(sweep([{ at: [0, -0.032, 0], w: 0.034, h: 0.017 }, { at: [0, 0.0, 0], w: 0.037, h: 0.02 }, { at: [0, 0.026, 0], w: 0.03, h: 0.014 }], { sides: 9, ends: [0.006, 0.004], square: 2.8 }), 0xb98556);
      k.add(plate([[-0.032, 0.026], [-0.03, -0.006], [0, -0.016], [0.03, -0.006], [0.032, 0.026]], 0.006), 0x9a6a40, { z: 0.02 });
      for (const x of [-0.014, 0.002, 0.016]) k.add(sweep([{ at: [x, 0.02, 0], w: 0.004 }, { at: [x * 1.4, 0.048, 0.002], w: 0.01, h: 0.005 }, { at: [x * 1.8, 0.072, 0.004], w: 0.001 }], { sides: 5 }), x > 0.01 ? GREEN : LEAF);
    });
  },
  leg: (k, f, side) => robe(k, f, side, { colour: WHITE, trim: GREEN, front: undefined, wide: 2.55, deep: 2.7, fold: 0.09, edge: 0.08, bell: 0.78 }),
  weapon(k) {
    // The light over her palm: a bright heart in a halo, with motes about it.
    k.part("spark", [0, 0.085, 0.02], () => {
      k.add(shape.rock(0.034, 1), 0xf0ffd8, { y: 0.085, z: 0.02, glow: true });
      for (let i = 0; i < 7; i++) {
        const a = i * 0.898;
        const at: V3 = [Math.cos(a) * 0.056, 0.085 + Math.sin(a * 2) * 0.022, 0.02 + Math.sin(a) * 0.056];
        k.add(shape.gem(i % 2 ? 0.0085 : 0.012), i % 2 ? 0xfff2a8 : 0x9af0a8, { x: at[0], y: at[1], z: at[2], glow: true });
      }
      // A tilted halo runs round it.
      k.add(shape.ring(0.058, 0.0045), 0xffe88a, { y: 0.085, z: 0.02, rx: 1.25, ry: 0.3, glow: true });
    });
  },
};

/** Both hands rise with the light and send it on. */
function bless(p: number): Pose {
  const up = curve(p, [[0, 0], [LOOSE * 0.75, 1], [LOOSE + 0.06, 0.25], [0.66, 0.2], [1, 0]]);
  const out = curve(p, [[0, 0], [LOOSE * 0.7, -0.25], [LOOSE + 0.06, 1], [0.66, 0.9], [1, 0]]);
  return {
    body: { rx: out * 0.12, y: up * 0.012 },
    chest: { ry: out * 0.22 },
    head: { rx: -up * 0.16, ry: -out * 0.15 },
    armR: { rx: -up * 0.85 - out * 0.22 },
    armL: { rx: -up * 1.05 - out * 0.5 },
    foreL: { rx: -up * 0.3 },
    weapon: { rx: up * 0.85 + out * 0.2 },
    spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.9], [LOOSE + 0.03, 0.3], [0.66, 0.3], [1, 1]]) },
    tail: { rx: out * 0.2 },
    legL: { rx: -out * 0.2 },
    legR: { rx: out * 0.2 },
  };
}
/** In a melee she pushes with the light. */
function push(p: number): Pose {
  const k = curve(p, [[0, 0], [0.32, -0.45], [0.54, 1], [0.68, 0.9], [1, 0]]);
  return { body: { rx: k * 0.18, z: k * 0.02 }, chest: { ry: k * 0.45 }, head: { ry: -k * 0.35 }, armR: { rx: -k * 0.35 }, foreR: { rx: -k * 0.25 }, weapon: { rx: k * 0.5 }, armL: { rx: -k * 0.5 }, spark: { s: 1 + Math.max(0, k) * 0.7 }, legL: { rx: -k * 0.35 }, legR: { rx: k * 0.3 }, tail: { rx: k * 0.25 } };
}

export const AUREA: Finished = { gait: { ...GAIT, stride: 0.55, own: { walk: flowing(GAIT, 0.18), strike: push, shoot: bless } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
