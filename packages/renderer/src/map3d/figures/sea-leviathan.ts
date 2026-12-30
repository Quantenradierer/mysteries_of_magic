// The Sea Leviathan (docs/art/models-3d.md, D): a turtle with a spiked shell and the neck and head of a dragon. Its belly lies
// just over y = 0 and its flippers spread flat, so it swims at the surface of the sea and drags itself over land in one pose.
// The rim of the shell is painted in the owner's colour.
import { type Kit, shape } from "../kit";
import { curve, drawnBack, envelope, letGo, TAU } from "../motion";
import type { Gait, Pose, Turn } from "../rig";
import { sheet, smooth, sweep, type V3 } from "../shapes";
import { between, mixed } from "./machines";
import { both, GOLD, shade } from "./soldier";

// The skin is a cold sea blue: it stands out on grass and against the green shell.
const HIDE = 0x86bcc0;
const BACK = 0x3f7690;
const BELLY = 0xeed596;
const SCUTE = 0x3f9565;
const SEAM = 0x2c5f45;
const HORN = 0xf0e2c0;

/** A flipper: `on` swings it forward, `up` lifts it, `tip` bends its blade up. */
const flipper = (s: 1 | -1, on: number, up: number): Turn => ({ ry: -s * on, rz: s * up });
function paddle(a: number, k: number): Pose {
  const out: Pose = {
    body: { y: (Math.sin(a * 2) * 0.012 + 0.014) * k, rz: Math.sin(a) * 0.035 * k, rx: Math.sin(a * 2 + 0.7) * 0.02 * k },
    neck: { rx: (0.12 + Math.sin(a * 2) * 0.06) * k, ry: Math.sin(a) * 0.06 * k },
    head: { rx: (-0.1 - Math.sin(a * 2) * 0.05) * k },
    tail: { ry: Math.sin(a) * 0.3 * k },
  };
  for (const [s, upper, lower, phase, reach] of [[1, "legL", "shinL", 0, 1], [-1, "legR", "shinR", Math.PI, 1], [1, "legBL", "shinBL", Math.PI, 0.75], [-1, "legBR", "shinBR", 0, 0.75]] as const) {
    const up = Math.max(0, Math.cos(a + phase)) * k;
    out[upper] = flipper(s, Math.sin(a + phase) * 0.42 * reach * k, up * 0.24);
    out[lower] = { rz: s * (up * 0.3 - Math.max(0, -Math.cos(a + phase)) * 0.06 * k) };
  }
  return out;
}

export const SEA_LEVIATHAN: Gait = {
  walk: "ride",
  strike: "bite",
  before: "breathe",
  own: {
    walk: (at, cells, offset) => paddle((at * 1.4 + offset * 0.2) * TAU, envelope(at, cells, 0.3)),
    // It breathes with the head held high: stretched out, it would hang over the enemy.
    before: (p) => {
      const [back, out] = [drawnBack(p), letGo(p)];
      return { body: { z: -back * 0.04, rx: -back * 0.05 }, neck: { rx: out * 0.06 - back * 0.42 }, head: { rx: out * 0.16 - back * 0.12 }, jaw: { rx: back * 0.3 + out * 0.5 }, legL: flipper(1, back * 0.2, 0), legR: flipper(-1, back * 0.2, 0) };
    },
    // The neck draws back with the jaws open, then shoots out.
    strike: (p) => {
      const out = curve(p, [[0, 0], [0.34, -1], [0.55, 1], [0.68, 0.9], [1, 0]]);
      return {
        body: { z: curve(p, [[0, 0], [0.34, -0.05], [0.56, 0.1], [0.7, 0.08], [1, 0]]), rx: out * 0.06, y: curve(p, [[0, 0], [0.34, 0.02], [0.6, 0], [1, 0]]) },
        neck: { rx: out < 0 ? out * 0.38 : out * 0.68 },
        head: { rx: out < 0 ? -out * 0.3 : -out * 0.5 },
        jaw: { rx: curve(p, [[0, 0], [0.3, 0.5], [0.5, 0.6], [0.6, 0], [1, 0]]) },
        legL: flipper(1, -out * 0.2, 0),
        legR: flipper(-1, -out * 0.2, 0),
        tail: { ry: Math.sin(p * TAU) * 0.3 * envelope(p, 1, 0.2) },
      };
    },
    // It pulls in its head and flippers.
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.25, 1], [0.45, 0.85], [1, 0]]);
      return { body: { y: -k * 0.012, z: -k * 0.04, rz: curve(p, [[0, 0], [0.25, 0.05], [0.6, -0.03], [1, 0]]) }, neck: { rx: -k * 0.2, z: -k * 0.13, y: -k * 0.08 }, head: { rx: k * 0.35 }, legL: flipper(1, -k * 0.4, 0), legR: flipper(-1, -k * 0.4, 0) };
    },
    idle: (p) => {
      const k = envelope(p, 1, 0.25);
      return { neck: { ry: Math.sin(p * TAU) * 0.35 * k, rx: 0.08 * k }, head: { ry: Math.sin(p * TAU) * 0.25 * k }, jaw: { rx: curve(p, [[0.55, 0], [0.7, 0.4], [0.85, 0], [1, 0]]) }, tail: { ry: -Math.sin(p * TAU) * 0.35 * k }, body: { y: Math.sin(p * TAU) ** 2 * 0.01 * k } };
    },
  },
};

const [WIDE, LONG, BASE, HIGH] = [0.41, 0.48, 0.17, 0.45];
/** The shell over the point (u, v) of a disc of radius 1; +v is its front. `out` lifts the point off it. */
function onShell(u: number, v: number, out = 0): V3 {
  const r = Math.min(1, Math.hypot(u, v));
  const h = (1 - r ** 2.2) ** 0.78;
  const grow = 1 + out / 0.4;
  return [u * WIDE * grow, BASE + h * HIGH * grow, v * LONG * grow];
}
const round = (deg: number, r = 0.93): [number, number] => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r];

/** The big plates: a row over the spine, and four down each side. */
const SPINE: readonly (readonly (readonly [number, number])[])[] = [
  [[0.16, 0.74], [0.3, 0.5], [0.21, 0.27], [-0.21, 0.27], [-0.3, 0.5], [-0.16, 0.74]],
  [[0.21, 0.27], [0.31, 0.04], [0.21, -0.2], [-0.21, -0.2], [-0.31, 0.04], [-0.21, 0.27]],
  [[0.21, -0.2], [0.3, -0.43], [0.16, -0.68], [-0.16, -0.68], [-0.3, -0.43], [-0.21, -0.2]],
  [[0.16, -0.68], round(169), round(180), round(191), [-0.16, -0.68]],
  [[-0.16, 0.74], round(-11), round(0), round(11), [0.16, 0.74]],
];
const SIDE: readonly (readonly (readonly [number, number])[])[] = [
  [[0.16, 0.74], round(11), round(29), round(47), [0.3, 0.5]],
  [[0.3, 0.5], round(47), round(68), round(89), [0.31, 0.04], [0.21, 0.27]],
  [[0.31, 0.04], round(89), round(109), round(130), [0.3, -0.43], [0.21, -0.2]],
  [[0.3, -0.43], round(130), round(150), round(169), [0.16, -0.68]],
];

/** A plate raised off the shell: its edge sunk in the seam, its middle flat. */
function scute(k: Kit, outline: readonly (readonly [number, number])[], colour: number, spike: number): void {
  const [cu, cv] = [0, 1].map((c) => outline.reduce((sum, p) => sum + p[c]!, 0) / outline.length) as [number, number];
  // A corner more on every edge, so that the plate follows the curve.
  const fine = outline.flatMap((p, i) => { const q = outline[(i + 1) % outline.length]!; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const]; });
  const row = (f: number, out: number): V3[] => { const r = fine.map(([u, v]) => onShell(cu + (u - cu) * f, cv + (v - cv) * f, out)); return [...r, r[0]!]; };
  const turning = outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]!; return sum + p[0] * q[1] - q[0] * p[1]; }, 0);
  const rows = [row(0.95, 0.002), row(0.8, 0.027), row(0.45, 0.034), row(0.02, 0.036)];
  if (turning > 0) rows.reverse();
  k.add(sheet(rows, 0), (x, _y, z) => { const u = x / WIDE / 1.05 - cu; const v = z / LONG / 1.05 - cv; return mixed(shade(colour, 1.22), colour, Math.hypot(u, v) * 5); }, { shine: 0.45 });
  if (spike === 0) return;
  // The spike leans back a little, away from the middle.
  const [a, b] = [onShell(cu, cv, 0.02), onShell(cu, cv, 0.02 + spike)];
  const tip: V3 = [b[0], b[1], b[2] - spike * 0.45];
  const mid = between(a, b, 0.5);
  k.add(sweep([{ at: a, w: spike * 0.42 }, { at: mid, w: spike * 0.24 }, { at: tip, w: 0.002 }], { sides: 7, ends: ["open", "open"], side: [0, 0, 1] }), (_x, y) => (y < a[1] + spike * 0.22 ? shade(HORN, 0.8) : HORN), { shine: 0.35 });
}

function shell(k: Kit, banner: number): void {
  const n = 24;
  const ring = (r: number, out: number): V3[] => Array.from({ length: n + 1 }, (_, i) => onShell(...round((i / n) * 360, r), out));
  k.add(sheet([ring(1, 0), ring(0.93, 0), ring(0.8, 0), ring(0.6, 0), ring(0.35, 0), ring(0.02, 0)], 0), SEAM);
  SPINE.forEach((o, i) => scute(k, o, SCUTE, [0.15, 0.19, 0.15, 0.08, 0][i]!));
  both((s) => SIDE.forEach((o, i) => scute(k, o.map(([u, v]) => [s * u, v] as const), shade(SCUTE, i % 2 ? 0.94 : 1.03), [0.085, 0.12, 0.12, 0.085][i]!)));
  // The rim: a plate for every step round, flaring out to a tooth.
  const count = 20;
  const at = (deg: number, r: number, y: number): V3 => { const [u, v] = round(deg, r); return [u * WIDE, y, v * LONG]; };
  for (let i = 0; i < count; i++) {
    const [a, m, b] = [0.04, 0.5, 0.96].map((t) => ((i + t) / count) * 360) as [number, number, number];
    const paint = i % 2 ? shade(banner, 0.86) : banner;
    k.add(sheet([[at(a, 1.12, BASE - 0.045), at(m, 1.23, BASE - 0.065), at(b, 1.12, BASE - 0.045)], [at(a, 1.07, BASE + 0.02), at(m, 1.09, BASE + 0.02), at(b, 1.07, BASE + 0.02)], [at(a, 0.93, BASE + 0.105), at(m, 0.935, BASE + 0.108), at(b, 0.93, BASE + 0.105)]], 0.016), paint, { shine: 0.35 });
  }
  k.add(sweep(Array.from({ length: 25 }, (_, i) => ({ at: at((i / 24) * 360, 0.945, BASE + 0.1), w: 0.013, h: 0.016 })), { sides: 5, ends: ["open", "open"] }), GOLD, { shine: 0.5 });
  // The belly plate.
  const under = (r: number, y: number): V3[] => Array.from({ length: 17 }, (_, i) => at(-(i / 16) * 360, r, y));
  k.add(sheet([under(1.09, BASE - 0.04), under(0.9, 0.05), under(0.7, 0.022), under(0.02, 0.018)].reverse(), 0), (_x, _y, z) => (Math.sin(z * 34) > 0 ? BELLY : shade(BELLY, 0.88)));
}

function limbs(k: Kit, s: 1 | -1, front: boolean): void {
  const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [hip, knee] = front ? [p(0.25, 0.13, 0.27), p(0.43, 0.125, 0.4)] : [p(0.22, 0.12, -0.3), p(0.33, 0.1, -0.43)];
  const paint = (_x: number, y: number): number => mixed(HIDE, BACK, (y - 0.12) * 12);
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    const w = front ? 0.085 : 0.075;
    k.add(sweep([{ at: hip, w, h: w }, { at: between(hip, knee, 0.55), w: w * 0.98, h: w * 0.85 }, { at: knee, w: w * 0.78, h: w * 0.62 }], { sides: 9, ends: ["open", 0.03], side: [0, 0, 1] }), paint);
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      // A broad blade that lies flat, with claws along its front edge.
      const blade = front
        ? [{ at: knee, w: 0.07, h: 0.05 }, { at: p(0.53, 0.07, 0.42), w: 0.1, h: 0.036 }, { at: p(0.62, 0.034, 0.37), w: 0.092, h: 0.024 }, { at: p(0.69, 0.022, 0.28), w: 0.06, h: 0.016 }, { at: p(0.72, 0.016, 0.2), w: 0.018, h: 0.01 }]
        : [{ at: knee, w: 0.06, h: 0.045 }, { at: p(0.4, 0.05, -0.49), w: 0.082, h: 0.03 }, { at: p(0.46, 0.024, -0.56), w: 0.066, h: 0.02 }, { at: p(0.5, 0.016, -0.62), w: 0.02, h: 0.012 }];
      k.add(sweep(blade, { sides: 8, ends: [0.02, 0.008], side: front ? [0.3 * s, 0, 1] : [1, 0, 0.6 * s] }), (_x, y) => mixed(HIDE, BACK, (0.05 - y) * 12));
      const claws: [V3, V3][] = front ? [[p(0.55, 0.05, 0.5), p(0.6, 0.012, 0.565)], [p(0.635, 0.035, 0.445), p(0.7, 0.008, 0.49)], [p(0.71, 0.022, 0.32), p(0.78, 0.004, 0.33)]] : [[p(0.45, 0.03, -0.49), p(0.525, 0.006, -0.5)], [p(0.5, 0.022, -0.57), p(0.565, 0.004, -0.6)]];
      for (const [a, b] of claws) k.add(sweep([{ at: a, w: 0.021 }, { at: between(a, b, 0.55), w: 0.015 }, { at: b, w: 0.001 }], { sides: 5, ends: [0.01, "open"], side: [0, 1, 0] }), HORN, { shine: 0.35 });
    });
  });
}

const NECK: readonly (readonly [y: number, z: number, w: number])[] = [[0.19, 0.3, 0.13], [0.25, 0.45, 0.122], [0.36, 0.555, 0.107], [0.49, 0.59, 0.094], [0.61, 0.59, 0.085], [0.7, 0.62, 0.08]];

function head(k: Kit): void {
  k.part("head", [0, 0.7, 0.6], () => k.group({ y: 0.745, z: 0.655, rx: 0.16, s: 1.75 }, () => {
    const hide = (_x: number, y: number, _z: number, n: { y: number }): number => (n.y > 0.55 && y > 0.02 ? BACK : HIDE);
    k.add(sweep([{ at: [0, -0.002, -0.05], w: 0.04, h: 0.04 }, { at: [0, 0.012, 0], w: 0.06, h: 0.05 }, { at: [0, 0.012, 0.045], w: 0.056, h: 0.043 }, { at: [0, 0.006, 0.095], w: 0.042, h: 0.03 }, { at: [0, 0.006, 0.14], w: 0.041, h: 0.028 }, { at: [0, 0, 0.168], w: 0.028, h: 0.019 }], { sides: 10, ends: [0.01, 0.006], square: 2.5 }), hide);
    // The hooked beak of a turtle over the snout, a short horn on it.
    k.add(sweep([{ at: [0, 0.018, 0.14], w: 0.034, h: 0.024 }, { at: [0, 0.006, 0.176], w: 0.025, h: 0.024 }, { at: [0, -0.03, 0.186], w: 0.003, h: 0.004 }], { sides: 7, ends: ["open", "open"] }), HORN, { shine: 0.35 });
    k.add(shape.cone(0.017, 0.06, 6), HORN, { y: 0.055, z: 0.11, rx: 0.25, shine: 0.35 });
    k.add(shape.box(0.05, 0.012, 0.13), 0xff8a24, { y: -0.022, z: 0.07, glow: true });
    both((s) => {
      k.add(sweep([{ at: [s * 0.026, 0.05, 0.078], w: 0.009 }, { at: [s * 0.048, 0.053, 0.038], w: 0.0145 }, { at: [s * 0.062, 0.05, -0.012], w: 0.008 }], { sides: 5, ends: [0.004, 0.012] }), BACK);
      k.add(shape.ball(0.0145, 8), 0xffd23c, { x: s * 0.0505, y: 0.029, z: 0.045, s: [0.65, 0.95, 1.2], glow: true });
      k.add(shape.box(0.004, 0.021, 0.0065), 0x16200e, { x: s * 0.0605, y: 0.029, z: 0.048, ry: s * 0.3 });
      k.add(sweep([{ at: [s * 0.034, 0.042, -0.02], w: 0.0215 }, { at: [s * 0.056, 0.084, -0.066], w: 0.018 }, { at: [s * 0.07, 0.108, -0.122], w: 0.012 }, { at: [s * 0.072, 0.148, -0.165], w: 0.001 }], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y < 0.066 ? shade(HORN, 0.75) : HORN), { shine: 0.3 });
      // A fin behind the cheek, and teeth.
      k.add(sheet([[[s * 0.05, 0.02, -0.012], [s * 0.05, -0.012, -0.002], [s * 0.044, -0.036, 0.006]], [[s * 0.115, 0.045, -0.062], [s * 0.095, 0.0, -0.06], [s * 0.115, -0.03, -0.05]], [[s * 0.15, 0.06, -0.085], [s * 0.11, -0.002, -0.085], [s * 0.13, -0.052, -0.07]]].map((r) => (s > 0 ? r : [...r].reverse()) as unknown as V3[]), 0.004), (x) => (Math.abs(x) > 0.09 ? 0xe9b44c : BACK));
      for (const [z, h] of [[0.055, 0.02], [0.09, 0.024], [0.125, 0.02]] as const) k.add(shape.cone(0.008, h, 4), 0xfbf4e2, { x: s * 0.036, y: -0.019 - h * 0.3, z, rx: Math.PI });
    });
    k.part("jaw", [0, -0.014, 0], () => k.group({ y: -0.016, rx: 0.16 }, () => {
      k.add(sweep([{ at: [0, -0.01, -0.022], w: 0.045, h: 0.024 }, { at: [0, -0.016, 0.04], w: 0.043, h: 0.021 }, { at: [0, -0.015, 0.1], w: 0.034, h: 0.017 }, { at: [0, -0.008, 0.152], w: 0.022, h: 0.011 }], { sides: 9, ends: [0.01, 0.008], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.35 ? BELLY : HIDE));
      both((s) => { for (const [z, h] of [[0.08, 0.018], [0.115, 0.018]] as const) k.add(shape.cone(0.007, h, 4), 0xfbf4e2, { x: s * 0.028, y: 0.007, z }); });
      // A beard of two barbels.
      both((s) => k.add(sweep([{ at: [s * 0.014, -0.028, 0.12], w: 0.009 }, { at: [s * 0.022, -0.065, 0.128], w: 0.006 }, { at: [s * 0.03, -0.095, 0.15], w: 0.001 }], { sides: 4, ends: ["open", "open"] }), HORN));
    }));
  }));
}

export function seaLeviathan(k: Kit, banner: number): void {
  k.group({ z: -0.09, s: 0.93 }, () => {
    shell(k, banner);
    both((s) => { limbs(k, s, true); limbs(k, s, false); });
    k.part("tail", [0, 0.12, -0.42], () => k.soft((_x, _y, z) => (-0.4 - z) / 0.12, () => {
      k.add(sweep([{ at: [0, 0.12, -0.38], w: 0.07, h: 0.06 }, { at: [0, 0.09, -0.52], w: 0.048, h: 0.042 }, { at: [0, 0.055, -0.64], w: 0.028 }, { at: [0, 0.05, -0.75], w: 0.004 }], { sides: 8, ends: ["open", 0.004] }), HIDE);
      for (const [y, z, h] of [[0.15, -0.5, 0.06], [0.105, -0.6, 0.05]] as const) k.add(shape.cone(h * 0.4, h, 4), SCUTE, { y, z, rx: -0.7, s: [0.5, 1, 1] });
    }));
    k.part("neck", [0, 0.25, 0.42], () => {
      k.soft((_x, y, z) => (z - 0.38 + (y - 0.25) * 0.5) / 0.16, () => {
        k.add(sweep(smooth(NECK.map(([y, z, w]) => ({ at: [0, y, z] as V3, w, h: w * 1.02 })), 10), { sides: 12, ends: ["open", 0.02] }), (_x, _y, _z, n) => mixed(HIDE, BACK, (n.y * 0.7 - n.z * 0.9 - 0.45) * 1.8));
        // Plates down the throat, each lapping over the next; fins up the nape.
        for (let i = 0; i < 10; i++) {
          const of = (t: number): readonly [number, number, number] => { const j = Math.min(NECK.length - 2, Math.floor(t)); const f = t - j; return [0, 1, 2].map((c) => NECK[j]![c]! * (1 - f) + NECK[j + 1]![c]! * f) as [number, number, number]; };
          const [a, b] = [of(0.7 + i * 0.42), of(0.7 + (i + 0.92) * 0.42)];
          const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
          const len = Math.hypot(dy, dz);
          const front = ([y, z, w]: readonly [number, number, number], f: number): { at: V3; w: number; h: number } => ({ at: [0, y - (dz / len) * w * 0.42, z + (dy / len) * w * 0.42], w: w * 0.7 * f, h: w * 0.66 * f });
          k.add(sweep([front(a, 0.97), front(b, 1.04)], { sides: 9, ends: ["open", 0.004] }), i % 2 ? BELLY : shade(BELLY, 0.9));
          if (i > 1 && i % 2 === 0) k.add(shape.cone(0.034, 0.09, 4), SCUTE, { y: a[0] + (dz / len) * a[2] * 1.12, z: a[1] - (dy / len) * a[2] * 1.12, rx: -Math.atan2(dy, dz) - 0.35, s: [0.4, 1, 1], facet: true });
        }
      });
      head(k);
    });
  });
}
