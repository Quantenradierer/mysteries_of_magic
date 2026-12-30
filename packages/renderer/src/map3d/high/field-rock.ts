// High-detail battlefield rock outcrop (limit 2,000): chiseled stratified main rock with diagonal fracture cleft
// and stepped slate shelves, overlapping slab buttresses, angular talus scree, sculpted moss cushions, and grass tufts.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { boulder, leafage, rnd, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

/** Stratified fractured stone geometry: multi-plane cuts, tilted sedimentary steps, and a diagonal cleavage cleft. */
function chiseledRock(r: number, seed: number, detail: number, sunk: number, size: V3, cleft = false): BufferGeometry {
  const cuts = Array.from({ length: 14 }, (_, i) => {
    const y = rnd(i, seed + 5) * 1.5 - 0.45;
    const a = i * 2.39996 + rnd(i, seed + 6);
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.65 + rnd(i, seed + 7) * 0.22 };
  });

  const ball = new IcosahedronGeometry(1, detail);
  const position = ball.getAttribute("position");
  const out: Vector3[] = [];
  for (let t = 0; t < position.count; t += 3) {
    const tri = [0, 1, 2].map((c) => {
      const p = new Vector3().fromBufferAttribute(position, t + c);
      const [i, j] = [Math.round(p.x * 40) + Math.round(p.y * 40) * 83, Math.round(p.z * 40) + 200];
      p.multiplyScalar(0.95 + rnd(i + 9000, j + seed * 211) * 0.1);
      for (const { n, d } of cuts) p.addScaledVector(n, -Math.max(0, p.dot(n) - d) * 0.94);

      // Tilted sedimentary bedding steps so flat stone ledges catch crisp highlights.
      const bed = p.y * 2.1 + p.x * 0.45 - p.z * 0.3;
      const step = Math.sin(bed * 6.5 + seed) * 0.045;
      p.x *= 1 + step;
      p.z *= 1 + step;

      // Diagonal fracture cleft across the upper outcrop.
      if (cleft) {
        const crackDist = Math.abs(p.x * 0.62 - p.y * 0.48 + p.z * 0.45 - 0.06);
        if (crackDist < 0.14 && p.y > -0.1) {
          const pinch = (1 - crackDist / 0.14) ** 1.6 * 0.16;
          p.multiplyScalar(1 - pinch);
        }
      }
      return p.set(p.x * size[0] * r, Math.max(p.y * size[1], -sunk) * r, p.z * size[2] * r);
    });
    if (tri.some((p) => p.y > -sunk * r + 1e-6)) out.push(...tri);
  }
  ball.dispose();

  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out.flatMap((p) => [p.x, p.y, p.z])), 3));
  g.computeVertexNormals();

  // Keep crisp rock planes (only gentle edge wear so facets read clearly).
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
    const n = new Vector3().fromBufferAttribute(normal, i).lerp(sums.get(key(p))!.clone().normalize(), 0.22).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  });
  return g;
}

const stonePaint = (to: number, cleft = false): Paint => {
  const base = stony(0x76726c, 0xbbb5aa, to);
  return (x, y, z, n) => {
    const c = typeof base === "number" ? base : base(x, y, z, n);
    const grain = 0.93 + chance(Math.round((x + 1) * 55), Math.round((y * 2 + z + 1) * 55)) * 0.14;
    if (cleft) {
      const crack = Math.abs(x * 0.62 - y * 0.48 + z * 0.45 - 0.01);
      if (crack < 0.022 && y > 0.04) return tone(c, 0.72 * grain);
    }
    if (y < 0.055 && n.y > 0.55) return tone(between(c, 0x608242, 0.45), grain);
    if (y > to * 0.55 && n.y > 0.8 && chance(Math.round(x * 32), Math.round(z * 32)) > 0.6) {
      return tone(between(c, 0xc9c298, 0.4), grain);
    }
    return tone(c, grain);
  };
};

function curvedGrass(k: Kit, x: number, z: number, height: number, lean: number, way: number, width: number, col: number): void {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  k.add(
    sweep(
      smooth([
        { at: [x, -0.005, z], w: width, h: width * 0.45 },
        { at: [x + c * lean * 0.4, height * 0.55, z + s * lean * 0.4], w: width * 0.85, h: width * 0.38 },
        { at: [x + c * lean * 0.85, height * 0.9, z + s * lean * 0.85], w: width * 0.4, h: width * 0.2 },
      ], 3),
      { sides: 3, ends: ["open", height * 0.18], side: [-s, 0, c] },
    ),
    col,
  );
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("rock");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Main chiseled outcrop rock with diagonal cleavage cleft and strata shelves.
    k.add(chiseledRock(0.18, 3, 3, 0.35, [1.1, 0.9, 0.92], true), stonePaint(0.17, true), { x: -0.03, y: 0.05, shine: 0.07 });

    // Interlocking angular slate buttresses emerging from the outcrop flanks (keeping within low's envelope).
    k.add(chiseledRock(0.105, 11, 2, 0.4, [1.1, 0.72, 0.85]), stonePaint(0.1), { x: 0.08, y: 0.035, z: 0.075, ry: 0.5, shine: 0.07 });
    k.add(chiseledRock(0.095, 19, 2, 0.4, [0.9, 0.85, 1.05]), stonePaint(0.1), { x: -0.1, y: 0.03, z: -0.06, ry: -0.6, shine: 0.07 });

    // Flanking medium rocks matching low's two side stones.
    k.add(chiseledRock(0.095, 14, 2, 0.35, [1, 0.9, 1.1]), stonePaint(0.1), { x: 0.17, y: 0.03, z: 0.08, shine: 0.07 });
    k.add(chiseledRock(0.075, 25, 2, 0.35, [1, 1, 1]), stonePaint(0.08), { x: 0.06, y: 0.02, z: -0.16, shine: 0.07 });

    // Scattered talus scree and angular pebbles nestled round the base.
    for (const [x, y, z, r, seed] of [
      [-0.145, 0.014, -0.06, 0.04, 31],
      [-0.105, 0.012, -0.14, 0.036, 42],
      [0.11, 0.01, 0.14, 0.036, 53],
      [-0.04, 0.012, 0.155, 0.038, 64],
      [0.15, 0.01, -0.08, 0.032, 75],
      [0.19, 0.008, 0.01, 0.026, 86],
      [-0.09, 0.01, 0.145, 0.03, 97],
    ] as const) {
      k.add(boulder(r, seed, 1, { sunk: 0.4, size: [1.1, 0.75, 0.95] }), stonePaint(r * 1.1), { x, y, z, ry: seed * 0.7 });
    }

    // Velvety moss cushions tucked into rock-base hollows.
    k.add(leafage(0.045, 7, 2, 41, 0.16), (_x, y) => (y > 0 ? 0x628c42 : 0x43662c), { x: 0.075, y: 0.025, z: 0.11, s: [1.1, 0.45, 0.85] });
    k.add(leafage(0.04, 6, 2, 42, 0.16), (_x, y) => (y > 0 ? 0x5c843e : 0x40622a), { x: -0.135, y: 0.02, z: 0.04, s: [1, 0.42, 0.9] });

    // Arching grass tuft clear of the rock face at (-0.175, 0.115) plus small crevice blades.
    for (let i = 0; i < 9; i++) {
      const a = i * 0.72 + 0.3;
      const rad = 0.01 + (i % 3) * 0.007;
      const h = 0.06 + (i % 4) * 0.018;
      curvedGrass(
        k,
        -0.178 + Math.cos(a) * rad,
        0.118 + Math.sin(a) * rad,
        h,
        0.022 + (i % 3) * 0.007,
        a + 0.4,
        0.009,
        i % 2 ? 0x7db052 : 0x679a44,
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.3 - 0.3;
      curvedGrass(k, 0.13 + Math.cos(a) * 0.012, -0.02 + Math.sin(a) * 0.012, 0.055 + (i % 2) * 0.015, 0.032, a, 0.008, 0x679a44);
    }
  });
