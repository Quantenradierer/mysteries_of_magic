// High-detail gems lode: multi-faceted brilliant-cut ruby, sapphire, emerald, and amber gems set in rock collars, raw crystal shards, and pale matrix rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, rnd, shade, still, stony } from "../places/parts";
import { lathe } from "../shapes";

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

/** 16-sided multi-tiered brilliant-cut gemstone with crisp facet alternation. */
function brilliantGem(k: Kit, x: number, y: number, z: number, r: number, c: number, rz: number, rx = 0.35): void {
  const g = lathe(
    [
      [r * 0.25, 0],
      [r * 0.72, r * 0.56],
      [r * 1.0, r * 0.9],
      [r * 1.0, r * 1.06],
      [r * 0.82, r * 1.24],
      [r * 0.56, r * 1.44],
    ],
    16,
    { ends: ["open", 0] },
  );
  k.add(
    g,
    (px, py, pz) => {
      if (py > r * 1.4) return blend(c, 0xffffff, 0.58);
      const sector = Math.sin(Math.atan2(pz, px) * 8 + (py > r * 1.15 ? 0 : 1.1));
      if (py > r * 1.08) return blend(c, 0xffffff, 0.14 + (sector > 0 ? 0.28 : 0));
      return shade(c, 0.7 + (sector > 0 ? 0.28 : 0));
    },
    { x, y, z, rz, rx, facet: true, crisp: true, shine: 0.34 },
  );
}

function buildGems(k: Kit): void {
  // Central pale matrix rock and surrounding host bed.
  k.add(sculptedBoulder(0.15, 31, 2, 0.2, [1.15, 0.82, 1]), stony(0x8a8379, 0xd4cdbf, 0.15), { y: 0.02 });
  around(4, 0.17, (x, z, _a, i) => {
    const s = 0.055 * (0.78 + rnd(i, 8) * 0.5);
    k.add(sculptedBoulder(s, 140 + i, 2, 0.3, [1.12, 0.92, 1]), stony(shade(0xb7b0a4, 0.72), shade(0xb7b0a4, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 8);
  around(5, 0.19, (x, z, _a, i) => {
    const s = 0.024 * (0.8 + rnd(i + 15, 8) * 0.45);
    k.add(sculptedBoulder(s, 175 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(0x8c857c, 0xcac3b7, s), { x, y: 0.004, z, ry: i * 1.7 });
  }, 8.5);

  // Four main multi-faceted brilliant-cut gems matching the ordinary layout and colours.
  brilliantGem(k, 0, 0.1, 0.02, 0.075, 0xff2f55, 0.1);
  brilliantGem(k, 0.13, 0.03, 0.08, 0.06, 0x2f86ff, -0.5);
  brilliantGem(k, -0.13, 0.03, 0.07, 0.062, 0x28d264, 0.5);
  brilliantGem(k, 0.02, 0.01, 0.17, 0.046, 0xffb428, 0);

  // Natural uncut crystal clusters nestled against the rock sockets.
  const shards: readonly [x: number, y: number, z: number, r: number, h: number, c: number, rz: number, rx: number][] = [
    [0.068, 0.095, -0.028, 0.018, 0.055, 0xff2f55, -0.55, -0.25],
    [-0.072, 0.09, -0.025, 0.018, 0.052, 0x28d264, 0.58, -0.22],
    [0.088, 0.042, 0.115, 0.015, 0.045, 0x2f86ff, -0.42, 0.52],
    [-0.086, 0.04, 0.112, 0.015, 0.045, 0xffb428, 0.45, 0.52],
    [-0.022, 0.085, -0.075, 0.017, 0.052, 0x2f86ff, 0.2, -0.52],
    [0.042, 0.032, 0.125, 0.014, 0.042, 0xff2f55, -0.35, 0.68],
  ];
  for (const [x, y, z, r, h, c, rz, rx] of shards) {
    k.add(cut(crystal(r, h, 6, 0.35)), (_px, py) => blend(shade(c, 0.78), blend(c, 0xffffff, 0.38), py / h), { x, y, z, rz, rx, facet: true, shine: 0.3 });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("gems")!;
export const high = (_banner: number): ModelGeometry => still(buildGems);
