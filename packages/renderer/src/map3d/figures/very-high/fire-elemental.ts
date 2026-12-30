// Very-high-detail Fire Elemental: dense spiraling flame body with multi-forked tongues and inner magma core,
// multi-layered chiseled obsidian carapace plates over branching glowing magma faults, sculpted forearm bracers
// and 3-jointed rock-crust fists, and a craggy molten face mask with ridged volcanic horns and blazing crown plumes.
import { BufferAttribute, type BufferGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { type Fire, fireAt, lerp, mix, ring, spike } from "../chaos";
import type { Finished } from "../finished";
import type { PartName } from "../../rig";
import { both } from "../soldier";

const ORDINARY = finished("fire-elemental")!;

const HOT: Fire = { root: 0xfffbd2, middle: 0xff9014, tip: 0x9e1408 };
const at = (t: number): number => fireAt(t, HOT);
const CORE = 0x5c3b34;
const CORE_DARK = 0x3f2728;
const CORE_EDGE = 0x764c40;

const TAU = Math.PI * 2;
const SKIRT: readonly PartName[] = ["x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8"];
const CROWN: readonly PartName[] = ["x9", "x10", "x11", "x12", "x13"];

const BODY_BASE: readonly Ring[] = [
  ring(0, 0.03, -0.01, 0.17, 0.16),
  ring(0, 0.14, -0.01, 0.215, 0.2),
  ring(0, 0.3, -0.005, 0.165, 0.15),
  ring(0, 0.42, 0, 0.135, 0.12),
  ring(0, 0.54, 0, 0.18, 0.14),
  ring(0, 0.66, -0.005, 0.205, 0.145),
  ring(0, 0.74, -0.01, 0.13, 0.11),
  ring(0, 0.79, 0, 0.08, 0.08),
];

function crustPaint(x: number, y: number, z: number): number {
  const n = Math.abs(Math.sin(x * 73 + y * 131 + z * 97));
  return n > 0.72 ? CORE_EDGE : mix(CORE, CORE_DARK, n / 0.72);
}

/** High-resolution glowing magma seam along smoothed points. */
function fineSeam(k: Kit, points: readonly V3[], width = 0.007, colour = 0xffdc68, sides = 8): void {
  const rings = points.map((p, i) => ({
    at: p,
    w: i === 0 || i === points.length - 1 ? width * 0.25 : width,
  }));
  k.add(sweep(smooth(rings, Math.max(points.length * 3, 10)), { sides }), colour, { glow: true });
}

/** Sculpts a sweep into spiraling flame ridges for living fire currents. */
function flameFlute(g: BufferGeometry, sides: number, ridges: number, depth: number, twist: number): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  const rows = Math.floor(p.count / sides);
  for (let r = 0; r < rows; r++) {
    const t = r / Math.max(1, rows - 1);
    let [cx, cz] = [0, 0];
    for (let i = 0; i < sides; i++) {
      cx += p.getX(r * sides + i) / sides;
      cz += p.getZ(r * sides + i) / sides;
    }
    for (let i = 0; i < sides; i++) {
      const idx = r * sides + i;
      const a = (i / sides) * TAU + t * twist;
      const wave = 1 + Math.sin(a * ridges) * depth * Math.sin(t * Math.PI);
      p.setX(idx, cx + (p.getX(idx) - cx) * wave);
      p.setZ(idx, cz + (p.getZ(idx) - cz) * wave);
    }
  }
  g.computeVertexNormals();
  return g;
}

interface Plume {
  height: number;
  width: number;
  lean?: readonly [number, number];
  curl?: number;
  sides?: number;
  steps?: number;
  from?: number;
  flat?: number;
  ridge?: number;
  fork?: number;
}

/** A sculpted curved flame tongue with dense fluting and an upward-curling secondary fork. */
function plume(k: Kit, origin: V3, look: Plume): void {
  const { height, width, lean = [0, 0], curl = 0.25, sides = 28, steps = 26, from = 0, flat = 1, ridge = 0.14, fork = 0 } = look;
  const wide = [0.65, 1.0, 0.88, 0.56, 0.03];
  const control = [0, 0.22, 0.48, 0.75, 1].map((t, i): Ring => {
    const swing = Math.sin(t * Math.PI * 1.35) * curl * width;
    const far = t * t;
    return ring(origin[0] + lean[0] * far + swing, origin[1] + height * t, origin[2] + lean[1] * far, width * wide[i]!, width * wide[i]! * flat);
  });
  const rings = smooth(control, steps);
  const g = flameFlute(sweep(rings, { sides, ends: [width * 0.28, 0.001] }), sides, 4, ridge, curl > 0 ? 1.7 : -1.7);
  k.add(g, (_x, y) => at(from + ((y - origin[1]) / height) * (1 - from)), { glow: true });
  if (fork > 0) {
    const sideSign = Math.sign(curl || 1);
    const split: V3 = [
      origin[0] + lean[0] * 0.14 + sideSign * width * 0.34,
      origin[1] + height * 0.28,
      origin[2] + lean[1] * 0.14,
    ];
    plume(k, split, {
      height: height * fork,
      width: width * 0.52,
      lean: [lean[0] * 0.55 + sideSign * 0.035, lean[1] * 0.55],
      curl: -curl * 0.75,
      sides: Math.max(18, sides - 8),
      steps: Math.max(16, steps - 8),
      from: Math.min(0.6, from + 0.24),
      flat,
      ridge: ridge * 0.85,
    });
  }
}

/** Subdivides a 2D polygon outline for smoother, chiseled carapace plate edges. */
function subdivideOutline(outline: readonly (readonly [number, number])[], subs = 2): readonly (readonly [number, number])[] {
  const out: [number, number][] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % outline.length]!;
    for (let s = 0; s < subs; s++) {
      const t = s / subs;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** A multi-ring beveled basalt crust plate built with chiseled facets and darker chamfered edges. */
function crustPlate(k: Kit, center: V3, rot: V3, outline: readonly (readonly [number, number])[], bulge: number, thick: number): void {
  const dense = subdivideOutline(outline, 4);
  const n = dense.length;
  const far = Math.max(...dense.map(([x, y]) => Math.hypot(x, y))) || 1;
  const ringPts = (scale: number, zOff: number, jagged: number): V3[] =>
    dense.map(([x, y], i) => {
      const r = Math.hypot(x, y) / far;
      const bump = Math.sin(i * 2.1 + x * 48 + y * 63) * jagged;
      const z = bulge * (1 - r * r * scale * scale) + zOff + bump;
      return [x * scale, y * scale, z];
    });
  const rows: V3[][] = [
    Array.from({ length: n }, () => [0, 0, bulge + thick * 0.38] as V3),
    ringPts(0.2, thick * 0.35, 0.004),
    ringPts(0.38, thick * 0.29, 0.0045),
    ringPts(0.54, thick * 0.22, 0.0045),
    ringPts(0.7, thick * 0.14, 0.004),
    ringPts(0.83, thick * 0.04, 0.003),
    ringPts(0.92, -thick * 0.12, 0.002),
    ringPts(0.97, -thick * 0.42, 0.0015),
    ringPts(1.0, -thick, 0.001),
  ];
  const closed = rows.map((row) => [...row, row[0]!]);
  k.group({ x: center[0], y: center[1], z: center[2], rx: rot[0], ry: rot[1], rz: rot[2] }, () => {
    k.add(sheet(closed, 0), (x, y, z) => {
      const dist = Math.hypot(x, y) / far;
      return dist > 0.84 ? CORE_DARK : crustPaint(x, y, z);
    }, { facet: true, crisp: true });
  });
}

/** A faceted volcanic rock chunk with dense chiseled fractured faces. */
function basaltShard(k: Kit, pos: V3, radius: number, scale: V3, rot: V3, detail = 2): void {
  const g = shape.rock(radius, detail);
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const d = 0.82 + 0.34 * Math.abs(Math.sin(x * 57 + y * 89 + z * 113)) + 0.06 * Math.cos(x * 141 - z * 127);
    p.setXYZ(i, x * d, y * d, z * d);
  }
  g.computeVertexNormals();
  k.add(g, crustPaint, { x: pos[0], y: pos[1], z: pos[2], s: scale, rx: rot[0], ry: rot[1], rz: rot[2], facet: true, crisp: true });
}

/** Builds one articulated 3-segment rock-crust finger with glowing magma knuckles and obsidian claw. */
function fireFinger(k: Kit, base: V3, dir: V3, length: number, width: number, curlDown: number): void {
  const len = Math.hypot(...dir) || 1;
  const u: V3 = [dir[0] / len, dir[1] / len, dir[2] / len];
  const k1: V3 = [base[0] + u[0] * length * 0.4, base[1] + u[1] * length * 0.4 + curlDown * 0.006, base[2] + u[2] * length * 0.4];
  const k2: V3 = [base[0] + u[0] * length * 0.78, base[1] + u[1] * length * 0.78 - curlDown * 0.01, base[2] + u[2] * length * 0.78];
  const k3: V3 = [base[0] + u[0] * length * 1.05, base[1] + u[1] * length * 1.05 - curlDown * 0.018, base[2] + u[2] * length * 1.05];
  const tip: V3 = [base[0] + u[0] * length * 1.38, base[1] + u[1] * length * 1.38 - curlDown * 0.032, base[2] + u[2] * length * 1.38];
  k.add(sweep([{ at: base, w: width }, { at: k1, w: width * 0.9 }], { sides: 20, ends: [width * 0.2, width * 0.2] }), crustPaint, { facet: true });
  k.add(sweep([{ at: k1, w: width * 0.84 }, { at: k2, w: width * 0.72 }], { sides: 20, ends: [width * 0.16, width * 0.16] }), CORE_DARK, { facet: true });
  k.add(sweep([{ at: k2, w: width * 0.68 }, { at: k3, w: width * 0.56 }], { sides: 20, ends: [width * 0.14, width * 0.14] }), crustPaint, { facet: true });
  k.add(shape.ball(width * 0.68, 12), 0xffd058, { x: k1[0], y: k1[1], z: k1[2], glow: true });
  k.add(shape.ball(width * 0.52, 10), 0xff9a28, { x: k2[0], y: k2[1], z: k2[2], glow: true });
  spike(k, k3, tip, width * 0.58, CORE_DARK, 20, 0.18);
}

function arm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.19, 0.66, 0];
  const elbow: V3 = [s * 0.335, 0.53, 0.04];
  const hand: V3 = [s * 0.4, 0.66, 0.2];
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    const upperRings = smooth([{ at: [s * 0.14, 0.67, 0], w: 0.072 }, { at: lerp(shoulder, elbow, 0.42), w: 0.078 }, { at: elbow, w: 0.058 }], 28);
    k.add(flameFlute(sweep(upperRings, { sides: 40, ends: [0.02, 0.03], side: [0, 0, 1] }), 40, 6, 0.115, s * 2.1), (x, _y, _z, n) => at(0.32 + (Math.abs(x) - 0.14) * 1.15 - n.y * 0.22), { glow: true });
    // Layered basalt shoulder crags & elbow guard shards.
    basaltShard(k, [s * 0.215, 0.685, 0.005], 0.046, [1.1, 0.85, 0.85], [0.2, s * 0.4, -s * 0.5], 2);
    basaltShard(k, [s * 0.242, 0.655, -0.015], 0.03, [0.85, 0.95, 0.75], [-0.2, s * 0.3, s * 0.4], 2);
    basaltShard(k, [s * 0.268, 0.6, 0.022], 0.032, [0.9, 1.1, 0.7], [0.4, s * 0.2, s * 0.6], 2);
    basaltShard(k, [elbow[0] + s * 0.014, elbow[1] - 0.01, elbow[2] - 0.018], 0.04, [1.0, 0.9, 0.85], [-0.3, s * 0.5, 0.4], 2);
    fineSeam(k, [[s * 0.18, 0.675, 0.032], [s * 0.25, 0.625, 0.046], [elbow[0], elbow[1] + 0.015, elbow[2] + 0.028]], 0.0065, 0xffd054);
    plume(k, [s * 0.2, 0.695, -0.02], { height: 0.21, width: 0.056, lean: [s * 0.085, -0.055], curl: s * 0.3, from: 0.45, sides: 26, steps: 22, fork: 0.5 });
    plume(k, [s * 0.335, 0.54, 0.0], { height: 0.17, width: 0.044, lean: [s * 0.075, -0.075], curl: -s * 0.28, from: 0.5, sides: 24, steps: 20 });

    k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
      const foreRings = smooth([{ at: elbow, w: 0.056 }, { at: lerp(elbow, hand, 0.48), w: 0.064 }, { at: hand, w: 0.056 }], 28);
      k.add(flameFlute(sweep(foreRings, { sides: 40, ends: [0.02, 0.02], side: [0, 0, 1] }), 40, 6, 0.115, -s * 1.9), (_x, y, _z, n) => at(0.48 + (y - 0.53) * 2.2 - n.y * 0.2), { glow: true });
      const midFore = lerp(elbow, hand, 0.46);
      basaltShard(k, [midFore[0] + s * 0.022, midFore[1] - 0.008, midFore[2] + 0.005], 0.043, [0.75, 1.15, 0.95], [0.5, s * 0.4, -s * 0.3], 2);
      basaltShard(k, [midFore[0] - s * 0.014, midFore[1] + 0.012, midFore[2] - 0.018], 0.032, [0.7, 1.0, 0.85], [-0.3, -s * 0.3, 0.2], 2);
      // Sculpted obsidian bracer cuff near the wrist.
      const wristCuff = lerp(elbow, hand, 0.78);
      crustPlate(k, [wristCuff[0] + s * 0.016, wristCuff[1] + 0.01, wristCuff[2] - 0.006], [0.3, s * 0.9, -s * 0.4], [[-0.032, -0.024], [0.032, -0.022], [0.036, 0.016], [0, 0.028], [-0.036, 0.016]], 0.018, 0.014);
      fineSeam(k, [elbow, [midFore[0] + s * 0.012, midFore[1] + 0.022, midFore[2] + 0.03], hand], 0.008, 0xffd860);

      // Sculpted volcanic fist: rocky palm, glowing core wrist cuff, 4 articulated clawed fingers and thumb.
      const palm: V3 = [hand[0], hand[1] + 0.012, hand[2] + 0.016];
      basaltShard(k, palm, 0.058, [1.05, 0.95, 1.08], [0.2, s * 0.6, 0.3], 2);
      k.add(shape.rock(0.042, 2), 0xffd45a, { x: hand[0], y: hand[1] + 0.01, z: hand[2] + 0.012, glow: true });
      for (const [dx, dy, dz, curl] of [
        [-0.036, 0.028, 0.045, 0.5],
        [-0.012, 0.046, 0.05, 0.6],
        [0.014, 0.046, 0.05, 0.6],
        [0.038, 0.026, 0.044, 0.5],
      ] as const) {
        fireFinger(k, [hand[0] + dx, hand[1] + dy, hand[2] + dz], [dx * 0.7, dy * 0.3, 0.08], 0.068, 0.015, curl);
      }
      fireFinger(k, [hand[0] - s * 0.038, hand[1] - 0.012, hand[2] + 0.032], [-s * 0.05, 0.01, 0.06], 0.055, 0.015, 0.35);
      plume(k, [hand[0], hand[1] + 0.032, hand[2] - 0.02], { height: 0.18, width: 0.054, lean: [s * 0.032, -0.08], curl: s * 0.35, from: 0.18, sides: 26, steps: 22, fork: 0.45 });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.78, 0.01], () => {
    const skullRings = smooth([
      ring(0, 0.755, 0.02, 0.075, 0.07),
      ring(0, 0.82, 0.02, 0.118, 0.105),
      ring(0, 0.9, 0.012, 0.122, 0.108),
      ring(0, 0.97, 0, 0.075, 0.07),
    ], 34);
    k.add(flameFlute(sweep(skullRings, { sides: 52, ends: [0.01, 0.05] }), 52, 7, 0.085, 1.1), (_x, y, z) => at(0.08 + (y - 0.75) * 2.1 - z * 1.2), { glow: true });

    // Dark fractured crust face mask over glowing furnace interior.
    k.group({ y: 0.862, z: 0.058, rx: -0.06 }, () => {
      const maskRings = smooth([
        ring(0, -0.082, 0.024, 0.042, 0.034),
        ring(0, -0.042, 0.026, 0.084, 0.052),
        ring(0, 0.014, 0.024, 0.094, 0.056),
        ring(0, 0.058, 0.014, 0.072, 0.046),
      ], 34);
      k.add(sweep(maskRings, { sides: 52, ends: [0.008, 0.008], square: 2.3 }), crustPaint, { facet: true, crisp: true });
      // Forehead crust ridge & nasal bridge with branching magma crack.
      k.add(sweep(smooth([
        { at: [0, 0.056, 0.058], w: 0.018, h: 0.012 },
        { at: [0, 0.022, 0.077], w: 0.012, h: 0.01 },
        { at: [0, -0.012, 0.086], w: 0.015, h: 0.011 },
      ], 14), { sides: 18, ends: [0.004, 0.006] }), CORE_DARK, { facet: true });
      fineSeam(k, [[0, 0.055, 0.062], [-0.01, 0.035, 0.074], [0.008, 0.016, 0.082], [-0.006, -0.006, 0.088]], 0.0055, 0xffd860);

      both((s) => {
        basaltShard(k, [s * 0.056, -0.022, 0.052], 0.028, [1.0, 0.85, 0.65], [0.2, s * 0.6, -s * 0.3], 2);
        fineSeam(k, [[s * 0.026, -0.004, 0.074], [s * 0.052, -0.016, 0.066], [s * 0.076, -0.03, 0.044]], 0.005, 0xff9a20);
        // Blazing eyes + inner core + swept-back flame trail tucked cleanly against the temple.
        k.add(shape.ball(0.024, 24), 0xfff4a8, { x: s * 0.042, y: 0.012, z: 0.069, s: [1.3, 0.82, 0.6], rz: s * 0.48, glow: true });
        k.add(shape.ball(0.011, 16), 0xffffff, { x: s * 0.04, y: 0.012, z: 0.078, s: [1.1, 0.7, 0.5], rz: s * 0.48, glow: true });
        k.add(sweep(smooth([
          { at: [s * 0.048, 0.013, 0.068], w: 0.01 },
          { at: [s * 0.076, 0.024, 0.046], w: 0.007 },
          { at: [s * 0.098, 0.042, 0.014], w: 0.0015 },
        ], 12), { sides: 16, ends: [0.002, "open"] }), (x) => mix(0xffe060, 0xff5018, (Math.abs(x) - 0.048) * 18), { glow: true });

        // Heavy craggy brow ridges.
        k.add(sweep(smooth([
          { at: [s * 0.008, 0.025, 0.084], w: 0.012, h: 0.009 },
          { at: [s * 0.048, 0.041, 0.076], w: 0.015, h: 0.011 },
          { at: [s * 0.086, 0.062, 0.05], w: 0.013, h: 0.01 },
        ], 18), { sides: 20, ends: [0.006, 0.01] }), CORE_DARK, { facet: true });

        // Sculpted ridged volcanic horns with annular growth rings and magma veins.
        const hornRings = smooth([
          { at: [s * 0.058, 0.052, 0.026], w: 0.028 },
          { at: [s * 0.094, 0.096, 0.018], w: 0.022 },
          { at: [s * 0.121, 0.142, 0.004], w: 0.013 },
          { at: [s * 0.125, 0.178, -0.01], w: 0.002 },
        ], 38).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.89 : 1.07) }));
        k.add(sweep(hornRings, { sides: 28, ends: ["open", 0.002] }), (_x, y) => (y < 0.07 ? CORE : CORE_DARK), { facet: true });
        fineSeam(k, [[s * 0.046, 0.048, 0.036], [s * 0.076, 0.072, 0.03], [s * 0.104, 0.112, 0.02], [s * 0.118, 0.146, 0.008]], 0.0045, 0xffa828);
      });

      // Blazing jagged furnace mouth with upper & lower crust jaws and 12 sharp teeth.
      k.add(sweep(smooth([
        { at: [-0.054, -0.026, 0.062], w: 0.006 },
        { at: [-0.03, -0.048, 0.076], w: 0.014 },
        { at: [0, -0.052, 0.079], w: 0.015 },
        { at: [0.03, -0.048, 0.076], w: 0.014 },
        { at: [0.054, -0.026, 0.062], w: 0.006 },
      ], 26), { sides: 22, ends: [0.003, 0.003], side: [0, 1, 0] }), 0xffe478, { glow: true });
      k.add(sweep(smooth([
        { at: [-0.042, -0.06, 0.056], w: 0.011 },
        { at: [0, -0.074, 0.068], w: 0.014 },
        { at: [0.042, -0.06, 0.056], w: 0.011 },
      ], 16), { sides: 16, ends: [0.004, 0.004], side: [0, 1, 0] }), CORE_DARK, { facet: true });
      for (const x of [-0.042, -0.028, -0.014, 0, 0.014, 0.028, 0.042]) {
        const z = 0.086 - x * x * 5;
        k.add(shape.cone(0.007, 0.02, 12), CORE_DARK, { x, y: -0.039, z, rx: Math.PI });
      }
      for (const x of [-0.032, -0.016, 0, 0.016, 0.032]) {
        const z = 0.084 - x * x * 5;
        k.add(shape.cone(0.006, 0.016, 12), CORE, { x, y: -0.056, z });
      }
    });

    const crownOrigins: readonly V3[] = [
      [0, 0.94, -0.01],
      [0.068, 0.92, 0],
      [-0.068, 0.915, 0.0],
      [0.034, 0.92, -0.06],
      [-0.04, 0.9, -0.06],
    ];
    CROWN.forEach((name, i) => {
      const origin = crownOrigins[i]!;
      k.part(name, origin, () => {
        plume(k, origin, {
          height: [0.28, 0.19, 0.21, 0.21, 0.17][i]!,
          width: [0.068, 0.046, 0.049, 0.054, 0.05][i]!,
          lean: [[-0.02, 0.07, -0.075, 0.04, -0.05][i]!, -0.08],
          curl: i % 2 ? 0.35 : -0.35,
          from: 0.1,
          sides: 40,
          steps: 36,
          fork: i === 0 ? 0.56 : 0.45,
        });
        // Bright inner flame core inside all crown plumes.
        plume(k, [origin[0] * 0.9, origin[1] + 0.01, origin[2] * 0.9], {
          height: [0.16, 0.11, 0.12, 0.11, 0.095][i]!,
          width: [0.036, 0.024, 0.026, 0.026, 0.024][i]!,
          lean: [[-0.01, 0.04, -0.04, 0.025, -0.025][i]!, -0.05],
          curl: i % 2 ? 0.25 : -0.25,
          from: 0.0,
          sides: 22,
          steps: 20,
        });
      });
    });
  });
}

function build(k: Kit): void {
  const bodyRings = smooth(BODY_BASE, 108);
  const bodyGeo = flameFlute(sweep(bodyRings, { sides: 96, ends: [0, 0.01] }), 96, 8, 0.072, 3.0);
  k.add(bodyGeo, (x, y, z) => {
    const far = Math.hypot(x * 1.15, (y - 0.56) * 0.75, z - 0.14);
    return at(Math.min(0.02 + y * 0.6, 0.05) + Math.max(0, far - 0.13) * 1.9);
  }, { glow: true });

  // Inner luminous magma core column swirling inside the torso.
  const coreRings = smooth(BODY_BASE.map((r) => ring(r.at[0], r.at[1], r.at[2], r.w * 0.62, (r.h ?? r.w) * 0.62)), 48);
  k.add(flameFlute(sweep(coreRings, { sides: 36, ends: [0, 0.008] }), 36, 5, 0.09, -2.4), (_x, y) => at(y * 0.25), { glow: true });

  // Animated skirt tongues (x1..x8) with luminous inner cores + rich interstitial & ember flames.
  SKIRT.forEach((name, i) => {
    const a = ((i + 0.5) / SKIRT.length) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const origin: V3 = [c * 0.18, 0.02, d * 0.165 - 0.01];
    k.part(name, origin, () => {
      plume(k, origin, {
        height: 0.31 + ((i * 3) % 4) * 0.055,
        width: 0.09,
        lean: [c * 0.115, d * 0.098],
        curl: i % 2 ? 0.3 : -0.3,
        from: 0.22,
        sides: 40,
        steps: 36,
        flat: 0.88,
        fork: 0.52,
      });
      // Bright inner flame core inside each primary skirt tongue.
      plume(k, [origin[0] * 0.9, origin[1] + 0.02, origin[2] * 0.9], {
        height: 0.18 + ((i * 3) % 4) * 0.03,
        width: 0.048,
        lean: [c * 0.06, d * 0.05],
        curl: i % 2 ? 0.22 : -0.22,
        from: 0.02,
        sides: 20,
        steps: 18,
      });
    });
    const b = (i / SKIRT.length) * TAU;
    plume(k, [Math.cos(b) * 0.215, 0.01, Math.sin(b) * 0.2 - 0.01], {
      height: 0.16 + ((i * 5) % 3) * 0.032,
      width: 0.054,
      lean: [Math.cos(b) * 0.088, Math.sin(b) * 0.078],
      from: 0.44,
      sides: 24,
      steps: 20,
    });
    // Low licking ember wisps between the interstitial flames.
    const e = ((i + 0.25) / SKIRT.length) * TAU;
    plume(k, [Math.cos(e) * 0.225, 0.008, Math.sin(e) * 0.208 - 0.01], {
      height: 0.1 + ((i * 7) % 3) * 0.022,
      width: 0.034,
      lean: [Math.cos(e) * 0.06, Math.sin(e) * 0.054],
      from: 0.3,
      sides: 16,
      steps: 14,
    });
  });

  // Volcanic coals & glowing ember stones scattered at the base ring.
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.2) / 24) * TAU;
    const r = 0.022 + ((i * 4) % 5) * 0.0052;
    const dist = 0.258 + (i % 3) * 0.016;
    const px = Math.cos(a) * dist;
    const pz = Math.sin(a) * (dist - 0.015) - 0.01;
    basaltShard(k, [px, r * 0.65, pz], r, [1.1, 0.75, 0.95], [i * 0.7, a, i * 1.3], 2);
    if (i % 2 === 0) k.add(shape.ball(r * 0.55, 10), 0xffa830, { x: px * 0.92, y: r * 0.45, z: pz * 0.92, glow: true });
  }

  k.part("chest", [0, 0.45, 0], () => {
    // Fractured obsidian carapace plates on chest and belly, protruding cleanly out of the body surface.
    crustPlate(k, [-0.048, 0.625, 0.138], [-0.12, -0.26, 0.18], [[-0.062, -0.058], [0.042, -0.05], [0.052, 0.026], [0.018, 0.072], [-0.06, 0.046], [-0.076, -0.008]], 0.042, 0.024);
    crustPlate(k, [0.052, 0.62, 0.136], [-0.12, 0.28, -0.16], [[-0.042, -0.05], [0.064, -0.054], [0.076, -0.006], [0.056, 0.052], [-0.016, 0.07], [-0.052, 0.024]], 0.042, 0.024);
    crustPlate(k, [0.0, 0.525, 0.128], [0.08, 0.0, 0.05], [[-0.06, -0.038], [0.058, -0.036], [0.07, 0.014], [0.024, 0.044], [-0.034, 0.042]], 0.034, 0.022);
    crustPlate(k, [-0.095, 0.48, 0.096], [0.14, -0.58, 0.34], [[-0.038, -0.04], [0.038, -0.034], [0.044, 0.024], [-0.012, 0.044], [-0.042, 0.006]], 0.026, 0.02);
    crustPlate(k, [0.082, 0.468, 0.096], [0.14, 0.56, -0.3], [[-0.04, -0.036], [0.04, -0.042], [0.046, 0.01], [0.01, 0.044], [-0.038, 0.024]], 0.026, 0.02);
    // Lower abdominal flank crust lames.
    crustPlate(k, [-0.065, 0.405, 0.092], [0.18, -0.45, 0.24], [[-0.032, -0.028], [0.032, -0.026], [0.036, 0.018], [-0.008, 0.03]], 0.022, 0.016);
    crustPlate(k, [0.065, 0.405, 0.092], [0.18, 0.45, -0.24], [[-0.032, -0.026], [0.032, -0.028], [0.036, 0.018], [0.008, 0.03]], 0.022, 0.016);

    // Prominent fractured back carapace plates protruding cleanly past the flame surface.
    crustPlate(k, [-0.052, 0.615, -0.146], [0.12, Math.PI + 0.28, -0.14], [[-0.058, -0.062], [0.044, -0.054], [0.054, 0.032], [0.016, 0.07], [-0.062, 0.042], [-0.072, -0.014]], 0.042, 0.026);
    crustPlate(k, [0.054, 0.615, -0.146], [0.12, Math.PI - 0.28, 0.14], [[-0.044, -0.054], [0.058, -0.062], [0.072, -0.014], [0.062, 0.042], [-0.016, 0.07], [-0.054, 0.032]], 0.042, 0.026);
    crustPlate(k, [0.048, 0.475, -0.136], [-0.08, Math.PI - 0.24, 0.18], [[-0.046, -0.038], [0.048, -0.036], [0.05, 0.024], [-0.01, 0.042]], 0.032, 0.022);
    crustPlate(k, [-0.058, 0.488, -0.134], [-0.08, Math.PI + 0.26, -0.2], [[-0.038, -0.034], [0.04, -0.032], [0.042, 0.02], [-0.01, 0.038]], 0.028, 0.02);
    for (const [y, z, r] of [
      [0.695, -0.138, 0.022],
      [0.645, -0.154, 0.028],
      [0.59, -0.16, 0.031],
      [0.535, -0.152, 0.027],
      [0.48, -0.14, 0.023],
      [0.43, -0.132, 0.018],
    ] as const) {
      spike(k, [0, y, z + 0.016], [0, y + 0.04, z - r * 2.0], r, CORE_DARK, 16, 0.12);
      k.add(shape.ball(r * 0.48, 10), 0xffa830, { x: 0, y: y + 0.004, z: z + 0.006, glow: true });
    }

    // Collar & upper shoulder rock ridges.
    both((s) => {
      crustPlate(k, [s * 0.165, 0.72, 0.004], [-0.45, s * 1.4, -s * 0.3], [[-0.056, -0.036], [0.056, -0.036], [0.066, 0.02], [0, 0.05], [-0.066, 0.02]], 0.03, 0.02);
      basaltShard(k, [s * 0.14, 0.745, -0.035], 0.026, [1.2, 0.8, 0.9], [0.4, s * 0.8, 0.2], 2);
    });

    // Bright molten fault seams running through the gaps between chest and back plates.
    fineSeam(k, [[-0.085, 0.68, 0.156], [-0.03, 0.645, 0.176], [-0.005, 0.59, 0.18], [0.04, 0.555, 0.174], [0.05, 0.5, 0.152]], 0.011, 0xffdc68);
    fineSeam(k, [[-0.005, 0.59, 0.18], [-0.05, 0.55, 0.17], [-0.07, 0.505, 0.152]], 0.0085, 0xffdc68);
    fineSeam(k, [[-0.02, 0.64, 0.176], [0.04, 0.67, 0.17], [0.075, 0.69, 0.152]], 0.0085, 0xffdc68);
    fineSeam(k, [[0, 0.68, -0.16], [0.004, 0.615, -0.182], [-0.004, 0.54, -0.168], [0.008, 0.47, -0.144]], 0.01, 0xffd054);

    both((s) => arm(k, s));
    head(k);
  });
}

export const fireElemental: Finished = { ...ORDINARY, build };
