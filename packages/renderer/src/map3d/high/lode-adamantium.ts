// High-detail adamantium lode: chamfered hexagonal metallic black-green columns, stepped basaltic clusters, glowing emerald crystal clusters, and pale host rock.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry } from "../kit";
import { featureModel } from "../places";
import { around, blend, crystal, cut, gleam, rnd, shade, still, stony } from "../places/parts";
import { lathe, smooth, sweep } from "../shapes";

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

/** 12-sided chamfered hexagonal column with stepped cleavage collar and bevelled jade-tinted crown. */
function hexColumn(k: Kit, x: number, z: number, r: number, h: number, ry: number, detail = true): void {
  const profile: readonly [number, number][] = detail
    ? [
        [r * 1.03, -0.005],
        [r * 0.98, h * 0.42],
        [r * 1.02, h * 0.46],
        [r * 0.96, h * 0.5],
        [r * 0.95, h - 0.018],
        [r * 0.74, h],
        [r * 0.48, h - 0.005],
      ]
    : [
        [r, -0.005],
        [r * 0.95, h - 0.014],
        [r * 0.74, h],
      ];
  const g = lathe(profile, detail ? 12 : 6, { ends: ["open", 0] });
  if (detail) {
    // Pinch every second pair of vertices slightly inward to give crisp bevelled hex corners rather than a cylinder.
    const pos = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [px, pz] = [pos.getX(i), pos.getZ(i)];
      const angle = Math.atan2(pz, px);
      const hexMod = 0.93 + 0.07 * Math.cos(angle * 6);
      pos.setX(i, px * hexMod);
      pos.setZ(i, pz * hexMod);
    }
    g.computeVertexNormals();
  }
  k.add(g, (_x, y) => {
    if (y > h - 0.02) return 0x86c4ae;
    if (detail && y > h * 0.42 && y < h * 0.49) return 0x4b7d6e;
    return blend(0x1b342e, 0x427566, y / h);
  }, { x, z, ry, facet: true, shine: 0.85 });
}

function buildAdamantium(k: Kit): void {
  const rock = 0xb4b0a6;
  // Pale limestone host-rock bed + angular stone splinters.
  around(5, 0.175, (x, z, _a, i) => {
    const s = 0.06 * (0.78 + rnd(i, 5) * 0.5);
    k.add(sculptedBoulder(s, 100 + i, 2, 0.3, [1.14, 0.92, 1]), stony(shade(rock, 0.7), shade(rock, 1.2), s), { x, y: 0.012, z, ry: i * 2.3 });
  }, 5);
  around(5, 0.2, (x, z, _a, i) => {
    const s = 0.022 * (0.8 + rnd(i + 15, 5) * 0.45);
    k.add(sculptedBoulder(s, 140 + i, 0, 0.3, [1.2, 0.75, 0.9]), stony(shade(rock, 0.78), shade(rock, 1.24), s), { x, y: 0.004, z, ry: i * 1.6 });
  }, 5.6);

  // Four main hexagonal black-green columns matching ordinary positions & heights.
  for (const [x, z, h] of [[0, -0.03, 0.25], [0.1, 0.03, 0.16], [-0.1, 0.01, 0.19], [0.02, 0.09, 0.11]] as const) {
    hexColumn(k, x, z, 0.07, h, x * 3, true);
  }

  // Secondary stepped hex columns clustering tightly around the main pillars.
  for (const [x, z, r, h] of [
    [0.068, -0.062, 0.042, 0.14],
    [-0.068, -0.058, 0.044, 0.16],
    [-0.07, 0.075, 0.038, 0.095],
    [0.088, 0.088, 0.034, 0.08],
    [0.005, -0.105, 0.036, 0.11],
  ] as const) {
    hexColumn(k, x, z, r, h, x * 5 + 0.3, false);
  }

  // Clusters of vivid faceted glowing emerald crystals wedged between the columns.
  const emerald: readonly [x: number, y: number, z: number, ry: number][] = [
    [0.055, 0.125, 0.05, 0.3],
    [-0.045, 0.145, 0.055, -0.5],
    [-0.05, 0.205, -0.02, 0.9],
  ];
  for (const [x, y, z, ry] of emerald) {
    k.group({ x, y, z, ry }, () => {
      k.add(cut(crystal(0.017, 0.048, 5, 0.45)), gleam((_px, py) => blend(0x28f098, 0x98ffd4, py / 0.048), 0.22), { facet: true, glow: true });
      k.add(cut(crystal(0.011, 0.035, 5, 0.45)), gleam(0x3effb0, 0.2), { x: 0.011, rz: -0.55, facet: true, glow: true });
      k.add(cut(crystal(0.01, 0.03, 4, 0.45)), gleam(0x5effbe, 0.2), { x: -0.01, z: 0.008, rz: 0.48, rx: 0.35, facet: true, glow: true });
    });
  }

  // Glowing emerald fissures threading between the basal columns.
  for (const [x, z, ry] of [[0.03, 0.04, 0.8], [-0.04, 0.01, -0.6], [0, -0.06, 1.5]] as const) {
    k.add(sweep(smooth([
      { at: [-0.026, 0.03, 0], w: 0.005, h: 0.004 },
      { at: [0, 0.045, 0.005], w: 0.006, h: 0.005 },
      { at: [0.026, 0.025, 0], w: 0.004, h: 0.003 },
    ], 4), { sides: 4, ends: [0.002, 0.002] }), 0x3effb0, { x, z, ry, glow: true });
  }
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("adamantium")!;
export const high = (_banner: number): ModelGeometry => still(buildAdamantium);
