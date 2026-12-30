// High-detail Storm Drake (docs/art/high-detail.md): sleek feathered aerial dragon with multi-tier primary, secondary
// and covert wing plumage, raised quills, sculpted heron-like snout, ribbed horns, whiskers, interlocking teeth,
// chest and throat scutes, dorsal scale plates, feathered crest, articulated talons, and crackling storm spark.
import { type Kit, type Paint, shape } from "../../kit";
import { stormDrake as ordinary } from "../storm-drake";
import type { Finished } from "../finished";
import { both } from "../soldier";
import { between, blend, flow, type Knot } from "../sorcery";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";

const HIDE = 0x8fc2f6;
const BACK = 0x4a86d4;
const DEEP = 0x3464ad;
const BELLY = 0xeef5fb;
const SCUTE_LINE = 0xc2d8ee;
const FEATHER = 0xa6d2fb;
const FEATHER_MID = 0xc8e6ff;
const WHITE = 0xfafdff;
const QUILL = 0xdbeeff;
const HORN = 0xe9dfc4;
const HORN_DARK = 0xb8aa8e;
const GOLDEN = 0xffcf4a;

const TRUNK: readonly Knot[] = [
  [0, 0.5, -0.3, 0.075, 0.08],
  [0, 0.505, -0.2, 0.1, 0.108],
  [0, 0.53, -0.06, 0.112, 0.128],
  [0, 0.575, 0.08, 0.122, 0.145],
  [0, 0.63, 0.2, 0.1, 0.118],
  [0, 0.69, 0.28, 0.078, 0.086],
];
const NECK: readonly Knot[] = [
  [0, 0.64, 0.22, 0.095, 0.112],
  [0, 0.71, 0.3, 0.074, 0.08],
  [0, 0.81, 0.34, 0.063, 0.066],
  [0, 0.915, 0.325, 0.056, 0.058],
  [0, 1.0, 0.335, 0.054, 0.055],
  [0, 1.05, 0.385, 0.05, 0.05],
];
const TAIL: readonly Knot[] = [
  [0, 0.505, -0.22, 0.096, 0.102],
  [0, 0.49, -0.34, 0.072, 0.076],
  [0, 0.42, -0.47, 0.057, 0.06],
  [0, 0.335, -0.6, 0.046, 0.048],
  [0, 0.29, -0.75, 0.037, 0.038],
  [0, 0.32, -0.9, 0.029, 0.03],
  [0, 0.42, -1.02, 0.021, 0.022],
  [0, 0.52, -1.1, 0.014, 0.014],
];
/** Multiples of 24 so `tailEnd` (20/48 = 10/24) and `x1` (34/48 = 17/24) match the ordinary pivots exactly. */
const [STEPS, BEND, TIP_JOINT] = [48, 20, 34];

const hide: Paint = (_x, _y, _z, n) => (n.y < -0.32 ? blend(HIDE, BELLY, (-n.y - 0.32) * 3.8) : blend(HIDE, BACK, (n.y - 0.32) * 1.9));
const throat: Paint = (_x, _y, _z, n) => blend(blend(HIDE, BACK, (-n.z - 0.2) * 1.5), BELLY, (n.z - 0.3) * 4);

const normV = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Sculpted cambered feather with raised central quill ridge and soft tapered tip. */
function feather(
  k: Kit,
  root: V3,
  tip: V3,
  out: V3,
  w: number,
  colour: (t: number) => number,
  { thick = 0, camber = 0.26, notch = 0, rows: rSteps = 5, quill = 0.36 }: { thick?: number; camber?: number; notch?: number; rows?: number; quill?: number } = {},
): void {
  const long = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]) || 1;
  const side = normV(out);
  const dir = normV([tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]]);
  const lift = normV(crossV(side, dir));
  const ts = Array.from({ length: rSteps }, (_, i) => i / (rSteps - 1));
  const widthAt = (t: number): number => (t < 0.35 ? 0.52 + (t / 0.35) * 0.48 : t < 0.8 ? 1 - ((t - 0.35) / 0.45) * 0.16 : ((1 - t) / 0.2) * 0.84 + 0.04);
  const cols = [-1, -0.45, 0, 0.45, 1];
  const rows = ts.map((t) => {
    const f = widthAt(t);
    const p = between(root, tip, t);
    const drooped: V3 = [p[0] - lift[0] * t * t * long * 0.05, p[1] - lift[1] * t * t * long * 0.05, p[2] - lift[2] * t * t * long * 0.05];
    return cols.map((e): V3 => {
      const nOff = notch > 0 && t > 0.72 && Math.abs(e) > 0.6 ? -notch * (t - 0.72) * w : 0;
      const ridge = (1 - Math.abs(e)) * w * camber * (1 - t * 0.55);
      return [
        drooped[0] + side[0] * (e * w * f + nOff) + lift[0] * ridge,
        drooped[1] + side[1] * (e * w * f + nOff) + lift[1] * ridge,
        drooped[2] + side[2] * (e * w * f + nOff) + lift[2] * ridge,
      ];
    });
  });
  k.add(
    sheet(rows, thick),
    (x, y, z, n) => {
      const t = Math.min(1, Math.hypot(x - root[0], y - root[1], z - root[2]) / long);
      const base = colour(t);
      const onQuill = quill > 0 && Math.abs(n.x * side[0] + n.y * side[1] + n.z * side[2]) < 0.16 && t < 0.8;
      return onQuill ? blend(base, QUILL, quill) : base;
    },
    { thin: 0.5 },
  );
}

/** Overlapping ribbed ventral scute bands along chest, tail underside (-y), and neck throat (+z). */
function scutes(k: Kit, line: readonly Knot[], count: number, { front = false, from = 0, to = 1 }: { front?: boolean; from?: number; to?: number } = {}): void {
  const rings = flow(line, count * 2);
  const start = Math.floor(from * count);
  const end = Math.ceil(to * count);
  for (let i = start; i < end; i++) {
    const a = rings[Math.min(rings.length - 1, i * 2)]!;
    const mid = rings[Math.min(rings.length - 1, i * 2 + 1)]!;
    const b = rings[Math.min(rings.length - 1, i * 2 + 2)]!;
    const dir = normV([b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]]);
    const side: V3 = [1, 0, 0];
    let outward = normV(crossV(side, dir));
    // Keep ventral scutes on the underside (-y) for trunk/tail and forward (+z) for neck.
    if (!front && outward[1] > 0) outward = [-outward[0], -outward[1], -outward[2]];
    if (front && outward[2] < 0) outward = [-outward[0], -outward[1], -outward[2]];
    const angles = front ? [-0.92, -0.46, 0, 0.46, 0.92] : [-0.75, -0.38, 0, 0.38, 0.75];
    const pt = (r: Ring, ang: number, out: number): V3 => {
      const s = Math.sin(ang) * r.w * 0.9;
      const d = Math.cos(ang) * (r.h ?? r.w) * (1 + out);
      return [r.at[0] + s, r.at[1] + outward[1] * d, r.at[2] + outward[2] * d];
    };
    const row0 = angles.map((ang) => pt(a, ang, 0.005));
    const row1 = angles.map((ang) => pt(mid, ang, 0.036));
    const row2 = angles.map((ang) => pt(b, ang, 0.014));
    k.add(sheet([row0, row1, row2], 0), (_x, y, z) => {
      const d = Math.hypot(y - b.at[1], z - b.at[2]);
      const dA = Math.hypot(y - a.at[1], z - a.at[2]);
      return d < dA * 0.32 ? SCUTE_LINE : BELLY;
    });
  }
}

/** Layered overlapping dorsal and upper-flank scale plates along the back and neck. */
function dorsalScales(k: Kit, line: readonly Knot[], count: number, size: number, { neck = false, from = 0, to = 1 }: { neck?: boolean; from?: number; to?: number } = {}): void {
  const rings = flow(line, count * 2);
  const start = Math.floor(from * count);
  const end = Math.ceil(to * count);
  for (let i = start; i < end; i++) {
    const p = rings[Math.min(rings.length - 1, i * 2)]!;
    const r = rings[Math.min(rings.length - 1, i * 2 + 1)]!;
    const q = rings[Math.min(rings.length - 1, i * 2 + 2)]!;
    const dir = normV([q.at[0] - p.at[0], q.at[1] - p.at[1], q.at[2] - p.at[2]]);
    let up = normV(crossV(dir, [1, 0, 0]));
    if (neck && up[2] > 0) up = [-up[0], -up[1], -up[2]];
    if (!neck && up[1] < 0) up = [-up[0], -up[1], -up[2]];
    both((s) => {
      for (const [lat, scaleW] of [[0.34, 1], [0.68, 0.8]] as const) {
        const root: V3 = [
          s * r.w * lat,
          r.at[1] + up[1] * (r.h ?? r.w) * (1 - lat * 0.25) * 0.94,
          r.at[2] + up[2] * (r.h ?? r.w) * (1 - lat * 0.25) * 0.94,
        ];
        const tip: V3 = [s * r.w * (lat + 0.08), root[1] - dir[1] * size * scaleW, root[2] - dir[2] * size * scaleW];
        k.add(
          sweep(
            [
              { at: root, w: size * 0.34 * scaleW, h: size * 0.14 * scaleW },
              { at: between(root, tip, 0.45), w: size * 0.4 * scaleW, h: size * 0.16 * scaleW },
              { at: tip, w: 0.002, h: 0.002 },
            ],
            { sides: 4, ends: ["open", 0.002], side: [0, 1, 0] },
          ),
          lat < 0.5 ? DEEP : BACK,
          { shine: 0.22 },
        );
      }
    });
  }
}

/** Layered feathered crest along the neck, back, and tail. */
function crest(k: Kit, line: readonly Knot[], from: number, to: number, n: number, size: number): void {
  const rings = flow(line, n * 2);
  for (let i = from; i < Math.min(n, to); i++) {
    const [r, q] = [rings[i * 2]!, rings[i * 2 + 1]!];
    const [dy, dz] = [q.at[1] - r.at[1], q.at[2] - r.at[2]];
    const len = Math.hypot(dy, dz) || 1;
    const [ty, tz] = dz > 0 || dy > 0.7 * len ? [-dy / len, -dz / len] : [dy / len, dz / len];
    const [uy, uz] = [-tz, ty];
    const y = r.at[1] + uy * (r.h ?? r.w) * 0.82;
    const z = r.at[2] + uz * (r.h ?? r.w) * 0.82;
    feather(
      k,
      [0, y, z],
      [0, y + (ty * 0.78 + uy * 0.72) * size, z + (tz * 0.78 + uz * 0.72) * size],
      [0, uy * 0.4 - ty * 0.4, uz * 0.4 - tz * 0.4],
      size * 0.24,
      (t) => blend(DEEP, WHITE, t * 1.45 - 0.35),
      { rows: 4, camber: 0.22, quill: 0 },
    );
    if (i < n - 1) {
      feather(
        k,
        [0, y - ty * 0.014, z - tz * 0.014],
        [0, y + (ty * 0.85 + uy * 0.55) * size * 0.66, z + (tz * 0.85 + uz * 0.55) * size * 0.66],
        [0, uy * 0.4 - ty * 0.4, uz * 0.4 - tz * 0.4],
        size * 0.16,
        (t) => blend(DEEP, FEATHER, t * 1.15),
        { rows: 3, camber: 0.18, quill: 0 },
      );
    }
  }
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [root, elbow, wrist, end] = [at(0.085, 0.68, 0.14), at(0.27, 0.86, 0.03), at(0.46, 1.03, 0.12), at(0.66, 1.14, 0.06)];
  const primaryTone = (from: number) => (t: number): number => (t < 0.28 ? blend(BACK, FEATHER, from + t) : t > 0.7 ? WHITE : blend(FEATHER, FEATHER_MID, (t - 0.28) * 2.1));
  const covertTone = (t: number): number => blend(BACK, WHITE, t * 1.05 - 0.12);
  const marginalTone = (t: number): number => blend(DEEP, FEATHER, t * 0.9);
  const row = (n: number, build: (t: number, i: number) => void): void => {
    for (let i = 0; i < n; i++) build(n === 1 ? 0 : i / (n - 1), i);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Muscular wing arm from shoulder mantle through elbow to wrist.
    k.add(
      sweep(
        flow(
          [
            [s * 0.04, 0.63, 0.13, 0.052, 0.058],
            [s * 0.14, 0.745, 0.085, 0.044, 0.052],
            [...elbow, 0.032, 0.036] as unknown as Knot,
            [...between(elbow, wrist, 0.5), 0.029, 0.032] as unknown as Knot,
            [...wrist, 0.027, 0.028] as unknown as Knot,
          ],
          14,
        ),
        { sides: 12, ends: [0.012, 0.014], side: [0, 0, 1] },
      ),
      (_x, _y, _z, n) => blend(HIDE, BACK, n.y),
      { shine: 0.15 },
    );

    // Secondary flight feathers along the arm (10 layered overlapping plumes with quills & thickness).
    row(10, (t, i) => {
      const from = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      feather(
        k,
        [from[0], from[1], from[2] - 0.004 - (i % 2) * 0.002],
        [from[0] + s * (0.02 + t * 0.13), from[1] - 0.24 - t * 0.095, from[2] - 0.205 - t * 0.1],
        [s * 0.85, 0.35, 0.35],
        0.048,
        primaryTone(0.22),
        { thick: 0.004, rows: 5, camber: 0.26 },
      );
    });
    // Middle secondary coverts.
    row(9, (t) => {
      const from = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      feather(k, [from[0] + s * 0.008, from[1] + 0.02, from[2] + 0.02], [from[0] + s * (0.03 + t * 0.07), from[1] - 0.12 - t * 0.035, from[2] - 0.09], [s * 0.85, 0.4, 0.3], 0.044, covertTone, { rows: 4, camber: 0.24 });
    });
    // Upper marginal coverts along the leading edge.
    row(8, (t) => {
      const from = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      feather(k, [from[0] + s * 0.01, from[1] + 0.026, from[2] + 0.028], [from[0] + s * (0.025 + t * 0.04), from[1] - 0.06 - t * 0.02, from[2] - 0.04], [s * 0.85, 0.4, 0.3], 0.038, marginalTone, { rows: 3, camber: 0.24 });
    });

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      k.add(
        sweep(flow([[...wrist, 0.028, 0.028] as unknown as Knot, [...between(wrist, end, 0.52), 0.023, 0.022] as unknown as Knot, [...end, 0.011, 0.01] as unknown as Knot], 10), { sides: 10, ends: [0.012, 0.01], side: [0, 0, 1] }),
        HIDE,
        { shine: 0.15 },
      );

      // Alula (3 crisp thumb plumes at the wrist joint).
      row(3, (t) => {
        const a = 0.35 + t * 0.3;
        feather(
          k,
          [wrist[0], wrist[1] + 0.014, wrist[2] + 0.024],
          [wrist[0] + s * Math.cos(a) * (0.115 - t * 0.02), wrist[1] + Math.sin(a) * (0.115 - t * 0.02), wrist[2] + 0.01],
          [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3],
          0.024,
          covertTone,
          { rows: 3, camber: 0.22 },
        );
      });

      // Primary flight feathers spreading from wrist to wingtip (12 sculpted notched plumes).
      row(12, (t, i) => {
        const from = between(wrist, end, t * 0.98);
        const a = -1.26 + t * 1.78;
        const long = 0.385 + Math.sin(t * 2.2) * 0.125;
        feather(
          k,
          [from[0], from[1], from[2] - 0.003 - (i % 2) * 0.002],
          [from[0] + s * Math.cos(a) * long, from[1] + Math.sin(a) * long * 0.9, from[2] - 0.2 + t * 0.032],
          [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3],
          0.044,
          primaryTone(0.35),
          { thick: 0.004, rows: 5, camber: 0.26, notch: i > 6 ? 0.28 : 0 },
        );
      });
      // Primary coverts.
      row(9, (t) => {
        const from = between(wrist, end, t * 0.95);
        const a = -1.12 + t * 1.44;
        feather(
          k,
          [from[0], from[1] + 0.012, from[2] + 0.024],
          [from[0] + s * Math.cos(a) * 0.185, from[1] + Math.sin(a) * 0.185, from[2] - 0.052],
          [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3],
          0.038,
          covertTone,
          { rows: 4, camber: 0.24 },
        );
      });
      // Lesser wrist coverts.
      row(7, (t) => {
        const from = between(wrist, end, t * 0.85);
        const a = -1.0 + t * 1.25;
        feather(
          k,
          [from[0], from[1] + 0.015, from[2] + 0.028],
          [from[0] + s * Math.cos(a) * 0.105, from[1] + Math.sin(a) * 0.105, from[2] - 0.016],
          [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3],
          0.032,
          marginalTone,
          { rows: 3, camber: 0.24 },
        );
      });
    });
  });
}

const cover0 = (t: number): number => blend(FEATHER, WHITE, t);

/** Sculpted muscular legs with knee/hock feather tufts and articulated 3-knuckle talons. */
function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const [hip, knee, foot]: [V3, V3, V3] = front
    ? [[s * 0.095, 0.55, 0.14], [s * 0.15, 0.4, 0.09], [s * 0.14, 0.3, 0.2]]
    : [[s * 0.08, 0.48, -0.2], [s * 0.145, 0.32, -0.13], [s * 0.13, 0.17, -0.25]];
  const w = front ? 0.042 : 0.055;
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: hip, w, h: w * 1.32 },
            { at: between(hip, knee, 0.45), w: w * 1.06, h: w * 1.28 },
            { at: between(hip, knee, 0.78), w: w * 0.78, h: w * 0.92 },
            { at: knee, w: w * 0.6 },
          ],
          8,
        ),
        { sides: 12, ends: [0.02, 0.015] },
      ),
      hide,
      { shine: 0.15 },
    );
    // Feathered knee tuft sweeping back.
    for (const [off, len] of [[-0.015, 0.11], [0, 0.13], [0.015, 0.1]] as const) {
      feather(k, [knee[0] + s * 0.01, knee[1] + off, knee[2] - 0.01], [knee[0] + s * 0.025, knee[1] + off - 0.04, knee[2] - len], [0.2, 0.8, 0.5], 0.022, cover0, { rows: 3 });
    }
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: knee, w: w * 0.6 },
              { at: between(knee, foot, 0.35), w: w * 0.62 },
              { at: between(knee, foot, 0.72), w: w * 0.46 },
              { at: foot, w: w * 0.44 },
            ],
            7,
          ),
          { sides: 10, ends: [0.01, 0.01] },
        ),
        hide,
        { shine: 0.15 },
      );
      if (!front) {
        feather(k, between(knee, foot, 0.35), [s * 0.155, 0.28, -0.44], [0.2, 0.8, 0.5], 0.032, cover0, { rows: 4 });
        feather(k, between(knee, foot, 0.5), [s * 0.15, 0.23, -0.4], [0.2, 0.8, 0.5], 0.026, cover0, { rows: 3 });
      }
      k.group({ x: foot[0], y: foot[1], z: foot[2], rx: front ? 0.7 : 0.75, ry: s * 0.15, s: front ? 0.9 : 1.15 }, () => {
        k.add(shape.ball(0.031, 10), HIDE, { s: [1.05, 0.8, 1.18], shine: 0.15 });
        for (const a of [-0.52, 0, 0.52, Math.PI]) {
          const [x, z] = [Math.sin(a), Math.cos(a)];
          k.add(
            sweep(
              smooth(
                [
                  { at: [x * 0.01, 0, z * 0.01], w: 0.0175 },
                  { at: [x * 0.036, 0.009, z * 0.036], w: 0.0155 },
                  { at: [x * 0.056, 0.007, z * 0.056], w: 0.0135 },
                  { at: [x * 0.08, 0, z * 0.08], w: 0.0115 },
                ],
                6,
              ),
              { sides: 7, ends: ["open", 0.004] },
            ),
            (_px, py) => (py > 0.004 ? BACK : HIDE),
            { shine: 0.2 },
          );
          k.add(
            sweep(
              [
                { at: [x * 0.075, 0.002, z * 0.075], w: 0.012 },
                { at: [x * 0.095, -0.002, z * 0.095], w: 0.0095 },
                { at: [x * 0.112, -0.014, z * 0.112], w: 0.0065 },
                { at: [x * 0.122, -0.036, z * 0.122], w: 0.0012 },
              ],
              { sides: 5, ends: ["open", 0.001] },
            ),
            (_px, py) => (py < -0.012 ? HORN_DARK : HORN),
            { shine: 0.35 },
          );
        }
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 1.03, 0.37], () => {
    k.group({ y: 1.06, z: 0.42, rx: 0.12, s: 1.5 }, () => {
      // Sculpted noble heron-dragon skull and long tapered snout.
      k.add(
        sweep(
          flow(
            [
              [0, -0.006, -0.05, 0.036, 0.036],
              [0, 0.01, 0, 0.051, 0.045],
              [0, 0.008, 0.05, 0.043, 0.036],
              [0, -0.002, 0.11, 0.0265, 0.0215],
              [0, -0.005, 0.165, 0.02, 0.0155],
            ],
            15,
          ),
          { sides: 16, ends: [0.01, 0.008], square: 2.2 },
        ),
        (_x, _y, _z, n) => blend(HIDE, BACK, n.y * 1.4 - 0.5),
        { shine: 0.2 },
      );
      // Nasal bridge crest along the top of the snout.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.048, 0.015], w: 0.009, h: 0.008 },
              { at: [0, 0.03, 0.085], w: 0.0075, h: 0.0065 },
              { at: [0, 0.013, 0.15], w: 0.005, h: 0.0045 },
            ],
            6,
          ),
          { sides: 5, ends: [0.003, 0.002] },
        ),
        DEEP,
        { shine: 0.2 },
      );
      // Upper mouth palate.
      k.add(
        sweep(
          [
            { at: [0, -0.022, 0.01], w: 0.025, h: 0.007 },
            { at: [0, -0.019, 0.12], w: 0.014, h: 0.005 },
          ],
          { sides: 6, ends: [0, 0.004] },
        ),
        0x8e4c64,
      );

      both((s) => {
        // Dark eye orbit socket + large glowing golden eye + crisp slit pupil + specular glint.
        k.add(shape.ball(0.0148, 9), DEEP, { x: s * 0.036, y: 0.022, z: 0.043, s: [0.68, 0.96, 1.35] });
        k.add(shape.ball(0.0128, 10), GOLDEN, { x: s * 0.04, y: 0.022, z: 0.045, s: [0.7, 0.9, 1.3], glow: true });
        k.add(shape.box(0.004, 0.017, 0.006), 0x101828, { x: s * 0.0485, y: 0.022, z: 0.049, ry: s * 0.3 });
        k.add(shape.gem(0.0036), WHITE, { x: s * 0.0475, y: 0.026, z: 0.052, glow: true });

        // Prominent pale brow & cheekbone ridge.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.018, 0.035, 0.086], w: 0.0072 },
                { at: [s * 0.04, 0.044, 0.04], w: 0.0122 },
                { at: [s * 0.055, 0.047, -0.02], w: 0.0054 },
              ],
              7,
            ),
            { sides: 7, ends: [0.003, 0.004] },
          ),
          BELLY,
        );
        k.add(shape.ball(0.0042, 6), DEEP, { x: s * 0.011, y: 0.006, z: 0.155 });

        // Ribbed swept horns with annular growth ridges.
        const hornRings = flow(
          [
            [s * 0.026, 0.038, -0.015, 0.015],
            [s * 0.038, 0.072, -0.085, 0.012],
            [s * 0.048, 0.088, -0.165, 0.0074],
            [s * 0.05, 0.12, -0.245, 0.0014],
          ],
          16,
        ).map((r, i, all) => ({
          ...r,
          w: i === 0 || i === all.length - 1 ? r.w : r.w * (1 + (i % 2 ? 0.1 : -0.08)),
        }));
        k.add(sweep(hornRings, { sides: 9, ends: ["open", 0.001] }), (_x, y, z) => (z < -0.16 || y > 0.105 ? HORN_DARK : HORN), { shine: 0.35 });

        // Secondary swept ear horn below the main horn.
        k.add(
          sweep(
            flow(
              [
                [s * 0.035, 0.008, -0.025, 0.0095],
                [s * 0.052, 0.014, -0.075, 0.0064],
                [s * 0.062, 0.024, -0.125, 0.0012],
              ],
              7,
            ),
            { sides: 6, ends: ["open", 0.001] },
          ),
          HORN,
          { shine: 0.3 },
        );

        // Layered cheek feathers (5 curved plumes per side).
        for (const [y, z, l] of [[0.026, -0.02, 1.05], [0.012, -0.018, 0.96], [-0.003, -0.015, 0.88], [-0.018, -0.01, 0.76], [-0.03, -0.005, 0.62]] as const) {
          feather(k, [s * 0.04, y, z], [s * (0.04 + 0.078 * l), y + (y + 0.006) * 1.8, z - 0.135 * l], [0, 1, 0], 0.0145, cover0, { rows: 4 });
        }

        // Upper snout whisker + shorter lower jaw barbel.
        k.add(
          sweep(
            flow(
              [
                [s * 0.018, -0.006, 0.155, 0.0054],
                [s * 0.06, -0.03, 0.15, 0.005],
                [s * 0.1, -0.055, 0.09, 0.0044],
                [s * 0.125, -0.05, 0.01, 0.0012],
              ],
              11,
            ),
            { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          WHITE,
        );
        k.add(
          sweep(
            flow(
              [
                [s * 0.022, -0.013, 0.115, 0.0038],
                [s * 0.055, -0.032, 0.09, 0.0034],
                [s * 0.085, -0.038, 0.035, 0.001],
              ],
              7,
            ),
            { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] },
          ),
          QUILL,
        );

        // Interlocking upper fangs & teeth.
        for (const [z, h, r] of [
          [0.075, 0.016, 0.0048],
          [0.092, 0.021, 0.0056],
          [0.11, 0.018, 0.0052],
          [0.126, 0.022, 0.0058],
          [0.143, 0.019, 0.0052],
          [0.158, 0.024, 0.0062],
        ] as const) {
          const x = s * (0.028 - (z - 0.075) * 0.15);
          k.add(
            sweep(
              [
                { at: [x, -0.011, z], w: r },
                { at: [x * 0.96, -0.011 - h * 0.5, z - 0.001], w: r * 0.6 },
                { at: [x * 0.9, -0.011 - h, z - 0.003], w: 0.001 },
              ],
              { sides: 5, ends: ["open", 0.001] },
            ),
            WHITE,
            { shine: 0.3 },
          );
        }
      });

      k.part("jaw", [0, -0.014, 0.0], () =>
        k.group({ y: -0.016, rx: 0.26 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.006, -0.02], w: 0.036, h: 0.017 },
                  { at: [0, -0.01, 0.05], w: 0.029, h: 0.014 },
                  { at: [0, -0.008, 0.115], w: 0.0185, h: 0.0095 },
                  { at: [0, -0.006, 0.145], w: 0.0125, h: 0.007 },
                ],
                9,
              ),
              { sides: 12, ends: [0.01, 0.006] },
            ),
            (_x, _y, _z, n) => (n.y > 0.4 ? 0xd98a9a : BELLY),
          );
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.003, 0.015], w: 0.013, h: 0.004 },
                  { at: [0, 0.004, 0.07], w: 0.009, h: 0.0035 },
                  { at: [0, 0.005, 0.115], w: 0.004, h: 0.0025 },
                ],
                6,
              ),
              { sides: 6, ends: [0.002, 0.002] },
            ),
            0xe08496,
          );
          both((s) => {
            k.add(sweep([{ at: [s * 0.002, 0.005, 0.11], w: 0.0025 }, { at: [s * 0.007, 0.006, 0.132], w: 0.0008 }], { sides: 4, ends: ["open", 0.0008] }), 0xe08496);
            for (const [z, h, r] of [
              [0.082, 0.013, 0.004],
              [0.102, 0.016, 0.0044],
              [0.12, 0.014, 0.0042],
              [0.138, 0.018, 0.0048],
            ] as const) {
              const x = s * (0.022 - (z - 0.082) * 0.16);
              k.add(
                sweep(
                  [
                    { at: [x, -0.001, z], w: r },
                    { at: [x * 0.92, -0.001 + h, z - 0.002], w: 0.001 },
                  ],
                  { sides: 4, ends: ["open", 0.0008] },
                ),
                WHITE,
              );
            }
          });
        }),
      );

      // Crackling storm spark between the teeth.
      k.part("spark", [0, -0.024, 0.13], () => {
        k.add(shape.rock(0.014, 1), WHITE, { y: -0.026, z: 0.13, glow: true });
        for (let i = 0; i < 6; i++) {
          k.add(shape.cone(0.006, 0.056, 4), i % 2 ? 0x9fe4ff : 0xdbf4ff, { y: -0.026, z: 0.13, rz: i * 1.05 + 0.4, rx: i * 0.9, glow: true });
        }
      });
    });
  });
}

function build(k: Kit): void {
  k.add(sweep(flow(TRUNK, 20), { sides: 20, ends: ["open", "open"] }), hide, { shine: 0.15 });
  scutes(k, TRUNK, 8, { from: 0.05, to: 0.95 });
  dorsalScales(k, TRUNK, 8, 0.023, { from: 0.08, to: 0.92 });
  crest(k, TRUNK, 0, 7, 7, 0.115);

  // Feathered shoulder mantles softening the wing-root join.
  both((s) => {
    for (const [y, z, len] of [[0.67, 0.16, 0.12], [0.65, 0.11, 0.11], [0.63, 0.06, 0.1]] as const) {
      feather(k, [s * 0.075, y, z], [s * 0.155, y - 0.03, z - len], [s * 0.3, 0.85, 0.2], 0.034, (t) => blend(BACK, FEATHER, t), { rows: 3 });
    }
  });

  k.part("neck", [0, 0.68, 0.25], () => {
    k.soft((_x, y) => (y - 0.64) / 0.14, () => {
      k.add(sweep(flow(NECK, 22), { sides: 18, ends: ["open", 0.02] }), throat, { shine: 0.15 });
      scutes(k, NECK, 9, { front: true, from: 0.12, to: 0.92 });
      dorsalScales(k, NECK, 8, 0.018, { neck: true, from: 0.12, to: 0.92 });
      crest(k, NECK, 1, 9, 9, 0.122);
    });
    head(k);
  });

  k.part("tail", [0, 0.5, -0.27], () => {
    const rings = flow(TAIL, STEPS);
    const piece = (from: number, to: number, sides: number, last = false): void => void k.add(sweep(rings.slice(from, to + 1), { sides, ends: ["open", last ? 0.008 : "open"] }), hide, { shine: 0.15 });
    const past = (ring: number) => (_x: number, y: number, z: number): number => {
      const [p, q] = [rings[ring]!.at, rings[ring + 1]!.at];
      return ((y - p[1]) * (q[1] - p[1]) + (z - p[2]) * (q[2] - p[2])) / Math.hypot(q[1] - p[1], q[2] - p[2]) / 0.12;
    };
    k.soft((_x, _y, z) => (-0.22 - z) / 0.14, () => {
      piece(0, BEND, 16);
      scutes(k, TAIL, 10, { from: 0.02, to: 0.4 });
      dorsalScales(k, TAIL, 10, 0.018, { from: 0.04, to: 0.4 });
      crest(k, TAIL, 1, 6, 13, 0.092);
    });
    k.part("tailEnd", rings[BEND]!.at, () => {
      k.soft(past(BEND), () => {
        piece(BEND, TIP_JOINT, 14);
        dorsalScales(k, TAIL, 10, 0.014, { from: 0.42, to: 0.72 });
        crest(k, TAIL, 6, 9, 13, 0.075);
      });
      k.part("x1", rings[TIP_JOINT]!.at, () => {
        k.soft(past(TIP_JOINT), () => piece(TIP_JOINT, STEPS, 11, true));
        // Rich two-tier tail feather fan with signature dark-blue outer tips.
        for (const [a, long, w] of [
          [-1.18, 0.19, 0.04],
          [-0.82, 0.25, 0.046],
          [-0.42, 0.3, 0.05],
          [0, 0.34, 0.054],
          [0.42, 0.3, 0.05],
          [0.82, 0.25, 0.046],
          [1.18, 0.19, 0.04],
        ] as const) {
          feather(
            k,
            [Math.sin(a) * 0.01, 0.49, -1.075],
            [Math.sin(a) * long, 0.49 + Math.cos(a) * long * 0.8, -1.075 - Math.cos(a) * long * 0.62],
            [Math.cos(a), -Math.sin(a) * 0.8, Math.sin(a) * 0.6],
            w,
            (t) => (t > 0.62 ? blend(WHITE, BACK, (t - 0.62) / 0.22) : blend(FEATHER, WHITE, t * 1.6)),
            { thick: 0.005, rows: 5, camber: 0.25 },
          );
        }
        // Upper tail covert plumes.
        for (const [a, long] of [[-0.68, 0.15], [-0.24, 0.18], [0.24, 0.18], [0.68, 0.15]] as const) {
          feather(
            k,
            [Math.sin(a) * 0.008, 0.496, -1.07],
            [Math.sin(a) * long, 0.496 + Math.cos(a) * long * 0.82, -1.07 - Math.cos(a) * long * 0.6],
            [Math.cos(a), -Math.sin(a) * 0.8, Math.sin(a) * 0.6],
            0.036,
            (t) => blend(BACK, WHITE, t * 1.2),
            { rows: 3, camber: 0.22 },
          );
        }
      });
    });
  });

  both((s) => {
    wing(k, s);
    leg(k, s, true);
    leg(k, s, false);
  });
}

export const stormDrake: Finished = {
  gait: ordinary.gait,
  plain: ordinary.plain,
  wide: ordinary.wide,
  lift: ordinary.lift,
  whole: ordinary.whole,
  ghost: ordinary.ghost,
  build,
};
