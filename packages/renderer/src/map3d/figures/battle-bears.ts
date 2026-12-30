// Battle Bears (docs/art/models-3d.md, E): brown bears without armour, known by the hump over the shoulders and the pale muzzle.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { about, blend, grain, prowl, smooth } from "./nature";
import { lock, pelt, spot, tone } from "./pelt";
import { both, shade } from "./soldier";

const FUR = 0xac6e3c;
const DARK = 0x744628;
/** The tips of the long hair over hump and back. */
const GRIZZLE = 0xe2b479;
const MUZZLE = 0xd9b07c;
const CLAW = 0xf2e8d0;
const coat = (_x: number, y: number, _z: number, n: { y: number }): number => blend(blend(FUR, DARK, (0.36 - y) * 4), 0xc98a52, (n.y - 0.35) * 0.9);

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.33;
  const step = (front ? 0.03 : -0.02) * s;
  const top: V3 = [s * 0.125, front ? 0.42 : 0.38, z];
  const knee: V3 = [s * 0.15, 0.19, z + (front ? -0.015 : 0.03) + step * 0.5];
  const paw: V3 = [s * 0.155, 0.05, z + (front ? 0.01 : -0.01) + step];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep([{ at: [s * 0.112, top[1] + 0.09, z], w: 0.045, h: 0.085 }, { at: [s * 0.137, top[1] - 0.01, z], w: 0.088, h: front ? 0.118 : 0.142 }, { at: [s * 0.146, top[1] - 0.12, (z + knee[2]) / 2], w: 0.082, h: front ? 0.09 : 0.112 }, { at: knee, w: 0.066, h: 0.072 }], { sides: 10, ends: [0.02, 0.02] }), coat);
    // Long hair hangs off the back of the shank.
    for (const [y, dz] of [[top[1] - 0.08, front ? -0.09 : -0.115], [top[1] - 0.15, front ? -0.078 : -0.09]] as const) for (const x of [-0.035, 0.025]) lock(k, { at: [s * 0.142 + x, y, (z + knee[2]) / 2 + dz], out: [x * 6, 0, -1] }, { long: 0.1, w: 0.032, flow: [0, -1, -0.15], lift: 0.2, ridge: 0.2, flat: true, colour: DARK, tip: FUR });
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.066, h: 0.072 }, { at: between3(knee, paw), w: 0.064, h: 0.068 }, { at: [paw[0], 0.04, paw[2] + 0.005], w: 0.071, h: 0.076 }], { sides: 10, ends: [0.01, 0.012] }), (_x, y) => tone(DARK, FUR, (y - 0.12) * 5));
      // Toes.
      for (const i of [-1.5, -0.5, 0.5, 1.5]) k.add(shape.rock(0.023), DARK, { x: paw[0] + i * 0.033, y: 0.03, z: paw[2] + 0.1 - Math.abs(i) * 0.008, s: [0.85, 0.9, 1.2] });
      k.add(sweep([{ at: [paw[0], 0.036, paw[2] - 0.02], w: 0.07, h: 0.036 }, { at: [paw[0], 0.036, paw[2] + 0.07], w: 0.074, h: 0.034 }, { at: [paw[0], 0.028, paw[2] + 0.1], w: 0.055, h: 0.022 }], { sides: 8, ends: [0.01, 0.012] }), DARK);
      for (const i of [-1.5, -0.5, 0.5, 1.5]) k.add(shape.cone(0.011, 0.055, 4), CLAW, { x: paw[0] + i * 0.03, y: 0.022, z: paw[2] + 0.128 - Math.abs(i) * 0.008, rx: Math.PI / 2 + 0.25, shine: 0.2 });
    });
  });
}
const between3 = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

function head(k: Kit): void {
  k.part("head", [0, 0.5, 0.3], () => k.group({ y: 0.49, z: 0.37, rx: 0.1, s: 1.12 }, () => {
    k.add(sweep([{ at: [0, 0.01, -0.09], w: 0.1, h: 0.1 }, { at: [0, 0.018, -0.03], w: 0.128, h: 0.115 }, { at: [0, 0.012, 0.03], w: 0.115, h: 0.1 }, { at: [0, -0.004, 0.075], w: 0.075, h: 0.066 }], { sides: 12, ends: [0.02, 0.01] }), coat);
    k.add(sweep([{ at: [0, -0.012, 0.055], w: 0.07, h: 0.056 }, { at: [0, -0.014, 0.11], w: 0.057, h: 0.043 }, { at: [0, -0.012, 0.15], w: 0.045, h: 0.034 }], { sides: 10, ends: ["open", 0.012], square: 2.4 }), MUZZLE);
    k.add(shape.ball(0.026, 7), 0x2c2220, { y: 0.014, z: 0.158, s: [1.15, 0.8, 0.8], shine: 0.4 });
    both((s) => {
      k.add(shape.ball(0.0155, 7), 0x201614, { x: s * 0.056, y: 0.04, z: 0.08, s: [0.9, 1.1, 0.7], shine: 0.5 });
      k.add(sweep([{ at: [s * 0.03, 0.062, 0.084], w: 0.008 }, { at: [s * 0.062, 0.072, 0.07], w: 0.013 }, { at: [s * 0.092, 0.06, 0.04], w: 0.006 }], { sides: 5, ends: [0.004, 0.004], side: [0, 1, 0] }), DARK);
      // Round ears with a pale inside, and cheeks of longer fur.
      k.add(shape.ball(0.046, 9), FUR, { x: s * 0.098, y: 0.115, z: -0.03, s: [1, 1.05, 0.55] });
      k.add(shape.ball(0.029, 7), MUZZLE, { x: s * 0.099, y: 0.113, z: -0.012, s: [1, 1.05, 0.5] });
      for (const [y, z, long] of [[0.02, -0.035, 0.1], [-0.03, -0.015, 0.105], [-0.07, 0.0, 0.085]] as const) lock(k, { at: [s * (0.118 + y * 0.35), y, z], out: [s, 0, 0.1] }, { long, w: 0.034, flow: [s * 0.15, -0.8, -0.75], lift: 0.25, ridge: 0.25, flat: true, colour: y > 0 ? FUR : tone(FUR, DARK, 0.3), tip: tone(FUR, GRIZZLE, 0.5) });
      k.add(shape.cone(0.0095, 0.036, 4), CLAW, { x: s * 0.03, y: -0.056, z: 0.14, rx: Math.PI });
    });
    k.part("jaw", [0, -0.035, 0.03], () => {
      k.group({ rx: 0.2, y: -0.012 }, () => {
        k.add(sweep([{ at: [0, -0.045, 0.02], w: 0.055, h: 0.026 }, { at: [0, -0.04, 0.09], w: 0.043, h: 0.02 }, { at: [0, -0.034, 0.132], w: 0.03, h: 0.015 }], { sides: 8, ends: [0.01, 0.01] }), shade(MUZZLE, 0.88));
        k.add(sweep([{ at: [0, -0.026, 0.03], w: 0.036, h: 0.01 }, { at: [0, -0.022, 0.11], w: 0.026, h: 0.008 }], { sides: 5, ends: [0, 0.006] }), 0xb04a48);
        both((s) => k.add(shape.cone(0.008, 0.03, 4), CLAW, { x: s * 0.022, y: -0.014, z: 0.12 }));
      });
    });
  }));
}

function bear(k: Kit): void {
  const trunk = [
    { at: [0, 0.4, -0.49] as V3, w: 0.07, h: 0.08 }, { at: [0, 0.4, -0.43], w: 0.155, h: 0.16 }, { at: [0, 0.4, -0.29], w: 0.2, h: 0.19 }, { at: [0, 0.4, -0.1], w: 0.19, h: 0.175 },
    { at: [0, 0.45, 0.06], w: 0.2, h: 0.225 }, { at: [0, 0.47, 0.17], w: 0.185, h: 0.21 }, { at: [0, 0.47, 0.27], w: 0.13, h: 0.145 },
  ] as { at: V3; w: number; h: number }[];
  k.add(sweep(smooth(trunk, 13), { sides: 14, ends: [0.02, 0.02] }), coat);
  // A shaggy coat: long hair over the hump, shorter towards the rump, a fringe along the belly.
  pelt(k, smooth(trunk, 13), [
    { t: 0.93, from: 0.1, to: 3.04, n: 8 }, { t: 0.82, from: -0.4, to: 3.54, n: 11 }, { t: 0.7, from: -0.7, to: 3.84, n: 12 }, { t: 0.57, from: -0.8, to: 3.94, n: 12 }, { t: 0.44, from: -0.8, to: 3.94, n: 12 }, { t: 0.31, from: -0.6, to: 3.74, n: 10 }, { t: 0.2, from: 0, to: 3.14, n: 7 },
  ], (t, turn, i) => {
    const top = Math.max(0, Math.sin(turn));
    const low = Math.max(0, -Math.sin(turn));
    const own = grain(i, t, 1);
    // Down the flanks the hair falls, on the back it lies towards the tail.
    return { long: 0.12 + top * (t > 0.5 ? 0.06 : 0.02) + own * 0.045, w: 0.028 + own * 0.012, flow: [Math.cos(turn) * 0.2 + (own - 0.5) * 0.5, -0.8 * (1 - top) - 0.1, -1], lift: 0.05 + own * 0.06 + (t > 0.55 ? top * 0.16 : 0) + low * 0.25, ridge: 0.2, flat: true, colour: tone(FUR, DARK, own * 0.3 + (1 - top) * 0.25), tip: tone(tone(FUR, DARK, 0.3 - top * 0.3), GRIZZLE, (t > 0.45 ? top * 0.7 : top * 0.3) + own * 0.2) };
  });
  // A stub of a tail.
  k.part("tail", [0, 0.46, -0.48], () => k.add(shape.ball(0.05, 7), DARK, { y: 0.45, z: -0.5, s: [0.9, 1.1, 0.8] }));
  k.part("neck", [0, 0.47, 0.2], () => {
    k.soft((_x, _y, z) => (z - 0.14) / 0.12, () => k.add(sweep([{ at: [0, 0.475, 0.14], w: 0.165, h: 0.175 }, { at: [0, 0.48, 0.24], w: 0.145, h: 0.145 }, { at: [0, 0.488, 0.31], w: 0.118, h: 0.115 }], { sides: 12, ends: ["open", 0.01] }), coat));
    // A ruff behind the head.
    const throat = [{ at: [0, 0.48, 0.2] as V3, w: 0.15, h: 0.155 }, { at: [0, 0.488, 0.31] as V3, w: 0.12, h: 0.118 }];
    for (let i = 0; i < 11; i++) lock(k, spot(throat, 0.75, -0.9 + (i / 10) * (Math.PI + 1.8)), { long: 0.12, w: 0.04, flow: [0, -0.35, -1], lift: 0.2, ridge: 0.2, flat: true, colour: i % 2 ? FUR : tone(FUR, DARK, 0.25), tip: tone(FUR, GRIZZLE, 0.5) });
    head(k);
  });
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
}

/** Up on its hind legs, then down with both paws. */
function maul(p: number): Pose {
  const rear = curve(p, [[0, 0], [0.36, -0.85], [0.42, -0.85], [0.58, 0.06], [0.68, 0.06], [1, 0]]);
  return {
    body: about(rear, 0.38, -0.33), legBL: { rx: -rear }, legBR: { rx: -rear },
    neck: { rx: curve(p, [[0, 0], [0.36, 0.35], [0.58, 0.2], [1, 0]]) },
    head: { rx: curve(p, [[0, 0], [0.36, 0.2], [0.58, -0.1], [1, 0]]) },
    jaw: { rx: curve(p, [[0, 0], [0.25, 0.55], [0.55, 0.55], [0.64, 0], [1, 0]]) },
    legR: { rx: curve(p, [[0, 0], [0.38, -0.95], [0.56, -0.5], [0.7, 0], [1, 0]]), rz: curve(p, [[0, 0], [0.38, -0.35], [0.56, 0.2], [0.72, 0], [1, 0]]) },
    legL: { rx: curve(p, [[0, 0], [0.38, -0.45], [0.56, -0.25], [0.7, 0], [1, 0]]), rz: curve(p, [[0, 0], [0.38, 0.25], [0.56, -0.05], [0.72, 0], [1, 0]]) },
    shinR: { rx: curve(p, [[0, 0], [0.36, 0.35], [0.56, 0], [1, 0]]) }, shinL: { rx: curve(p, [[0, 0], [0.36, 0.6], [0.56, 0], [1, 0]]) },
  };
}
export const BATTLE_BEARS: Finished = { gait: { walk: "ride", strike: "bite", own: { walk: prowl({ rate: 1.4, swing: 0.45, fold: 0.6 }), strike: maul } }, build: bear, plain: true };
