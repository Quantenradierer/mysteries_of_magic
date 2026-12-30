// Titus, the ranger (docs/art/models-3d.md, F): a bearded man of the woods, hat with a long feather, green cloak, and a
// longbow taller than most troops.
import { shape } from "../kit";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { belt, boot, inHead } from "./body";
import type { Finished } from "./finished";
import { CREST, hair } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { cape, cloak, face, person, strand } from "./persons";
import { baldric } from "./sets";
import { both, CREAM, DARK_LEATHER, type EquipmentSet, fist, GOLD, LEATHER, type Race, shade, soldier, STEEL } from "./soldier";

const SKIN = 0xd9a67c;
const HAIR = 0x8a5632;
const GREEN = 0x5d8142;
const LEAF = 0x7a9a4c;
const HIDE = 0x9a7048;
const HALF = Math.PI / 2;

export const BODY: Race = {
  m: person(1.22, { shoulder: { x: 0.104 }, reach: 0.178, arm: 1.08, leg: 1.05, chest: { w: 0.096, h: 0.067 }, waist: { w: 0.074, h: 0.056 }, head: { y: 0.476, z: 0.014, r: 0.068 } }),
  skin: SKIN,
  cloth: { legs: 0x7a6a50, boots: LEATHER, belt: DARK_LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { jaw: 1.2, brows: shade(HAIR, 0.8), tilt: -0.05, thick: 1.4, nose: 1.15, eyes: 0x2a3820, ears: "round" });
      // A full short beard and hair to the shoulders.
      k.add(sweep([{ at: [0, -0.034, 0.03], w: 0.064, h: 0.04 }, { at: [0, -0.066, 0.034], w: 0.053, h: 0.04 }, { at: [0, -0.1, 0.044], w: 0.034, h: 0.026 }, { at: [0, -0.126, 0.048], w: 0.008, h: 0.008 }], { sides: 10, ends: ["open", 0.004] }), HAIR);
      both((s) => {
        strand(k, [[s * 0.003, -0.033, 0.075], [s * 0.026, -0.04, 0.074], [s * 0.05, -0.062, 0.058]], [0.009, 0.0115, 0.003], shade(HAIR, 1.18), { flat: 0.8, side: [0, 1, 0] });
        strand(k, [[s * 0.062, 0.034, 0.012], [s * 0.075, -0.02, 0.004], [s * 0.08, -0.08, -0.006], [s * 0.088, -0.128, 0.004]], [0.02, 0.022, 0.021, 0.004], shade(HAIR, s > 0 ? 1.08 : 1), { side: [0, 0, 1] });
      });
      hair(k, [{ at: [0, -0.165, -0.056], w: 0.062, h: 0.02 }, { at: [0, -0.1, -0.05], w: 0.074, h: 0.036 }, { at: [0, -0.02, -0.027], w: 0.072, h: 0.051 }, { at: [0, 0.04, -0.012], w: 0.071, h: 0.062 }], HAIR, { sides: 18, steps: 6, depth: 0.13, tips: 0.03 });
      // The hat: a soft crown, the brim turned up behind and drawn to a beak in front.
      k.group({ y: 0.034, rx: 0.06 }, () => {
        k.add(sweep([{ at: [0, 0, -0.006], w: 0.077, h: 0.078 }, { at: [0, 0.04, -0.012], w: 0.074, h: 0.074 }, { at: [0, 0.074, -0.022], w: 0.052, h: 0.06 }, { at: [0, 0.088, -0.026], w: 0.02, h: 0.038 }], { sides: 13, ends: ["open", 0.004] }), GREEN);
        const brim = (r: number, out: number): V3[] => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; const c = Math.cos(a); const beak = Math.max(0, c) ** 5; return [Math.sin(a) * (r + out * 0.55) * (1 - beak * 0.1), 0.004 + out * (c > 0 ? 0.55 * (1 - c) : 0.55 + 0.75 * -c), -0.006 + c * (r + out * (c > 0 ? 0.6 + beak * 1.7 : 0.35))]; });
        k.add(sheet([brim(0.075, 0), brim(0.079, 0.026), brim(0.08, 0.05)], 0.005), LEAF);
        k.add(lathe([[0.0785, 0.01], [0.0775, 0.026]], 14, { ends: ["open", "open"] }), GOLD, { z: -0.007, shine: 0.6 });
      });
    });
  },
  trunk(k, m, dress) {
    const { waist, chest, shoulder, unit: u } = m;
    const hem = waist.y - 0.115 * u;
    k.add(sweep([{ at: [0, hem, 0], w: waist.w * 1.48, h: waist.h * 1.55 }, { at: [0, hem + 0.02, 0], w: waist.w * 1.44, h: waist.h * 1.5 }, { at: [0, waist.y - 0.035 * u, 0], w: waist.w * 1.16, h: waist.h * 1.18 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, chest.y, 0.003], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.95, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.036 * u, 0], w: 0.042 * u, h: 0.038 * u }], { sides: 16, ends: ["open", "open"], square: 2.3 }), (x, y, z) => (y < hem + 0.018 ? GOLD : z > 0 && Math.abs(x) < 0.05 && y < waist.y ? dress.tunic : y < waist.y ? dress.tunic : HIDE), { crisp: true });
    // A leather jerkin, laced in front.
    for (let i = 0; i < 4; i++) both((s) => strand(k, [[-s * 0.016, waist.y + 0.034 + i * 0.026, chest.h * (0.99 + i * 0.012)], [s * 0.016, waist.y + 0.05 + i * 0.026, chest.h * (1.0 + i * 0.012)]], [0.0042, 0.0042], CREAM, { flat: 1, sides: 4, side: [0, 1, 0] }));
    belt(k, m, dress.belt, 16, GOLD);
    // A hunting knife at the hip.
    k.group({ x: waist.w * 1.22, y: waist.y - 0.05, z: 0.02, rx: -0.25, rz: 0.12 }, () => {
      k.add(sweep([{ at: [0, -0.065, 0], w: 0.004, h: 0.008 }, { at: [0, -0.04, 0], w: 0.009, h: 0.017 }, { at: [0, 0.03, 0], w: 0.01, h: 0.018 }], { sides: 6 }), DARK_LEATHER);
      k.add(lathe([[0.017, 0.03], [0.017, 0.04]], 7), GOLD, { shine: 0.8 }).add(lathe([[0.009, 0.04], [0.011, 0.085]], 6), CREAM);
    });
  },
  hand(k, m, at, from) {
    const t = (a: number): V3 => [from[0] + (at[0] - from[0]) * a, from[1] + (at[1] - from[1]) * a, from[2] + (at[2] - from[2]) * a];
    k.add(sweep([{ at: t(0.2), w: 0.035 * m.arm }, { at: t(0.5), w: 0.033 * m.arm }, { at: t(0.82), w: 0.0285 * m.arm }], { sides: 9, ends: [0, 0] }), LEATHER);
    for (const a of [0.3, 0.66]) k.add(sweep([{ at: t(a - 0.035), w: 0.036 * m.arm }, { at: t(a + 0.035), w: 0.036 * m.arm }], { sides: 9, ends: [0, 0] }), GOLD, { shine: 0.6 });
    fist(k, SKIN, 0.031 * m.unit, at, 8);
  },
  foot: (k, m, ankle, knee) => boot(k, m, ankle, knee, LEATHER, false, shade(LEATHER, 1.35)),
};

export const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "sweep", shoot: "bow" },
  stance: { twist: -0.5, handR: [0.5, -0.02, 0.66], handL: [-0.42, 0.02, 0.94], elbowR: [-1, 0.05, 0.3], elbowL: [1, -0.7, 0], feet: { left: 0.07, right: -0.06 } },
  dress: () => ({ sleeve: 0xd8cba8, cuff: 0xd8cba8 }),
  covers: "hair",
  head(k, f) {
    inHead(k, f.m, () => k.group({ y: 0.034, rx: 0.06 }, () => {
      // The feather in the owner's colour.
      const quill = (t: number): V3 => [0.078 + t * 0.03, 0.022 + t * 0.15 - t * t * 0.02, -0.004 - t * t * 0.155];
      const row = (v: number): V3[] => [0, 0.15, 0.35, 0.55, 0.75, 0.92, 1].map((t): V3 => { const p = quill(t); const w = 0.029 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08)) ** 0.7 * v; return [p[0] + Math.abs(v) * 0.008, p[1] + w * 0.8, p[2] + w * 0.65]; });
      k.add(sheet([row(1), row(0), row(-1)], 0.005), f.banner);
      k.add(sweep([0, 0.35, 0.7, 1].map((t): Ring => ({ at: quill(t), w: 0.0045 - t * 0.002 })), { sides: 4 }), CREAM);
    }));
  },
  chest(k, f) {
    const { m } = f;
    cloak(k, m, { colour: GREEN, trim: LEAF, edge: 0.1, lining: 0xc79b5a, wide: 1.7, foot: 0.07, out: 0.12, fold: 0.02, torn: 0.022, crest: { outline: CREST.leaf, colour: GOLD, at: 0.72, size: 0.05 } });
    cape(k, m, shade(GREEN, 0.92), LEAF, { low: 0.012, wide: 0.92, neck: 0.056, up: 0.05 });
    baldric(k, f, LEATHER);
    both((s) => k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.01, rz: -s * 0.42 }, () => { for (let i = 1; i >= 0; i--) k.add(sweep([{ at: [0, -0.032 - i * 0.026, 0], w: 0.056, h: 0.06 }, { at: [0, -0.023 - i * 0.026, 0], w: 0.056, h: 0.06 }, { at: [0, 0.002 - i * 0.024, 0], w: 0.052, h: 0.056 }, { at: [0, 0.028 - i * 0.02, 0], w: 0.028, h: 0.031 }], { sides: 10, ends: ["open", 0.008] }), (_x, y) => (y < -0.0225 - i * 0.026 ? GOLD : i ? LEATHER : HIDE), { shine: 0.3, crisp: true }); }));
    k.add(plate([[0, -0.026], [0.02, 0.004], [0, 0.03], [-0.02, 0.004]], 0.009, 0.002), GOLD, { y: m.shoulder.y - 0.012, z: m.chest.h * 1.2, shine: 0.85 });
    // A full quiver over the right shoulder.
    k.group({ x: -m.chest.w * 0.42, y: m.chest.y + 0.022, z: -m.chest.h - 0.075, rz: 0.36, rx: -0.1, s: m.unit }, () => {
      k.add(lathe([[0.028, -0.12], [0.033, -0.06], [0.039, 0.075]], 10), LEATHER);
      for (const y of [-0.1, 0.066]) k.add(lathe([[0.0345 + (y > 0 ? 0.007 : -0.002), y - 0.01], [0.035 + (y > 0 ? 0.007 : -0.002), y + 0.01]], 10, { ends: ["open", 0] }), GOLD, { shine: 0.7 });
      for (const [x, z, h] of [[-0.02, 0.008, 0.006], [0.018, 0.012, 0], [0.004, -0.016, 0.016], [-0.004, 0.02, 0.024], [0.022, -0.012, 0.012]] as const) {
        k.add(shape.cylinder(0.003, 0.003, 0.05, 4), 0xb98a52, { x, y: 0.09 + h, z });
        for (const ry of [0.4, 0.4 + HALF]) k.add(plate([[-0.013, -0.026], [0.013, -0.026], [0.013, 0.018], [0, 0.028], [-0.013, 0.018]], 0.004), h > 0.01 ? f.banner : CREAM, { x, y: 0.13 + h, z, ry });
      }
    });
  },
  left(k) {
    // The longbow: horn tips, a leather grip, gold above and below it.
    const [tip, back, nock] = [0.305, -0.09, -0.118];
    k.group({ rz: 0.42 }, () => {
      const at = (t: number): V3 => [0, t * tip, 0.014 - 0.118 * t * t + (Math.abs(t) > 0.9 ? 0.02 : 0)];
      k.add(sweep([-1, -0.86, -0.66, -0.42, -0.2, 0, 0.2, 0.42, 0.66, 0.86, 1].map((t): Ring => ({ at: at(t), w: 0.0165 - Math.abs(t) * 0.0085, h: 0.0145 - Math.abs(t) * 0.007 })), { sides: 7, ends: [0.01, 0.01] }), (_x, y) => (Math.abs(y) > tip * 0.88 ? CREAM : 0xa8683a));
      k.add(lathe([[0.02, -0.034], [0.0205, 0.034]], 8), DARK_LEATHER, { z: 0.014 });
      for (const y of [-0.042, 0.042, -0.15, 0.15]) k.add(lathe([[0.0185, y - 0.006], [0.0185, y + 0.006]], 8), GOLD, { z: at(y / tip)[2], shine: 0.8 });
      k.part("string", [0, 0, nock], () => {
        k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0035 }, { at: [0, s * tip * 0.98, back], w: 0.0035 }], { sides: 4, ends: ["open", "open"] }), 0xf4eedd)));
        k.part("arrow", [0, 0, nock], () => {
          k.add(sweep([{ at: [0, 0, nock], w: 0.0062 }, { at: [0, 0.004, 0.11], w: 0.0062 }], { sides: 5 }), CREAM);
          k.add(shape.cone(0.0175, 0.056, 4), STEEL, { y: 0.004, z: 0.134, rx: HALF, shine: 0.85 });
          for (const rz of [0, HALF]) k.add(shape.box(0.034, 0.005, 0.046), 0xc8402f, { z: nock + 0.034, rz });
        });
      });
    });
  },
};

export const titus: Finished = { gait: { ...KIT.gait, own: { walk: flowing(KIT.gait, 0.3) } }, build: (k, banner) => soldier(k, BODY, KIT, banner) };
