// Very-high-detail Colossus: monumental classical dressed-stone statue with
// sculpted Corinthian helmet, 32-dentil brow cornice and 32-segment grooved horsehair-stone crest,
// anatomical face with carved eyelids, lips, moustache curls, 11 fluted stone beard locks,
// heroic carved cuirass with 16-ray sunburst medallion, serratus/rib relief and 7 spinal vertebrae,
// 5-tiered studded shoulder lames, winged elbow couters, fluted architectural limbs and double-banded vambraces,
// 24-strip double-rowed medallion pteruges kilt and rosette belt,
// winged layered knee cops, anatomical greaves, 5-toed sandaled feet on 3-stepped broken plinths,
// articulated 3-joint stone fingers cradling a double-banded carved orb, and lush multi-tier 3D moss.
import { BufferGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from "three";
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

/** Bevelled dressed stone block via `sweep` with double-chamfered profile. */
function slab(w: number, h: number, d: number, bevel = 0.008, sides = 24): BufferGeometry {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const b1 = bevel * 0.45;
  return sweep(
    [
      { at: [0, -h * 0.5, 0], w: Math.max(0.002, hw - bevel), h: Math.max(0.002, hd - bevel) },
      { at: [0, -h * 0.5 + b1, 0], w: Math.max(0.002, hw - b1 * 0.6), h: Math.max(0.002, hd - b1 * 0.6) },
      { at: [0, -h * 0.5 + bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5 - bevel, 0], w: hw, h: hd },
      { at: [0, h * 0.5 - b1, 0], w: Math.max(0.002, hw - b1 * 0.6), h: Math.max(0.002, hd - b1 * 0.6) },
      { at: [0, h * 0.5, 0], w: Math.max(0.002, hw - bevel), h: Math.max(0.002, hd - bevel) },
    ],
    { sides, ends: [bevel * 0.3, bevel * 0.3], square: 3.6, turn: Math.PI / sides },
  );
}

/** Smoothly subdivided architectural stone drum along `rings`. */
function drum(
  k: Kit,
  rings: readonly Ring[],
  paint: Paint = dressed,
  square = 3.2,
  sides = 80,
  fluteDepth = 0,
  steps = 16,
): void {
  const refined = rings.length >= 2 && steps > 0 ? smooth(rings, steps) : rings;
  let g = sweep(refined, { sides, ends: [0, 0], square, turn: Math.PI / sides });
  if (fluteDepth > 0) g = fluted(g, sides, () => fluteDepth);
  k.add(g, paint, { facet: true, crisp: true, shine: 0.12 });
}

/** Faceted or domed carved stone rivet/stud. */
const stud = (radius: number, detail = 2): BufferGeometry => new OctahedronGeometry(radius, detail);

/** Recessed stone ball-and-socket joint between statue blocks with carved collar ring. */
function seam(k: Kit, at: V3, w: number, h = w): void {
  k.add(new SphereGeometry(1, 40, 28), SHADOW, { x: at[0], y: at[1], z: at[2], s: [w, w * 0.8, h] });
  k.add(new TorusGeometry(w * 0.96, w * 0.09, 14, 48), DEEP_CRACK, {
    x: at[0],
    y: at[1],
    z: at[2],
    rx: Math.PI / 2,
  });
}

/** Lush multi-tiered ragged moss draping cleanly over an architectural ledge. */
function moss(
  k: Kit,
  at: V3,
  w: number,
  d: number,
  from: number,
  to: number,
  drop: number,
  seed: number,
  steps = 80,
): void {
  const row = (r: number, y: (i: number) => number): V3[] =>
    Array.from({ length: steps + 1 }, (_, i): V3 => {
      const a = from + ((to - from) * i) / steps;
      const wobble = 1 + grain(i * 0.6, seed, 3) * 0.04;
      return [at[0] + Math.sin(a) * w * r * wobble, at[1] + y(i), at[2] + Math.cos(a) * d * r * wobble];
    });
  k.add(
    sheet(
      [
        row(1.11, (i) => -drop * (0.36 + grain(i, seed, 1) * 0.64) * (i % 2 ? 1 : 0.54)),
        row(1.1, (i) => -drop * (0.24 + grain(i, seed, 2) * 0.36) * (i % 3 ? 0.85 : 0.58)),
        row(1.09, (i) => -drop * (0.18 + grain(i, seed, 3) * 0.2) * (i % 2 ? 0.9 : 0.65)),
        row(1.07, () => -0.012),
        row(1.05, () => -0.003),
        row(0.84, () => 0.01),
        row(0.6, () => 0.02),
      ],
      0.006,
    ),
    (x, y, z) => shade(MOSS, 0.82 + grain(x * 1.4, y * 1.4, z * 1.4) * 0.34),
    { crisp: true },
  );
}

/** Velvety 3D moss cushions tucked into carved stone crevices. */
function mossPad(k: Kit, places: readonly (readonly [V3, V3])[], seed: number): void {
  places.forEach(([at, scale], i) => {
    k.add(
      rough(shape.rock(1, 3), 0.18, seed + i),
      (_x, _y, _z, norm) => shade(MOSS, 0.82 + norm.y * 0.28),
      { x: at[0], y: at[1], z: at[2], s: scale, facet: true, crisp: true },
    );
  });
}

/** Classical crested helmet, 3D brow dentils, carved face with eyelids & moustache curls, glowing eyes, and 11 fluted stone beard locks. */
function buildHead(k: Kit): void {
  k.part("head", [0, 1.06, 0.0], () =>
    k.group({ y: 1.135, z: 0.012, s: 1.14 }, () => {
      drum(
        k,
        [
          { at: [0, -0.072, 0.01], w: 0.056, h: 0.056 },
          { at: [0, -0.02, 0.009], w: 0.065, h: 0.066 },
          { at: [0, 0.032, 0.006], w: 0.07, h: 0.07 },
        ],
        shade(STONE, 1.04),
        2.6,
        40,
        0,
        6,
      );

      // Sculpted classical nose bridge, tip & flared nostrils.
      k.add(plate([[-0.012, -0.03], [0.012, -0.03], [0.008, 0.03], [-0.008, 0.03]], 0.032, 0.005), STONE, {
        z: 0.074,
        y: -0.002,
      });
      k.add(slab(0.018, 0.014, 0.014, 0.004, 12), shade(STONE, 1.02), { y: -0.026, z: 0.082 });

      // Carved brow ridges, recessed sockets, upper/lower eyelids, nostrils, and glowing emerald eyes.
      both((s) => {
        k.add(shape.ball(0.006, 10), shade(STONE, 0.96), { x: s * 0.01, y: -0.024, z: 0.08 });
        // Brow arch & cheekbone relief.
        k.add(slab(0.028, 0.007, 0.014, 0.003, 12), shade(STONE, 1.02), {
          x: s * 0.03,
          y: 0.015,
          z: 0.069,
          rz: -s * 0.14,
        });
        k.add(slab(0.024, 0.012, 0.012, 0.004, 12), shade(STONE, 0.97), {
          x: s * 0.034,
          y: -0.014,
          z: 0.066,
          ry: s * 0.25,
        });
        // Recessed eye socket & carved stone eyelids.
        k.add(shape.box(0.027, 0.016, 0.012), DEEP_CRACK, { x: s * 0.031, y: 0.004, z: 0.062 });
        k.add(slab(0.028, 0.0045, 0.01, 0.0015, 10), shade(STONE, 0.94), {
          x: s * 0.031,
          y: 0.011,
          z: 0.069,
          rz: -s * 0.08,
        });
        k.add(slab(0.026, 0.004, 0.009, 0.0015, 10), shade(STONE, 0.92), {
          x: s * 0.031,
          y: -0.004,
          z: 0.068,
        });
        // Glowing emerald eye & crystalline core.
        k.add(new SphereGeometry(0.0165, 32, 24), EYE, {
          x: s * 0.031,
          y: 0.004,
          z: 0.066,
          s: [1.15, 0.72, 0.6],
          glow: true,
        });
        k.add(new OctahedronGeometry(0.0075, 2), EYE_CORE, {
          x: s * 0.031,
          y: 0.004,
          z: 0.072,
          s: [1.0, 0.65, 0.45],
          glow: true,
        });
      });

      // Carved stone lips & recessed mouth line.
      k.add(slab(0.044, 0.007, 0.012, 0.0025, 12), shade(STONE, 0.98), { y: -0.041, z: 0.071 });
      k.add(shape.box(0.05, 0.007, 0.012), SHADOW, { y: -0.046, z: 0.068 });
      k.add(slab(0.038, 0.008, 0.012, 0.0025, 12), shade(STONE, 0.95), { y: -0.052, z: 0.069 });

      // Carved moustache curls flanking the mouth.
      both((s) => {
        k.add(
          sweep(
            [
              { at: [s * 0.008, -0.038, 0.072], w: 0.006, h: 0.007 },
              { at: [s * 0.025, -0.043, 0.068], w: 0.0075, h: 0.008 },
              { at: [s * 0.042, -0.054, 0.058], w: 0.0065, h: 0.007 },
            ],
            { sides: 14, ends: [0.003, 0.003] },
          ),
          shade(STONE, 0.96),
          { shine: 0.1 },
        );
      });

      // Fluted classical carved stone beard (11 vertical curled locks with multi-ring bevelled tips).
      for (const [x, h, zOff] of [
        [-0.048, 0.038, 0.04],
        [-0.038, 0.054, 0.045],
        [-0.028, 0.068, 0.05],
        [-0.019, 0.075, 0.053],
        [-0.0095, 0.08, 0.055],
        [0, 0.083, 0.056],
        [0.0095, 0.08, 0.055],
        [0.019, 0.075, 0.053],
        [0.028, 0.068, 0.05],
        [0.038, 0.054, 0.045],
        [0.048, 0.038, 0.04],
      ] as const) {
        k.add(
          sweep(
            [
              { at: [0, -h * 0.52, -0.003], w: 0.0055, h: 0.01 },
              { at: [0, -h * 0.3, 0.002], w: 0.007, h: 0.013 },
              { at: [0, 0, 0.003], w: 0.0075, h: 0.014 },
              { at: [0, h * 0.45, 0], w: 0.007, h: 0.014 },
            ],
            { sides: 16, ends: [0.004, 0.003] },
          ),
          shade(STONE, 0.92 + (Math.abs(x) < 0.02 ? 0.06 : 0)),
          { x, y: -0.06 - h * 0.48, z: zOff, shine: 0.1 },
        );
      }

      // Smooth Corinthian helmet bowl (128 sides), stepped brow cornice with 32 3D architectural dentils, neck guard & cheek pieces.
      k.add(
        lathe(
          [
            [0.082, 0.02],
            [0.088, 0.036],
            [0.086, 0.052],
            [0.084, 0.072],
            [0.074, 0.092],
            [0.06, 0.108],
            [0.042, 0.12],
            [0.022, 0.127],
          ],
          128,
          { ends: ["open", 0.006] },
        ),
        carved,
        { crisp: true, shine: 0.14, z: -0.002 },
      );
      k.add(
        lathe(
          [
            [0.084, 0.01],
            [0.096, 0.016],
            [0.098, 0.025],
            [0.096, 0.035],
            [0.086, 0.041],
          ],
          128,
          { ends: ["open", "open"] },
        ),
        shade(STONE, 0.91),
        { z: -0.002, shine: 0.14 },
      );
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        k.add(slab(0.008, 0.012, 0.009, 0.002, 16), STONE, {
          x: Math.sin(a) * 0.097,
          y: 0.026,
          z: Math.cos(a) * 0.097 - 0.002,
          ry: a,
        });
      }
      drum(
        k,
        [
          { at: [0, -0.072, -0.028], w: 0.064, h: 0.052 },
          { at: [0, -0.02, -0.021], w: 0.075, h: 0.065 },
          { at: [0, 0.03, -0.012], w: 0.082, h: 0.076 },
        ],
        dressed,
        2.4,
        72,
        0,
        12,
      );

      // Bevelled cheek pieces with recessed border, hinge bosses & 5 rivets each.
      both((s) => {
        const pts: [number, number][] =
          s > 0
            ? [[-0.024, 0.03], [-0.02, -0.05], [0.014, -0.078], [0.03, -0.02], [0.03, 0.03]]
            : ([[-0.03, 0.03], [-0.03, -0.02], [-0.014, -0.078], [0.02, -0.05], [0.024, 0.03]].reverse() as [
                number,
                number,
              ][]);
        k.add(plate(pts, 0.016, 0.004), shade(STONE, 0.96), {
          x: s * 0.077,
          y: 0.0,
          z: 0.022,
          ry: s * (Math.PI / 2 - 0.35),
        });
        k.add(stud(0.007, 1), shade(STONE, 0.9), { x: s * 0.084, y: 0.024, z: 0.015 });
        for (const [ry, rz] of [
          [0.014, 0.034],
          [-0.002, 0.034],
          [-0.018, 0.032],
          [-0.032, 0.029],
          [-0.044, 0.026],
        ] as const) {
          k.add(stud(0.0042, 1), SHADOW, { x: s * 0.083, y: ry, z: rz });
        }
      });

      // Carved stone crest holder & finely grooved 32-segment notched fan-comb plume with mossy crown.
      const comb = Array.from({ length: 32 }, (_, i) => {
        const a = 0.48 + (i / 31) * 2.58;
        return [Math.sin(a), Math.cos(a)] as const;
      });
      const outline = [
        ...comb.map(([y, z], i): [number, number] => {
          const r = 0.148 - (i % 2) * 0.0055;
          return [z * r - 0.012, 0.03 + y * r * 0.97];
        }),
        ...[...comb].reverse().map(([y, z]): [number, number] => [z * 0.082 - 0.004, 0.03 + y * 0.085]),
      ];
      k.add(
        plate(outline.reverse(), 0.038, 0.007),
        (_x, y) => (y > 0.155 ? blend(STONE, MOSS, 0.78) : SHADOW),
        { ry: -Math.PI / 2, crisp: true },
      );
      for (let i = 1; i < comb.length - 1; i++) {
        const [cy, cz] = comb[i]!;
        both((s) =>
          k.add(
            sweep(
              [
                { at: [s * 0.019, 0.03 + cy * 0.086, cz * 0.084 - 0.004], w: 0.0032 },
                { at: [s * 0.0175, 0.03 + cy * 0.112, cz * 0.111 - 0.007], w: 0.0028 },
                { at: [s * 0.0155, 0.03 + cy * 0.138, cz * 0.138 - 0.01], w: 0.0022 },
              ],
              { sides: 10, ends: [0.001, 0.001] },
            ),
            STONE,
          ),
        );
      }
      // Crest-holder spine studs.
      for (let i = 0; i < 9; i++) {
        const a = 0.65 + (i / 8) * 2.2;
        both((s) =>
          k.add(stud(0.004, 1), STONE, {
            x: s * 0.02,
            y: 0.03 + Math.sin(a) * 0.088,
            z: Math.cos(a) * 0.086 - 0.004,
          }),
        );
      }
    }),
  );
}

/** Articulated arms with 5-tiered studded stone shoulder lames, winged elbow couters, fluted vambraces, 3-joint fingers, and double-banded orb. */
function buildArm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.235, 0.95, 0];
  const elb: V3 = [s * 0.29, 0.74, -0.02];
  const hand: V3 = s > 0 ? [0.295, 0.545, 0.05] : [-0.285, 0.6, 0.16];

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    // 5-tiered sculpted classical shoulder pauldron with crisp bevels & domed stone rivets.
    k.add(
      lathe(
        [
          [0.102, -0.078],
          [0.107, -0.056],
          [0.097, -0.05],
          [0.106, -0.028],
          [0.095, -0.022],
          [0.103, 0.0],
          [0.092, 0.006],
          [0.098, 0.028],
          [0.087, 0.034],
          [0.09, 0.054],
          [0.066, 0.076],
          [0.028, 0.088],
        ],
        112,
        { ends: [0, 0.004] },
      ),
      carved,
      { x: s * 0.25, y: 0.955, rz: -s * 0.24, crisp: true, shine: 0.14, facet: true },
    );
    k.group({ x: s * 0.25, y: 0.955, rz: -s * 0.24 }, () => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        k.add(stud(0.0062, 2), SHADOW, { x: Math.cos(a) * 0.107, y: -0.066, z: Math.sin(a) * 0.107 });
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.add(stud(0.0055, 2), SHADOW, { x: Math.cos(a) * 0.105, y: -0.038, z: Math.sin(a) * 0.105 });
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.add(stud(0.0048, 2), SHADOW, { x: Math.cos(a) * 0.101, y: -0.01, z: Math.sin(a) * 0.101 });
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
      80,
      0.024,
      18,
    );
    seam(k, elb, 0.052);
    // Carved elbow couter plate with boss.
    k.add(
      plate(
        [[-0.034, -0.022], [0, -0.034], [0.034, -0.022], [0.038, 0.01], [0, 0.03], [-0.038, 0.01]],
        0.02,
        0.005,
      ),
      shade(STONE, 0.94),
      { x: elb[0] + s * 0.012, y: elb[1], z: elb[2] - 0.044, ry: s * 0.25 },
    );
    k.add(stud(0.01, 1), STONE, { x: elb[0] + s * 0.015, y: elb[1], z: elb[2] - 0.056 });

    if (s > 0) moss(k, [0.25, 1.012, 0], 0.094, 0.096, 0, Math.PI * 2, 0.11, 5, 80);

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
        80,
        0.024,
        18,
      );
      // Carved forearm vambrace bands with fluted vertical ridges & stone rivets.
      drum(k, [{ at: at(0.47), w: 0.078 }, { at: at(0.62), w: 0.075 }], SHADOW, 3.0, 80, 0.028, 10);
      drum(k, [{ at: at(0.71), w: 0.068 }, { at: at(0.82), w: 0.067 }], SHADOW, 3.0, 80, 0.028, 10);
      for (const t of [0.54, 0.76]) {
        const p = at(t);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          k.add(stud(0.0045, 1), STONE, {
            x: p[0] + Math.cos(a) * 0.072,
            y: p[1],
            z: p[2] + Math.sin(a) * 0.072,
          });
        }
      }

      k.group({ x: hand[0], y: hand[1], z: hand[2] }, () => {
        if (s > 0) {
          k.add(slab(0.09, 0.085, 0.1, 0.016, 18), STONE, { y: -0.01 });
          for (let i = 0; i < 4; i++) {
            const fz = 0.036 - i * 0.025;
            k.add(slab(0.032, 0.028, 0.024, 0.005, 14), shade(STONE, 0.95), { x: -0.024, y: -0.035, z: fz });
            k.add(slab(0.028, 0.024, 0.022, 0.004, 14), shade(STONE, 0.9), {
              x: -0.044,
              y: -0.025,
              z: fz,
              rz: -0.4,
            });
            k.add(slab(0.022, 0.02, 0.02, 0.004, 12), shade(STONE, 0.88), {
              x: -0.052,
              y: -0.01,
              z: fz,
              rz: -0.8,
            });
            k.add(stud(0.005, 1), SHADOW, { x: -0.012, y: -0.035, z: fz });
          }
          k.add(slab(0.03, 0.048, 0.034, 0.007, 14), STONE, { x: -0.022, y: 0.0, z: 0.058 });
        } else {
          k.add(slab(0.102, 0.04, 0.112, 0.011, 18), STONE, { y: -0.005, z: 0.02 });
          for (let i = 0; i < 4; i++) {
            const fx = (i - 1.5) * 0.027;
            k.add(slab(0.023, 0.046, 0.027, 0.005, 14), shade(STONE, 0.96), {
              x: fx,
              y: 0.016,
              z: 0.082,
              rx: 0.25,
            });
            k.add(slab(0.02, 0.04, 0.024, 0.004, 14), shade(STONE, 0.91), {
              x: fx,
              y: 0.048,
              z: 0.094,
              rx: 0.65,
            });
            k.add(slab(0.018, 0.032, 0.021, 0.004, 12), shade(STONE, 0.88), {
              x: fx,
              y: 0.072,
              z: 0.098,
              rx: 1.0,
            });
            k.add(stud(0.0045, 1), SHADOW, { x: fx, y: 0.006, z: 0.076 });
          }
          k.add(slab(0.028, 0.046, 0.032, 0.006, 14), STONE, { x: 0.06, y: 0.018, z: 0.03, rz: -0.3 });
          k.add(slab(0.024, 0.04, 0.028, 0.005, 14), shade(STONE, 0.94), {
            x: 0.072,
            y: 0.05,
            z: 0.032,
            rz: -0.6,
          });

          // Double-banded carved ancient orb (`weapon`) with 24+16 aligned stone studs, fracture, and velvety moss cushions.
          k.part("weapon", [0, 0.03, 0.03], () => {
            k.group({ y: 0.13, z: 0.03, rz: 0.4 }, () => {
              k.add(
                new SphereGeometry(0.115, 96, 64),
                (x, y, z) => {
                  if (Math.abs(y) < 0.016) return SHADOW;
                  if (Math.abs(x) < 0.012 && y > -0.06) return SHADOW;
                  if (y > 0.075 && Math.sin(x * 20 + z * 18) > -0.35) return blend(STONE, MOSS, 0.75);
                  return shade(STONE, 0.93 + grain(x, y, z) * 0.08);
                },
                { crisp: true, shine: 0.16 },
              );
              k.add(new TorusGeometry(0.115, 0.008, 20, 96), SHADOW, { rx: Math.PI / 2, shine: 0.15 });
              k.add(new TorusGeometry(0.114, 0.0065, 18, 96), SHADOW, { ry: Math.PI / 2, shine: 0.15 });
              for (let i = 0; i < 24; i++) {
                const a = (i / 24) * Math.PI * 2;
                k.add(stud(0.0055, 2), STONE, {
                  x: Math.cos(a) * 0.117,
                  z: Math.sin(a) * 0.117,
                  shine: 0.15,
                });
              }
              for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 2;
                k.add(stud(0.0045, 2), STONE, {
                  y: Math.cos(a) * 0.116,
                  z: Math.sin(a) * 0.116,
                  shine: 0.15,
                });
              }
            });
            mossPad(
              k,
              [
                [[0, 0.232, 0.03], [0.052, 0.017, 0.046]],
                [[-0.036, 0.222, 0.052], [0.036, 0.014, 0.034]],
                [[0.03, 0.224, 0.018], [0.032, 0.013, 0.03]],
              ],
              99,
            );
          });
        }
      });
    });
  });
}

/** Fluted stone legs, winged layered knee cops, anatomical greaves, 5 carved toes & stepped broken plinth slabs. */
function buildLeg(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: [V3, V3, V3] = [
    [s * 0.092, 0.6, 0],
    [s * 0.112, 0.36, 0.022],
    [s * 0.118, 0.13, -0.008],
  ];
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
      88,
      0.024,
      18,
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
        88,
        0.026,
        18,
      );
      // Winged layered knee cop with central ridge & boss.
      k.add(
        plate(
          [[-0.048, -0.036], [0, -0.058], [0.048, -0.036], [0.052, 0], [0.048, 0.032], [0, 0.058], [-0.048, 0.032], [-0.052, 0]],
          0.034,
          0.01,
        ),
        shade(STONE, 0.94),
        { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.062 },
      );
      k.add(
        plate(
          [[-0.032, -0.024], [0, -0.04], [0.032, -0.024], [0.035, 0], [0.032, 0.022], [0, 0.04], [-0.032, 0.022], [-0.035, 0]],
          0.016,
          0.005,
        ),
        STONE,
        { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.076 },
      );
      k.add(stud(0.016, 1), STONE, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.084, s: [0.9, 1.15, 0.45] });
      // Anatomical greave shin ridge & ankle rings.
      k.add(slab(0.02, 0.135, 0.022, 0.005, 16), SHADOW, {
        x: knee[0] + s * 0.003,
        y: 0.23,
        z: knee[2] + 0.076,
        rx: 0.12,
      });
      drum(
        k,
        [
          { at: [ankle[0], 0.156, ankle[2]], w: 0.068, h: 0.072 },
          { at: [ankle[0], 0.142, ankle[2]], w: 0.072, h: 0.076 },
          { at: [ankle[0], 0.128, ankle[2]], w: 0.07, h: 0.074 },
        ],
        SHADOW,
        3.0,
        44,
        0,
        4,
      );

      k.group({ x: ankle[0], z: ankle[2], ry: s * 0.16 }, () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.088, -0.068], w: 0.05, h: 0.04 },
                { at: [0, 0.1, 0.0], w: 0.062, h: 0.05 },
                { at: [0, 0.082, 0.09], w: 0.064, h: 0.032 },
                { at: [0, 0.074, 0.135], w: 0.052, h: 0.022 },
              ],
              12,
            ),
            { sides: 64, ends: [0.008, 0.006], square: 3, turn: Math.PI / 64 },
          ),
          STONE,
          { facet: true },
        );
        // 5 carved stone toes & sandal strap across the instep.
        for (const i of [-2, -1, 0, 1, 2]) {
          k.add(slab(0.019, 0.022, 0.038, 0.005, 14), shade(STONE, 0.96), {
            x: i * 0.021,
            y: 0.066,
            z: 0.146 - Math.abs(i) * 0.005,
          });
        }
        k.add(slab(0.118, 0.014, 0.02, 0.004, 14), SHADOW, { y: 0.096, z: 0.062, rx: -0.25 });

        // Stepped classical broken plinth base + rubble corner + lush moss drapes.
        k.add(
          rough(
            plate([[-0.115, -0.13], [0.105, -0.12], [0.12, 0.05], [0.09, 0.165], [-0.05, 0.18], [-0.12, 0.12]], 0.052, 0.012),
            0.01,
            3 + s,
          ),
          (x, y, z) => shade(SHADOW, 0.92 + grain(x, y, z) * 0.18),
          { y: 0.027, z: 0.02, rx: Math.PI / 2, facet: true, crisp: true },
        );
        k.add(
          rough(
            plate([[-0.095, -0.105], [0.085, -0.095], [0.1, 0.035], [0.075, 0.135], [-0.04, 0.145], [-0.1, 0.095]], 0.022, 0.006),
            0.008,
            13 + s,
          ),
          (x, y, z) => shade(STONE, 0.9 + grain(x, y, z) * 0.16),
          { y: 0.054, z: 0.02, rx: Math.PI / 2, facet: true, crisp: true },
        );
        moss(k, [0, 0.053, 0.02], 0.108, 0.12, s > 0 ? 0.6 : 3.2, s > 0 ? 3.0 : 5.6, 0.04, 7 + s, 64);
      });
    });
  });
}

function buildColossus(k: Kit): void {
  // Pelvis drum & 24-strip double-layered medallion pteruges kilt + ornate rosette belt.
  drum(k, [{ at: [0, 0.5, 0], w: 0.14, h: 0.115 }, { at: [0, 0.66, 0], w: 0.15, h: 0.12 }], SHADOW, 2.4, 80, 0, 14);
  const strips = 24;
  for (let i = 0; i < strips; i++) {
    const a = (i / strips) * Math.PI * 2;
    const x = Math.sin(a) * 0.182;
    const z = Math.cos(a) * 0.15;
    k.add(slab(0.042, 0.185, 0.02, 0.005, 16), i % 2 ? STONE : shade(STONE, 0.9), {
      x,
      y: 0.565 - (i % 2) * 0.006,
      z,
      ry: a,
    });
    // Raised stone medallion boss on each main strip.
    k.add(stud(0.01, 1), SHADOW, {
      x: Math.sin(a) * 0.194,
      y: 0.52,
      z: Math.cos(a) * 0.16,
      s: [0.9, 1.1, 0.5],
    });
    // Upper staggered row of shorter bevelled pteruges tabs with rivets.
    const a2 = ((i + 0.5) / strips) * Math.PI * 2;
    k.add(slab(0.038, 0.095, 0.018, 0.004, 14), shade(STONE, 0.96), {
      x: Math.sin(a2) * 0.19,
      y: 0.618,
      z: Math.cos(a2) * 0.158,
      ry: a2,
    });
    k.add(stud(0.006, 1), SHADOW, {
      x: Math.sin(a2) * 0.2,
      y: 0.595,
      z: Math.cos(a2) * 0.167,
      s: [0.9, 1.0, 0.5],
    });
  }

  k.add(
    lathe([[1.0, -0.028], [1.06, -0.024], [1.09, -0.012], [1.09, 0.012], [1.06, 0.024], [1.0, 0.028]], 112, {
      ends: ["open", "open"],
    }),
    SHADOW,
    { y: 0.672, s: [0.182, 1, 0.152] },
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.cos(a) > 0.92 && Math.abs(Math.sin(a)) < 0.25) continue;
    k.add(stud(0.011, 1), STONE, {
      x: Math.sin(a) * 0.196,
      y: 0.672,
      z: Math.cos(a) * 0.164,
      s: [0.9, 1.0, 0.5],
    });
  }
  k.add(
    plate([[-0.038, -0.032], [0.038, -0.032], [0.048, 0], [0.038, 0.032], [-0.038, 0.032], [-0.048, 0]], 0.03, 0.008),
    STONE,
    { y: 0.672, z: 0.166 },
  );
  k.add(stud(0.014, 1), SHADOW, { y: 0.672, z: 0.184, s: [1, 1.1, 0.45] });

  k.part("chest", [0, 0.68, 0], () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.675, 0], w: 0.15, h: 0.12 },
            { at: [0, 0.76, 0.004], w: 0.16, h: 0.126 },
            { at: [0, 0.89, 0.006], w: 0.205, h: 0.145 },
            { at: [0, 0.98, 0], w: 0.19, h: 0.13 },
            { at: [0, 1.03, 0], w: 0.09, h: 0.08 },
          ],
          48,
        ),
        { sides: 96, ends: [0, 0], square: 2.7, turn: Math.PI / 96 },
      ),
      carved,
      { facet: true, crisp: true, shine: 0.12 },
    );

    // Carved heroic breastplate, 16-ray sunburst sternum medallion, 6-pack abdominal relief, and rear shoulder-blade plates.
    both((s) => {
      const breastPts: [number, number][] =
        s > 0
          ? [[0.006, -0.045], [0.09, -0.05], [0.125, 0], [0.11, 0.05], [0.006, 0.055]]
          : [[-0.006, 0.055], [-0.11, 0.05], [-0.125, 0], [-0.09, -0.05], [-0.006, -0.045]];
      k.add(plate(breastPts, 0.034, 0.012), shade(STONE, 1.03), {
        x: s * 0.012,
        y: 0.915,
        z: 0.146,
        ry: s * 0.2,
        shine: 0.14,
      });
      for (const y of [0.735, 0.785, 0.832]) {
        k.add(slab(0.058, 0.04, 0.022, 0.007, 16), shade(STONE, 0.98), {
          x: s * 0.034,
          y,
          z: 0.13 + (y - 0.735) * 0.12,
        });
      }
      // Flank serratus/rib relief ridges.
      for (const y of [0.79, 0.825, 0.86]) {
        k.add(slab(0.022, 0.02, 0.056, 0.005, 12), shade(STONE, 0.94), {
          x: s * 0.168,
          y,
          z: 0.02,
          rz: s * 0.18,
        });
      }
      // Carved back shoulder-blade relief plates.
      k.add(slab(0.095, 0.11, 0.026, 0.009, 16), shade(STONE, 0.96), {
        x: s * 0.082,
        y: 0.91,
        z: -0.132,
        ry: -s * 0.25,
        rz: -s * 0.18,
      });
    });
    for (const y of [0.72, 0.76, 0.8, 0.84, 0.88, 0.92, 0.96]) {
      k.add(slab(0.024, 0.03, 0.022, 0.006, 14), SHADOW, { y, z: -0.136 - (y - 0.72) * 0.04 });
    }
    // Central carved 16-ray sunburst medallion on the sternum.
    k.add(
      lathe([[0.038, 0], [0.04, 0.006], [0.03, 0.012], [0.016, 0.016]], 96, { ends: ["open", 0.003] }),
      SHADOW,
      { y: 0.915, z: 0.156, rx: Math.PI / 2, shine: 0.15 },
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 0.038 : 0.03;
      k.add(stud(i % 2 === 0 ? 0.0065 : 0.0045, 2), STONE, {
        x: Math.cos(a) * r,
        y: 0.915 + Math.sin(a) * r,
        z: 0.163,
      });
    }

    // Carved collar/gorget ring with decorative stone studs.
    k.add(
      lathe([[0.076, 1.015], [0.082, 1.032], [0.08, 1.045], [0.064, 1.052], [0.058, 1.09]], 96, {
        ends: ["open", "open"],
      }),
      STONE,
      { facet: true },
    );
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      k.add(stud(0.006, 2), SHADOW, { x: Math.sin(a) * 0.082, y: 1.038, z: Math.cos(a) * 0.082 });
    }

    // Lush hanging moss over back collar, left shoulder, and upper chest crevices + weathered statue cracks & rear chip.
    moss(k, [0, 1.0, 0], 0.165, 0.13, 1.9, 4.2, 0.2, 1, 80);
    moss(k, [0.09, 1.0, 0.01], 0.092, 0.126, -0.3, 1.2, 0.13, 2, 56);
    mossPad(
      k,
      [
        [[0.085, 0.985, 0.082], [0.062, 0.022, 0.052]],
        [[-0.085, 0.985, 0.075], [0.052, 0.018, 0.044]],
        [[0.02, 0.992, 0.09], [0.044, 0.016, 0.036]],
      ],
      17,
    );
    for (const [x, y, a, h] of [
      [-0.128, 0.865, 0.5, 0.075],
      [-0.098, 0.815, 0.9, 0.06],
      [-0.105, 0.765, -0.4, 0.06],
    ] as const) {
      k.add(shape.box(0.008, h, 0.012), DEEP_CRACK, {
        x,
        y,
        z: 0.137 - Math.abs(x) * 0.2 + 0.018,
        rz: a,
        ry: -0.45,
      });
    }
    boulder(k, [-0.07, 0.84, -0.145], [0.052, 0.036, 0.032], SHADOW, 9, 3);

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
