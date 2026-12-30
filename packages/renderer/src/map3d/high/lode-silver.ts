// High-detail silver lode: fanned native silver blades with split dendritic tips, silver veins in slate host rock, and glints.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, rnd, shade, still, stony } from "../places/parts";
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

function buildSilver(k: Kit): void {
  const rock = 0x8b8f98;
  // Slate host-rock bed + central rock core from which the silver branches spring.
  k.add(sculptedBoulder(0.11, 303, 1, 0.14, [1.25, 0.42, 0.88]), stony(shade(rock, 0.68), shade(rock, 1.15), 0.1), { y: 0.008 });
  around(4, 0.16, (x, z, _a, i) => {
    const s = 0.076 * (0.78 + rnd(i, 3) * 0.5);
    k.add(sculptedBoulder(s, 60 + i, 2, 0.3, [1.14, 0.92, 1]), stony(shade(rock, 0.68), shade(rock, 1.2), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 3);
  around(4, 0.185, (x, z, _a, i) => {
    const s = 0.025 * (0.8 + rnd(i + 12, 3) * 0.45);
    k.add(sculptedBoulder(s, 95 + i, 0, 0.3, [1.25, 0.72, 0.95]), stony(shade(rock, 0.76), shade(rock, 1.22), s), { x, y: 0.004, z, ry: i * 1.9 });
  }, 3.6);

  const silverPaint = (_x: number, y: number): number => blend(0x8893a4, 0xffffff, y / 0.22);

  // Eight fanned native silver blades with ribbed profiles and branching dendritic tips.
  for (let i = 0; i < 8; i++) {
    const t = i / 7 - 0.5;
    const h = 0.3 - Math.abs(t) * 0.2 + (i % 2) * 0.035;
    const z = i % 2 ? 0.035 : -0.025;
    const out = t * 0.42;
    const lean = (i % 2 ? 0.05 : -0.05) * (1 - Math.abs(t));

    const spine = smooth([
      { at: [t * 0.16, -0.01, z * 0.6], w: 0.032, h: 0.018 },
      { at: [t * 0.2, h * 0.36, z * 0.88], w: 0.039, h: 0.019 },
      { at: [t * 0.26 + (out - t * 0.22) * 0.35, h * 0.68, z + lean * 0.45], w: 0.028, h: 0.013 },
      { at: [out, h, z + lean], w: 0.009, h: 0.0055 },
    ], 7);
    k.add(sweep(spine, { sides: 7, ends: ["open", 0.022] }), silverPaint, { shine: 0.88 });

    // Split dendritic fork on the taller blades.
    if (i > 0 && i < 7) {
      const forkDir = i % 2 ? 1 : -1;
      const midX = t * 0.24 + (out - t * 0.22) * 0.25;
      const midY = h * 0.62;
      const midZ = z + lean * 0.35;
      const spur = smooth([
        { at: [midX, midY, midZ], w: 0.015, h: 0.009 },
        { at: [midX + forkDir * 0.032 + t * 0.04, midY + 0.048, midZ + forkDir * 0.016], w: 0.011, h: 0.0065 },
        { at: [midX + forkDir * 0.055 + t * 0.06, midY + 0.088, midZ + forkDir * 0.026], w: 0.0045, h: 0.0035 },
      ], 4);
      k.add(sweep(spur, { sides: 5, ends: ["open", 0.012] }), silverPaint, { shine: 0.88 });
    }
  }

  // Native silver wire veins snaking over the host rocks.
  for (const [x, z, ry] of [[0.12, 0.06, 0.5], [-0.13, 0.04, -0.7], [0.04, -0.12, 1.9], [-0.07, -0.1, -2.2]] as const) {
    k.add(sweep(smooth([
      { at: [0, 0.018, -0.02], w: 0.007, h: 0.004 },
      { at: [0.012, 0.038, 0.006], w: 0.008, h: 0.0045 },
      { at: [0.028, 0.022, 0.028], w: 0.004, h: 0.003 },
    ], 4), { sides: 5, ends: [0.002, 0.004] }), silverPaint, { x, z, ry, shine: 0.85 });
  }

  for (const [x, y, z] of [[0.045, 0.275, 0.052], [-0.1, 0.205, 0.052], [-0.015, 0.315, -0.025], [0.12, 0.165, -0.015]] as const) {
    k.add(shape.gem(0.01), 0xffffff, { x, y, z, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("silver")!;
export const high = (_banner: number): ModelGeometry => still(buildSilver);
