// High-detail nightshade lode: layered veined rosette leaves, arching stems with calyx caps, fluted 5-lobed violet bells with golden stamens, flower buds, and glossy berries.
import { BufferAttribute, BufferGeometry } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { featureModel } from "../places";
import { around, blend, leafage, outward, rnd, shade, still } from "../places/parts";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";

/** Sculpted broad nightshade leaf with central midrib trough, arched profile, and tapered tip. */
function nightshadeLeaf(length: number, width: number, arch: number, tipY: number, thick = 0.0022): BufferGeometry {
  const row = (t: number, w: number, y: number): V3[] => [
    [w, y + w * 0.34, t],
    [w * 0.45, y + w * 0.12, t],
    [0, y, t],
    [-w * 0.45, y + w * 0.12, t],
    [-w, y + w * 0.34, t],
  ];
  return sheet(
    [
      row(0.008, width * 0.2, 0.018),
      row(length * 0.35, width * 0.92, arch * 0.82),
      row(length * 0.68, width * 0.84, arch * 0.86),
      row(length, width * 0.14, tipY),
    ],
    thick,
  );
}

/** Fluted 5-lobed bell blossom hanging down from y = 0.078 to y = 0. */
function flutedBell(): BufferGeometry {
  const g = lathe([[0.058, 0], [0.042, 0.022], [0.033, 0.052], [0.016, 0.08]], 15, { ends: ["open", 0.008] });
  const pos = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < 0.002) continue;
    const a = Math.atan2(z, x);
    const petal = Math.cos(a * 5);
    const low = Math.max(0, 1 - y / 0.065);
    const flare = 1 + petal * 0.16 * low;
    pos.setXYZ(i, x * flare, y - Math.max(0, petal) * 0.007 * (y < 0.012 ? 1 : 0), z * flare);
  }
  g.computeVertexNormals();
  return g;
}

function buildNightshade(k: Kit): void {
  // Low mossy soil mound grounding the central root crown, tucked cleanly into the earth.
  k.add(leafage(0.06, 10, 2, 17, 0.12), (_x, y) => blend(0x3f542e, 0x527a3e, y / 0.03 + 0.35), { y: -0.004, s: [1.08, 0.25, 1.08] });

  // Outer rosette of seven sculpted broad leaves + inner whorl of five younger leaves.
  around(7, 0.02, (x, z, a, i) => {
    const h = 0.085 + (i % 2) * 0.03;
    const tip = 0.03 + (i % 2) * 0.02;
    k.add(
      nightshadeLeaf(0.19, 0.052, h, tip, 0.0022),
      (px, _py, pz) => blend(i % 2 ? 0x437c39 : 0x376b32, i % 2 ? 0x67ac58 : 0x56964c, Math.min(1, Math.abs(px) / 0.048 + pz / 0.38)),
      { x, z, ry: outward(a) },
    );
  });
  around(5, 0.012, (x, z, a, i) => {
    k.add(
      nightshadeLeaf(0.115, 0.034, 0.095 + (i % 2) * 0.015, 0.065, 0.0018),
      i % 2 ? 0x62a852 : 0x519046,
      { x, z, ry: outward(a) },
    );
  }, 0.45);

  // Four arching stems with hooked pedicels, green calyx caps, fluted violet bells, and glowing golden stamens.
  around(4, 0.06, (x, z, a, i) => {
    const h = 0.24 + (i % 2) * 0.08;
    const [ex, ez] = [Math.cos(a) * 0.12, Math.sin(a) * 0.12];
    k.add(
      sweep(
        smooth(
          [
            { at: [x * 0.28, -0.005, z * 0.28], w: 0.012 },
            { at: [x * 0.68, h * 0.55, z * 0.68], w: 0.009 },
            { at: [x * 1.15, h * 0.96, z * 1.15], w: 0.0075 },
            { at: [x * 1.48, h + 0.014, z * 1.48], w: 0.0065 },
            { at: [ex, h - 0.01, ez], w: 0.0055 },
          ],
          6,
        ),
        { sides: 5, ends: ["open", "open"] },
      ),
      (_px, py) => blend(0x3f7536, 0x64a654, py / h),
    );
    // Star-shaped green calyx cap atop each blossom.
    k.add(lathe([[0.025, 0], [0.017, 0.012], [0.007, 0.022]], 5, { ends: ["open", 0] }), 0x4b8a42, { x: ex, y: h - 0.022, z: ez, ry: a });
    k.add(flutedBell(), (_x, y) => (y < 0.012 ? 0xe4b8ff : y < 0.036 ? 0x9c52e2 : 0x6325a4), { x: ex, y: h - 0.086, z: ez, ry: a, thin: 0.35 });
    k.add(shape.gem(0.013), 0xffe060, { x: ex, y: h - 0.084, z: ez, glow: true });
    // Tiny pollen anthers around the glowing pistil.
    for (let p = 0; p < 3; p++) {
      const pa = a + (p / 3) * Math.PI * 2;
      k.add(shape.gem(0.005), 0xfff3a8, { x: ex + Math.cos(pa) * 0.011, y: h - 0.086, z: ez + Math.sin(pa) * 0.011, glow: true });
    }
  }, 0.6);

  // Two hanging unopened violet buds on short side stems.
  around(2, 0.045, (x, z, a, i) => {
    const h = 0.145 + i * 0.035;
    const [bx, bz] = [Math.cos(a) * 0.085, Math.sin(a) * 0.085];
    k.add(
      sweep(smooth([{ at: [x * 0.3, 0, z * 0.3], w: 0.007 }, { at: [x * 1.1, h, z * 1.1], w: 0.005 }, { at: [bx, h - 0.012, bz], w: 0.004 }], 5), { sides: 4, ends: ["open", "open"] }),
      0x529246,
    );
    k.add(lathe([[0.006, 0], [0.017, 0.016], [0.014, 0.032], [0.005, 0.042]], 6, { ends: [0, 0] }), 0x7b36be, { x: bx, y: h - 0.052, z: bz });
  }, 2.1);

  // Glossy black-violet berries with green calyx crowns (matching ordinary ground depth min.y = -0.01).
  const berries: readonly [x: number, z: number, r: number][] = [
    [0.05, 0.12, 0.024],
    [-0.08, 0.1, 0.024],
    [0.12, 0.03, 0.024],
    [-0.02, 0.15, 0.024],
    [0.072, 0.112, 0.015],
    [-0.098, 0.082, 0.015],
    [-0.042, 0.142, 0.015],
  ];
  for (const [x, z, r] of berries) {
    k.add(leafage(r, 8, 2, Math.round(x * 100 + z * 50), 0.06), (_px, py) => blend(0x281b44, 0x5d448a, py / r / 2 + 0.45), { x, y: 0.014 * (r / 0.024), z, shine: 0.72 });
    k.add(lathe([[r * 0.45, 0], [r * 0.15, r * 0.35]], 4, { ends: ["open", 0] }), 0x457f3c, { x, y: 0.014 * (r / 0.024) + r * 0.75, z });
  }
  // Tiny subtle specular highlight glints on the main berries.
  for (const [x, z] of [[0.05, 0.12], [-0.08, 0.1], [0.12, 0.03], [-0.02, 0.15]] as const) {
    k.add(shape.gem(0.004), 0xc8b4f0, { x: x + 0.006, y: 0.029, z: z + 0.008, shine: 0.9 });
  }
  void rnd;
  void shade;
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("nightshade")!;
export const high = (_banner: number): ModelGeometry => still(buildNightshade);
