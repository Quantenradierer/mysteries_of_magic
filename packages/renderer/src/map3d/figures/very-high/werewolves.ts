// Very-high-detail Werewolves: muscular upright wolf with high-subdivision wrinkled snarling muzzle,
// full fangs and grooved tongue, glowing fiery eyes, dense 7-tier shoulder mane, lush forearm/thigh/tail fur tufts,
// sculpted clawed hands and 4-toed paws, and bushy multi-layered tail.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { type Ring, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { mix } from "../body";
import type { Side } from "../fiends";
import type { Finished } from "../finished";
import { hide, lock, muscle, pelt, spot, tone } from "../pelt";
import { both } from "../soldier";

const FUR = 0xa38b7a;
const DARK = 0x64544f;
const PALE = 0xe0cdb2;
const coat = hide(DARK, FUR, PALE, 0.5);
const CLAW = 0xf3e8cc;
const GUM = 0x8a3036;

const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 => more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inside = (a: V3, b: V3, c: V3): V3 => unit(minus(mix(a, c, 0.5), b));
const on = (s: Side, [x, y, z]: V3): V3 => [s * x, y, z];

function wolfHand(k: Kit, s: Side, at: V3, from: V3): void {
  const size = 0.044;
  const d = unit(minus(at, from));
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));
  k.add(sweep(smooth([
    { at: plus(at, [d, -size * 0.25]), w: size * 0.44, h: size * 0.38 },
    { at: plus(at, [d, size * 0.3]), w: size * 0.7, h: size * 0.44 },
    { at: plus(at, [d, size * 0.8]), w: size * 0.62, h: size * 0.34 },
  ], 10), { sides: 24, ends: ["open", size * 0.12], side: a }), DARK);
  const curl: V3 = [0, -0.5, 0.65];
  const finger = (root: V3, way: V3, l: number, w: number): void => {
    const joint = plus(root, [way, l * 0.42]);
    const nail = plus(joint, [way, l * 0.26], [curl, l * 0.16]);
    const tip = plus(nail, [way, l * 0.28], [curl, l * 0.42]);
    k.add(sweep(smooth([
      { at: root, w: w * 1.05 },
      { at: joint, w: w * 1.12 },
      { at: nail, w: w * 0.76 },
    ], 10), { sides: 20, ends: ["open", "open"] }), DARK);
    k.add(sweep(smooth([
      { at: nail, w: w * 0.88 },
      { at: plus(nail, [way, l * 0.14], [curl, l * 0.18]), w: w * 0.55 },
      { at: tip, w: 0.0012 },
    ], 8), { sides: 16, ends: [0, "open"] }), CLAW, { shine: 0.25 });
  };
  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(plus(at, [d, size * 0.7], [a, t * size * 0.46]), unit(plus(d, [a, t * 0.52])), size * 1.82 * (1 - Math.abs(t) * 0.12), size * 0.21);
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.2, size * 0.21);
}

function highArm(k: Kit, s: Side): void {
  const [a, b, c] = [on(s, [0.132, 0.535, 0.025]), on(s, [0.206, 0.41, -0.006]), on(s, [0.198, 0.295, 0.098])];
  const bend = inside(a, b, c);
  k.part(s > 0 ? "armL" : "armR", a, () => {
    const upRings = smooth(muscle(a, b, 0.056, 0.058, 0.036, bend, 0.42), 38);
    k.add(sweep(upRings, { sides: 48, ends: [0.024, 0.016] }), coat);
    // Layered fur tufts hugging the outer deltoid and upper arm naturally.
    for (const [t, ang0, ang1, n] of [
      [0.2, s > 0 ? -0.55 : Math.PI - 0.6, s > 0 ? 0.65 : Math.PI + 0.6, 8],
      [0.42, s > 0 ? -0.45 : Math.PI - 0.5, s > 0 ? 0.5 : Math.PI + 0.5, 7],
      [0.64, s > 0 ? -0.35 : Math.PI - 0.4, s > 0 ? 0.35 : Math.PI + 0.35, 6],
    ] as const) {
      pelt(k, upRings, [{ t, from: ang0, to: ang1, n }], (_tt, turn) => {
        const p = spot(upRings, t, turn);
        return { long: 0.052, w: 0.014, flow: [p.out[0] * 0.15, -1, -0.2], lift: 0.09, colour: DARK, tip: tone(DARK, FUR, 0.3), flat: true };
      });
    }
    k.part(s > 0 ? "foreL" : "foreR", b, () => {
      const foreRings = smooth(muscle(b, c, 0.035, 0.048, 0.027, plus([0, 0, 0], [bend, -1]), 0.3), 38);
      k.add(sweep(foreRings, { sides: 48, ends: [0.012, "open"] }), coat);
      // Shaggy elbow & outer forearm fur tufts trailing smoothly down the arm.
      for (const [off, long, w] of [[0.015, 0.068, 0.015], [0.03, 0.058, 0.013], [0, 0.064, 0.014], [-0.015, 0.062, 0.014], [-0.028, 0.052, 0.012]] as const) {
        lock(k, { at: [b[0] + s * 0.01, b[1] + off, b[2] - 0.02], out: [s * 0.3, -0.2, -1] }, { long, w, flow: [s * 0.1, -0.85, -0.55], lift: 0.12, colour: DARK, tip: tone(DARK, FUR, 0.35), flat: true });
      }
      wolfHand(k, s, c, b);
    });
  });
}

function highLeg(k: Kit, s: Side): void {
  const [a, b, h, d] = [on(s, [0.066, 0.3, -0.03]), on(s, [0.104, 0.2, 0.05]), on(s, [0.098, 0.1, -0.072]), on(s, [0.1, 0.035, -0.022])];
  const bend = inside(a, b, h);
  k.part(s > 0 ? "legL" : "legR", a, () => {
    const thigh = smooth(muscle(a, b, 0.063, 0.069, 0.038, plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })), 38);
    k.add(sweep(thigh, { sides: 48, ends: [0.024, 0.016] }), coat);
    pelt(k, thigh, [
      { t: 0.24, from: s > 0 ? -0.55 : Math.PI - 0.45, to: s > 0 ? 0.45 : Math.PI + 0.55, n: 8 },
      { t: 0.46, from: s > 0 ? -0.45 : Math.PI - 0.35, to: s > 0 ? 0.35 : Math.PI + 0.45, n: 7 },
      { t: 0.68, from: s > 0 ? -0.4 : Math.PI - 0.3, to: s > 0 ? 0.3 : Math.PI + 0.4, n: 6 },
    ], () => ({
      long: 0.05, w: 0.014, flow: [s * 0.1, -0.88, -0.35], lift: 0.09, colour: FUR, tip: DARK, flat: true,
    }));
    k.part(s > 0 ? "shinL" : "shinR", b, () => {
      const shinRings = smooth([...muscle(b, h, 0.037, 0.039, 0.026, bend, 0.34).slice(0, 3), { at: h, w: 0.026 }, { at: d, w: 0.023 }], 38);
      k.add(sweep(shinRings, { sides: 44, ends: [0.012, "open"] }), coat);
      for (const sx of [-0.014, -0.004, 0.004, 0.014]) {
        lock(k, { at: [h[0] + sx, h[1], h[2] - 0.015], out: [sx * 20, 0, -1] }, { long: 0.048, w: 0.012, flow: [0, -0.85, -0.35], lift: 0.22, colour: DARK, tip: PALE, flat: true });
      }
      // 4-toed clawed wolf paw with knuckle swells.
      k.group({ x: d[0], z: d[2], ry: s * 0.2 }, () => {
        const size = 0.05;
        k.add(sweep(smooth([
          { at: [0, d[1], -size * 0.35], w: size * 0.42, h: size * 0.4 },
          { at: [0, size * 0.44, size * 0.25], w: size * 0.65, h: size * 0.42 },
          { at: [0, size * 0.28, size * 0.96], w: size * 0.74, h: size * 0.26 },
        ], 10), { sides: 28, ends: [size * 0.18, size * 0.14], square: 2.4, turn: Math.PI / 12 }), DARK);
        for (let i = 0; i < 4; i++) {
          const t = (i / 3) * 2 - 1;
          const zToe = size * (1.06 - Math.abs(t) * 0.12);
          k.add(sweep(smooth([
            { at: [t * size * 0.44, size * 0.2, zToe * 0.72], w: size * 0.15, h: size * 0.14 },
            { at: [t * size * 0.47, size * 0.23, zToe * 0.88], w: size * 0.16, h: size * 0.15 },
            { at: [t * size * 0.5, size * 0.18, zToe * 1.05], w: size * 0.13, h: size * 0.12 },
          ], 8), { sides: 16, ends: ["open", 0.002] }), DARK);
          k.add(sweep(smooth([
            { at: [t * size * 0.5, size * 0.18, zToe * 1.04], w: size * 0.13 },
            { at: [t * size * 0.54, size * 0.11, zToe * 1.62], w: 0.0015 },
          ], 6), { sides: 14, ends: ["open", "open"] }), CLAW, { shine: 0.28 });
        }
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.6, 0.06], () => k.group({ y: 0.665, z: 0.13, s: 1.42 }, () => {
    const headRings = smooth([
      { at: [0, -0.022, -0.056], w: 0.05, h: 0.052 },
      { at: [0, 0.006, -0.004], w: 0.066, h: 0.059 },
      { at: [0, 0.003, 0.036], w: 0.047, h: 0.043 },
      { at: [0, -0.008, 0.072], w: 0.029, h: 0.026 },
      { at: [0, -0.011, 0.114], w: 0.023, h: 0.019 },
    ], 44);
    const skullGeo = sweep(headRings, { sides: 56, ends: ["open", 0.006] });
    const sp = skullGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
      if (z > 0.045 && y > 0.005) sp.setY(i, y + Math.sin(z * 170) * 0.0024);
      if (z > 0.005 && z < 0.04 && y < 0.006 && y > -0.02) sp.setX(i, x * 0.91);
    }
    skullGeo.computeVertexNormals();
    k.add(skullGeo, (x, y, z) => (z > 0.02 && y < 0.008 ? PALE : tone(FUR, DARK, (y - 0.008) * 16 + Math.abs(x) * 2)));

    // Wet textured black wolf nose with nostrils.
    k.add(new SphereGeometry(0.014, 24, 16), 0x2f2628, { y: 0.002, z: 0.118, s: [1.05, 0.82, 0.88], shine: 0.4 });
    both((s) => k.add(new SphereGeometry(0.0045, 10, 7), 0x161214, { x: s * 0.007, y: 0.001, z: 0.127 }));

    // Upper gums & full tooth row.
    k.add(sweep(smooth([
      { at: [0, -0.029, 0.028], w: 0.032, h: 0.007 },
      { at: [0, -0.027, 0.098], w: 0.018, h: 0.006 },
    ], 10), { sides: 24, ends: ["open", 0.003] }), GUM);
    for (const x of [-0.009, -0.003, 0.003, 0.009]) k.add(shape.cone(0.0032, 0.012, 12), 0xfffaf0, { x, y: -0.031, z: 0.106, rx: Math.PI });
    both((s) => {
      k.add(sweep(smooth([{ at: [s * 0.017, -0.026, 0.098], w: 0.0062 }, { at: [s * 0.018, -0.048, 0.101], w: 0.0012 }], 6), { sides: 14, ends: ["open", "open"] }), 0xfffaf0, { shine: 0.25 });
      for (const z of [0.078, 0.06, 0.042]) k.add(shape.cone(0.0042, 0.013, 12), 0xf8f0dc, { x: s * (0.026 - (z - 0.042) * 0.15), y: -0.03, z, rx: Math.PI });
    });

    // Articulated lower jaw with gums, grooved tongue and fangs.
    k.part("jaw", [0, -0.03, 0.01], () => k.group({ rx: 0.24 }, () => {
      k.add(sweep(smooth([
        { at: [0, -0.042, 0.018], w: 0.033, h: 0.016 },
        { at: [0, -0.04, 0.058], w: 0.026, h: 0.013 },
        { at: [0, -0.038, 0.099], w: 0.017, h: 0.01 },
      ], 14), { sides: 28, ends: [0.004, 0.006] }), PALE);
      k.add(sweep(smooth([
        { at: [0, -0.031, 0.03], w: 0.018, h: 0.006 },
        { at: [0, -0.029, 0.088], w: 0.012, h: 0.004 },
      ], 10), { sides: 20, ends: ["open", 0.006] }), 0xc84b52);
      for (const x of [-0.007, 0, 0.007]) k.add(shape.cone(0.0028, 0.01, 12), 0xfffaf0, { x, y: -0.03, z: 0.096 });
      both((s) => {
        k.add(sweep(smooth([{ at: [s * 0.012, -0.032, 0.09], w: 0.0055 }, { at: [s * 0.013, -0.012, 0.093], w: 0.001 }], 6), { sides: 14, ends: ["open", "open"] }), 0xfffaf0, { shine: 0.25 });
        for (const z of [0.074, 0.056, 0.038]) k.add(shape.cone(0.0038, 0.011, 12), 0xf8f0dc, { x: s * (0.022 - (z - 0.038) * 0.15), y: -0.03, z });
      });
    }));

    // Crown/nape fur tufts covering the back of the head cleanly.
    for (let i = -5; i <= 5; i++) {
      lock(k, { at: [i * 0.0085, 0.026, -0.048], out: [i * 0.14, 0.4, -1] }, { long: 0.058, w: 0.014, flow: [i * 0.07, -0.9, -0.3], lift: 0.2, colour: DARK, tip: FUR, flat: true });
    }

    both((s) => {
      // Glowing fiery eyes + bright core + furrowed dark brows.
      k.add(new SphereGeometry(0.016, 22, 16), 0xff5a35, { x: s * 0.034, y: 0.02, z: 0.043, s: [0.95, 0.85, 0.9], glow: true });
      k.add(new SphereGeometry(0.0072, 14, 10), 0xffcf7a, { x: s * 0.034, y: 0.02, z: 0.052, s: [0.85, 0.8, 0.6], glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.026, 0.052], w: 0.01 },
        { at: [s * 0.036, 0.041, 0.045], w: 0.0115 },
        { at: [s * 0.062, 0.042, 0.016], w: 0.0055 },
      ], 18), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), DARK);

      // Tall sculpted ears with inner pinna and ear-base fur tufts.
      k.add(sweep(smooth([
        { at: [s * 0.041, 0.034, -0.02], w: 0.026, h: 0.015 },
        { at: [s * 0.058, 0.078, -0.028], w: 0.024, h: 0.011 },
        { at: [s * 0.067, 0.138, -0.05], w: 0.0025, h: 0.0025 },
      ], 22), { sides: 24, ends: ["open", "open"], turn: -Math.PI / 2 }), (_x, _y, _z, n) => (n.z > 0.45 ? 0x9c7468 : DARK));
      for (const et of [0.044, 0.055, 0.068]) {
        lock(k, { at: [s * 0.048, et, -0.016], out: [s * 0.4, 0.2, 1] }, { long: 0.036, w: 0.01, flow: [s * 0.3, 1, -0.2], lift: 0.25, colour: PALE, flat: true });
      }

      // Shaggy multi-layered cheek ruffs.
      for (const [y, z, c, long] of [
        [0.018, 0.018, DARK, 0.072],
        [0.01, 0.016, DARK, 0.076],
        [0.002, 0.014, FUR, 0.08],
        [-0.006, 0.014, FUR, 0.08],
        [-0.014, 0.014, PALE, 0.078],
        [-0.022, 0.016, PALE, 0.075],
        [-0.028, 0.018, PALE, 0.072],
      ] as const) {
        lock(k, { at: [s * 0.056, y, z], out: [s, 0, 0.2] }, { long, w: 0.016, flow: [s * 0.35, -0.45, -1], lift: 0.28, colour: c, tip: FUR, flat: true });
      }
    });
  }));
}

function build(k: Kit): void {
  k.part("chest", [0, 0.32, -0.03], () => {
    const torso = smooth([
      { at: [0, 0.27, -0.035], w: 0.07, h: 0.064 },
      { at: [0, 0.36, -0.02], w: 0.074, h: 0.068 },
      { at: [0, 0.46, 0.01], w: 0.124, h: 0.098 },
      { at: [0, 0.545, 0.03], w: 0.13, h: 0.094 },
      { at: [0, 0.61, 0.06], w: 0.068, h: 0.066 },
    ], 48);
    const torsoGeo = sweep(torso, { sides: 60, ends: [0.02, "open"] });
    const tp = torsoGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      if (z > 0.04 && y > 0.43 && y < 0.54) {
        const pec = Math.sin(Math.min(1, Math.abs(x) / 0.1) * Math.PI) * Math.sin(((y - 0.43) / 0.11) * Math.PI);
        tp.setZ(i, z + pec * 0.013);
      }
    }
    torsoGeo.computeVertexNormals();
    k.soft((_x, y) => (y - 0.29) / 0.08, () => k.add(torsoGeo, (_x, _y, _z, n) => (n.z > 0 ? tone(FUR, PALE, n.z * 1.6 - 0.6) : tone(FUR, DARK, -n.z * 1.3 - 0.2))));

    // Dense 7-tier layered wolf mane over nape, shoulders, upper back and dorsal spine.
    const collar: Ring[] = [
      { at: [0, 0.46, 0.0], w: 0.12, h: 0.096 },
      { at: [0, 0.545, 0.025], w: 0.12, h: 0.09 },
      { at: [0, 0.625, 0.062], w: 0.072, h: 0.068 },
    ];
    const maneLayer = (t: number, count: number, spread: number, long: number, w: number, c: number): void => {
      for (let i = 0; i < count; i++) {
        const turn = Math.PI / 2 + (i - (count - 1) / 2) * spread;
        const p = spot(collar, t, turn);
        const vary = 0.88 + ((i * 3) % 5) * 0.05;
        lock(k, p, { long: (long - Math.abs(i - (count - 1) / 2) * 0.003) * vary, w, flow: [p.out[0] * 0.45, -1, p.out[2] * 0.5], lift: 0.28, colour: c, tip: tone(c, FUR, 0.45), flat: true });
      }
    };
    maneLayer(0.22, 24, 0.15, 0.11, 0.02, DARK);
    maneLayer(0.36, 22, 0.16, 0.114, 0.021, DARK);
    maneLayer(0.5, 20, 0.18, 0.115, 0.021, DARK);
    maneLayer(0.64, 18, 0.2, 0.112, 0.02, tone(DARK, FUR, 0.15));
    maneLayer(0.76, 16, 0.22, 0.108, 0.019, tone(DARK, FUR, 0.22));
    maneLayer(0.88, 14, 0.25, 0.102, 0.018, tone(DARK, FUR, 0.28));
    maneLayer(0.98, 12, 0.28, 0.096, 0.018, tone(DARK, FUR, 0.34));

    // Dorsal fur crest running down to the hips.
    for (const [y, z] of [[0.46, -0.088], [0.43, -0.089], [0.4, -0.09], [0.37, -0.088], [0.34, -0.084]] as const) {
      for (const sx of [-0.016, -0.006, 0.006, 0.016]) {
        lock(k, { at: [sx, y, z], out: [sx * 4, 0, -1] }, { long: 0.082, w: 0.016, flow: [0, -1, -0.2], lift: 0.25, colour: DARK, tip: FUR, flat: true });
      }
    }
    // Layered pale chest ruff.
    for (const [x, y, z, long] of [
      [-0.072, 0.555, 0.096, 0.095],
      [-0.058, 0.562, 0.102, 0.1],
      [-0.044, 0.57, 0.108, 0.105],
      [-0.028, 0.566, 0.114, 0.108],
      [-0.014, 0.562, 0.118, 0.11],
      [0, 0.55, 0.12, 0.108],
      [0.014, 0.562, 0.118, 0.11],
      [0.028, 0.566, 0.114, 0.108],
      [0.044, 0.57, 0.108, 0.105],
      [0.058, 0.562, 0.102, 0.1],
      [0.072, 0.555, 0.096, 0.095],
      [0, 0.538, 0.122, 0.105],
    ] as const) {
      lock(k, { at: [x, y, z], out: [x * 3, 0, 1] }, { long, w: 0.02, flow: [-x * 0.7, -1, 0], lift: 0.22, colour: PALE, tip: FUR, flat: true });
    }

    buildHead(k);
    both(highArm.bind(null, k));
  });

  both(highLeg.bind(null, k));

  // Lush bushy wolf tail with layered fur tufts sweeping smoothly toward the pale brush tip.
  k.part("tail", [0, 0.3, -0.08], () => k.soft((_x, _y, z) => (-0.06 - z) / 0.06, () => {
    const tailRings = smooth([
      { at: [0, 0.3, -0.07], w: 0.026 },
      { at: [0.01, 0.245, -0.13], w: 0.05 },
      { at: [0.03, 0.215, -0.215], w: 0.055 },
      { at: [0.055, 0.25, -0.29], w: 0.036 },
      { at: [0.07, 0.31, -0.33], w: 0.004 },
    ], 44);
    k.add(sweep(tailRings, { sides: 42, ends: ["open", "open"] }), (_x, _y, z, n) => (z < -0.27 ? PALE : tone(FUR, DARK, n.y * 0.9 + 0.2)));
    pelt(k, tailRings, [
      { t: 0.22, from: 0, to: Math.PI * 2, n: 12 },
      { t: 0.42, from: 0.3, to: Math.PI * 2 + 0.3, n: 12 },
      { t: 0.62, from: 0, to: Math.PI * 2, n: 10 },
      { t: 0.8, from: 0.2, to: Math.PI * 2 + 0.2, n: 8 },
    ], (t, turn) => {
      const p = spot(tailRings, t, turn);
      return {
        long: 0.068,
        w: 0.018,
        flow: [p.way[0] * 0.8 + p.out[0] * 0.2, p.way[1] * 0.8 + p.out[1] * 0.2, p.way[2] * 0.8 + p.out[2] * 0.2],
        lift: 0.2,
        colour: t > 0.65 ? PALE : Math.sin(turn) > 0 ? DARK : FUR,
        tip: t > 0.55 ? PALE : FUR,
        flat: true,
      };
    });
  }));
}

export const werewolves: Finished = { gait: finished("werewolves")!.gait, build, plain: true };
