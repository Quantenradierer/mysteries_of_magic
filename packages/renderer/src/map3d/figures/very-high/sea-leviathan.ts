// Very-high-detail Sea Leviathan: ~8x geometric resolution of high-detail Sea Leviathan,
// with 18-terrace 8-subdivision radial-striated carapace scutes, 30-sided ringed keratin horns,
// 96-sided bevelled gold collar with 16-sided rivets & 9x7 owner-banner marginal plates,
// 48-sided dragon head with 30-sided horns & 10x7 cheek fins, 38-sided armored paddle-flippers,
// and 52-sided neck with 32-sided overlapping ventral throat plates.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { SEA_LEVIATHAN } from "../sea-leviathan";
import { between, mixed } from "../machines";
import { both, GOLD, shade } from "../soldier";

const HIDE = 0x86bcc0;
const BACK = 0x3f7690;
const DEEP = 0x264b60;
const BELLY = 0xeed596;
const SCUTE = 0x3f9565;
const SCUTE_LIGHT = 0x5cb880;
const SEAM = 0x2c5f45;
const HORN = 0xf0e2c0;
const IVORY = 0xfbf4e2;
const EMBER = 0xff8a24;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const [WIDE, LONG, BASE, HIGH] = [0.41, 0.48, 0.17, 0.45];

/** Point on the carapace dome for disc coords (u, v); +v is front, `out` lifts normal to shell. */
function onShell(u: number, v: number, out = 0): V3 {
  const r = Math.min(1, Math.hypot(u, v));
  const h = (1 - r ** 2.2) ** 0.78;
  const grow = 1 + out / 0.4;
  return [u * WIDE * grow, BASE + h * HIGH * grow, v * LONG * grow];
}
const round = (deg: number, r = 0.93): [number, number] => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r];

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

/** Terraced, radially striated growth-ring scute with ringed keratin horn seated in a bony collar. */
function buildScute(k: Kit, outline: readonly (readonly [number, number])[], colour: number, spike: number): void {
  const [cu, cv] = [0, 1].map((c) => outline.reduce((sum, p) => sum + p[c]!, 0) / outline.length) as [number, number];
  const fine = outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    return Array.from({ length: 12 }, (_, kIdx) => kIdx / 12).map((t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as const);
  });
  const row = (f: number, out: number, radial = 0): V3[] => {
    const r = fine.map(([u, v], idx) => {
      const flute = radial * (idx % 2 ? 1 : -0.4);
      return onShell(cu + (u - cu) * f, cv + (v - cv) * f, out + flute);
    });
    return [...r, r[0]!];
  };
  const turning = outline.reduce((sum, p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const terrace: readonly [number, number, number][] = [
    [0.97, 0.001, 0],
    [0.93, 0.014, 0.001],
    [0.9, 0.022, 0.0015],
    [0.85, 0.026, 0.0018],
    [0.8, 0.028, 0.002],
    [0.75, 0.026, 0.0012],
    [0.7, 0.029, 0.0016],
    [0.64, 0.033, 0.0022],
    [0.58, 0.034, 0.0024],
    [0.52, 0.031, 0.0015],
    [0.46, 0.036, 0.0018],
    [0.4, 0.039, 0.002],
    [0.34, 0.038, 0.0015],
    [0.28, 0.038, 0.0012],
    [0.21, 0.042, 0.0008],
    [0.14, 0.045, 0.0005],
    [0.07, 0.046, 0.0002],
    [0.02, 0.047, 0],
  ];
  const rows = terrace.map(([f, out, rad]) => row(f, out, rad));
  if (turning > 0) rows.reverse();

  k.add(sheet(rows, 0), (x, _y, z) => {
    const u = x / WIDE / 1.05 - cu;
    const v = z / LONG / 1.05 - cv;
    const dist = Math.hypot(u, v) * 5.2;
    const ring = Math.sin(dist * 9.5);
    const ray = Math.cos(Math.atan2(v, u) * 10) * 0.06;
    const base = mixed(shade(colour, 1.24), colour, dist * 0.85 + ray);
    return ring < -0.45 ? shade(base, 0.81) : ring > 0.55 ? mixed(base, SCUTE_LIGHT, 0.28) : base;
  }, { shine: 0.46 });

  if (spike === 0) return;

  const base = onShell(cu, cv, 0.024);
  const top = onShell(cu, cv, 0.024 + spike * 1.08);
  const tip: V3 = [top[0], top[1], top[2] - spike * 0.48];
  const mid1 = between(base, top, 0.36);
  const p2 = between(base, top, 0.7);
  const mid2: V3 = [p2[0], p2[1], p2[2] - spike * 0.14];

  k.add(sweep(smooth([
    { at: base, w: spike * 0.49 },
    { at: between(base, mid1, 0.5), w: spike * 0.39 },
    { at: mid1, w: spike * 0.31 },
    { at: between(mid1, mid2, 0.5), w: spike * 0.25 },
    { at: mid2, w: spike * 0.17 },
    { at: between(mid2, tip, 0.5), w: spike * 0.09 },
    { at: tip, w: 0.002 },
  ], 28), { sides: 34, ends: ["open", 0.001], side: [0, 0, 1] }), (_x, y) => {
    const t = (y - base[1]) / Math.max(0.01, tip[1] - base[1]);
    if (t < 0.22) return SEAM;
    return Math.sin(t * 32) > 0.5 ? shade(HORN, 0.77) : t < 0.4 ? shade(HORN, 0.86) : HORN;
  }, { shine: 0.38 });
}

/** Small sea-barnacle cluster tucked cleanly into a shell seam. */
function barnacle(k: Kit, u: number, v: number, scale: number): void {
  const [x, y, z] = onShell(u, v, 0.004);
  const nLen = Math.hypot(u / WIDE, 0.8, v / LONG) || 1;
  k.group({ x, y, z, rx: (v / LONG) / nLen * 0.85, rz: -(u / WIDE) / nLen * 0.85, s: scale }, () => {
    k.add(sweep(smooth([
      { at: [0, 0, 0], w: 0.022 },
      { at: [0, 0.014, 0], w: 0.015 },
      { at: [0, 0.018, 0], w: 0.01 },
    ], 8), { sides: 18, ends: ["open", "open"] }), (_px, py) => (py > 0.012 ? HORN : shade(HORN, 0.76)));
    k.add(new SphereGeometry(0.008, 12, 8), SEAM, { y: 0.016 });
  });
}

/** High-detail carapace, riveted gold border ring, bevelled owner-banner marginal plates and clean plastron. */
function buildShell(k: Kit, banner: number): void {
  const n = 96;
  const ring = (r: number, out: number): V3[] => Array.from({ length: n + 1 }, (_, i) => onShell(...round((i / n) * 360, r), out));
  k.add(sheet([ring(1, 0), ring(0.94, 0.002), ring(0.82, 0.004), ring(0.62, 0.004), ring(0.36, 0.004), ring(0.02, 0.004)], 0), SEAM);

  SPINE.forEach((o, i) => buildScute(k, o, SCUTE, [0.155, 0.195, 0.155, 0.085, 0][i]!));
  both((s) => SIDE.forEach((o, i) => buildScute(k, o.map(([u, v]) => [s * u, v] as const), shade(SCUTE, i % 2 ? 0.94 : 1.04), [0.088, 0.125, 0.125, 0.088][i]!)));

  both((s) => {
    const p0 = onShell(s * 0.11, 0.78, 0.032);
    const p1 = onShell(s * 0.16, 0.7, 0.044);
    const p2 = onShell(s * 0.22, 0.62, 0.036);
    k.add(sweep(smooth([
      { at: p0, w: 0.016, h: 0.012 },
      { at: p1, w: 0.02, h: 0.016 },
      { at: p2, w: 0.014, h: 0.01 },
    ], 8), { sides: 14, ends: [0.004, 0.004], side: [0, 1, 0] }), shade(SCUTE, 1.15), { shine: 0.4 });
  });

  for (const [u, v, s] of [[0.3, 0.49, 0.8], [-0.31, 0.04, 0.9], [0.22, -0.21, 0.75], [-0.29, -0.43, 0.85], [0.58, 0.35, 0.7], [-0.62, -0.22, 0.72]] as const) {
    barnacle(k, u, v, s);
  }

  const count = 24;
  const at = (deg: number, r: number, y: number): V3 => {
    const [u, v] = round(deg, r);
    return [u * WIDE, y, v * LONG];
  };
  for (let i = 0; i < count; i++) {
    const degs = [0.03, 0.15, 0.28, 0.39, 0.5, 0.61, 0.72, 0.85, 0.97].map((t) => ((i + t) / count) * 360);
    const paint = i % 2 ? shade(banner, 0.86) : shade(banner, 1.08);
    const rScale = [0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0];
    const plateRows = [
      degs.map((d, j) => at(d, 1.12 + rScale[j]! * 0.128, BASE - 0.044 - rScale[j]! * 0.024)),
      degs.map((d, j) => at(d, 1.1 + rScale[j]! * 0.09, BASE - 0.016 - rScale[j]! * 0.006)),
      degs.map((d, j) => at(d, 1.08 + rScale[j]! * 0.055, BASE + 0.012 + rScale[j]! * 0.013)),
      degs.map((d, j) => at(d, 1.045 + rScale[j]! * 0.038, BASE + 0.038 + rScale[j]! * 0.012)),
      degs.map((d, j) => at(d, 1.01 + rScale[j]! * 0.022, BASE + 0.064 + rScale[j]! * 0.012)),
      degs.map((d, j) => at(d, 0.972 + rScale[j]! * 0.015, BASE + 0.083 + rScale[j]! * 0.009)),
      degs.map((d, j) => at(d, 0.935 + rScale[j]! * 0.007, BASE + 0.102 + rScale[j]! * 0.006)),
    ];
    k.add(sheet(plateRows, 0.016), (_x, y) => (y < BASE - 0.05 ? shade(paint, 0.85) : paint), { shine: 0.36 });

    const [rx, ry, rz] = at(degs[4]!, 0.965, BASE + 0.104);
    k.add(new SphereGeometry(0.0105, 16, 12), shade(GOLD, 1.15), { x: rx, y: ry, z: rz, shine: 0.82 });
  }

  k.add(sweep(Array.from({ length: 97 }, (_, i) => ({ at: at((i / 96) * 360, 0.945, BASE + 0.102), w: 0.016, h: 0.019 })), { sides: 24, ends: ["open", "open"] }), GOLD, { shine: 0.68 });

  const under = (r: number, y: number): V3[] => Array.from({ length: 33 }, (_, i) => at(-(i / 32) * 360, r, y));
  k.add(sheet([under(1.03, BASE - 0.036), under(0.95, 0.09), under(0.88, 0.05), under(0.5, 0.03), under(0.02, 0.018)].reverse(), 0), (_x, _y, z) => (Math.sin(z * 34) > 0 ? BELLY : shade(BELLY, 0.88)));
}

/** Armored paddle-flippers with overlapping dorsal osteoderm scale plates, finger ridges and curved claws. */
function buildLimbs(k: Kit, s: 1 | -1, front: boolean): void {
  const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [hip, knee] = front ? [p(0.25, 0.13, 0.27), p(0.43, 0.125, 0.4)] : [p(0.22, 0.12, -0.3), p(0.33, 0.1, -0.43)];
  const paint: Paint = (_x, y) => mixed(HIDE, BACK, (y - 0.12) * 12);

  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    const w = front ? 0.086 : 0.076;
    k.add(sweep(smooth([
      { at: hip, w, h: w },
      { at: between(hip, knee, 0.35), w: w * 1.04, h: w * 0.94 },
      { at: between(hip, knee, 0.7), w: w * 0.92, h: w * 0.8 },
      { at: knee, w: w * 0.78, h: w * 0.62 },
    ], 28), { sides: 48, ends: ["open", 0.03], side: [0, 0, 1] }), paint);

    k.add(sweep(smooth([
      { at: between(hip, knee, 0.12), w: w * 1.06, h: w * 0.5 },
      { at: between(hip, knee, 0.32), w: w * 1.02, h: w * 0.42 },
    ], 8), { sides: 24, ends: ["open", "open"], side: [0, 0, 1] }), BACK);

    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      const blade = front
        ? [
            { at: knee, w: 0.07, h: 0.05 },
            { at: p(0.53, 0.07, 0.42), w: 0.102, h: 0.036 },
            { at: p(0.62, 0.034, 0.37), w: 0.094, h: 0.025 },
            { at: p(0.69, 0.022, 0.28), w: 0.062, h: 0.017 },
            { at: p(0.72, 0.016, 0.2), w: 0.018, h: 0.01 },
          ]
        : [
            { at: knee, w: 0.06, h: 0.045 },
            { at: p(0.4, 0.05, -0.49), w: 0.084, h: 0.03 },
            { at: p(0.46, 0.024, -0.56), w: 0.068, h: 0.021 },
            { at: p(0.5, 0.016, -0.62), w: 0.02, h: 0.012 },
          ];
      k.add(sweep(smooth(blade, front ? 34 : 30), { sides: 48, ends: [0.02, 0.008], side: front ? [0.3 * s, 0, 1] : [1, 0, 0.6 * s] }), (x, y) => {
        const band = Math.sin(Math.abs(x) * 65) > 0.45 ? 0.14 : 0;
        return mixed(HIDE, BACK, (0.05 - y) * 12 + band);
      });

      const plates: readonly [V3, V3, number][] = front
        ? [
            [p(0.44, 0.118, 0.41), p(0.52, 0.084, 0.45), 0.028],
            [p(0.51, 0.088, 0.45), p(0.59, 0.058, 0.43), 0.024],
            [p(0.59, 0.058, 0.42), p(0.66, 0.038, 0.36), 0.019],
          ]
        : [
            [p(0.34, 0.092, -0.44), p(0.4, 0.058, -0.49), 0.024],
            [p(0.4, 0.056, -0.49), p(0.46, 0.032, -0.55), 0.019],
          ];
      for (const [a, b, pw] of plates) {
        k.add(sweep(smooth([
          { at: a, w: pw, h: pw * 0.44 },
          { at: b, w: pw * 0.85, h: pw * 0.38 },
        ], 8), { sides: 18, ends: [0.003, 0.003], side: [0, 1, 0] }), (_x, y) => (y > (a[1] + b[1]) * 0.5 ? SCUTE_LIGHT : SCUTE), { shine: 0.28 });
      }

      const claws: [V3, V3][] = front
        ? [
            [p(0.55, 0.05, 0.5), p(0.602, 0.012, 0.57)],
            [p(0.635, 0.035, 0.445), p(0.704, 0.008, 0.494)],
            [p(0.71, 0.022, 0.32), p(0.784, 0.004, 0.334)],
          ]
        : [
            [p(0.45, 0.03, -0.49), p(0.53, 0.006, -0.502)],
            [p(0.5, 0.022, -0.57), p(0.57, 0.004, -0.604)],
          ];
      for (const [a, b] of claws) {
        const wristAnchor = front ? p(0.49, 0.088, 0.4) : p(0.38, 0.06, -0.48);
        k.add(sweep(smooth([
          { at: wristAnchor, w: 0.016, h: 0.011 },
          { at: a, w: 0.022, h: 0.015 },
        ], 8), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), HIDE);
        const m = between(a, b, 0.52);
        const mid: V3 = [m[0], m[1] + 0.005, m[2]];
        k.add(sweep(smooth([
          { at: a, w: 0.023 },
          { at: mid, w: 0.015 },
          { at: b, w: 0.001 },
        ], 12), { sides: 20, ends: [0.01, "open"], side: [0, 1, 0] }), (_x, y) => (y > a[1] - 0.006 ? shade(HORN, 0.8) : HORN), { shine: 0.36 });
      }
    });
  });
}

const NECK: readonly (readonly [y: number, z: number, w: number])[] = [
  [0.19, 0.3, 0.13],
  [0.25, 0.45, 0.122],
  [0.36, 0.555, 0.107],
  [0.49, 0.59, 0.094],
  [0.61, 0.59, 0.085],
  [0.7, 0.62, 0.08],
];

/** Sculpted sea-leviathan head: armored crown scales, hooked beak, nasal horn, glowing eyes, teeth, cheek fins, jaw & barbels. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.7, 0.6], () => k.group({ y: 0.745, z: 0.655, rx: 0.16, s: 1.75 }, () => {
    const hide: Paint = (_x, y, _z, n) => (n.y > 0.55 && y > 0.02 ? BACK : HIDE);
    k.add(sweep(smooth([
      { at: [0, -0.002, -0.05], w: 0.04, h: 0.04 },
      { at: [0, 0.012, 0], w: 0.06, h: 0.05 },
      { at: [0, 0.012, 0.045], w: 0.056, h: 0.043 },
      { at: [0, 0.006, 0.095], w: 0.042, h: 0.03 },
      { at: [0, 0.006, 0.14], w: 0.041, h: 0.028 },
      { at: [0, 0, 0.168], w: 0.028, h: 0.019 },
    ], 34), { sides: 48, ends: [0.01, 0.006], square: 2.5 }), hide);

    for (const [z, w, h] of [[0.065, 0.036, 0.036], [0.022, 0.044, 0.042], [-0.02, 0.042, 0.038]] as const) {
      k.add(new SphereGeometry(w, 20, 14), BACK, { y: h + 0.006, z, s: [0.9, 0.25, 0.85], shine: 0.25 });
    }

    k.add(sweep(smooth([
      { at: [0, 0.018, 0.138], w: 0.035, h: 0.024 },
      { at: [0, 0.012, 0.164], w: 0.03, h: 0.025 },
      { at: [0, 0.004, 0.178], w: 0.024, h: 0.022 },
      { at: [0, -0.032, 0.186], w: 0.003, h: 0.004 },
    ], 14), { sides: 30, ends: ["open", "open"] }), (_x, y) => (y < -0.006 ? HORN : shade(HORN, 0.88)), { shine: 0.38 });

    k.add(sweep(smooth([
      { at: [0, 0.026, 0.112], w: 0.02 },
      { at: [0, 0.052, 0.12], w: 0.013 },
      { at: [0, 0.088, 0.128], w: 0.002 },
    ], 14), { sides: 26, ends: ["open", 0.001] }), (_x, y) => (y < 0.042 ? shade(HORN, 0.78) : HORN), { shine: 0.36 });

    k.add(sweep(smooth([
      { at: [0, -0.018, 0.015], w: 0.032, h: 0.008 },
      { at: [0, -0.02, 0.1], w: 0.026, h: 0.006 },
      { at: [0, -0.02, 0.138], w: 0.014, h: 0.003 },
    ], 8), { sides: 16 }), EMBER, { glow: true });

    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.024, 0.048, 0.082], w: 0.0095 },
        { at: [s * 0.048, 0.053, 0.038], w: 0.0155 },
        { at: [s * 0.062, 0.05, -0.012], w: 0.0085 },
      ], 18), { sides: 20, ends: [0.004, 0.012], side: [0, 1, 0] }), BACK);
      k.add(sweep(smooth([
        { at: [s * 0.04, 0.014, 0.068], w: 0.006 },
        { at: [s * 0.052, 0.012, 0.044], w: 0.007 },
        { at: [s * 0.054, 0.015, 0.022], w: 0.0055 },
      ], 10), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), BACK);

      k.add(new SphereGeometry(0.01, 14, 10), BACK, { x: s * 0.019, y: 0.024, z: 0.156 });
      k.add(new SphereGeometry(0.005, 10, 8), 0x16200e, { x: s * 0.021, y: 0.025, z: 0.165 });

      k.add(new SphereGeometry(0.0155, 24, 18), 0xffd23c, { x: s * 0.051, y: 0.029, z: 0.045, s: [0.65, 0.96, 1.22], glow: true });
      k.add(shape.box(0.0042, 0.022, 0.007), 0x16200e, { x: s * 0.0615, y: 0.029, z: 0.048, ry: s * 0.3 });

      k.add(sweep(smooth([
        { at: [s * 0.034, 0.042, -0.02], w: 0.023 },
        { at: [s * 0.056, 0.084, -0.066], w: 0.019 },
        { at: [s * 0.07, 0.108, -0.122], w: 0.0125 },
        { at: [s * 0.072, 0.148, -0.165], w: 0.0015 },
      ], 30), { sides: 30, ends: ["open", 0.001] }), (_x, y) => {
        if (y < 0.064) return shade(HORN, 0.74);
        return Math.sin(y * 190) > 0.4 ? shade(HORN, 0.82) : HORN;
      }, { shine: 0.34 });

      const finPts: V3[][] = [
        [[s * 0.05, 0.022, -0.012], [s * 0.05, -0.008, -0.004], [s * 0.044, -0.036, 0.006]],
        [[s * 0.09, 0.036, -0.038], [s * 0.08, -0.004, -0.034], [s * 0.086, -0.034, -0.024]],
        [[s * 0.125, 0.05, -0.065], [s * 0.1, -0.002, -0.062], [s * 0.118, -0.038, -0.05]],
        [[s * 0.154, 0.062, -0.086], [s * 0.114, -0.004, -0.085], [s * 0.132, -0.054, -0.07]],
      ];
      const finRows = Array.from({ length: 10 }, (_, r) => {
        const t = (r / 9) * 3;
        const i = Math.min(2, Math.floor(t));
        const f = t - i;
        const a = finPts[i]!;
        const b = finPts[i + 1]!;
        const p0 = lerp(a[0]!, b[0]!, f);
        const p1 = lerp(a[1]!, b[1]!, f);
        const p2 = lerp(a[2]!, b[2]!, f);
        return [p0, lerp(p0, p1, 0.5), p1, lerp(p1, p2, 0.5), p2];
      });
      k.add(sheet(s > 0 ? finRows : finRows.map((r) => [...r].reverse()), 0.004), (x) => (Math.abs(x) > 0.09 ? 0xe9b44c : BACK), { thin: 0.35 });
      for (const colIdx of [0, 1, 2]) {
        k.add(sweep(smooth(finPts.map((r, rIdx) => ({ at: r[colIdx]!, w: 0.0045 - rIdx * 0.001 })), 10), { sides: 12, ends: ["open", 0.001], side: [0, 0, 1] }), DEEP);
      }

      for (const [z, h] of [[0.048, 0.018], [0.072, 0.022], [0.098, 0.024], [0.126, 0.021]] as const) {
        k.add(shape.cone(0.0075, h, 14), IVORY, { x: s * 0.036, y: -0.019 - h * 0.3, z, rx: Math.PI });
      }
    });

    k.part("jaw", [0, -0.014, 0], () => k.group({ y: -0.016, rx: 0.16 }, () => {
      k.add(sweep(smooth([
        { at: [0, -0.01, -0.022], w: 0.045, h: 0.024 },
        { at: [0, -0.016, 0.04], w: 0.043, h: 0.021 },
        { at: [0, -0.015, 0.1], w: 0.034, h: 0.017 },
        { at: [0, -0.008, 0.152], w: 0.022, h: 0.011 },
      ], 24), { sides: 36, ends: [0.01, 0.008], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.35 ? BELLY : HIDE));

      k.add(sweep(smooth([
        { at: [0, -0.004, 0.02], w: 0.022, h: 0.006 },
        { at: [0, -0.002, 0.08], w: 0.018, h: 0.005 },
        { at: [0, 0.001, 0.125], w: 0.008, h: 0.003 },
      ], 10), { sides: 16, ends: ["open", 0.002] }), 0xc84c5c);
      k.add(sweep(smooth([
        { at: [0, -0.034, 0.04], w: 0.009 },
        { at: [0, -0.032, 0.105], w: 0.0065 },
        { at: [0, -0.018, 0.15], w: 0.003 },
      ], 10), { sides: 14, ends: [0.003, 0.002] }), SCUTE);

      both((s) => {
        for (const [z, h] of [[0.068, 0.016], [0.095, 0.018], [0.122, 0.018]] as const) {
          k.add(shape.cone(0.0068, h, 14), IVORY, { x: s * 0.027, y: 0.007, z });
        }
        k.add(sweep(smooth([
          { at: [s * 0.014, -0.026, 0.12], w: 0.0095 },
          { at: [s * 0.02, -0.056, 0.122], w: 0.007 },
          { at: [s * 0.028, -0.082, 0.138], w: 0.0042 },
          { at: [s * 0.032, -0.102, 0.156], w: 0.0012 },
        ], 22), { sides: 18, ends: ["open", 0.001] }), HORN);
      });
    }));
  }));
}

function dragonTurtleModel(k: Kit, banner: number): void {
  k.group({ z: -0.09, s: 0.93 }, () => {
    buildShell(k, banner);
    both((s) => {
      buildLimbs(k, s, true);
      buildLimbs(k, s, false);
    });

    k.part("tail", [0, 0.12, -0.42], () => k.soft((_x, _y, z) => (-0.4 - z) / 0.12, () => {
      k.add(sweep(smooth([
        { at: [0, 0.12, -0.38], w: 0.072, h: 0.062 },
        { at: [0, 0.09, -0.52], w: 0.05, h: 0.044 },
        { at: [0, 0.055, -0.64], w: 0.03, h: 0.028 },
        { at: [0, 0.05, -0.76], w: 0.006 },
      ], 30), { sides: 36, ends: ["open", 0.004] }), (_x, _y, _z, n) => (n.y < -0.4 ? BELLY : n.y > 0.45 ? BACK : HIDE));

      for (const [y, z, h] of [[0.154, -0.47, 0.064], [0.122, -0.55, 0.056], [0.092, -0.63, 0.048], [0.072, -0.7, 0.038]] as const) {
        k.add(sweep(smooth([
          { at: [0, y - 0.015, z], w: h * 0.25, h: h * 0.45 },
          { at: [0, y + h * 0.68, z - h * 0.55], w: 0.002, h: 0.002 },
        ], 8), { sides: 12, ends: ["open", 0.001], side: [1, 0, 0] }), (_x, py) => (py > y + h * 0.2 ? shade(SCUTE, 1.15) : SCUTE));
      }
      k.add(sweep(smooth([
        { at: [0, 0.052, -0.71], w: 0.022, h: 0.012 },
        { at: [0, 0.052, -0.76], w: 0.046, h: 0.01 },
        { at: [0, 0.056, -0.815], w: 0.002, h: 0.002 },
      ], 12), { sides: 12, ends: [0, 0.001] }), SCUTE, { facet: true });
    }));

    k.part("neck", [0, 0.25, 0.42], () => {
      k.soft((_x, y, z) => (z - 0.38 + (y - 0.25) * 0.5) / 0.16, () => {
        k.add(sweep(smooth(NECK.map(([y, z, w]) => ({ at: [0, y, z] as V3, w, h: w * 1.02 })), 48), { sides: 52, ends: ["open", 0.02] }), (_x, _y, _z, n) => mixed(HIDE, BACK, (n.y * 0.7 - n.z * 0.9 - 0.45) * 1.8));

        const of = (t: number): readonly [number, number, number] => {
          const j = Math.min(NECK.length - 2, Math.floor(t));
          const f = t - j;
          return [0, 1, 2].map((c) => NECK[j]![c]! * (1 - f) + NECK[j + 1]![c]! * f) as [number, number, number];
        };
        for (let i = 0; i < 16; i++) {
          const [a, b] = [of(0.5 + i * 0.27), of(0.5 + (i + 0.92) * 0.27)];
          const [dy, dz] = [b[0] - a[0], b[1] - a[1]];
          const len = Math.hypot(dy, dz) || 1;
          const front = ([y, z, w]: readonly [number, number, number], f: number): { at: V3; w: number; h: number } => ({
            at: [0, y - (dz / len) * w * 0.4, z + (dy / len) * w * 0.4],
            w: w * 0.74 * f,
            h: w * 0.69 * f,
          });
          const plateCol = i % 2 ? BELLY : shade(BELLY, 0.87);
          k.add(sweep(smooth([front(a, 0.96), front(b, 1.05)], 4), { sides: 32, ends: ["open", 0.005] }), (_x, y) => (y < (a[0] + b[0]) * 0.5 - 0.01 ? shade(plateCol, 0.82) : plateCol), { crisp: true, shine: 0.15 });
        }
        for (let i = 0; i < 8; i++) {
          const p = of(0.9 + i * 0.49);
          const q = of(1.2 + i * 0.49);
          const [dy, dz] = [q[0] - p[0], q[1] - p[1]];
          const len = Math.hypot(dy, dz) || 1;
          const base: V3 = [0, p[0] + (dz / len) * p[2] * 0.9, p[1] - (dy / len) * p[2] * 0.9];
          const tip: V3 = [0, base[1] + (dz / len) * 0.082 - (dy / len) * 0.04, base[2] - (dy / len) * 0.082 - (dz / len) * 0.04];
          k.add(sweep(smooth([
            { at: base, w: 0.015, h: 0.028 },
            { at: lerp(base, tip, 0.55), w: 0.009, h: 0.017 },
            { at: tip, w: 0.002, h: 0.002 },
          ], 8), { sides: 12, ends: ["open", 0.001], side: [1, 0, 0] }), (_x, y) => (y > base[1] + 0.025 ? shade(SCUTE, 1.18) : SCUTE));
        }
      });
      buildHead(k);
    });
  });
}

function build(k: Kit, banner: number): void {
  dragonTurtleModel(k, banner);
}

export const seaLeviathan: Finished = { gait: SEA_LEVIATHAN, build, wide: true };
