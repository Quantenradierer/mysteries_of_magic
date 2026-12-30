// Pip, the wind mage (docs/art/models-3d.md, F): just off the ground on a whirl of air, bare feet, everything pale and
// blown to one side: robe, hair and a long scarf in the owner's colour. No staff: the wind answers the open hands.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Pose } from "../rig";
import { elbow, lathe, type Ring, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import type { Finished } from "./finished";
import { face, type GownLook, gownSheet, openHand, person, sleeve, strand } from "./persons";
import { type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xf0d3b8;
const HAIR = 0xf3f5fa;
const ROBE = 0xd3e4f2;
const BLUE = 0x8fb6dc;
const AIR = 0xdff3ff;
const HALF = Math.PI / 2;

/** The wind blows to the figure's left and back. */
const blow = (t: number): V3 => [0.15 * t ** 1.7, 0.035 * t ** 3, -0.13 * t ** 1.6];
export const GOWN: GownLook = { wide: 1.75, deep: 1.8, fold: 0.1, bell: 0.7, cols: 11, blow: (t) => blow(t), hem: (a) => 0.03 + 0.03 * Math.cos(a), colour: (t, a) => (t > 0.94 ? GOLD : a < 0.35 ? BLUE : ROBE) };

export const BODY: Race = {
  m: person(1.17, { shoulder: { x: 0.086, y: 0.366 }, chest: { w: 0.078, h: 0.058 }, waist: { w: 0.058, h: 0.047, y: 0.256 }, head: { y: 0.474, z: 0.014, r: 0.066 }, reach: 0.18, arm: 0.88, leg: 0.95 }),
  skin: SKIN,
  cloth: { legs: ROBE, boots: SKIN, belt: BLUE },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { jaw: 0.9, brows: 0xc3cad8, tilt: 0.12, nose: 0.9, eyes: 0x3a78b8, ears: "elf", lips: 0xc98a7a });
      k.add(sweep([{ at: [0, -0.055, -0.03], w: 0.046, h: 0.034 }, { at: [0, -0.012, -0.022], w: 0.066, h: 0.052 }, { at: [0, 0.036, -0.012], w: 0.074, h: 0.066 }, { at: [0, 0.07, -0.008], w: 0.058, h: 0.062 }, { at: [0, 0.086, -0.008], w: 0.03, h: 0.034 }], { sides: 12, ends: [0.004, 0.006] }), HAIR);
      for (const [x, y] of [[-0.05, 0.04], [-0.02, 0.062], [0.016, 0.066], [0.048, 0.052]] as const) strand(k, [[x - 0.012, y + 0.012, 0.04], [x + 0.01, y - 0.004, 0.056 - Math.abs(x) * 0.3], [x + 0.034, y - 0.03, 0.04 - Math.abs(x) * 0.2]], [0.013, 0.014, 0.002], shade(HAIR, 0.97), { flat: 0.6 });
      k.add(sweep(Array.from({ length: 13 }, (_, i): Ring => { const a = ((i / 12) * 2 - 1) * 1.9; return { at: [Math.sin(a) * 0.0755, 0.036 + Math.cos(a) * 0.004, Math.cos(a) * 0.069 - 0.002], w: 0.0052 }; }), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      k.add(shape.gem(0.0115), AIR, { y: 0.044, z: 0.069, s: [0.8, 1.4, 0.6], glow: true });
      // Long hair, streaming away.
      k.part("x1", [0.02, 0.02, -0.05], () => k.soft((x, _y, z) => Math.min(1, Math.max(0, Math.hypot(x, z + 0.03) - 0.05) / 0.12), () => {
        for (let i = 0; i < 8; i++) {
          const y = 0.062 - i * 0.017;
          const r = 0.19 + ((i * 5) % 8) * 0.012;
          strand(k, [[0.01 + i * 0.004, y, -0.045], [0.07, y + 0.012, -0.095], [0.07 + r * 0.45, y - 0.004 + Math.sin(i) * 0.012, -0.12 - (i % 3) * 0.012], [0.05 + r * 0.85, y + 0.026 + Math.cos(i * 1.7) * 0.014, -0.16], [0.04 + r * 1.08, y + 0.016 + Math.sin(i * 2.1) * 0.02, -0.2]], [0.022, 0.024, 0.02, 0.013, 0.002], i % 2 ? HAIR : shade(HAIR, 0.92), { flat: 0.55, side: [0, 1, 0] });
        }
      }));
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    k.add(sweep([{ at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.02, 0], w: waist.w * 0.99, h: waist.h }, { at: [0, chest.y, 0.004], w: chest.w, h: chest.h }, { at: [0, shoulder.y, 0], w: chest.w * 0.93, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.034 * u, 0], w: 0.036 * u, h: 0.034 * u }], { sides: 14, ends: ["open", "open"], square: 2.2 }), ROBE);
    for (const s of [1, -1]) k.add(sheet((s > 0 ? [[[0.004, waist.y + 0.02, 0.062], [0.074, shoulder.y + 0.012, 0.034]], [[0.032, waist.y + 0.02, 0.06], [0.094, shoulder.y + 0.004, 0.028]]] : [[[-0.032, waist.y + 0.02, 0.06], [-0.094, shoulder.y + 0.004, 0.028]], [[-0.004, waist.y + 0.02, 0.062], [-0.074, shoulder.y + 0.012, 0.034]]]).reverse() as unknown as V3[][], 0.012), BLUE);
    k.add(lathe([[1.04, -0.02], [1.08, 0], [1.04, 0.02]], 14, { ends: ["open", "open"] }), BLUE, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.06] });
    k.add(shape.ball(0.019, 8), GOLD, { y: waist.y, z: waist.h * 1.1, s: [1, 1, 0.5], shine: 0.85 });
    // The whole robe hangs in the wind, not on the legs.
    k.part("x3", [0, waist.y, 0], () => k.soft((_x, y) => Math.max(0, (waist.y - y) / 0.2), () => { gownSheet(k, m, 1, GOWN); gownSheet(k, m, -1, GOWN); }));
  },
  hand(k, m, at, from) {
    const side = at[0] > 0 ? 1 : -1;
    sleeve(k, m, at, from, ROBE, BLUE, { wide: 0.066, drop: 0.09, to: 0.76 });
    openHand(k, SKIN, 0.027 * m.unit, at, side, 0.5);
  },
  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    k.add(sweep([{ at: [x, y, z], w: 0.019 * m.leg }, { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2], w: 0.028 * m.leg }, { at: knee, w: 0.028 * m.leg }], { sides: 7, ends: ["open", 0.01] }), SKIN);
    // Bare feet, the toes pointing down.
    k.group({ x, y: y - 0.004, z, rx: 0.75 }, () => k.add(sweep([{ at: [0, 0, -0.024], w: 0.016, h: 0.018 }, { at: [0, -0.003, 0.008], w: 0.021, h: 0.02 }, { at: [0, -0.012, 0.048], w: 0.024, h: 0.012 }, { at: [0, -0.012, 0.07], w: 0.015, h: 0.007 }], { sides: 7, ends: [0.008, 0.006] }), SKIN));
    k.add(lathe([[0.022, -0.005], [0.024, 0], [0.022, 0.005]], 8, { ends: ["open", "open"] }), GOLD, { x, y: y + 0.016, z, shine: 0.85 });
  },
};

/** A ribbon of air that winds upwards. */
function whirl(k: Kit, from: number, r0: number, r1: number, y0: number, y1: number, turns: number, w: number): void {
  const n = 22;
  const row = (v: number): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n; const a = from + t * turns * TAU; const r = r0 + (r1 - r0) * t; const thick = w * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.6; return [Math.cos(a) * (r + v * 0.004), y0 + (y1 - y0) * t + v * thick, Math.sin(a) * (r + v * 0.004)]; });
  k.add(sheet([row(1), row(-1)], 0.002), AIR, { glow: true });
}

const sway = (a: number, k: number): Pose => ({
  body: { y: Math.sin(a) * 0.014 * k },
  x1: { ry: Math.sin(a * 2 - 0.6) * 0.12 * k, rz: Math.sin(a * 2 + 0.5) * 0.1 * k },
  x2: { ry: Math.sin(a * 2 - 0.9) * 0.14 * k, rz: Math.sin(a * 2 + 0.2) * 0.12 * k },
  x3: { rz: Math.sin(a * 2 - 0.3) * 0.07 * k, rx: Math.cos(a * 2) * 0.05 * k },
});
/** Whole turns, counted so that it ends as it began. */
const spin = (t: number, turns: number): number => (t * turns - Math.round(t * turns)) * TAU;

const walk = (at: number, cells: number, offset: number): Pose => {
  const k = envelope(at, cells, 0.3);
  const base = sway((at * 0.5 + offset * 0.2) * TAU, k);
  return { ...base, body: { y: base.body!.y! + 0.015 * k, rx: 0.2 * k }, x1: { ...base.x1, rx: 0.2 * k }, x3: { ...base.x3, rx: base.x3!.rx! + 0.3 * k }, legL: { rx: 0.35 * k }, legR: { rx: 0.5 * k }, shinR: { rx: 0.3 * k }, armL: { rx: 0.25 * k }, armR: { rx: 0.25 * k }, head: { rx: -0.14 * k }, x4: { ry: spin(at / cells, Math.max(1, Math.round(cells * 1.2))), rx: -0.2 * k } };
};
const idle = (p: number): Pose => ({ ...sway(p * TAU, envelope(p, 1, 0.2)), x4: { ry: spin(p, 2) }, head: { ry: Math.sin(p * TAU) * 0.3 * envelope(p, 1, 0.25) } });
/** Both arms gather the air on high, then push it away. */
const shoot = (p: number): Pose => {
  const arms = curve(p, [[0, 0], [LOOSE * 0.75, -1.05], [LOOSE + 0.04, -0.15], [0.64, -0.12], [1, 0]]);
  const close = curve(p, [[0, 0], [LOOSE * 0.75, 0.1], [LOOSE + 0.04, 0.75], [0.64, 0.7], [1, 0]]);
  const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.18], [LOOSE + 0.04, 0.24], [0.64, 0.2], [1, 0]]);
  const wind = envelope(p, 1, 0.2);
  const base = sway(p * TAU * 1.5, wind);
  return { ...base, body: { rx: lean, y: curve(p, [[0, 0], [LOOSE * 0.8, 0.06], [0.64, 0.02], [1, 0]]) }, head: { rx: -lean * 0.7 }, armR: { rx: arms, ry: close }, armL: { rx: arms, ry: -close }, x3: { ...base.x3, rx: base.x3!.rx! - lean * 0.7 }, x4: { ry: spin(p, 3), rx: -lean }, spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 2.1], [LOOSE + 0.03, 0.3], [0.66, 0.3], [1, 1]]) } };
};
/** A blow of wind with the flat of the hand. */
const strike = (p: number): Pose => {
  const arm = curve(p, [[0, 0], [0.34, -0.7], [0.56, 0.1], [0.7, 0.1], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.34, -0.7], [0.56, 0.75], [0.7, 0.65], [1, 0]]);
  const base = sway(p * TAU, envelope(p, 1, 0.2));
  return { ...base, body: { rx: curve(p, [[0, 0], [0.34, -0.12], [0.56, 0.26], [0.7, 0.22], [1, 0]]), z: curve(p, [[0, 0], [0.56, 0.07], [1, 0]]) }, chest: { ry: turn }, head: { ry: -turn * 0.7 }, armR: { rx: arm, ry: curve(p, [[0, 0], [0.34, -0.3], [0.56, 0.7], [0.7, 0.6], [1, 0]]) }, x4: { ry: spin(p, 2) } };
};

export const KIT: EquipmentSet = {
  gait: { walk: "hover", strike: "slash", shoot: "cast", own: { walk, idle, shoot, strike } },
  stance: { twist: -0.12, handR: [-0.66, 0.02, 0.52], handL: [0.72, -0.34, 0.4], elbowR: [-0.5, -1, -0.2], elbowL: [0.5, -1, -0.4], feet: { left: 0.012, right: -0.035 } },
  dress: () => ({ sleeve: ROBE, cuff: ROBE }),
  covers: "none",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    const y = m.shoulder.y + 0.022 * u;
    k.add(sweep(Array.from({ length: 15 }, (_, i): Ring => { const a = (i / 14) * TAU; return { at: [Math.sin(a) * 0.064 * u, y - Math.cos(a) * 0.014, Math.cos(a) * 0.056 * u], w: 0.022 * u, h: 0.018 * u }; }), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), banner);
    // Two broad ends of the scarf, high in the wind.
    k.part("x2", [0.02, y, -0.05], () => k.soft((x) => Math.max(0, x - 0.02) / 0.16, () => {
      for (const [long, up, back, phase] of [[0.36, 0.05, -0.13, 0], [0.31, -0.05, -0.16, 1.6]] as const) {
        const at = (t: number, v: number): V3 => [0.012 + t * long, y + up * t * 1.4 + Math.sin(t * 7 + phase) * 0.026 * t ** 0.5 + v * (0.022 + 0.034 * t ** 0.7), -0.05 + back * t + Math.cos(t * 7 + phase) * 0.018 * t + v * 0.006];
        k.add(sheet([1, 0, -1].map((v) => [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.93, v === 0 ? 0.94 : 1].map((t) => at(t, v))), 0.006), (x) => (x > long * 0.9 ? GOLD : banner), { crisp: true });
      }
    }));
    k.add(lathe([[0.018, 0], [0.015, 0.01], [0.004, 0.014]], 9, { ends: ["open", 0.002] }), GOLD, { y: y - 0.016, z: 0.082, rx: HALF, shine: 0.85 });
  },
  leg(k, { m }, side) {
    // Knee breeches show where the wind lifts the robe.
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const { mid } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, side > 0 ? 0.012 : -0.035], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.add(sweep([{ at: hip, w: 0.034 * m.leg }, { at: mid, w: 0.036 * m.leg }], { sides: 8, ends: ["open", 0.004] }), shade(ROBE, 0.9));
  },
  weapon(k) {
    // A small whirl of light over the right hand.
    k.part("spark", [0, 0.07, 0.012], () => k.group({ y: 0.07, z: 0.012 }, () => {
      k.add(shape.rock(0.027, 1), 0xb4e6ff, { glow: true });
      k.group({ y: -0.03, s: 0.9 }, () => whirl(k, 0, 0.03, 0.058, 0, 0.06, 1.4, 0.008));
    }));
  },
};

export const pip: Finished = {
  gait: KIT.gait,
  build(k, banner) {
    k.group({ y: 0.062 }, () => soldier(k, BODY, KIT, banner));
    // The air under the feet.
    k.part("x4", [0, 0.02, 0], () => { for (const i of [0, 1, 2]) whirl(k, (i / 3) * TAU, 0.065, 0.17 + i * 0.012, 0.014, 0.075 + i * 0.016, 0.85, 0.0095); });
  },
};
