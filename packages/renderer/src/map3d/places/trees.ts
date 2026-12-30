// The trees of the land. They stand on the map in their thousands, instanced, so every triangle counts: a finished tree has
// fewer than its stand-in had. A tree of size 1 is about 0.55 tiles high.
import { BufferAttribute, BufferGeometry, ConeGeometry, PlaneGeometry, Vector3 } from "three";
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { smooth, sweep } from "../shapes";
import { blend, HALF, leafage, rnd, shade, TAU } from "./parts";

export const TREES = ["broadleaf", "pine", "dead"] as const;
export type TreeKind = (typeof TREES)[number];
export type TreeDetail = 1 | 2 | 4;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

const barkPaint = (dark = 0x5c3e24, light = 0x946b3e): Paint => (x, y, z) => {
  const grain = 0.88 + rnd(Math.round(x * 260) + 17, Math.round((y + z) * 180) + 31) * 0.22;
  const moss = y < 0.04 ? blend(0x4b6230, dark, clamp01((y + 0.02) / 0.06)) : dark;
  return shade(blend(moss, light, clamp01((y + 0.04) / 0.3)), grain);
};

/** Dappled sunlit crown vs shaded underside with subtle warm/cool leaf variation. */
const foliagePaint = (cy: number) => (px: number, py: number, pz: number, n: Vector3): number => {
  const wy = cy + py;
  const sun = clamp01(((wy - 0.16) / 0.34) * 0.55 + (n.y * 0.5 + 0.5) * 0.35 + (px * 0.4 + pz * 0.3) * 0.28);
  const dapple = rnd(Math.round(px * 110) + 53, Math.round((py + pz) * 110) + 79);
  const warm = blend(0x21562c, 0x9ad652, sun);
  const cool = blend(0x1d4b30, 0x6cb846, sun);
  return shade(blend(cool, warm, dapple), 0.9 + dapple * 0.18);
};

function broadleaf(k: Kit): void {
  k.add(
    sweep(
      [
        { at: [0, -0.06, 0], w: 0.05 },
        { at: [-0.004, 0.02, 0.002], w: 0.028 },
        { at: [0.009, 0.13, -0.003], w: 0.02 },
        { at: [0.003, 0.24, 0.002], w: 0.015 },
      ],
      { sides: 4, ends: ["open", "open"] },
    ),
    barkPaint(0x634326, 0x986e42),
  );
  // Layered, tilted irregular foliage pads: sunlit lime-gold crests over deep cool undersides.
  const pads: readonly (readonly [number, number, number, number, number, number, readonly [number, number, number], number, number])[] = [
    [0.005, 0.355, -0.01, 0.136, 7, 3, [1.12, 0.78, 1.04], 0.06, -0.05],
    [0.095, 0.262, 0.058, 0.106, 5, 2, [1.18, 0.74, 1.02], 0.1, -0.14],
    [-0.098, 0.272, -0.022, 0.105, 5, 2, [1.16, 0.76, 1.04], -0.08, 0.14],
    [-0.018, 0.295, 0.088, 0.096, 5, 2, [1.12, 0.75, 1.08], 0.12, 0.06],
  ];
  for (const [i, [x, y, z, r, sides, rows, s, rx, rz]] of pads.entries()) {
    k.add(leafage(r, sides, rows, 70 + i, 0.28), foliagePaint(y), { x, y, z, rx, ry: i * 1.45, rz, s });
  }
}

/** One skirt of branches: a cone whose rim goes out in irregular boughs that hang at their tips. */
function skirt(r: number, h: number, sides: number, seed = 0): ConeGeometry {
  const g = new ConeGeometry(r, h, sides, 1, true);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) continue;
    const j = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / TAU) * sides + sides) % sides;
    const out = j % 2;
    const f = out ? 0.68 + rnd(j, seed + 11) * 0.09 : 0.98 + rnd(j, seed + 23) * 0.16;
    const drop = out ? h * (0.1 + rnd(j, seed + 37) * 0.08) : -h * (0.06 + rnd(j, seed + 41) * 0.08);
    p.setXYZ(i, p.getX(i) * f, p.getY(i) + drop, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

const pineNeedles = (r: number, h: number, t: number, apex: boolean, seed: number): Paint => {
  const tip = blend(0x2f7438, 0x82c26e, t);
  return (px, py, pz) => {
    if (py > h * 0.44) return apex ? 0xc2e2ba : shade(tip, 0.56);
    const reach = Math.hypot(px, pz);
    if (reach > r * 0.88) {
      const frost = t > 0.52 ? rnd(Math.round(px * 120) + seed, Math.round(pz * 120) + seed) : 0;
      return frost > 0.48 ? blend(shade(tip, 1.15), 0xcce6c6, 0.55) : shade(tip, 1.15);
    }
    return shade(tip, 0.74);
  };
};

function pine(k: Kit): void {
  k.add(
    sweep(
      [
        { at: [0, -0.06, 0], w: 0.038 },
        { at: [0.002, 0.03, -0.001], w: 0.026 },
        { at: [-0.002, 0.16, 0.002], w: 0.019 },
      ],
      { sides: 5, ends: ["open", "open"] },
    ),
    barkPaint(0x52341c, 0x7d5533),
  );
  // Six asymmetrical tiers with subtle lean, dark under-boughs, and frosted upper tips.
  const tiers = 6;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const [r, h, y] = [0.17 - 0.122 * t ** 0.9, 0.142 - 0.01 * t, 0.14 + 0.37 * t];
    const [ox, oz] = [(rnd(i, 61) - 0.5) * 0.016, (rnd(i, 62) - 0.5) * 0.016];
    const [rx, rz] = [(rnd(i, 63) - 0.5) * 0.08, (rnd(i, 64) - 0.5) * 0.08];
    k.add(skirt(r, h, 11, i * 17), pineNeedles(r, h, t, i === tiers - 1, i * 19), {
      x: ox,
      y,
      z: oz,
      rx,
      ry: i * 1.18 + rnd(i, 65) * 0.3,
      rz,
      s: [1.06, 1, 0.93],
    });
  }
  for (const [r, y] of [[0.23, 0.085], [0.19, 0.165], [0.15, 0.245], [0.12, 0.325], [0.09, 0.4]] as const) {
    k.add(new PlaneGeometry(r, r).rotateX(HALF), 0x1c462e, { y, ry: y * 9 });
  }
}

const deadWood = (mossHeight = 0.06): Paint => (x, y, z, n) => {
  const grain = 0.9 + rnd(Math.round(x * 300) + 90, Math.round((y + z) * 200) + 90) * 0.18;
  const wood = blend(0x6d5c4a, 0xd6c8b0, clamp01(y / 0.48));
  if (y < mossHeight) {
    const t = clamp01(1 - y / mossHeight) * (n.y > 0.15 ? 0.88 : 0.45);
    return shade(blend(wood, n.y > 0.35 ? 0x5c7c3c : 0x455e2e, t), grain);
  }
  return shade(wood, grain);
};

function dead(k: Kit): void {
  const wood = deadWood(0.055);
  k.add(
    sweep(
      [
        { at: [0, -0.06, 0], w: 0.066 },
        { at: [0.014, 0.03, -0.008], w: 0.034 },
        { at: [-0.022, 0.17, 0.016], w: 0.024 },
        { at: [0.018, 0.33, -0.012], w: 0.015 },
        { at: [-0.008, 0.47, 0.006], w: 0.006 },
      ],
      { sides: 5, ends: ["open", 0.02] },
    ),
    wood,
  );
  const twig = (x0: number, y0: number, z0: number, a: number, long: number, up: number, fork: boolean): void => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [c2, s2] = [Math.cos(a + 0.45), Math.sin(a + 0.45)];
    const mid: [number, number, number] = [x0 + c * long * 0.56, y0 + up * 0.38, z0 + s * long * 0.56];
    k.add(
      sweep(
        [
          { at: [x0, y0, z0], w: 0.016 },
          { at: mid, w: 0.01 },
          { at: [x0 + c2 * long * 0.9, y0 + up, z0 + s2 * long * 0.9], w: 0.0035 },
        ],
        { sides: 3, ends: ["open", 0.015], side: [-s, 0, c] },
      ),
      wood,
    );
    if (!fork) return;
    const [fc, fs] = [Math.cos(a - 0.75), Math.sin(a - 0.75)];
    k.add(
      sweep(
        [
          { at: mid, w: 0.007 },
          { at: [mid[0] + fc * long * 0.36, mid[1] + up * 0.5, mid[2] + fs * long * 0.36], w: 0.002 },
        ],
        { sides: 3, ends: ["open", 0.01], side: [-fs, 0, fc] },
      ),
      wood,
    );
  };
  twig(0.004, 0.15, 0.006, 0.5, 0.17, 0.12, true);
  twig(-0.012, 0.22, 0.01, 3.5, 0.2, 0.13, true);
  twig(0.008, 0.29, -0.006, 2.1, 0.13, 0.11, false);
  twig(0.006, 0.35, -0.004, 5.1, 0.12, 0.09, false);
}

function fineBroadleaf(k: Kit, detail: 2 | 4): void {
  const rich = detail === 4;
  const bark = barkPaint(0x5a3c22, 0x946c3f);
  k.add(
    sweep(
      [
        { at: [0, -0.06, 0], w: 0.056 },
        { at: [-0.004, 0.02, 0.003], w: 0.031 },
        { at: [0.009, 0.11, -0.002], w: 0.023 },
        { at: [0.004, 0.19, 0.003], w: 0.018 },
        { at: [-0.002, 0.26, 0], w: 0.014 },
      ],
      { sides: 6, ends: ["open", "open"] },
    ),
    bark,
  );
  // Flared root buttresses gripping the earth.
  for (let i = 0; i < (rich ? 4 : 3); i++) {
    const a = i * (TAU / (rich ? 4 : 3)) + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.add(
      sweep(
        [
          { at: [c * 0.022, 0.026, s * 0.022], w: 0.014 },
          { at: [c * 0.054, -0.02, s * 0.054], w: 0.01 },
          { at: [c * 0.078, -0.065, s * 0.078], w: 0.005 },
        ],
        { sides: rich ? 4 : 3, ends: ["open", "open"], side: [-s, 0, c] },
      ),
      bark,
    );
  }
  // Supporting boughs visible under the layered crown.
  const boughTargets = rich
    ? [[0.105, 0.245, 0.058], [-0.108, 0.252, -0.02], [-0.018, 0.242, 0.095], [0.042, 0.25, -0.1]]
    : [[0.1, 0.245, 0.055], [-0.102, 0.252, -0.018], [-0.015, 0.242, 0.088]];
  for (const [x, y, z] of boughTargets) {
    k.add(
      sweep(
        [
          { at: [0.005, 0.12, 0], w: 0.014 },
          { at: [x * 0.5, (0.12 + y) * 0.52, z * 0.5], w: 0.01 },
          { at: [x * 0.85, y, z * 0.85], w: 0.006 },
        ],
        { sides: 3, ends: ["open", "open"], side: [z, 0, -x] },
      ),
      bark,
    );
  }
  const clumps: readonly (readonly [number, number, number, number, number, number, readonly [number, number, number], number, number])[] = rich
    ? [
        [0.004, 0.352, -0.012, 0.136, 9, 4, [1.14, 0.78, 1.06], 0.04, -0.04],
        [0.102, 0.264, 0.058, 0.098, 7, 3, [1.22, 0.72, 1.02], 0.1, -0.14],
        [-0.106, 0.272, -0.016, 0.098, 7, 3, [1.2, 0.74, 1.04], -0.08, 0.14],
        [-0.026, 0.262, 0.096, 0.092, 7, 3, [1.14, 0.72, 1.12], 0.12, 0.05],
        [0.042, 0.268, -0.104, 0.092, 7, 3, [1.16, 0.74, 1.08], -0.12, -0.06],
        [0.072, 0.382, 0.018, 0.08, 6, 3, [1.12, 0.78, 1.02], 0.08, -0.1],
        [-0.066, 0.376, 0.036, 0.078, 6, 3, [1.1, 0.78, 1.06], 0.06, 0.1],
        [-0.035, 0.388, -0.062, 0.074, 6, 3, [1.08, 0.8, 1.04], -0.08, 0.06],
        [0.012, 0.432, 0.006, 0.064, 6, 3, [1.1, 0.82, 1.04], 0.04, -0.04],
      ]
    : [
        [0.004, 0.35, -0.014, 0.136, 8, 4, [1.14, 0.78, 1.04], 0.05, -0.04],
        [0.098, 0.264, 0.056, 0.102, 6, 3, [1.2, 0.72, 1.02], 0.1, -0.14],
        [-0.102, 0.272, -0.016, 0.102, 6, 3, [1.18, 0.74, 1.04], -0.08, 0.14],
        [-0.02, 0.262, 0.088, 0.092, 6, 3, [1.12, 0.72, 1.1], 0.12, 0.05],
        [0.034, 0.27, -0.098, 0.092, 6, 3, [1.14, 0.74, 1.06], -0.1, -0.06],
        [0.052, 0.39, 0.014, 0.08, 6, 3, [1.1, 0.8, 1.04], 0.06, -0.08],
      ];
  for (const [i, [x, y, z, r, sides, rows, s, rx, rz]] of clumps.entries()) {
    k.add(leafage(r, sides, rows, 70 + i, rich ? 0.3 : 0.28), foliagePaint(y), { x, y, z, rx, ry: i * 1.35, rz, s });
  }
  if (!rich) return;
  // Sprays of leaves that stand out of the crown and break its outline.
  for (let i = 0; i < 90; i++) {
    const [cx, cy, cz, r, , , s] = clumps[i % clumps.length]!;
    const [a, up] = [rnd(i, 81) * TAU, rnd(i, 82) * 1.4 - 0.3];
    const n = new Vector3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
    const at = new Vector3(cx + n.x * r * s[0] * 0.92, cy + n.y * r * s[1] * 0.92, cz + n.z * r * s[2] * 0.92);
    if (clumps.some(([x, y, z, q], j) => j !== i % clumps.length && at.distanceTo(new Vector3(x, y, z)) < q * 0.88)) continue;
    const across = new Vector3(-Math.sin(a), rnd(i, 83) - 0.5, Math.cos(a)).normalize().multiplyScalar(0.02);
    const tip = at.clone().addScaledVector(n, 0.032).add(new Vector3(0, -0.01, 0));
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([at.clone().sub(across), tip, at.clone().add(across)].flatMap((p) => p.toArray())), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array([n, n, n].flatMap((p) => p.toArray())), 3));
    const sprayColor = foliagePaint(cy)(at.x - cx, at.y - cy, at.z - cz, n);
    k.add(g, sprayColor);
  }
}

function finePine(k: Kit, detail: 2 | 4): void {
  const rich = detail === 4;
  const bark = barkPaint(0x4e321a, 0x7d5533);
  k.add(
    sweep(
      [
        { at: [0, -0.06, 0], w: 0.04 },
        { at: [0.002, 0.03, -0.001], w: 0.026 },
        { at: [-0.003, 0.14, 0.002], w: 0.02 },
        { at: [0.001, 0.25, 0], w: 0.014 },
      ],
      { sides: rich ? 6 : 5, ends: ["open", "open"] },
    ),
    bark,
  );
  if (rich) {
    for (let i = 0; i < 3; i++) {
      const a = i * (TAU / 3) + 0.5;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          [
            { at: [c * 0.018, 0.022, s * 0.018], w: 0.012 },
            { at: [c * 0.056, -0.055, s * 0.056], w: 0.005 },
          ],
          { sides: 3, ends: ["open", "open"], side: [-s, 0, c] },
        ),
        bark,
      );
    }
  }
  const [tiers, sides] = rich ? [9, 13] : [8, 12];
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const [r, h, y] = [0.174 - 0.126 * t ** 0.92, 0.135 - 0.01 * t, 0.135 + 0.38 * t];
    const [ox, oz] = [(rnd(i, 61) - 0.5) * 0.018, (rnd(i, 62) - 0.5) * 0.018];
    const [rx, rz] = [(rnd(i, 63) - 0.5) * 0.08, (rnd(i, 64) - 0.5) * 0.08];
    const g = i < tiers - 1 ? boughs(r, h, sides, i * 29) : skirt(r, h, sides, i * 29);
    k.add(g, pineNeedles(r, h, t, i === tiers - 1, i * 23), {
      x: ox,
      y,
      z: oz,
      rx,
      ry: i * 1.15 + rnd(i, 65) * 0.35,
      rz,
      s: [1.07, 1, 0.93],
    });
  }
  for (const [r, y] of [[0.24, 0.085], [0.2, 0.178], [0.16, 0.27], [0.11, 0.362], [0.18, 0.13]] as const) {
    k.add(new PlaneGeometry(r, r).rotateX(HALF), 0x1b452d, { y, ry: y * 9 });
  }
}

/** A skirt whose boughs first go out and then hang, each of its own length. */
function boughs(r: number, h: number, sides: number, seed = 0): ConeGeometry {
  const g = new ConeGeometry(r, h, sides, 2, true);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > h * 0.4) continue;
    const j = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / TAU) * sides + sides) % sides;
    const out = j % 2;
    const rim = y < -h * 0.4;
    const f = rim
      ? out
        ? 0.64 + rnd(j, seed + 13) * 0.08
        : 0.98 + rnd(j, seed + 91) * 0.18
      : out
        ? 0.82 + rnd(j, seed + 31) * 0.06
        : 1.06 + rnd(j, seed + 47) * 0.08;
    const dy = rim
      ? out
        ? h * (0.12 + rnd(j, seed + 53) * 0.06)
        : -h * (0.09 + rnd(j, seed + 67) * 0.08)
      : out
        ? -h * 0.05
        : h * 0.02;
    p.setXYZ(i, p.getX(i) * f, y + dy, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

function fineDead(k: Kit, detail: 2 | 4): void {
  const rich = detail === 4;
  const wood = deadWood(0.075);
  const trunk = [
    { at: [0, -0.06, 0], w: 0.068 },
    { at: [0.015, 0.03, -0.008], w: 0.034 },
    { at: [-0.024, 0.15, 0.016], w: 0.025 },
    { at: [0.018, 0.28, -0.012], w: 0.018 },
    { at: [-0.012, 0.39, 0.008], w: 0.011 },
    { at: [0.022, 0.48, -0.004], w: 0.004 },
  ] as const;
  k.add(sweep(smooth(trunk, rich ? 8 : 6), { sides: rich ? 7 : 6, ends: ["open", 0.02] }), wood);
  // Gnarled mossy surface roots sprawling into the earth.
  for (let i = 0; i < (rich ? 4 : 3); i++) {
    const a = i * (TAU / (rich ? 4 : 3)) + 0.35;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [c2, s2] = [Math.cos(a + 0.28), Math.sin(a + 0.28)];
    k.add(
      sweep(
        [
          { at: [c * 0.028, 0.028, s * 0.028], w: 0.016 },
          { at: [c * 0.066, -0.006, s * 0.066], w: 0.011 },
          { at: [c2 * 0.105, -0.06, s2 * 0.105], w: 0.004 },
        ],
        { sides: rich ? 4 : 3, ends: ["open", "open"], side: [-s, 0, c] },
      ),
      wood,
    );
  }
  const twigs: readonly (readonly [number, number, number, number, number, number])[] = [
    [0.006, 0.15, 0.008, 0.5, 0.17, 0.12],
    [-0.016, 0.22, 0.012, 3.5, 0.2, 0.13],
    [0.01, 0.29, -0.008, 2.2, 0.14, 0.11],
    [0.006, 0.33, -0.004, 5.2, 0.13, 0.09],
    [-0.01, 0.19, 0.006, 4.6, 0.12, 0.08],
    [0.008, 0.38, 0.002, 0.9, 0.08, 0.06],
  ];
  for (const [i, [x0, y0, z0, a, long, up]] of twigs.entries()) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [c1, s1] = [Math.cos(a - 0.22), Math.sin(a - 0.22)];
    const [c2, s2] = [Math.cos(a + 0.34), Math.sin(a + 0.34)];
    const line = [
      { at: [x0, y0, z0], w: 0.016 },
      { at: [x0 + c1 * long * 0.42, y0 + up * 0.24, z0 + s1 * long * 0.42], w: 0.011 },
      { at: [x0 + c * long * 0.68, y0 + up * 0.62, z0 + s * long * 0.68], w: 0.007 },
      { at: [x0 + c2 * long * 0.9, y0 + up, z0 + s2 * long * 0.9], w: 0.0025 },
    ] as const;
    k.add(sweep(rich ? smooth(line, 5) : line, { sides: rich ? 4 : 3, ends: ["open", 0.015], side: [-s, 0, c] }), wood);
    // Crooked secondary forks.
    for (const turn of rich ? [0.85, -0.78] : i < 4 ? [0.85] : []) {
      const [e, f] = [Math.cos(a + turn), Math.sin(a + turn)];
      const [e2, f2] = [Math.cos(a + turn * 1.35), Math.sin(a + turn * 1.35)];
      const from = turn > 0 ? line[1].at : line[2].at;
      k.add(
        sweep(
          [
            { at: from, w: 0.0065 },
            { at: [from[0] + e * long * 0.22, from[1] + up * 0.26, from[2] + f * long * 0.22], w: 0.0042 },
            { at: [from[0] + e2 * long * 0.36, from[1] + up * 0.56, from[2] + f2 * long * 0.36], w: 0.0014 },
          ],
          { sides: 3, ends: ["open", "open"], side: [-f, 0, e] },
        ),
        wood,
      );
    }
  }
}

/** `detail` is about how many times the triangles of the plain tree it may have (a trial for a set of finer models). */
export function treeModel(kind: TreeKind, detail: TreeDetail = 1): ModelGeometry {
  const k = new Kit();
  if (detail === 1) ({ broadleaf, pine, dead })[kind](k);
  else ({ broadleaf: fineBroadleaf, pine: finePine, dead: fineDead })[kind](k, detail);
  const m = k.build();
  bakeShade(m.lit);
  return m;
}

/** A clump of blight: thorns that claw out of the ground round a glowing crack. A corrupted tile has several, on dark earth. */
export function corruptionModel(): ModelGeometry {
  const k = new Kit();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rnd(i, 51) * 0.5;
    const [c, s, r, h] = [Math.cos(a), Math.sin(a), 0.07 + rnd(i, 52) * 0.05, 0.15 + rnd(i, 53) * 0.15];
    const thorn: Paint = (_x, y) => blend(0x5c3f6a, 0xc8a2d8, (y / h) ** 1.4);
    // Each bends out and in again in one curve, and its point leans to the side.
    k.add(sweep(smooth([{ at: [c * r, -0.08, s * r], w: 0.034 }, { at: [c * r * 1.55, h * 0.36, s * r * 1.55], w: 0.024 }, { at: [c * r * 1.5 - s * 0.012, h * 0.75, s * r * 1.5 + c * 0.012], w: 0.014 }, { at: [c * r * 0.85 - s * 0.03, h * 1.14, s * r * 0.85 + c * 0.03], w: 0.002 }], 6), { sides: 4, ends: ["open", "open"], side: [-s, 0, c] }), thorn);
  }
  k.add(shape.rock(0.055), (_x, y) => (y > 0.02 ? 0xf4b4ff : 0xb03ae0), { y: 0.022, s: [1.2, 0.9, 1], ry: 0.4, facet: true, glow: true });
  for (const [x, z, r] of [[0.075, 0.03, 0.02], [-0.05, 0.065, 0.024], [-0.03, -0.075, 0.018]] as const) k.add(shape.gem(r), 0xc85cf0, { x, y: 0.008, z, ry: x * 30, glow: true });
  const m = k.build();
  bakeShade(m.lit);
  return m;
}
