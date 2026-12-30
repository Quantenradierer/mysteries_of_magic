// High-detail generic mineral lode: sculpted metallic ore outcrop with cleavage facets, satellite ore chunks, specular silver veins, and pale host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, rnd, shade, still, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

/** Sculpted boulder clipped cleanly at `sunk * r`. */
function sculptedBoulder(r: number, seed: number, detail: number, sunk: number, size: readonly [number, number, number], sharp = 0.92): BufferGeometry {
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
      for (const { n, d } of cuts) p.addScaledVector(n, -Math.max(0, p.dot(n) - d) * sharp);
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
    const n = new Vector3().fromBufferAttribute(normal, i).lerp(sums.get(key(p))!.clone().normalize(), 0.4).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  });
  return g;
}

function buildMineral(k: Kit): void {
  const host = 0xa9a49b;
  // Five pale host stones + smaller outer pebbles matching the ordinary footprint.
  around(5, 0.13, (x, z, _a, i) => {
    const s = 0.08 * (0.78 + rnd(i, 11) * 0.5);
    k.add(sculptedBoulder(s, 220 + i, 2, 0.3, [1.12, 0.92, 1]), stony(shade(host, 0.72), shade(host, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 11);
  around(5, 0.175, (x, z, _a, i) => {
    const s = 0.025 * (0.8 + rnd(i + 15, 11) * 0.45);
    k.add(sculptedBoulder(s, 260 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(shade(host, 0.78), shade(host, 1.24), s), { x, y: 0.004, z, ry: i * 1.7 });
  }, 11.5);

  const orePaint = (yOff: number) => (_x: number, y: number, _z: number, n: Vector3): number =>
    blend(0x7c899e, 0xeef4fb, 0.36 + n.y * 0.42 + y + yOff);

  // Main high-detail silvery-slate metallic ore mass.
  k.add(sculptedBoulder(0.11, 12, 2, 0.8, [1.04, 1.0, 1], 0.96), orePaint(0), { y: 0.08, shine: 0.62 });

  // Secondary ore chunks wedged tightly into the base and flanks.
  for (const [i, [x, y, z, r]] of ([
    [0.072, 0.035, 0.068, 0.05],
    [-0.075, 0.032, 0.058, 0.052],
    [-0.02, 0.03, -0.082, 0.048],
    [0.068, 0.04, -0.055, 0.044],
    [0.01, 0.028, 0.086, 0.044],
  ] as const).entries()) {
    k.add(sculptedBoulder(r, 42 + i, 1, 0.55, [1.05, 0.95, 0.95], 0.98), orePaint(0.03), { x, y, z, ry: i * 1.8, shine: 0.62 });
  }

  // Bright metallic ore veins and faceted crystal plates embedded flush into the upper ore mass.
  const vein = (pts: readonly V3[], w: number): void => {
    k.add(sweep(smooth(pts.map((at, idx) => ({ at, w: w * (1 - idx * 0.12) })), 5), { sides: 5, ends: [0.002, 0.002] }), 0xf2f7fc, { shine: 0.85 });
  };
  vein([[-0.03, 0.122, 0.058], [0, 0.146, 0.04], [0.038, 0.138, 0.008]], 0.008);
  vein([[0.02, 0.092, 0.075], [0.056, 0.108, 0.052], [0.07, 0.082, 0.018]], 0.007);
  vein([[-0.062, 0.082, 0.048], [-0.048, 0.118, 0.012], [-0.02, 0.142, -0.02]], 0.007);

  for (const [x, y, z, rz, rx] of [[0.026, 0.124, 0.034, -0.45, 0.25], [-0.034, 0.116, 0.026, 0.55, 0.28], [0.004, 0.136, -0.01, 0.1, -0.3]] as const) {
    k.add(cut(crystal(0.014, 0.032, 5, 0.45)), 0xe2ebf6, { x, y, z, rz, rx, facet: true, shine: 0.82 });
  }

  for (const [x, y, z] of [[0.008, 0.158, 0.024], [-0.042, 0.118, 0.038], [0.06, 0.098, 0.042]] as const) {
    k.add(shape.gem(0.007), 0xffffff, { x, y, z, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("mineral")!;
export const high = (_banner: number): ModelGeometry => still(buildMineral);
