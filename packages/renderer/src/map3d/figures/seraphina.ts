// Seraphina, the priestess (docs/art/models-3d.md, F): a white robe with a train and gold bands, a long veil, black hair under a
// tall sun diadem, and a staff taller than herself whose gold crescent holds a light.
import { type Kit, shape } from "../kit";
import { envelope } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { CREST } from "./hero-form";
import { cloak, face, flowing, gown, hand, hoop, lock, measures, openHand, shoulderCape } from "./heroes-17";
import { inHead } from "./body";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xc98f63;
const HAIR = 0x4a3a3c;
const WHITE = 0xf6f0e2;
const LIGHT = 0xfff0b0;

export const WOMAN: Race = {
  m: measures({ unit: 1.2, legs: 1.12, wide: 0.86, waist: 0.8, deep: 0.92, head: 1.02, arm: 0.82, leg: 0.85 }),
  skin: SKIN,
  cloth: { legs: WHITE, boots: 0xd9b25a, belt: GOLD },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: 0x5a3a20, brow: shade(HAIR, 0.8), tilt: -0.05, jaw: 0.8, nose: 0.75, soft: true, ears: false, neck: 0.026 });
      // Parted hair that frames the face and falls over both shoulders.
      k.add(sweep([{ at: [0, -0.03, -0.022], w: 0.068, h: 0.05 }, { at: [0, 0.03, -0.012], w: 0.074, h: 0.069 }, { at: [0, 0.066, -0.002], w: 0.06, h: 0.064 }, { at: [0, 0.084, -0.002], w: 0.026, h: 0.03 }], { sides: 12, ends: ["open", 0.004] }), HAIR);
      both((s) => {
        lock(k, [[s * 0.004, 0.072, 0.05], [s * 0.044, 0.044, 0.056], [s * 0.066, 0.0, 0.036], [s * 0.064, -0.05, 0.026]], 0.019, shade(HAIR, 1.1), { side: [0, 0, 1] });
        lock(k, [[s * 0.064, -0.01, 0.02], [s * 0.07, -0.07, 0.03], [s * 0.06, -0.12, 0.058], [s * 0.054, -0.16, 0.066]], 0.018, HAIR);
      });
      // The veil: over the crown and open in front; below the shoulders the mantle takes over.
      const row = (y: number, w: number, d: number, open: number, z: number): V3[] => Array.from({ length: 13 }, (_, i): V3 => { const a = open + (i / 12) * (Math.PI * 2 - open * 2); const r = y < 0 && i % 2 ? 0.93 : 1; return [Math.sin(a) * w * r, y - (y < -0.15 ? Math.cos(a) * 0.012 : 0), z + Math.cos(a) * d * r]; });
      k.add(sheet([row(-0.2, 0.142, 0.092, 1.9, -0.05), row(-0.175, 0.14, 0.09, 1.9, -0.047), row(-0.095, 0.114, 0.08, 1.72, -0.036), row(-0.03, 0.084, 0.071, 1.42, -0.016), row(0.03, 0.082, 0.078, 1.05, -0.008), row(0.072, 0.064, 0.066, 0.7, -0.008), row(0.094, 0.03, 0.032, 0.5, -0.01), row(0.1, 0.002, 0.002, 0.5, -0.01)], 0.004), (_x, y) => (y < -0.17 ? GOLD : 0xfffaf0), { crisp: true });
      // A circlet with a sun over the brow.
      k.add(lathe([[0.081, 0.032], [0.084, 0.039], [0.081, 0.047]], 16, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.8 });
      k.group({ y: 0.046, z: 0.074, rx: -0.1 }, () => {
        k.add(plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos((i / 8) * Math.PI) * 0.046, Math.sin((i / 8) * Math.PI) * 0.042 - 0.006]), 0.008, 0.002), GOLD, { shine: 0.8 });
        for (let i = -3; i <= 3; i++) k.group({ rz: -i * 0.45 }, () => k.add(plate([[-0.0085, 0.034], [0.0085, 0.034], [0, i % 2 ? 0.074 : 0.108 - Math.abs(i) * 0.008]], 0.006, 0.0015), GOLD, { shine: 0.85 }));
        k.add(shape.rock(0.0135, 1), LIGHT, { y: 0.012, z: 0.008, glow: true });
      });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    k.add(sweep([{ at: [0, w.y - 0.03, 0], w: w.w * 1.1, h: w.h * 1.1 }, { at: [0, w.y, 0], w: w.w, h: w.h }, { at: [0, c.y - 0.012, 0.004], w: c.w * 0.92, h: c.h * 1.02 }, { at: [0, c.y + 0.014, 0.008], w: c.w * 0.98, h: c.h * 1.14 }, { at: [0, s.y + 0.002, 0], w: c.w * 0.96, h: c.h * 0.86 }, { at: [0, s.y + 0.03 * u, 0], w: 0.034 * u, h: 0.032 * u }], { sides: 14, ends: ["open", "open"], square: 2.15 }), dress.tunic);
    k.add(sweep([{ at: [0, w.y - 0.018, 0], w: w.w * 1.1, h: w.h * 1.12 }, { at: [0, w.y - 0.002, 0], w: w.w * 1.08, h: w.h * 1.1 }, { at: [0, w.y + 0.026, 0], w: w.w * 1.2, h: w.h * 1.24 }], { sides: 14, ends: ["open", 0], square: 2.15 }), GOLD, { shine: 0.6 });
    k.add(shape.rock(0.014, 1), 0xbfeccb, { y: w.y + 0.004, z: w.h * 1.14, s: [1, 1.2, 0.6], shine: 0.7 });
  },
  hand: (k, m, at, from) => (at[0] < 0 ? hand(k, 0.027 * m.unit, at, SKIN) : openHand(k, 0.02 * m.unit, at, [(at[0] - from[0]) * 4, 0.75, 0.45], SKIN, { thumb: -1 })),
  foot(k, m, [x, y, z]) {
    k.add(sweep([{ at: [x, y - 0.03, z - 0.02], w: 0.022, h: 0.018 }, { at: [x, y - 0.03, z + 0.03], w: 0.028, h: 0.018 }, { at: [x * 1.05, y - 0.036, z + 0.075], w: 0.012, h: 0.011 }], { sides: 7, ends: [0.006, 0.008] }), GOLD, { shine: 0.4 });
  },
};

export const GAIT = flowing({ walk: "march", strike: "chop", shoot: "cast", stride: 0.5 }, { idle: (p) => ({ spark: { s: 1 + envelope(p, 1, 0.45) * 0.4 }, armL: { rx: -envelope(p, 1, 0.4) * 0.35 } }) });
export const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.1, handR: [-0.42, -0.34, 0.6], handL: [0.62, -0.16, 0.5], elbowR: [-0.8, -0.6, -0.5], elbowL: [0.5, -1, -0.3], feet: { left: 0.035, right: -0.02 } },
  dress: () => ({ tunic: WHITE, sleeve: WHITE, cuff: WHITE }),
  covers: "none",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    // A mantle down to the ground with the sun of her order on it (`x1`), over a train of white.
    cloak(k, m, { colour: banner, trim: GOLD, edge: 0.06, lining: 0xe6c98a, end: 0.05, top: 0.105, hem: 0.185, back: 0.13, depth: 0.017, wrap: 0.04, crest: { outline: CREST.sun, colour: GOLD, at: 0.5, size: 0.066 } });
    // A small cape in the owner's colour, edged with gold, and the ends of her stole.
    shoulderCape(k, m, (_x, y) => (y < m.shoulder.y - 0.034 * m.unit ? GOLD : banner), [[1.4, -0.044], [1.39, -0.032], [1.24, 0.004], [0.9, 0.026], [0.42, 0.044]]);
    k.add(shape.ball(0.015, 8), GOLD, { y: m.shoulder.y - 0.006, z: m.chest.h * 1.34, s: [1, 1, 0.6], shine: 0.8 });
  },
  leg(k, f, side) {
    gown(k, f, side, { colour: WHITE, trim: GOLD, front: f.banner, frontWide: 0.03, wide: 2.15, deep: 2.15, train: 0.075, band: true });
  },
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(lathe([[0.012, foot], [0.0115, 0.2], [0.0105, 0.44]], 8), 0xf0e2c0, { shine: 0.2 });
    for (const y of [foot + 0.01, -0.045, 0.05, 0.25]) k.add(lathe([[0.0135, y - 0.008], [0.0175, y], [0.0135, y + 0.008]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    k.group({ y: 0.44 }, () => {
      k.add(lathe([[0.0115, -0.03], [0.024, -0.004], [0.012, 0.012]], 8), GOLD, { shine: 0.8 });
      // Two horns of a crescent rise round the light; a small cross stands over it.
      both((s) => k.add(sweep(Array.from({ length: 8 }, (_, i) => { const a = -Math.PI / 2 + s * i * 0.37; return { at: [Math.cos(a) * 0.07, 0.078 + Math.sin(a) * 0.07, 0] as V3, w: 0.0165 - i * 0.002, h: 0.012 - i * 0.0013 }; }), { sides: 6, ends: ["open", 0.004], side: [0, 0, 1] }), GOLD, { shine: 0.85 }));
      for (let i = 0; i < 5; i++) k.group({ y: 0.078, rz: (i - 2) * 0.62 }, () => k.add(shape.cone(0.0075, i === 2 ? 0.07 : 0.042, 4), GOLD, { y: i === 2 ? 0.1 : 0.088, shine: 0.8 }));
      k.part("spark", [0, 0.078, 0], () => {
        k.add(shape.rock(0.033, 1), LIGHT, { y: 0.078, glow: true });
        k.add(hoop(0.046, 0.0028, 14), 0xffe08a, { y: 0.078, glow: true });
      });
    });
  },
};

export const seraphina = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, WOMAN, KIT, banner) };
