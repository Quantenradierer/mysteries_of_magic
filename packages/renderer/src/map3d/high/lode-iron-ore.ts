// High-detail iron ore lode: stratified rust-banded ironstone outcrops, branching bare specular iron veins, chipped rubble, and pale host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, rnd, shade, still, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

/** Sculpted angular ironstone/host boulder clipped cleanly at `sunk * r`. */
function sculptedBoulder(r: number, seed: number, detail: number, sunk: number, size: readonly [number, number, number], sharp = 0.9): BufferGeometry {
  const cuts = Array.from({ length: 11 }, (_, i) => {
    const [y, a] = [rnd(i, seed + 5) * 1.45 - 0.4, i * 2.4 + rnd(i, seed + 6)];
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.69 + rnd(i, seed + 7) * 0.22 };
  });
  const ball = new IcosahedronGeometry(1, detail);
  const pos = ball.getAttribute("position");
  const out: Vector3[] = [];
  for (let t = 0; t < pos.count; t += 3) {
    const tri = [0, 1, 2].map((c) => {
      const p = new Vector3().fromBufferAttribute(pos, t + c);
      const [i, j] = [Math.round(p.x * 40) + Math.round(p.y * 40) * 83, Math.round(p.z * 40) + 200];
      p.multiplyScalar(0.94 + rnd(i + 9000, j + seed * 211) * 0.12);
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

function buildIronOre(k: Kit): void {
  const banded: Paint = (x, y, z, n) => {
    const band = Math.sin((y + x * 0.35) * 64 + Math.cos(z * 18) * 0.4);
    return blend(shade(0x743625, 0.84 + n.y * 0.3), 0xde7440, band * 0.55 + n.y * 0.3 + z * 0.35);
  };

  // Four main rust-banded ironstone masses matching the ordinary silhouette and ground depth.
  const lumps: readonly [x: number, y: number, z: number, r: number, tall: number][] = [
    [0.0, 0.05, -0.02, 0.13, 1.35],
    [0.12, 0.03, 0.06, 0.08, 1.05],
    [-0.12, 0.03, 0.045, 0.092, 1.1],
    [0.015, 0.01, 0.135, 0.066, 0.9],
  ];
  lumps.forEach(([x, y, z, r, tall], i) => {
    k.add(sculptedBoulder(r, 60 + i, 2, 0.6, [1, tall, 0.95], 0.94), banded, { x, y, z, ry: i * 1.7, shine: 0.28 });
  });

  // Secondary ironstone chunks wedged into the crevices.
  for (const [i, [x, y, z, r, tall]] of ([[0.075, 0.02, -0.065, 0.054, 1.0], [-0.075, 0.02, -0.06, 0.056, 1.05], [-0.055, 0.01, 0.115, 0.042, 0.85]] as const).entries()) {
    k.add(sculptedBoulder(r, 120 + i, 1, 0.4, [1.05, tall, 0.95]), banded, { x, y, z, ry: i * 2.1, shine: 0.25 });
  }

  // Exposed bare metallic iron veins hugging the outer rock shell clearly without floating.
  const ironVein = (pts: readonly V3[], w: number, h: number): void => {
    k.add(sweep(smooth(pts.map((at, idx) => ({ at, w: w * (1 - idx * 0.1), h: h * (1 - idx * 0.08) })), 5), { sides: 6, ends: [0.002, 0.002] }), (_x, _y, _z, n) => blend(0x8c96a4, 0xdce4ec, 0.48 + n.y * 0.4), { facet: true, shine: 0.86 });
  };
  ironVein([[0.016, 0.095, 0.068], [0.038, 0.132, 0.064], [0.05, 0.162, 0.042], [0.038, 0.184, 0.012]], 0.011, 0.009);
  ironVein([[-0.078, 0.05, 0.104], [-0.102, 0.072, 0.098], [-0.118, 0.094, 0.076]], 0.01, 0.008);
  ironVein([[-0.028, 0.128, 0.056], [-0.014, 0.164, 0.032], [0.01, 0.188, -0.005]], 0.009, 0.008);
  ironVein([[0.084, 0.058, 0.082], [0.108, 0.078, 0.064], [0.122, 0.092, 0.038]], 0.009, 0.008);

  // Embedded metallic specular iron plates sitting flush along the fracture bands.
  for (const [x, y, z, rz, rx] of [[0.035, 0.132, 0.052, 0.65, -0.25], [-0.098, 0.068, 0.086, -0.52, -0.25], [-0.012, 0.152, 0.028, 0.2, -0.35]] as const) {
    k.add(cut(crystal(0.012, 0.028, 5, 0.4)), 0xc8d0da, { x, y, z, rz, rx, s: [1, 1, 0.55], facet: true, shine: 0.85 });
  }

  // Pale host stones and rust-flecked rubble around the perimeter.
  const host = 0xb8a898;
  around(4, 0.2, (x, z, _a, i) => {
    const s = 0.045 * (0.78 + rnd(i, 6) * 0.5);
    k.add(sculptedBoulder(s, 180 + i, 2, 0.3, [1.14, 0.92, 1]), stony(shade(host, 0.72), shade(host, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 6);
  around(6, 0.215, (x, z, _a, i) => {
    const s = 0.02 * (0.8 + rnd(i + 20, 6) * 0.45);
    k.add(sculptedBoulder(s, 210 + i, 0, 0.32, [1.15, 0.75, 0.9]), stony(shade(host, 0.78), shade(host, 1.22), s), { x, y: 0.004, z, ry: i * 1.4 });
  }, 6.4);
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("iron-ore")!;
export const high = (_banner: number): ModelGeometry => still(buildIronOre);
