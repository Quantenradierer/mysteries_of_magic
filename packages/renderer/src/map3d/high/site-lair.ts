import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { featureModel } from "../places";
import {
  around,
  blend,
  boulder,
  crystal,
  cut,
  ground,
  leafage,
  rnd,
  shade,
  still,
  stony,
  way,
  WOOD,
} from "../places/parts";
import { lathe, oval, plate, sheet, smooth, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("lair")!;
export const high = (_banner: number): ModelGeometry => still(lair);

/** Sculpted cavern hill rock with craggy strata ledges and mossy crown. */
function cavernHill(k: Kit): void {
  const r = 0.33;
  const seed = 21;
  const cuts = Array.from({ length: 9 }, (_, i) => {
    const [y, a] = [rnd(i, seed + 5) * 1.5 - 0.5, i * 2.4 + rnd(i, seed + 6)];
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.7 + rnd(i, seed + 7) * 0.2 };
  });
  const ball = new IcosahedronGeometry(1, 2);
  const position = ball.getAttribute("position");
  const out: Vector3[] = [];
  for (let t = 0; t < position.count; t += 3) {
    const tri = [0, 1, 2].map((c) => {
      const p = new Vector3().fromBufferAttribute(position, t + c);
      const [i, j] = [Math.round(p.x * 40) + Math.round(p.y * 40) * 83, Math.round(p.z * 40) + 200];
      const strata = 1 + 0.045 * Math.sin(p.y * 16 + p.x * 5);
      p.multiplyScalar((0.96 + rnd(i + 9000, j + seed * 211) * 0.1) * strata);
      for (const { n, d } of cuts) p.addScaledVector(n, -Math.max(0, p.dot(n) - d) * 0.92);
      return p.set(p.x * 1.1 * r, Math.max(p.y * 1.24, -0.25) * r, p.z * 0.82 * r);
    });
    if (tri.some((p) => p.y > -0.25 * r + 1e-6)) out.push(...tri);
  }
  ball.dispose();
  const rockG = new BufferGeometry();
  rockG.setAttribute("position", new BufferAttribute(new Float32Array(out.flatMap((p) => [p.x, p.y, p.z])), 3));
  rockG.computeVertexNormals();
  k.add(rockG, stony(0x6f675f, 0xb9ae9f, r, 0x8a9a55), { y: 0.085, z: -0.13 });
}

/** A sculpted long bone with flared joint condyles at both ends. */
function bone(k: Kit, x: number, y: number, z: number, ry: number, len = 0.068): void {
  k.add(
    sweep(
      [
        { at: [-len, 0, 0], w: 0.017, h: 0.013 },
        { at: [-len * 0.6, 0, 0], w: 0.009, h: 0.008 },
        { at: [len * 0.6, 0, 0], w: 0.009, h: 0.008 },
        { at: [len, 0, 0], w: 0.017, h: 0.013 },
      ],
      { sides: 5, ends: [0.004, 0.004], side: [0, 0, 1] },
    ),
    (px) => (Math.abs(px) > len * 0.6 ? 0xe5d8bc : 0xf7efe0),
    { x, y, z, ry },
  );
}

/** A sculpted skull lying slightly tilted in the dirt outside the lair. */
function skull(k: Kit, x: number, y: number, z: number, ry: number): void {
  k.group({ x, y, z, ry, rx: -0.15 }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.016, -0.01], w: 0.032, h: 0.034 },
          { at: [0, 0.006, 0], w: 0.041, h: 0.044 },
          { at: [0, 0.028, -0.004], w: 0.034, h: 0.036 },
        ],
        { sides: 8, ends: [0.006, 0.01] },
      ),
      (_px, py) => blend(0xd8cab0, 0xf7efe0, (py + 0.02) / 0.055),
    );
    k.add(
      sweep(
        [
          { at: [0, -0.018, 0.02], w: 0.026, h: 0.016 },
          { at: [0, -0.022, 0.042], w: 0.02, h: 0.012 },
        ],
        { sides: 6, ends: ["open", 0.004] },
      ),
      0xefe3cb,
    );
    for (const s of [-1, 1]) {
      k.add(shape.gem(0.012), 0x1a1214, { x: s * 0.016, y: 0.002, z: 0.037, s: [1, 1, 0.6] });
    }
    k.add(shape.gem(0.007), 0x1a1214, { y: -0.011, z: 0.043, s: [0.8, 1.1, 0.5] });
  });
}

function lair(k: Kit): void {
  ground(k, 0.42, (x, y, z) => {
    const d = Math.hypot(x, z) / 0.42;
    const trampled = z > 0.1 && Math.abs(x) < 0.16 ? 0.9 : 1;
    return shade(0x95866c, (y < 0.01 ? 0.7 : 1.04 - 0.16 * d * d) * trampled);
  }, { sides: 22, top: 0.02, wild: 0.05 });

  way(k, [[0, 0.16], [0.01, 0.25], [-0.01, 0.36]], 0.18, 0x85755c, 0.022);

  // Main craggy cavern hill + sculpted flanking and rear rock buttresses.
  cavernHill(k);
  const shoulders: readonly [number, number, number, number, number, V3][] = [
    [0.24, 0.07, 0.05, 0.145, 0, [1, 1.1, 1]],
    [-0.245, 0.07, 0.04, 0.155, 1, [1, 1.1, 1]],
    [0.17, 0.3, -0.06, 0.125, 2, [1, 1.05, 1]],
    [-0.19, 0.25, -0.1, 0.12, 3, [1.05, 0.95, 1]],
    [0.24, 0.04, -0.22, 0.135, 4, [1.1, 1.15, 0.9]],
    [-0.25, 0.04, -0.2, 0.13, 5, [1.05, 1.1, 0.95]],
    [0.02, 0.04, -0.32, 0.14, 6, [1.25, 1.1, 0.85]],
  ];
  for (const [x, y, z, r, i, size] of shoulders) {
    k.add(
      boulder(r, 33 + i, 1, { sunk: 0.4, size }),
      stony(0x6b635b, 0xc2b7a8, r, i === 2 || i === 3 ? 0x8a9a55 : undefined),
      { x, y, z, ry: i },
    );
  }

  // Mossy scrub tufts nestled cleanly into upper rock crevices + hanging vines over the cave brow.
  for (const [i, [x, y, z, r]] of ([
    [-0.13, 0.39, -0.12, 0.052],
    [0.09, 0.42, -0.12, 0.05],
    [0.18, 0.34, -0.07, 0.045],
    [-0.17, 0.28, -0.08, 0.042],
  ] as const).entries()) {
    k.add(leafage(r, 6, 2, 120 + i, 0.18), (_px, py) => blend(0x547836, 0x9ab05a, (py + r) / (r * 2)), {
      x,
      y,
      z,
      s: [1.0, 0.65, 1.0],
    });
  }
  for (const [x0, z0, x1, z1, drop] of [
    [-0.08, 0.14, -0.11, 0.175, 0.09],
    [0.09, 0.145, 0.12, 0.18, 0.08],
  ] as const) {
    k.add(
      sweep(
        smooth(
          [
            { at: [x0, 0.3, z0], w: 0.009 },
            { at: [(x0 + x1) * 0.5, 0.25, z1], w: 0.007 },
            { at: [x1, 0.28 - drop, z1 + 0.008], w: 0.003 },
          ],
          4,
        ),
        { sides: 4, ends: ["open", 0.003], side: [1, 0, 0] },
      ),
      0x527a34,
    );
  }

  // Stone arch brow framing the cavern mouth.
  const arch: [number, number][] = [
    [-0.15, 0],
    [0.15, 0],
    [0.155, 0.12],
    [0.1, 0.225],
    [0, 0.262],
    [-0.1, 0.225],
    [-0.155, 0.12],
  ];
  k.add(plate(arch, 0.05), 0x100a0e, { y: 0.01, z: 0.132 });
  for (let i = 0; i < 6; i++) {
    const a = 0.22 + (i / 5) * (Math.PI - 0.44);
    const rx = Math.cos(a) * 0.175;
    const ry = 0.085 + Math.sin(a) * 0.195;
    k.add(
      boulder(0.056, 90 + i, 0, { sunk: 0.2, size: [1.2, 0.85, 0.9] }),
      stony(0x635b54, 0xb2a696, 0.056),
      { x: rx, y: ry, z: 0.152, rz: a - Math.PI / 2 },
    );
  }

  // Nine sculpted bone-stone fangs framing the cavern maw (5 hanging above, 4 jutting below).
  const teeth: readonly [number, number, number, number, number][] = [
    [-0.115, 0.215, 0.068, -1, 0.02],
    [-0.062, 0.252, 0.092, -1, 0.025],
    [-0.004, 0.272, 0.112, -1, 0.028],
    [0.058, 0.254, 0.09, -1, 0.024],
    [0.112, 0.218, 0.066, -1, 0.019],
    [-0.105, 0.012, 0.074, 1, 0.025],
    [-0.048, 0.01, 0.046, 1, 0.018],
    [0.052, 0.01, 0.048, 1, 0.018],
    [0.105, 0.012, 0.078, 1, 0.026],
  ];
  for (const [x, y, h, up, r] of teeth) {
    k.add(
      cut(crystal(r, h, 5, 0.62)),
      (_px, py) => blend(0xc2af8e, 0xfff7e2, py / h),
      { x, y, z: 0.166, rx: up < 0 ? Math.PI - 0.08 : 0.08, facet: true },
    );
  }

  // Two large glowing amber eyes staring out from the shadow inside the cave.
  for (const s of [-1, 1]) {
    k.add(shape.gem(0.023), 0xffa61a, { x: s * 0.046, y: 0.125, z: 0.162, s: [1.45, 0.85, 0.6], rz: s * 0.4, glow: true });
    k.add(shape.gem(0.012), 0xfff2a8, { x: s * 0.046, y: 0.125, z: 0.172, s: [1.1, 0.65, 0.4], rz: s * 0.4, glow: true });
  }

  // Remains of unfortunate adventurers: sculpted skull, joint-flared bones, leaning shield, and buried sword.
  skull(k, 0.2, 0.05, 0.28, 0.55);
  bone(k, -0.15, 0.032, 0.28, 0.5, 0.068);
  bone(k, -0.09, 0.03, 0.34, 2.0, 0.062);
  bone(k, 0.08, 0.03, 0.33, -0.5, 0.066);
  bone(k, 0.24, 0.028, 0.21, 1.1, 0.055);

  // Broken planked shield leaning against the left shoulder boulder.
  k.group({ x: -0.215, y: 0.068, z: 0.195, rx: -0.55, ry: 0.55, rz: 0.25 }, () => {
    const rim = oval(0.072, 0.072, 12);
    const bulge = (x: number, y: number): number => 0.018 * (1 - (x * x + y * y) / (0.072 * 0.072));
    k.add(
      sheet(
        [1, 0.55, 0.05].map((s) => [...rim, rim[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s)])),
        0.004,
      ),
      (x) => shade(WOOD, Math.floor(x / 0.022 + 4) % 2 ? 0.85 : 1.04),
      { crisp: true },
    );
    k.add(lathe([[0.022, 0], [0.014, 0.012], [0.004, 0.016]], 8, { ends: ["open", 0.002] }), 0x8e725c, {
      z: 0.016,
      rx: Math.PI / 2,
      shine: 0.35,
    });
  });

  // Rusted sword half-buried in the dirt near the front right bones.
  k.group({ x: 0.04, y: 0.026, z: 0.275, ry: -0.4, rx: 1.28 }, () => {
    k.add(
      sweep(
        [
          { at: [0, 0, 0], w: 0.013, h: 0.004 },
          { at: [0, 0.08, 0], w: 0.011, h: 0.0035 },
          { at: [0, 0.12, 0], w: 0.002, h: 0.0015 },
        ],
        { sides: 4 },
      ),
      (_px, py) => (py < 0.05 ? 0x9c5c34 : 0xbcb0a2),
      { facet: true, shine: 0.5 },
    );
    k.add(
      sweep([{ at: [-0.032, 0, 0], w: 0.005 }, { at: [0.032, 0, 0], w: 0.005 }], { sides: 4, side: [0, 1, 0] }),
      0x7c4c2e,
      { shine: 0.35 },
    );
    k.add(lathe([[0.007, -0.045], [0.008, 0]], 5, { ends: [0.004, "open"] }), 0x5c3c28);
  });

  around(5, 0.35, (x, z, _a, i) => {
    const r = 0.034 + rnd(i, 99) * 0.018;
    k.add(boulder(r, 110 + i, 0, { sunk: 0.4 }), stony(0x6c645c, 0xb2a696, r), { x, y: 0.012, z, ry: i });
  }, 0.5);
}
