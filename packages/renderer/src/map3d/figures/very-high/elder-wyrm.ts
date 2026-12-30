// Very-high-detail Elder Wyrm: ancient red dragon with densely sculpted osteoderm back armour,
// segmented snout-to-crown ridge plates, annulated swept horns, heavy brow ridges & eyelids over glowing golden slit-pupil eyes,
// interlocking fangs, fiery throat embers, continuous beveled throat-to-tail belly scutes, armored forelimbs and hindlegs with toe scutes,
// tendon-veined billowing wing membranes with finger tips, and a multi-layered bladed tail spade.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { flesh, followsFinger, nearBone, tone } from "../pelt";
import { both } from "../soldier";

const HIDE = 0xd0442a;
const HIDE_BRIGHT = 0xe45c30;
const BACK = 0x7d1f17;
const SCALE_DARK = 0x611610;
const BELLY = 0xe8b66c;
const BELLY_DARK = 0xc99248;
const HORN = 0xeadcbc;
const HORN_DARK = 0xb59f7a;
const SKIN_DARK = 0x7a2219;
const SKIN_WARM = 0xf08c40;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sample = (count: number): number[] => Array.from({ length: count }, (_, i) => i / (count - 1));

type Spine = readonly (readonly [y: number, z: number, w: number])[];
const TAIL: Spine = [[0.47, -0.17, 0.118], [0.415, -0.27, 0.094], [0.345, -0.37, 0.071], [0.285, -0.475, 0.054], [0.25, -0.585, 0.041], [0.245, -0.695, 0.03], [0.275, -0.795, 0.02], [0.33, -0.875, 0.011]];
const TRUNK: Spine = [[0.415, -0.27, 0.094], [0.465, -0.18, 0.126], [0.52, -0.07, 0.148], [0.59, 0.045, 0.158], [0.665, 0.145, 0.142], [0.735, 0.215, 0.105], [0.795, 0.25, 0.08]];
const NECK: Spine = [[0.71, 0.195, 0.108], [0.775, 0.24, 0.086], [0.85, 0.262, 0.069], [0.92, 0.268, 0.059], [0.985, 0.28, 0.053], [1.035, 0.315, 0.05]];

const rings = (spine: Spine, narrow = 1, down = 0): Ring[] =>
  spine.map(([y, z, w], i) => {
    const [a, b] = [spine[Math.max(0, i - 1)]!, spine[Math.min(spine.length - 1, i + 1)]!];
    const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dy, dz) * (b[1] >= a[1] || dy > 0 ? 1 : -1) || 1;
    return { at: [0, y - (dz / len) * w * down, z + (dy / len) * w * down] as V3, w: w * narrow, h: w * 1.04 * narrow };
  });

const hide: Paint = (x, y, z, n) => {
  const scaleMod = Math.sin(z * 115 + Math.abs(x) * 70 + y * 60) * 0.09 + Math.sin(z * 260 - Math.abs(x) * 180) * 0.04;
  return tone(tone(HIDE, HIDE_BRIGHT, -n.y * 0.5), BACK, (n.y - n.z * 0.7 - 0.42) * 1.6 + scaleMod);
};

/** Overlapping beveled ventral armour scutes along chest, throat and tail underside. */
function scutes(k: Kit, spine: Spine, steps: number, wide = 0.72, down = 0.54): void {
  const fine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (spine.length - 1);
    const j = Math.min(spine.length - 2, Math.floor(t));
    const f = t - j;
    fine.push([0, 1, 2].map((c) => spine[j]![c]! * (1 - f) + spine[j + 1]![c]! * f) as [number, number, number]);
  }
  const line = rings(fine, wide, down);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    k.add(
      sweep(
        smooth(
          [
            { at: a.at, w: a.w * 0.96, h: a.w * 0.82 },
            { at: lerp(a.at, b.at, 0.48), w: (a.w + b.w) * 0.52, h: (a.w + b.w) * 0.45 },
            { at: lerp(a.at, b.at, 0.92), w: b.w * 1.08, h: b.w * 0.94 },
          ],
          5,
        ),
        { sides: 24, ends: ["open", 0.004], square: 2.3 },
      ),
      i % 2 ? BELLY : BELLY_DARK,
      { shine: 0.2 },
    );
  }
}

/** Overlapping sculpted dorsal osteoderm plates running smoothly down the back, neck, and tail. */
function dorsalPlates(k: Kit, spine: Spine, steps: number, wide = 0.52, raise = 0.62): void {
  const fine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (spine.length - 1);
    const j = Math.min(spine.length - 2, Math.floor(t));
    const f = t - j;
    fine.push([0, 1, 2].map((c) => spine[j]![c]! * (1 - f) + spine[j + 1]![c]! * f) as [number, number, number]);
  }
  const line = rings(fine, wide, -raise);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    k.add(
      sweep(
        smooth(
          [
            { at: a.at, w: a.w * 1.06, h: a.w * 0.56 },
            { at: lerp(a.at, b.at, 0.45), w: (a.w + b.w) * 0.52, h: (a.w + b.w) * 0.28 },
            { at: lerp(a.at, b.at, 0.92), w: b.w * 0.95, h: b.w * 0.48 },
          ],
          5,
        ),
        { sides: 18, ends: ["open", "open"], square: 2.4 },
      ),
      i % 2 ? BACK : SCALE_DARK,
      { shine: 0.28 },
    );
  }
}

/** Curved sculpted dorsal crest spines along the spine with basal collars and horn highlights. */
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
    k.group({ y: y + up[1] * w * 0.88, z: z + up[2] * w * 0.88, rx: -slope - 0.44 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.006, 0], w: s * 0.42, h: s * 0.74 },
              { at: [0, s * 0.16, -s * 0.015], w: s * 0.34, h: s * 0.64 },
              { at: [0, s * 0.44, -s * 0.06], w: s * 0.26, h: s * 0.5 },
              { at: [0, s * 1.0, -s * 0.26], w: s * 0.14, h: s * 0.3 },
              { at: [0, s * 1.62, -s * 0.52], w: 0.002, h: 0.003 },
            ],
            12,
          ),
          { sides: 20, ends: ["open", "open"] },
        ),
        (_x, py) => (py < s * 0.28 ? BACK : tone(SKIN_DARK, HORN_DARK, py / (s * 1.4))),
        { shine: 0.28 },
      );
    });
  }
}

/** Articulated 3-toed foot + rear dewclaw with scaled toes, dorsal toe scutes, and curved 20-sided talons. */
function claws(k: Kit, at: V3, turn: number, tilt: number, size: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry: turn, rx: tilt, s: size }, () => {
    k.add(new SphereGeometry(0.032, 24, 18), HIDE, { s: [1.08, 0.82, 1.12] });
    for (const a of [-0.55, 0, 0.55]) {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      k.add(
        sweep(
          smooth(
            [
              { at: [x * 0.012, 0, z * 0.012], w: 0.018 },
              { at: [x * 0.038, 0.007, z * 0.038], w: 0.016 },
              { at: [x * 0.062, 0.006, z * 0.062], w: 0.014 },
              { at: [x * 0.082, -0.004, z * 0.082], w: 0.012 },
            ],
            14,
          ),
          { sides: 20, ends: ["open", 0.006] },
        ),
        (_px, py) => tone(BACK, HIDE, py * 40 + 0.5),
      );
      // Overlapping dorsal toe scute bands.
      for (const u of [0.28, 0.52, 0.76]) {
        const d0 = 0.012 + u * 0.062;
        const d1 = d0 + 0.012;
        k.add(
          sweep(
            [
              { at: [x * d0, 0.011, z * d0], w: 0.015, h: 0.007 },
              { at: [x * d1, 0.008, z * d1], w: 0.013, h: 0.006 },
            ],
            { sides: 12, ends: ["open", "open"] },
          ),
          BACK,
          { shine: 0.22 },
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [x * 0.074, 0, z * 0.074], w: 0.012 },
              { at: [x * 0.106, -0.007, z * 0.106], w: 0.0078 },
              { at: [x * 0.126, -0.031, z * 0.126], w: 0.0012 },
            ],
            12,
          ),
          { sides: 20, ends: ["open", 0.001] },
        ),
        (_px, py) => tone(HORN, HORN_DARK, -py * 25),
        { shine: 0.4 },
      );
    }
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0, -0.018], w: 0.0125 },
            { at: [0, -0.008, -0.048], w: 0.0085 },
            { at: [0, -0.034, -0.062], w: 0.0012 },
          ],
          10,
        ),
        { sides: 18, ends: ["open", 0.001] },
      ),
      HORN,
      { shine: 0.38 },
    );
  });
}

function legs(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.085, 0.455, -0.16];
  const knee: V3 = [s * 0.155, 0.31, -0.045];
  const ankle: V3 = [s * 0.145, 0.165, -0.165];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(
      flesh(
        [
          { at: [s * 0.07, 0.5, -0.18], w: 0.051, h: 0.072 },
          { at: [s * 0.115, 0.425, -0.13], w: 0.067, h: 0.09 },
          { at: [s * 0.148, 0.345, -0.07], w: 0.048, h: 0.058 },
          { at: knee, w: 0.035, h: 0.037 },
        ],
        36,
        { sides: 40, ends: ["open", 0.014] },
      ),
      hide,
      { shine: 0.16 },
    );
    // Continuous sleek thigh armor ridge.
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.148, 0.45, -0.135], w: 0.018, h: 0.036 },
            { at: [s * 0.168, 0.39, -0.095], w: 0.016, h: 0.028 },
            { at: [s * 0.162, 0.33, -0.055], w: 0.012, h: 0.02 },
          ],
          18,
        ),
        { sides: 16, ends: ["open", 0.004] },
      ),
      (_x, y) => tone(BACK, HIDE, (0.45 - y) * 3),
      { shine: 0.22 },
    );
    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(shape.rock(0.024, 2), BACK, { x: knee[0] + s * 0.004, y: knee[1] + 0.005, z: knee[2] + 0.025, s: [0.9, 1.15, 0.7] });
      k.add(
        sweep(
          smooth(
            [
              { at: knee, w: 0.035, h: 0.038 },
              { at: lerp(knee, ankle, 0.45), w: 0.033, h: 0.037 },
              { at: ankle, w: 0.021, h: 0.023 },
              { at: [s * 0.148, 0.085, -0.135], w: 0.02, h: 0.022 },
            ],
            32,
          ),
          { sides: 36, ends: ["open", 0.006] },
        ),
        (_x, y, z) => tone(HIDE, BACK, (z > -0.1 ? 0.3 : 0.05) + Math.sin(y * 115) * 0.1),
        { shine: 0.15 },
      );
      // Front shin overlapping curved scale plates + hock spur.
      for (let i = 0; i < 6; i++) {
        const p = lerp(knee, ankle, 0.12 + i * 0.14);
        k.add(
          sweep(
            smooth(
              [
                { at: [p[0], p[1] + 0.013, p[2] + 0.015], w: 0.017, h: 0.008 },
                { at: [p[0], p[1], p[2] + 0.021], w: 0.015, h: 0.007 },
                { at: [p[0], p[1] - 0.011, p[2] + 0.023], w: 0.013, h: 0.005 },
              ],
              4,
            ),
            { sides: 16, ends: ["open", 0.002] },
          ),
          (_x, y) => tone(HIDE, BACK, 0.35 + (p[1] - y) * 14),
          { shine: 0.22 },
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.145, 0.17, -0.178], w: 0.011 },
              { at: [s * 0.145, 0.155, -0.218], w: 0.006 },
              { at: [s * 0.145, 0.14, -0.242], w: 0.0015 },
            ],
            10,
          ),
          { sides: 18, ends: ["open", "open"] },
        ),
        HORN_DARK,
        { shine: 0.28 },
      );
      claws(k, [s * 0.15, 0.066, -0.125], s * 0.2, 0.35, 1.1);
    });
  });

  const shoulder: V3 = [s * 0.115, 0.6, 0.14];
  const elbowAt: V3 = [s * 0.185, 0.485, 0.09];
  const wrist: V3 = [s * 0.165, 0.405, 0.215];
  k.part(s > 0 ? "legL" : "legR", shoulder, () => {
    k.add(
      flesh(
        [
          { at: [s * 0.1, 0.635, 0.145], w: 0.045, h: 0.058 },
          { at: [s * 0.145, 0.555, 0.12], w: 0.046, h: 0.052 },
          { at: elbowAt, w: 0.029, h: 0.031 },
        ],
        30,
        { sides: 36, ends: ["open", 0.014] },
      ),
      hide,
      { shine: 0.16 },
    );
    k.part(s > 0 ? "shinL" : "shinR", elbowAt, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: elbowAt, w: 0.028 },
              { at: lerp(elbowAt, wrist, 0.4), w: 0.029 },
              { at: wrist, w: 0.019 },
            ],
            28,
          ),
          { sides: 34, ends: ["open", 0.006] },
        ),
        HIDE,
        { shine: 0.15 },
      );
      // Forearm overlapping curved scale plates + elbow spur.
      for (let i = 0; i < 5; i++) {
        const p = lerp(elbowAt, wrist, 0.16 + i * 0.16);
        k.add(
          sweep(
            smooth(
              [
                { at: [p[0], p[1] + 0.012, p[2] + 0.012], w: 0.014, h: 0.007 },
                { at: [p[0], p[1] + 0.002, p[2] + 0.016], w: 0.013, h: 0.006 },
                { at: [p[0], p[1] - 0.008, p[2] + 0.019], w: 0.011, h: 0.005 },
              ],
              4,
            ),
            { sides: 16, ends: ["open", 0.002] },
          ),
          (_x, y) => tone(HIDE, BACK, 0.3 + (p[1] - y) * 14),
          { shine: 0.22 },
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: elbowAt, w: 0.01 },
              { at: [elbowAt[0] + s * 0.008, elbowAt[1] - 0.01, elbowAt[2] - 0.038], w: 0.0045 },
              { at: [elbowAt[0] + s * 0.01, elbowAt[1] - 0.016, elbowAt[2] - 0.058], w: 0.0015 },
            ],
            10,
          ),
          { sides: 16, ends: ["open", "open"] },
        ),
        HORN_DARK,
      );
      claws(k, [wrist[0], wrist[1] - 0.004, wrist[2] + 0.008], -s * 0.15, 0.85, 0.88);
    });
  });
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const root = at(0.095, 0.73, 0.1);
  const elbowAt = at(0.3, 0.955, -0.045);
  const wrist = at(0.475, 1.135, 0.085);
  const tips = [at(1.02, 1.235, -0.03), at(1.03, 0.905, -0.23), at(0.82, 0.655, -0.4), at(0.475, 0.545, -0.44)];
  const foot = at(0.075, 0.555, -0.17);
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * [0.07, 0.055, 0.04, 0.03][i]!;
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbowAt], [elbowAt, wrist]], 0.09);
  const web: Paint = (x, y, z) => {
    const dist = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]);
    const vein = Math.max(0, Math.sin(dist * 70) * 0.09);
    return tone(tone(SKIN_DARK, SKIN_WARM, (dist - 0.1) * 1.5 + vein), BACK, near(x, y, z) * 0.75);
  };
  const alongT = sample(22);
  const acrossU = sample(25);
  const skin = (a: (t: number) => V3, b: (t: number) => V3, cut: number, sag: number): void => {
    const rows = alongT.map((t) =>
      acrossU.map((u) => {
        const arc = Math.sin(u * Math.PI);
        const ripple = Math.sin(u * Math.PI * 3) * 0.004 * t;
        const p = lerp(a(t * (1 - cut * arc)), b(t * (1 - cut * arc)), u);
        return [p[0], p[1] - sag * arc * t * 0.4 + ripple, p[2] - sag * arc * t] as V3;
      }),
    );
    if (s < 0) for (const r of rows) r.reverse();
    k.add(sheet(rows, 0.0045), web, { thin: 0.42 });
    // Scalloped trailing-edge border cord & raised branching tendon ribs on upper side of membrane.
    k.add(
      sweep(
        acrossU.map((u) => {
          const arc = Math.sin(u * Math.PI);
          const p = lerp(a(1 - cut * arc), b(1 - cut * arc), u);
          return { at: [p[0], p[1] - sag * arc * 0.4, p[2] - sag * arc] as V3, w: 0.0048 };
        }),
        { sides: 12, ends: ["open", "open"], side: [0, 0, 1] },
      ),
      SKIN_DARK,
    );
    for (const u of [0.22, 0.36, 0.5, 0.64, 0.78]) {
      k.add(
        sweep(
          sample(10).map((r) => {
            const t = 0.06 + r * 0.9;
            const arc = Math.sin(u * Math.PI);
            const p = lerp(a(t * (1 - cut * arc)), b(t * (1 - cut * arc)), u);
            return { at: [p[0], p[1] - sag * arc * t * 0.4 + 0.0022, p[2] - sag * arc * t] as V3, w: 0.0045 * (1 - t * 0.65) };
          }),
          { sides: 10, ends: ["open", "open"], side: [0, 0, 1] },
        ),
        SKIN_DARK,
      );
    }
  };
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: at(0.05, 0.68, 0.09), w: 0.056, h: 0.062 },
            { at: at(0.15, 0.795, 0.055), w: 0.044, h: 0.052 },
            { at: elbowAt, w: 0.028 },
            { at: lerp(elbowAt, wrist, 0.45), w: 0.028 },
            { at: wrist, w: 0.022 },
          ],
          44,
        ),
        { sides: 40, ends: ["open", 0.012], side: [0, 0, 1] },
      ),
      hide,
      { shine: 0.14 },
    );
    // Continuous sleek armoured leading-edge ridge along wing arm.
    k.add(
      sweep(
        smooth(
          [
            { at: lerp(root, elbowAt, 0.15), w: 0.014, h: 0.018 },
            { at: lerp(root, elbowAt, 0.55), w: 0.012, h: 0.016 },
            { at: [elbowAt[0], elbowAt[1] + 0.012, elbowAt[2] + 0.012], w: 0.01, h: 0.013 },
          ],
          20,
        ),
        { sides: 16, ends: ["open", 0.004], side: [0, 0, 1] },
      ),
      BACK,
      { shine: 0.22 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: elbowAt, w: 0.016 },
            { at: [elbowAt[0] - s * 0.016, elbowAt[1] + 0.01, elbowAt[2] - 0.045], w: 0.008 },
            { at: [elbowAt[0] - s * 0.02, elbowAt[1] + 0.012, elbowAt[2] - 0.072], w: 0.002 },
          ],
          10,
        ),
        { sides: 18, ends: ["open", "open"] },
      ),
      HORN_DARK,
      { shine: 0.28 },
    );
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      k.add(new SphereGeometry(0.022, 24, 18), HIDE, { x: wrist[0], y: wrist[1], z: wrist[2] });
      tips.forEach((tip, i) => {
        k.add(
          sweep(
            sample(19).map((t) => {
              const knuckle = Math.abs(t - 0.34) < 0.035 || Math.abs(t - 0.72) < 0.035 ? 1.24 : 1;
              return { at: finger(i, t), w: 0.0175 * (1 - t * 0.8) * knuckle };
            }),
            { sides: 22, ends: ["open", 0.01], side: [0, 0, 1] },
          ),
          tone(HIDE, BACK, 0.42),
        );
        // Small horned bone tip on each wing finger.
        const pre = finger(i, 0.94);
        k.add(
          sweep(
            smooth(
              [
                { at: pre, w: 0.005 },
                { at: [tip[0] + s * 0.012, tip[1] - 0.006, tip[2] - 0.01], w: 0.0012 },
              ],
              5,
            ),
            { sides: 12, ends: ["open", "open"], side: [0, 0, 1] },
          ),
          HORN_DARK,
        );
      });
      for (let i = 0; i < 3; i++) skin((t) => finger(i, t), (t) => finger(i + 1, t), [0.17, 0.2, 0.22][i]!, 0.05);
      // Curved thumb claw at the wrist.
      k.add(
        sweep(
          smooth(
            [
              { at: wrist, w: 0.016 },
              { at: at(0.485, 1.19, 0.12), w: 0.0115 },
              { at: at(0.47, 1.23, 0.168), w: 0.0015 },
            ],
            12,
          ),
          { sides: 18, ends: ["open", 0.001] },
        ),
        (_x, y) => tone(HORN_DARK, HORN, (y - wrist[1]) * 12),
        { shine: 0.38 },
      );
      // Flank membrane following last finger and arm without tearing at the elbow.
      k.soft(followsFinger([foot, root, elbowAt, wrist], (t) => finger(3, t)), () => {
        const arm = (u: number): V3 => (u < 0.5 ? lerp(root, elbowAt, u * 2) : lerp(elbowAt, wrist, u * 2 - 1));
        const rows = alongT.map((t) =>
          acrossU.map((u) => {
            const hem = lerp(foot, tips[3]!, u);
            const down = u >= 0.999 ? finger(3, t) : lerp(arm(u), hem, t * (1 - 0.2 * Math.sin(u * Math.PI)));
            return [down[0], down[1], down[2] - 0.035 * Math.sin(u * Math.PI) * t] as V3;
          }),
        );
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.0045), web, { thin: 0.42 });
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 1.03, 0.31], () => {
    k.group({ y: 1.052, z: 0.335, rx: 0.2, s: 1.24 }, () => {
      // Sculpted cranium, heavy cheeks, and armoured upper snout.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.004, -0.045], w: 0.036, h: 0.036 },
              { at: [0, 0.012, 0], w: 0.055, h: 0.047 },
              { at: [0, 0.014, 0.045], w: 0.051, h: 0.041 },
              { at: [0, 0.008, 0.095], w: 0.035, h: 0.026 },
              { at: [0, 0.007, 0.145], w: 0.034, h: 0.024 },
              { at: [0, 0.004, 0.174], w: 0.025, h: 0.017 },
            ],
            45,
          ),
          { sides: 48, ends: [0.01, 0.006], square: 2.5 },
        ),
        hide,
        { shine: 0.15 },
      );
      // Continuous sculpted snout-to-crown armor ridge plate.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.053, -0.01], w: 0.022, h: 0.01 },
              { at: [0, 0.052, 0.04], w: 0.018, h: 0.009 },
              { at: [0, 0.033, 0.095], w: 0.014, h: 0.008 },
              { at: [0, 0.026, 0.142], w: 0.012, h: 0.008 },
            ],
            24,
          ),
          { sides: 20, ends: [0.006, 0.004] },
        ),
        (_x, _y, z) => tone(BACK, HIDE, (z + 0.01) * 4),
        { shine: 0.24 },
      );
      // Nasal horn.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.022, 0.146], w: 0.013, h: 0.015 },
              { at: [0, 0.042, 0.154], w: 0.008, h: 0.01 },
              { at: [0, 0.066, 0.15], w: 0.002, h: 0.002 },
            ],
            12,
          ),
          { sides: 20, ends: ["open", 0.001] },
        ),
        (_x, y) => tone(HORN_DARK, HORN, (y - 0.02) * 24),
        { shine: 0.36 },
      );
      both((s) => {
        // Raised heavy brow ridge + secondary brow hornlets.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.022, 0.05, 0.072], w: 0.0085 },
                { at: [s * 0.042, 0.053, 0.036], w: 0.014 },
                { at: [s * 0.057, 0.05, -0.012], w: 0.0075 },
              ],
              24,
            ),
            { sides: 22, ends: [0.004, 0.012] },
          ),
          BACK,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.044, 0.054, 0.028], w: 0.008 },
                { at: [s * 0.056, 0.068, 0.008], w: 0.005 },
                { at: [s * 0.064, 0.078, -0.012], w: 0.0015 },
              ],
              10,
            ),
            { sides: 16, ends: ["open", "open"] },
          ),
          HORN_DARK,
        );
        // Large glowing fiery amber eye + bright core + slit pupil.
        k.add(new SphereGeometry(0.0135, 24, 18), 0xffc62e, { x: s * 0.046, y: 0.031, z: 0.043, s: [0.7, 0.96, 1.3], glow: true });
        k.add(new SphereGeometry(0.0082, 20, 14), 0xfff099, { x: s * 0.049, y: 0.031, z: 0.044, s: [0.55, 0.85, 1.1], glow: true });
        k.add(shape.box(0.0042, 0.018, 0.005), 0x1a0b08, { x: s * 0.054, y: 0.031, z: 0.046, ry: s * 0.3 });
        // Nostril recess & ridge.
        k.add(new SphereGeometry(0.009, 18, 14), 0x2a0e0a, { x: s * 0.017, y: 0.022, z: 0.166, s: [0.8, 0.7, 1] });
        // 6 sculpted upper teeth per side.
        for (const [z, r, h] of [[0.046, 0.0046, 0.014], [0.064, 0.0066, 0.02], [0.088, 0.0068, 0.023], [0.114, 0.0056, 0.018], [0.136, 0.0052, 0.016], [0.154, 0.0074, 0.029]] as const) {
          const tx = s * (z > 0.145 ? 0.022 : 0.031);
          k.add(
            sweep(
              smooth(
                [
                  { at: [tx, -0.012, z], w: r },
                  { at: [tx * 0.95, -0.012 - h * 0.55, z + 0.001], w: r * 0.6 },
                  { at: [tx * 0.9, -0.012 - h, z - 0.002], w: 0.0012 },
                ],
                8,
              ),
              { sides: 14, ends: ["open", 0.001] },
            ),
            0xf7efdc,
            { shine: 0.28 },
          );
        }
        // Annulated primary crown horns.
        const mainHorn = smooth(
          [
            { at: [s * 0.032, 0.04, -0.022], w: 0.02 },
            { at: [s * 0.052, 0.076, -0.072], w: 0.0165 },
            { at: [s * 0.068, 0.095, -0.135], w: 0.012 },
            { at: [s * 0.072, 0.128, -0.195], w: 0.006 },
            { at: [s * 0.066, 0.168, -0.228], w: 0.0015 },
          ],
          45,
        ).map((g, idx) => ({ ...g, w: g.w * (idx > 2 && idx < 42 ? 1 + (idx % 3 === 0 ? 0.08 : -0.04) : 1) }));
        k.add(sweep(mainHorn, { sides: 28, ends: ["open", 0.001] }), (_x, y) => (y < 0.055 ? tone(HORN_DARK, BACK, 0.35) : tone(HORN_DARK, HORN, (y - 0.055) * 9)), { shine: 0.36 });
        // Ribbed secondary cheek horns & jaw-angle spikes.
        const cheekHorn = smooth(
          [
            { at: [s * 0.045, 0, -0.012], w: 0.013 },
            { at: [s * 0.075, -0.006, -0.05], w: 0.009 },
            { at: [s * 0.09, 0.002, -0.095], w: 0.0015 },
          ],
          24,
        ).map((g, idx) => ({ ...g, w: g.w * (idx > 1 && idx < 22 ? 1 + (idx % 3 === 0 ? 0.08 : -0.04) : 1) }));
        k.add(sweep(cheekHorn, { sides: 22, ends: ["open", 0.001] }), HORN, { shine: 0.34 });
        k.add(shape.cone(0.013, 0.048, 16), SKIN_DARK, { x: s * 0.048, y: -0.022, z: 0, rx: -1.9, rz: -s * 0.3 });
        k.add(shape.cone(0.009, 0.032, 14), HORN_DARK, { x: s * 0.042, y: -0.018, z: -0.022, rx: -2.1, rz: -s * 0.45 });
      });
      // Glowing dragonfire ember inside throat.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.016, 0.02], w: 0.028, h: 0.012 },
              { at: [0, -0.017, 0.1], w: 0.021, h: 0.008 },
              { at: [0, -0.017, 0.142], w: 0.012, h: 0.003 },
            ],
            12,
          ),
          { sides: 20 },
        ),
        (_x, _y, z) => tone(0xff6a14, 0xffd054, (z - 0.02) * 8),
        { glow: true },
      );
      k.part("jaw", [0, -0.012, 0.0], () => {
        k.group({ y: -0.014, rx: 0.3 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.008, -0.02], w: 0.041, h: 0.021 },
                  { at: [0, -0.012, 0.04], w: 0.037, h: 0.019 },
                  { at: [0, -0.012, 0.1], w: 0.027, h: 0.014 },
                  { at: [0, -0.008, 0.148], w: 0.02, h: 0.0105 },
                ],
                30,
              ),
              { sides: 36, ends: [0.01, 0.008], square: 2.5 },
            ),
            (_x, _y, _z, n) => (n.y < -0.4 ? BELLY : HIDE),
          );
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.002, 0.01], w: 0.018, h: 0.005 },
                  { at: [0, 0.004, 0.08], w: 0.013, h: 0.004 },
                  { at: [0, 0.005, 0.125], w: 0.006, h: 0.0025 },
                ],
                12,
              ),
              { sides: 16 },
            ),
            0xd8483c,
          );
          both((s) => {
            for (const [z, r, h] of [[0.056, 0.0045, 0.013], [0.078, 0.0058, 0.016], [0.105, 0.006, 0.018], [0.138, 0.0065, 0.023]] as const) {
              const tx = s * (z > 0.13 ? 0.014 : 0.022);
              k.add(
                sweep(
                  smooth(
                    [
                      { at: [tx, 0, z], w: r },
                      { at: [tx * 0.92, h, z + 0.002], w: 0.001 },
                    ],
                    7,
                  ),
                  { sides: 14, ends: ["open", 0.001] },
                ),
                0xf7efdc,
              );
            }
          });
          k.add(shape.cone(0.011, 0.04, 16), HORN, { y: -0.032, z: 0.122, rx: 2.8, shine: 0.25 });
          k.add(shape.cone(0.008, 0.03, 14), HORN_DARK, { y: -0.03, z: 0.078, rx: 2.75 });
        });
      });
    });
  });
}

function buildDrake(k: Kit): void {
  k.add(sweep(smooth(rings(TRUNK), 64), { sides: 64, ends: ["open", "open"] }), hide, { shine: 0.18 });
  scutes(k, TRUNK, 24, 0.72, 0.54);
  dorsalPlates(k, TRUNK, 18, 0.52, 0.64);
  crest(k, TRUNK, 11, (t) => 0.054 + Math.sin(t * Math.PI) * 0.02);
  // Overlapping sculpted armor collars along upper back & chest.
  for (let i = 0; i < 12; i++) {
    const t = 0.12 + i * 0.072;
    const f = t * (TRUNK.length - 1);
    const j = Math.min(TRUNK.length - 2, Math.floor(f));
    const u = f - j;
    const [y, z, w] = [0, 1, 2].map((c) => TRUNK[j]![c]! * (1 - u) + TRUNK[j + 1]![c]! * u) as [number, number, number];
    k.add(
      sweep(
        smooth(
          [
            { at: [0, y + w * 0.12, z - 0.016], w: w * 0.94, h: w * 0.9 },
            { at: [0, y + w * 0.11, z], w: w * 1.0, h: w * 0.95 },
            { at: [0, y + w * 0.1, z + 0.016], w: w * 1.04, h: w * 0.98 },
          ],
          4,
        ),
        { sides: 34, ends: ["open", "open"] },
      ),
      (_x, py, _pz, n) => (n.y < -0.15 ? BELLY : tone(HIDE, BACK, (n.y - 0.2) * 1.3 + (py - y) * 2)),
      { shine: 0.22 },
    );
  }
  both((s) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.07, 0.53, -0.16], w: 0.016, h: 0.014 },
            { at: [s * 0.105, 0.61, -0.03], w: 0.02, h: 0.017 },
            { at: [s * 0.108, 0.695, 0.1], w: 0.018, h: 0.015 },
            { at: [s * 0.076, 0.76, 0.19], w: 0.012, h: 0.01 },
          ],
          24,
        ),
        { sides: 18, ends: [0.004, 0.004] },
      ),
      (_x, _y, z) => tone(BACK, HIDE, (z + 0.16) * 2),
      { shine: 0.22 },
    );
  });

  k.part("neck", [0, 0.74, 0.21], () => {
    k.soft((_x, y) => (y - 0.72) / 0.16, () => {
      k.add(sweep(smooth(rings(NECK), 56), { sides: 56, ends: ["open", 0.02] }), hide, { shine: 0.16 });
      scutes(k, NECK, 20, 0.72, 0.52);
      dorsalPlates(k, NECK, 16, 0.5, 0.62);
      crest(k, NECK, 9, (t) => 0.058 - t * 0.012, 1);
    });
    head(k);
  });

  k.part("tail", [0, 0.44, -0.23], () => {
    k.soft((_x, _y, z) => (-0.2 - z) / 0.16, () => {
      k.add(sweep(smooth(rings(TAIL.slice(0, 5)), 44), { sides: 48, ends: ["open", "open"] }), hide, { shine: 0.15 });
      scutes(k, TAIL.slice(0, 5), 14, 0.64, 0.48);
      dorsalPlates(k, TAIL.slice(0, 5), 13, 0.48, 0.62);
      crest(k, TAIL.slice(0, 5), 8, (t) => 0.05 - t * 0.014);
    });
    k.part("tailEnd", [0, 0.25, -0.56], () => {
      k.soft((_x, _y, z) => (-0.5 - z) / 0.16, () => {
        k.add(sweep(smooth(rings(TAIL.slice(3)), 44), { sides: 40, ends: ["open", 0.01] }), hide, { shine: 0.15 });
        dorsalPlates(k, TAIL.slice(3), 13, 0.48, 0.6);
        crest(k, TAIL.slice(3), 7, (t) => 0.036 - t * 0.014, 1);
      });
      k.group({ y: 0.335, z: -0.88, rx: -2.15 }, () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.02, 0], w: 0.009, h: 0.009 },
                { at: [0, 0.016, 0], w: 0.044, h: 0.012 },
                { at: [0, 0.038, 0], w: 0.068, h: 0.014 },
                { at: [0, 0.078, 0], w: 0.038, h: 0.01 },
                { at: [0, 0.148, 0], w: 0.002, h: 0.002 },
              ],
              16,
            ),
            { sides: 16, ends: [0, 0.001], square: 2.6 },
          ),
          (_x, y) => (y > 0.04 && y < 0.08 ? BACK : SKIN_DARK),
          { facet: true, shine: 0.3 },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.01, 0], w: 0.008, h: 0.015 },
                { at: [0, 0.06, 0], w: 0.006, h: 0.013 },
                { at: [0, 0.13, 0], w: 0.002, h: 0.004 },
              ],
              10,
            ),
            { sides: 12, ends: ["open", "open"] },
          ),
          HORN_DARK,
        );
      });
    });
  });

  both((s) => {
    legs(k, s);
    wing(k, s);
  });
}

/** As in the list of ordinary models (`figures/index.ts`), which is not imported: the start screen needs this one alone. */
export const elderWyrm: Finished = {
  gait: { walk: "fly", strike: "bite", before: "breathe" },
  plain: true,
  wide: true,
  build: buildDrake,
};
