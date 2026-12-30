// High-detail moonstone lode: stepped hexagonal violet crystal needles, dense basal crystal druse, glowing fissures, and slate-violet host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, gleam, rnd, shade, still, stony } from "../places/parts";
import { smooth, sweep } from "../shapes";

/** Host-rock boulder clipped cleanly at `sunk * r`. */
function sculptedBoulder(r: number, seed: number, detail: number, sunk: number, size: readonly [number, number, number]): BufferGeometry {
  const cuts = Array.from({ length: 11 }, (_, i) => {
    const [y, a] = [rnd(i, seed + 5) * 1.4 - 0.35, i * 2.4 + rnd(i, seed + 6)];
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.72 + rnd(i, seed + 7) * 0.2 };
  });
  const ball = new IcosahedronGeometry(1, detail);
  const pos = ball.getAttribute("position");
  const out: Vector3[] = [];
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [0, 1, 2].map((c) => {
      const p = new Vector3().fromBufferAttribute(pos, t + c);
      const [i, j] = [Math.round(p.x * 40) + Math.round(p.y * 40) * 83, Math.round(p.z * 40) + 200];
      p.multiplyScalar(0.95 + rnd(i + 9000, j + seed * 211) * 0.1);
      for (const { n, d } of cuts) p.addScaledVector(n, -Math.max(0, p.dot(n) - d) * 0.9);
      return p.set(p.x * size[0] * r, Math.max(p.y * size[1], -sunk) * r, p.z * size[2] * r);
    });
    if (tri.some((p) => p.y > -sunk * r + 1e-5)) out.push(...tri);
  }
  ball.dispose();
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out.flatMap((p) => [p.x, p.y, p.z])), 3));
  g.computeVertexNormals();
  const normal = g.getAttribute("normal");
  const sums = new Map<string, Vector3>();
  const key = (p: Vector3): string => `${Math.round((p.x / r) * 200)},${Math.round((p.y / r) * 200)},${Math.round((p.z / r) * 200)}`;
  out.forEach((p, i) => {
    const n = new Vector3().fromBufferAttribute(normal, i);
    const sum = sums.get(key(p));
    if (sum) sum.add(n);
    else sums.set(key(p), n);
  });
  out.forEach((p, i) => {
    const n = new Vector3().fromBufferAttribute(normal, i).lerp(sums.get(key(p))!.clone().normalize(), 0.45).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  });
  return g;
}

/** Stepped hexagonal moonstone needle with subtle growth collar and two-stage pyramidal termination. */
function moonstoneNeedle(r: number, h: number): BufferGeometry {
  return cut(sweep([
    { at: [0, -0.008, 0], w: r * 0.85 },
    { at: [0, h * 0.32, 0], w: r * 1.0 },
    { at: [0, h * 0.38, 0], w: r * 0.92 },
    { at: [0, h * 0.72, 0], w: r * 0.96 },
    { at: [0, h * 0.86, 0], w: r * 0.56 },
  ], { sides: 6, ends: ["open", h * 0.14] }));
}

function buildMoonstone(k: Kit): void {
  const rock = 0x9d94a6;
  // Purplish-grey host rock bed + dark rock core cradling the crystal bundle.
  k.add(sculptedBoulder(0.11, 505, 1, 0.15, [1.05, 0.48, 1]), stony(shade(rock, 0.68), shade(rock, 1.12), 0.11), { y: 0.008 });
  around(5, 0.13, (x, z, _a, i) => {
    const s = 0.07 * (0.78 + rnd(i, 9) * 0.5);
    k.add(sculptedBoulder(s, 180 + i, 2, 0.3, [1.12, 0.92, 1]), stony(shade(rock, 0.68), shade(rock, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 9);
  around(5, 0.165, (x, z, _a, i) => {
    const s = 0.022 * (0.8 + rnd(i + 15, 9) * 0.45);
    k.add(sculptedBoulder(s, 215 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(shade(rock, 0.76), shade(rock, 1.22), s), { x, y: 0.004, z, ry: i * 1.7 });
  }, 9.5);

  const litNeedle = (h: number): Paint => (_x, y) => blend(0x8237d2, 0xe8bdff, y / h);
  const glowNeedle = (h: number): Paint => gleam((_x, y) => blend(0x9a4fe8, 0xf2d2ff, y / h), 0.36);

  // Six primary tall violet needles matching ordinary positions, heights, tilts, and glow alternation.
  const main: readonly [x: number, z: number, h: number, rz: number, rx: number][] = [
    [0, 0, 0.4, 0.05, 0],
    [0.06, 0.02, 0.34, -0.3, 0.1],
    [-0.07, 0.01, 0.33, 0.35, 0],
    [0.02, 0.07, 0.26, -0.08, 0.45],
    [0, -0.05, 0.3, 0.1, -0.35],
    [0.11, 0.05, 0.2, -0.65, 0.3],
  ];
  main.forEach(([x, z, h, rz, rx], i) => {
    const isGlow = i % 2 === 1;
    k.add(moonstoneNeedle(0.034, h), isGlow ? glowNeedle(h) : litNeedle(h), { x, z, rz, rx, facet: true, glow: isGlow, shine: 0.45 });
  });

  // Dense druse of ten secondary radiating violet crystal splinters around the base.
  const druse: readonly [x: number, z: number, h: number, r: number, rz: number, rx: number, glow: boolean][] = [
    [-0.04, 0.055, 0.18, 0.022, 0.25, 0.38, true],
    [0.045, -0.038, 0.2, 0.023, -0.28, -0.28, false],
    [-0.052, -0.04, 0.19, 0.022, 0.42, -0.24, true],
    [0.08, -0.01, 0.16, 0.02, -0.48, -0.06, false],
    [-0.1, 0.035, 0.15, 0.019, 0.58, 0.22, false],
    [0.048, 0.082, 0.14, 0.018, -0.22, 0.56, false],
    [-0.012, 0.092, 0.13, 0.017, 0.1, 0.62, true],
    [-0.022, -0.085, 0.15, 0.019, 0.16, -0.55, false],
    [0.095, 0.075, 0.11, 0.016, -0.55, 0.48, true],
    [-0.088, -0.02, 0.12, 0.017, 0.64, -0.15, false],
  ];
  for (const [x, z, h, r, rz, rx, isGlow] of druse) {
    k.add(cut(crystal(r, h, 6, 0.28)), isGlow ? glowNeedle(h) : litNeedle(h), { x, z, rz, rx, facet: true, glow: isGlow, shine: 0.45 });
  }

  // Glowing violet crystal fissures between the outer host stones.
  for (const [x, z, ry] of [[0.09, 0.08, 0.5], [-0.09, 0.06, -0.8], [0.02, -0.11, 1.4], [-0.04, 0.11, 0.2]] as const) {
    k.add(sweep(smooth([
      { at: [-0.018, 0.036, 0], w: 0.0045, h: 0.0035 },
      { at: [0, 0.05, 0.005], w: 0.0055, h: 0.004 },
      { at: [0.018, 0.038, 0], w: 0.004, h: 0.003 },
    ], 4), { sides: 4, ends: [0.002, 0.002] }), 0xc88aff, { x, z, ry, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("moonstone")!;
export const high = (_banner: number): ModelGeometry => still(buildMoonstone);
