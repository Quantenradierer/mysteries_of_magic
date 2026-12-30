// High-detail broadleaf tree (docs/art/high-detail.md): flared buttress roots, visible boughs under the crown,
// seven layered foliage clumps with smooth leaf normals and buried or ground-facing triangles removed.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from "three";
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry } from "../kit";
import { blend, leafage, rnd, shade } from "../places/parts";
import { treeModel } from "../places/trees";
import { sweep } from "../shapes";

const BARK = 0x8a6238;

export const limit = 264;

export const low = (_banner: number): ModelGeometry => treeModel("broadleaf");

interface Clump {
  x: number;
  y: number;
  z: number;
  r: number;
  sides: number;
  rows: number;
  ry: number;
}

const CLUMP_SCALE = [1.04, 0.94, 1.04] as const;

/** Builds a flared trunk whose bottom rings pull out into three buttress roots, plus four boughs. */
function buildTrunk(k: Kit): void {
  const trunk = sweep(
    [
      { at: [0, -0.06, 0], w: 0.052 },
      { at: [0.002, 0.02, 0], w: 0.03 },
      { at: [0.008, 0.12, 0.002], w: 0.022 },
      { at: [0.004, 0.22, 0], w: 0.017 },
    ],
    { sides: 6, ends: ["open", "open"] },
  );
  const pos = trunk.getAttribute("position") as BufferAttribute;
  for (let ring = 0; ring < 2; ring++) {
    const boost = ring === 0 ? 1.24 : 1.1;
    for (let i = 0; i < 6; i += 2) {
      const idx = ring * 6 + i;
      pos.setX(idx, pos.getX(idx) * boost);
      pos.setZ(idx, pos.getZ(idx) * boost);
    }
  }
  trunk.computeVertexNormals();
  k.add(trunk, (_x, y) => shade(BARK, 0.84 + y));

  for (const [x, y, z] of [
    [0.095, 0.24, 0.055],
    [-0.095, 0.245, -0.015],
    [-0.01, 0.235, 0.085],
    [0.025, 0.24, -0.085],
  ] as const) {
    k.add(
      sweep(
        [
          { at: [0.006, 0.115, 0], w: 0.013 },
          { at: [x * 0.8, y, z * 0.8], w: 0.0065 },
        ],
        { sides: 3, ends: ["open", "open"], side: [z, 0, -x] },
      ),
      shade(BARK, 0.94),
    );
  }
}

/**
 * Keeps smooth normals from `leafage`, while removing triangles strictly buried inside earlier-ordered clumps
 * or pointing steeply down into the ground.
 */
function cullClump(g: BufferGeometry, self: Clump, earlier: readonly Clump[], hideBottom = false): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();

  const mat = new Matrix4().makeRotationY(self.ry);
  mat.scale(new Vector3(...CLUMP_SCALE));
  mat.setPosition(self.x, self.y, self.z);

  const pos = flat.getAttribute("position");
  const norm = flat.getAttribute("normal");
  const keptPos: number[] = [];
  const keptNorm: number[] = [];
  const [a, b, c, e1, e2, fn] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];

  const insideEarlier = (p: Vector3): boolean =>
    earlier.some((o) => {
      const dx = (p.x - o.x) / CLUMP_SCALE[0];
      const dy = (p.y - o.y) / CLUMP_SCALE[1];
      const dz = (p.z - o.z) / CLUMP_SCALE[2];
      const safeR = o.r * 0.8;
      return dx * dx + dy * dy + dz * dz < safeR * safeR;
    });

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i).applyMatrix4(mat);
    b.fromBufferAttribute(pos, i + 1).applyMatrix4(mat);
    c.fromBufferAttribute(pos, i + 2).applyMatrix4(mat);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    fn.crossVectors(e1, e2).normalize();

    const buried = insideEarlier(a) && insideEarlier(b) && insideEarlier(c);
    const groundOnly = fn.y < -0.58 && a.y < self.y - self.r * 0.2 && b.y < self.y - self.r * 0.2 && c.y < self.y - self.r * 0.2;
    const innerBottom = hideBottom && fn.y < -0.15 && Math.max(a.y, b.y, c.y) < self.y - self.r * 0.35;
    if (buried || groundOnly || innerBottom) continue;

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
  buildTrunk(k);

  // Ordered outer-top first so the main dome culls beneath the crown tufts, and side clumps cull inside the main dome.
  const clumps: readonly Clump[] = [
    { x: 0.072, y: 0.378, z: 0.014, r: 0.078, sides: 7, rows: 2, ry: 5 * 1.3 },
    { x: -0.062, y: 0.374, z: 0.038, r: 0.076, sides: 7, rows: 2, ry: 6 * 1.3 },
    { x: 0, y: 0.34, z: -0.015, r: 0.142, sides: 8, rows: 3, ry: 0 },
    { x: 0.098, y: 0.264, z: 0.058, r: 0.104, sides: 7, rows: 3, ry: 1 * 1.3 },
    { x: -0.102, y: 0.27, z: -0.014, r: 0.104, sides: 7, rows: 3, ry: 2 * 1.3 },
    { x: -0.022, y: 0.26, z: 0.092, r: 0.094, sides: 7, rows: 3, ry: 3 * 1.3 },
    { x: 0.032, y: 0.268, z: -0.1, r: 0.094, sides: 7, rows: 3, ry: 4 * 1.3 },
  ];

  const green = (y: number, n: number): number => shade(blend(0x2a6227, 0x8cc850, (y - 0.17) / 0.32), 0.91 + n * 0.18);
  for (let i = 0; i < clumps.length; i++) {
    const cl = clumps[i]!;
    // Clump index 2 is the central dome: its lower underside is surrounded by the four side clumps and trunk.
    const g = cullClump(leafage(cl.r, cl.sides, cl.rows, 70 + i, i < 2 ? 0.13 : 0.18), cl, clumps.slice(0, i), i === 2);
    k.add(
      g,
      (px, py) => green(cl.y + py, rnd(Math.round(px * 90) + 50, Math.round(py * 90) + 50)),
      { x: cl.x, y: cl.y, z: cl.z, ry: cl.ry, s: CLUMP_SCALE },
    );
  }

  const m = k.build();
  bakeShade(m.lit);
  return m;
};
