// Very-high-detail Taro, the assassin: scaly reptilian head with finely pleated cloth snout mask,
// golden slit-pupil eyes and gold-trimmed hood with curved spikes; layered laced leather armor,
// throwing knives on a full wrap-around stitched baldric, harnessed glowing poison vials, studded
// pauldrons, streaming banner scarf, muscular limbs with buckled thigh/shin straps, clawed fingers
// and toes, ridged striped tail, and a kris blade dripping poison.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { strand } from "../persons";
import { both, DARK_LEATHER, type Fit, GOLD, type Measures, shade } from "../soldier";
import { BODY, KIT, taro as ordinary } from "../taro";

const SCALE = 0x7cc05a;
const BELLY = 0xc9cf8c;
const BLACK = 0x5d5674;
const DEEP = 0x494460;
const STRAP = 0x93683f;
const POISON = 0x9dff3c;
const CLAW = 0xefe5cb;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const scaleDye = (x: number, y: number, z: number): number => {
  const band = Math.sin(y * 95 + z * 80) * Math.cos(x * 110);
  return band > 0.2 ? shade(SCALE, 1.07) : band < -0.25 ? shade(SCALE, 0.88) : SCALE;
};

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Reptilian skull base.
    k.add(sweep(smooth([
      { at: [0, -0.06, -0.01], w: 0.045, h: 0.045 },
      { at: [0, -0.02, 0], w: 0.061, h: 0.061 },
      { at: [0, 0.022, 0], w: 0.061, h: 0.061 },
      { at: [0, 0.05, -0.004], w: 0.044, h: 0.046 },
    ], 32), { sides: 48, ends: [0.005, 0.01] }), scaleDye);

    // Dark leather neck collar sloping forward.
    k.group({ rx: 0.5 }, () =>
      k.add(sweep([
        { at: [0, -0.15, -0.02], w: 0.051 },
        { at: [0, -0.09, -0.014], w: 0.048 },
        { at: [0, -0.03, -0.008], w: 0.045 },
      ], { sides: 40, ends: ["open", "open"] }), BLACK),
    );

    // Pleated cloth mask wrapped over the snout with folded seams and side wrap bands.
    k.add(sweep(smooth([
      { at: [0, -0.026, 0.02], w: 0.063, h: 0.047 },
      { at: [0, -0.027, 0.052], w: 0.054, h: 0.042 },
      { at: [0, -0.028, 0.085], w: 0.044, h: 0.035 },
      { at: [0, -0.031, 0.132], w: 0.032, h: 0.027 },
    ], 36), { sides: 52, ends: ["open", 0.014], square: 2.5 }), (_x, y, z) => {
      const fold = Math.sin(z * 165 - y * 45) * 0.08;
      return shade(DEEP, 1 + fold);
    });
    k.add(sweep(smooth([
      { at: [-0.046, -0.016, 0.044], w: 0.005, h: 0.008 },
      { at: [0, -0.01, 0.096], w: 0.006, h: 0.009 },
      { at: [0.046, -0.016, 0.044], w: 0.005, h: 0.008 },
    ], 24), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), shade(DEEP, 1.25));

    // Exposed scaly snout bridge with dorsal nasal ridge scales and nostril slits.
    k.add(sweep(smooth([
      { at: [0, 0.005, 0.056], w: 0.05, h: 0.013 },
      { at: [0, 0.003, 0.08], w: 0.042, h: 0.012 },
      { at: [0, 0.0, 0.104], w: 0.033, h: 0.011 },
    ], 22), { sides: 36, ends: ["open", 0.005] }), (x, y, z) => (z > 0.091 ? shade(DEEP, 1.42) : scaleDye(x, y, z)));
    for (const z of [0.068, 0.08, 0.092]) {
      k.add(new SphereGeometry(0.005, 14, 10), shade(SCALE, 0.85), { y: 0.015, z, s: [0.7, 0.55, 1.3] });
    }

    // Sculpted glowing golden reptilian eyes, dark vertical slit pupils, eyelids, and scaled brow crests.
    both((s) => {
      k.add(new SphereGeometry(0.0182, 28, 20), 0xffdf3a, { x: s * 0.04, y: 0.02, z: 0.052, s: [0.85, 1.25, 0.65], glow: true });
      k.add(sweep([
        { at: [s * 0.042, 0.006, 0.065], w: 0.0028, h: 0.003 },
        { at: [s * 0.043, 0.02, 0.067], w: 0.0034, h: 0.004 },
        { at: [s * 0.042, 0.034, 0.065], w: 0.0026, h: 0.003 },
      ], { sides: 14, ends: [0.002, 0.002], side: [1, 0, 0] }), 0x14120c, { ry: s * 0.18 });
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.034, 0.075], w: 0.0065, h: 0.0065 },
        { at: [s * 0.04, 0.045, 0.062], w: 0.0095, h: 0.0085 },
        { at: [s * 0.063, 0.036, 0.035], w: 0.0045, h: 0.0045 },
      ], 24), { sides: 18, ends: [0.003, 0.003], side: [0, 1, 0] }), shade(SCALE, 0.8));
      k.add(sweep(smooth([
        { at: [s * 0.026, 0.005, 0.062], w: 0.0038 },
        { at: [s * 0.044, 0.003, 0.056], w: 0.0042 },
        { at: [s * 0.056, 0.01, 0.044], w: 0.0032 },
      ], 14), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(SCALE, 0.72));
    });

    // High-res draped assassin hood with folded seams, inner lining, rolled gold trim and studs.
    const cols = 88;
    const rows = 32;
    const [w, h, front, deep, peak, droop, to] = [0.082, 0.092, 0.03, 0.135, 0.03, 0.052, 2.45];
    const hoodAt = (s: number, a: number): V3 => {
      const r = Math.sqrt(Math.max(0, 1 - Math.max(0, s - 0.35) ** 1.8 / 0.65 ** 1.8));
      const crease = Math.sin(a * 5 + s * 3) * 0.0025 * s;
      return [Math.sin(a) * (w + crease) * r, Math.cos(a) * (h + crease) * r + 0.004 - droop * s * s, front - s * deep + (1 - s) * peak * Math.cos(a)];
    };
    const as = Array.from({ length: cols }, (_, i) => ((i / (cols - 1)) * 2 - 1) * to);
    const hoodRows = Array.from({ length: rows }, (_, j) => {
      const s = j / (rows - 1);
      return as.map((a) => hoodAt(s, a));
    });
    k.add(sheet(hoodRows, 0.0055), (x, _y, z) => (Math.abs(x) < 0.005 && z < 0.01 ? shade(BLACK, 0.84) : z < -0.05 ? shade(BLACK, 0.92) : BLACK), { shine: 0.2 });
    k.add(sweep(as.map((a): Ring => ({ at: hoodAt(0, a), w: 0.008 })), { sides: 18, ends: [0.004, 0.004], side: [0, 0, 1] }), GOLD, { shine: 0.6 });
    for (let i = 4; i < cols - 4; i += 10) {
      const p = hoodAt(0.03, as[i]!);
      k.add(new SphereGeometry(0.0032, 14, 10), shade(GOLD, 1.1), { x: p[0], y: p[1], z: p[2] + 0.006, shine: 0.75 });
    }

    // Three curved dorsal spines piercing cleanly through reinforced collars in the hood.
    for (const [y, z, len, tilt] of [
      [0.09, 0.015, 0.064, -0.18],
      [0.084, -0.034, 0.078, -0.58],
      [0.052, -0.078, 0.066, -0.95],
    ] as const) {
      k.group({ y, z, rx: tilt }, () => {
        k.add(lathe([[0.017, -0.008], [0.019, 0.004], [0.014, 0.01]], 24, { ends: ["open", "open"] }), DARK_LEATHER, { s: [0.55, 1, 1.2] });
        k.add(sweep(smooth([
          { at: [0, -0.006, 0], w: 0.009, h: 0.021 },
          { at: [0, len * 0.45, -len * 0.06], w: 0.0055, h: 0.013 },
          { at: [0, len * 0.92, -len * 0.16], w: 0.0015, h: 0.003 },
        ], 20), { sides: 24, ends: ["open", 0.002] }), (_px, py) => (py > len * 0.38 ? GOLD : 0xc7b756), { shine: 0.5 });
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u, lean = 0 } = m;
  k.add(sweep(smooth([
    { at: [0, waist.y - 0.024, 0], w: waist.w * 1.1, h: waist.h * 1.1 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, waist.y + 0.045, lean * 0.6], w: waist.w * 1.14, h: waist.h * 1.12 },
    { at: [0, chest.y, lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.94, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.034 * u, lean * 1.4], w: 0.044 * u, h: 0.042 * u },
  ], 40), { sides: 64, ends: ["open", "open"], square: 2.3 }), (x, _y, z) => (Math.abs(x) < 0.02 && z > 0 ? shade(BLACK, 0.88) : BLACK), { shine: 0.3 });

  // Overlapping back leather armor panels and stitched central spine seam.
  const backRows = [0, 0.25, 0.5, 0.75, 1].map((t) =>
    [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((uVal): V3 => [
      uVal * (0.06 - t * 0.012),
      chest.y + 0.036 - t * (chest.y + 0.036 - (waist.y + 0.024)),
      -(chest.h * 0.84 + Math.cos(uVal * 1.2) * chest.h * 0.08) * (1 - t) - (waist.h * 1.02 + Math.cos(uVal * 1.2) * waist.h * 0.06) * t + lean * (1 - t * 0.6),
    ]),
  );
  k.add(sheet(backRows, 0.006), shade(BLACK, 1.18), { shine: 0.3 });

  // Three overlapping curved leather breast plates with stitched edges, cross-lacing and corner rivets.
  for (let i = 0; i < 3; i++) {
    const y = chest.y + 0.03 - i * 0.038;
    const h = (i === 2 ? waist.h * 1.2 : chest.h * 1.03) + lean * (1 - i * 0.22) + 0.012;
    const hw = 0.054 - i * 0.006;
    const cols = 22;
    const row = (dy: number, dz: number, s: number): V3[] =>
      Array.from({ length: cols }, (_, c) => {
        const t = (c / (cols - 1)) * 2 - 1;
        return [t * hw * s, y + dy - Math.abs(t) * 0.004, h + dz - t * t * 0.018] as V3;
      });
    k.add(sheet([row(-0.019, 0.011, 0.92), row(-0.009, 0.011, 0.96), row(0, 0.01, 1), row(0.009, 0.008, 1.01), row(0.017, 0.005, 1.02)], 0.0065), (_x, py) => (py < y - 0.013 ? shade(BLACK, 1.05) : shade(BLACK, 1.28)), { shine: 0.35 });
    both((s) => {
      k.add(new SphereGeometry(0.0038, 12, 8), GOLD, { x: s * hw * 0.78, y: y - 0.004, z: h - 0.001, shine: 0.7 });
      if (i < 2) strand(k, [[-s * 0.012, y - 0.012, h + 0.011], [s * 0.012, y - 0.024, h + 0.011]], [0.003, 0.003], STRAP, { flat: 0.8, sides: 10, side: [0, 1, 0] });
    });
  }

  // Bevelled leather belt with open-frame gold buckle, studs, pouches and harnessed glowing poison vials.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[1.0, -0.015 * u], [1.06, -0.011 * u], [1.06, 0.011 * u], [1.0, 0.015 * u]], 68, { square: 2.3, ends: ["open", "open"] }), (_x, py) => (Math.abs(py) > 0.01 * u ? shade(STRAP, 0.82) : STRAP), { y: waist.y, s });
  const frontZ = waist.h * 1.12;
  for (const [w, h, x, y] of [
    [0.034, 0.006, 0, 0.015],
    [0.034, 0.006, 0, -0.015],
    [0.006, 0.03, 0.015, 0],
    [0.006, 0.03, -0.015, 0],
    [0.016, 0.004, 0.005, 0],
  ] as const) {
    k.add(shape.box(w, h, 0.007), GOLD, { x, y: waist.y + y * u, z: frontZ, s: u, shine: 0.75 });
  }
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.8 && Math.abs(c) < 0.35) continue;
    k.add(new SphereGeometry(0.0038, 12, 8), GOLD, { x: c * s[0] * 1.07, y: waist.y, z: d * s[2] * 1.07, shine: 0.75 });
  }

  // Two glowing poison flasks with corked gold necks and leather strap harnesses.
  both((side) => {
    const fx = side * waist.w * 0.62;
    const fz = waist.h * 1.01;
    k.add(lathe([
      [0.008, waist.y - 0.072],
      [0.018, waist.y - 0.06],
      [0.0195, waist.y - 0.044],
      [0.016, waist.y - 0.03],
      [0.008, waist.y - 0.02],
    ], 36, { ends: [0.004, 0] }), (_x, py) => (py > waist.y - 0.032 ? shade(POISON, 0.78) : POISON), { x: fx, z: fz, glow: true });
    k.add(lathe([[0.0205, waist.y - 0.052], [0.021, waist.y - 0.046]], 30, { ends: ["open", "open"] }), DARK_LEATHER, { x: fx, z: fz });
    k.add(lathe([[0.011, -0.008], [0.012, 0], [0.011, 0.008]], 24), GOLD, { x: fx, y: waist.y - 0.015, z: fz, shine: 0.8 });
    k.add(shape.cylinder(0.006, 0.005, 0.01, 18), STRAP, { x: fx, y: waist.y - 0.006, z: fz });
    k.group({ x: side * waist.w * 1.02, y: waist.y - 0.034, z: 0.03, ry: side * 0.9 }, () => {
      k.add(sweep([
        { at: [0, -0.024, 0], w: 0.018, h: 0.012 },
        { at: [0, 0, 0], w: 0.022, h: 0.015 },
        { at: [0, 0.02, 0], w: 0.018, h: 0.011 },
      ], { sides: 24, square: 2.8, ends: [0.004, 0.003] }), STRAP);
      k.add(plate([[-0.017, 0.018], [-0.014, -0.004], [0, -0.012], [0.014, -0.004], [0.017, 0.018]], 0.004, 0.001), DARK_LEATHER, { z: 0.014 });
      k.add(new SphereGeometry(0.0042, 12, 8), GOLD, { y: -0.006, z: 0.018, shine: 0.75 });
    });
  });

  // Three curved dorsal spines along the back.
  for (const [y, z, len] of [
    [shoulder.y + 0.0, -chest.h * 0.72 + lean, 0.072],
    [chest.y - 0.002, -chest.h * 0.92 + lean, 0.08],
    [waist.y + 0.042, -waist.h * 1.02 + lean * 0.5, 0.07],
  ] as const) {
    k.group({ y, z, rx: -1.15 }, () => {
      k.add(lathe([[0.016, -0.006], [0.018, 0.004], [0.013, 0.009]], 20, { ends: ["open", "open"] }), DARK_LEATHER, { s: [0.55, 1, 1.15] });
      k.add(sweep(smooth([
        { at: [0, -0.004, 0], w: 0.01, h: 0.022 },
        { at: [0, len * 0.48, -len * 0.05], w: 0.006, h: 0.013 },
        { at: [0, len * 0.95, -len * 0.14], w: 0.0015, h: 0.003 },
      ], 18), { sides: 22, ends: ["open", 0.002] }), (_px, py) => (py > len * 0.4 ? GOLD : SCALE), { shine: 0.4 });
    });
  }
}

function buildChest(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  // Flowing two-tailed banner scarf wrapped cleanly around the neck with gold clasp pin.
  const [sy, sz] = [m.shoulder.y + 0.028 * u, 0.012];
  k.add(sweep(Array.from({ length: 97 }, (_, i): Ring => {
    const a = (i / 96) * TAU;
    return { at: [Math.sin(a) * 0.07 * u, sy + Math.cos(a) * -0.012 + Math.sin(a * 2) * 0.004, sz + Math.cos(a) * 0.066 * u], w: 0.024 * u, h: 0.02 * u };
  }), { sides: 28, ends: ["open", "open"], side: [0, 1, 0] }), banner);
  k.add(new SphereGeometry(0.009, 18, 14), GOLD, { y: sy - 0.012, z: sz + 0.088 * u, s: [0.9, 1.1, 0.6], shine: 0.85 });

  for (const [s, long, up] of [[1, 0.25, 0.034], [-1, 0.2, -0.03]] as const) {
    const at = (t: number, v: number): V3 => [
      s * (0.018 + t * 0.075) + Math.sin(t * 6 + s) * 0.012,
      sy + up * t - t * t * 0.05 + Math.sin(t * 7.5 + s) * 0.016 + v * (0.02 + t * 0.026),
      sz - 0.066 * u - t * long + v * 0.004,
    ];
    const ts = Array.from({ length: 36 }, (_, i) => i / 35);
    const vs = Array.from({ length: 13 }, (_, i) => -1 + (i / 12) * 2);
    k.add(sheet(vs.map((v) => ts.map((t) => (t === 1 && v === 0 ? at(0.92, 0) : at(t, v)))), 0.0055), banner);
  }

  // Full wrap-around stitched leather baldric (front + shoulder + back) with gold buckle and 3 prominent throwing knives.
  const [h, y0, y1] = [m.chest.h * 1.12, m.shoulder.y + 0.012, m.waist.y + 0.018];
  const at = (t: number): V3 => [
    -0.082 + t * 0.15,
    y0 + (y1 - y0) * t,
    h * (0.55 + 0.5 * Math.sin(Math.min(1, t * 1.25) * HALF)) - t * t * 0.022 + 0.004,
  ];
  const bTs = Array.from({ length: 32 }, (_, i) => i / 31);
  k.add(sheet([[-0.015, 0], [-0.0075, 0.001], [0, 0.002], [0.0075, 0.001], [0.015, 0]].map(([d, dz]) => bTs.map((t): V3 => {
    const p = at(t);
    return [p[0] + d * 0.7, p[1] + d, p[2] + 0.005 + dz];
  })), 0.006), STRAP);
  k.add(sweep(smooth([
    { at: [0.068, y1, -m.waist.h * 0.96], w: 0.013, h: 0.005 },
    { at: [0.01, (y0 + y1) * 0.5, -m.chest.h * 1.02], w: 0.013, h: 0.005 },
    { at: [-0.075, y0, -m.chest.h * 0.68], w: 0.013, h: 0.005 },
    { at: [-0.082, y0, h * 0.56], w: 0.013, h: 0.005 },
  ], 28), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), STRAP);

  for (const t of [0.3, 0.52, 0.74]) {
    const p = at(t);
    k.group({ x: p[0], y: p[1], z: p[2] + 0.014, rz: 0.75 }, () => {
      k.add(shape.box(0.019, 0.013, 0.009), DARK_LEATHER, { y: -0.004 });
      k.add(plate([[-0.0075, -0.034], [0, -0.048], [0.0075, -0.034], [0.0075, 0.006], [-0.0075, 0.006]], 0.0055, 0.0012), 0xd4dde5, { shine: 0.92 });
      k.add(shape.box(0.024, 0.0055, 0.0085), GOLD, { y: 0.006, shine: 0.85 });
      k.add(lathe([[0.006, 0.006], [0.0065, 0.032]], 20), GOLD, { shine: 0.85 });
      k.add(shape.ring(0.0065, 0.0024), GOLD, { y: 0.038, shine: 0.88 });
    });
  }

  // Layered leather shoulder pauldrons with rolled gold rims, rivets and curved gold shoulder spikes.
  both((s) => k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.008, z: m.shoulder.z ?? 0, rz: -s * 0.41 }, () => {
    k.add(sweep([
      { at: [0, -0.026, 0], w: 0.049, h: 0.051 },
      { at: [0, 0.004, 0], w: 0.047, h: 0.049 },
      { at: [0, 0.028, 0], w: 0.027, h: 0.029 },
    ], { sides: 44, ends: ["open", 0.008] }), DEEP, { shine: 0.35 });

    for (let i = 1; i >= 0; i--) {
      k.add(sweep([
        { at: [0, -0.034 - i * 0.026, 0], w: 0.058, h: 0.062 },
        { at: [0, -0.027 - i * 0.026, 0], w: 0.058, h: 0.062 },
        { at: [0, 0.002 - i * 0.024, 0], w: 0.054, h: 0.058 },
        { at: [0, 0.028 - i * 0.02, 0], w: 0.029, h: 0.032 },
      ], { sides: 56, ends: ["open", 0.008] }), (_x, y) => (y < -0.028 - i * 0.026 ? GOLD : i ? BLACK : shade(BLACK, 1.2)), { shine: 0.35, crisp: true });
      for (let r = 0; r < 8; r++) {
        const a = (r / 8) * TAU;
        k.add(new SphereGeometry(0.0032, 12, 8), GOLD, { x: Math.cos(a) * 0.056, y: -0.02 - i * 0.025, z: Math.sin(a) * 0.06, shine: 0.85 });
      }
    }
    k.add(lathe([[0.018, 0.026], [0.02, 0.032], [0.014, 0.036]], 24), GOLD, { x: s * 0.008, rz: -s * 0.28, shine: 0.85 });
    k.add(sweep(smooth([
      { at: [0, 0, 0], w: 0.014 },
      { at: [s * 0.006, 0.035, 0], w: 0.008 },
      { at: [s * 0.018, 0.072, 0], w: 0.0018 },
    ], 18), { sides: 28, ends: ["open", 0.002] }), GOLD, { x: s * 0.008, y: 0.028, rz: -s * 0.22, shine: 0.85 });
  }));
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  k.add(sweep(smooth([
    { at: mix(from, at, 0.05), w: 0.033 * m.arm },
    { at: mix(from, at, 0.35), w: 0.038 * m.arm },
    { at: mix(from, at, 0.65), w: 0.034 * m.arm },
    { at: mix(from, at, 0.84), w: 0.028 * m.arm },
  ], 28), { sides: 48, ends: [0.004, 0.004] }), DEEP, { shine: 0.3 });
  for (const t of [0.28, 0.68]) {
    k.add(sweep([
      { at: mix(from, at, t - 0.055), w: (0.042 - t * 0.012) * m.arm },
      { at: mix(from, at, t + 0.055), w: (0.042 - t * 0.012) * m.arm },
    ], { sides: 40, ends: [0, 0] }), STRAP);
    const p = mix(from, at, t);
    k.add(shape.box(0.012, 0.014, 0.008), GOLD, { x: p[0], y: p[1], z: p[2] + (0.04 - t * 0.01) * m.arm, shine: 0.75 });
  }

  const size = 0.03 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const side = at[0] > 0 ? 1 : -1;
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), SCALE, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, clawLen: number): void => {
      const pts = [0, 0.14, 0.28, 0.45, 0.62, 0.8, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y, Math.sin(e) * r], w: w * (1 - t * 0.2) * (1 + 0.1 * Math.cos(t * 14)) };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SCALE, 1.04));
      const end = pts[pts.length - 1]!.at;
      const eTip = wrist + b + (b - a) * 0.25;
      k.add(sweep(smooth([
        { at: end, w: w * 0.55 },
        { at: [Math.cos(eTip) * (r + clawLen * 0.5), y - clawLen * 0.1, Math.sin(eTip) * (r + clawLen * 0.5)], w: w * 0.36 },
        { at: [Math.cos(eTip) * (r + clawLen), y - clawLen * 0.25, Math.sin(eTip) * (r + clawLen)], w: 0.04 },
      ], 7), { sides: 12, ends: ["open", 0.03], side: [0, 1, 0] }), CLAW);
    };
    if (side < 0) {
      [-0.64, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.23, 0.42));
      finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.4);
    } else {
      [-0.62, -0.2, 0.22, 0.62].forEach((y, i) => finger(y, 0.6, 2.2 - Math.abs(i - 1.5) * 0.15, 0.94, 0.22, 0.85));
      finger(0.54, -0.3, -1.5, 0.96, 0.23, 0.72);
    }
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  k.add(sweep(smooth([
    { at: mix(ankle, knee, 0.02), w: 0.024 * m.leg },
    { at: mix(ankle, knee, 0.3), w: 0.035 * m.leg },
    { at: mix(ankle, knee, 0.68), w: 0.038 * m.leg },
    { at: mix(ankle, knee, 1.02), w: 0.038 * m.leg },
  ], 28), { sides: 44, ends: [0.002, 0.012] }), DEEP, { shine: 0.3 });
  k.add(sweep([
    { at: mix(ankle, knee, 0.42), w: 0.039 * m.leg },
    { at: mix(ankle, knee, 0.56), w: 0.04 * m.leg },
  ], { sides: 40, ends: [0, 0] }), STRAP);
  const sp = mix(ankle, knee, 0.49);
  k.add(shape.box(0.012, 0.012, 0.007), GOLD, { x: sp[0] + side * 0.01, y: sp[1], z: sp[2] + 0.038 * m.leg, shine: 0.75 });
  k.add(new SphereGeometry(0.034 * m.leg, 28, 18), shade(DEEP, 1.15), { x: knee[0], y: knee[1], z: knee[2] + 0.014, s: [0.95, 1.1, 0.65], shine: 0.35 });

  k.add(sweep([
    { at: [x, y - 0.014 * m.unit, z], w: 0.022 * m.leg },
    { at: [mix(ankle, knee, 0.25)[0], mix(ankle, knee, 0.25)[1], mix(ankle, knee, 0.25)[2]], w: 0.026 * m.leg },
  ], { sides: 32, ends: ["open", "open"] }), scaleDye);
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.22, s: m.unit }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.022, -0.03], w: 0.018 * m.leg, h: 0.018 },
      { at: [0, 0.024, 0.005], w: 0.026 * m.leg, h: 0.022 },
      { at: [0, 0.013, 0.042], w: 0.034 * m.leg, h: 0.013 },
    ], 16), { sides: 32, ends: [0.008, 0.006], square: 2.5 }), SCALE);
    for (const i of [-1, 0, 1]) {
      const tx = i * 0.024 * m.leg;
      const tz = 0.042 - Math.abs(i) * 0.006;
      k.add(sweep(smooth([
        { at: [tx * 0.7, 0.014, 0.028], w: 0.01, h: 0.009 },
        { at: [tx, 0.01, tz + 0.022], w: 0.0085, h: 0.0075 },
      ], 6), { sides: 18, ends: ["open", 0.004] }), SCALE);
      k.add(sweep(smooth([
        { at: [tx, 0.01, tz + 0.02], w: 0.0075 },
        { at: [tx * 1.12, 0.008, tz + 0.042], w: 0.0045 },
        { at: [tx * 1.18, 0.003, tz + 0.056], w: 0.0012 },
      ], 7), { sides: 14, ends: ["open", 0.001] }), CLAW);
    }
  });
}

function buildTail(k: Kit, m: Measures): void {
  const u = m.unit;
  const line = smooth([
    { at: [0, m.hip.y + 0.012, -0.034], w: 0.048 * u },
    { at: [0, 0.155 * u, -0.11], w: 0.038 * u },
    { at: [-0.004, 0.09 * u, -0.18], w: 0.03 * u },
    { at: [-0.016, 0.055 * u, -0.255], w: 0.022 * u },
    { at: [-0.036, 0.06 * u, -0.325], w: 0.014 * u },
    { at: [-0.06, 0.09 * u, -0.38], w: 0.008 * u },
    { at: [-0.07, 0.135 * u, -0.41], w: 0.003 * u },
  ], 52);
  const paint: Paint = (_x, _y, z, n) => {
    if (Math.floor(z * 26) % 3 === 0) return BLACK;
    return n.y < -0.45 ? BELLY : SCALE;
  };
  const ridge = (p: Ring, s: number): void => {
    k.add(sweep(smooth([
      { at: [p.at[0], p.at[1] + p.w * 0.65, p.at[2]], w: p.w * 0.25, h: p.w * 0.45 },
      { at: [p.at[0], p.at[1] + p.w * 1.38, p.at[2] - 0.012 * s], w: p.w * 0.08, h: p.w * 0.16 },
    ], 5), { sides: 12, ends: ["open", 0.002], side: [1, 0, 0] }), 0xc7b756);
  };
  const half = 26;
  const root = line[0]!.at;
  const middle: V3 = [-0.016, 0.055 * u, -0.255];
  k.part("tail", root, () => {
    k.soft((_x, _y, z) => (root[2] - z) / 0.06 + 0.2, () => {
      k.add(sweep(line.slice(0, half + 1), { sides: 40, ends: ["open", "open"] }), paint);
      for (let i = 2; i < half; i += 4) ridge(line[i]!, 1);
    });
    k.part("tailEnd", middle, () =>
      k.soft((_x, y, z) => Math.hypot(y - middle[1], z - middle[2]) / 0.05, () => {
        k.add(sweep(line.slice(half), { sides: 36, ends: ["open", 0.004] }), paint);
        for (let i = half + 2; i < line.length - 4; i += 4) ridge(line[i]!, 0.7);
      }),
    );
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.42, rz: 0.34, ry: 0.35 }, () => {
    const n = 80;
    const wave = (t: number): number => Math.sin(t * 11) * 0.0125 * (1 - t * 0.5);
    const bladeRings: Ring[] = Array.from({ length: n }, (_, i): Ring => {
      const t = i / (n - 1);
      return { at: [wave(t), 0.045 + t * 0.27, 0], w: 0.0235 * (1 - t ** 2.5) + 0.001, h: 0.0078 * (1 - t ** 3) + 0.001 };
    });
    const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.002] });
    const bp = blade.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < n - 1; j++) {
      const t = j / (n - 1);
      const inFuller = t > 0.05 && t < 0.78;
      for (const idx of [2, 6]) {
        const ki = j * 8 + idx;
        bp.setZ(ki, bp.getZ(ki) * (inFuller ? 0.52 : 0.9));
      }
      for (const idx of [1, 3, 5, 7]) {
        const ki = j * 8 + idx;
        bp.setX(ki, bladeRings[j]!.at[0] + (bp.getX(ki) - bladeRings[j]!.at[0]) * 0.65);
        bp.setZ(ki, bp.getZ(ki) * 1.15);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (x, y) => {
      const t = (y - 0.045) / 0.27;
      const cx = wave(Math.min(1, Math.max(0, t)));
      return Math.abs(x - cx) < 0.008 && t < 0.78 ? 0x74857e : 0xa3b6ae;
    }, { facet: true, shine: 0.9 });

    for (const s of [-1, 1]) {
      const sidePts = Array.from({ length: 64 }, (_, i): Ring => {
        const t = 0.08 + (i / 63) * 0.9;
        return { at: [wave(t) + s * 0.0225 * (1 - t ** 2.5), 0.045 + t * 0.27, 0], w: 0.0052 * (1 - t * 0.35) };
      });
      k.add(sweep(sidePts, { sides: 14, ends: [0.002, 0.003] }), POISON, { glow: true });
    }
    k.add(new SphereGeometry(0.0098, 20, 16), POISON, { x: 0.012, y: 0.085, z: 0.006, s: [0.8, 1.6, 0.8], glow: true });
    k.add(new SphereGeometry(0.0072, 18, 14), POISON, { x: -0.022, y: 0.142, s: [0.8, 1.7, 0.8], glow: true });
    k.add(new SphereGeometry(0.006, 16, 12), POISON, { x: 0.018, y: 0.215, z: -0.004, s: [0.75, 1.6, 0.75], glow: true });

    strand(k, [[-0.048, 0.06, 0], [-0.026, 0.041, 0], [0, 0.04, 0], [0.026, 0.039, 0], [0.048, 0.02, 0]], [0.006, 0.01, 0.012, 0.01, 0.006], GOLD, { flat: 0.9, sides: 24, side: [0, 1, 0], shine: 0.88 });
    k.add(lathe(Array.from({ length: 29 }, (_, i) => [i % 2 ? 0.0125 : 0.0102, -0.04 + i * 0.0027] as const), 32, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.04) / 0.0027) % 2 ? DARK_LEATHER : STRAP));
    k.add(lathe([[0.01, -0.009], [0.018, -0.004], [0.018, 0.004], [0.01, 0.009]], 32), GOLD, { y: -0.05, shine: 0.88 });
    k.add(new SphereGeometry(0.006, 16, 12), POISON, { y: -0.06, glow: true });
  });
}

function buildLoincloth(k: Kit, f: Fit, side: 1 | -1): void {
  const { waist, unit: u } = f.m;
  k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.09)) * 0.85, () => {
    for (const [a0, a1, long, c] of [
      [0.04, 0.64, 0.128, f.banner],
      [0.6, 1.3, 0.092, BLACK],
      [1.28, 2.05, 0.104, DEEP],
      [2.05, 2.75, 0.116, BLACK],
    ] as const) {
      const ts = Array.from({ length: 14 }, (_, i) => 1 - i / 13);
      const as = Array.from({ length: 13 }, (_, i) => a0 + (a1 - a0) * (i / 12));
      const rows = ts.map((t) =>
        as.map((a, i): V3 => {
          const uPos = (i / (as.length - 1)) * 2 - 1;
          const tip = 1.14 - Math.abs(uPos) * 0.24;
          return [side * Math.sin(a) * waist.w * (1.08 + t * 0.3), waist.y - 0.004 - t * long * u * tip, Math.cos(a) * waist.h * (1.1 + t * 0.46)];
        }),
      );
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.005), c);
      const am = (a0 + a1) * 0.5;
      k.add(new SphereGeometry(0.0036, 12, 8), GOLD, { x: side * Math.sin(am) * waist.w * 1.14, y: waist.y - 0.014, z: Math.cos(am) * waist.h * 1.16, shine: 0.75 });
    }
  });
}

function buildTaro(k: Kit, banner: number): void {
  const { m } = BODY;
  const reach = m.upper + m.fore;
  const twist = KIT.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, KIT.stance.handR), L: target(1, KIT.stance.handL) };
  const hintR = turned(KIT.stance.elbowR, -twist);
  const hintL = turned(KIT.stance.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: BLACK, cuff: BLACK, ...BODY.cloth },
    skin: BODY.skin,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? KIT.stance.feet.left : KIT.stance.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.038 * m.leg },
        { at: lerp(hip, mid, 0.42), w: 0.041 * m.leg },
        { at: lerp(hip, mid, 0.78), w: 0.035 * m.leg },
        { at: lerp(hip, mid, 1.05), w: 0.032 * m.leg },
      ], 24), { sides: 44, ends: ["open", 0.015 * m.leg] }), BLACK);
      k.add(sweep([
        { at: lerp(hip, mid, 0.64), w: 0.039 * m.leg },
        { at: lerp(hip, mid, 0.74), w: 0.038 * m.leg },
      ], { sides: 36, ends: [0, 0] }), STRAP);
      buildLoincloth(k, fit, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      k.group({ z: m.lean ?? 0 }, () => buildChest(k, fit));
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number =>
          0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([
                { at: lerp(shoulder, mid, -0.14), w: 0.03 * m.arm },
                { at: lerp(shoulder, mid, 0.24), w: 0.039 * m.arm },
                { at: lerp(shoulder, mid, 0.84), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.16), w: 0.032 * m.arm },
                { at: lerp(mid, end, 0.45), w: 0.032 * m.arm },
                { at: lerp(mid, end, 0.82), w: 0.025 * m.arm },
              ], 40), { sides: 48, ends: [0.014 * m.arm, "open"] }), BLACK);
            });
            k.add(new SphereGeometry(0.032 * m.arm, 24, 18), shade(DEEP, 1.15), { x: mid[0], y: mid[1], z: mid[2] - 0.008, shine: 0.3 });
            buildHand(k, m, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });

  buildTail(k, m);
}

export const taro: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildTaro(k, banner),
};
