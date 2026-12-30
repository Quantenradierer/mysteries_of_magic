// The Iron Beetle (docs/art/models-3d.md, D): a beetle as big as a cart, forked jaws raised before it, a shiny shell with a
// stripe of war paint in the owner's colour. It walks on six legs, three at a time, and opens its shell when it breathes fire.
import { type Kit, shape } from "../kit";
import { curve, drawnBack, envelope, letGo, TAU } from "../motion";
import type { Gait, PartName, Pose, Turn } from "../rig";
import { sheet, smooth, sweep, type V3 } from "../shapes";
import { between, mixed } from "./machines";
import { both, GOLD, shade } from "./soldier";

const SHELL = 0xb4502a;
const DARK = 0x5e2a24;
const LEG = 0x65382e;
const HORN = 0x54302a;
/** The tips of the jaws are light, so that they stand out against its own back. */
const TINE = 0xe0ad6c;
const AMBER = 0xe9a24a;

/** Upper and lower leg on the left and on the right, front to back. */
const LEGS: readonly (readonly [thighL: PartName, shinL: PartName, thighR: PartName, shinR: PartName])[] = [
  ["legL", "shinL", "legR", "shinR"],
  ["x1", "x2", "x3", "x4"],
  ["legBL", "shinBL", "legBR", "shinBR"],
];
const [CASE_L, CASE_R, JAW_L, JAW_R, FEELER_L, FEELER_R] = ["x5", "x6", "x7", "x8", "x9", "x10"] as const;

/** Lifts a leg (`up`) and swings it forward (`on`). */
const leg = (s: 1 | -1, on: number, up: number): Turn => ({ ry: -s * on, rz: s * up });
const jaws = (open: number): Pose => ({ [JAW_L]: { ry: open }, [JAW_R]: { ry: -open } });
/** The two halves of the shell lift and part. */
const cases = (open: number): Pose => ({ [CASE_L]: { rx: -open * 0.55, ry: -open * 0.55, rz: open * 0.25 }, [CASE_R]: { rx: -open * 0.55, ry: open * 0.55, rz: -open * 0.25 } });
const feelers = (a: number, k: number): Pose => ({ [FEELER_L]: { ry: Math.sin(a) * 0.25 * k, rx: Math.sin(a * 0.7) * 0.2 * k }, [FEELER_R]: { ry: Math.sin(a + 1.3) * 0.25 * k, rx: Math.sin(a * 0.7 + 1) * 0.2 * k } });

/** Three steps for each cell: the front and back legs of one side go with the middle leg of the other. */
function crawl(a: number, k: number): Pose {
  const out: Pose = { body: { y: Math.abs(Math.sin(a)) * 0.012 * k, rz: Math.sin(a) * 0.02 * k, ry: Math.cos(a) * 0.025 * k }, head: { ry: Math.sin(a * 0.5) * 0.07 * k }, ...feelers(a * 0.8, k) };
  LEGS.forEach(([thighL, shinL, thighR, shinR], i) => {
    for (const [s, thigh, shin] of [[1, thighL, shinL], [-1, thighR, shinR]] as const) {
      const phase = a + ((i % 2 === 0) === (s > 0) ? 0 : Math.PI);
      const up = Math.max(0, Math.cos(phase)) * k;
      out[thigh] = leg(s, Math.sin(phase) * 0.3 * k, up * 0.3);
      out[shin] = { rz: -s * up * 0.18 };
    }
  });
  return out;
}

export const IRON_BEETLE: Gait = {
  walk: "ride",
  strike: "bite",
  before: "breathe",
  mouths: ["head"],
  own: {
    walk: (at, cells, offset) => crawl((at * 2.5 + offset * 0.2) * TAU, envelope(at, cells, 0.25)),
    // The jaws part, the head goes up and the shell lifts as it draws breath.
    before: (p) => {
      const [back, out] = [drawnBack(p), letGo(p)];
      return { body: { rx: out * 0.03 - back * 0.1, y: back * 0.03, z: out * 0.03 - back * 0.05 }, head: { rx: out * 0.05 - back * 0.3 }, ...jaws(back * 0.3 + out * 0.5), ...cases(back * 0.5 + out * 0.15) };
    },
    // Rears on its back legs with the jaws wide, falls on the enemy and closes them.
    strike: (p) => {
      const rear = curve(p, [[0, 0], [0.34, 1], [0.55, -0.5], [0.7, -0.4], [1, 0]]);
      const out: Pose = {
        body: { rx: -rear * 0.16, y: Math.max(0, rear) * 0.05, z: curve(p, [[0, 0], [0.34, -0.07], [0.56, 0.13], [0.7, 0.11], [1, 0]]) },
        head: { rx: -rear * 0.28 },
        ...jaws(curve(p, [[0, 0], [0.3, 0.45], [0.48, 0.5], [0.58, -0.2], [0.72, -0.16], [1, 0]])),
        ...cases(curve(p, [[0, 0], [0.32, 0.8], [0.5, 0.9], [0.85, 0], [1, 0]])),
      };
      both((s) => {
        out[s > 0 ? "legL" : "legR"] = leg(s, Math.max(0, rear) * 0.3, Math.max(0, rear) * 0.42);
        out[s > 0 ? "legBL" : "legBR"] = { rx: rear * 0.16 };
        out[s > 0 ? "x1" : "x3"] = { rx: rear * 0.16 };
      });
      return out;
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.25, 1], [1, 0]]);
      return { body: { z: -k * 0.05, y: -k * 0.03, rz: curve(p, [[0, 0], [0.25, 0.06], [0.6, -0.03], [1, 0]]) }, head: { rx: k * 0.25 }, ...jaws(k * 0.2) };
    },
    idle: (p) => {
      const k = envelope(p, 1, 0.25);
      return { head: { ry: Math.sin(p * TAU) * 0.2 * k, rx: -0.12 * k }, ...jaws(Math.max(0, Math.sin(p * TAU * 2)) * 0.3 * k), ...feelers(p * TAU * 3, k), ...cases(curve(p, [[0.3, 0], [0.5, 0.35], [0.75, 0], [1, 0]])) };
    },
  },
};

/** The back of the shell: its middle, half length, half width and height. */
const [MID, LONG, WIDE, HIGH] = [-0.25, 0.36, 0.275, 0.3];
const BASE = 0.27;
/** Cells across each half: ribs of three, with a furrow after each. */
const COLS = 13;
/** A point of the left half: `t` from the tail (0) to the front (1), `u` from the seam (0) to the edge (1). */
function dome(t: number, u: number, s: number, size = 1): V3 {
  const z = -1 + t * 1.86;
  const w = Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 2.5));
  const a = u * 1.72;
  // Furrows run along it.
  const furrow = 1 - (Math.round(u * COLS) % 4 === 3 ? 0.035 : 0);
  return [s * (0.003 + Math.sin(a) * WIDE * w * furrow * size), BASE + Math.cos(a) * HIGH * w * furrow * size, MID + z * LONG * size];
}

function shell(k: Kit, banner: number): void {
  // Under it: the soft back and the folded wings, seen when it opens.
  k.add(sweep([-0.97, -0.7, -0.3, 0.15, 0.6, 0.9].map((z) => { const w = Math.sqrt(1 - Math.abs(z) ** 2.5); return { at: [0, BASE + 0.03, MID + z * LONG] as V3, w: WIDE * w * 0.9, h: HIGH * w * 0.72 }; }), { sides: 12, ends: [0.02, 0.02] }), (_x, y, z) => (y < BASE - 0.02 ? (Math.sin(z * 55) > 0 ? 0x8a5a3c : 0x754a33) : AMBER), { shine: 0.2, crisp: true });
  const rows = [0, 0.02, 0.07, 0.15, 0.24, 0.3, 0.43, 0.56, 0.7, 0.83, 0.93, 1];
  both((s) => k.part(s > 0 ? CASE_L : CASE_R, [s * 0.09, 0.42, 0.04], () => {
    k.add(sheet(rows.map((t) => Array.from({ length: COLS + 1 }, (_, i) => dome(t, (s > 0 ? i : COLS - i) / COLS, s))), 0.012), (x, y, z) => {
      const t = ((z - MID) / LONG + 1) / 1.86;
      if (t > 0.3 && t < 0.43) return banner;
      if ((t > 0.24 && t < 0.3) || (t > 0.43 && t < 0.47)) return GOLD;
      // Bright ribs, dark furrows, darker towards the hem.
      const u = (Math.atan2(Math.abs(x) / WIDE, (y - BASE) / HIGH) / 1.72) * COLS;
      const rib = Math.abs(((u + 1) % 4) - 2) < 1 ? 1 : 0.42;
      return mixed(DARK, SHELL, rib * (1.05 - (u / COLS) * 0.55));
    }, { shine: 0.75, crisp: true });
    // A raised edge along the seam and the hem.
    k.add(sweep(rows.slice(1).map((t) => { const [x, y, z] = dome(t, 1, s); return { at: [x, y, z] as V3, w: 0.012 }; }), { sides: 5, ends: [0.004, 0.004] }), shade(DARK, 1.1), { shine: 0.6 });
  }));
}

/** One leg: from the body out to a high knee, then down to the claw. */
function limbs(k: Kit, s: 1 | -1, i: number): void {
  const [thigh, shin] = s > 0 ? [LEGS[i]![0], LEGS[i]![1]] : [LEGS[i]![2], LEGS[i]![3]];
  const z = [0.16, 0.0, -0.17][i]!;
  const way = [0.13, 0.0, -0.12][i]!;
  const hip: V3 = [s * 0.12, 0.23, z];
  const knee: V3 = [s * 0.36, 0.37, z + way];
  const ankle: V3 = [s * 0.475, 0.06, z + way * 1.75];
  k.part(thigh, hip, () => {
    k.add(sweep(smooth([{ at: hip, w: 0.05 }, { at: between(hip, knee, 0.35), w: 0.068, h: 0.072 }, { at: between(hip, knee, 0.8), w: 0.044 }, { at: knee, w: 0.039 }], 7), { sides: 8, ends: ["open", 0.02], side: [0, 0, 1] }), LEG, { shine: 0.5 });
    k.part(shin, knee, () => {
      k.add(sweep(smooth([{ at: knee, w: 0.04 }, { at: between(knee, ankle, 0.3), w: 0.043 }, { at: ankle, w: 0.022 }], 5), { sides: 7, ends: [0.012, "open"], side: [0, 0, 1] }), (_x, y) => mixed(HORN, 0x9a5a3a, (y - 0.14) * 5), { shine: 0.5 });
      for (const t of [0.35, 0.6]) { const [x, y, pz] = between(knee, ankle, t); k.add(shape.cone(0.013, 0.05, 4), HORN, { x: x + s * 0.035, y: y - 0.01, z: pz, rz: -s * 2.1, shine: 0.4 }); }
      // Foot and two claws.
      const toe: V3 = [ankle[0] + s * 0.055, 0.012, ankle[2] + Math.sign(way) * 0.03];
      k.add(sweep([{ at: ankle, w: 0.021 }, { at: toe, w: 0.017 }], { sides: 5, ends: ["open", 0.006], side: [0, 0, 1] }), HORN, { shine: 0.4 });
      for (const d of [-1, 1]) k.add(sweep([{ at: toe, w: 0.011 }, { at: [toe[0] + s * 0.035, 0.018, toe[2] + d * 0.025], w: 0.009 }, { at: [toe[0] + s * 0.055, 0.001, toe[2] + d * 0.032], w: 0.001 }], { sides: 4, ends: ["open", "open"] }), HORN, { shine: 0.4 });
    });
  });
}

/** One of the forked jaws: out, up and in again, with a tooth inside and a fork at its tip. */
function jaw(k: Kit, s: 1 | -1): void {
  const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
  k.part(s > 0 ? JAW_L : JAW_R, p(0.075, 0.33, 0.44), () => {
    const look = { shine: 0.65 };
    const paint = (_x: number, y: number): number => mixed(0x9a4a2e, TINE, (y - 0.42) * 3.6);
    k.add(sweep(smooth([{ at: p(0.06, 0.33, 0.42), w: 0.054, h: 0.05 }, { at: p(0.15, 0.37, 0.505), w: 0.057, h: 0.052 }, { at: p(0.235, 0.45, 0.58), w: 0.053, h: 0.048 }, { at: p(0.255, 0.555, 0.645), w: 0.048, h: 0.044 }, { at: p(0.205, 0.655, 0.695), w: 0.041, h: 0.038 }, { at: p(0.125, 0.72, 0.72), w: 0.028, h: 0.026 }, { at: p(0.06, 0.75, 0.72), w: 0.002, h: 0.002 }], 13), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), paint, look);
    const tooth = (a: V3, b: V3, c: V3, w: number): void => void k.add(sweep([{ at: a, w }, { at: b, w: w * 0.72 }, { at: c, w: 0.001 }], { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), TINE, look);
    tooth(p(0.25, 0.49, 0.61), p(0.175, 0.53, 0.645), p(0.105, 0.58, 0.65), 0.034);
    tooth(p(0.22, 0.63, 0.68), p(0.24, 0.72, 0.715), p(0.225, 0.81, 0.72), 0.034);
    tooth(p(0.14, 0.37, 0.505), p(0.09, 0.39, 0.56), p(0.05, 0.42, 0.58), 0.024);
  });
}

export function ironBeetle(k: Kit, banner: number): void {
  k.group({ z: -0.05, s: 0.94 }, () => {
    shell(k, banner);
    // The belly between the legs.
    k.add(sweep([{ at: [0, 0.23, -0.3], w: 0.15, h: 0.07 }, { at: [0, 0.225, 0], w: 0.165, h: 0.085 }, { at: [0, 0.25, 0.26], w: 0.13, h: 0.09 }], { sides: 10, ends: [0.03, 0.02] }), DARK, { shine: 0.4 });
    // The neck shield, with a horn of its own and a rim of gold.
    k.add(sweep([{ at: [0, 0.34, 0.045], w: 0.225, h: 0.17 }, { at: [0, 0.35, 0.09], w: 0.25, h: 0.195 }, { at: [0, 0.35, 0.145], w: 0.246, h: 0.193 }, { at: [0, 0.35, 0.18], w: 0.235, h: 0.185 }, { at: [0, 0.34, 0.27], w: 0.185, h: 0.145 }, { at: [0, 0.33, 0.33], w: 0.13, h: 0.1 }], { sides: 18, ends: [0.01, 0.01], square: 2.3 }), (_x, y, z) => (z < 0.09 ? GOLD : z < 0.145 ? banner : mixed(DARK, SHELL, (y - 0.3) * 6)), { shine: 0.75, crisp: true });
    k.add(sweep([{ at: [0, 0.5, 0.17], w: 0.05, h: 0.055 }, { at: [0, 0.59, 0.225], w: 0.034, h: 0.038 }, { at: [0, 0.68, 0.31], w: 0.022 }, { at: [0, 0.73, 0.4], w: 0.002 }], { sides: 8, ends: ["open", "open"] }), (_x, y) => mixed(SHELL, TINE, (y - 0.53) * 5), { shine: 0.65 });
    both((s) => { for (let i = 0; i < 3; i++) limbs(k, s, i); });
    k.part("head", [0, 0.33, 0.3], () => {
      k.add(sweep([{ at: [0, 0.325, 0.29], w: 0.115, h: 0.09 }, { at: [0, 0.325, 0.36], w: 0.15, h: 0.1 }, { at: [0, 0.32, 0.43], w: 0.135, h: 0.082 }, { at: [0, 0.31, 0.48], w: 0.08, h: 0.05 }], { sides: 12, ends: [0.01, 0.02], square: 2.5 }), (_x, y) => (y > 0.33 ? SHELL : DARK), { shine: 0.65 });
      // A brow, the fire in its mouth, and feeding arms below.
      k.add(sweep([{ at: [-0.13, 0.385, 0.38], w: 0.018 }, { at: [0, 0.415, 0.42], w: 0.028 }, { at: [0.13, 0.385, 0.38], w: 0.018 }], { sides: 6, ends: [0.01, 0.01], side: [0, 0, 1] }), HORN, { shine: 0.5 });
      k.add(shape.ball(0.04, 8), 0xff8a24, { y: 0.292, z: 0.475, s: [1.2, 0.6, 0.8], glow: true });
      both((s) => {
        // Eyes that bulge at its sides, amber in a dark ring.
        k.add(shape.ball(0.048, 9), 0x2a1512, { x: s * 0.134, y: 0.343, z: 0.383, s: [0.7, 0.9, 1.1], shine: 0.6 });
        k.add(shape.ball(0.038, 9), 0xffb52e, { x: s * 0.146, y: 0.349, z: 0.39, s: [0.7, 0.8, 1], glow: true });
        k.add(sweep([{ at: [s * 0.05, 0.27, 0.46], w: 0.015 }, { at: [s * 0.06, 0.225, 0.505], w: 0.013 }, { at: [s * 0.025, 0.2, 0.525], w: 0.004 }], { sides: 5, ends: ["open", 0.003] }), LEG);
        jaw(k, s);
        // Feelers with a comb at the end.
        k.part(s > 0 ? FEELER_L : FEELER_R, [s * 0.12, 0.36, 0.44], () => {
          const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
          k.add(sweep([{ at: p(0.11, 0.35, 0.43), w: 0.012 }, { at: p(0.24, 0.43, 0.47), w: 0.009 }, { at: p(0.31, 0.4, 0.56), w: 0.01 }], { sides: 5, ends: ["open", 0.004] }), HORN);
          for (let i = 0; i < 3; i++) k.add(shape.box(0.014, 0.012, 0.055), AMBER, { x: s * (0.305 + i * 0.018), y: 0.403 - i * 0.004, z: 0.565 + i * 0.012, ry: s * 0.9 });
        });
      });
    });
  });
}
