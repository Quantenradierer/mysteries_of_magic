// Very-high-detail Shadow Demons: sculpted demon musculature with spinal crest and fiery chest rift,
// 45-ring ridged curving horns, bladed ears, fierce snarling fanged maw and glowing eyes, muscular clawed
// arms with forearm spurs, high-resolution tattered bat wings with thumb claws and membrane veins,
// spiralling dark-fire orb, and coiling fluted smoke trail.
import { BufferAttribute } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import { on, type Side, tint } from "../fiends";
import type { Finished } from "../finished";
import { followsFinger, muscle, nearBone } from "../pelt";
import { shadowDemons as ordinary } from "../shadow-demons";
import { both } from "../soldier";

const SMOKE = 0x8464c0;
const DEEP = 0x553c8c;
const PALE = 0xcdb4f4;
const FIRE = 0xe58bff;
const FLAME_OUTER = 0xb45cf0;
const CLAW = 0xeadcff;
const SOCKET = 0x2a1d44;

const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Smoke body paint: darker in recesses/folds, pale ghostly violet rim highlights and tapering tail mist. */
const smoke: Paint = (_x, y, z, n) =>
  tint(tint(tint(SMOKE, DEEP, 0.55 - n.y * 0.6 + n.z * 0.15), PALE, (n.y - 0.35) * 0.7), PALE, y < 0.36 ? Math.max((0.24 - y) * 3.2, (-0.1 - z) * 5) : 0);

/** Sculpted demon chest, dorsal spine crest, pectoral plates, collar tendons, and glowing chest rift. */
function buildChest(k: Kit): void {
  k.soft((_x, y) => (y - 0.38) / 0.08, () => {
    const torsoRings = smooth([
      { at: [0, 0.36, -0.012], w: 0.07, h: 0.06 },
      { at: [0, 0.42, -0.004], w: 0.066, h: 0.058 },
      { at: [0, 0.47, 0.006], w: 0.095, h: 0.068 },
      { at: [0, 0.515, 0.012], w: 0.124, h: 0.082 },
      { at: [0, 0.565, 0.014], w: 0.118, h: 0.072 },
      { at: [0, 0.605, 0.02], w: 0.044, h: 0.044 },
    ], 44);
    const tg = sweep(torsoRings, { sides: 64, ends: ["open", 0.01] });
    const tp = tg.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      let [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      if (z > 0.02 && y > 0.41 && y < 0.56) {
        const centerGroove = Math.max(0, 1 - Math.abs(x) / 0.026) * 0.008;
        z -= centerGroove;
        if (y < 0.485 && Math.abs(x) > 0.028) {
          const ribWave = Math.sin((y - 0.41) * 145) * 0.0045;
          x += Math.sign(x) * ribWave;
          z += ribWave * 0.65;
        }
      }
      if (z < -0.03 && y > 0.39 && y < 0.57 && Math.abs(x) < 0.026) {
        z += (0.026 - Math.abs(x)) * 0.25;
      }
      tp.setXYZ(i, x, y, z);
    }
    tg.computeVertexNormals();
    k.add(tg, smoke);
  });

  // Sculpted pectoral smoke-plates, clavicles, and raised deltoid shoulder ridges.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.014, 0.514, 0.088], w: 0.023, h: 0.013 },
      { at: [s * 0.056, 0.524, 0.083], w: 0.036, h: 0.024 },
      { at: [s * 0.102, 0.542, 0.048], w: 0.022, h: 0.016 },
    ], 24), { sides: 32, ends: [0.006, 0.01], side: [0, 1, 0] }), (_x, y) => tint(SMOKE, PALE, 0.25 + (y - 0.5) * 2));
    k.add(sweep(smooth([
      { at: [s * 0.056, 0.578, 0.01], w: 0.019, h: 0.013 },
      { at: [s * 0.102, 0.572, 0.004], w: 0.027, h: 0.018 },
      { at: [s * 0.128, 0.55, 0.014], w: 0.02, h: 0.014 },
    ], 20), { sides: 28, ends: [0.004, 0.006], side: [0, 1, 0] }), tint(SMOKE, DEEP, 0.25));
    k.add(sweep(smooth([
      { at: [s * 0.014, 0.558, 0.064], w: 0.007 },
      { at: [s * 0.032, 0.598, 0.038], w: 0.008 },
    ], 10), { sides: 16, ends: ["open", "open"] }), DEEP);
  });

  // Dorsal spiky smoke-crest vertebrae down the back.
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const y = 0.408 + t * 0.175;
    const z = -0.054 - Math.sin(t * Math.PI) * 0.014;
    const h = 0.036 + Math.sin(t * Math.PI) * 0.024;
    k.add(sweep(smooth([
      { at: [0, y, z + 0.01], w: 0.009, h: 0.014 },
      { at: [0, y + h * 0.35, z - h * 0.45], w: 0.005, h: 0.008 },
      { at: [0, y + h * 0.72, z - h * 0.92], w: 0.001, h: 0.002 },
    ], 10), { sides: 16, ends: ["open", "open"], side: [1, 0, 0] }), (_x, _y, pz) => tint(DEEP, PALE, (-0.065 - pz) * 18));
  }

  // Fiery chest rift with dark rim and bright glowing crystal core.
  k.add(sweep(smooth([
    { at: [0, 0.468, 0.091], w: 0.005, h: 0.004 },
    { at: [0, 0.492, 0.096], w: 0.014, h: 0.008 },
    { at: [0, 0.516, 0.092], w: 0.005, h: 0.004 },
  ], 14), { sides: 22, ends: [0.002, 0.002] }), SOCKET);
  k.add(shape.gem(0.0145), FIRE, { y: 0.492, z: 0.099, s: [0.72, 1.55, 0.62], glow: true });
  k.add(shape.gem(0.0075), 0xffffff, { y: 0.492, z: 0.104, s: [0.65, 1.4, 0.5], glow: true });
}

/** Sculpted horned demon head with 45-ring ridged horns, bladed ears, furrowed brow, large glowing eyes and fanged maw. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.6, 0.02], () => k.group({ y: 0.658, z: 0.045, s: 1.22 }, () => {
    const cranium = sweep(smooth([
      { at: [0, -0.062, 0.022], w: 0.022, h: 0.022 },
      { at: [0, -0.036, 0.012], w: 0.05, h: 0.048 },
      { at: [0, 0.006, 0.002], w: 0.064, h: 0.06 },
      { at: [0, 0.045, -0.008], w: 0.046, h: 0.048 },
    ], 38), { sides: 58, ends: [0.005, 0.014] });
    const cp = cranium.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      if (z > 0.015 && y > -0.04 && y < -0.008 && Math.abs(x) > 0.024) {
        x *= 0.87;
      }
      cp.setXYZ(i, x, y, z);
    }
    cranium.computeVertexNormals();
    k.add(cranium, smoke);

    // Sculpted nasal bridge & slit nostrils.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.056], w: 0.006, h: 0.005 },
      { at: [0, -0.008, 0.062], w: 0.008, h: 0.006 },
      { at: [0, -0.02, 0.06], w: 0.011, h: 0.006 },
    ], 12), { sides: 20, ends: ["open", 0.002] }), DEEP);

    both((s) => {
      // Annularly ridged curving demon horns.
      const hornBase = smooth([
        { at: [s * 0.036, 0.03, 0.004], w: 0.023 },
        { at: [s * 0.078, 0.078, 0.002], w: 0.019 },
        { at: [s * 0.086, 0.14, -0.024], w: 0.012 },
        { at: [s * 0.066, 0.196, -0.05], w: 0.0015 },
      ], 45);
      const hornRings: Ring[] = hornBase.map((r, i) => {
        if (i === 0 || i === hornBase.length - 1) return r;
        const ridge = i % 2 ? 1.09 : 0.91;
        return { at: r.at, w: r.w * ridge };
      });
      k.add(sweep(hornRings, { sides: 34, ends: ["open", "open"] }), (_x, y) => tint(DEEP, PALE, (y - 0.04) * 9), { crisp: true });

      // Swept bladed ears.
      k.add(sweep(smooth([
        { at: [s * 0.054, -0.002, -0.002], w: 0.017, h: 0.008 },
        { at: [s * 0.086, 0.014, -0.018], w: 0.013, h: 0.0055 },
        { at: [s * 0.118, 0.032, -0.038], w: 0.0015, h: 0.0015 },
      ], 20), { sides: 22, ends: ["open", "open"], side: [0, 1, 0] }), (_x, _y, z) => tint(SMOKE, PALE, (-0.01 - z) * 14));

      // Fierce furrowed brows & cheekbones framing deep dark sockets.
      k.add(sweep(smooth([
        { at: [s * 0.005, 0.005, 0.064], w: 0.0065, h: 0.005 },
        { at: [s * 0.033, 0.022, 0.058], w: 0.01, h: 0.0065 },
        { at: [s * 0.06, 0.033, 0.026], w: 0.004, h: 0.0035 },
      ], 18), { sides: 18, ends: [0.003, 0.002], side: [0, 1, 0] }), DEEP);
      k.add(sweep(smooth([
        { at: [s * 0.016, -0.016, 0.058], w: 0.006, h: 0.005 },
        { at: [s * 0.044, -0.012, 0.044], w: 0.007, h: 0.005 },
        { at: [s * 0.056, -0.004, 0.018], w: 0.004, h: 0.004 },
      ], 14), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), SMOKE);

      // Deep socket + large bright glowing slanted violet eyes with inner white flame core.
      k.add(shape.ball(0.024, 24), SOCKET, { x: s * 0.029, y: -0.002, z: 0.047, s: [1.1, 0.9, 0.52] });
      k.add(shape.ball(0.016, 26), 0xf9d2ff, { x: s * 0.029, y: -0.001, z: 0.056, s: [1.3, 0.82, 0.6], rz: s * 0.45, glow: true });
      k.add(shape.gem(0.0075), 0xffffff, { x: s * 0.03, y: 0, z: 0.062, s: [1.1, 0.65, 0.5], rz: s * 0.45, glow: true });
    });

    // Recessed snarling dark mouth cavity, glowing inner ember slit, and prominent pale fangs.
    k.add(sweep(smooth([
      { at: [-0.024, -0.036, 0.052], w: 0.004, h: 0.005 },
      { at: [0, -0.042, 0.058], w: 0.009, h: 0.007 },
      { at: [0.024, -0.036, 0.052], w: 0.004, h: 0.005 },
    ], 16), { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), SOCKET);
    k.add(sweep(smooth([
      { at: [-0.019, -0.037, 0.055], w: 0.0022 },
      { at: [0, -0.042, 0.06], w: 0.0048 },
      { at: [0.019, -0.037, 0.055], w: 0.0022 },
    ], 16), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), FIRE, { glow: true });
    for (const fx of [-0.015, -0.0055, 0.0055, 0.015]) {
      const claw = Math.abs(fx) > 0.01 ? 0.0125 : 0.0075;
      k.add(sweep([
        { at: [fx, -0.033, 0.061 - Math.abs(fx) * 0.14], w: 0.0032 },
        { at: [fx, -0.033 - claw, 0.062 - Math.abs(fx) * 0.14], w: 0.0006 },
      ], { sides: 12, ends: ["open", "open"] }), CLAW);
    }
  }));
}

/** Very-high-detail muscular demon arm with forearm spurs and articulated 4-claw hand. */
function buildArm(k: Kit, s: Side): void {
  const shoulder: V3 = on(s, [0.118, 0.548, 0.016]);
  const elb: V3 = on(s, [0.182, 0.43, 0.03]);
  const wrist: V3 = on(s, [0.098, 0.408, 0.146]);
  const mid = mix(shoulder, wrist, 0.5);
  const bend = unit(minus(mid, elb));

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(sweep(smooth(muscle(shoulder, elb, 0.044, 0.043, 0.024, bend, 0.42), 24), { sides: 40, ends: [0.025, 0.012] }), smoke);
    k.part(s > 0 ? "foreL" : "foreR", elb, () => {
      k.add(sweep(smooth(muscle(elb, wrist, 0.024, 0.034, 0.018, [-bend[0], -bend[1], -bend[2]], 0.3), 24), { sides: 40, ends: [0.01, "open"] }), smoke);

      // Swept smoky-chitinous forearm crest / spur along the ulna edge.
      const spurBase = lerp(elb, wrist, 0.25);
      const spurMid = lerp(elb, wrist, 0.62);
      k.add(sweep(smooth([
        { at: [spurBase[0] + s * 0.014, spurBase[1], spurBase[2] - 0.01], w: 0.007, h: 0.014 },
        { at: [spurMid[0] + s * 0.024, spurMid[1] - 0.006, spurMid[2] - 0.02], w: 0.005, h: 0.018 },
        { at: [elb[0] + s * 0.034, elb[1] + 0.01, elb[2] - 0.058], w: 0.001, h: 0.002 },
      ], 14), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), (_x, _y, z) => tint(DEEP, PALE, (-z) * 10));

      // Articulated 3-finger + thumb demon claw hand.
      const size = 0.033;
      const d = unit(minus(wrist, elb));
      const n = unit(cross(d, [1, 0, 0.001]));
      const a = unit(cross(n, d));
      k.add(sweep(smooth([
        { at: add(wrist, d, -size * 0.25), w: size * 0.42, h: size * 0.36 },
        { at: add(wrist, d, size * 0.3), w: size * 0.68, h: size * 0.42 },
        { at: add(wrist, d, size * 0.8), w: size * 0.6, h: size * 0.32 },
      ], 10), { sides: 26, ends: ["open", size * 0.12], side: a }), SMOKE);

      const curl: V3 = [0, 0.6, 0.2];
      const finger = (root: V3, way: V3, len: number, w: number): void => {
        const p1 = add(root, way, len * 0.42);
        const p2 = add(add(p1, way, len * 0.26), curl, len * 0.16);
        const tip = add(add(p2, way, len * 0.28), curl, len * 0.4);
        k.add(sweep(smooth([
          { at: root, w: w * 1.08 },
          { at: lerp(root, p1, 0.5), w: w * 0.88 },
          { at: p1, w: w * 1.12 },
          { at: p2, w: w * 0.74 },
        ], 10), { sides: 20, ends: ["open", "open"] }), SMOKE);
        k.add(sweep(smooth([
          { at: p2, w: w * 0.88 },
          { at: lerp(p2, tip, 0.5), w: w * 0.46 },
          { at: tip, w: 0.001 },
        ], 8), { sides: 16, ends: [0, "open"] }), CLAW, { shine: 0.25 });
      };
      for (let i = 0; i < 3; i++) {
        const t = (i / 2) * 2 - 1;
        const root = add(add(wrist, d, size * 0.7), a, t * size * 0.46);
        const way = unit(add(d, a, t * 0.6));
        finger(root, way, size * 1.7 * (1 - Math.abs(t) * 0.12), size * 0.23);
      }
      finger(add(add(wrist, d, size * 0.2), a, -s * size * 0.45), unit(add(d, a, -s * 1.1)), size * 1.15, size * 0.22);
    });
  });
}

/** High-resolution tattered demon bat wing with jointed wing bones, hooked wrist claw, and sculpted ragged membrane. */
function buildWing(k: Kit, s: Side): void {
  const root: V3 = on(s, [0.05, 0.545, -0.05]);
  const elb: V3 = on(s, [0.18, 0.7, -0.12]);
  const wrist: V3 = on(s, [0.265, 0.8, -0.105]);
  const foot: V3 = on(s, [0.04, 0.4, -0.06]);
  const tips: V3[] = ([[0.5, 0.86, -0.15], [0.52, 0.65, -0.2], [0.42, 0.46, -0.23], [0.25, 0.36, -0.2]] as V3[]).map((p) => on(s, p));

  const bone = 0x4a357c;
  const inner = 0x5f449a;
  const outer = 0xc49af0;
  const thick = 0.0175;
  const cut = 0.22;
  const torn = 0.095;
  const reach = Math.hypot(...minus(tips[0]!, wrist));
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * reach * 0.1 * (1 - i * 0.2);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elb], [elb, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => tint(tint(inner, outer, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.25), bone, near(x, y, z) * 0.62);

  const rows = 16;
  const cols = 21;
  const skin = (edge: (t: number, u: number) => V3): void => {
    const grid = Array.from({ length: rows }, (_, j) =>
      Array.from({ length: cols }, (_, i): V3 => {
        const [t, u] = [j / (rows - 1), i / (cols - 1)];
        const arc = Math.sin(u * Math.PI);
        const rag = j === rows - 1 && i > 0 && i < cols - 1 ? (i % 3 === 0 ? torn : -torn * 0.72) : 0;
        const p = edge(t * (1 - cut * arc + rag), u);
        return [p[0], p[1] - arc * t * reach * 0.032, p[2] - arc * t * reach * 0.095];
      }),
    );
    if (s < 0) for (const r of grid) r.reverse();
    k.add(sheet(grid, 0.004), paint);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(smooth([
      { at: root, w: thick * 1.75 },
      { at: lerp(root, elb, 0.5), w: thick * 1.38 },
      { at: elb, w: thick * 1.18 },
      { at: lerp(elb, wrist, 0.5), w: thick * 1.08 },
      { at: wrist, w: thick },
    ], 28), { sides: 28, ends: [thick, thick * 0.6], side: [0, 0, 1] }), bone);

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) =>
        k.add(sweep(Array.from({ length: 16 }, (__, kIdx): Ring => {
          const t = kIdx / 15;
          return {
            at: finger(i, t),
            w: thick * 0.82 * (1 - t * 0.78) * (1 + 0.14 * Math.sin(t * Math.PI * 3)),
          };
        }), { sides: 20, ends: ["open", thick * 0.35], side: [0, 0, 1] }), bone),
      );
      k.add(sweep(smooth([
        { at: wrist, w: thick * 0.6 },
        { at: [wrist[0] - s * 0.004, wrist[1] + 0.02, wrist[2] + 0.016], w: thick * 0.42 },
        { at: [wrist[0] - s * 0.012, wrist[1] + 0.028, wrist[2] + 0.03], w: 0.001 },
      ], 10), { sides: 16, ends: ["open", "open"] }), tint(bone, CLAW, 0.55), { shine: 0.3 });

      for (let i = 0; i + 1 < tips.length; i++) skin((t, u) => mix(finger(i, t), finger(i + 1, t), u));

      const arms = (u: number): V3 => (u < 0.5 ? mix(root, elb, u * 2) : mix(elb, wrist, u * 2 - 1));
      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elb, wrist], (t) => finger(last, t)), () => {
        skin((t, u) => (u <= 0.001 ? finger(last, t) : mix(arms(1 - u), mix(tips[last]!, foot, u), t)));
      });
    });
  });
}

/** Multi-layered spiralling dark-fire vortex between the hands. */
function buildDarkFire(k: Kit): void {
  k.part("spark", [0, 0.425, 0.2], () => {
    k.add(shape.ball(0.03, 28), FIRE, { y: 0.425, z: 0.2, glow: true });
    k.add(shape.ball(0.018, 22), 0xffffff, { y: 0.425, z: 0.2, glow: true });
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU;
      const pts = Array.from({ length: 16 }, (_, kIdx): Ring => {
        const t = kIdx / 15;
        const a = a0 + t * 1.4;
        const r = 0.025 * (1 - t * 0.55);
        return {
          at: [Math.cos(a) * r, 0.415 + t * 0.068, 0.2 + Math.sin(a) * r],
          w: 0.0085 * (1 - t * 0.85),
        };
      });
      k.add(sweep(pts, { sides: 16, ends: [0.002, "open"] }), i % 2 ? FIRE : FLAME_OUTER, { glow: true });
    }
  });
}

/** Helper to add helical smoke-billow sculpting onto a swept smoke trail. */
function flutedSmoke(rings: readonly Ring[], sides: number, twistRate = 1.6, amp = 0.08): ReturnType<typeof sweep> {
  const g = sweep(rings, { sides, ends: ["open", "open"] });
  const p = g.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < rings.length; j++) {
    const t = j / Math.max(1, rings.length - 1);
    const c = rings[j]!.at;
    for (let i = 0; i < sides; i++) {
      const idx = j * sides + i;
      const a = (i / sides) * TAU;
      const f = 1 + Math.sin(a * 4 + t * twistRate * TAU) * amp;
      p.setXYZ(idx, c[0] + (p.getX(idx) - c[0]) * f, c[1] + (p.getY(idx) - c[1]) * f, c[2] + (p.getZ(idx) - c[2]) * f);
    }
  }
  g.computeVertexNormals();
  return g;
}

function build(k: Kit): void {
  k.part("chest", [0, 0.42, 0], () => {
    buildChest(k);
    buildHead(k);
    both((s) => {
      buildArm(k, s);
      buildWing(k, s);
    });
    buildDarkFire(k);
  });

  // Coiling, fluted smoke vortex tail + twin side smoke tendrils.
  const puffs = smooth([
    { at: [0, 0.4, -0.006], w: 0.073, h: 0.063 },
    { at: [0, 0.345, -0.016], w: 0.09, h: 0.078 },
    { at: [0.006, 0.29, -0.03], w: 0.082, h: 0.072 },
    { at: [0.01, 0.235, -0.05], w: 0.084, h: 0.074 },
    { at: [0, 0.18, -0.076], w: 0.062, h: 0.056 },
    { at: [-0.016, 0.13, -0.112], w: 0.056, h: 0.05 },
    { at: [-0.012, 0.085, -0.16], w: 0.036, h: 0.034 },
    { at: [0.012, 0.062, -0.215], w: 0.025, h: 0.023 },
    { at: [0.045, 0.085, -0.26], w: 0.003, h: 0.003 },
  ], 60);

  k.part("tail", [0, 0.38, -0.01], () => {
    k.soft((_x, y) => (0.4 - y) / 0.1, () => {
      k.add(flutedSmoke(puffs.slice(0, 31), 62, 1.4, 0.09), smoke);
      both((s) =>
        k.part(s > 0 ? "x1" : "x2", [s * 0.06, 0.32, -0.02], () => {
          const curl = smooth([
            { at: [s * 0.05, 0.31, -0.015], w: 0.032 },
            { at: [s * 0.12, 0.25, -0.02], w: 0.028 },
            { at: [s * 0.142, 0.175, -0.05], w: 0.018 },
            { at: [s * 0.128, 0.115, -0.085], w: 0.012 },
            { at: [s * 0.09, 0.1, -0.09], w: 0.002 },
          ], 34);
          k.add(flutedSmoke(curl, 40, 1.8 * s, 0.095), smoke);
        }),
      );
    });
    k.part("tailEnd", [0, 0.18, -0.076], () =>
      k.soft((_x, y, z) => ((0.18 - y) * 0.86 - (z + 0.076) * 0.5) / 0.06, () => {
        k.add(flutedSmoke(puffs.slice(30), 54, 1.8, 0.1), smoke);
      }),
    );
  });
}

export const shadowDemons: Finished = {
  gait: ordinary.gait,
  build,
  plain: ordinary.plain,
  wide: ordinary.wide,
  lift: ordinary.lift,
};
