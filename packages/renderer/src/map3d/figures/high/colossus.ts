// High-detail Colossus (docs/art/high-detail.md): tall classical dressed-stone statue off its plinth, with
// sculpted Corinthian helmet, 3D brow dentils and notched horsehair-stone crest, fluted limestone beard curls
// and glowing emerald eyes, heroic carved cuirass with central sunburst medallion and rear spinal relief,
// 4-tiered studded shoulder lames, fluted architectural limbs and vambraces, double-rowed medallion pteruges
// kilt, winged knee cops and anatomical greaves, articulated 3-joint stone fingers cradling a double-banded
// carved orb, stepped broken plinth bases, and lush 3D moss cushions and drapes.
import { BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import type { Finished } from "../finished";
import { fluted } from "../body";
import { between, blend, boulder, grain, rough } from "../nature";
import type { Dye } from "../pelt";
import { both, shade } from "../soldier";

const STONE = 0xd8d0ba;
const SHADOW = 0xa89f8a;
const DEEP_CRACK = 0x6f6858;
const MOSS = 0x7fa648;
const EYE = 0xa8ff8a;
const EYE_CORE = 0xdcffd2;

const ORDINARY = finished("colossus")!;

/** Clean dressed limestone: warm cream-ochre where sunlit, cool grey beneath, subtle masonry grain. */
const dressed: Dye = (x, y, z, n) =>
  shade(blend(blend(STONE, 0xf0e6c8, n.y * 0.8), 0xaaa79f, -n.y * 0.8), 0.94 + grain(x, y, z) * 0.1);

/** Pale limestone with natural moss growing on upward-facing carved ledges. */
const carved: Dye = (x, y, z, n) => {
  const patch = Math.sin(x * 16 + z * 12) + grain(x * 0.4, y * 0.4, z * 0.4, 2) * 0.5;
  return n.y > 0.56 && patch > 0.45 ? blend(STONE, MOSS, 0.84) : dressed(x, y, z, n);
};

/** Fast bevelled stone block via `sweep`. */
function slab(w: number, h: number, d: number, bevel = 0.008): BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  return sweep(
    [
      { at: [0, -h * 0.5, 0], w: Math.max(0.002, hw - bevel), h: Math.max(0.002, hd - bevel) },
      { at: [0, -h * 0.5 + bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5 - bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5, 0], w: Math.max(0.002, hw - bevel), h: Math.max(0.002, hd - bevel) },
    ],
    { sides: 8, ends: [bevel * 0.35, bevel * 0.35], square: 3.6, turn: Math.PI / 8 },
  );
}

/** A clean dressed architectural stone drum along `rings`. */
function drum(k: Kit, rings: readonly Ring[], paint: Paint = dressed, square = 3.2, sides = 20, fluteDepth = 0): void {
  let g = sweep(rings, { sides, ends: [0, 0], square, turn: Math.PI / sides });
  if (fluteDepth > 0) g = fluted(g, sides, () => fluteDepth);
  k.add(g, paint, { facet: true, crisp: true, shine: 0.12 });
}

/** Recessed stone ball-and-socket joint between statue blocks. */
const seam = (k: Kit, at: V3, w: number, h = w): void =>
  void k.add(new SphereGeometry(1, 14, 10), SHADOW, { x: at[0], y: at[1], z: at[2], s: [w, w * 0.8, h] });

/** Lush ragged moss draping cleanly over an architectural ledge. */
function moss(k: Kit, at: V3, w: number, d: number, from: number, to: number, drop: number, seed: number, steps = 20): void {
  const row = (r: number, y: (i: number) => number): V3[] =>
    Array.from({ length: steps + 1 }, (_, i): V3 => {
      const a = from + ((to - from) * i) / steps;
      return [at[0] + Math.sin(a) * w * r, at[1] + y(i), at[2] + Math.cos(a) * d * r];
    });
  k.add(
    sheet(
      [
        row(1.1, (i) => -drop * (0.38 + grain(i, seed, 1) * 0.62) * (i % 2 ? 1 : 0.52)),
        row(1.08, (i) => -drop * 0.28 * (i % 3 ? 0.8 : 0.5)),
        row(1.06, () => -0.004),
        row(0.62, () => 0.02),
      ],
      0.006,
    ),
    (x, y, z) => shade(MOSS, 0.85 + grain(x, y, z) * 0.32),
    { crisp: true },
  );
}

/** Velvety 3D moss cushions tucked into carved stone crevices. */
function mossPad(k: Kit, places: readonly (readonly [V3, V3])[], seed: number): void {
  places.forEach(([at, scale], i) => {
    k.add(
      rough(shape.rock(1, 1), 0.16, seed + i),
      (_x, _y, _z, norm) => shade(MOSS, 0.84 + norm.y * 0.26),
      { x: at[0], y: at[1], z: at[2], s: scale, facet: true, crisp: true },
    );
  });
}

/** Classical crested helmet, 3D brow dentils, carved face, glowing emerald eyes, and fluted stone beard curls. */
function buildHead(k: Kit): void {
  k.part("head", [0, 1.06, 0.0], () =>
    k.group({ y: 1.135, z: 0.012, s: 1.14 }, () => {
      drum(k, [{ at: [0, -0.07, 0.01], w: 0.058, h: 0.058 }, { at: [0, 0.03, 0.006], w: 0.07, h: 0.07 }], shade(STONE, 1.04), 2.6, 20);
      k.add(plate([[-0.012, -0.03], [0.012, -0.03], [0.008, 0.03], [-0.008, 0.03]], 0.032, 0.005), STONE, { z: 0.074, y: -0.002 });
      both((s) => {
        k.add(shape.ball(0.006, 6), shade(STONE, 0.96), { x: s * 0.01, y: -0.022, z: 0.08 });
        k.add(shape.box(0.026, 0.015, 0.012), DEEP_CRACK, { x: s * 0.031, y: 0.004, z: 0.062 });
        k.add(new SphereGeometry(0.0165, 11, 8), EYE, { x: s * 0.031, y: 0.004, z: 0.066, s: [1.15, 0.72, 0.6], glow: true });
        k.add(shape.gem(0.0075), EYE_CORE, { x: s * 0.031, y: 0.004, z: 0.072, s: [1.0, 0.65, 0.45], glow: true });
      });
      k.add(shape.box(0.05, 0.009, 0.012), SHADOW, { y: -0.046, z: 0.068 });

      // Fluted classical carved stone beard (7 vertical curled locks with bevelled tips).
      for (const [x, h, zOff] of [
        [-0.042, 0.048, 0.044],
        [-0.028, 0.066, 0.05],
        [-0.014, 0.078, 0.054],
        [0, 0.082, 0.056],
        [0.014, 0.078, 0.054],
        [0.028, 0.066, 0.05],
        [0.042, 0.048, 0.044],
      ] as const) {
        k.add(
          sweep(
            [
              { at: [0, -h * 0.5, 0], w: 0.0075, h: 0.012 },
              { at: [0, -h * 0.15, 0.002], w: 0.0085, h: 0.015 },
              { at: [0, h * 0.45, 0], w: 0.0085, h: 0.015 },
            ],
            { sides: 10, ends: [0.005, 0.003] },
          ),
          shade(STONE, 0.93 + (Math.abs(x) < 0.02 ? 0.05 : 0)),
          { x, y: -0.06 - h * 0.48, z: zOff, shine: 0.1 },
        );
      }

      // Smooth Corinthian helmet bowl (32 sides), clean raised brow band with 3D architectural dentils, neck guard & cheek pieces.
      k.add(
        lathe([[0.082, 0.02], [0.088, 0.036], [0.084, 0.07], [0.062, 0.105], [0.025, 0.126]], 32, { ends: ["open", 0.006] }),
        carved,
        { crisp: true, shine: 0.14, z: -0.002 },
      );
      k.add(lathe([[0.084, 0.012], [0.096, 0.018], [0.096, 0.034], [0.086, 0.04]], 32, { ends: ["open", "open"] }), shade(STONE, 0.91), { z: -0.002, shine: 0.14 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        k.add(slab(0.012, 0.012, 0.009, 0.002), STONE, { x: Math.sin(a) * 0.096, y: 0.026, z: Math.cos(a) * 0.096 - 0.002, ry: a });
      }
      k.add(sweep([{ at: [0, -0.072, -0.028], w: 0.064, h: 0.052 }, { at: [0, 0.03, -0.012], w: 0.082, h: 0.076 }], { sides: 20, ends: [0.01, "open"] }), dressed, { shine: 0.1 });

      // Bevelled cheek pieces with recessed border & 3 rivets each.
      both((s) => {
        const pts: [number, number][] =
          s > 0
            ? [[-0.024, 0.03], [-0.02, -0.05], [0.014, -0.078], [0.03, -0.02], [0.03, 0.03]]
            : ([[-0.03, 0.03], [-0.03, -0.02], [-0.014, -0.078], [0.02, -0.05], [0.024, 0.03]].reverse() as [number, number][]);
        k.add(plate(pts, 0.016, 0.004), shade(STONE, 0.96), { x: s * 0.077, y: 0.0, z: 0.022, ry: s * (Math.PI / 2 - 0.35) });
        for (const [ry, rz] of [[0.014, 0.034], [-0.018, 0.032], [-0.044, 0.026]] as const) {
          k.add(shape.gem(0.0045), SHADOW, { x: s * 0.083, y: ry, z: rz });
        }
      });

      // Carved stone crest holder & finely grooved notched fan-comb plume with mossy crown.
      const comb = Array.from({ length: 18 }, (_, i) => {
        const a = 0.5 + (i / 17) * 2.55;
        return [Math.sin(a), Math.cos(a)] as const;
      });
      const outline = [
        ...comb.map(([y, z], i): [number, number] => {
          const r = 0.148 - (i % 2) * 0.005;
          return [z * r - 0.012, 0.03 + y * r * 0.97];
        }),
        ...[...comb].reverse().map(([y, z]): [number, number] => [z * 0.082 - 0.004, 0.03 + y * 0.085]),
      ];
      k.add(plate(outline.reverse(), 0.038, 0.007), (_x, y) => (y > 0.155 ? blend(STONE, MOSS, 0.78) : SHADOW), { ry: -Math.PI / 2, crisp: true });
      for (let i = 1; i < comb.length - 1; i++) {
        const [cy, cz] = comb[i]!;
        both((s) =>
          k.add(
            sweep(
              [
                { at: [s * 0.019, 0.03 + cy * 0.086, cz * 0.084 - 0.004], w: 0.0038 },
                { at: [s * 0.016, 0.03 + cy * 0.138, cz * 0.138 - 0.01], w: 0.0028 },
              ],
              { sides: 6, ends: [0.001, 0.001] },
            ),
            STONE,
          ),
        );
      }
    }),
  );
}

/** Articulated arms with 4-tiered studded stone shoulder lames, fluted vambraces, 3-joint fingers, and double-banded orb. */
function buildArm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.235, 0.95, 0];
  const elb: V3 = [s * 0.29, 0.74, -0.02];
  const hand: V3 = s > 0 ? [0.295, 0.545, 0.05] : [-0.285, 0.6, 0.16];

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    // 4-tiered sculpted classical shoulder pauldron with crisp bevels & raised stone rivets.
    k.add(
      lathe(
        [
          [0.102, -0.078],
          [0.107, -0.052],
          [0.098, -0.046],
          [0.105, -0.018],
          [0.095, -0.012],
          [0.101, 0.015],
          [0.091, 0.021],
          [0.094, 0.046],
          [0.068, 0.075],
          [0.03, 0.088],
        ],
        28,
        { ends: [0, 0.004] },
      ),
      carved,
      { x: s * 0.25, y: 0.955, rz: -s * 0.24, crisp: true, shine: 0.14, facet: true },
    );
    k.group({ x: s * 0.25, y: 0.955, rz: -s * 0.24 }, () => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        k.add(shape.gem(0.0065), SHADOW, { x: Math.cos(a) * 0.107, y: -0.062, z: Math.sin(a) * 0.107 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.add(shape.gem(0.0055), SHADOW, { x: Math.cos(a) * 0.104, y: -0.028, z: Math.sin(a) * 0.104 });
      }
    });

    // Fluted classical upper arm drum.
    drum(
      k,
      [
        { at: [s * 0.255, 0.9, -0.002], w: 0.064 },
        { at: between(shoulder, elb, 0.35), w: 0.072 },
        { at: between(shoulder, elb, 0.68), w: 0.068 },
        { at: [elb[0], elb[1] + 0.03, elb[2]], w: 0.055 },
      ],
      dressed,
      2.8,
      26,
      0.025,
    );
    seam(k, elb, 0.052);
    if (s > 0) moss(k, [0.25, 1.012, 0], 0.094, 0.096, 0, Math.PI * 2, 0.11, 5, 22);

    k.part(s > 0 ? "foreL" : "foreR", elb, () => {
      const at = (t: number): V3 => between(elb, hand, t);
      drum(
        k,
        [
          { at: at(0.14), w: 0.06 },
          { at: at(0.4), w: 0.072 },
          { at: at(0.78), w: 0.054 },
        ],
        carved,
        2.8,
        26,
        0.025,
      );
      // Carved forearm vambrace bands with fluted vertical ridges & stone rivets.
      drum(k, [{ at: at(0.48), w: 0.078 }, { at: at(0.62), w: 0.075 }], SHADOW, 3.0, 26, 0.03);
      drum(k, [{ at: at(0.71), w: 0.068 }, { at: at(0.81), w: 0.067 }], SHADOW, 3.0, 26, 0.03);

      k.group({ x: hand[0], y: hand[1], z: hand[2] }, () => {
        if (s > 0) {
          k.add(slab(0.09, 0.085, 0.1, 0.016), STONE, { y: -0.01 });
          for (let i = 0; i < 4; i++) {
            const fz = 0.036 - i * 0.025;
            k.add(slab(0.032, 0.028, 0.024, 0.005), shade(STONE, 0.95), { x: -0.024, y: -0.035, z: fz });
            k.add(slab(0.028, 0.024, 0.022, 0.004), shade(STONE, 0.9), { x: -0.044, y: -0.025, z: fz, rz: -0.4 });
          }
          k.add(slab(0.03, 0.048, 0.034, 0.007), STONE, { x: -0.022, y: 0.0, z: 0.058 });
        } else {
          k.add(slab(0.102, 0.04, 0.112, 0.011), STONE, { y: -0.005, z: 0.02 });
          for (let i = 0; i < 4; i++) {
            const fx = (i - 1.5) * 0.027;
            k.add(slab(0.023, 0.048, 0.027, 0.005), shade(STONE, 0.96), { x: fx, y: 0.018, z: 0.084, rx: 0.25 });
            k.add(slab(0.02, 0.044, 0.024, 0.004), shade(STONE, 0.91), { x: fx, y: 0.052, z: 0.095, rx: 0.65 });
          }
          k.add(slab(0.028, 0.046, 0.032, 0.006), STONE, { x: 0.06, y: 0.018, z: 0.03, rz: -0.3 });
          k.add(slab(0.024, 0.04, 0.028, 0.005), shade(STONE, 0.94), { x: 0.072, y: 0.05, z: 0.032, rz: -0.6 });

          // Double-banded carved ancient orb (`weapon`) with aligned stone studs, fracture, and velvety moss cushion.
          k.part("weapon", [0, 0.03, 0.03], () => {
            k.group({ y: 0.13, z: 0.03, rz: 0.4 }, () => {
              k.add(
                new SphereGeometry(0.115, 32, 22),
                (x, y, z) => {
                  if (Math.abs(y) < 0.016) return SHADOW;
                  if (Math.abs(x) < 0.012 && y > -0.06) return SHADOW;
                  if (y > 0.075 && Math.sin(x * 20 + z * 18) > -0.35) return blend(STONE, MOSS, 0.75);
                  return shade(STONE, 0.93 + grain(x, y, z) * 0.08);
                },
                { crisp: true, shine: 0.16 },
              );
              k.add(shape.ring(0.115, 0.008), SHADOW, { rx: Math.PI / 2, shine: 0.15 });
              k.add(shape.ring(0.114, 0.0065), SHADOW, { ry: Math.PI / 2, shine: 0.15 });
              for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2;
                k.add(shape.gem(0.0065), STONE, { x: Math.cos(a) * 0.117, z: Math.sin(a) * 0.117, shine: 0.15 });
              }
            });
            mossPad(k, [
              [[0, 0.232, 0.03], [0.052, 0.017, 0.046]],
              [[-0.036, 0.222, 0.052], [0.036, 0.014, 0.034]],
            ], 99);
          });
        }
      });
    });
  });
}

/** Fluted stone legs, winged hexagonal knee cops, anatomical greaves, carved toes & stepped broken plinth slabs. */
function buildLeg(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.092, 0.6, 0], [s * 0.112, 0.36, 0.022], [s * 0.118, 0.13, -0.008]];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    drum(
      k,
      [
        { at: hip, w: 0.08, h: 0.086 },
        { at: between(hip, knee, 0.45), w: 0.085, h: 0.091 },
        { at: [knee[0], knee[1] + 0.03, knee[2]], w: 0.064, h: 0.068 },
      ],
      dressed,
      2.8,
      28,
      0.025,
    );
    seam(k, knee, 0.06);

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      drum(
        k,
        [
          { at: [knee[0], knee[1] - 0.03, knee[2]], w: 0.066, h: 0.07 },
          { at: between(knee, ankle, 0.42), w: 0.081, h: 0.087 },
          { at: [ankle[0], ankle[1] + 0.02, ankle[2]], w: 0.056, h: 0.06 },
        ],
        carved,
        2.8,
        28,
        0.028,
      );
      k.add(
        plate([[-0.048, -0.036], [0, -0.058], [0.048, -0.036], [0.052, 0], [0.048, 0.032], [0, 0.058], [-0.048, 0.032], [-0.052, 0]], 0.034, 0.01),
        shade(STONE, 0.94),
        { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.062 },
      );
      k.add(shape.gem(0.018), STONE, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.082, s: [0.9, 1.15, 0.45] });
      k.add(slab(0.02, 0.135, 0.022, 0.005), SHADOW, { x: knee[0] + s * 0.003, y: 0.23, z: knee[2] + 0.076, rx: 0.12 });
      drum(k, [{ at: [ankle[0], 0.152, ankle[2]], w: 0.068, h: 0.072 }, { at: [ankle[0], 0.128, ankle[2]], w: 0.07, h: 0.074 }], SHADOW, 3.0, 22);

      k.group({ x: ankle[0], z: ankle[2], ry: s * 0.16 }, () => {
        k.add(
          sweep(
            [
              { at: [0, 0.088, -0.068], w: 0.05, h: 0.04 },
              { at: [0, 0.1, 0.0], w: 0.062, h: 0.05 },
              { at: [0, 0.082, 0.09], w: 0.064, h: 0.032 },
              { at: [0, 0.074, 0.135], w: 0.052, h: 0.022 },
            ],
            { sides: 18, ends: [0.008, 0.006], square: 3, turn: Math.PI / 18 },
          ),
          STONE,
          { facet: true },
        );
        for (const i of [-1.5, -0.5, 0.5, 1.5]) {
          k.add(slab(0.024, 0.024, 0.04, 0.006), shade(STONE, 0.96), { x: i * 0.024, y: 0.066, z: 0.145 - Math.abs(i) * 0.006 });
        }
        // Stepped classical broken plinth base + rubble corner + moss pads.
        k.add(
          rough(plate([[-0.115, -0.13], [0.105, -0.12], [0.12, 0.05], [0.09, 0.165], [-0.05, 0.18], [-0.12, 0.12]], 0.052, 0.012), 0.01, 3 + s),
          (x, y, z) => shade(SHADOW, 0.92 + grain(x, y, z) * 0.18),
          { y: 0.027, z: 0.02, rx: Math.PI / 2, facet: true, crisp: true },
        );
        k.add(
          rough(plate([[-0.095, -0.105], [0.085, -0.095], [0.1, 0.035], [0.075, 0.135], [-0.04, 0.145], [-0.1, 0.095]], 0.022, 0.006), 0.008, 13 + s),
          (x, y, z) => shade(STONE, 0.9 + grain(x, y, z) * 0.16),
          { y: 0.054, z: 0.02, rx: Math.PI / 2, facet: true, crisp: true },
        );
        moss(k, [0, 0.053, 0.02], 0.108, 0.12, s > 0 ? 0.6 : 3.2, s > 0 ? 3.0 : 5.6, 0.04, 7 + s, 16);
      });
    });
  });
}

function buildColossus(k: Kit): void {
  // Pelvis drum & double-layered medallion pteruges kilt + ornate rosette belt.
  drum(k, [{ at: [0, 0.5, 0], w: 0.14, h: 0.115 }, { at: [0, 0.66, 0], w: 0.15, h: 0.12 }], SHADOW, 2.4, 24);
  const strips = 18;
  for (let i = 0; i < strips; i++) {
    const a = (i / strips) * Math.PI * 2;
    const x = Math.sin(a) * 0.182;
    const z = Math.cos(a) * 0.15;
    k.add(slab(0.052, 0.185, 0.02, 0.005), i % 2 ? STONE : shade(STONE, 0.9), { x, y: 0.565 - (i % 2) * 0.006, z, ry: a });
    // Raised stone medallion boss on each main strip.
    k.add(shape.gem(0.011), SHADOW, { x: Math.sin(a) * 0.194, y: 0.52, z: Math.cos(a) * 0.16, s: [0.9, 1.1, 0.5] });
    // Upper staggered row of shorter bevelled pteruges tabs.
    const a2 = ((i + 0.5) / strips) * Math.PI * 2;
    k.add(slab(0.046, 0.095, 0.018, 0.004), shade(STONE, 0.96), { x: Math.sin(a2) * 0.19, y: 0.618, z: Math.cos(a2) * 0.158, ry: a2 });
  }

  k.add(lathe([[1.0, -0.028], [1.08, -0.02], [1.08, 0.02], [1.0, 0.028]], 32, { ends: ["open", "open"] }), SHADOW, { y: 0.672, s: [0.182, 1, 0.152] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.cos(a) > 0.92 && Math.abs(Math.sin(a)) < 0.25) continue;
    k.add(shape.gem(0.012), STONE, { x: Math.sin(a) * 0.196, y: 0.672, z: Math.cos(a) * 0.164, s: [0.9, 1.0, 0.5] });
  }
  k.add(plate([[-0.038, -0.032], [0.038, -0.032], [0.048, 0], [0.038, 0.032], [-0.038, 0.032], [-0.048, 0]], 0.03, 0.008), STONE, { y: 0.672, z: 0.166 });
  k.add(shape.gem(0.014), SHADOW, { y: 0.672, z: 0.184, s: [1, 1.1, 0.45] });

  k.part("chest", [0, 0.68, 0], () => {
    k.add(
      sweep(
        smooth([
          { at: [0, 0.675, 0], w: 0.15, h: 0.12 },
          { at: [0, 0.76, 0.004], w: 0.16, h: 0.126 },
          { at: [0, 0.89, 0.006], w: 0.205, h: 0.145 },
          { at: [0, 0.98, 0], w: 0.19, h: 0.13 },
          { at: [0, 1.03, 0], w: 0.09, h: 0.08 },
        ], 15),
        { sides: 34, ends: [0, 0], square: 2.7, turn: Math.PI / 34 },
      ),
      carved,
      { facet: true, crisp: true, shine: 0.12 },
    );

    // Carved heroic breastplate, sunburst sternum medallion, 6-pack abdominal relief, and rear shoulder-blade plates.
    both((s) => {
      const breastPts: [number, number][] =
        s > 0
          ? [[0.006, -0.045], [0.09, -0.05], [0.125, 0], [0.11, 0.05], [0.006, 0.055]]
          : [[-0.006, 0.055], [-0.11, 0.05], [-0.125, 0], [-0.09, -0.05], [-0.006, -0.045]];
      k.add(plate(breastPts, 0.034, 0.012), shade(STONE, 1.03), { x: s * 0.012, y: 0.915, z: 0.146, ry: s * 0.2, shine: 0.14 });
      for (const y of [0.735, 0.785, 0.832]) {
        k.add(slab(0.058, 0.04, 0.022, 0.007), shade(STONE, 0.98), { x: s * 0.034, y, z: 0.13 + (y - 0.735) * 0.12 });
      }
      // Carved back shoulder-blade relief plates & spinal vertebrae blocks.
      k.add(slab(0.095, 0.11, 0.026, 0.009), shade(STONE, 0.96), { x: s * 0.082, y: 0.91, z: -0.132, ry: -s * 0.25, rz: -s * 0.18 });
    });
    for (const y of [0.74, 0.79, 0.84, 0.89, 0.94]) {
      k.add(slab(0.024, 0.036, 0.022, 0.006), SHADOW, { y, z: -0.136 - (y - 0.74) * 0.04 });
    }
    // Central carved sunburst medallion on the sternum.
    k.add(lathe([[0.036, 0], [0.038, 0.008], [0.026, 0.015]], 16, { ends: ["open", 0.003] }), SHADOW, { y: 0.915, z: 0.156, rx: Math.PI / 2, shine: 0.15 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add(shape.gem(0.0075), STONE, { x: Math.cos(a) * 0.036, y: 0.915 + Math.sin(a) * 0.036, z: 0.162 });
    }

    // Carved collar/gorget ring with decorative stone studs.
    k.add(lathe([[0.076, 1.015], [0.08, 1.04], [0.064, 1.05], [0.058, 1.09]], 22, { ends: ["open", "open"] }), STONE, { facet: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add(shape.gem(0.007), SHADOW, { x: Math.sin(a) * 0.081, y: 1.04, z: Math.cos(a) * 0.081 });
    }

    // Lush hanging moss over back collar, left shoulder, and upper chest crevices + weathered statue cracks & rear chip.
    moss(k, [0, 1.0, 0], 0.165, 0.13, 1.9, 4.2, 0.2, 1, 20);
    moss(k, [0.09, 1.0, 0.01], 0.092, 0.126, -0.3, 1.2, 0.13, 2, 14);
    mossPad(k, [
      [[0.085, 0.985, 0.082], [0.062, 0.022, 0.052]],
      [[-0.085, 0.985, 0.075], [0.052, 0.018, 0.044]],
      [[0.02, 0.992, 0.09], [0.044, 0.016, 0.036]],
    ], 17);
    for (const [x, y, a, h] of [[-0.128, 0.865, 0.5, 0.075], [-0.098, 0.815, 0.9, 0.06], [-0.105, 0.765, -0.4, 0.06]] as const) {
      k.add(shape.box(0.008, h, 0.012), DEEP_CRACK, { x, y, z: 0.137 - Math.abs(x) * 0.2 + 0.018, rz: a, ry: -0.45 });
    }
    boulder(k, [-0.07, 0.84, -0.145], [0.052, 0.036, 0.032], SHADOW, 9, 2);

    buildHead(k);
    buildArm(k, 1);
    buildArm(k, -1);
  });

  both((s) => buildLeg(k, s));
}

export const colossus: Finished = {
  gait: ORDINARY.gait,
  build: (k) => buildColossus(k),
  plain: true,
};
