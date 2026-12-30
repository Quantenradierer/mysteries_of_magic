// High-detail pine tree (docs/art/high-detail.md): flared root base and nine cohesive, staggered bough tiers
// built directly by vertex index with natural bough length variation and zero unseen underside planes.
import { BufferAttribute, BufferGeometry } from "three";
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry } from "../kit";
import { blend, rnd, shade, TAU } from "../places/parts";
import { treeModel } from "../places/trees";
import { sweep } from "../shapes";

const BARK = 0x8a6238;

export const limit = 152;

export const low = (_banner: number): ModelGeometry => treeModel("pine");

/** One tier of pine boughs: a cone built by index whose alternating rim corners flare out into hanging bough tips. */
function skirt(r: number, h: number, sides: number, seed: number): BufferGeometry {
  const points: number[] = [0, h * 0.5, 0];
  const index: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const inner = i % 2;
    const f = inner ? 0.71 + rnd(i, seed + 5) * 0.04 : 1.0 + rnd(i, seed) * 0.14;
    const droop = inner ? h * 0.13 : -h * (0.08 + rnd(i, seed + 11) * 0.05);
    points.push(Math.cos(a) * r * f, -h * 0.5 + droop, Math.sin(a) * r * f);
    index.push(0, 1 + ((i + 1) % sides), 1 + i);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Flared pine trunk with three buttress roots anchoring into the ground. */
function buildTrunk(k: Kit): void {
  const trunk = sweep(
    [
      { at: [0, -0.06, 0], w: 0.044 },
      { at: [0, 0.02, 0], w: 0.028 },
      { at: [0, 0.14, 0], w: 0.02 },
    ],
    { sides: 6, ends: ["open", "open"] },
  );
  const pos = trunk.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < 6; i += 2) {
    pos.setX(i, pos.getX(i) * 1.2);
    pos.setZ(i, pos.getZ(i) * 1.2);
  }
  trunk.computeVertexNormals();
  k.add(trunk, (_x, y) => shade(BARK, 0.84 + y * 0.9));
}

export const high = (_banner: number): ModelGeometry => {
  const k = new Kit();
  buildTrunk(k);

  const tierSides = [18, 16, 16, 16, 14, 14, 12, 10, 8] as const;
  const tiers = tierSides.length;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const [r, h, y] = [0.174 - 0.126 * t ** 0.92, 0.135 - 0.01 * t, 0.132 + 0.38 * t];
    const tip = blend(0x37803f, 0x8ccb78, t);
    const sides = tierSides[i]!;
    k.add(
      skirt(r, h, sides, 90 + i * 7),
      (px, py, pz) =>
        py > h * 0.45
          ? i === tiers - 1
            ? 0x9ad486
            : shade(tip, 0.62)
          : Math.hypot(px, pz) > r * 0.86
            ? shade(tip, 1.15)
            : shade(tip, 0.76),
      { y, ry: i * 1.15 },
    );
  }

  const m = k.build();
  bakeShade(m.lit);
  return m;
};
