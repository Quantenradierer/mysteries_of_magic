// High-detail Gargoyles (docs/art/high-detail.md): hewn granite cathedral gargoyle with chiseled anatomical stonework,
// bevelled pectoral slabs and corbel-like shoulder capitals, segmented abdominal plates, gothic dorsal spine fins,
// fluted annulated demon horns, double-lobed bat ears, fiery eyes in deep soot sockets, full stone tusks and teeth,
// forearm fin-spurs, articulated taloned hands and feet, vaulted gothic stone wings, and spined barbed tail.
import { BufferAttribute } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { eye, lerp, mix, ring, spike } from "../chaos";
import type { Finished } from "../finished";
import { followsFinger, muscle, nearBone } from "../pelt";
import { both, shade } from "../soldier";

const ORDINARY = finished("gargoyles")!;
const STONE = 0xc4c6ca;
const DARK = 0x989ca6;
const PALE = 0xe4e1d6;
const SOOT = 0x747988;
const LICHEN = 0xb6be86;

/** Smoothly weathered granite with subtle stone grain, lichen on rain-washed upward faces, and soot in undercuts. */
const hewn = (x: number, y: number, z: number, n: { y: number }): number => {
  const g = 0.35 + 0.3 * Math.sin(x * 18 + y * 24 + z * 20) + 0.15 * Math.cos(x * 43 - z * 37);
  return mix(
    mix(STONE, DARK, Math.min(1, Math.max(0, g))),
    n.y > 0 ? LICHEN : SOOT,
    n.y > 0 ? Math.max(0, (n.y - 0.36) * 0.65) : Math.max(0, -n.y * 0.65 - 0.08),
  );
};
const ROUGH = { facet: true, crisp: true } as const;

const TRUNK: readonly Ring[] = [
  ring(0, 0.2, -0.085, 0.09, 0.09),
  ring(0, 0.29, -0.075, 0.105, 0.095),
  ring(0, 0.39, -0.035, 0.135, 0.108),
  ring(0, 0.47, 0.015, 0.142, 0.1),
  ring(0, 0.515, 0.045, 0.08, 0.07),
];

/** Chiseled curved stone claw or claw. */
function stoneClaw(k: Kit, a: V3, mid: V3, b: V3, w: number, col: Paint, sides = 6): void {
  k.add(sweep([
    { at: a, w },
    { at: mid, w: w * 0.64 },
    { at: b, w: w * 0.08 },
  ], { sides, ends: ["open", 0.001], side: [1, 0, 0] }), col, ROUGH);
}

function buildLeg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.075, 0.23, -0.06];
  const knee: V3 = [s * 0.18, 0.285, 0.09];
  const heel: V3 = [s * 0.155, 0.095, -0.015];

  k.part(s > 0 ? "legL" : "legR", hip, () => {
    k.add(sweep(smooth(muscle(hip, knee, 0.07, 0.084, 0.046, [0, 1, 0]), 12), {
      sides: 14,
      ends: [0.02, 0.02],
      side: [0, 1, 0],
    }), hewn, ROUGH);
    // Chiseled angular stone kneecap plate.
    k.add(plate([[-0.026, -0.03], [0.026, -0.03], [0.032, 0.01], [0, 0.036], [-0.032, 0.01]], 0.024, 0.007), hewn, {
      x: knee[0],
      y: knee[1] + 0.006,
      z: knee[2] + 0.016,
      ry: s * 0.2,
      rx: -0.25,
      ...ROUGH,
    });

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      k.add(sweep(smooth(muscle(knee, heel, 0.045, 0.054, 0.029, [0, 0, -1], 0.4), 11), {
        sides: 13,
        ends: ["open", 0.01],
      }), hewn, ROUGH);
      // Hewn heel spur & shin ridge spurs.
      k.add(shape.cone(0.018, 0.058, 5), hewn, { x: heel[0], y: heel[1] + 0.005, z: heel[2] - 0.028, rx: -1.4, facet: true });
      k.add(shape.cone(0.012, 0.038, 4), hewn, { x: lerp(knee, heel, 0.45)[0], y: lerp(knee, heel, 0.45)[1] + 0.005, z: lerp(knee, heel, 0.45)[2] - 0.035, rx: -1.2, facet: true });

      // Sculpted stone foot arch + 3 articulated clawed toes with knuckle joints + rear dew-talon.
      k.add(sweep(smooth([
        { at: [heel[0], 0.085, heel[2] - 0.012], w: 0.032, h: 0.031 },
        { at: [heel[0] + s * 0.008, 0.052, heel[2] + 0.045], w: 0.046, h: 0.032 },
        { at: [heel[0] + s * 0.01, 0.042, heel[2] + 0.075], w: 0.054, h: 0.034 },
      ], 7), { sides: 10, ends: [0.01, 0.01] }), hewn, ROUGH);

      for (const a of [-0.46, 0.04, 0.54]) {
        const tx = heel[0] + s * 0.01 + a * 0.072;
        const tz = heel[2] + 0.072;
        k.add(sweep([
          { at: [tx * 0.85 + heel[0] * 0.15, 0.044, tz - 0.01], w: 0.021, h: 0.02 },
          { at: [tx + a * 0.02, 0.039, tz + 0.018], w: 0.023, h: 0.021 },
          { at: [tx + a * 0.036, 0.032, tz + 0.04], w: 0.021, h: 0.018 },
        ], { sides: 7, ends: ["open", 0.006] }), hewn, ROUGH);
        stoneClaw(
          k,
          [tx + a * 0.034, 0.032, tz + 0.035],
          [tx + a * 0.056, 0.022, tz + 0.068],
          [tx + a * 0.072, 0.006, tz + 0.092],
          0.02,
          PALE,
          6,
        );
      }
      stoneClaw(
        k,
        [heel[0] - s * 0.008, 0.058, heel[2] - 0.012],
        [heel[0] - s * 0.012, 0.038, heel[2] - 0.035],
        [heel[0] - s * 0.014, 0.016, heel[2] - 0.048],
        0.014,
        PALE,
        5,
      );
    });
  });
}

function buildArm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.145, 0.465, 0.03];
  const el: V3 = [s * 0.255, 0.345, 0.045];
  const wrist: V3 = [s * 0.215, 0.23, 0.2];

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(sweep(smooth(muscle([s * 0.115, 0.485, 0.025], el, 0.064, 0.068, 0.038, [0, 0, 1]), 11), {
      sides: 14,
      ends: [0.02, 0.02],
      side: [0, 0, 1],
    }), hewn, ROUGH);

    k.part(s > 0 ? "foreL" : "foreR", el, () => {
      k.add(sweep(smooth(muscle(el, wrist, 0.039, 0.06, 0.035, [s, 0, 0]), 11), {
        sides: 14,
        ends: ["open", 0.01],
      }), hewn, ROUGH);

      // Stepped carved stone forearm fin-spurs from elbow down the outer forearm.
      k.add(shape.cone(0.026, 0.092, 5), hewn, { x: el[0] + s * 0.018, y: el[1] + 0.012, z: el[2] - 0.046, rx: -1.7, facet: true, crisp: true });
      for (const [t, r, h] of [[0.2, 0.016, 0.056], [0.46, 0.013, 0.044]] as const) {
        const p = lerp(el, wrist, t);
        k.add(shape.cone(r, h, 5), hewn, { x: p[0] + s * 0.032, y: p[1] + 0.01, z: p[2] - 0.02, rx: -1.45, rz: -s * 0.35, facet: true, crisp: true });
      }

      // Sculpted stone wrist bracer cuff & carved hand with 3 heavy articulated clawed fingers + thumb claw.
      k.add(sweep([
        { at: lerp(el, wrist, 0.78), w: 0.044, h: 0.04 },
        { at: lerp(el, wrist, 0.94), w: 0.046, h: 0.042 },
      ], { sides: 10, ends: ["open", "open"] }), (_x, y) => (y < wrist[1] + 0.015 ? PALE : DARK), ROUGH);
      k.add(sweep([
        { at: [wrist[0], wrist[1] + 0.005, wrist[2] - 0.005], w: 0.042, h: 0.034 },
        { at: [wrist[0], wrist[1] - 0.012, wrist[2] + 0.024], w: 0.048, h: 0.032 },
        { at: [wrist[0], wrist[1] - 0.018, wrist[2] + 0.045], w: 0.042, h: 0.022 },
      ], { sides: 9, ends: [0.008, 0.006] }), hewn, ROUGH);

      for (const a of [-1, 0, 1]) {
        const fx = wrist[0] + a * 0.028;
        const fy = wrist[1] - 0.015;
        const fz = wrist[2] + 0.045;
        k.add(sweep([
          { at: [fx, fy, fz - 0.012], w: 0.017 },
          { at: [fx + a * 0.006, fy - 0.012, fz + 0.008], w: 0.018 },
          { at: [fx + a * 0.01, fy - 0.024, fz + 0.026], w: 0.015 },
        ], { sides: 6, ends: ["open", 0.005] }), hewn, ROUGH);
        stoneClaw(
          k,
          [fx + a * 0.01, fy - 0.022, fz + 0.022],
          [fx + a * 0.016, fy - 0.048, fz + 0.052],
          [fx + a * 0.022, fy - 0.082, fz + 0.07],
          0.016,
          PALE,
          6,
        );
      }
      stoneClaw(
        k,
        [wrist[0] - s * 0.032, wrist[1] - 0.01, wrist[2] + 0.024],
        [wrist[0] - s * 0.046, wrist[1] - 0.034, wrist[2] + 0.046],
        [wrist[0] - s * 0.048, wrist[1] - 0.062, wrist[2] + 0.058],
        0.014,
        PALE,
        5,
      );
    });
  });
}

/** High-detail carved gothic stone wing with vaulted stone membranes, rib tracery, knuckle joints and wrist claw. */
function stoneWing(k: Kit, s: 1 | -1): void {
  const at = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = at([0.07, 0.47, -0.07]);
  const el = at([0.215, 0.665, -0.16]);
  const wrist = at([0.34, 0.825, -0.1]);
  const foot = at([0.06, 0.28, -0.15]);
  const tips = ([[0.63, 0.77, -0.17], [0.585, 0.545, -0.26], [0.385, 0.37, -0.3]] as const).map(at);
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * 0.045;
    return [p[0] + s * b * 0.3, p[1] + b, p[2]];
  };
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, el], [el, wrist]], reach * 0.16);
  const webPaint: Paint = (x, y, z, n) => {
    const far = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach;
    const base = mix(0x7f8594, 0xd0cec4, far);
    const ribbed = mix(base, mix(STONE, base, 0.4), near(x, y, z) * 0.75);
    return n.y > 0.38 ? mix(ribbed, LICHEN, (n.y - 0.38) * 0.38) : ribbed;
  };
  const put = (all: V3[][], turn: boolean): void => {
    if (turn) for (const r of all) r.reverse();
    k.add(sheet(all, 0.012), webPaint, ROUGH);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(smooth([
      { at: root, w: 0.044 },
      { at: lerp(root, el, 0.5), w: 0.035 },
      { at: el, w: 0.026 },
    ], 10), { sides: 12, ends: [0.014, 0.012], side: [0, 0, 1] }), hewn, ROUGH);
    k.add(sweep(smooth([
      { at: el, w: 0.026 },
      { at: lerp(el, wrist, 0.5), w: 0.024 },
      { at: wrist, w: 0.022 },
    ], 10), { sides: 12, ends: [0.01, 0.012], side: [0, 0, 1] }), hewn, ROUGH);
    k.add(shape.rock(0.029, 1), hewn, { x: el[0], y: el[1], z: el[2], ...ROUGH });

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      k.add(shape.rock(0.03, 1), hewn, { x: wrist[0], y: wrist[1], z: wrist[2], ...ROUGH });
      tips.forEach((_, i) => k.add(sweep(smooth([0, 0.25, 0.5, 0.75, 1].map((t) => ({
        at: finger(i, t),
        w: 0.018 * (1 - t * 0.72),
      })), 10), { sides: 8, ends: ["open", 0.008], side: [0, 0, 1] }), hewn, ROUGH));

      for (let i = 0; i + 1 < tips.length; i++) {
        const p = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const rib = Math.sin(u * Math.PI * 3) * 0.006 * t * (1 - t * 0.4);
          const [a, b, c] = [finger(i, t * (1 - 0.26 * arc)), finger(i + 1, t * (1 - 0.26 * arc)), 0.045 * arc * t];
          const m = lerp(a, b, u);
          return [m[0], m[1] - c * 0.4 + rib * 0.3, m[2] - c - rib];
        };
        put(steps(12).map((t) => steps(13).map((u) => p(t, u))), s < 0);
        // Sculpted gothic stone edge bevel along the trailing scalloped hem.
        k.add(sweep(steps(9).map((u) => ({ at: p(1, u), w: 0.009 })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), hewn, ROUGH);
      }

      spike(k, wrist, [wrist[0] - s * 0.011, wrist[1] + 0.088, wrist[2] + 0.066], 0.017, PALE, 6, 0);

      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, el, wrist], (t) => finger(last, t)), () => {
        const armLine = (u: number): V3 => (u < 0.5 ? lerp(root, el, u * 2) : lerp(el, wrist, u * 2 - 1));
        const p = (t: number, u: number): V3 => {
          if (u > 0.999) return finger(last, t);
          const arc = Math.sin(u * Math.PI);
          const rib = Math.sin(u * Math.PI * 3) * 0.005 * t * (1 - t * 0.4);
          const d = lerp(armLine(u), lerp(foot, tips[last]!, u), t * (1 - 0.26 * arc));
          return [d[0], d[1] + rib * 0.3, d[2] - 0.03 * arc * t - rib];
        };
        put(steps(12).map((t) => steps(13).map((u) => p(t, u))), s > 0);
        k.add(sweep(steps(9).map((u) => ({ at: p(1, u), w: 0.009 })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), hewn, ROUGH);
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.51, 0.06], () => {
    k.group({ y: 0.56, z: 0.095, s: 1.27 }, () => {
      // Hewn demon-gargoyle cranium with chiseled cheekbones, temporal hollows & snout bridge.
      k.add(sweep(smooth([
        ring(0, 0.01, -0.06, 0.05, 0.05),
        ring(0, 0.015, -0.01, 0.084, 0.073),
        ring(0, 0.005, 0.04, 0.075, 0.059),
        ring(0, -0.012, 0.085, 0.045, 0.036),
        ring(0, -0.022, 0.118, 0.03, 0.022),
      ], 13), { sides: 16, ends: [0.01, 0.012] }), hewn, ROUGH);

      // Dark recessed mouth cavity.
      k.add(sweep([
        ring(0, -0.034, 0.02, 0.044, 0.012),
        ring(0, -0.038, 0.1, 0.03, 0.01),
      ], { sides: 8 }), 0x3a3d48);

      // Heavy carved lower stone jaw with chin ridge and angular chin beard-spikes.
      k.add(sweep(smooth([
        ring(0, -0.06, 0.0, 0.056, 0.025),
        ring(0, -0.07, 0.05, 0.05, 0.022),
        ring(0, -0.066, 0.096, 0.034, 0.0175),
      ], 9), { sides: 12, ends: [0.01, 0.01] }), hewn, ROUGH);
      k.add(shape.cone(0.014, 0.034, 5), hewn, { y: -0.086, z: 0.075, rx: 2.7, facet: true });

      // Lower front tusks & stone teeth.
      for (const x of [-0.013, 0.013]) spike(k, [x, -0.058, 0.098], [x, -0.03, 0.102], 0.0082, PALE, 5, 0);
      for (const x of [-0.004, 0.004]) spike(k, [x, -0.058, 0.102], [x, -0.042, 0.104], 0.0055, PALE, 4, 0);

      // Hooked stone nasal horn, brow nasal ridge & carved flared nostrils.
      k.add(shape.cone(0.018, 0.058, 5), PALE, { y: -0.028, z: 0.126, rx: 2.5, facet: true });
      both((s) => {
        k.add(shape.rock(0.008, 0), 0x2c2f38, { x: s * 0.015, y: -0.02, z: 0.118 });
      });

      both((s) => {
        // Deep shadowed soot eye sockets + glowing amber-fire eyes + carved angular brow plates.
        k.add(shape.rock(0.025, 1), 0x3a3d48, { x: s * 0.043, y: 0.018, z: 0.054, s: [1, 0.85, 0.7] });
        eye(k, [s * 0.044, 0.017, 0.068], 0.0175, 0xffa23c, s, false);
        k.add(shape.gem(0.0072), 0xffe488, { x: s * 0.045, y: 0.017, z: 0.077, glow: true });

        k.add(sweep(smooth([
          { at: [s * 0.008, 0.032, 0.08], w: 0.014, h: 0.011 },
          { at: [s * 0.044, 0.048, 0.058], w: 0.017, h: 0.013 },
          { at: [s * 0.078, 0.058, 0.032], w: 0.019, h: 0.014 },
        ], 7), { sides: 8, ends: [0.006, 0.01], side: [0, 1, 0] }), hewn, ROUGH);

        spike(k, [s * 0.034, -0.05, 0.088], [s * 0.038, 0.004, 0.1], 0.011, PALE, 5, 0);
        spike(k, [s * 0.038, -0.034, 0.066], [s * 0.039, -0.052, 0.068], 0.007, PALE, 4, 0);

        // Sculpted annulated demon horns with carved rings and longitudinal flutes.
        const hornRings = smooth([
          { at: [s * 0.04, 0.06, -0.01] as V3, w: 0.03 },
          { at: [s * 0.088, 0.12, -0.03], w: 0.025 },
          { at: [s * 0.1, 0.19, -0.02], w: 0.014 },
          { at: [s * 0.08, 0.238, 0.0], w: 0.002 },
        ], 19).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.88 : 1.09) }));
        k.add(sweep(hornRings, { sides: 12, ends: ["open", 0.001] }), (_x, y) => mix(DARK, PALE, (y - 0.05) * 8.5), ROUGH);

        // Double-lobed carved bat-like stone ears behind the horns.
        k.add(sweep([
          { at: [s * 0.062, 0.025, -0.02], w: 0.022, h: 0.011 },
          { at: [s * 0.112, 0.016, -0.032], w: 0.03, h: 0.01 },
          { at: [s * 0.168, 0.005, -0.042], w: 0.002, h: 0.002 },
        ], { sides: 7, ends: ["open", 0.002], side: [0, 0, 1] }), hewn, ROUGH);
        k.add(sweep([
          { at: [s * 0.068, 0.008, -0.02], w: 0.015, h: 0.008 },
          { at: [s * 0.132, -0.012, -0.03], w: 0.002, h: 0.002 },
        ], { sides: 5, ends: ["open", 0.002], side: [0, 0, 1] }), hewn, ROUGH);
      });
    });
  });
}

export function buildGargoyle(k: Kit): void {
  both((s) => buildLeg(k, s));

  k.part("chest", [0, 0.25, -0.07], () => {
    const trunkGeo = sweep(smooth(TRUNK, 14), { sides: 20, ends: [0.03, 0.02] });
    const tp = trunkGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
      if (Math.abs(x) > 0.07 && y > 0.31 && y < 0.43 && z > -0.08) {
        tp.setX(i, x + Math.sign(x) * Math.sin(y * 140) * 0.0035);
      }
    }
    trunkGeo.computeVertexNormals();
    k.add(trunkGeo, hewn, ROUGH);

    // Chiseled bevelled stone pectoral slabs, carved clavicles & gothic corbel shoulder capitals.
    both((s) => {
      k.add(plate([[-0.056, -0.042], [0.056, -0.042], [0.064, 0.018], [0.03, 0.044], [-0.048, 0.036]], 0.032, 0.009), hewn, {
        x: s * 0.062,
        y: 0.432,
        z: 0.072,
        ry: s * 0.36,
        rx: -0.15,
        rz: -s * 0.1,
        ...ROUGH,
      });
      k.add(sweep([
        { at: [s * 0.016, 0.478, 0.072], w: 0.015, h: 0.012 },
        { at: [s * 0.078, 0.495, 0.056], w: 0.016, h: 0.013 },
        { at: [s * 0.126, 0.498, 0.026], w: 0.014, h: 0.012 },
      ], { sides: 6, ends: [0.004, 0.004], side: [0, 1, 0] }), hewn, ROUGH);
      // Architectural fluted stone shoulder capital with stepped abacus rim.
      const capGeo = sweep([
        { at: [0, -0.036, 0], w: 0.062 },
        { at: [0, -0.006, 0], w: 0.075 },
        { at: [0, 0.024, 0], w: 0.071 },
        { at: [0, 0.036, 0], w: 0.076 },
        { at: [0, 0.05, 0], w: 0.042 },
      ], { sides: 14, ends: ["open", 0.01] });
      const cp = capGeo.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        if (i % 2 && cp.getY(i) < 0.025) {
          cp.setX(i, cp.getX(i) * 0.88);
          cp.setZ(i, cp.getZ(i) * 0.88);
        }
      }
      capGeo.computeVertexNormals();
      k.add(capGeo, (_x, y) => (y > 0.024 ? shade(STONE, 1.08) : DARK), { x: s * 0.142, y: 0.495, z: 0.022, rz: -s * 0.25, ...ROUGH });
    });

    // Segmented abdominal stone armor bands.
    for (const [y, z, w] of [[0.355, 0.05, 0.064], [0.315, 0.026, 0.068], [0.275, 0.008, 0.064]] as const) {
      k.add(sweep([
        { at: [-w, y + 0.006, z - 0.012], w: 0.016, h: 0.014 },
        { at: [0, y - 0.004, z + 0.027], w: 0.02, h: 0.019 },
        { at: [w, y + 0.006, z - 0.012], w: 0.016, h: 0.014 },
      ], { sides: 9, ends: [0.006, 0.006], side: [0, 1, 0] }), hewn, ROUGH);
    }

    // 8 graduated carved dorsal stone spine fins down the back.
    for (const [y, z, r, h] of [
      [0.51, -0.048, 0.025, 0.08],
      [0.475, -0.088, 0.03, 0.096],
      [0.435, -0.125, 0.033, 0.106],
      [0.395, -0.152, 0.032, 0.102],
      [0.355, -0.168, 0.029, 0.092],
      [0.315, -0.175, 0.027, 0.086],
      [0.275, -0.17, 0.024, 0.076],
      [0.235, -0.155, 0.02, 0.064],
    ] as const) {
      k.add(shape.cone(r, h, 5), hewn, { y, z, rx: -1.0, s: [0.56, 1, 1], ...ROUGH });
    }

    both((s) => {
      buildArm(k, s);
      stoneWing(k, s);
    });

    buildHead(k);
  });

  // Carved segmented whip-stone tail with dorsal spine ridges and barbed gothic arrow-spade tip.
  k.part("tail", [0, 0.2, -0.13], () => {
    const tailRings = smooth([
      ring(0, 0.21, -0.11, 0.05),
      ring(0.03, 0.12, -0.22, 0.036),
      ring(0.12, 0.09, -0.3, 0.028),
      ring(0.23, 0.13, -0.3, 0.022),
      ring(0.28, 0.21, -0.27, 0.016),
    ], 15).map((r, idx) => ({ ...r, w: r.w * (idx % 2 ? 0.92 : 1.06) }));
    k.add(sweep(tailRings, { sides: 12, ends: ["open", 0.01] }), hewn, ROUGH);
    for (const [x, y, z] of [[0.01, 0.17, -0.16], [0.06, 0.11, -0.26], [0.16, 0.1, -0.3], [0.24, 0.15, -0.29]] as const) {
      k.add(shape.cone(0.013, 0.034, 4), hewn, { x, y: y + 0.022, z, rx: -0.6, facet: true });
    }
    k.add(shape.cone(0.044, 0.105, 5), PALE, { x: 0.293, y: 0.255, z: -0.262, rz: -0.25, s: [1, 1, 0.5], ...ROUGH });
    k.add(shape.cone(0.024, 0.05, 4), DARK, { x: 0.285, y: 0.21, z: -0.265, rz: 2.8, s: [1, 1, 0.5], ...ROUGH });
  });
}

export const gargoyles: Finished = {
  gait: ORDINARY.gait,
  plain: ORDINARY.plain,
  wide: ORDINARY.wide,
  lift: ORDINARY.lift,
  ghost: ORDINARY.ghost,
  whole: ORDINARY.whole,
  build: (k) => buildGargoyle(k),
};
