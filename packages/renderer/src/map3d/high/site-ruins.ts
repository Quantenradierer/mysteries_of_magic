import { BufferAttribute, type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { featureModel } from "../places";
import { blend, block, boulder, ground, leafage, rnd, shade, still, stony, TAU } from "../places/parts";
import { lathe, plate, smooth, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("ruins")!;
export const high = (_banner: number): ModelGeometry => still(ruins);

/** Geometrically fluted marble shaft; broken columns get an angled jagged fracture at the top. */
function flutedShaft(rBot: number, rTop: number, h: number, whole: boolean, seed: number): BufferGeometry {
  const sides = 16;
  const g = sweep(
    [
      { at: [0, 0, 0], w: rBot },
      { at: [0, h * 0.45, 0], w: (rBot + rTop) * 0.515 },
      { at: [0, h, 0], w: rTop },
    ],
    { sides, ends: ["open", whole ? "open" : 0.018] },
  );
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < 0.004) continue;
    const a = Math.atan2(z, x);
    // 8 crisp concave flutes around the shaft (except at the very bottom collar).
    const flute = y > 0.015 ? 1 - 0.095 * Math.max(0, Math.cos(a * 8)) : 1;
    let ny = y;
    if (!whole && y > h * 0.85) {
      ny += Math.sin(a * 2 + seed) * 0.022 + Math.cos(a * 3 - seed) * 0.012;
    }
    p.setXYZ(i, x * flute, ny, z * flute);
  }
  g.computeVertexNormals();
  return g;
}

/** A classical marble column: square plinth, moulded Attic base, fluted shaft, and carved capital if whole. */
function column(k: Kit, x: number, z: number, h: number, whole: boolean, seed: number): void {
  const marble: Paint = (px, py, pz) => {
    const moss = py < 0.08 ? Math.max(0, 0.25 - py * 3) : 0;
    const base = blend(0xcfc6b0, 0xfdf7e8, Math.min(1, py / 0.42));
    return blend(base, 0x6f8c46, moss * (0.6 + 0.4 * Math.sin(px * 40 + pz * 40)));
  };
  k.group({ x, z, ...(whole ? {} : { rz: 0.02 }) }, () => {
    k.add(block(0.118, 0.03, 0.118), 0xd8d2c0, { y: 0.034 });
    // Moulded Attic base torus rings
    k.add(lathe([[0.06, 0], [0.055, 0.018], [0.049, 0.034]], 10, { ends: ["open", "open"] }), 0xe8e1cf, { y: 0.06 });
    // Physically fluted shaft
    k.add(flutedShaft(0.05, 0.039, h - 0.032, whole, seed), marble, { y: 0.092 });
    if (!whole) return;
    // Necking ring, curved echinus cushion, and abacus with corner scroll bolsters
    const capY = h + 0.046;
    k.add(lathe([[0.039, 0], [0.044, 0.012], [0.064, 0.03]], 10, { ends: ["open", "open"] }), 0xf2ecda, { y: capY });
    k.add(block(0.128, 0.024, 0.128), 0xf7f1e1, { y: capY + 0.028 });
    for (const s of [-1, 1]) {
      k.add(
        sweep([{ at: [s * 0.052, 0, -0.055], w: 0.014 }, { at: [s * 0.052, 0, 0.055], w: 0.014 }], { sides: 6, ends: [0.003, 0.003] }),
        0xe9e2ce,
        { y: capY + 0.024 },
      );
    }
  });
}

function ruins(k: Kit): void {
  ground(k, 0.44, (x, y, z) => {
    const d = Math.hypot(x, z) / 0.44;
    const lush = 0.07 * Math.sin(x * 16 + z * 12);
    return shade(blend(0x8f9c62, 0x6c8044, Math.max(0, lush)), y < 0.008 ? 0.7 : 1.04 - 0.16 * d * d);
  }, { sides: 22, top: 0.015, wild: 0.048 });

  // Cracked, sunken bevelled marble floor slabs and front threshold step.
  const slabs: readonly [number, number, number, number, number, number][] = [
    [-0.2, -0.17, 0.215, 0.215, 0.02, 0],
    [0.03, -0.18, 0.195, 0.195, -0.04, 1],
    [0.23, -0.14, 0.165, 0.25, 0.05, 2],
    [0.02, 0.05, 0.195, 0.215, 0.03, 0],
    [0.24, 0.08, 0.175, 0.165, -0.08, 1],
    [-0.12, 0.24, 0.235, 0.145, 0.09, 2],
    [-0.21, 0.06, 0.165, 0.185, -0.03, 1],
  ];
  const shades = [0xd4ccb8, 0xc0b8a4, 0xcbc1ab] as const;
  for (const [x, z, w, d, a, ci] of slabs) {
    const h = 0.034 + (ci % 3) * 0.006;
    const c = shades[ci % 3]!;
    k.group({ x, z, ry: a, rx: (ci % 2 ? 1 : -1) * 0.02 }, () => {
      k.add(block(w, h, d), (_px, py) => shade(c, py > h * 0.7 ? 1.04 : 0.88));
      // Bevelled top flagstone course
      k.add(block(w * 0.92, 0.006, d * 0.92), shade(c, 1.07), { y: h - 0.001 });
    });
  }
  // Front temple step edge
  k.add(block(0.24, 0.022, 0.075), 0xc8bfa8, { x: -0.08, y: 0.005, z: 0.32, ry: 0.08 });

  // Five columns matching the ordinary hall layout.
  column(k, -0.27, -0.2, 0.49, true, 1);
  column(k, -0.06, -0.21, 0.49, true, 2);
  column(k, 0.15, -0.2, 0.31, false, 3);
  column(k, 0.29, 0.02, 0.41, true, 4);
  column(k, -0.27, 0.1, 0.2, false, 5);

  // Carved architrave beam, triglyph frieze blocks, cornice ledge, and broken pediment gable.
  k.add(block(0.37, 0.044, 0.104), 0xede6d3, { x: -0.165, y: 0.58, z: -0.205 });
  k.add(block(0.39, 0.016, 0.122), 0xf8f2e2, { x: -0.165, y: 0.622, z: -0.205 });
  for (let i = -3; i <= 3; i++) {
    k.add(block(0.022, 0.03, 0.014), 0xded6c0, { x: -0.165 + i * 0.05, y: 0.588, z: -0.152 });
  }
  k.add(
    plate([[-0.19, 0], [0.08, 0], [0.02, 0.062], [-0.03, 0.052], [-0.09, 0.078]], 0.076, 0.005),
    0xe6dfcc,
    { x: -0.13, y: 0.638, z: -0.205 },
  );
  // Intact left raking cornice cap aligned cleanly with the pediment slope
  k.add(block(0.132, 0.015, 0.09), 0xf9f3e4, { x: -0.268, y: 0.684, z: -0.205, rz: 0.66 });

  // Three fallen fluted column drums + a tumbled capital / rubble stone on the cracked floor.
  for (const [x, z, a, s] of [[0.05, 0.13, 0.35, 1], [0.19, 0.2, 0.5, 2], [-0.09, 0.09, 0.3, 3]] as const) {
    const drumG = sweep([{ at: [-0.064, 0, 0], w: 0.046 }, { at: [0.064, 0, 0], w: 0.044 }], { sides: 12, side: [0, 0, 1] });
    const dp = drumG.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < dp.count; i++) {
      const [px, py, pz] = [dp.getX(i), dp.getY(i), dp.getZ(i)];
      const r = Math.hypot(py, pz);
      if (r < 0.004) continue;
      const flute = 1 - 0.08 * Math.max(0, Math.cos(Math.atan2(pz, py) * 6));
      dp.setXYZ(i, px, py * flute, pz * flute);
    }
    drumG.computeVertexNormals();
    k.add(drumG, (_px, py) => (py > 0 ? 0xf4edda : 0xcbc2ac), { x, y: 0.078, z, ry: -a + s * 0.05 });
  }
  // Fallen broken capital resting beside the tumbled drums
  k.group({ x: 0.24, y: 0.056, z: 0.15, rx: 1.05, rz: -0.3 }, () => {
    k.add(lathe([[0.036, 0], [0.058, 0.026]], 10, { ends: [0, "open"] }), 0xefe8d4);
    k.add(block(0.112, 0.022, 0.112), 0xf4edda, { y: 0.025 });
  });

  // Rubble chunks near the broken columns
  for (const [i, [x, z, r]] of ([[0.15, -0.09, 0.042], [-0.18, -0.02, 0.036]] as const).entries()) {
    k.add(boulder(r, 40 + i, 0, { sunk: 0.35, size: [1.2, 0.7, 0.9] }), stony(0xb8af9a, 0xf2ecda, r), {
      x,
      y: 0.042,
      z,
      ry: i * 1.4,
    });
  }

  // Winding climbing ivy vine wrapping cleanly outside the fluted column shafts.
  const vine = (cx: number, cz: number, h: number, turns: number): void => {
    const pts = smooth(
      Array.from({ length: 7 }, (_, i) => {
        const t = i / 6;
        const a = t * TAU * turns + cx * 8;
        const r = 0.053 - t * 0.01;
        return { at: [cx + Math.cos(a) * r, 0.07 + t * h, cz + Math.sin(a) * r] as V3, w: 0.007 - t * 0.002 };
      }),
      8,
    );
    k.add(sweep(pts, { sides: 4, ends: ["open", 0.003], side: [1, 0, 0] }), 0x4b7834);
  };
  vine(-0.27, 0.1, 0.19, 0.75);
  vine(0.29, 0.02, 0.28, 1.1);

  // Overgrown bushes and ivy clumps reclaiming the ruins.
  const green: Paint = (_x, py) => blend(0x468232, 0xaae062, 0.45 + py * 8.5);
  for (const [i, [x, y, z, r, tall]] of ([
    [-0.275, 0.25, 0.1, 0.052, 0.9],
    [-0.25, 0.13, 0.135, 0.042, 1.5],
    [0.34, 0.03, -0.2, 0.072, 0.8],
    [-0.375, 0.03, -0.05, 0.062, 0.8],
    [0.15, 0.37, -0.2, 0.052, 0.8],
    [0.31, 0.035, 0.24, 0.058, 0.85],
    [-0.31, 0.03, 0.22, 0.048, 0.8],
  ] as const).entries()) {
    k.add(leafage(r, 7, 2, 80 + i, 0.17), green, { x, y, z, s: [1, tall, 1], ry: x * 20 });
  }
}
