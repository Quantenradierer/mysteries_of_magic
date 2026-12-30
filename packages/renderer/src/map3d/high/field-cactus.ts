// High-detail battlefield saguaro cactus (limit 2,000): deeply fluted 3D ribs on trunk and curved arms,
// areole pads with clustered pale spines, layered pink desert blossoms with golden stamens, and base pebbles.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { boulder } from "../places/parts";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;

/** Builds a ribbed sweep geometry where alternating vertices form ridges and recessed grooves. */
function ribbedSweep(rings: readonly Ring[], ribCount: number, depth: number, capH: number, side: V3 = [1, 0, 0]): ReturnType<typeof sweep> {
  const sides = ribCount * 2;
  const g = sweep(rings, { sides, ends: ["open", capH], side });
  const p = g.getAttribute("position");
  const centers = rings.map((r) => r.at);
  for (let r = 0; r < rings.length; r++) {
    const [cx, cy, cz] = centers[r]!;
    const taper = r === rings.length - 1 ? 0.45 : r === 0 ? 0.6 : 1;
    for (let i = 0; i < sides; i++) {
      const idx = r * sides + i;
      const [vx, vy, vz] = [p.getX(idx), p.getY(idx), p.getZ(idx)];
      const factor = i % 2 === 0 ? 1 + depth * taper : 1 - depth * taper;
      p.setXYZ(idx, cx + (vx - cx) * factor, cy + (vy - cy) * factor, cz + (vz - cz) * factor);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Colours ribs by radial groove vs sunlit ridge around the vertical axis. */
const ribPaint = (cx: number, cz: number, ribCount: number): Paint =>
  (x, y, z, n) => {
    const a = Math.atan2(z - cz, x - cx);
    const rib = Math.cos(a * ribCount);
    const base = between(0x417a40, 0x72b868, 0.48 + rib * 0.42 + n.y * 0.16);
    const speck = 0.94 + chance(Math.round((x + 1) * 60), Math.round((y + z + 1) * 60)) * 0.12;
    return tone(base, speck);
  };

/** Adds a multi-layered desert cactus blossom with outer sepal cup, two petal rings, and golden stamens. */
function cactusFlower(k: Kit, x: number, y: number, z: number, scale = 1): void {
  k.group({ x, y, z, s: scale }, () => {
    // Bract cup at the base of the flower.
    k.add(lathe([[0.012, -0.008], [0.022, 0.006], [0.018, 0.014]], 7, { ends: ["open", "open"] }), 0x628c46);

    // Outer & inner rings of cupped petals (+x -> -x so top faces +Y).
    for (const [count, r, h, phase, col] of [
      [7, 0.042, 0.022, 0, 0xe84d8a],
      [5, 0.028, 0.028, 0.45, 0xff82b4],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + phase;
        const rows: V3[][] = [
          [[0.005, 0.005, 0.006], [0, 0.004, 0.005], [-0.005, 0.005, 0.006]],
          [[r * 0.36, h * 0.72, r * 0.56], [0, h * 0.58, r * 0.58], [-r * 0.36, h * 0.72, r * 0.56]],
          [[r * 0.24, h * 1.05, r * 0.94], [0, h * 0.95, r * 1.02], [-r * 0.24, h * 1.05, r * 0.94]],
        ];
        k.add(
          sheet(rows, 0),
          (_px, _py, pz) => (pz < r * 0.35 ? tone(col, 0.78) : pz > r * 0.8 ? tone(col, 1.15) : col),
          { ry: a, glow: true },
        );
      }
    }

    // Golden stamen ring and central pistil.
    k.add(lathe([[0.006, 0.012], [0.015, 0.024], [0.008, 0.032]], 7, { ends: ["open", 0.002] }), (_px, py) =>
      py > 0.026 ? 0xfff0a0 : 0xf4c842,
    );
  });
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("cactus");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Fluted 12-ribbed saguaro column.
    const trunkRings = smooth([
      { at: [0, -0.015, 0], w: 0.074 },
      { at: [0, 0.1, 0], w: 0.085 },
      { at: [0, 0.22, 0], w: 0.091 },
      { at: [0, 0.36, 0], w: 0.087 },
      { at: [0, 0.47, 0], w: 0.077 },
      { at: [0, 0.535, 0], w: 0.052 },
    ], 8);
    k.add(ribbedSweep(trunkRings, 12, 0.1, 0.022), ribPaint(0, 0, 12));

    // Two fluted 8-ribbed curving arms with constricted armpit joints.
    const addArm = (s: 1 | -1, y: number, top: number): void => {
      const armRings = smooth([
        { at: [s * 0.052, y, 0], w: 0.036 },
        { at: [s * 0.125, y + 0.002, 0], w: 0.046 },
        { at: [s * 0.185, y + 0.036, 0], w: 0.051 },
        { at: [s * 0.2, y + 0.1, 0], w: 0.048 },
        { at: [s * 0.2, top - 0.03, 0], w: 0.043 },
        { at: [s * 0.2, top, 0], w: 0.025 },
      ], 7);
      k.add(
        ribbedSweep(armRings, 8, 0.095, 0.014, [0, 0, 1]),
        (x, py, z, n) => {
          const local = py > y + 0.06 ? Math.atan2(z, x - s * 0.2) : Math.atan2(z, py - (y + 0.02));
          const rib = Math.cos(local * 8);
          return tone(between(0x417a40, 0x72b868, 0.48 + rib * 0.42 + n.y * 0.16), 0.94 + chance(Math.round((x + 1) * 60), Math.round(py * 60)) * 0.12);
        },
      );
    };
    addArm(1, 0.25, 0.46);
    addArm(-1, 0.17, 0.35);

    // Desert blossoms on crown and right arm, plus a cradled pink bud on the left arm.
    cactusFlower(k, 0, 0.556, 0, 1);
    cactusFlower(k, 0.2, 0.474, 0, 0.88);
    k.add(lathe([[0.008, 0.355], [0.014, 0.366]], 6, { ends: ["open", "open"] }), 0x628c46, { x: -0.2 });
    k.add(shape.rock(0.014), 0xf0609a, { x: -0.2, y: 0.371, s: [0.85, 1.35, 0.85], glow: true });

    // Clustered spine pairs on small tan areole cushions along the rib ridges of trunk & arms.
    for (let i = 0; i < 16; i++) {
      const ribIdx = (i * 5) % 12;
      const a = (ribIdx / 12) * TAU;
      const y = 0.075 + i * 0.027;
      const r = y < 0.22 ? 0.088 : y < 0.44 ? 0.094 : 0.083;
      const [ax, az] = [Math.cos(a) * r, Math.sin(a) * r];
      k.add(shape.gem(0.0055), 0xd8c494, { x: ax, y, z: az });
      for (const s of [-0.32, 0.32]) {
        k.add(shape.cone(0.0038, 0.028, 3), 0xf6eed0, {
          x: ax + Math.cos(a) * 0.005,
          y: y + s * 0.006,
          z: az + Math.sin(a) * 0.005,
          rz: -Math.PI / 2 + s * 0.45,
          ry: -a + s * 0.3,
        });
      }
    }
    for (const [cx, cy0, cy1] of [
      [0.2, 0.32, 0.44],
      [-0.2, 0.24, 0.33],
    ] as const) {
      for (let i = 0; i < 4; i++) {
        const a = ((i * 2) / 8) * TAU + 0.2;
        const y = cy0 + (i / 3) * (cy1 - cy0);
        const [ax, az] = [cx + Math.cos(a) * 0.048, Math.sin(a) * 0.048];
        k.add(shape.gem(0.0045), 0xd8c494, { x: ax, y, z: az });
        k.add(shape.cone(0.0032, 0.022, 3), 0xf6eed0, {
          x: ax + Math.cos(a) * 0.004,
          y,
          z: az + Math.sin(a) * 0.004,
          rz: -Math.PI / 2,
          ry: -a,
        });
      }
    }

    // Small desert stones and arid root collar around the base.
    for (const [x, z, r, seed] of [
      [0.095, 0.055, 0.04, 11],
      [-0.088, 0.068, 0.036, 22],
      [0.03, -0.095, 0.032, 33],
      [-0.075, -0.07, 0.028, 44],
    ] as const) {
      k.add(boulder(r, seed, 1, { sunk: 0.45, size: [1.15, 0.65, 1] }), 0xb5956c, { x, y: 0.005, z, ry: seed });
    }
  });
