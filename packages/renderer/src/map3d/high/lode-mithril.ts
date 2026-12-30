// High-detail mithril lode: stepped faceted blue-white mithril crystal blades, basal crystal shards, glowing core blades, and cool slate host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, gleam, rnd, shade, still, stony } from "../places/parts";
import { smooth, sweep } from "../shapes";

/** Host-rock boulder clipped cleanly at `sunk * r` with worn edges and no buried underside triangles. */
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

/** Crisp faceted hexagonal mithril crystal blade with stepped growth shoulder and sharp pyramidal termination. */
function mithrilBlade(r: number, h: number): BufferGeometry {
  return cut(sweep([
    { at: [0, -0.01, 0], w: r * 0.84 },
    { at: [0, h * 0.28, 0], w: r * 1.02 },
    { at: [0, h * 0.33, 0], w: r * 0.9 },
    { at: [0, h * 0.62, 0], w: r * 0.95 },
  ], { sides: 6, ends: ["open", h * 0.38] }));
}

function buildMithril(k: Kit): void {
  const rock = 0x9aa3ad;
  // Cool grey-blue host-rock bed + central rock collar.
  k.add(sculptedBoulder(0.115, 404, 1, 0.14, [1.1, 0.45, 0.95]), stony(shade(rock, 0.7), shade(rock, 1.15), 0.11), { y: 0.008 });
  around(5, 0.14, (x, z, _a, i) => {
    const s = 0.075 * (0.78 + rnd(i, 4) * 0.5);
    k.add(sculptedBoulder(s, 80 + i, 2, 0.3, [1.12, 0.92, 1]), stony(shade(rock, 0.7), shade(rock, 1.2), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 4);
  around(5, 0.175, (x, z, _a, i) => {
    const s = 0.024 * (0.8 + rnd(i + 10, 4) * 0.45);
    k.add(sculptedBoulder(s, 110 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(shade(rock, 0.78), shade(rock, 1.24), s), { x, y: 0.004, z, ry: i * 1.8 });
  }, 4.5);

  const litBlade = (h: number): Paint => (_x, y) => blend(0x2d8eff, 0xe8f9ff, y / (h * 0.88));
  const glowBlade = (h: number): Paint => gleam((_x, y) => blend(0x4fb0ff, 0xe8faff, y / (h * 0.88)), 0.34);

  // Primary blades matching the ordinary silhouette and lighting split.
  const blades: readonly [x: number, z: number, h: number, r: number, rz: number, rx: number, glow: boolean][] = [
    [0, 0, 0.44, 0.056, 0.1, 0, false],
    [0.09, 0.05, 0.27, 0.042, -0.5, 0.2, true],
    [-0.1, 0.03, 0.31, 0.044, 0.5, 0.15, false],
  ];
  for (const [x, z, h, r, rz, rx, isGlow] of blades) {
    k.add(mithrilBlade(r, h), isGlow ? glowBlade(h) : litBlade(h), { x, z, rz, rx, s: [1, 1, 0.6], facet: true, shine: 0.16, glow: isGlow });
  }

  // Front glowing blade + sharp basal crystal splinters clustered around the main spire.
  k.add(mithrilBlade(0.023, 0.2), glowBlade(0.2), { x: 0.02, z: 0.09, rx: 0.35, facet: true, glow: true });
  const shards: readonly [x: number, z: number, h: number, r: number, rz: number, rx: number, ry: number, glow: boolean][] = [
    [-0.042, 0.045, 0.17, 0.022, 0.32, 0.24, 0.2, true],
    [0.048, -0.028, 0.21, 0.024, -0.28, -0.18, -0.3, false],
    [-0.055, -0.04, 0.18, 0.022, 0.38, -0.25, 0.4, false],
    [0.058, 0.068, 0.14, 0.018, -0.45, 0.32, 0.1, false],
    [-0.075, 0.065, 0.15, 0.019, 0.62, 0.28, -0.2, true],
    [0.005, -0.055, 0.19, 0.022, 0.08, -0.34, 0.5, false],
    [0.115, 0.01, 0.13, 0.017, -0.68, 0.08, 0.2, false],
    [-0.12, -0.005, 0.14, 0.018, 0.72, 0.05, -0.3, false],
    [0.032, 0.062, 0.12, 0.015, -0.18, 0.42, 0.25, true],
    [-0.025, 0.072, 0.11, 0.014, 0.22, 0.46, -0.2, false],
    [0.082, -0.052, 0.14, 0.017, -0.42, -0.32, 0.1, true],
    [-0.088, -0.055, 0.13, 0.016, 0.46, -0.3, -0.15, false],
  ];
  for (const [x, z, h, r, rz, rx, ry, isGlow] of shards) {
    k.add(cut(crystal(r, h, 5, 0.42)), isGlow ? glowBlade(h) : litBlade(h), { x, z, rz, rx, ry, s: [1, 1, 0.65], facet: true, shine: 0.15, glow: isGlow });
  }

  // Glowing mithril seams cracked visibly along the upper crests of the host rocks.
  for (const [x, z, ry] of [[0.11, 0.09, 0.5], [-0.11, 0.08, -0.6], [0.02, -0.13, 1.5], [0.13, -0.05, 0.9]] as const) {
    k.add(sweep(smooth([
      { at: [-0.022, 0.044, -0.005], w: 0.0045, h: 0.0035 },
      { at: [0, 0.062, 0.004], w: 0.006, h: 0.0045 },
      { at: [0.022, 0.045, 0], w: 0.004, h: 0.003 },
    ], 4), { sides: 4, ends: [0.002, 0.002] }), 0x8fe0ff, { x, z, ry, glow: true });
  }

  // Crisp glints sitting directly on the blade bevels.
  for (const [x, y, z] of [[-0.022, 0.27, 0.024], [0.118, 0.145, 0.068], [-0.118, 0.185, 0.045]] as const) {
    k.add(shape.gem(0.008), 0xffffff, { x, y, z, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("mithril")!;
export const high = (_banner: number): ModelGeometry => still(buildMithril);
