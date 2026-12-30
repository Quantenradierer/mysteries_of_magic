// Ren, the war monk (docs/art/models-3d.md, F): bald, broad and barefoot, one shoulder bare, big wooden prayer beads, a
// straw hat on his back. He fights with fists and feet: a strike of his own.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { lathe, type Ring, sheet, sweep, type V3 } from "../shapes";
import { bareFoot, inHead, mix } from "./body";
import type { Finished } from "./finished";
import { face, hoop, person, strand } from "./persons";
import { both, CREAM, type EquipmentSet, type Fit, GOLD, type Race, shade, soldier } from "./soldier";

const SKIN = 0xd79c6c;
const HAIR = 0x3d322e;
const TROUSERS = 0x6b6470;
const BEAD = 0xa05a30;
const HALF = Math.PI / 2;

const BODY: Race = {
  m: person(1.17, { hip: { x: 0.052 }, shoulder: { x: 0.112, y: 0.368 }, reach: 0.182, arm: 1.32, leg: 1.2, chest: { w: 0.104, h: 0.074, y: 0.328 }, waist: { w: 0.077, h: 0.06 }, head: { y: 0.47, z: 0.018, r: 0.068 } }),
  skin: SKIN,
  cloth: { legs: TROUSERS, boots: CREAM, belt: GOLD },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { bald: true, jaw: 1.35, brows: HAIR, tilt: -0.22, thick: 1.5, nose: 1.15, lips: 0x9a5a44 });
      // Large ears with gold rings, three marks on the brow, a long thin moustache and beard.
      both((s) => {
        k.add(shape.ball(0.02, 8), shade(SKIN, 0.94), { x: s * 0.069, y: -0.01, z: -0.002, s: [0.5, 1.3, 0.8] });
        hoop(k, 0.0115, 0.0042, GOLD, { x: s * 0.073, y: -0.042, z: 0.002, ry: HALF }, 8);
        strand(k, [[s * 0.004, -0.034, 0.07], [s * 0.03, -0.042, 0.069], [s * 0.046, -0.078, 0.066], [s * 0.05, -0.128, 0.07]], [0.0065, 0.008, 0.006, 0.0015], HAIR, { flat: 0.9, side: [0, 1, 0] });
      });
      strand(k, [[0, -0.066, 0.052], [0, -0.095, 0.07], [0, -0.14, 0.074], [0, -0.178, 0.07]], [0.014, 0.0135, 0.008, 0.0015], HAIR, { flat: 0.8 });
      for (const x of [-0.016, 0, 0.016]) k.add(shape.ball(0.0052, 6), GOLD, { x, y: 0.05 + (x ? 0 : 0.003), z: 0.0575, s: [1, 1, 0.6], shine: 0.7 });
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    k.add(sweep([{ at: [0, waist.y - 0.03, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.03, 0], w: waist.w * 0.98, h: waist.h }, { at: [0, chest.y, 0.003], w: chest.w * 0.98, h: chest.h }, { at: [0, chest.y + 0.03, 0.002], w: chest.w, h: chest.h * 0.98 }, { at: [0, shoulder.y + 0.012, 0], w: chest.w * 0.9, h: chest.h * 0.78 }, { at: [0, shoulder.y + 0.046 * u, 0], w: 0.042 * u, h: 0.042 * u }], { sides: 16, ends: ["open", "open"], square: 2.3 }), SKIN);
    // The muscles of the breast.
    both((s) => k.add(shape.ball(0.05, 10), SKIN, { x: s * 0.046, y: chest.y + 0.014, z: chest.h * 0.72, s: [1, 0.72, 0.62] }));
  },
  hand(k, m, at, from) {
    // Cloth wound round the forearm, and a big bare fist with knuckles.
    const wrap: Ring[] = [];
    for (let i = 0; i < 6; i++) wrap.push({ at: mix(from, at, 0.32 + i * 0.09), w: (i % 2 ? 0.0345 : 0.037) * m.arm * (1 - i * 0.03) });
    k.add(sweep(wrap, { sides: 9, ends: ["open", "open"] }), CREAM);
    const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
    k.group({ x: at[0], y: at[1], z: at[2], ry: Math.atan2(way[0], way[2]), s: m.unit * 0.036 }, () => k.group({ rx: -Math.asin(way[1] / Math.hypot(...way)) }, () => {
      k.add(sweep([{ at: [0, 0, -0.75], w: 0.68, h: 0.7 }, { at: [0, 0, 0], w: 1, h: 0.92 }, { at: [0, 0, 0.62], w: 0.95, h: 0.88 }], { sides: 9, ends: [0.2, 0.22], square: 2.8 }), SKIN);
      for (let i = 0; i < 4; i++) k.add(shape.ball(0.27, 6), shade(SKIN, 0.93), { x: (i - 1.5) * 0.45, y: 0.25, z: 0.78, s: [0.9, 1.5, 0.7] });
    }));
  },
  foot(k, m, ankle, knee) {
    bareFoot(k, m, ankle, knee, SKIN, { wide: 1.25, long: 1.25 });
    const [x, y, z] = ankle;
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => { for (let i = 0; i < 4; i++) k.add(shape.ball(i === 0 ? 0.0155 : 0.0125, 5), shade(SKIN, 1.06), { x: -Math.sign(x) * (0.03 - i * 0.021), y: 0.012, z: 0.092 - i * 0.004, s: [0.85, 0.85, 1.2] }); });
    const wrap: Ring[] = [];
    for (let i = 0; i < 7; i++) wrap.push({ at: mix(ankle, knee, 0.02 + i * 0.12), w: (i % 2 ? 0.0335 : 0.036) * m.leg * (1 + i * 0.03) });
    k.add(sweep(wrap, { sides: 9, ends: ["open", "open"] }), CREAM);
  },
};

/** Beads on a cord round the neck, down to the breast. */
function beads(k: Kit, { m }: Fit): void {
  const n = 15;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a);
    const big = i === 0;
    const front = Math.max(0, c);
    k.add(shape.ball(big ? 0.024 : 0.0195, big ? 9 : 6), big ? GOLD : i % 4 === 0 ? 0xd9843c : BEAD, { x: Math.sin(a) * 0.086, y: m.shoulder.y + 0.026 - front ** 1.5 * 0.105, z: c > 0 ? 0.036 + c ** 0.6 * (m.chest.h * 0.82) : c * 0.066 + 0.02, shine: big ? 0.85 : 0.35 });
  }
  strand(k, [[0, m.shoulder.y - 0.095, m.chest.h * 1.35], [0, m.shoulder.y - 0.12, m.chest.h * 1.42], [0, m.shoulder.y - 0.158, m.chest.h * 1.36]], [0.006, 0.013, 0.011], 0xc8402f, { flat: 0.8 });
}

const strike = (p: number): Pose => {
  // A quick left fist, then he leans back into a high kick.
  const jab = curve(p, [[0, 0], [0.12, 0.35], [0.24, -0.5], [0.36, 0], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.22, 0.14], [0.52, -0.42], [0.64, -0.4], [0.9, 0], [1, 0]]);
  const thigh = curve(p, [[0, 0], [0.22, 0.35], [0.54, -2], [0.64, -1.95], [0.9, 0], [1, 0]]);
  const shin = curve(p, [[0, 0], [0.22, 0.3], [0.38, 1.3], [0.55, 0], [0.64, 0.05], [0.76, 0.6], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.22, -0.4], [0.52, 0.5], [0.66, 0.45], [1, 0]]);
  const hop = curve(p, [[0, 0], [0.35, 0], [0.54, 0.05], [0.72, 0], [1, 0]]);
  return {
    body: { rx: lean, y: hop, z: curve(p, [[0, 0], [0.54, 0.09], [0.66, 0.08], [1, 0]]) },
    chest: { ry: turn, rx: -lean * 0.3 },
    head: { ry: -turn * 0.8, rx: -lean * 0.4 },
    legR: { rx: thigh - lean * 0.5 },
    shinR: { rx: shin },
    legL: { rx: -lean },
    armL: { rx: jab + curve(p, [[0, 0], [0.4, 0], [0.55, 0.55], [0.66, 0.5], [1, 0]]) },
    foreL: { rx: curve(p, [[0, 0], [0.12, -0.3], [0.24, 0.25], [0.36, 0], [1, 0]]) },
    armR: { rx: curve(p, [[0, 0], [0.4, -0.1], [0.55, 0.6], [0.66, 0.55], [1, 0]]) },
    tail: { rx: curve(p, [[0, 0], [0.54, 0.35], [1, 0]]) },
  };
};
/** Fists down, a breath and a short bow. */
const idle = (p: number): Pose => {
  const bow = curve(p, [[0, 0], [0.4, 1], [0.6, 1], [1, 0]]);
  return { chest: { rx: bow * 0.32 }, head: { rx: bow * 0.2 }, armL: { rx: -bow * 0.28, ry: -bow * 0.25 }, armR: { rx: -bow * 0.28, ry: bow * 0.4 } };
};

const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "slash", own: { strike, idle } },
  stance: { twist: -0.42, handR: [-0.3, -0.62, 0.42], handL: [0.42, -0.05, 0.8], elbowR: [-1, -0.7, -0.2], elbowL: [0.9, -0.8, 0], feet: { left: 0.085, right: -0.075 } },
  dress: (_banner, skin) => ({ sleeve: skin, cuff: skin }),
  covers: "none",
  chest(k, f) {
    const { m, banner } = f;
    // The robe: a broad band of cloth from the left shoulder to the right hip, before and behind.
    const [w, h, sy] = [m.chest.w, m.chest.h, m.shoulder.y];
    const band = (front: 1 | -1): void => {
      const row = (v: number): V3[] => [0, 0.14, 0.34, 0.56, 0.78, 1].map((t): V3 => {
        const x = 0.106 + v * 0.036 - t * (0.2 + v * 0.036);
        const y = sy + 0.04 * (1 - Math.abs(v) * 0.4) - t ** 1.35 * (sy - m.waist.y + 0.045) + v * 0.028 * (t > 0 ? 1 : 0.2) - (v < 0 ? t * 0.02 : 0);
        const side = Math.sqrt(Math.max(0.05, 1 - (Math.abs(x) / (w * 1.22)) ** 2.4));
        return [x, y, front * (t === 0 ? 0.004 : side * h * 1.14 + (front > 0 ? 0.014 * Math.sin(t * Math.PI) : 0.004))];
      });
      const rows = [1, 0.8, 0.3, -0.3, -0.8, -1].map(row);
      if (front > 0) rows.forEach((r) => r.reverse());
      k.add(sheet(rows, 0.008), (_x, _y, _z) => banner);
      for (const v of [1, -1]) k.add(sweep(row(v).slice(0, front > 0 ? 6 : 5).map((at): Ring => ({ at, w: 0.0065 })), { sides: 5, ends: [0.003, 0.003], side: [0, 0, 1] }), GOLD, { shine: 0.6 });
    };
    band(1);
    band(-1);
    beads(k, f);
    // The straw hat hangs behind the shoulders.
    k.group({ x: -0.012, y: m.chest.y + 0.028, z: -h * 1.16, rx: -HALF - 0.12 }, () => {
      k.add(lathe([[0.125, 0], [0.118, 0.012], [0.06, 0.042], [0.006, 0.072]], 16, { ends: [-0.02, 0.003] }), (_x, y) => (y < 0.014 ? 0xb98d45 : 0xe2c078), { crisp: true });
      k.add(lathe([[0.071, 0.037], [0.063, 0.043]], 16, { ends: ["open", "open"] }), banner);
    });
  },
  leg(k, f, side) {
    const { m, banner } = f;
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const fwd = side > 0 ? 0.085 : -0.075;
    const knee: V3 = [side * m.hip.x * 1.2, m.hip.y - m.thigh * 0.95, fwd * 0.52 + 0.012];
    // Wide trousers, gathered under the knee.
    k.add(sweep([{ at: [hip[0] * 0.95, hip[1] + 0.02, 0], w: 0.05 * m.leg }, { at: mix(hip, knee, 0.5), w: 0.058 * m.leg }, { at: mix(hip, knee, 0.95), w: 0.06 * m.leg }, { at: [knee[0], knee[1] - 0.018, knee[2]], w: 0.036 * m.leg }], { sides: 11, ends: [0.01, 0.004] }), TROUSERS);
    // The skirt of the robe, open at the sides.
    const { waist } = m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.8, () => {
      for (const front of [1, -1]) {
        const rows = [1, 0.9, 0.5, 0].map((t) => [0, 0.3, 0.62, 0.92].map((a, i): V3 => [side * waist.w * a * (1.06 + t * 0.28), waist.y - t * 0.135 * m.unit * (1 - a * 0.18), front * (waist.h * Math.sqrt(1 - a ** 2.6 * 0.8) * (1.06 + t * 0.62) + (i % 2 ? 0.007 : -0.002) * t + 0.004)]));
        k.add(sheet(side * front > 0 ? rows : rows.map((r) => r.reverse()), 0.006), (_x, y) => (y < waist.y - 0.108 * m.unit ? GOLD : banner), { crisp: true });
      }
    });
    if (side < 0) return;
    k.soft(() => 0, () => k.add(lathe([[1.04, -0.022], [1.1, 0], [1.04, 0.022]], 16, { square: 2.3, ends: ["open", "open"] }), 0xc8402f, { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.1] }));
    // The knot of the sash and its ends.
    k.soft(() => 0.4, () => {
      k.add(shape.ball(0.02, 8), 0xc8402f, { x: 0.05, y: waist.y, z: waist.h * 1.05 });
      for (const [x, l] of [[0.044, 0.13], [0.07, 0.105]] as const) strand(k, [[0.05, waist.y, waist.h * 1.08], [x, waist.y - l * 0.5, waist.h * 1.5], [x + 0.006, waist.y - l, waist.h * 1.62]], [0.012, 0.0165, 0.018], 0xc8402f, { flat: 0.25 });
    });
  },
};

export const ren: Finished = { gait: KIT.gait, build: (k, banner) => soldier(k, BODY, KIT, banner) };
