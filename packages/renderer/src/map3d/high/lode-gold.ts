// High-detail gold lode: sculpted molten-lobed gold nuggets in a heap, crevice nuggets, golden veins, and stratified quartz-veined host rocks.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, rnd, shade, still, stony, TAU } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

const HALF = Math.PI / 2;

/** Open-bottomed sculpted nugget dome: rich upper/side lobes without hidden underside triangles. */
function nuggetDome(r: number, sides: number, rows: number, seed: number, minEl = -0.35): BufferGeometry {
  const points: number[] = [];
  const index: number[] = [];
  const lobe = (el: number, a: number): number => {
    const fade = Math.max(0, Math.cos(el));
    const wave = Math.sin(a * 3 + seed) * 0.08 + Math.cos(a * 2 - el * 2.5 + seed * 1.7) * 0.065 + Math.sin(el * 4 + a + seed * 0.6) * 0.035;
    const fine = (rnd(Math.round((a / TAU) * sides) + Math.round(el * 10) * 19, seed) - 0.5) * 0.025;
    return 1 + (wave + fine) * fade;
  };
  for (let j = 0; j < rows; j++) {
    const el = minEl + (j / rows) * (HALF - minEl);
    for (let i = 0; i < sides; i++) {
      const a = ((i + (j % 2) * 0.5) / sides) * TAU;
      const k = lobe(el, a);
      const c = Math.cos(el);
      points.push(Math.cos(a) * c * r * k, Math.sin(el) * r * k, Math.sin(a) * c * r * k);
    }
  }
  points.push(0, r * 1.03, 0);
  const top = points.length / 3 - 1;
  const at = (j: number, i: number): number => j * sides + (i % sides);
  for (let i = 0; i < sides; i++) {
    index.push(top, at(rows - 1, i + 1), at(rows - 1, i));
    for (let j = 1; j < rows; j++) {
      const [a, b, c, d] = [at(j - 1, i), at(j - 1, i + 1), at(j, i), at(j, i + 1)];
      if (j % 2) index.push(a, c, b, b, c, d);
      else index.push(a, c, d, a, d, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Higher-detail worn host-rock outcrop clipped cleanly at `sunk * r` so no underground faces waste triangles. */
function sculptedBoulder(r: number, seed: number, detail: number, sunk: number, size: V3): BufferGeometry {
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

function buildGold(k: Kit): void {
  const rockColour = 0xa89c8c;
  // Five detailed host rocks matching the ordinary bed's footprint and ground depth (-0.015).
  around(5, 0.155, (x, z, _a, i) => {
    const s = 0.074 * (0.78 + rnd(i, 2) * 0.5);
    k.add(sculptedBoulder(s, 40 + i, 2, 0.3, [1.14, 0.92, 1]), stony(shade(rockColour, 0.68), shade(rockColour, 1.2), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 2);

  // Small angular pebbles and quartz chips tucked around the outer crevices.
  around(5, 0.18, (x, z, _a, i) => {
    const s = 0.025 * (0.8 + rnd(i + 15, 2) * 0.45);
    k.add(sculptedBoulder(s, 80 + i, 0, 0.32, [1.2, 0.82, 0.95]), stony(shade(rockColour, 0.78), shade(rockColour, 1.26), s), { x, y: 0.004, z, ry: i * 1.6 });
  }, 2.6);

  // Quartz matrix clusters and bright exposed gold veins threading across the upper faces of the host rocks.
  for (const [x, y, z, ry, rx] of [[0.135, 0.032, -0.078, 0.5, 0.25], [-0.135, 0.03, -0.062, -0.7, 0.28], [0.095, 0.028, 0.135, 0.25, 0.35]] as const) {
    k.group({ x, y, z, ry, rx }, () => {
      k.add(crystal(0.014, 0.042, 5, 0.42), (_px, py) => blend(0xdcd5cb, 0xf7f3eb, py / 0.042), { facet: true, shine: 0.25 });
      k.add(crystal(0.009, 0.028, 5, 0.45), 0xf0eadf, { x: 0.012, z: 0.004, rz: -0.45, facet: true, shine: 0.25 });
    });
  }
  for (const [x, z, ry] of [[0.14, 0.06, 0.4], [-0.14, 0.04, -0.6], [0.02, -0.14, 1.4], [-0.08, 0.14, 0.8]] as const) {
    k.add(sweep(smooth([{ at: [-0.022, 0.046, -0.005], w: 0.0045, h: 0.003 }, { at: [0, 0.06, 0.006], w: 0.0065, h: 0.004 }, { at: [0.022, 0.048, 0.002], w: 0.004, h: 0.003 }], 5), { sides: 5, ends: [0.002, 0.002] }), (_px, py) => blend(0xd48518, 0xffe47a, py / 0.065), { x, z, ry, shine: 0.78 });
  }

  const goldPaint = (r: number): Paint => (_x, py, _z, n) => blend(0xbc680c, 0xffea8a, 0.36 + py / r / 1.7 + n.y * 0.26);

  // Six primary sculpted nuggets matching the ordinary heap's exact silhouette.
  const mainNuggets: readonly [x: number, y: number, z: number, r: number, sides: number, rows: number, minEl: number][] = [
    [0, 0.085, -0.01, 0.1, 18, 5, -0.52],
    [0.095, 0.05, 0.065, 0.064, 12, 4, -0.35],
    [-0.095, 0.05, 0.06, 0.068, 12, 4, -0.35],
    [0.035, 0.178, -0.015, 0.058, 12, 4, -0.26],
    [-0.045, 0.165, 0.01, 0.038, 11, 4, -0.26],
    [0, 0.045, 0.135, 0.05, 12, 4, -0.32],
  ];
  mainNuggets.forEach(([x, y, z, r, sides, rows, minEl], i) => {
    k.add(nuggetDome(r, sides, rows, 90 + i, minEl), goldPaint(r), { x, y, z, ry: x * 20 + i * 0.7, s: [1.1, 0.88, 1], shine: 0.75 });
  });

  // Secondary nuggets nestled smoothly in the crevices and spilling across the front stones.
  const crevices: readonly [x: number, y: number, z: number, r: number][] = [
    [0.054, 0.118, 0.022, 0.032],
    [-0.056, 0.11, 0.028, 0.033],
    [0.012, 0.098, 0.072, 0.034],
    [-0.048, 0.036, 0.106, 0.027],
    [0.068, 0.03, 0.112, 0.024],
  ];
  crevices.forEach(([x, y, z, r], i) => {
    k.add(nuggetDome(r, 9, 3, 120 + i, -0.22), goldPaint(r), { x, y, z, ry: i * 1.3, s: [1.24, 0.74, 1.08], shine: 0.78 });
  });

  // Bright golden sparkles on the highest crowns.
  for (const [x, y, z] of [[0.05, 0.205, 0.032], [-0.045, 0.122, 0.062], [0.095, 0.09, 0.085], [-0.01, 0.072, 0.155]] as const) {
    k.add(shape.gem(0.01), 0xfffbe0, { x, y, z, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("gold")!;
export const high = (_banner: number): ModelGeometry => still(buildGold);
