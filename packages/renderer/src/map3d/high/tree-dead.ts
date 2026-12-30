// High-detail dead tree (docs/art/high-detail.md): flared buttresses and gnarled surface roots, smooth curved trunk,
// trunk-anchored branches with four-sided lower limbs and pointed secondary forks.
import { BufferAttribute } from "three";
import { bakeShade } from "../bake";
import { Kit, type ModelGeometry, type Paint } from "../kit";
import { blend, rnd, shade } from "../places/parts";
import { treeModel } from "../places/trees";
import { smooth, sweep, type V3 } from "../shapes";

export const limit = 192;

export const low = (_banner: number): ModelGeometry => treeModel("dead");

const WOOD: Paint = (x, y, z) =>
  shade(blend(0x82705c, 0xd8cab2, y / 0.5), 0.9 + rnd(Math.round(x * 300) + 90, Math.round((y + z) * 200) + 90) * 0.18);

/** Samples the curved trunk centerline at height `y` so branches join solidly without offset gaps. */
function trunkCenter(trunk: readonly { at: V3 }[], y: number): V3 {
  for (let i = 1; i < trunk.length; i++) {
    const [a, b] = [trunk[i - 1]!.at, trunk[i]!.at];
    if (y <= b[1] || i === trunk.length - 1) {
      const t = Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1])));
      return [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t];
    }
  }
  return [0, y, 0];
}

export const high = (_banner: number): ModelGeometry => {
  const k = new Kit();
  const spine = smooth(
    [
      { at: [0, -0.06, 0], w: 0.064 },
      { at: [0.012, 0.06, 0], w: 0.03 },
      { at: [-0.02, 0.27, 0.012], w: 0.022 },
      { at: [0.03, 0.46, 0], w: 0.005 },
    ],
    5,
  );
  const trunk = sweep(spine, { sides: 6, ends: ["open", 0.02] });
  const pos = trunk.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < 6; i += 2) {
    pos.setX(i, pos.getX(i) * 1.22);
    pos.setZ(i, pos.getZ(i) * 1.22);
  }
  trunk.computeVertexNormals();
  k.add(trunk, WOOD);

  // Two gnarled surface roots flowing out from the flared buttress base into the earth.
  for (const [a, len] of [[Math.PI * 0.67, 0.084], [Math.PI * 1.33, 0.082]] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    k.add(
      sweep(
        [
          { at: [c * 0.02, 0.022, s * 0.02], w: 0.018 },
          { at: [c * len, -0.038, s * len], w: 0.004 },
        ],
        { sides: 3, ends: ["open", "open"], side: [-s, 0, c] },
      ),
      WOOD,
    );
  }

  // Six main limbs: three thicker 4-sided lower limbs and three 3-sided upper branches, plus three pointed forks.
  const twigs: readonly [y0: number, a: number, long: number, up: number, sides: 3 | 4, forkTurn: number | null][] = [
    [0.17, 0.5, 0.17, 0.12, 4, 0.85],
    [0.23, 3.5, 0.2, 0.13, 4, -0.85],
    [0.3, 2.2, 0.13, 0.11, 4, 0.9],
    [0.33, 5.2, 0.12, 0.09, 3, null],
    [0.2, 4.6, 0.12, 0.08, 3, null],
    [0.38, 0.9, 0.075, 0.06, 3, null],
  ];

  for (const [i, [y0, a, long, up, sides, forkTurn]] of twigs.entries()) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [x0, , z0] = trunkCenter(spine, y0);
    const mid: V3 = [x0 + c * long * 0.58, y0 + up * 0.45, z0 + s * long * 0.58];
    const tip: V3 = [x0 + c * long * 0.85, y0 + up, z0 + s * long * 0.85];
    const line = i === 5
      ? [{ at: [x0, y0, z0] as V3, w: 0.013 }, { at: tip, w: 0.003 }]
      : [{ at: [x0, y0, z0] as V3, w: 0.017 }, { at: mid, w: 0.01 }, { at: tip, w: 0.003 }];
    k.add(sweep(line, { sides, ends: ["open", 0.015], side: [-s, 0, c] }), WOOD);

    if (forkTurn !== null) {
      const [e, f] = [Math.cos(a + forkTurn), Math.sin(a + forkTurn)];
      k.add(
        sweep(
          [
            { at: mid, w: 0.0075 },
            { at: [mid[0] + e * long * 0.36, mid[1] + up * 0.6, mid[2] + f * long * 0.36], w: 0.002 },
          ],
          { sides: 3, ends: ["open", 0.01], side: [-f, 0, e] },
        ),
        WOOD,
      );
    }
  }

  const m = k.build();
  bakeShade(m.lit);
  return m;
};
