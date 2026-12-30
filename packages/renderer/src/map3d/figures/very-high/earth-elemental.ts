// Very-high-detail Earth Elemental: high-subdivision terraced soil mound with fine geological strata and moss cushions,
// deeply furrowed branching root network with secondary rootlets and ivy leaves, intertwined 4-strand root-vine arms
// with articulated root-claw fingers gripping craggy stratified boulder fists, sculpted granite brow with glowing
// lime eyes, soil cheeks and stone-toothed jaw, and a lush multi-branched sapling with dense broadleaves,
// multi-segment fern fronds, curved grass tufts, wildflowers, and gill-ribbed spotted toadstools.
import { BufferAttribute, type BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import type { Finished } from "../finished";
import { fluted } from "../body";
import { blend, boulder, grain, rough } from "../nature";
import { both, shade } from "../soldier";

const SOIL = 0x9a6f45;
const DARK = 0x6e4c30;
const CLAY = 0xb98a56;
const GRASS = 0x6fa83c;
const LEAF_LIGHT = 0x84c44a;
const LEAF_DARK = 0x558f32;
const ROOT = 0xc49a64;
const ROOT_DARK = 0x8e693e;
const ROCK = 0xa29a90;
const EYE = 0xc8ff6a;
const EYE_CORE = 0xeeffc4;
const CAP_RED = 0xd8573a;
const CAP_SPOT = 0xf5ebd6;

const ORDINARY = finished("earth-elemental")!;

/** Stratified layers of soil, with lush grass on flat upward surfaces above waist height. */
const soilPaint: Paint = (x, y, z, n) => {
  const layer = Math.floor(y * 26 + Math.sin(x * 7 + z * 5) * 0.45);
  const c = [SOIL, DARK, CLAY, SOIL, DARK][((layer % 5) + 5) % 5]!;
  if (y > 0.56 && n.y > 0.28) return shade(GRASS, 0.88 + grain(x, y, z) * 0.24);
  return shade(c, 0.92 + grain(x, y, z) * 0.16);
};

/** Coherent layered earth-strata displacement so the mound looks terraced and geological. */
function earthStrata(g: BufferGeometry, amp: number, seed = 0): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const ledge = Math.sin(y * 30 + Math.sin(x * 6 + z * 5) * 1.4 + seed) * 0.65;
    const micro = Math.sin(y * 74 + x * 19 - z * 17 + seed) * 0.18;
    const bump = (grain(x * 0.45, y * 0.45, z * 0.45, seed) - 0.5) * 0.7;
    const d = (ledge + micro + bump) * amp;
    p.setXYZ(i, x + d * 0.85, y + d * 0.32, z + d * 0.85);
  }
  g.computeVertexNormals();
  return g;
}

/** A gnarled bark-furrowed root along `line` with high-resolution longitudinal & radial detail. */
function root(k: Kit, line: readonly V3[], w: number, sides = 28, n = 48, end = 0.25, bark = 0.08): void {
  const rs = Math.round(sides * 1.28);
  const rn = Math.round(n * 1.28);
  const rings: Ring[] = smooth(
    line.map((at, i) => ({ at, w: w * (1 - (1 - end) * (i / (line.length - 1))) })),
    rn,
  );
  const g = fluted(sweep(rings, { sides: rs, ends: [w * 0.25, w * end * 0.35] }), rs, () => bark);
  k.add(g, (x, y, z, norm) => shade(blend(ROOT_DARK, ROOT, 0.55 + norm.y * 0.35), 0.88 + grain(x, y, z, 3) * 0.2));
}

/** A clump of curved 3D grass blades arching naturally outward with 4-segment profiles. */
function tuft(k: Kit, at: V3, size: number, blades = 30): void {
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996 + at[0] * 7 + at[2] * 3;
    const lean = 0.034 * size * (0.65 + (i % 3) * 0.25);
    const h = 0.076 * size * (0.72 + (i % 2) * 0.36);
    const w = 0.008 * size;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const sx = -dz * w;
    const sz = dx * w;
    const bx = at[0] + dx * 0.015 * size;
    const bz = at[2] + dz * 0.015 * size;
    const col = i % 2 ? GRASS : shade(GRASS, 1.2);
    k.add(
      sheet([
        [[bx - sx, at[1], bz - sz], [bx + sx, at[1], bz + sz]],
        [[bx + dx * lean * 0.22 - sx * 0.85, at[1] + h * 0.32, bz + dz * lean * 0.22 - sz * 0.85], [bx + dx * lean * 0.22 + sx * 0.85, at[1] + h * 0.32, bz + dz * lean * 0.22 + sz * 0.85]],
        [[bx + dx * lean * 0.56 - sx * 0.58, at[1] + h * 0.68, bz + dz * lean * 0.56 - sz * 0.58], [bx + dx * lean * 0.56 + sx * 0.58, at[1] + h * 0.68, bz + dz * lean * 0.56 + sz * 0.58]],
        [[bx + dx * lean, at[1] + h, bz + dz * lean], [bx + dx * lean + sx * 0.07, at[1] + h, bz + dz * lean + sz * 0.07]],
      ], 0.0026),
      (_x, py) => shade(col, 0.82 + Math.min(0.32, ((py - at[1]) / h) * 0.32)),
    );
  }
}

/** A radiating 3D fern frond rosette with multi-segmented arching fronds. */
function fern(k: Kit, at: V3, scale = 1, fronds = 18): void {
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + at[0] * 5;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const sx = -dz * 0.015 * scale;
    const sz = dx * 0.015 * scale;
    const len = 0.095 * scale * (0.85 + (i % 2) * 0.2);
    const h = 0.055 * scale;
    const col = i % 2 ? LEAF_DARK : GRASS;
    k.add(
      sheet([
        [[at[0] - sx * 0.4, at[1], at[2] - sz * 0.4], [at[0] + sx * 0.4, at[1], at[2] + sz * 0.4]],
        [[at[0] + dx * len * 0.25 - sx * 0.9, at[1] + h * 0.55, at[2] + dz * len * 0.25 - sz * 0.9], [at[0] + dx * len * 0.25 + sx * 0.9, at[1] + h * 0.55, at[2] + dz * len * 0.25 + sz * 0.9]],
        [[at[0] + dx * len * 0.52 - sx, at[1] + h * 0.92, at[2] + dz * len * 0.52 - sz], [at[0] + dx * len * 0.52 + sx, at[1] + h * 0.92, at[2] + dz * len * 0.52 + sz]],
        [[at[0] + dx * len * 0.82 - sx * 0.6, at[1] + h * 0.65, at[2] + dz * len * 0.82 - sz * 0.6], [at[0] + dx * len * 0.82 + sx * 0.6, at[1] + h * 0.65, at[2] + dz * len * 0.82 + sz * 0.6]],
        [[at[0] + dx * len, at[1] + h * 0.2, at[2] + dz * len], [at[0] + dx * len + sx * 0.08, at[1] + h * 0.2, at[2] + dz * len + sz * 0.08]],
      ], 0.0026),
      (_x, py) => shade(col, 0.85 + Math.min(0.3, ((py - at[1]) / h) * 0.3)),
    );
  }
}

/** A spotted red-capped toadstool with cream stem, gill rim & sculpted cap spots. */
function mushroom(k: Kit, at: V3, r: number, tiltX = 0, tiltZ = 0): void {
  k.group({ x: at[0], y: at[1], z: at[2], rx: tiltX, rz: tiltZ }, () => {
    k.add(lathe([[r * 0.38, -0.045], [r * 0.32, -0.025], [r * 0.3, -0.01], [r * 0.36, 0.012]], 20, { ends: ["open", "open"] }), 0xf0e4cc);
    k.add(lathe([[r * 0.92, 0.002], [r * 0.78, -0.002], [r * 0.55, -0.004], [r * 0.34, 0.002]], 24, { ends: ["open", "open"] }), 0xd9c7a6);
    k.add(
      lathe([[r, 0], [r * 0.97, r * 0.2], [r * 0.9, r * 0.42], [r * 0.72, r * 0.68], [r * 0.48, r * 0.84], [r * 0.24, r * 0.92]], 32, { ends: [0, 0.004] }),
      (x, y, z) => {
        const spot = Math.sin(x * 160) * Math.cos(z * 160) + Math.sin(y * 140);
        return y > r * 0.25 && spot > 1.35 ? CAP_SPOT : CAP_RED;
      },
      { crisp: true },
    );
  });
}

/** A cluster of layered curved broadleaves forming a dense sapling crown. */
function leafCluster(k: Kit, center: V3, radius: number, leaves: number, seed: number): void {
  k.add(
    rough(shape.rock(1, 3), 0.2, seed),
    (px, py, pz, n) => shade(n.y > 0.1 ? LEAF_LIGHT : LEAF_DARK, 0.88 + grain(px, py, pz) * 0.2),
    { x: center[0], y: center[1], z: center[2], s: [radius * 0.85, radius * 0.72, radius * 0.85], facet: true, crisp: true },
  );
  for (let i = 0; i < leaves; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / leaves);
    const theta = i * 2.39996 + seed;
    const nx = Math.sin(phi) * Math.cos(theta);
    const ny = Math.cos(phi) * 0.78;
    const nz = Math.sin(phi) * Math.sin(theta);
    const p: V3 = [center[0] + nx * radius * 0.72, center[1] + ny * radius * 0.64, center[2] + nz * radius * 0.72];
    const lw = radius * 0.36;
    const ll = radius * 0.56;
    const tx = -nz;
    const tz = nx;
    const lenT = Math.hypot(tx, tz) || 1;
    const sx = (tx / lenT) * lw;
    const sz = (tz / lenT) * lw;
    const col = ny > 0.2 ? LEAF_LIGHT : ny > -0.15 ? GRASS : LEAF_DARK;
    k.add(
      sheet([
        [[p[0] - sx * 0.35, p[1], p[2] - sz * 0.35], [p[0] + sx * 0.35, p[1], p[2] + sz * 0.35]],
        [[p[0] + nx * ll * 0.3 - sx * 0.9, p[1] + ny * ll * 0.3 + 0.006, p[2] + nz * ll * 0.3 - sz * 0.9], [p[0] + nx * ll * 0.3 + sx * 0.9, p[1] + ny * ll * 0.3 + 0.006, p[2] + nz * ll * 0.3 + sz * 0.9]],
        [[p[0] + nx * ll * 0.68 - sx * 0.85, p[1] + ny * ll * 0.68 + 0.008, p[2] + nz * ll * 0.68 - sz * 0.85], [p[0] + nx * ll * 0.68 + sx * 0.85, p[1] + ny * ll * 0.68 + 0.008, p[2] + nz * ll * 0.68 + sz * 0.85]],
        [[p[0] + nx * ll, p[1] + ny * ll - 0.004, p[2] + nz * ll], [p[0] + nx * ll + sx * 0.08, p[1] + ny * ll - 0.004, p[2] + nz * ll + sz * 0.08]],
      ], 0.0028),
      col,
    );
  }
}

function buildEarthElemental(k: Kit): void {
  k.part("chest", [0, 0.24, 0], () => {
    // High-resolution layered soil mound (96 sides, 68 smooth rings).
    const profile = [
      [0.22, 0.13],
      [0.33, 0.2],
      [0.385, 0.31],
      [0.385, 0.42],
      [0.35, 0.53],
      [0.295, 0.64],
      [0.215, 0.74],
      [0.115, 0.805],
    ] as const;
    k.add(
      earthStrata(sweep(smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w, h: w })), 110), { sides: 140, ends: [0.02, 0.02] }), 0.02, 2),
      soilPaint,
      { z: -0.03, s: [1, 1, 0.86], facet: true, crisp: true },
    );

    // Sculpted hanging earth clods under the mound's lower apron + trailing rootlets.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.2;
      const cx = Math.sin(a) * 0.305;
      const cy = 0.185 + grain(i, 1, 2) * 0.03;
      const cz = Math.cos(a) * 0.255 - 0.03;
      boulder(k, [cx, cy, cz], 0.056 + grain(i, 2, 3) * 0.02, DARK, i, 3);
      if (i % 2 === 0) {
        root(k, [[cx, cy, cz], [cx * 1.05, cy - 0.055, cz * 1.05], [cx * 1.02, cy - 0.1, cz * 1.04]], 0.012, 12, 12, 0.2, 0.06);
      }
    }

    // Embedded granite boulders & stone outcrops sticking cleanly out of the mound.
    for (const [at, sz, sd, dt] of [
      [[-0.29, 0.47, 0.13], [0.085, 0.07, 0.075], 4, 4],
      [[-0.24, 0.41, 0.17], [0.045, 0.038, 0.042], 44, 3],
      [[0.2, 0.27, 0.255], [0.075, 0.06, 0.06], 5, 4],
      [[0.25, 0.32, 0.21], [0.04, 0.034, 0.036], 45, 3],
      [[0.13, 0.63, -0.24], [0.1, 0.075, 0.07], 6, 4],
      [[-0.12, 0.3, -0.3], [0.08, 0.065, 0.065], 7, 4],
      [[0.04, 0.34, -0.32], [0.048, 0.042, 0.045], 46, 3],
      [[-0.18, 0.6, -0.2], [0.052, 0.045, 0.048], 47, 3],
      [[0.27, 0.48, -0.15], [0.056, 0.046, 0.05], 48, 3],
    ] as const) {
      boulder(k, at as V3, sz as V3, ROCK, sd, dt);
    }

    // Broad earthen shoulders topped with curved 3D grass tufts & embedded rock shards.
    both((s) => {
      k.add(earthStrata(shape.rock(1, 4), 0.12, 11 + s), soilPaint, {
        x: s * 0.33, y: 0.56, z: 0.01, s: [0.15, 0.135, 0.15], facet: true, crisp: true,
      });
      boulder(k, [s * 0.37, 0.61, -0.05], [0.048, 0.04, 0.044], ROCK, 15 + s, 3);
      tuft(k, [s * 0.35, 0.675, 0.03], 1.25, 30);
      fern(k, [s * 0.28, 0.68, -0.06], 0.85, 16);
    });

    // Face hollow, clean craggy granite brow ledge, glowing lime eyes, soil cheeks & stone-toothed moving jaw.
    k.part("head", [0, 0.6, 0.1], () => {
      k.add(sweep([{ at: [0, 0.555, 0.215], w: 0.168, h: 0.068 }, { at: [0, 0.55, 0.278], w: 0.146, h: 0.054 }], { sides: 36, ends: ["open", 0.0] }), 0x251a12);
      k.add(
        rough(
          sweep(
            smooth([
              { at: [-0.21, 0.595, 0.19], w: 0.035, h: 0.055 },
              { at: [-0.1, 0.632, 0.265], w: 0.04, h: 0.072 },
              { at: [0.02, 0.612, 0.286], w: 0.036, h: 0.072 },
              { at: [0.12, 0.636, 0.26], w: 0.042, h: 0.072 },
              { at: [0.21, 0.595, 0.19], w: 0.033, h: 0.055 },
            ], 28),
            { sides: 24, ends: [0.02, 0.02], side: [0, 1, 0] },
          ),
          0.014,
          3,
        ),
        (x, y, z) => shade(ROCK, 0.9 + grain(x, y, z) * 0.2),
        { facet: true, crisp: true },
      );
      boulder(k, [-0.12, 0.665, 0.24], [0.042, 0.032, 0.036], ROCK, 31, 2);
      boulder(k, [0.11, 0.668, 0.24], [0.04, 0.03, 0.035], ROCK, 32, 2);
      tuft(k, [-0.07, 0.675, 0.22], 0.75, 12);
      tuft(k, [0.08, 0.68, 0.21], 0.7, 12);

      // Large glowing lime-green eyes inside the dark hollow.
      both((s) => {
        k.add(new SphereGeometry(0.035, 22, 16), EYE, { x: s * 0.075, y: 0.56, z: 0.272, s: [1.1, 0.85, 0.5], glow: true });
        k.add(new SphereGeometry(0.018, 16, 12), EYE_CORE, { x: s * 0.075, y: 0.56, z: 0.286, s: [1.0, 0.78, 0.45], glow: true });
      });

      // Soil cheek ridges flanking the mouth hollow.
      k.add(
        rough(
          sweep(
            smooth([
              { at: [-0.17, 0.49, 0.225], w: 0.032 },
              { at: [-0.06, 0.478, 0.285], w: 0.039 },
              { at: [0.07, 0.484, 0.285], w: 0.037 },
              { at: [0.17, 0.495, 0.225], w: 0.032 },
            ], 24),
            { sides: 24, ends: [0.02, 0.02], side: [0, 1, 0] },
          ),
          0.012,
          5,
        ),
        SOIL,
        { facet: true },
      );

      // Moving jaw with 8 jagged sculpted granite teeth & root-beard chin rim.
      k.part("jaw", [0, 0.43, 0.2], () => {
        for (let i = 0; i < 6; i++) {
          const tx = (i - 2.5) * 0.052;
          const ty = 0.4 + (i % 2) * 0.012 + Math.abs(i - 2.5) * 0.008;
          const tz = 0.305 - Math.abs(i - 2.5) * 0.014;
          boulder(k, [tx, ty, tz], 0.032, shade(ROCK, 1.12), i + 20, 2);
          k.add(rough(shape.cone(0.016, 0.034, 12), 0.004, i + 40), shade(ROCK, 1.24), { x: tx, y: ty + 0.028, z: tz + 0.004, facet: true });
        }
        root(k, [[-0.14, 0.42, 0.22], [-0.05, 0.38, 0.29], [0.05, 0.38, 0.29], [0.14, 0.42, 0.22]], 0.022, 16, 22, 0.7);
      });
    });

    // Rich branching surface root network across the front, sides, and back of the mound.
    root(k, [[-0.05, 0.77, 0.06], [-0.17, 0.69, 0.17], [-0.25, 0.55, 0.2], [-0.27, 0.36, 0.23], [-0.2, 0.22, 0.27]], 0.029, 20, 32);
    root(k, [[-0.17, 0.69, 0.17], [-0.11, 0.64, 0.25], [-0.07, 0.58, 0.28]], 0.015, 14, 16, 0.2);
    root(k, [[-0.25, 0.55, 0.2], [-0.2, 0.46, 0.26], [-0.14, 0.38, 0.29]], 0.013, 14, 14, 0.2);
    root(k, [[0.06, 0.76, 0.06], [0.2, 0.68, 0.16], [0.28, 0.5, 0.2], [0.335, 0.34, 0.16]], 0.026, 20, 30);
    root(k, [[0.2, 0.68, 0.16], [0.25, 0.61, 0.22], [0.22, 0.52, 0.26]], 0.014, 14, 16, 0.2);
    root(k, [[0.28, 0.5, 0.2], [0.34, 0.42, 0.11], [0.36, 0.34, 0.04]], 0.013, 14, 14, 0.2);
    root(k, [[0.02, 0.78, -0.1], [0.05, 0.64, -0.26], [-0.02, 0.45, -0.36], [0.04, 0.27, -0.34]], 0.031, 20, 32);
    root(k, [[0.05, 0.64, -0.26], [0.15, 0.54, -0.27], [0.22, 0.43, -0.23]], 0.015, 14, 16, 0.2);
    root(k, [[-0.08, 0.76, -0.08], [-0.21, 0.62, -0.2], [-0.29, 0.42, -0.22], [-0.27, 0.26, -0.2]], 0.027, 20, 30);
    root(k, [[-0.02, 0.45, -0.36], [-0.11, 0.38, -0.33], [-0.15, 0.3, -0.31]], 0.014, 14, 14, 0.2);

    // Young tree (`x1`) with gnarled bark-furrowed trunk, 5 spreading branches, and lush multi-leaf canopy sprays.
    k.part("x1", [0.03, 0.79, -0.05], () => {
      root(k, [[0.03, 0.77, -0.05], [0.055, 0.88, -0.07], [0.03, 0.97, -0.09], [0.05, 1.07, -0.1]], 0.04, 24, 28, 0.48, 0.12);
      for (const [dx, dz] of [[-0.05, 0.04], [0.05, 0.03], [0.02, -0.05], [-0.04, -0.04]] as const) {
        root(k, [[0.03, 0.82, -0.05], [0.03 + dx, 0.79, -0.05 + dz], [0.03 + dx * 1.8, 0.76, -0.05 + dz * 1.8]], 0.018, 12, 12, 0.25);
      }
      root(k, [[0.04, 0.92, -0.08], [0.11, 0.99, -0.06], [0.16, 1.06, -0.05]], 0.018, 16, 16);
      root(k, [[0.045, 0.94, -0.08], [-0.02, 1.0, -0.08], [-0.06, 1.05, -0.08]], 0.016, 16, 16);
      root(k, [[0.042, 0.98, -0.09], [0.06, 1.03, -0.15], [0.08, 1.08, -0.18]], 0.014, 14, 14);
      root(k, [[0.044, 0.96, -0.08], [0.01, 1.02, -0.03], [-0.01, 1.07, 0.01]], 0.013, 14, 14);

      leafCluster(k, [0.04, 1.125, -0.1], 0.116, 84, 1);
      leafCluster(k, [0.16, 1.075, -0.05], 0.082, 56, 2);
      leafCluster(k, [-0.06, 1.06, -0.08], 0.08, 56, 3);
      leafCluster(k, [0.075, 1.09, -0.185], 0.072, 48, 4);
      leafCluster(k, [-0.01, 1.09, 0.01], 0.066, 48, 5);
    });

    // Rich 3D grass clumps, fern rosettes, wildflowers & spotted red-capped mushrooms across the upper turf.
    for (const [x, y, z, s] of [
      [-0.1, 0.8, 0.05, 1.3],
      [0.13, 0.77, 0.03, 1.15],
      [-0.17, 0.74, -0.08, 1.2],
      [0.17, 0.72, -0.13, 1.15],
      [0, 0.8, 0.1, 1.1],
      [-0.02, 0.77, -0.19, 1.2],
      [-0.22, 0.69, 0.08, 1.05],
      [0.21, 0.68, 0.1, 1.0],
      [-0.09, 0.75, -0.22, 1.05],
    ] as const) {
      tuft(k, [x, y, z], s, 30);
    }
    fern(k, [0.11, 0.78, -0.04], 0.95, 18);
    fern(k, [-0.06, 0.78, -0.12], 0.9, 18);
    mushroom(k, [-0.235, 0.7, 0.05], 0.036, 0.1, 0.2);
    mushroom(k, [-0.265, 0.665, 0.0], 0.026, -0.1, 0.28);
    mushroom(k, [-0.21, 0.68, -0.02], 0.021, -0.15, 0.12);
    mushroom(k, [0.22, 0.7, -0.08], 0.028, 0.12, -0.22);
    for (const [fx, fy, fz] of [[-0.18, 0.73, 0.09], [-0.15, 0.75, 0.07], [0.18, 0.72, 0.04]] as const) {
      k.add(new SphereGeometry(0.011, 10, 8), 0xffe46b, { x: fx, y: fy + 0.025, z: fz });
    }

    // Arms (`armR`/`foreR`, `armL`/`foreL`): 4 intertwined bark-grooved roots + clutching root claws gripping stratified boulder fists.
    both((s) => {
      const shoulder: V3 = [s * 0.35, 0.54, 0.02];
      const elb: V3 = [s * 0.47, 0.37, -0.01];
      const hand: V3 = [s * 0.45, 0.17, 0.13];
      k.part(s > 0 ? "armL" : "armR", shoulder, () => {
        for (let i = 0; i < 4; i++) {
          const o = (t: number): V3 => [Math.cos(i * 1.57 + t) * 0.032, 0, Math.sin(i * 1.57 + t) * 0.032];
          const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
          root(k, [add(shoulder, o(0)), add([s * 0.42, 0.46, 0.0], o(1.4)), add(elb, o(2.6))], 0.038, 26, 36, 0.9, 0.09);
        }
        boulder(k, [elb[0] - s * 0.01, elb[1], elb[2] - 0.025], [0.048, 0.044, 0.042], ROCK, 60 + s, 4);

        k.part(s > 0 ? "foreL" : "foreR", elb, () => {
          for (let i = 0; i < 4; i++) {
            const o = (t: number, r: number): V3 => [Math.cos(i * 1.57 + t) * r, Math.sin(i * 1.57 + t) * r * 0.4, Math.sin(i * 1.57 + t) * r];
            const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
            root(
              k,
              [
                add(elb, o(2.6, 0.032)),
                add([s * 0.475, 0.27, 0.05], o(3.6, 0.038)),
                add(hand, o(4.6, 0.078)),
                add([hand[0], hand[1] - 0.075, hand[2] + 0.045], o(4.9, 0.102)),
              ],
              0.036,
              26,
              40,
              0.42,
              0.09,
            );
          }
          for (let c = 0; c < 4; c++) {
            const a = -0.9 + c * 0.6;
            const bx = hand[0] + s * Math.cos(a) * 0.09;
            const bz = hand[2] + 0.03 + Math.sin(a) * 0.095;
            root(
              k,
              [
                [hand[0] + s * 0.02, hand[1] + 0.045, hand[2]],
                [bx * 0.99, hand[1] + 0.02, bz + 0.02],
                [bx, hand[1] - 0.055, bz + 0.03],
              ],
              0.02,
              18,
              20,
              0.3,
              0.08,
            );
          }
          k.add(
            rough(shape.rock(1, 4), 0.14, 40 + s),
            (x, y, z, n) => (n.y > 0.62 && grain(x, y, z, 42) < 0.45 ? shade(GRASS, 0.9) : shade(ROCK, 0.9 + grain(x, y, z) * 0.2)),
            { x: hand[0], y: hand[1] - 0.025, z: hand[2] + 0.03, s: [0.115, 0.105, 0.12], facet: true, crisp: true },
          );
          boulder(k, [hand[0] + s * 0.05, hand[1] - 0.02, hand[2] + 0.09], [0.052, 0.046, 0.046], shade(ROCK, 0.92), 48 + s, 4);
        });
      });
    });
  });

  // Two packed-earth root-stump legs (`legR`, `legL`) with embedded stones & forked spreading root toes.
  both((s) =>
    k.part(s > 0 ? "legL" : "legR", [s * 0.15, 0.25, 0], () => {
      k.add(
        earthStrata(lathe([[0.13, 0.03], [0.12, 0.1], [0.135, 0.2], [0.11, 0.27]], 80, { ends: [0.01, 0.01] }), 0.015, 7 + s),
        soilPaint,
        { x: s * 0.155, z: 0.01, facet: true, crisp: true },
      );
      boulder(k, [s * 0.19, 0.16, 0.1], [0.046, 0.038, 0.042], ROCK, 70 + s, 4);
      for (const a of [-1.1, -0.45, 0.15, 0.8, 1.9, 3.0, 4.1]) {
        const rx = s * 0.155;
        const mx = rx + Math.sin(a) * 0.145;
        const mz = 0.01 + Math.cos(a) * 0.145;
        root(
          k,
          [
            [rx + Math.sin(a) * 0.08, 0.115, 0.01 + Math.cos(a) * 0.08],
            [mx, 0.052, mz],
            [rx + Math.sin(a) * 0.21, 0.016, 0.01 + Math.cos(a) * 0.21],
          ],
          0.032,
          16,
          16,
          0.32,
          0.08,
        );
        root(
          k,
          [
            [mx, 0.052, mz],
            [rx + Math.sin(a + 0.28) * 0.195, 0.014, 0.01 + Math.cos(a + 0.28) * 0.195],
          ],
          0.015,
          12,
          10,
          0.25,
          0.06,
        );
      }
      tuft(k, [s * 0.19, 0.11, 0.07], 0.65, 12);
    }),
  );
}

export const earthElemental: Finished = {
  gait: ORDINARY.gait,
  build: (k) => buildEarthElemental(k),
  plain: true,
};
