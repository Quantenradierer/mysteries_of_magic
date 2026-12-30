// Giant Spiders (docs/art/models-3d.md, E): a hairy spider with a swollen body, red marks and pale fangs. Its eight legs take
// the sixteen free parts: `x1` to `x8` the legs (left and right in turn, from the front), `x9` to `x16` their lower halves.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { PartName, Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { about, between, grain } from "./nature";
import { flesh, lock, tone } from "./pelt";
import { both } from "./soldier";

const HIDE = 0x665a68;
const DARK = 0x453d4c;
const JOINT = 0xb8703f;
const RED = 0xe0412c;
const FANG = 0xf4ead2;

/** Each pair from the front: where it leaves the body, the way it points (from the front, in radians) and how far it reaches. */
const PAIRS = [{ z: 0.2, way: 0.52, reach: 0.38 }, { z: 0.14, way: 1.2, reach: 0.33 }, { z: 0.08, way: 1.85, reach: 0.34 }, { z: 0.02, way: 2.55, reach: 0.47 }] as const;
const upper = (pair: number, s: 1 | -1): PartName => `x${pair * 2 + (s > 0 ? 1 : 2)}` as PartName;
const lower = (pair: number, s: 1 | -1): PartName => `x${pair * 2 + (s > 0 ? 9 : 10)}` as PartName;

function leg(k: Kit, pair: number, s: 1 | -1): void {
  const { z, way, reach } = PAIRS[pair]!;
  const at = (t: number, y: number): V3 => [s * (0.085 + Math.sin(way) * reach * t), y, z + Math.cos(way) * reach * t];
  // Up in a bow to the knee, then out and down in a second one: the foot comes to the ground nearly upright.
  const [hip, thigh, high, knee] = [at(-0.02, 0.31), at(0.14, 0.43), at(0.34, 0.545), at(0.54, 0.565)];
  const [shank, ankle, toe, foot] = [at(0.76, 0.475), at(0.925, 0.285), at(0.975, 0.14), at(1, 0.004)];
  k.part(upper(pair, s), hip, () => {
    k.add(sweep([{ at: hip, w: 0.026 }, { at: thigh, w: 0.044 }, { at: high, w: 0.036 }, { at: knee, w: 0.025 }], { sides: 7, ends: [0.01, 0.02], side: [0, 1, 0] }), (x, y, z) => tone(JOINT, HIDE, Math.hypot(x - knee[0], y - knee[1], z - knee[2]) * 14 - 0.5), { shine: 0.15 });
    k.add(shape.ball(0.033, 6), JOINT, { x: knee[0], y: knee[1], z: knee[2] });
    // Hair stands off the thigh.
    for (const t of [0.15, 0.5, 0.85]) {
      const p = between(thigh, high, t);
      k.add(shape.cone(0.012, 0.075, 3), DARK, { x: p[0] - s * 0.01, y: p[1] + 0.045, z: p[2], rz: s * 0.5, facet: true });
    }
    k.part(lower(pair, s), knee, () => {
      k.add(flesh([{ at: knee, w: 0.024 }, { at: shank, w: 0.033 }, { at: ankle, w: 0.021 }, { at: toe, w: 0.0165 }, { at: foot, w: 0.004 }], 7, { sides: 6, ends: [0.01, 0.002], side: [0, 0, 1] }), (_x, y) => (Math.abs(y - 0.3) < 0.045 || Math.abs(y - 0.12) < 0.025 ? JOINT : y > 0.3 ? HIDE : DARK), { shine: 0.15 });
      for (const t of [0.3, 0.75]) {
        const p = between(shank, ankle, t);
        k.add(shape.cone(0.011, 0.07, 3), DARK, { x: p[0] + s * Math.sin(way) * 0.04, y: p[1] + 0.02, z: p[2] + Math.cos(way) * 0.04, rz: -s * 0.8 * Math.sin(way), rx: 0.8 * Math.cos(way), facet: true });
      }
    });
  });
}

function spider(k: Kit): void {
  k.add(sweep([{ at: [0, 0.32, -0.06], w: 0.06, h: 0.05 }, { at: [0, 0.32, 0.0], w: 0.115, h: 0.08 }, { at: [0, 0.325, 0.09], w: 0.135, h: 0.09 }, { at: [0, 0.32, 0.18], w: 0.105, h: 0.08 }], { sides: 14, ends: [0.01, 0.02] }), (x, y, z, n) => tone(tone(DARK, HIDE, n.y * 0.8 + 0.5), 0xa08478, n.y > 0.5 && Math.abs(Math.sin(Math.atan2(x, z - 0.05) * 4)) > 0.6 ? 0.55 : 0), { shine: 0.2 });
  // Short hair round the edge of the shield.
  both((s) => [0.02, 0.09, 0.16].forEach((z) => lock(k, { at: [s * 0.118, 0.345, z], out: [s, 0.5, 0] }, { long: 0.07, w: 0.02, flow: [s, 0.4, -0.7], lift: 0.4, colour: DARK, tip: 0x8d7a78 })));
  k.part("tail", [0, 0.34, -0.06], () => {
    // The swollen hind body: a red hourglass runs down its back.
    k.group({ y: 0.43, z: -0.27, rx: 0.28 }, () => {
      // Its poles lie fore and aft, so that the mark follows the rows of the ball.
      const mark = (x: number, y: number, z: number): boolean => { const l = Math.abs(z + 0.015); return y > 0.02 && l < 0.125 && Math.abs(Math.atan2(x / 0.185, y / 0.175)) < (l > 0.05 ? 0.52 : 0.26); };
      k.add(shape.ball(1, 24).rotateX(Math.PI / 2).scale(0.185, 0.175, 0.225), (x, y, z) => (mark(x, y, z) ? RED : tone(DARK, HIDE, (y + 0.08) * 9)), { crisp: true, shine: 0.12 });
      for (let i = 0; i < 46; i++) {
        const [a, h] = [i * 2.39996, 0.92 - (i / 46) * 1.35];
        const r = Math.sqrt(1 - h * h);
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        if (z > 0.62 || mark(x * 0.185, h * 0.175, z * 0.225)) continue;
        const long = 0.07 + grain(x, h, z) * 0.03;
        k.add(shape.cone(0.012, long, 3), i % 3 ? DARK : 0x8d7a78, { x: x * 0.195, y: h * 0.185, z: z * 0.235, rx: -0.5 - (1 - h) * 0.55, rz: -x * 1.1, facet: true });
      }
      k.add(shape.cone(0.03, 0.07, 5), DARK, { y: -0.03, z: -0.24, rx: -1.7 });
    });
  });
  k.part("head", [0, 0.31, 0.17], () => {
    k.add(sweep([{ at: [0, 0.315, 0.16], w: 0.09, h: 0.07 }, { at: [0, 0.315, 0.23], w: 0.085, h: 0.07 }, { at: [0, 0.3, 0.27], w: 0.06, h: 0.05 }], { sides: 10, ends: [0.01, 0.01] }), (_x, _y, _z, n) => tone(DARK, HIDE, n.y + 0.4), { shine: 0.15 });
    both((s) => {
      k.add(shape.ball(0.026, 8), 0xff4a38, { x: s * 0.03, y: 0.345, z: 0.268, glow: true });
      k.add(shape.ball(0.017, 6), 0xff4a38, { x: s * 0.068, y: 0.352, z: 0.242, glow: true });
      k.add(shape.ball(0.013, 6), 0xff4a38, { x: s * 0.042, y: 0.386, z: 0.23, glow: true });
      k.add(shape.gem(0.007), 0xfff0d0, { x: s * 0.034, y: 0.355, z: 0.292, glow: true });
      // Feelers.
      k.add(sweep([{ at: [s * 0.06, 0.28, 0.25], w: 0.018 }, { at: [s * 0.1, 0.29, 0.33], w: 0.02 }, { at: [s * 0.085, 0.2, 0.39], w: 0.013 }], { sides: 5, ends: ["open", 0.01], side: [0, 1, 0] }), JOINT);
    });
    k.part("jaw", [0, 0.29, 0.26], () => both((s) => {
      k.add(sweep([{ at: [s * 0.032, 0.3, 0.255], w: 0.032 }, { at: [s * 0.04, 0.245, 0.29], w: 0.033 }, { at: [s * 0.04, 0.215, 0.3], w: 0.022 }], { sides: 7, ends: [0.01, 0.006] }), (_x, y) => tone(JOINT, DARK, (y - 0.225) * 22), { shine: 0.25 });
      k.add(sweep([{ at: [s * 0.042, 0.222, 0.302], w: 0.019 }, { at: [s * 0.044, 0.165, 0.325], w: 0.014 }, { at: [s * 0.022, 0.11, 0.305], w: 0.001 }], { sides: 6, ends: ["open", 0.001] }), FANG, { shine: 0.4 });
    }));
  });
  both((s) => PAIRS.forEach((_, pair) => leg(k, pair, s)));
}

/** Two sets of four legs in turn: a leg is in one set with its neighbours' neighbours and the leg across of its neighbour. */
function scuttle(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.2);
  const a = (at * 2 + offset * 0.3) * TAU;
  const pose: Pose = { body: { y: Math.sin(a * 2) * 0.008 * k, rz: Math.sin(a) * 0.025 * k }, tail: { ry: Math.sin(a) * 0.07 * k, rx: Math.sin(a * 2) * 0.05 * k }, head: { ry: -Math.sin(a) * 0.06 * k } };
  for (const s of [1, -1] as const) for (let pair = 0; pair < 4; pair++) {
    // The pairs follow each other a little, so the legs ripple.
    const phase = a + ((pair + (s > 0 ? 0 : 1)) % 2) * Math.PI - pair * 0.35;
    const lift = Math.max(0, Math.cos(phase)) * k;
    pose[upper(pair, s)] = { ry: -s * Math.sin(phase) * 0.3 * k, rz: s * lift * 0.28 };
    pose[lower(pair, s)] = { rz: s * lift * 0.22 };
  }
  return pose;
}

/** Up with the front legs and the fangs, then down on the prey. */
function pounce(p: number): Pose {
  const rear = curve(p, [[0, 0], [0.36, -0.5], [0.42, -0.5], [0.57, 0.14], [0.68, 0.14], [1, 0]]);
  const up = curve(p, [[0, 0], [0.34, 1], [0.44, 1], [0.58, -0.1], [0.7, 0], [1, 0]]);
  const body = about(rear, 0.12, -0.25);
  const pose: Pose = { body: { ...body, z: (body.z ?? 0) + curve(p, [[0, 0], [0.36, -0.03], [0.57, 0.12], [0.68, 0.11], [1, 0]]) }, head: { rx: curve(p, [[0, 0], [0.36, -0.2], [0.57, 0.25], [1, 0]]) }, jaw: { rx: curve(p, [[0, 0], [0.34, -0.75], [0.46, -0.75], [0.6, 0.15], [1, 0]]) }, tail: { rx: -rear * 0.5 } };
  for (const s of [1, -1] as const) {
    pose[upper(0, s)] = { rx: -up * 0.55, rz: s * up * 0.25 };
    pose[lower(0, s)] = { rx: -up * 0.75 };
    pose[upper(1, s)] = { rx: -up * 0.2, rz: s * up * 0.35 };
    for (const pair of [2, 3]) pose[upper(pair, s)] = { rx: -rear * 0.8 };
  }
  return pose;
}

/** The front legs feel the ground, the hind body swells. */
function feel(p: number): Pose {
  const k = envelope(p, 1, 0.2);
  const s = Math.sin(p * TAU * 2);
  return { tail: { s: 1 + Math.sin(p * Math.PI) ** 2 * 0.05, rx: s * 0.05 * k }, x1: { rx: -Math.max(0, s) * 0.35 * k, rz: Math.max(0, s) * 0.12 * k }, x2: { rx: -Math.max(0, -s) * 0.35 * k, rz: -Math.max(0, -s) * 0.12 * k }, jaw: { rx: -Math.abs(s) * 0.3 * k }, head: { ry: s * 0.12 * k } };
}
export const GIANT_SPIDERS: Finished = { gait: { walk: "ride", strike: "bite", own: { walk: scuttle, strike: pounce, idle: feel } }, build: spider, plain: true };
