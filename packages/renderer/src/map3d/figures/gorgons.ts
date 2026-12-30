// Gorgons (docs/art/models-3d.md, E): winged bulls in a coat of metal scales, with bronze horns and burning eyes.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { about, between, scales, smooth } from "./nature";
import { flesh, tone } from "./pelt";
import { both, shade } from "./soldier";

const STEEL = 0x7fa39a;
const DEEP = 0x567a74;
const BRONZE = 0xd99a3c;
const HORN = 0xf0d9a0;

function feather(k: Kit, from: V3, to: V3, w: number, colour: number): void {
  const t: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  // The blade lies in the plane of the wing, which faces forward and a little up.
  const side: V3 = [t[1] * 0.92 - t[2] * 0.25, -t[0] * 0.92, t[0] * 0.25];
  const long = Math.hypot(...t);
  k.add(sweep([{ at: from, w: w * 0.62, h: 0.007 }, { at: between(from, to, 0.5), w, h: 0.01 }, { at: between(from, to, 0.82), w: w * 0.82, h: 0.007 }, { at: to, w: 0.006, h: 0.002 }], { sides: 4, ends: ["open", "open"], side }), (x, y, z) => { const u = Math.hypot(x - to[0], y - to[1], z - to[2]) / long; return u < 0.3 ? tone(BRONZE, colour, u * 1.6) : colour; }, { shine: 0.6 });
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [root, elbow, wrist] = [at(0.09, 0.6, 0.08), at(0.22, 0.76, -0.02), at(0.32, 0.95, 0.03)];
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: at(0.05, 0.53, 0.07), w: 0.062, h: 0.045 }, { at: between(root, elbow, 0.45), w: 0.05, h: 0.034 }, { at: elbow, w: 0.03 }, { at: between(elbow, wrist, 0.4), w: 0.036, h: 0.028 }, { at: wrist, w: 0.024 }], { sides: 7, ends: ["open", 0.012], side: [0, 0, 1] }), DEEP, { shine: 0.5 });
    [[0.2, 0.44], [0.27, 0.46], [0.34, 0.51]].forEach(([x, y], i) => feather(k, between(root, elbow, 0.35 + i * 0.3), at(x!, y!, -0.2 - i * 0.015), 0.056, i % 2 ? STEEL : DEEP));
    // Small feathers clothe the arm.
    [[0.17, 0.53, 0.2], [0.23, 0.57, 0.5], [0.29, 0.62, 0.8]].forEach(([x, y, u], i) => feather(k, between(root, elbow, u!), at(x!, y!, -0.02 - i * 0.02), 0.046, i % 2 ? shade(STEEL, 1.12) : STEEL));
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      [[0.44, 1.12], [0.535, 1.02], [0.565, 0.89], [0.545, 0.765], [0.485, 0.66], [0.41, 0.575]].forEach(([x, y], i) => feather(k, between(wrist, elbow, i * 0.13), at(x!, y!, -0.08 - i * 0.028), 0.054, i % 2 ? STEEL : DEEP));
      // Short feathers over the roots of the long ones.
      [[0.4, 1.0], [0.445, 0.9], [0.43, 0.8], [0.37, 0.72]].forEach(([x, y], i) => feather(k, between(wrist, elbow, i * 0.2), at(x!, y!, 0.012 - i * 0.02), 0.05, i % 2 ? shade(STEEL, 1.14) : STEEL));
    });
  });
}

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.16 : -0.2;
  // Built in flight: the front legs drawn up, the hind legs trailing.
  const top: V3 = [s * 0.1, front ? 0.37 : 0.4, z];
  const knee: V3 = [s * 0.115, front ? 0.225 : 0.24, z + (front ? 0.075 : 0.02) + (front ? s * 0.02 : 0)];
  const foot: V3 = [s * 0.115, 0.075, z + (front ? 0.02 + s * 0.02 : -0.075 - s * 0.015)];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep([{ at: [s * 0.07, top[1] + 0.07, z - (front ? 0 : 0.01)], w: 0.05, h: 0.09 }, { at: [s * 0.098, top[1] + 0.005, z + (front ? 0.012 : -0.002)], w: 0.068, h: front ? 0.085 : 0.108 }, { at: between(top, knee, 0.5), w: 0.052, h: front ? 0.062 : 0.074 }, { at: between(top, knee, 0.86), w: 0.034, h: 0.038 }, { at: knee, w: 0.037, h: 0.041 }], { sides: 8, ends: ["open", 0.012] }), (_x, y) => tone(DEEP, STEEL, (y - knee[1]) * 9), { shine: 0.45 });
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: knee, w: 0.036, h: 0.04 }, { at: between(knee, foot, 0.35), w: 0.027, h: 0.032 }, { at: between(knee, foot, 0.75), w: 0.023, h: 0.026 }, { at: foot, w: 0.035 }], { sides: 7, ends: [0.006, "open"] }), DEEP, { shine: 0.45 });
      k.add(sweep([{ at: [foot[0], foot[1] + 0.012, foot[2]], w: 0.036 }, { at: [foot[0], foot[1] - 0.045, foot[2] + 0.012], w: 0.047 }], { sides: 6, ends: ["open", 0] }), BRONZE, { shine: 0.7 });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.56, 0.27], () => k.group({ y: 0.55, z: 0.31, rx: 0.42, s: 1.3 }, () => {
    k.add(sweep([{ at: [0, 0.01, -0.05], w: 0.06, h: 0.066 }, { at: [0, 0.012, 0.0], w: 0.075, h: 0.072 }, { at: [0, 0.0, 0.055], w: 0.056, h: 0.055 }, { at: [0, -0.008, 0.1], w: 0.046, h: 0.043 }, { at: [0, -0.008, 0.13], w: 0.05, h: 0.044 }], { sides: 9, ends: [0.01, 0.014], square: 2.4 }), (_x, _y, z) => (z > 0.115 ? 0x3f5450 : STEEL), { shine: 0.5 });
    // A brow plate of bronze and a ring in the nose.
    k.add(sweep([{ at: [0, 0.082, -0.03], w: 0.046, h: 0.014 }, { at: [0, 0.07, 0.03], w: 0.034, h: 0.014 }, { at: [0, 0.044, 0.09], w: 0.012, h: 0.01 }], { sides: 5, ends: [0.006, 0.006] }), BRONZE, { shine: 0.75 });
    k.add(shape.ring(0.024, 0.006), BRONZE, { y: -0.044, z: 0.14, rx: -0.3, shine: 0.8 });
    both((s) => {
      k.add(shape.ball(0.0155, 6), 0xffe04a, { x: s * 0.058, y: 0.03, z: 0.036, glow: true, s: [0.7, 0.9, 1.2] });
      k.add(sweep([{ at: [s * 0.045, 0.045, -0.02], w: 0.027 }, { at: [s * 0.13, 0.06, -0.015], w: 0.025 }, { at: [s * 0.18, 0.12, 0.02], w: 0.016 }, { at: [s * 0.165, 0.195, 0.06], w: 0.002 }], { sides: 6, ends: ["open", 0.001], side: [0, 0, 1] }), (x) => (Math.abs(x) < 0.1 ? BRONZE : HORN), { shine: 0.5 });
      k.add(sweep([{ at: [s * 0.026, 0.05, 0.07], w: 0.011 }, { at: [s * 0.062, 0.05, 0.036], w: 0.016 }, { at: [s * 0.078, 0.04, -0.005], w: 0.01 }], { sides: 4, ends: [0.005, 0.006], side: [0, 1, 0] }), DEEP);
      k.add(sweep([{ at: [s * 0.06, 0.012, -0.03], w: 0.018, h: 0.01 }, { at: [s * 0.115, -0.006, -0.045], w: 0.018, h: 0.008 }, { at: [s * 0.14, -0.02, -0.05], w: 0.002 }], { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), DEEP);
    });
  }));
}

function gorgon(k: Kit): void {
  const line = [{ at: [0, 0.47, 0.245] as V3, w: 0.08, h: 0.095 }, { at: [0, 0.465, 0.16] as V3, w: 0.148, h: 0.158 }, { at: [0, 0.465, 0.04] as V3, w: 0.162, h: 0.16 }, { at: [0, 0.445, -0.1] as V3, w: 0.138, h: 0.13 }, { at: [0, 0.45, -0.22] as V3, w: 0.138, h: 0.128 }, { at: [0, 0.45, -0.31] as V3, w: 0.08, h: 0.08 }];
  k.add(sweep(smooth(line, 7).map((r) => ({ ...r, w: r.w * 0.92, h: r.h! * 0.92 })), { sides: 8, ends: [0.02, 0.02] }), (_x, _y, z) => (z < -0.24 ? STEEL : shade(DEEP, 0.8)), { shine: 0.4 });
  scales(k, line, { rows: 8, sides: 14, tip: 0.026, stand: 1.1, shine: 0.75, colour: (i) => (i % 2 ? STEEL : shade(STEEL, 0.84)) });
  k.part("neck", [0, 0.5, 0.18], () => {
    k.soft((_x, _y, z) => (z - 0.12) / 0.1, () => scales(k, [{ at: [0, 0.575, 0.31], w: 0.085, h: 0.092 }, { at: [0, 0.555, 0.23], w: 0.128, h: 0.14 }, { at: [0, 0.525, 0.13], w: 0.16, h: 0.178 }], { rows: 3, sides: 12, tip: 0.03, stand: 1.1, shine: 0.75, colour: (i) => (i % 2 ? BRONZE : shade(BRONZE, 0.86)) }));
    head(k);
  });
  k.part("tail", [0, 0.48, -0.29], () => k.soft((_x, _y, z) => (-0.27 - z) / 0.06, () => {
    k.add(sweep([{ at: [0, 0.48, -0.28], w: 0.02 }, { at: [0, 0.44, -0.37], w: 0.015 }, { at: [0, 0.32, -0.41], w: 0.012 }], { sides: 5, ends: ["open", 0.004] }), DEEP, { shine: 0.5 });
    k.add(sweep([{ at: [0, 0.33, -0.41], w: 0.014 }, { at: [0, 0.27, -0.42], w: 0.034 }, { at: [0, 0.2, -0.42], w: 0.002 }], { sides: 5 }), BRONZE, { shine: 0.6, facet: true });
  }));
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
    wing(k, s);
  });
}

/** It runs on the air: wings beat and all four legs gallop. */
function charge(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.25);
  const a = (at + offset * 0.18) * TAU;
  const s = Math.sin(a) * k;
  const late = Math.sin(a - 0.95) * k;
  const leg = (phase: number, by: number): { rx: number } => ({ rx: -Math.sin(a + phase) * by * k });
  const fold = (phase: number): { rx: number } => ({ rx: Math.max(0, Math.cos(a + phase)) * 0.8 * k });
  return {
    body: { y: -Math.sin(a - 0.5) * 0.04 * k, rx: (0.08 + Math.sin(a) * 0.06) * k },
    wingL: { rz: s * 0.6 - 0.12 * k, ry: late * 0.12 }, wingR: { rz: -s * 0.6 + 0.12 * k, ry: -late * 0.12 }, tipL: { rz: late * 0.4 }, tipR: { rz: -late * 0.4 },
    legL: leg(0, 0.6), legR: leg(-0.8, 0.6), shinL: fold(0), shinR: fold(-0.8), legBL: leg(2.8, 0.55), legBR: leg(2.1, 0.55), shinBL: fold(2.8), shinBR: fold(2.1),
    neck: { rx: (0.1 - Math.sin(a) * 0.1) * k }, tail: { rx: (0.6 + Math.sin(a) * 0.2) * k },
  };
}
/** Head down, then up with the horns. */
function gore(p: number): Pose {
  const rear = curve(p, [[0, 0], [0.34, -0.3], [0.55, 0.22], [0.68, 0.1], [1, 0]]);
  const up = curve(p, [[0, 0], [0.34, 0.5], [0.58, -0.4], [1, 0]]);
  const body = about(rear, 0.44, -0.2);
  return {
    body: { ...body, z: (body.z ?? 0) + curve(p, [[0, 0], [0.34, -0.06], [0.55, 0.14], [0.68, 0.12], [1, 0]]) },
    neck: { rx: curve(p, [[0, 0], [0.4, 0.55], [0.5, 0.5], [0.64, -0.4], [1, 0]]) }, head: { rx: curve(p, [[0, 0], [0.4, 0.4], [0.5, 0.35], [0.64, -0.3], [1, 0]]) },
    wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 },
    legL: { rx: rear * 2.6 }, legR: { rx: rear * 1.9 }, shinL: { rx: Math.max(0, -rear) * 2.4 }, shinR: { rx: Math.max(0, -rear) * 3 }, tail: { rx: -rear * 1.6 },
  };
}
export const GORGONS: Finished = { gait: { walk: "fly", strike: "bite", own: { walk: charge, strike: gore } }, build: gorgon, plain: true, lift: 0.16 };
