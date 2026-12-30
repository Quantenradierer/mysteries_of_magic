// High-detail coal lode: shiny anthracite coal heap, timbered mine portal with iron brackets and roof planks, mossy rock bank, and coal rubble.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, block, rnd, shade, still, stony, WOOD } from "../places/parts";
import { sweep, type V3 } from "../shapes";

/** Sculpted boulder clipped cleanly at `sunk * r`. */
function sculptedBoulder(r: number, seed: number, detail: number, sunk: number, size: readonly [number, number, number], sharp = 0.92): BufferGeometry {
  const cuts = Array.from({ length: 11 }, (_, i) => {
    const [y, a] = [rnd(i, seed + 5) * 1.45 - 0.38, i * 2.4 + rnd(i, seed + 6)];
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.7 + rnd(i, seed + 7) * 0.22 };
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

function buildCoal(k: Kit): void {
  const coalPaint = (r: number) => (_x: number, py: number, _z: number, n: Vector3): number =>
    blend(0x1f2128, 0x626678, n.y * 0.58 + py / r / 2.8);

  // Main shiny anthracite coal lumps in a heap before the pit mouth.
  const mainLumps: readonly [x: number, y: number, z: number, r: number][] = [
    [0, 0.03, 0.05, 0.1],
    [0.11, 0.02, 0.08, 0.07],
    [-0.11, 0.02, 0.09, 0.075],
    [0.0, 0.115, 0.04, 0.062],
  ];
  for (const [x, y, z, r] of mainLumps) {
    k.add(sculptedBoulder(r, Math.round(x * 100) + 40, 2, 0.5, [1, 1, 1], 1.05), coalPaint(r), { x, y, z, ry: z * 20, shine: 0.68 });
  }

  // Smaller fractured anthracite chunks spilling forward and down the flanks.
  for (const [i, [x, y, z, r]] of ([
    [0.055, 0.015, 0.145, 0.035],
    [-0.058, 0.015, 0.148, 0.036],
    [0.0, 0.012, 0.165, 0.032],
    [0.145, 0.012, 0.115, 0.028],
    [-0.148, 0.012, 0.125, 0.028],
    [0.065, 0.075, 0.088, 0.034],
    [-0.062, 0.072, 0.085, 0.035],
    [0.035, 0.11, 0.055, 0.028],
    [-0.038, 0.105, 0.058, 0.028],
    [0.095, 0.05, 0.122, 0.026],
    [-0.095, 0.048, 0.126, 0.026],
  ] as const).entries()) {
    k.add(sculptedBoulder(r, 200 + i, i < 6 ? 1 : 0, 0.4, [1.1, 0.9, 0.95], 1.08), coalPaint(r), { x, y, z, ry: i * 1.4, shine: 0.72 });
  }

  // Pale host stones framing the coal heap.
  const host = 0xc0b8aa;
  around(2, 0.2, (x, z, _a, i) => {
    const s = 0.048 * (0.78 + rnd(i, 8) * 0.5);
    k.add(sculptedBoulder(s, 160 + i, 1, 0.3, [1.12, 0.92, 1]), stony(shade(host, 0.72), shade(host, 1.18), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 8);

  // Hewn timber portal: two battered oak posts, diagonal knee-braces, mortised lintel, plank roof, and iron straps.
  const timber = (x: number, y: number, z: number, rz: number, w: number, h: number, d: number): void => {
    k.add(sweep([{ at: [0, 0, 0], w, h: d }, { at: [0, h, 0], w: w * 0.94, h: d * 0.94 }], { sides: 4, turn: Math.PI / 4, square: 4, ends: ["open", 0] }), (_px, py) => blend(shade(WOOD, 0.82), shade(WOOD, 1.08), py / h), { x, y, z, rz });
  };
  for (const s of [-1, 1]) {
    timber(s * 0.1, 0, -0.07, s * 0.1, 0.024, 0.25, 0.024);
    // Diagonal knee-brace from post to lintel.
    k.add(sweep([
      { at: [s * 0.088, 0.16, -0.07], w: 0.012, h: 0.014 },
      { at: [s * 0.045, 0.222, -0.07], w: 0.012, h: 0.014 },
    ], { sides: 4, turn: Math.PI / 4, square: 4, ends: ["open", "open"], side: [0, 0, 1] }), shade(WOOD, 0.92));
    // Wrought-iron bracket band and rivet on each post.
    k.add(block(0.039, 0.014, 0.039), 0x4b4e58, { x: s * 0.095, y: 0.18, z: -0.07, rz: s * 0.1, shine: 0.55 });
    k.add(shape.gem(0.005), 0x7a7e8a, { x: s * 0.095, y: 0.187, z: -0.049, shine: 0.7 });
  }

  // Heavy mortised lintel beam and iron corner straps.
  k.add(block(0.28, 0.036, 0.05), (x) => shade(WOOD, 1.15 + Math.sin(x * 75) * 0.06), { y: 0.235, z: -0.07 });
  for (const s of [-1, 1]) {
    k.add(block(0.014, 0.04, 0.054), 0x4b4e58, { x: s * 0.092, y: 0.233, z: -0.07, shine: 0.55 });
    k.add(shape.gem(0.005), 0x7a7e8a, { x: s * 0.092, y: 0.253, z: -0.042, shine: 0.7 });
  }

  // Overhanging four-plank canopy roof with gaps and iron bolt heads.
  for (let i = 0; i < 4; i++) {
    const z = -0.102 + i * 0.019;
    k.add(block(0.312, 0.014, 0.016), shade(WOOD, i % 2 ? 0.92 : 0.82), { y: 0.27, z });
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.095, -0.052]) {
      k.add(shape.gem(0.004), 0x7a7e8a, { x: s * 0.105, y: 0.285, z, shine: 0.7 });
    }
  }

  // Enclosed dark mine tunnel cribbing bridging cleanly from the portal posts into the rock bank.
  k.add(shape.box(0.18, 0.24, 0.01), 0x131116, { y: 0.12, z: -0.115 });
  for (const s of [-1, 1]) {
    k.add(block(0.016, 0.23, 0.064), shade(WOOD, 0.62), { x: s * 0.084, y: 0, z: -0.105 });
  }
  k.add(block(0.19, 0.018, 0.055), shade(WOOD, 0.7), { y: 0.228, z: -0.108 });

  // Mossy stratified rock bank behind and flanking the portal, with back buttress ledges.
  k.add(sculptedBoulder(0.17, 77, 2, 0.2, [1.05, 1.85, 0.62]), stony(0x767066, 0xc4bcae, 0.2, 0x8a9a5c), { y: 0.02, z: -0.175 });
  for (const s of [-1, 1]) {
    k.add(sculptedBoulder(0.082, 88 + s, 1, 0.25, [0.95, 1.35, 0.85]), stony(0x767066, 0xbab2a4, 0.1, 0x8a9a5c), { x: s * 0.145, y: 0.01, z: -0.14, ry: s * 0.4 });
    k.add(sculptedBoulder(0.065, 112 + s, 1, 0.25, [1.0, 1.15, 0.8]), stony(0x726c62, 0xbcb4a6, 0.08, 0x8a9a5c), { x: s * 0.075, y: 0.02, z: -0.215, ry: -s * 0.5 });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("coal")!;
export const high = (_banner: number): ModelGeometry => still(buildCoal);
