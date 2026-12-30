// The Elder Wyrm (docs/art/models-3d.md, E): a red dragon on the wing, neck drawn up, claws down. It flies in every view,
// so it is built hovering: the hind claws just over the ground, the wings raised.
import { type Kit, shape } from "../kit";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import { nearBone } from "./pelt";
import { both, shade } from "./soldier";

const HIDE = 0xd0442a;
const BACK = 0x7d1f17;
const BELLY = 0xe6b066;
const HORN = 0xeadcbc;
const SKIN_DARK = 0x7a2219;
const SKIN_WARM = 0xf08c40;

const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The line of the back, tail to neck: height, distance forward, half width. */
type Spine = readonly (readonly [y: number, z: number, w: number])[];
const TAIL: Spine = [[0.47, -0.17, 0.118], [0.415, -0.27, 0.094], [0.345, -0.37, 0.071], [0.285, -0.475, 0.054], [0.25, -0.585, 0.041], [0.245, -0.695, 0.03], [0.275, -0.795, 0.02], [0.33, -0.875, 0.011]];
const TRUNK: Spine = [[0.415, -0.27, 0.094], [0.465, -0.18, 0.126], [0.52, -0.07, 0.148], [0.59, 0.045, 0.158], [0.665, 0.145, 0.142], [0.735, 0.215, 0.105], [0.795, 0.25, 0.08]];
const NECK: Spine = [[0.71, 0.195, 0.108], [0.775, 0.24, 0.086], [0.85, 0.262, 0.069], [0.92, 0.268, 0.059], [0.985, 0.28, 0.053], [1.035, 0.315, 0.05]];

const rings = (spine: Spine, narrow = 1, down = 0): Ring[] =>
  spine.map(([y, z, w], i) => {
    // `down` moves the ring towards the belly side of the line.
    const [a, b] = [spine[Math.max(0, i - 1)]!, spine[Math.min(spine.length - 1, i + 1)]!];
    const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dy, dz) * (b[1] >= a[1] || dy > 0 ? 1 : -1);
    return { at: [0, y - (dz / len) * w * down, z + (dy / len) * w * down] as V3, w: w * narrow, h: w * 1.04 * narrow };
  });

/** The hide: dark along the back, bright on the sides. */
const hide = (_x: number, _y: number, _z: number, n: { x: number; y: number; z: number }): number => mix(mix(HIDE, 0xe0582c, -n.y * 0.5), BACK, (n.y - n.z * 0.7 - 0.42) * 1.6);

/** Broad plates under neck and body, each lapping over the next. */
function scutes(k: Kit, spine: Spine, steps: number): void {
  const fine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (spine.length - 1);
    const j = Math.min(spine.length - 2, Math.floor(t));
    const f = t - j;
    fine.push([0, 1, 2].map((c) => spine[j]![c]! * (1 - f) + spine[j + 1]![c]! * f) as [number, number, number]);
  }
  const line = rings(fine, 0.68, 0.45);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    k.add(sweep([{ at: a.at, w: a.w * 1.0, h: a.w * 0.93 }, { at: lerp(a.at, b.at, 0.9), w: b.w * 1.05, h: b.w * 1.0 }], { sides: 9, ends: ["open", 0.004] }), i % 2 ? BELLY : shade(BELLY, 0.9), { shine: 0.15 });
  }
}

/** Spines along the back. */
function crest(k: Kit, spine: Spine, count: number, size: (t: number) => number, from = 0): void {
  for (let i = from; i < count; i++) {
    const t = ((i + 0.5) / count) * (spine.length - 1);
    const j = Math.min(spine.length - 2, Math.floor(t));
    const f = t - j;
    const [y, z, w] = [0, 1, 2].map((c) => spine[j]![c]! * (1 - f) + spine[j + 1]![c]! * f) as [number, number, number];
    const [dy, dz] = [spine[j + 1]![0] - spine[j]![0], spine[j + 1]![1] - spine[j]![1]];
    const slope = dz >= 0 ? Math.atan2(dy, dz) : Math.atan2(-dy, -dz);
    const s = size((i + 0.5) / count);
    const up: V3 = [0, Math.cos(slope), -Math.sin(slope)];
    k.add(shape.cone(s * 0.5, s * 1.5, 4), SKIN_DARK, { y: y + up[1] * (w + s * 0.42), z: z + up[2] * (w + s * 0.42), rx: -slope - 0.5, s: [0.42, 1, 1], facet: true });
  }
}

/** Three toes with claws, spread from `at` towards `way` (about the y axis) and down. */
function claws(k: Kit, at: V3, turn: number, tilt: number, size: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry: turn, rx: tilt, s: size }, () => {
    k.add(shape.ball(0.03, 6), HIDE, { s: [1.05, 0.8, 1.1] });
    for (const a of [-0.55, 0, 0.55]) {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      k.add(sweep([{ at: [x * 0.012, 0, z * 0.012], w: 0.017 }, { at: [x * 0.05, 0.008, z * 0.05], w: 0.0145 }, { at: [x * 0.078, -0.004, z * 0.078], w: 0.012 }], { sides: 5, ends: ["open", 0.006] }), HIDE);
      k.add(sweep([{ at: [x * 0.072, 0, z * 0.072], w: 0.011 }, { at: [x * 0.1, -0.006, z * 0.1], w: 0.0075 }, { at: [x * 0.118, -0.028, z * 0.118], w: 0.001 }], { sides: 4, ends: ["open", 0.001] }), HORN, { shine: 0.35 });
    }
    k.add(sweep([{ at: [0, 0, -0.018], w: 0.012 }, { at: [0, -0.008, -0.045], w: 0.008 }, { at: [0, -0.03, -0.058], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), HORN, { shine: 0.35 });
  });
}

function legs(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.085, 0.455, -0.16];
  const knee: V3 = [s * 0.155, 0.31, -0.045];
  const ankle: V3 = [s * 0.145, 0.165, -0.165];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(sweep([{ at: [s * 0.07, 0.5, -0.18], w: 0.05, h: 0.07 }, { at: [s * 0.115, 0.425, -0.13], w: 0.066, h: 0.088 }, { at: [s * 0.148, 0.345, -0.07], w: 0.047, h: 0.056 }, { at: knee, w: 0.034, h: 0.036 }], { sides: 10, ends: [0.02, 0.014] }), hide);
    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep([{ at: knee, w: 0.034, h: 0.037 }, { at: lerp(knee, ankle, 0.45), w: 0.032, h: 0.036 }, { at: ankle, w: 0.02, h: 0.022 }, { at: [s * 0.148, 0.085, -0.135], w: 0.019, h: 0.021 }], { sides: 8, ends: [0.01, 0.006] }), HIDE);
      claws(k, [s * 0.15, 0.066, -0.125], s * 0.2, 0.35, 1.05);
    });
  });
  const shoulder: V3 = [s * 0.115, 0.6, 0.14];
  const elbow: V3 = [s * 0.185, 0.485, 0.09];
  const wrist: V3 = [s * 0.165, 0.405, 0.215];
  k.part(s > 0 ? "legL" : "legR", shoulder, () => {
    k.add(sweep([{ at: [s * 0.1, 0.635, 0.145], w: 0.044, h: 0.056 }, { at: [s * 0.145, 0.555, 0.12], w: 0.044, h: 0.05 }, { at: elbow, w: 0.028, h: 0.03 }], { sides: 8, ends: [0.014, 0.014] }), hide);
    k.part(s > 0 ? "shinL" : "shinR", elbow, () => {
      k.add(sweep([{ at: elbow, w: 0.027 }, { at: lerp(elbow, wrist, 0.4), w: 0.028 }, { at: wrist, w: 0.018 }], { sides: 8, ends: [0.01, 0.006] }), HIDE);
      claws(k, [wrist[0], wrist[1] - 0.004, wrist[2] + 0.008], -s * 0.15, 0.85, 0.82);
    });
  });
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const root = at(0.095, 0.73, 0.1);
  const elbow = at(0.3, 0.955, -0.045);
  const wrist = at(0.475, 1.135, 0.085);
  const tips = [at(1.02, 1.235, -0.03), at(1.03, 0.905, -0.23), at(0.82, 0.655, -0.4), at(0.475, 0.545, -0.44)];
  const foot = at(0.075, 0.555, -0.17);
  // Fingers bow outwards a little.
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * [0.07, 0.055, 0.04, 0.03][i]!;
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  // Dark beside the bones, glowing between them.
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], 0.085);
  const web = (x: number, y: number, z: number): number => mix(mix(SKIN_DARK, SKIN_WARM, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) - 0.1) * 1.5), BACK, near(x, y, z) * 0.75);
  /** The skin between two edges: its hem cut in an arc, its middle hanging back. */
  const skin = (a: (t: number) => V3, b: (t: number) => V3, cut: number, sag: number): void => {
    const rows = [0, 0.2, 0.42, 0.62, 0.82, 1].map((t) =>
      [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((u) => {
        const arc = Math.sin(u * Math.PI);
        const p = lerp(a(t * (1 - cut * arc)), b(t * (1 - cut * arc)), u);
        return [p[0], p[1] - sag * arc * t * 0.4, p[2] - sag * arc * t] as V3;
      }),
    );
    if (s < 0) for (const r of rows) r.reverse();
    k.add(sheet(rows, 0.004), web);
  };
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: at(0.05, 0.68, 0.09), w: 0.055, h: 0.06 }, { at: at(0.15, 0.795, 0.055), w: 0.043, h: 0.05 }, { at: elbow, w: 0.026 }], { sides: 8, ends: [0.01, 0.012], side: [0, 0, 1] }), hide);
    k.add(sweep([{ at: elbow, w: 0.026 }, { at: lerp(elbow, wrist, 0.45), w: 0.026 }, { at: wrist, w: 0.02 }], { sides: 8, ends: [0.012, 0.012], side: [0, 0, 1] }), HIDE);
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) => k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t) => ({ at: finger(i, t), w: 0.0165 * (1 - t * 0.8) })), { sides: 5, ends: ["open", 0.012], side: [0, 0, 1] }), mix(HIDE, BACK, 0.35)));
      for (let i = 0; i < 3; i++) skin((t) => finger(i, t), (t) => finger(i + 1, t), [0.17, 0.2, 0.22][i]!, 0.05);
      // The claw on the wrist.
      k.add(sweep([{ at: wrist, w: 0.015 }, { at: at(0.485, 1.19, 0.12), w: 0.011 }, { at: at(0.47, 1.225, 0.165), w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), HORN, { shine: 0.35 });
      // The skin to the body follows the last finger on one side and the arm on the other.
      k.soft((x) => (Math.abs(x) - 0.13) / 0.3, () => {
        const arm = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        const rows = [0, 0.25, 0.5, 0.75, 1].map((t) =>
          [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((u) => {
            const hem = lerp(foot, tips[3]!, u);
            const down = u >= 0.999 ? finger(3, t) : lerp(arm(u), hem, t * (1 - 0.2 * Math.sin(u * Math.PI)));
            return [down[0], down[1], down[2] - 0.035 * Math.sin(u * Math.PI) * t] as V3;
          }),
        );
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), web);
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 1.03, 0.31], () => {
    k.group({ y: 1.052, z: 0.335, rx: 0.2, s: 1.24 }, () => {
      // Skull and upper jaw.
      k.add(sweep([{ at: [0, -0.004, -0.045], w: 0.036, h: 0.036 }, { at: [0, 0.012, 0], w: 0.054, h: 0.046 }, { at: [0, 0.014, 0.045], w: 0.05, h: 0.04 }, { at: [0, 0.008, 0.095], w: 0.034, h: 0.025 }, { at: [0, 0.007, 0.145], w: 0.033, h: 0.023 }, { at: [0, 0.004, 0.172], w: 0.024, h: 0.016 }], { sides: 10, ends: [0.01, 0.006], square: 2.5 }), hide);
      both((s) => {
        // Brows over glowing eyes, nostrils, teeth, horns.
        k.add(sweep([{ at: [s * 0.022, 0.05, 0.072], w: 0.008 }, { at: [s * 0.041, 0.052, 0.036], w: 0.0135 }, { at: [s * 0.056, 0.05, -0.012], w: 0.007 }], { sides: 5, ends: [0.004, 0.012] }), BACK);
        k.add(shape.ball(0.0115, 8), 0xffc62e, { x: s * 0.0445, y: 0.031, z: 0.043, s: [0.65, 0.9, 1.25], glow: true });
        k.add(shape.box(0.004, 0.017, 0.005), 0x1a0b08, { x: s * 0.052, y: 0.031, z: 0.046, ry: s * 0.3 });
        k.add(shape.ball(0.0085, 6), 0x2a0e0a, { x: s * 0.017, y: 0.022, z: 0.166, s: [0.8, 0.7, 1] });
        for (const [z, h] of [[0.06, 0.018], [0.09, 0.022], [0.118, 0.018], [0.15, 0.028]] as const) k.add(shape.cone(0.0065, h, 4), 0xf7efdc, { x: s * (0.03 - (z > 0.14 ? 0.008 : 0)), y: -0.018 - h * 0.3, z, rx: Math.PI });
        k.add(sweep([{ at: [s * 0.032, 0.04, -0.022], w: 0.019 }, { at: [s * 0.052, 0.076, -0.072], w: 0.0165 }, { at: [s * 0.068, 0.095, -0.135], w: 0.012 }, { at: [s * 0.072, 0.128, -0.195], w: 0.006 }, { at: [s * 0.066, 0.165, -0.225], w: 0.001 }], { sides: 7, ends: ["open", 0.001] }), (_x, y) => (y < 0.055 ? shade(HORN, 0.7) : HORN), { shine: 0.3 });
        k.add(sweep([{ at: [s * 0.045, 0, -0.012], w: 0.012 }, { at: [s * 0.075, -0.006, -0.05], w: 0.0085 }, { at: [s * 0.088, 0, -0.09], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), HORN, { shine: 0.3 });
        k.add(shape.cone(0.012, 0.045, 4), SKIN_DARK, { x: s * 0.048, y: -0.022, z: 0.0, rx: -1.9, rz: -s * 0.3 });
      });
      k.add(shape.cone(0.012, 0.04, 5), HORN, { y: 0.034, z: 0.15, rx: 0.15, shine: 0.3 });
      // Fire waits in the throat.
      k.add(sweep([{ at: [0, -0.016, 0.02], w: 0.026, h: 0.011 }, { at: [0, -0.017, 0.1], w: 0.02, h: 0.007 }, { at: [0, -0.017, 0.14], w: 0.012, h: 0.003 }], { sides: 6 }), 0xff8a24, { glow: true });
      k.part("jaw", [0, -0.012, 0.0], () => {
        k.group({ y: -0.014, rx: 0.3 }, () => {
          k.add(sweep([{ at: [0, -0.008, -0.02], w: 0.04, h: 0.02 }, { at: [0, -0.012, 0.04], w: 0.036, h: 0.018 }, { at: [0, -0.012, 0.1], w: 0.026, h: 0.0135 }, { at: [0, -0.008, 0.146], w: 0.019, h: 0.01 }], { sides: 8, ends: [0.01, 0.008], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.4 ? BELLY : HIDE));
          both((s) => {
            for (const [z, h] of [[0.075, 0.015], [0.105, 0.017], [0.138, 0.022]] as const) k.add(shape.cone(0.0055, h, 4), 0xf7efdc, { x: s * (0.022 - (z > 0.13 ? 0.008 : 0)), y: 0.006, z });
          });
          k.add(shape.cone(0.01, 0.038, 4), HORN, { y: -0.032, z: 0.12, rx: 2.8 });
        });
      });
    });
  });
}

export function elderWyrm(k: Kit): void {
  k.add(sweep(rings(TRUNK), { sides: 14, ends: ["open", "open"] }), hide, { shine: 0.18 });
  scutes(k, TRUNK, 9);
  crest(k, TRUNK, 7, (t) => 0.05 + Math.sin(t * Math.PI) * 0.018);
  k.part("neck", [0, 0.74, 0.21], () => {
    k.soft((_x, y) => (y - 0.72) / 0.16, () => {
      k.add(sweep(rings(NECK), { sides: 12, ends: ["open", 0.02] }), hide);
      scutes(k, NECK, 9);
      crest(k, NECK, 6, (t) => 0.055 - t * 0.012, 1);
    });
    head(k);
  });
  k.part("tail", [0, 0.44, -0.23], () => {
    k.soft((_x, _y, z) => (-0.2 - z) / 0.16, () => {
      k.add(sweep(rings(TAIL.slice(0, 5)), { sides: 12, ends: ["open", "open"] }), hide);
      crest(k, TAIL.slice(0, 5), 5, (t) => 0.05 - t * 0.014);
    });
    k.part("tailEnd", [0, 0.25, -0.56], () => {
      k.soft((_x, _y, z) => (-0.5 - z) / 0.16, () => k.add(sweep(rings(TAIL.slice(3)), { sides: 10, ends: ["open", 0.01] }), hide));
      k.soft((_x, _y, z) => (-0.5 - z) / 0.16, () => crest(k, TAIL.slice(3), 5, (t) => 0.036 - t * 0.014, 1));
      // The blade at the end of the tail.
      k.group({ y: 0.335, z: -0.88, rx: -2.15 }, () => k.add(sweep([{ at: [0, -0.02, 0], w: 0.008, h: 0.008 }, { at: [0, 0.03, 0], w: 0.062, h: 0.012 }, { at: [0, 0.07, 0], w: 0.036, h: 0.009 }, { at: [0, 0.14, 0], w: 0.002, h: 0.002 }], { sides: 4, ends: [0, 0.001] }), SKIN_DARK, { facet: true }));
    });
  });
  both((s) => {
    legs(k, s);
    wing(k, s);
  });
}
