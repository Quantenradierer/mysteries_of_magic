// High-detail starquartz lode: bevelled stepped double-pyramid teal crystals balanced on flanking crystals, crystal veins, and teal-grey host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { featureModel } from "../places";
import { around, blend, faces, gleam, rnd, shade, still, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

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

/** Crisp 4-sided bevelled double-pyramid octahedron with chamfered edge ribs, stepped face terraces, and bright girdle bevel. */
function starquartzBipyramid(r: number): BufferGeometry {
  const e = r * 0.07;
  const hTop = r * 1.15;
  const hBot = -r * 1.05;
  const band = r * 0.05;
  // Counter-clockwise 8-point chamfered square (seen from +y): preserves sharp 4-point diamond silhouette with outward normals.
  const rim: V3[] = [
    [r, 0, e],
    [r, 0, -e],
    [e, 0, -r],
    [-e, 0, -r],
    [-r, 0, -e],
    [-r, 0, e],
    [-e, 0, r],
    [e, 0, r],
  ];
  const upper: V3[] = rim.map(([x, , z]) => [x * 0.96, band, z * 0.96]);
  const lower: V3[] = rim.map(([x, , z]) => [x * 0.96, -band, z * 0.96]);
  const step: V3[] = rim.map(([x, , z]) => [x * 0.56, hTop * 0.44, z * 0.56]);
  const crown: V3[] = rim.map(([x, , z]) => [x * 0.24, hTop * 0.78, z * 0.24]);
  const keel: V3[] = rim.map(([x, , z]) => [x * 0.38, hBot * 0.62, z * 0.38]);
  const all: V3[][] = [];
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    all.push(
      [upper[i]!, upper[j]!, step[j]!, step[i]!],
      [step[i]!, step[j]!, crown[j]!, crown[i]!],
      [crown[i]!, crown[j]!, [0, hTop, 0]],
      [upper[j]!, upper[i]!, lower[i]!, lower[j]!],
      [lower[j]!, lower[i]!, keel[i]!, keel[j]!],
      [keel[j]!, keel[i]!, [0, hBot, 0]],
    );
  }
  return faces(all);
}

function buildStarquartz(k: Kit): void {
  const rock = 0x93a5a2;
  // Teal-grey host rock bed + small outer gravel chips.
  around(5, 0.15, (x, z, _a, i) => {
    const s = 0.07 * (0.78 + rnd(i, 10) * 0.5);
    k.add(sculptedBoulder(s, 200 + i, 2, 0.3, [1.12, 0.92, 1]), stony(shade(rock, 0.7), shade(rock, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 10);
  around(5, 0.18, (x, z, _a, i) => {
    const s = 0.022 * (0.8 + rnd(i + 15, 10) * 0.45);
    k.add(sculptedBoulder(s, 240 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(shade(rock, 0.78), shade(rock, 1.24), s), { x, y: 0.004, z, ry: i * 1.6 });
  }, 10.5);

  const bipyramid = (x: number, y: number, z: number, r: number, isGlow: boolean, rz: number, rx = 0): void => {
    const paint: Paint = (_px, py) => (py > r * 0.38 ? 0xc8fff4 : py > 0.001 ? 0x5ae6d2 : 0x169c8a);
    k.add(starquartzBipyramid(r), isGlow ? gleam(paint, 0.36) : paint, { x, y, z, rz, rx, ry: x * 9, facet: true, crisp: true, glow: isGlow, shine: 0.12 });
  };

  // Four main balanced double pyramids matching ordinary positions, radii, and glow split.
  bipyramid(0, 0.25, 0, 0.115, true, 0.12);
  bipyramid(0.11, 0.08, 0.05, 0.09, false, -0.3);
  bipyramid(-0.1, 0.08, 0.04, 0.095, false, 0.3);
  bipyramid(0.01, 0.06, 0.14, 0.066, true, 0);

  // Satellite smaller starquartz octahedra tucked around the base.
  bipyramid(0.05, 0.06, -0.09, 0.048, false, -0.25, -0.2);
  bipyramid(-0.06, 0.06, -0.085, 0.05, true, 0.28, -0.25);
  bipyramid(0.155, 0.04, -0.03, 0.038, false, -0.45, 0.1);
  bipyramid(-0.15, 0.04, -0.025, 0.04, false, 0.45, 0.12);

  // Glowing turquoise veins bridging the stones beneath the balanced crystal.
  for (const [x, z, ry] of [[0, -0.04, 0.2], [0.07, 0.02, -0.9], [-0.07, 0.02, 0.9]] as const) {
    k.add(sweep(smooth([
      { at: [-0.022, 0.025, 0], w: 0.0045, h: 0.0035 },
      { at: [0, 0.04, 0.004], w: 0.006, h: 0.0045 },
      { at: [0.022, 0.025, 0], w: 0.004, h: 0.003 },
    ], 4), { sides: 4, ends: [0.002, 0.002] }), 0x6efce6, { x, z, ry, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("starquartz")!;
export const high = (_banner: number): ModelGeometry => still(buildStarquartz);
