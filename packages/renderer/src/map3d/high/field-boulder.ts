// High-detail battlefield boulder crag (limit 2,000): monumental fractured granite mass with frost fissures
// and stepped ledges, shoulder rock buttresses, angular talus scree, moss pockets, lichen, and dual grass tufts.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { boulder, leafage, rnd, stony } from "../places/parts";
import { smooth, sweep, type V3 } from "../shapes";

/** Sculpted craggy granite boulder with planar fracture cuts, sedimentary steps, and frost fissures. */
function craggyRock(
  r: number,
  seed: number,
  detail: number,
  sunk: number,
  size: V3,
  fissures = false,
): BufferGeometry {
  const cuts = Array.from({ length: 14 }, (_, i) => {
    const y = rnd(i, seed + 5) * 1.5 - 0.45;
    const a = i * 2.39996 + rnd(i, seed + 6);
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.66 + rnd(i, seed + 7) * 0.22 };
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

      const strata = Math.sin(p.y * 12 - p.x * 3 + p.z * 2 + seed) * 0.042;
      p.x *= 1 + strata;
      p.z *= 1 + strata;

      if (fissures) {
        const crackA = Math.abs(p.x * 0.55 + p.y * 0.55 - p.z * 0.35 - 0.12);
        if (crackA < 0.13 && p.y > -0.15) p.multiplyScalar(1 - (1 - crackA / 0.13) ** 1.6 * 0.15);
        const crackB = Math.abs(p.x * 0.35 - p.y * 0.6 + p.z * 0.55 + 0.08);
        if (crackB < 0.11 && p.y > 0) p.multiplyScalar(1 - (1 - crackB / 0.11) ** 1.6 * 0.12);
      }
      return p.set(p.x * size[0] * r, Math.max(p.y * size[1], -sunk) * r, p.z * size[2] * r);
    });
    if (tri.some((p) => p.y > -sunk * r + 1e-6)) out.push(...tri);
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
    const n = new Vector3().fromBufferAttribute(normal, i).lerp(sums.get(key(p))!.clone().normalize(), 0.2).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  });
  return g;
}

const stonePaint = (to: number, fissures = false): Paint => {
  const base = stony(0x76726c, 0xbcb6ab, to);
  return (x, y, z, n) => {
    const c = typeof base === "number" ? base : base(x, y, z, n);
    const grain = 0.93 + chance(Math.round((x + 1) * 50), Math.round((y * 2 + z + 1) * 50)) * 0.14;
    if (fissures) {
      const crackA = Math.abs(x * 0.55 + (y - 0.14) * 0.55 - z * 0.35 - 0.03);
      if (crackA < 0.028 && y > 0.08) return tone(c, 0.72 * grain);
    }
    if (y < 0.075 && n.y > 0.55) return tone(between(c, 0x5f8242, 0.44), grain);
    if (y > to * 0.6 && n.y > 0.8 && chance(Math.round(x * 28), Math.round(z * 28)) > 0.62) {
      return tone(between(c, 0xcac29a, 0.38), grain);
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

export const low = (_banner: number): ModelGeometry => propModel("boulder");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Monumental central granite boulder with two frost fissures and stepped strata.
    k.add(craggyRock(0.285, 7, 3, 0.45, [1.08, 1, 0.94], true), stonePaint(0.27, true), { y: 0.14, shine: 0.07 });

    // Flanking shoulder boulders matching low's exact positions and scale.
    k.add(craggyRock(0.16, 18, 2, 0.45, [1, 0.95, 1]), stonePaint(0.16), { x: -0.17, y: 0.065, z: 0.13, shine: 0.07 });
    k.add(craggyRock(0.1, 29, 2, 0.35, [1, 1, 1]), stonePaint(0.1), { x: 0.25, y: 0.035, z: 0.12, shine: 0.07 });
    k.add(craggyRock(0.09, 41, 2, 0.35, [1, 1, 1]), stonePaint(0.09), { x: 0.17, y: 0.03, z: -0.21, shine: 0.07 });

    // Interlocking wedged rock shelf on the back-left flank (inside low's footprint).
    k.add(craggyRock(0.115, 52, 1, 0.4, [1.05, 0.85, 0.95]), stonePaint(0.11), { x: -0.16, y: 0.04, z: -0.11, ry: 0.7, shine: 0.06 });

    // Talus scree stones bedded into the ground around the crag perimeter.
    for (const [x, y, z, r, seed] of [
      [-0.24, 0.015, 0.02, 0.045, 13],
      [-0.08, 0.012, -0.24, 0.042, 24],
      [0.08, 0.012, 0.24, 0.044, 35],
      [-0.17, 0.012, 0.23, 0.038, 46],
      [0.24, 0.012, -0.1, 0.036, 57],
      [0.04, 0.01, -0.25, 0.032, 68],
    ] as const) {
      k.add(boulder(r, seed, 1, { sunk: 0.4, size: [1.1, 0.76, 0.95] }), stonePaint(r * 1.1), { x, y, z, ry: seed * 0.8 });
    }

    // Velvety moss pads in shaded saddles between boulders.
    k.add(leafage(0.055, 7, 2, 61, 0.16), (_x, y) => (y > 0 ? 0x628c42 : 0x43662c), { x: -0.09, y: 0.032, z: 0.2, s: [1.1, 0.42, 0.9] });
    k.add(leafage(0.048, 6, 2, 62, 0.16), (_x, y) => (y > 0 ? 0x5c843e : 0x40622a), { x: 0.21, y: 0.026, z: 0.01, s: [1, 0.42, 0.95] });

    // Dual arching grass tufts at (-0.05, 0.27) and (0.28, -0.04) keeping within low's envelope.
    for (const [gx, gz, seedOff] of [
      [-0.05, 0.275, 0],
      [0.28, -0.04, 2.1],
    ] as const) {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.88 + seedOff;
        const rad = 0.008 + (i % 3) * 0.006;
        const h = 0.062 + (i % 4) * 0.016;
        curvedGrass(
          k,
          gx + Math.cos(a) * rad,
          gz + Math.sin(a) * rad,
          h,
          0.024 + (i % 3) * 0.007,
          a + 0.3,
          0.009,
          i % 2 ? 0x7db052 : 0x679a44,
        );
      }
    }
  });
