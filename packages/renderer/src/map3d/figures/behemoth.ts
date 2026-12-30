// The Behemoth (docs/art/models-3d.md, E): the most massive beast on four legs, its back under lapped plates of horn, with
// two great tusks, two horns and a club at the end of its tail.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { about, between, blend, prowl, smooth } from "./nature";
import { flesh, pelt } from "./pelt";
import { both, shade } from "./soldier";

const HIDE = 0xb8956a;
const DARK = 0x8f7050;
const PLATE = 0x8f959c;
const EDGE = 0xc9c3b0;
const TUSK = 0xf6ead0;
const EYE = 0xffa53a;
const hide = (_x: number, y: number, _z: number, n: { y: number }): number => blend(blend(blend(HIDE, 0xcfab7c, n.y * 0.9), DARK, (0.36 - y) * 3), 0xd8bd92, -n.y * 0.9 - 0.2);
/** Its shaggy coat, where the plates leave room for one. */
const FUR = 0x84603e;

/** The back, from the hips to the neck. */
const TRUNK: Ring[] = [{ at: [0, 0.5, -0.5], w: 0.13, h: 0.13 }, { at: [0, 0.52, -0.42], w: 0.25, h: 0.235 }, { at: [0, 0.54, -0.26], w: 0.31, h: 0.285 }, { at: [0, 0.58, -0.06], w: 0.33, h: 0.32 }, { at: [0, 0.63, 0.12], w: 0.32, h: 0.33 }, { at: [0, 0.62, 0.25], w: 0.25, h: 0.27 }, { at: [0, 0.6, 0.33], w: 0.18, h: 0.19 }];

/** One plate of the back: an arch over the body from flank to flank, its hind edge raised and pale. */
function arch(k: Kit, line: readonly Ring[], t: number, long: number, spread: number, spikes: number): void {
  const at = (u: number): Ring => { const f = Math.min(0.9999, Math.max(0, u)) * (line.length - 1); const j = Math.floor(f); const [a, b] = [line[j]!, line[j + 1]!]; return { at: between(a.at, b.at, f - j), w: a.w + (b.w - a.w) * (f - j), h: a.h! + (b.h! - a.h!) * (f - j) }; };
  const n = 10;
  const row = (u: number, out: number, wide: number): V3[] => {
    const r = at(u);
    return Array.from({ length: n + 1 }, (_, i): V3 => { const a = (i / n - 0.5) * 2 * wide; return [Math.sin(a) * (r.w + out), r.at[1] + Math.cos(a) * (r.h! + out), r.at[2]]; });
  };
  const rows = [row(t + long, 0.004, spread * 0.94), row(t + long * 0.45, 0.034, spread), row(t, 0.056, spread), row(t - 0.012, 0.03, spread * 0.98)];
  k.add(sheetOf(rows), (_x, _y, z) => (z < at(t).at[2] + 0.002 ? EDGE : PLATE), { shine: 0.35, crisp: true });
  for (let i = 0; i < spikes; i++) {
    const a = spikes === 1 ? 0 : (i / (spikes - 1) - 0.5) * 2 * spread * 0.62;
    const r = at(t + long * 0.35);
    const up = 0.075 * (1.35 - Math.abs(a) * 0.4);
    k.add(shape.cone(0.042, up * 2, 5), EDGE, { x: Math.sin(a) * (r.w + 0.03 + up * 0.7), y: r.at[1] + Math.cos(a) * (r.h! + 0.03 + up * 0.7), z: r.at[2] - 0.02, rz: -a, rx: -0.45 * Math.cos(a), shine: 0.25, facet: true });
  }
}
/** A surface seen from its outside only, its rows from front to back. */
const sheetOf = (rows: V3[][]): ReturnType<typeof sheet> => sheet(rows, 0);

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.31;
  const step = s * (front ? 0.03 : -0.03);
  const [top, knee, foot]: [V3, V3, V3] = [[s * 0.2, front ? 0.5 : 0.46, z], [s * 0.225, 0.23, z + 0.01 + step * 0.5], [s * 0.23, 0.05, z + step]];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(flesh([{ at: [s * 0.17, top[1] + 0.09, z], w: 0.08, h: 0.12 }, { at: [s * 0.215, top[1] - 0.02, z + (front ? 0.01 : -0.005)], w: 0.128, h: front ? 0.158 : 0.178 }, { at: between(top, knee, 0.6), w: 0.112, h: front ? 0.12 : 0.13 }, { at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.09, h: 0.094 }], 8, { sides: 12, ends: [0.02, 0.03] }), hide);
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: [knee[0], knee[1] + 0.03, knee[2]], w: 0.09, h: 0.096 }, { at: [knee[0], knee[1] - 0.01, knee[2] + 0.004], w: 0.105, h: 0.112 }, { at: between(knee, foot, 0.32), w: 0.092, h: 0.096 }, { at: between(knee, foot, 0.42), w: 0.099, h: 0.103 }, { at: between(knee, foot, 0.62), w: 0.09, h: 0.094 }, { at: [foot[0], 0.07, foot[2] + 0.01], w: 0.112, h: 0.118 }, { at: [foot[0], 0.004, foot[2] + 0.012], w: 0.13, h: 0.134 }], { sides: 12, ends: [0.02, 0] }), (_x, y) => blend(DARK, shade(DARK, 0.8), Math.max(0, Math.sin(y * 62)) * 0.8));
      k.add(sweep([{ at: [knee[0] + s * 0.02, knee[1] + 0.05, knee[2] + 0.095], w: 0.05, h: 0.02 }, { at: [knee[0] + s * 0.02, knee[1] - 0.05, knee[2] + 0.108], w: 0.062, h: 0.022 }], { sides: 6, ends: [0.01, 0.012] }), PLATE, { shine: 0.35 });
      for (const a of [-0.7, 0, 0.7]) k.add(sweep([{ at: [foot[0] + Math.sin(a) * 0.1, 0.045, foot[2] + 0.012 + Math.cos(a) * 0.1], w: 0.036, h: 0.036 }, { at: [foot[0] + Math.sin(a) * 0.155, 0.022, foot[2] + 0.012 + Math.cos(a) * 0.155], w: 0.026, h: 0.018 }], { sides: 6, ends: ["open", 0.006] }), TUSK, { shine: 0.2 });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.56, 0.33], () => k.group({ y: 0.5, z: 0.375, rx: 0.12 }, () => {
    k.add(sweep([{ at: [0, 0.02, -0.08], w: 0.15, h: 0.16 }, { at: [0, 0.02, 0.0], w: 0.185, h: 0.17 }, { at: [0, -0.01, 0.08], w: 0.165, h: 0.13 }, { at: [0, -0.035, 0.15], w: 0.135, h: 0.092 }, { at: [0, -0.045, 0.19], w: 0.115, h: 0.075 }], { sides: 14, ends: [0.02, 0.018], square: 2.5 }), hide);
    // A shield of horn over brow and nose.
    k.add(sweep([{ at: [0, 0.165, -0.09], w: 0.17, h: 0.045 }, { at: [0, 0.165, 0.0], w: 0.165, h: 0.045 }, { at: [0, 0.1, 0.09], w: 0.105, h: 0.045 }, { at: [0, 0.045, 0.17], w: 0.07, h: 0.03 }], { sides: 9, ends: [0.03, 0.012] }), (_x, _y, z) => (z < -0.07 ? EDGE : PLATE), { shine: 0.35 });
    k.add(shape.cone(0.045, 0.13, 6), TUSK, { y: 0.115, z: 0.165, rx: 0.35, shine: 0.3 });
    both((s) => {
      k.add(shape.ball(0.027, 8), EYE, { x: s * 0.145, y: 0.065, z: 0.085, s: [0.7, 0.85, 1], glow: true });
      k.add(shape.gem(0.012), 0x2a1a10, { x: s * 0.164, y: 0.065, z: 0.094, s: [0.6, 1.4, 1] });
      k.add(sweep([{ at: [s * 0.1, 0.105, 0.125], w: 0.018 }, { at: [s * 0.155, 0.11, 0.08], w: 0.026 }, { at: [s * 0.18, 0.09, 0.02], w: 0.018 }], { sides: 6, ends: [0.01, 0.01], side: [0, 1, 0] }), DARK);
      k.add(shape.ball(0.018, 6), 0x3a2a1e, { x: s * 0.05, y: -0.01, z: 0.198, s: [1.2, 0.8, 0.6] });
      // Horns from the brow, out and up.
      k.add(sweep(smooth([{ at: [s * 0.12, 0.16, -0.05], w: 0.058 }, { at: [s * 0.21, 0.235, -0.06], w: 0.05 }, { at: [s * 0.25, 0.35, -0.02], w: 0.034 }, { at: [s * 0.215, 0.47, 0.05], w: 0.004 }], 7), { sides: 8, ends: ["open", 0.002] }), (_x, y) => (y < 0.2 ? shade(EDGE, 0.72) : TUSK), { shine: 0.3 });
      // The tusks: down from the jaw, then far forward and up.
      k.add(sweep(smooth([{ at: [s * 0.12, -0.08, 0.1], w: 0.045 }, { at: [s * 0.17, -0.15, 0.16], w: 0.048 }, { at: [s * 0.185, -0.12, 0.235], w: 0.038 }, { at: [s * 0.15, 0.0, 0.265], w: 0.026 }, { at: [s * 0.11, 0.1, 0.235], w: 0.003 }], 9), { sides: 8, ends: ["open", 0.002] }), (_x, y, z) => (z < 0.125 && y > -0.11 ? shade(TUSK, 0.75) : TUSK), { shine: 0.35 });
      // Small ears behind the shield.
      k.add(sweep([{ at: [s * 0.16, 0.07, -0.07], w: 0.036, h: 0.016 }, { at: [s * 0.245, 0.06, -0.11], w: 0.038, h: 0.014 }, { at: [s * 0.285, 0.03, -0.13], w: 0.004 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), DARK);
    });
    k.part("jaw", [0, -0.07, 0.02], () => {
      k.add(sweep([{ at: [0, -0.11, 0.0], w: 0.13, h: 0.055 }, { at: [0, -0.125, 0.09], w: 0.115, h: 0.045 }, { at: [0, -0.12, 0.165], w: 0.085, h: 0.032 }], { sides: 9, ends: [0.01, 0.016], square: 2.5 }), DARK);
      for (const x of [-0.05, 0, 0.05]) k.add(shape.cone(0.015, 0.045, 4), TUSK, { x, y: -0.085, z: 0.165 - Math.abs(x) * 0.3 });
    });
  }));
}

function behemoth(k: Kit): void {
  const line = smooth(TRUNK, 15);
  k.add(sweep(line, { sides: 18, ends: [0.02, 0.02] }), hide);
  // Plates from the hips to the neck; each laps over the one behind it.
  for (const [t, spikes] of [[0.13, 2], [0.29, 3], [0.45, 4], [0.61, 5]] as const) arch(k, line, t, 0.2, 1.42, spikes);
  arch(k, line, 0.77, 0.16, 1.3, 4);
  // A mane between the last plate and the horns; long hair hangs from under the plates.
  pelt(k, line, [{ t: 0.86, from: 0.25, to: Math.PI - 0.25, n: 10 }, { t: 0.92, from: 0.3, to: Math.PI - 0.3, n: 9 }, { t: 0.985, from: 0.35, to: Math.PI - 0.35, n: 8 }], (_t, turn, i) => ({ long: 0.13, w: 0.044, flow: [Math.cos(turn) * 0.7, -0.45, 1], lift: 0.2, colour: i % 2 ? FUR : shade(FUR, 1.14), tip: shade(FUR, 1.35), ridge: 0.3, flat: true }));
  both((s) => pelt(k, line, [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84].map((t) => ({ t, from: s > 0 ? 0.22 : Math.PI - 0.22, to: s > 0 ? 0.02 : Math.PI - 0.02, n: 2 })), (_t, _turn, i) => ({ long: 0.15 + (i % 3) * 0.02, w: 0.05, flow: [0, -1, -0.35], lift: 0.1, colour: i % 2 ? FUR : shade(FUR, 1.14), tip: shade(FUR, 1.35), ridge: 0.25, flat: true })));
  k.part("neck", [0, 0.6, 0.26], () => {
    k.soft((_x, _y, z) => (z - 0.2) / 0.12, () => k.add(sweep([{ at: [0, 0.6, 0.2], w: 0.22, h: 0.24 }, { at: [0, 0.56, 0.3], w: 0.185, h: 0.2 }, { at: [0, 0.53, 0.36], w: 0.15, h: 0.16 }], { sides: 14, ends: ["open", 0.01] }), hide));
    head(k);
  });
  k.part("tail", [0, 0.52, -0.48], () => k.soft((_x, _y, z) => (-0.45 - z) / 0.06, () => {
    k.add(sweep([{ at: [0, 0.53, -0.46], w: 0.085 }, { at: [0, 0.46, -0.55], w: 0.06 }, { at: [0, 0.32, -0.6], w: 0.04 }, { at: [0, 0.22, -0.61], w: 0.034 }], { sides: 8, ends: ["open", 0.01] }), hide);
    k.add(shape.rock(0.075, 1), PLATE, { y: 0.17, z: -0.605, s: [1.1, 1, 0.85], facet: true, shine: 0.3 });
    for (const [x, y, rz] of [[-0.09, 0.17, 1.57], [0.09, 0.17, -1.57], [0, 0.085, 3.14]] as const) k.add(shape.cone(0.028, 0.08, 5), EDGE, { x, y, z: -0.605, rz, facet: true });
  }));
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
}

/** It paws the ground, then runs its tusks under the enemy and tosses it. */
function toss(p: number): Pose {
  const push = curve(p, [[0, 0], [0.36, -0.09], [0.54, 0.13], [0.68, 0.12], [1, 0]]);
  const tip = curve(p, [[0, 0], [0.4, 0.09], [0.52, 0.06], [0.64, -0.13], [0.72, -0.12], [1, 0]]);
  const body = about(tip, 0.46, -0.31);
  const paw = curve(p, [[0, 0], [0.12, -0.5], [0.24, 0.3], [0.36, 0], [1, 0]]);
  return {
    body: { ...body, z: (body.z ?? 0) + push },
    neck: { rx: curve(p, [[0, 0], [0.4, 0.38], [0.5, 0.36], [0.64, -0.42], [0.72, -0.4], [1, 0]]) }, head: { rx: curve(p, [[0, 0], [0.4, 0.34], [0.5, 0.32], [0.64, -0.34], [0.72, -0.3], [1, 0]]) },
    jaw: { rx: curve(p, [[0, 0], [0.45, 0.3], [0.62, 0.4], [1, 0]]) },
    legR: { rx: paw - tip - push * 0.7 }, shinR: { rx: Math.max(0, -paw) * 1.4 }, legL: { rx: -tip - push * 0.7 }, legBL: { rx: -tip + push * 0.9 }, legBR: { rx: -tip + push * 0.9 }, tail: { rx: tip * 2, ry: curve(p, [[0, 0], [0.35, 0.3], [0.6, -0.3], [1, 0]]) },
  };
}
export const BEHEMOTH: Finished = { gait: { walk: "ride", strike: "bite", own: { walk: prowl({ rate: 1, swing: 0.36, fold: 0.5, roll: 0.045, bob: 0.014 }), strike: toss } }, build: behemoth, plain: true, wide: true };
