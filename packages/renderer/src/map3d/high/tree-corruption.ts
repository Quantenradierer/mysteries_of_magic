// High-detail corruption blight (docs/art/high-detail.md): six 6-sided curved thorns with pointed tips and barbed spurs,
// three secondary thorns in the gaps, grounded blight tendrils, and a faceted glowing fissure cluster.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry, type Paint } from "../kit";
import { blend, crystal, cut, gleam, rnd, shade } from "../places/parts";
import { corruptionModel } from "../places/trees";
import { smooth, sweep, type V3 } from "../shapes";

export const limit = 600;

export const low = (_banner: number): ModelGeometry => corruptionModel();

/** Returns the upper visible facets of an icosahedron rock, omitting buried bottom triangles. */
function upperRock(r: number, minCenterY: number): BufferGeometry {
  const flat = cut(new IcosahedronGeometry(r, 0));
  const pos = flat.getAttribute("position");
  const norm = flat.getAttribute("normal");
  const keptPos: number[] = [];
  const keptNorm: number[] = [];
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    if ((a.y + b.y + c.y) / 3 < minCenterY) continue;
    for (let k = 0; k < 3; k++) {
      keptPos.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      keptNorm.push(norm.getX(i + k), norm.getY(i + k), norm.getZ(i + k));
    }
  }
  flat.dispose();
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(new Float32Array(keptPos), 3));
  out.setAttribute("normal", new BufferAttribute(new Float32Array(keptNorm), 3));
  return out;
}

export const high = (_banner: number): ModelGeometry => {
  const k = new Kit();
  const mainAngles: number[] = [];

  // Six main curved claws with pointed tips and lateral barbed spurs.
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rnd(i, 51) * 0.5;
    mainAngles.push(a);
    const [c, s, r, h] = [Math.cos(a), Math.sin(a), 0.07 + rnd(i, 52) * 0.05, 0.15 + rnd(i, 53) * 0.15];
    const thorn: Paint = (_x, y) => blend(0x583b66, 0xd0a8e0, Math.max(0, y / h) ** 1.35);
    const pts = smooth(
      [
        { at: [c * r, -0.08, s * r], w: 0.034 },
        { at: [c * r * 1.55, h * 0.36, s * r * 1.55], w: 0.023 },
        { at: [c * r * 1.5 - s * 0.012, h * 0.75, s * r * 1.5 + c * 0.012], w: 0.013 },
        { at: [c * r * 0.85 - s * 0.03, h * 1.12, s * r * 0.85 + c * 0.03], w: 0.0025 },
      ],
      5,
    );
    k.add(sweep(pts, { sides: 6, ends: ["open", 0.012], side: [-s, 0, c] }), thorn);

    // A barbed spur jutting from the outer curve of each claw.
    const base = pts[2]!.at;
    const sideDir = i % 2 === 0 ? 1 : -1;
    const sa = a + sideDir * 0.75;
    const [sc, ss] = [Math.cos(sa), Math.sin(sa)];
    const spurTip: V3 = [base[0] + sc * 0.042, base[1] + 0.036, base[2] + ss * 0.042];
    k.add(
      sweep(
        [
          { at: base, w: 0.01 },
          { at: spurTip, w: 0.002 },
        ],
        { sides: 3, ends: ["open", 0.009], side: [-ss, 0, sc] },
      ),
      thorn,
    );
  }

  const midAngle = (i: number): number => {
    const a = mainAngles[i]!;
    let b = mainAngles[(i + 1) % 6]!;
    if (b < a) b += Math.PI * 2;
    return (a + b) / 2;
  };

  // Three smaller secondary thorns placed mid-gap between pairs of main claws.
  for (const idx of [0, 2, 4] as const) {
    const a = midAngle(idx);
    const [c, s, r, h] = [Math.cos(a), Math.sin(a), 0.075 + rnd(idx, 61) * 0.025, 0.1 + rnd(idx, 62) * 0.06];
    const thorn: Paint = (_x, y) => blend(0x523760, 0xc49ad4, Math.max(0, y / h) ** 1.3);
    k.add(
      sweep(
        smooth(
          [
            { at: [c * r, -0.05, s * r], w: 0.019 },
            { at: [c * r * 1.42, h * 0.5, s * r * 1.42], w: 0.0115 },
            { at: [c * r * 1.05 + s * 0.014, h * 1.05, s * r * 1.05 - c * 0.014], w: 0.002 },
          ],
          4,
        ),
        { sides: 4, ends: ["open", 0.009], side: [-s, 0, c] },
      ),
      thorn,
    );
  }

  // Three dark gnarled blight tendrils hugging the earth (centered at y <= 0.002 so they never float).
  for (const idx of [1, 3, 5] as const) {
    const a = midAngle(idx);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.add(
      sweep(
        [
          { at: [c * 0.036, 0.002, s * 0.036], w: 0.015, h: 0.012 },
          { at: [c * 0.105 - s * 0.014, 0.001, s * 0.105 + c * 0.014], w: 0.011, h: 0.009 },
          { at: [c * 0.165 + s * 0.01, -0.018, s * 0.165 - c * 0.01], w: 0.004, h: 0.004 },
        ],
        { sides: 4, ends: ["open", "open"], side: [-s, 0, c] },
      ),
      (_x, y) => shade(0x4b3358, 0.9 + Math.max(0, y + 0.01) * 10),
    );
  }

  // Glowing faceted central fissure cluster and jagged crystal shards (open bases, no buried faces).
  k.add(upperRock(0.056, -0.012), gleam((_x, y) => (y > 0.016 ? 0xf6baff : 0xa030d4), 0.38), {
    y: 0.016,
    s: [1.22, 0.9, 1.05],
    ry: 0.4,
    glow: true,
  });
  for (const [x, z, r, h, rx, rz] of [
    [0.068, 0.028, 0.02, 0.056, 0.18, -0.35],
    [-0.052, 0.062, 0.022, 0.064, 0.3, 0.25],
    [-0.028, -0.07, 0.018, 0.05, -0.35, 0.15],
    [0.028, -0.044, 0.015, 0.044, -0.25, -0.2],
  ] as const) {
    k.add(cut(crystal(r, h, 3, 0.48)), gleam((_px, py) => blend(0xa634da, 0xf6beff, py / h), 0.35), {
      x,
      y: -0.006,
      z,
      rx,
      rz,
      ry: x * 25,
      glow: true,
    });
  }

  const m = k.build();
  bakeShade(m.lit);
  return m;
};
