// High-detail Stone Giant (docs/art/high-detail.md): sculpted granite anatomy with stratified bevelled rock
// slabs and incised fault fissures, basalt crystal spires on shoulders and spine, surface-hugging moss pads,
// riveted leather baldric and leg-following overlapping hide tassets, craggy face with stone teeth and glowing
// amber eyes, articulated 3-jointed rocky fingers and 4-toed feet, and a stratified moss-crested throwing boulder.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { between, blend, block, boulder, grain, mottled, rough } from "../nature";
import { both, DARK_STEEL, GOLD, shade } from "../soldier";

const ROCK = 0xaab0b8;
const DARK = 0x7f858e;
const SUN = 0xd2cdbf;
const DEEP = 0x747d92;
const CRACK = 0x454a56;
const MOSS = 0x86a84c;
const BOULDER = 0xb59a7c;
const LEATHER = 0x9a6438;
const DARK_LEATHER = 0x6b4324;
const EYE = 0xffb03a;
const EYE_CORE = 0xffe699;

const ORDINARY = finished("stone-giant")!;

/** Hewn granite: warm sunlit top planes, cool slate undersides, cohesive moss on broad upward shelves. */
const hewn = (c: number, by: number, seed = 0, moss = 0): Paint => (x, y, z, n) => {
  const patch = Math.sin(x * 14 + seed) * Math.cos(z * 14 - seed) + Math.sin((x + z) * 9 + seed * 2) * 0.4;
  if (n.y > 0.58 && patch > 1.25 - moss) return shade(MOSS, 0.92 + grain(x, y, z, seed) * 0.16);
  return shade(blend(blend(c, SUN, n.y * 0.72), DEEP, -n.y * 0.68), 1 + (grain(x, y, z, seed) - 0.5) * by);
};

/** Fast bevelled stone slab built with `sweep` instead of slow `ExtrudeGeometry`. */
function slab(w: number, h: number, d: number, bevel = 0.012, seed = 0, amp = 0.005): BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const g = sweep(
    [
      { at: [0, -h * 0.5, 0], w: Math.max(0.004, hw - bevel), h: Math.max(0.004, hd - bevel) },
      { at: [0, -h * 0.5 + bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5 - bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5, 0], w: Math.max(0.004, hw - bevel), h: Math.max(0.004, hd - bevel) },
    ],
    { sides: 8, ends: [bevel * 0.35, bevel * 0.35], square: 3.6, turn: Math.PI / 8 },
  );
  return amp > 0 ? rough(g, amp, seed) : g;
}

/** Coherent rocky displacement along strata planes so limbs look carved rather than randomly crumpled. */
function strata(g: BufferGeometry, amp: number, seed = 0): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const wave = Math.sin(y * 22 + seed) * Math.cos(x * 17 - z * 15 + seed);
    const step = Math.sin(y * 44 + x * 12 + seed * 2) * 0.35;
    const d = (wave * 0.65 + step) * amp;
    p.setXYZ(i, x + d * 0.9, y + d * 0.45, z + d * 0.9);
  }
  g.computeVertexNormals();
  return g;
}

/** Splits a geometry with corners at x = 0 into +x and -x halves for leg-following hide flaps. */
function splitHalves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

/** A recessed dark fault crack running cleanly along a rock surface. */
function crack(k: Kit, line: readonly V3[], w = 0.008): void {
  k.add(
    sweep(
      line.map((at, i) => ({
        at,
        w: i === 0 || i === line.length - 1 ? w * 0.25 : w * (0.85 + 0.25 * Math.sin(i * 1.9)),
        h: i === 0 || i === line.length - 1 ? w * 0.2 : w * 0.65,
      })),
      { sides: 5, ends: [0.002, 0.002] },
    ),
    CRACK,
    { facet: true },
  );
}

/** A faceted basalt/granite crystal spire jutting cleanly out of rock. */
function spire(k: Kit, at: V3, r: number, h: number, rx: number, rz: number, seed: number, colour = DARK): void {
  const g = rough(shape.cone(r, h, 7), r * 0.14, seed);
  k.add(g, hewn(colour, 0.14, seed), { x: at[0], y: at[1], z: at[2], rx, rz, facet: true, crisp: true });
}

/** Surface-hugging moss patches tucked into rock crevices without sticking out like a flat disc. */
function mossCrevice(k: Kit, places: readonly (readonly [V3, V3])[], seed: number): void {
  places.forEach(([at, scale], i) => {
    k.add(
      rough(shape.rock(1, 1), 0.16, seed + i),
      (_x, _y, _z, norm) => shade(MOSS, 0.82 + norm.y * 0.26),
      { x: at[0], y: at[1], z: at[2], s: scale, facet: true, crisp: true },
    );
  });
}

/** A sculpted granite limb segment from `a` to `b` with coherent strata. */
function rockLimb(k: Kit, a: V3, b: V3, w0: number, swell: number, w1: number, seed: number, colour = ROCK, sides = 24): void {
  const rings: Ring[] = smooth([
    { at: a, w: w0 },
    { at: between(a, b, 0.22), w: swell * 0.98 },
    { at: between(a, b, 0.52), w: swell * 1.04 },
    { at: between(a, b, 0.8), w: (swell + w1) * 0.47 },
    { at: b, w: w1 },
  ], 15);
  k.add(strata(sweep(rings, { sides, ends: [0.024, 0.024], square: 2.5 }), 0.0085, seed), hewn(colour, 0.12, seed), { facet: true, crisp: true });
}

/** A sculpted craggy stone fist with bevelled palm, 2-joint opposing thumb, and 4 three-jointed rocky fingers. */
function buildFist(k: Kit, at: V3, up: 1 | -1, seed: number): void {
  k.add(strata(shape.rock(1, 2), 0.06, seed), hewn(ROCK, 0.12, seed), { x: at[0], y: at[1], z: at[2], s: [0.095, 0.082, 0.088], facet: true, crisp: true });
  const sx = Math.sign(at[0]) || 1;
  // 2-segment opposing thumb.
  k.add(slab(0.038, 0.048, 0.042, 0.009, seed + 7, 0.004), hewn(ROCK, 0.1, seed), {
    x: at[0] - sx * 0.082, y: at[1] - up * 0.012, z: at[2] + 0.038, rz: sx * up * 0.3, rx: up * 0.4, facet: true, crisp: true,
  });
  k.add(slab(0.032, 0.04, 0.035, 0.007, seed + 17, 0.003), hewn(shade(ROCK, 0.95), 0.1, seed + 1), {
    x: at[0] - sx * 0.092, y: at[1] - up * 0.038, z: at[2] + 0.056, rz: sx * up * 0.5, rx: up * 0.65, facet: true, crisp: true,
  });
  // 4 fingers, each with 3 articulated bevelled stone phalanges.
  for (let i = 0; i < 4; i++) {
    const fx = at[0] + (i - 1.5) * 0.041;
    const fCol = shade(ROCK, 0.94 + grain(i, seed, 0) * 0.12);
    k.add(slab(0.035, 0.03, 0.038, 0.007, seed + i, 0.003), hewn(fCol, 0.08, i), {
      x: fx, y: at[1] - up * 0.028, z: at[2] + (up > 0 ? 0.048 : 0.062), rx: up > 0 ? 0.2 : -0.25, facet: true, crisp: true,
    });
    k.add(slab(0.032, 0.028, 0.034, 0.006, seed + i + 10, 0.003), hewn(shade(fCol, 0.96), 0.08, i + 4), {
      x: fx, y: at[1] - up * 0.05, z: at[2] + (up > 0 ? 0.064 : 0.082), rx: up > 0 ? 0.55 : -0.65, facet: true, crisp: true,
    });
    k.add(slab(0.028, 0.024, 0.028, 0.005, seed + i + 20, 0.002), hewn(shade(fCol, 0.9), 0.08, i + 8), {
      x: fx, y: at[1] - up * 0.066, z: at[2] + (up > 0 ? 0.07 : 0.092), rx: up > 0 ? 0.95 : -1.05, facet: true, crisp: true,
    });
  }
}

/** Craggy monolithic head: layered brow cliffs, glowing amber eyes, chiseled nose, stone teeth, stalactite chin & splinter crown. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.81, 0.04], () =>
    k.group({ y: 0.87, z: 0.09, s: 1.12 }, () => {
      k.add(
        strata(
          sweep(
            smooth([
              { at: [0, -0.075, 0.015], w: 0.076, h: 0.07 },
              { at: [0, -0.025, 0.012], w: 0.096, h: 0.089 },
              { at: [0, 0.04, 0], w: 0.093, h: 0.089 },
              { at: [0, 0.095, -0.012], w: 0.063, h: 0.067 },
            ], 14),
            { sides: 26, ends: [0.014, 0.018], square: 2.8 },
          ),
          0.0065,
          6,
        ),
        hewn(shade(ROCK, 1.06), 0.1, 0, 0.3),
        { facet: true, crisp: true },
      );

      both((s) => {
        k.add(slab(0.104, 0.044, 0.064, 0.011, 3 + s, 0.005), hewn(shade(ROCK, 0.92), 0.1, 3), {
          x: s * 0.047, y: 0.044, z: 0.084, rz: s * 0.2, ry: s * 0.18, facet: true, crisp: true,
        });
        k.add(slab(0.068, 0.024, 0.046, 0.006, 13 + s, 0.004), hewn(DARK, 0.1, 4), {
          x: s * 0.056, y: 0.064, z: 0.074, rz: s * 0.26, ry: s * 0.22, facet: true, crisp: true,
        });
        k.add(shape.rock(0.026, 1), CRACK, { x: s * 0.045, y: 0.004, z: 0.076, s: [1.15, 0.82, 0.5] });
        k.add(new SphereGeometry(0.019, 10, 7), EYE, { x: s * 0.046, y: 0.004, z: 0.09, s: [1.1, 0.76, 0.6], glow: true });
        k.add(shape.gem(0.009), EYE_CORE, { x: s * 0.046, y: 0.004, z: 0.097, s: [1.0, 0.65, 0.5], glow: true });
        k.add(slab(0.058, 0.036, 0.052, 0.009, 15 + s, 0.004), hewn(ROCK, 0.1, 5 + s), {
          x: s * 0.068, y: -0.026, z: 0.052, ry: s * 0.45, facet: true, crisp: true,
        });
        k.add(slab(0.024, 0.048, 0.036, 0.006, 25 + s, 0.004), hewn(DARK, 0.12, 7 + s), {
          x: s * 0.096, y: 0.006, z: 0.002, rz: -s * 0.15, facet: true, crisp: true,
        });
      });

      k.add(
        rough(
          sweep([
            { at: [0, 0.028, 0.098], w: 0.019, h: 0.016 },
            { at: [0, 0.002, 0.11], w: 0.026, h: 0.022 },
            { at: [0, -0.024, 0.12], w: 0.033, h: 0.027 },
          ], { sides: 10, ends: [0.005, 0.008] }),
          0.005,
          4,
        ),
        mottled(ROCK, 0.15),
        { facet: true, crisp: true },
      );

      k.add(shape.box(0.096, 0.024, 0.024), 0x2b2e36, { y: -0.05, z: 0.085 });
      k.add(slab(0.16, 0.062, 0.094, 0.014, 9, 0.006), hewn(ROCK, 0.1, 9), { y: -0.086, z: 0.062, facet: true, crisp: true });
      for (const [x, h] of [[-0.048, 0.038], [-0.016, 0.048], [0.016, 0.048], [0.048, 0.038]] as const) {
        spire(k, [x, -0.116 - h * 0.35, 0.088], 0.018, h, Math.PI + 0.15, 0, Math.round(x * 100), DARK);
      }
      both((s) => {
        k.add(shape.cone(0.012, 0.036, 5), 0xe6e2d4, { x: s * 0.036, y: -0.046, z: 0.104, facet: true });
        k.add(shape.cone(0.0085, 0.024, 4), 0xdad4c2, { x: s * 0.015, y: -0.05, z: 0.105, facet: true });
        k.add(shape.cone(0.0085, 0.02, 4), 0xdad4c2, { x: s * 0.025, y: -0.044, z: 0.102, rx: Math.PI, facet: true });
      });

      crack(k, [[-0.05, 0.065, 0.072], [-0.032, 0.04, 0.085], [-0.042, 0.015, 0.088]], 0.0045);
      crack(k, [[0.056, -0.065, 0.072], [0.035, -0.09, 0.09], [0.022, -0.112, 0.085]], 0.005);

      for (const [x, y, z, r, h, a] of [
        [0, 0.118, 0.01, 0.034, 0.105, 0],
        [-0.046, 0.108, -0.015, 0.032, 0.09, 0.35],
        [0.05, 0.103, -0.02, 0.032, 0.086, -0.4],
        [0.01, 0.103, -0.06, 0.034, 0.094, 0],
        [-0.068, 0.086, -0.04, 0.026, 0.07, 0.62],
        [0.068, 0.084, -0.045, 0.026, 0.068, -0.58],
        [-0.025, 0.1, -0.052, 0.024, 0.072, 0.25],
      ] as const) {
        spire(k, [x, y, z], r, h, z * 7, a, Math.round(x * 100 + h * 50), DARK);
      }
      mossCrevice(k, [[[-0.022, 0.09, 0.015], [0.034, 0.016, 0.03]], [[0.024, 0.088, -0.03], [0.028, 0.014, 0.026]]], 11);
    }),
  );
}

/** Leg-following overlapping hide tassets & studded belt built after `legR`/`legL` so `k.follow` binds to the legs. */
function buildSkirtAndBelt(k: Kit): void {
  k.add(
    lathe([[1.0, -0.028], [1.06, -0.02], [1.06, 0.02], [1.0, 0.028]], 28, { square: 2.4, ends: ["open", "open"] }),
    (_x, y) => (Math.abs(y) > 0.019 ? DARK_LEATHER : shade(LEATHER, 0.78)),
    { y: 0.425, s: [0.18, 1, 0.148] },
  );
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    k.add(new SphereGeometry(0.0085, 6, 4), DARK_STEEL, { x: Math.sin(a) * 0.188, y: 0.425, z: Math.cos(a) * 0.155, shine: 0.65 });
  }
  k.add(block(0.068, 0.058, 0.022, 0.005), DARK_STEEL, { y: 0.425, z: 0.155, shine: 0.68 });
  k.add(block(0.038, 0.032, 0.026, 0.003), DARK_LEATHER, { y: 0.425, z: 0.156 });

  // Overlapping stitched hide tassets + fur waist trim following `legR` and `legL`.
  const makeSkirtSheet = (s: number): BufferGeometry => {
    const line = [-0.96, -0.78, -0.58, -0.36, -0.14, 0.14, 0.36, 0.58, 0.78, 0.96].map((a) => [Math.sin(a) * 0.192, 0, Math.cos(a) * 0.16 * s] as V3);
    const rows = [
      line.map(([x, , z]) => [x, 0.436, z] as V3),
      line.map(([x, , z], i) => [x * 1.06, 0.38 - (i % 2) * 0.006, z * 1.11] as V3),
      line.map(([x, , z], i) => [x * 1.1, 0.315 - (i % 2) * 0.012, z * 1.16] as V3),
      line.map(([x, , z], i) => [x * 1.13, 0.23 - (i % 2) * 0.045, z * 1.21] as V3),
    ];
    return sheet(s > 0 ? rows.reverse() : rows, 0.012);
  };
  const skirtPaint = byCell(9, (row, col) => {
    if (row === 0 || row === 2) return row === 2 ? shade(LEATHER, 1.24) : shade(DARK_LEATHER, 1.05);
    return col % 2 ? shade(LEATHER, 0.9) : LEATHER;
  });
  const legWeight = (x: number, y: number): number => Math.min(1, Math.abs(x) / 0.09) * Math.min(1, Math.max(0, (0.43 - y) / 0.15)) * 0.85;
  for (const g of [makeSkirtSheet(1), makeSkirtSheet(-1)]) {
    splitHalves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", legWeight, () => k.add(half, skirtPaint, { crisp: true })));
  }

  // Front central leather tab hanging from the buckle with brass stud.
  k.add(sheet([
    [[-0.036, 0.405, 0.162], [0.036, 0.405, 0.162]],
    [[-0.042, 0.31, 0.184], [0.042, 0.31, 0.184]],
    [[-0.026, 0.235, 0.194], [0.026, 0.235, 0.194]],
  ], 0.008), (_x, y) => (y < 0.26 ? shade(LEATHER, 1.18) : DARK_LEATHER));
  k.add(shape.gem(0.011), GOLD, { y: 0.28, z: 0.192, shine: 0.8 });

  // Side leather pouch & stone-toggle strap on the left hip.
  k.group({ x: 0.195, y: 0.38, z: 0.05, ry: 1.3 }, () => {
    k.add(slab(0.068, 0.074, 0.04, 0.009, 90, 0), DARK_LEATHER);
    k.add(plate([[-0.032, 0.034], [-0.028, -0.005], [0, -0.02], [0.028, -0.005], [0.032, 0.034]], 0.01, 0.003), LEATHER, { z: 0.02 });
    k.add(shape.gem(0.008), GOLD, { y: -0.01, z: 0.028, shine: 0.75 });
  });
}

function buildStoneGiant(k: Kit): void {
  k.add(
    strata(sweep([{ at: [0, 0.33, 0], w: 0.132, h: 0.112 }, { at: [0, 0.42, 0], w: 0.166, h: 0.132 }, { at: [0, 0.49, 0], w: 0.15, h: 0.12 }], { sides: 22, ends: [0.02, 0.02] }), 0.009, 1),
    mottled(DARK, 0.16),
    { facet: true, crisp: true },
  );

  // Chest & upper body FIRST (preserving exact joint index order).
  k.part("chest", [0, 0.47, 0], () => {
    const trunkRings = smooth([
      { at: [0, 0.46, 0], w: 0.14, h: 0.115 },
      { at: [0, 0.56, 0.005], w: 0.205, h: 0.15 },
      { at: [0, 0.68, 0], w: 0.255, h: 0.165 },
      { at: [0, 0.77, -0.015], w: 0.215, h: 0.14 },
      { at: [0, 0.82, -0.01], w: 0.11, h: 0.09 },
    ], 18);
    k.add(strata(sweep(trunkRings, { sides: 28, ends: [0.02, 0.02], square: 2.5 }), 0.009, 2), hewn(ROCK, 0.12, 0, 0.35), { facet: true, crisp: true });

    both((s) => {
      // Layered granite pectoral slabs.
      k.add(slab(0.185, 0.125, 0.095, 0.02, 5 + s, 0.008), hewn(ROCK, 0.12, 2), {
        x: s * 0.1, y: 0.695, z: 0.122, rz: s * 0.16, ry: s * 0.2, facet: true, crisp: true,
      });
      k.add(slab(0.135, 0.068, 0.068, 0.012, 15 + s, 0.006), hewn(shade(ROCK, 1.04), 0.1, 3), {
        x: s * 0.095, y: 0.735, z: 0.135, rz: s * 0.22, ry: s * 0.18, facet: true, crisp: true,
      });
      // 3 pairs of bevelled abdominal slabs.
      for (const [y, w, zOff] of [[0.622, 0.094, 0.13], [0.576, 0.088, 0.126], [0.53, 0.082, 0.12]] as const) {
        k.add(slab(w, 0.044, 0.062, 0.01, 8 + s + y * 10, 0.005), hewn(ROCK, 0.1, 8), {
          x: s * 0.052, y, z: zOff, ry: s * 0.16, facet: true, crisp: true,
        });
      }
      // Side serratus rock ribs.
      for (let i = 0; i < 3; i++) {
        k.add(slab(0.055, 0.032, 0.085, 0.008, 40 + i + s, 0.004), hewn(DARK, 0.1, 9 + i), {
          x: s * 0.195, y: 0.57 + i * 0.042, z: 0.03, rz: s * 0.3, facet: true, crisp: true,
        });
      }

      // Stepped granite cliff-shoulders + basalt spires + surface-hugging moss pads.
      k.add(strata(shape.rock(1, 2), 0.05, 12 + s), hewn(ROCK, 0.12, 12, 0.65), { x: s * 0.29, y: 0.755, z: -0.005, s: [0.137, 0.12, 0.132], facet: true, crisp: true });
      k.add(slab(0.16, 0.08, 0.15, 0.018, 14 + s, 0.007), hewn(shade(ROCK, 1.04), 0.12, 13, 0.75), {
        x: s * 0.285, y: 0.805, z: -0.01, rz: -s * 0.28, facet: true, crisp: true,
      });
      spire(k, [s * 0.31, 0.878, -0.04], 0.055, 0.138, -0.25, -s * 0.45, 16 + s, DARK);
      spire(k, [s * 0.21, 0.862, -0.085], 0.042, 0.098, -0.5, -s * 0.15, 19 + s, DARK);
      spire(k, [s * 0.365, 0.828, 0.025], 0.034, 0.082, 0.15, -s * 0.68, 22 + s, ROCK);
      spire(k, [s * 0.245, 0.872, 0.04], 0.028, 0.068, 0.2, -s * 0.25, 25 + s, DARK);
      mossCrevice(k, [
        [[s * 0.255, 0.862, 0.025], [0.055, 0.024, 0.05]],
        [[s * 0.315, 0.845, -0.01], [0.048, 0.022, 0.046]],
      ], 30 + s);
    });

    // Jagged dorsal rock spine down the back + flanking spurs & moss pad.
    for (const [y, w] of [[0.79, 1], [0.69, 1.15], [0.59, 0.95], [0.5, 0.75]] as const) {
      const bz = -0.155 + Math.abs(y - 0.68) * 0.12;
      spire(k, [0, y, bz], 0.07 * w, 0.158 * w, -1.15, 0, Math.round(y * 100), DARK);
      both((s) => spire(k, [s * 0.085 * w, y - 0.01, bz + 0.015], 0.034 * w, 0.082 * w, -1.05, -s * 0.35, Math.round(y * 100) + s, ROCK));
    }
    mossCrevice(k, [[[0, 0.768, -0.115], [0.045, 0.018, 0.04]]], 42);

    // Double-bordered leather harness strap with iron rivets & chest clasp.
    const band = (o: number): V3[] =>
      [
        [-0.2, 0.79, 0.085],
        [-0.12, 0.745, 0.175],
        [0, 0.65, 0.19],
        [0.1, 0.56, 0.175],
        [0.175, 0.5, 0.115],
        [0.226, 0.49, 0.0],
        [0.19, 0.53, -0.135],
        [0.03, 0.655, -0.198],
        [-0.12, 0.76, -0.178],
        [-0.2, 0.815, -0.06],
      ].map(([x, y, z]) => [x! + o * 0.5, y! + o, z! + (z! < 0 ? -0.012 : 0.012)]);
    k.add(sheet([band(-0.025), band(-0.016), band(0.016), band(0.025)], 0.014), byCell(4, (j) => (j === 0 || j === 2 ? DARK_LEATHER : LEATHER)));
    for (const [rx, ry, rz] of [[-0.13, 0.75, 0.172], [-0.07, 0.705, 0.192], [0.04, 0.615, 0.195], [0.11, 0.555, 0.175], [0.18, 0.525, -0.145], [0.03, 0.655, -0.212], [-0.12, 0.76, -0.192]] as const) {
      k.add(new SphereGeometry(0.008, 6, 4), DARK_STEEL, { x: rx, y: ry, z: rz, shine: 0.7 });
    }
    k.add(lathe([[0.032, 0], [0.034, 0.008], [0.024, 0.014]], 14, { ends: ["open", 0.003] }), DARK_STEEL, { x: -0.02, y: 0.67, z: 0.196, rx: Math.PI / 2, shine: 0.75 });
    k.add(shape.gem(0.013), GOLD, { x: -0.02, y: 0.67, z: 0.212, shine: 0.85 });

    // Incised fault cracks across chest, shoulders, and back.
    crack(k, [[0.19, 0.735, 0.158], [0.15, 0.7, 0.188], [0.165, 0.665, 0.18], [0.125, 0.635, 0.17]]);
    crack(k, [[-0.16, 0.72, 0.15], [-0.11, 0.68, 0.175], [-0.125, 0.64, 0.17]]);
    crack(k, [[-0.02, 0.76, -0.158], [0.05, 0.7, -0.17], [0.04, 0.64, -0.168], [0.09, 0.58, -0.158]]);
    crack(k, [[-0.09, 0.68, -0.155], [-0.13, 0.61, -0.15], [-0.1, 0.54, -0.14]]);

    buildHead(k);

    k.part("armL", [0.29, 0.74, 0], () => {
      rockLimb(k, [0.3, 0.73, 0], [0.375, 0.53, -0.01], 0.07, 0.086, 0.066, 20);
      k.add(slab(0.068, 0.11, 0.075, 0.012, 21, 0.005), hewn(ROCK, 0.12, 20), { x: 0.37, y: 0.64, z: 0.01, rz: -0.25, facet: true, crisp: true });
      crack(k, [[0.34, 0.67, 0.055], [0.36, 0.61, 0.062], [0.38, 0.56, 0.045]], 0.005);
      k.part("foreL", [0.375, 0.53, -0.01], () => {
        rockLimb(k, [0.375, 0.54, -0.01], [0.385, 0.33, 0.085], 0.066, 0.098, 0.08, 21);
        boulder(k, [0.385, 0.54, -0.065], [0.052, 0.054, 0.046], DARK, 28, 2);
        k.add(slab(0.07, 0.11, 0.076, 0.012, 22, 0.005), hewn(DARK, 0.12, 22), { x: 0.41, y: 0.43, z: 0.04, rx: 0.4, facet: true, crisp: true });
        spire(k, [0.46, 0.44, 0.03], 0.026, 0.065, 0.2, -1.1, 26, DARK);
        buildFist(k, [0.385, 0.27, 0.115], 1, 22);
      });
    });

    k.part("armR", [-0.29, 0.74, 0], () => {
      rockLimb(k, [-0.3, 0.74, 0], [-0.43, 0.65, 0.08], 0.07, 0.086, 0.068, 23);
      k.add(slab(0.075, 0.095, 0.072, 0.012, 23, 0.005), hewn(ROCK, 0.12, 23), { x: -0.38, y: 0.7, z: 0.05, rz: 0.9, facet: true, crisp: true });
      k.part("foreR", [-0.43, 0.65, 0.08], () => {
        rockLimb(k, [-0.43, 0.64, 0.08], [-0.42, 0.85, 0.12], 0.068, 0.092, 0.07, 24);
        boulder(k, [-0.445, 0.64, 0.03], [0.052, 0.054, 0.046], DARK, 29, 2);
        k.add(slab(0.07, 0.1, 0.074, 0.012, 24, 0.005), hewn(DARK, 0.12, 24), { x: -0.45, y: 0.74, z: 0.1, rx: 0.2, facet: true, crisp: true });
        spire(k, [-0.49, 0.74, 0.09], 0.026, 0.065, 0.2, 1.1, 27, DARK);
        buildFist(k, [-0.42, 0.9, 0.125], -1, 25);
        k.part("weapon", [-0.42, 0.95, 0.13], () => {
          // Stratified fractured boulder (`detail: 3`) with clean rock shelves, dark fissures & tight moss crevices.
          k.add(strata(shape.rock(1, 3), 0.08, 31), hewn(BOULDER, 0.12, 4, 0.85), {
            x: -0.405, y: 1.06, z: 0.125, s: [0.17, 0.15, 0.165], facet: true, crisp: true,
          });
          boulder(k, [-0.46, 1.12, 0.16], [0.08, 0.058, 0.072], shade(BOULDER, 0.92), 34, 2);
          boulder(k, [-0.34, 1.04, 0.22], [0.068, 0.056, 0.058], shade(BOULDER, 1.05), 35, 2);
          boulder(k, [-0.48, 1.02, 0.04], [0.065, 0.052, 0.06], shade(BOULDER, 0.88), 37, 2);
          boulder(k, [-0.35, 1.14, 0.06], [0.06, 0.046, 0.055], shade(BOULDER, 0.96), 38, 2);
          crack(k, [[-0.54, 1.09, 0.15], [-0.44, 1.07, 0.27], [-0.31, 1.04, 0.23]], 0.009);
          crack(k, [[-0.41, 1.2, 0.12], [-0.34, 1.16, 0.21], [-0.32, 1.08, 0.26]], 0.007);
          // Surface-hugging moss cushions along the upper boulder crevices.
          mossCrevice(k, [
            [[-0.415, 1.202, 0.125], [0.066, 0.024, 0.06]],
            [[-0.46, 1.178, 0.165], [0.052, 0.02, 0.048]],
            [[-0.355, 1.186, 0.08], [0.048, 0.018, 0.046]],
          ], 36);
        });
      });
    });
  });

  // Legs (`legR`, `shinR`, `legL`, `shinL`) matching exact ordinary joint order, plus sculpted calf plates & 4 rock toes.
  both((s) => {
    const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.105, 0.37, 0], [s * 0.135, 0.215, 0.03], [s * 0.14, 0.075, -0.005]];
    k.part(s > 0 ? "legL" : "legR", hip, () => {
      rockLimb(k, hip, knee, 0.085, 0.1, 0.074, 40 + s);
      k.add(slab(0.09, 0.11, 0.085, 0.014, 41 + s, 0.005), hewn(ROCK, 0.12, 41 + s), {
        x: (hip[0] + knee[0]) / 2 + s * 0.02, y: (hip[1] + knee[1]) / 2, z: 0.03, rz: -s * 0.15, facet: true, crisp: true,
      });
      k.part(s > 0 ? "shinL" : "shinR", knee, () => {
        boulder(k, [knee[0], knee[1] + 0.005, knee[2] + 0.05], [0.062, 0.056, 0.046], DARK, 50 + s, 2);
        k.add(slab(0.09, 0.074, 0.054, 0.013, 55 + s, 0.005), hewn(ROCK, 0.12, 52 + s), {
          x: knee[0], y: knee[1] + 0.01, z: knee[2] + 0.064, facet: true, crisp: true,
        });
        // Sculpted rear calf granite plate for `back` and `left` views.
        k.add(slab(0.085, 0.1, 0.065, 0.013, 58 + s, 0.005), hewn(DARK, 0.12, 56 + s), {
          x: knee[0], y: (knee[1] + ankle[1]) / 2 + 0.01, z: knee[2] - 0.045, rx: -0.15, facet: true, crisp: true,
        });
        rockLimb(k, [knee[0], knee[1] - 0.01, knee[2]], ankle, 0.075, 0.096, 0.078, 44 + s);
        crack(k, [[ankle[0] + s * 0.06, ankle[1] + 0.09, ankle[2] + 0.04], [ankle[0] + s * 0.07, ankle[1] + 0.05, ankle[2] + 0.05], [ankle[0] + s * 0.06, ankle[1] + 0.01, ankle[2] + 0.04]], 0.0045);
        k.group({ x: ankle[0], z: ankle[2], ry: s * 0.22 }, () => {
          k.add(
            strata(
              sweep([
                { at: [0, 0.052, -0.07], w: 0.072, h: 0.045 },
                { at: [0, 0.056, 0.03], w: 0.09, h: 0.052 },
                { at: [0, 0.042, 0.105], w: 0.086, h: 0.037 },
              ], { sides: 22, ends: [0.012, 0.01], square: 3.2, turn: Math.PI / 22 }),
              0.006,
              60 + s,
            ),
            hewn(ROCK, 0.12, 0, 0.25),
            { facet: true, crisp: true },
          );
          for (const i of [-1.5, -0.5, 0.5, 1.5]) {
            boulder(k, [i * 0.04, 0.032, 0.128 - Math.abs(i) * 0.008], [0.024, 0.026, 0.034], shade(ROCK, 0.92), 70 + Math.round(i * 10), 2);
          }
          mossCrevice(k, [[[0, 0.078, 0.018], [0.034, 0.014, 0.03]]], 80 + s);
        });
      });
    });
  });

  // Built AFTER `legR`/`legL` so `k.follow` binds the hide skirt panels to each thigh without changing joint indices!
  buildSkirtAndBelt(k);
}

export const stoneGiant: Finished = {
  gait: ORDINARY.gait,
  build: (k) => buildStoneGiant(k),
  plain: true,
};
