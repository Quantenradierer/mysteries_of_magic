// Very-high-detail War Mammoths: woolly mammoth covered in dense layered sculpted fur locks,
// wrinkled prehensile trunk, studded leather head harness, twin gold-banded ivory tusks, smooth
// folded owner-colour caparison with tassels, planked timber howdah with domed riveted shields
// and brass finials, and a high-detail troll spearman with flowing fiery mane, war-bracers,
// clawed hands and winged pennant spear.
import { BufferAttribute, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, lathe, oval, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { bareFoot, hair, inHead, point, tunic } from "../body";
import type { Finished } from "../finished";
import { DARK_OAK, mixed, OAK, ROPE } from "../machines";
import { pelt as applyPelt, tone } from "../pelt";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, LEATHER, pennon, type Race, shade, soldier, STEEL, WOOD } from "../soldier";
import { TROLLS } from "../trolls";

const FUR = 0xb07d52;
const LONG_FUR = 0x8f5f3e;
const DARK_FUR = 0x6b432a;
const SKIN = 0xb98a66;
const SKIN_DARK = 0x886145;
const IVORY = 0xf6ecd2;
const IVORY_DARK = 0xcbb990;
const TAU = Math.PI * 2;
const [TRUNK, TIP, EAR_L, EAR_R] = ["x1", "x2", "x3", "x4"] as const;

const furPaint: Paint = (x, y, z) => shade(mixed(LONG_FUR, FUR, (y - 0.42) * 5), 1 + 0.08 * Math.sin(z * 47 + x * 31));

/** A smooth shaggy fur tier with softly scalloped fringe. */
function tier(k: Kit, rings: readonly Ring[], sides: number, torn: number, low: number, high: number): void {
  const g = sweep(smooth(rings, rings.length * 3), { sides, ends: ["open", "open"], square: 2.4 });
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < sides; i++) {
    const wave = (i % 2 ? 1 : 0.1) * torn * (0.7 + 0.3 * Math.sin(i * 2.3));
    p.setY(i, p.getY(i) + wave);
  }
  g.computeVertexNormals();
  k.add(g, (x, y, z) => shade(mixed(shade(LONG_FUR, 0.85), FUR, (y - low) / (high - low)), 1 + 0.09 * Math.sin(Math.atan2(z, x) * (sides * 0.5))));
}

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.27;
  const top: V3 = [s * 0.105, front ? 0.42 : 0.4, z];
  const knee: V3 = [s * 0.125, 0.2, z + (front ? 0.012 : -0.012)];
  const legRings: Ring[] = smooth(
    [
      { at: [top[0], 0.46, z], w: 0.086, h: 0.116 },
      { at: [s * 0.12, 0.32, z], w: 0.092, h: 0.102 },
      { at: knee, w: 0.076, h: 0.082 },
    ],
    24,
  );
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", top, () => {
    k.add(sweep(legRings, { sides: 40, ends: ["open", 0.02] }), furPaint);
    applyPelt(
      k,
      legRings,
      [
        { t: 0.18, from: -Math.PI, to: Math.PI, n: 32 },
        { t: 0.32, from: -Math.PI, to: Math.PI, n: 32 },
        { t: 0.46, from: -Math.PI, to: Math.PI, n: 32 },
        { t: 0.6, from: -Math.PI, to: Math.PI, n: 28 },
        { t: 0.74, from: -Math.PI, to: Math.PI, n: 26 },
        { t: 0.88, from: -Math.PI, to: Math.PI, n: 24 },
      ],
      (_t, _turn, i) => ({
        long: 0.082,
        w: 0.019,
        flow: [s * 0.08, -1, 0],
        lift: 0.1,
        colour: i % 2 ? FUR : LONG_FUR,
        tip: DARK_FUR,
        ridge: 0.3,
        flat: true,
      }),
    );
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      const cuffRings: Ring[] = [
        { at: [knee[0], 0.055, knee[2]], w: 0.094, h: 0.1 },
        { at: [knee[0], 0.15, knee[2]], w: 0.084, h: 0.09 },
        { at: [knee[0], 0.25, knee[2]], w: 0.072, h: 0.077 },
      ];
      const cuff = sweep(cuffRings, { sides: 52, ends: ["open", "open"] });
      const cp = cuff.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < 52; i++) cp.setY(i, cp.getY(i) + (i % 2 ? 0.03 : 0.004));
      cuff.computeVertexNormals();
      k.add(cuff, (_x, y) => shade(LONG_FUR, y < 0.12 ? 0.92 : 1.1));
      applyPelt(
        k,
        cuffRings,
        [
          { t: 0.25, from: -Math.PI, to: Math.PI, n: 20 },
          { t: 0.45, from: -Math.PI, to: Math.PI, n: 20 },
          { t: 0.65, from: -Math.PI, to: Math.PI, n: 18 },
          { t: 0.82, from: -Math.PI, to: Math.PI, n: 16 },
        ],
        (_t, _turn, i) => ({
          long: 0.075,
          w: 0.018,
          flow: [0, -1, 0],
          lift: 0.1,
          colour: i % 2 ? LONG_FUR : FUR,
          tip: DARK_FUR,
          ridge: 0.28,
          flat: true,
        }),
      );
      // Wrinkled elephant lower ankle & foot pad.
      k.add(
        sweep(
          smooth(
            [
              { at: [knee[0], 0, knee[2] + 0.004], w: 0.085, h: 0.092 },
              { at: [knee[0], 0.032, knee[2] + 0.002], w: 0.081, h: 0.087 },
              { at: [knee[0], 0.06, knee[2] + 0.001], w: 0.077, h: 0.082 },
              { at: [knee[0], 0.09, knee[2]], w: 0.071, h: 0.077 },
            ],
            12,
          ),
          { sides: 40, ends: ["open", "open"] },
        ),
        (_x, y) => tone(SKIN_DARK, SKIN, Math.sin(y * 160) * 0.35 + 0.5),
      );
      // Three curved ivory toenails per foot.
      for (const a of [-0.65, 0, 0.65]) {
        const nx = knee[0] + Math.sin(a) * 0.075;
        const nz = knee[2] + 0.006 + Math.cos(a) * 0.081;
        k.add(
          sweep(
            smooth(
              [
                { at: [nx, 0.034, nz], w: 0.022, h: 0.016 },
                { at: [nx + Math.sin(a) * 0.012, 0.01, nz + Math.cos(a) * 0.012], w: 0.024, h: 0.014 },
              ],
              6,
            ),
            { sides: 22, ends: [0.004, 0.003] },
          ),
          (_x, y) => tone(IVORY_DARK, IVORY, (0.034 - y) * 28),
          { shine: 0.25 },
        );
      }
    });
  });
}

const TRUNK_ALL: Ring[] = [
  { at: [0, 0.6, 0.6], w: 0.072 },
  { at: [0, 0.5, 0.675], w: 0.064 },
  { at: [0, 0.38, 0.705], w: 0.053 },
  { at: [0, 0.26, 0.7], w: 0.044 },
  { at: [0, 0.16, 0.71], w: 0.038 },
  { at: [0, 0.095, 0.755], w: 0.033 },
  { at: [0, 0.1, 0.81], w: 0.028 },
];

function head(k: Kit): void {
  k.part("neck", [0, 0.66, 0.24], () => {
    const skullRings: Ring[] = smooth(
      [
        { at: [0, 0.6, 0.2], w: 0.16, h: 0.18 },
        { at: [0, 0.665, 0.35], w: 0.16, h: 0.205 },
        { at: [0, 0.68, 0.47], w: 0.152, h: 0.194 },
        { at: [0, 0.65, 0.57], w: 0.116, h: 0.136 },
        { at: [0, 0.6, 0.63], w: 0.075, h: 0.081 },
      ],
      36,
    );
    k.add(sweep(skullRings, { sides: 56, ends: ["open", 0.012] }), (x, y, z) => (y > 0.77 ? LONG_FUR : shade(FUR, 1 + 0.09 * Math.sin(x * 60 + z * 40))));

    // Shaggy mane behind ears + dense layered fur locks cascading over forehead & cheeks.
    k.group({ z: 0.27 }, () => tier(k, [{ at: [0, 0.46, 0], w: 0.186, h: 0.132 }, { at: [0, 0.62, 0], w: 0.188, h: 0.142 }, { at: [0, 0.8, 0.03], w: 0.132, h: 0.092 }], 68, 0.06, 0.46, 0.7));
    applyPelt(
      k,
      skullRings,
      [
        { t: 0.2, from: 0.05, to: Math.PI - 0.05, n: 22 },
        { t: 0.34, from: 0.1, to: Math.PI - 0.1, n: 22 },
        { t: 0.48, from: 0.15, to: Math.PI - 0.15, n: 20 },
        { t: 0.62, from: 0.2, to: Math.PI - 0.2, n: 18 },
        { t: 0.76, from: 0.25, to: Math.PI - 0.25, n: 14 },
      ],
      (_t, turn, i) => ({
        long: 0.095,
        w: 0.02,
        flow: [Math.cos(turn) * 0.35, -0.75, -0.35],
        lift: 0.12,
        colour: i % 2 ? LONG_FUR : FUR,
        tip: DARK_FUR,
        ridge: 0.32,
        flat: true,
      }),
    );
    for (const [x, y, z, h, t] of [
      [0, 0.905, 0.42, 0.13, 0.75],
      [-0.055, 0.885, 0.38, 0.12, 0.35],
      [0.055, 0.885, 0.38, 0.12, 0.35],
      [0, 0.885, 0.33, 0.12, -0.3],
      [-0.03, 0.86, 0.46, 0.1, 0.95],
      [0.03, 0.86, 0.46, 0.1, 0.95],
    ] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -h * 0.4, 0], w: 0.044 },
              { at: [0, 0.01, 0.01], w: 0.032 },
              { at: [0, h * 0.55, 0.02], w: 0.004 },
            ],
            12,
          ),
          { sides: 20, ends: ["open", 0.002] },
        ),
        (_px, py) => tone(DARK_FUR, LONG_FUR, py / h + 0.3),
        { x, y, z, rx: t, rz: -x * 5 },
      );
    }

    // Studded leather & brass brow war-harness strap + cheek straps.
    const harnessPts: V3[] = [
      [-0.148, 0.675, 0.365],
      [-0.115, 0.75, 0.495],
      [0, 0.775, 0.578],
      [0.115, 0.75, 0.495],
      [0.148, 0.675, 0.365],
    ];
    k.add(sweep(smooth(harnessPts.map((at) => ({ at, w: 0.016, h: 0.008 })), 20), { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
    for (const [hx, hy, hz] of harnessPts) {
      k.add(new SphereGeometry(0.0085, 14, 10), GOLD, { x: hx * 1.03, y: hy + 0.005, z: hz + 0.006, shine: 0.8 });
    }
    both((s) => {
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.115, 0.745, 0.495], w: 0.011, h: 0.005 },
              { at: [s * 0.125, 0.64, 0.535], w: 0.011, h: 0.005 },
              { at: [s * 0.1, 0.56, 0.565], w: 0.011, h: 0.005 },
            ],
            12,
          ),
          { sides: 12, ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
    });
    k.add(shape.rock(0.028, 2), GOLD, { y: 0.776, z: 0.584, s: [1.15, 1.15, 0.55], shine: 0.8 });

    both((s) => {
      // Sculpted eye socket, dark eye, bright amber glint & shaggy brow lock.
      k.add(new SphereGeometry(0.022, 22, 16), 0x241814, { x: s * 0.129, y: 0.665, z: 0.545, s: [0.7, 1.15, 1] });
      k.add(new SphereGeometry(0.0075, 14, 10), 0xe8b86a, { x: s * 0.136, y: 0.67, z: 0.554 });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.11, 0.706, 0.57], w: 0.016, h: 0.012 },
              { at: [s * 0.136, 0.7, 0.53], w: 0.019, h: 0.013 },
              { at: [s * 0.145, 0.685, 0.49], w: 0.012, h: 0.01 },
            ],
            10,
          ),
          { sides: 16, ends: [0.004, 0.004] },
        ),
        LONG_FUR,
      );

      // Sweeping curved ivory tusks with fleshy gum cuff & twin riveted gold war-bands.
      const tusk: [number, number, number, number][] = [
        [0.085, 0.545, 0.56, 0.052],
        [0.14, 0.41, 0.655, 0.047],
        [0.19, 0.31, 0.79, 0.042],
        [0.185, 0.32, 0.93, 0.035],
        [0.135, 0.42, 1.03, 0.026],
        [0.07, 0.54, 1.055, 0.003],
      ];
      k.add(
        sweep(
          smooth(
            tusk.map(([x, y, z, w]) => ({ at: [s * x, y, z] as V3, w })),
            44,
          ),
          { sides: 48, ends: ["open", "open"] },
        ),
        (_x, _y, z) => mixed(IVORY_DARK, IVORY, (z - 0.6) * 5.5),
        { shine: 0.45 },
      );
      k.add(lathe([[0.056, -0.014], [0.06, 0.014]], 32, { ends: ["open", "open"] }), SKIN_DARK, { x: s * 0.088, y: 0.54, z: 0.564, rx: 0.75, ry: s * 0.3 });
      for (const i of [1, 2]) {
        const [x, y, z, w] = tusk[i]!;
        const [a, b] = [tusk[i - 1]!, tusk[i + 1]!];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
        const d = [(b[0] - a[0]) / len * 0.019, (b[1] - a[1]) / len * 0.019, (b[2] - a[2]) / len * 0.019] as const;
        k.add(
          sweep(
            [
              { at: [s * (x - d[0]), y - d[1], z - d[2]], w: w * 1.18 },
              { at: [s * x, y, z], w: w * 1.26 },
              { at: [s * (x + d[0]), y + d[1], z + d[2]], w: w * 1.18 },
            ],
            { sides: 36, ends: ["open", "open"] },
          ),
          (_px, py) => (Math.abs(py - y) < 0.006 ? GOLD : shade(GOLD, 0.82)),
          { shine: 0.8 },
        );
        for (let r = 0; r < 10; r++) {
          const ang = (r / 10) * TAU;
          k.add(new SphereGeometry(0.0055, 12, 8), shade(GOLD, 1.15), { x: s * x + Math.cos(ang) * w * 1.28, y: y + Math.sin(ang) * w * 0.45, z: z + Math.sin(ang) * w * 1.15, shine: 0.85 });
        }
      }

      // Curved furred ears with inner skin fold.
      const ear = (x: number, y: number, z: number): V3 => [s * x, y, z];
      const earGrid: V3[][] = [
        [ear(0.13, 0.79, 0.43), ear(0.135, 0.745, 0.435), ear(0.14, 0.7, 0.44), ear(0.135, 0.66, 0.435), ear(0.13, 0.62, 0.43)],
        [ear(0.155, 0.793, 0.418), ear(0.163, 0.745, 0.42), ear(0.168, 0.698, 0.422), ear(0.158, 0.65, 0.42), ear(0.148, 0.608, 0.42)],
        [ear(0.175, 0.795, 0.405), ear(0.185, 0.745, 0.405), ear(0.19, 0.695, 0.405), ear(0.178, 0.645, 0.408), ear(0.165, 0.595, 0.41)],
        [ear(0.195, 0.793, 0.39), ear(0.205, 0.742, 0.388), ear(0.212, 0.69, 0.388), ear(0.196, 0.635, 0.395), ear(0.18, 0.585, 0.4)],
        [ear(0.21, 0.79, 0.375), ear(0.222, 0.738, 0.372), ear(0.23, 0.685, 0.37), ear(0.212, 0.63, 0.38), ear(0.195, 0.575, 0.39)],
        [ear(0.225, 0.77, 0.352), ear(0.235, 0.725, 0.348), ear(0.242, 0.678, 0.345), ear(0.225, 0.625, 0.358), ear(0.205, 0.572, 0.37)],
        [ear(0.235, 0.75, 0.33), ear(0.245, 0.71, 0.325), ear(0.25, 0.67, 0.32), ear(0.232, 0.62, 0.335), ear(0.215, 0.57, 0.35)],
      ];
      k.part(s > 0 ? EAR_L : EAR_R, ear(0.14, 0.7, 0.42), () =>
        k.add(
          sheet(
            earGrid.map((r) => (s > 0 ? r : [...r].reverse())),
            0.015,
          ),
          (_x, _y, _z, n) => (n.z > 0 ? SKIN : LONG_FUR),
        ),
      );
    });

    // Wrinkled muscular trunk with annular skin folds, upper fur locks, and prehensile tip.
    k.part(TRUNK, [0, 0.6, 0.6], () => {
      const upperTrunk = smooth(TRUNK_ALL.slice(0, 4), 32).map((r, idx) => ({
        ...r,
        w: r.w * (idx > 0 && idx < 31 ? 1 + (idx % 2 ? 0.035 : -0.028) : 1),
      }));
      k.add(sweep(upperTrunk, { sides: 40, ends: [0.02, 0.02] }), (_x, y) => mixed(SKIN, FUR, (y - 0.4) * 5));
      applyPelt(
        k,
        upperTrunk,
        [
          { t: 0.2, from: 0.4, to: Math.PI - 0.4, n: 8 },
          { t: 0.4, from: 0.45, to: Math.PI - 0.45, n: 8 },
          { t: 0.6, from: 0.5, to: Math.PI - 0.5, n: 7 },
        ],
        (_t, _turn, i) => ({
          long: 0.075,
          w: 0.02,
          flow: [0, -1, 0.2],
          lift: 0.14,
          colour: i % 2 ? FUR : LONG_FUR,
          tip: DARK_FUR,
          ridge: 0.3,
          flat: true,
        }),
      );
      k.part(TIP, [0, 0.26, 0.7], () => {
        const lowerTrunk = smooth(TRUNK_ALL.slice(3), 32).map((r, idx) => ({
          ...r,
          w: r.w * (idx > 0 && idx < 31 ? 1 + (idx % 2 ? 0.035 : -0.028) : 1),
        }));
        k.add(sweep(lowerTrunk, { sides: 36, ends: [0.02, 0.008] }), (_x, y) => tone(SKIN_DARK, SKIN, Math.sin(y * 130) * 0.35 + 0.5));
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.105, 0.808], w: 0.022, h: 0.016 },
                { at: [0, 0.118, 0.836], w: 0.013, h: 0.01 },
                { at: [0, 0.129, 0.846], w: 0.003, h: 0.003 },
              ],
              10,
            ),
            { sides: 20, ends: ["open", 0.002] },
          ),
          SKIN_DARK,
        );
      });
    });

    // Shaggy chin beard.
    tier(
      k,
      [
        { at: [0, 0.35, 0.52], w: 0.052, h: 0.036 },
        { at: [0, 0.45, 0.53], w: 0.086, h: 0.061 },
        { at: [0, 0.54, 0.53], w: 0.092, h: 0.072 },
      ],
      48,
      0.05,
      0.35,
      0.54,
    );
  });
}

function platform(k: Kit, banner: number): void {
  // Folded owner-colour caparison cloth with richer drapery ripples, bright gold border, and lower tassels.
  const across = Array.from({ length: 33 }, (_, i) => -1 + (i / 32) * 2);
  const cloth = (z: number, a: number): V3 => {
    const t = Math.abs(a);
    const wave = Math.sin(z * 52 + a * 3.5) * 0.007;
    const ridge = 0.822 + z * 0.12;
    return t > 0.6
      ? [Math.sign(a) * (0.25 + (t - 0.6) * 0.04) + wave * 0.5, ridge - 0.19 - (t - 0.6) * 0.6, z]
      : [Math.sin((a / 0.6) * 1.45) * 0.252, ridge - (0.19 * (1 - Math.cos((a / 0.6) * 1.45))) / (1 - Math.cos(1.45)) + wave * 0.2, z];
  };
  const zRows = Array.from({ length: 27 }, (_, i) => -0.33 + (i / 26) * (0.195 - -0.33));
  k.add(
    sheet(
      zRows.map((z) => [...across].reverse().map((a) => cloth(z, a))),
      0.008,
    ),
    (x, y, z) => {
      if ((Math.abs(x) > 0.24 && y < 0.462 + z * 0.12) || z < -0.3 || z > 0.17) return GOLD;
      return shade(banner, 1.08 + Math.sin(z * 52) * 0.06);
    },
    { crisp: true },
  );
  both((s) => {
    for (const tz of [-0.28, -0.18, -0.08, 0.02, 0.12]) {
      const p = cloth(tz, s * 1.0);
      k.add(shape.cone(0.011, 0.036, 12), GOLD, { x: p[0], y: p[1] - 0.016, z: p[2], rx: Math.PI });
    }
  });

  // Leather belly girth strap & brass buckle holding the platform.
  k.add(
    sweep(
      Array.from({ length: 65 }, (_, i) => {
        const a = (i / 64) * TAU;
        return { at: [Math.sin(a) * 0.23, 0.56 + Math.cos(a) * 0.23, -0.04] as V3, w: 0.017, h: 0.007 };
      }),
      { sides: 8, ends: ["open", "open"], side: [0, 0, 1] },
    ),
    DARK_LEATHER,
  );
  k.add(shape.box(0.03, 0.036, 0.015), GOLD, { x: -0.235, y: 0.56, z: -0.04, shine: 0.72 });

  // Planked timber howdah war platform with carved beams, studs, corner finials, and domed shields.
  k.group({ y: 0.832, z: -0.07 }, () => {
    k.add(shape.box(0.36, 0.035, 0.37), DARK_OAK);
    both((s) => {
      for (const py of [0.026, 0.058, 0.09]) {
        k.add(shape.box(0.024, 0.026, 0.37), py === 0.058 ? shade(OAK, 0.88) : OAK, { x: s * 0.175, y: py });
        k.add(shape.box(0.35, 0.026, 0.024), py === 0.058 ? shade(OAK, 0.88) : OAK, { y: py, z: s * 0.175 });
      }
      k.add(shape.box(0.03, 0.1, 0.022), DARK_OAK, { x: s * 0.177, y: 0.06 });
      k.add(shape.box(0.022, 0.1, 0.03), DARK_OAK, { y: 0.06, z: s * 0.177 });
      k.add(shape.box(0.032, 0.018, 0.4), GOLD, { x: s * 0.176, y: 0.116, shine: 0.7 });
      k.add(shape.box(0.35, 0.018, 0.032), GOLD, { y: 0.116, z: s * 0.176, shine: 0.7 });
      for (const sz of [-1, 1] as const) {
        k.add(shape.cylinder(0.022, 0.024, 0.145, 24), DARK_OAK, { x: s * 0.178, y: 0.065, z: sz * 0.178 });
        k.add(lathe([[0.022, 0], [0.026, 0.012], [0.014, 0.028], [0.003, 0.042]], 28, { ends: ["open", 0.002] }), GOLD, { x: s * 0.178, y: 0.128, z: sz * 0.178, shine: 0.8 });
        k.add(shape.box(0.048, 0.018, 0.048), ROPE, { x: s * 0.178, y: 0.018, z: sz * 0.178 });
      }
      for (const z of [-0.09, 0.09]) {
        const face = z < 0 ? CREAM : shade(banner, 1.15);
        k.group({ x: s * 0.194, y: 0.062, z, ry: s * (Math.PI / 2) }, () => {
          k.add(dome(oval(0.056, 0.056, 40), 0.018, 0.008), face);
          k.add(
            sweep(
              oval(0.055, 0.055, 40)
                .concat([[0.055, 0]])
                .map(([x, y]) => ({ at: [x, y, 0] as const, w: 0.006 })),
              { sides: 12, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            GOLD,
            { shine: 0.75 },
          );
          for (let r = 0; r < 8; r++) {
            const a = (r / 8) * TAU;
            k.add(new SphereGeometry(0.0045, 12, 8), shade(GOLD, 1.15), { x: Math.cos(a) * 0.054, y: Math.sin(a) * 0.054, z: 0.006, shine: 0.85 });
          }
          k.add(shape.cone(0.02, 0.024, 24), STEEL, { z: 0.02, rx: Math.PI / 2, shine: 0.85 });
        });
      }
      for (const py of [0.026, 0.09]) {
        k.add(new SphereGeometry(0.0055, 12, 8), GOLD, { x: s * 0.192, y: py, shine: 0.75 });
      }
    });
  });
}

/** Very-high-detail Troll race for the mammoth platform rider, preserving exact TROLLS.m measures. */
const TROLLS_FINE: Race = {
  ...TROLLS,
  fine: {
    sides: 32,
    rings: 26,
    relief: 0.02,
    sleeve: (c) => c,
  },
  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 32 : 44;
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.088, 0.03], w: 0.035, h: 0.029 },
              { at: [0, -0.06, 0.02], w: 0.057, h: 0.051 },
              { at: [0, -0.02, 0.006], w: 0.063, h: 0.063 },
              { at: [0, 0.024, 0], w: 0.058, h: 0.061 },
              { at: [0, 0.058, -0.008], w: 0.039, h: 0.045 },
            ],
            28,
          ),
          { sides: n, ends: [0.006, 0.012] },
        ),
        TROLLS.skin,
      );
      k.group({ rx: 0.55 }, () => k.add(sweep([{ at: [0, -0.16, -0.012], w: 0.062 }, { at: [0, -0.03, -0.014], w: 0.046 }], { sides: 28, ends: ["open", "open"] }), shade(TROLLS.skin, 0.9)));
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.018, 0.05], w: 0.013, h: 0.013 },
              { at: [0, -0.008, 0.09], w: 0.02, h: 0.021 },
              { at: [0, -0.03, 0.115], w: 0.031, h: 0.026 },
              { at: [0, -0.048, 0.112], w: 0.021, h: 0.018 },
            ],
            22,
          ),
          { sides: 28, ends: ["open", 0.006] },
        ),
        0xa3b89a,
      );
      both((s) => {
        k.add(new SphereGeometry(0.0135, 20, 14), 0xffd84a, { x: s * 0.027, y: 0.004, z: 0.06, s: [0.92, 1.15, 0.7], glow: true });
        k.add(new SphereGeometry(0.0048, 12, 8), 0x261808, { x: s * 0.027, y: 0.004, z: 0.067 });
        k.add(shape.box(0.036, 0.011, 0.018), shade(TROLLS.skin, 0.78), { x: s * 0.029, y: 0.022, z: 0.06, rz: s * 0.22, ry: s * 0.4 });
        k.add(point([s * 0.03, -0.074, 0.062], [s * 0.036, -0.05, 0.078], [s * 0.04, -0.014, 0.078], 0.011, { sides: 16, side: [1, 0, 0], full: 0.9 }), 0xf0e6c8);
        k.add(point([s * 0.054, -0.004, -0.004], [s * 0.112, 0.026, -0.024], [s * 0.162, 0.012, -0.05], 0.024, { flat: 0.4, full: 0.95, sides: 16 }), shade(TROLLS.skin, 0.94));
      });
      if (covered !== "helmet") {
        hair(
          k,
          [
            { at: [0, 0.052, -0.004], w: 0.052, h: 0.045 },
            { at: [0, 0.092, -0.012], w: 0.046, h: 0.042 },
            { at: [0, 0.115, -0.042], w: 0.024, h: 0.024 },
            { at: [0, 0.065, -0.075], w: 0.008, h: 0.008 },
          ],
          0xc8562e,
          32,
          ["open", 0.004],
          0.22,
          0.01,
        );
      }
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.066, flare: 1.34, trim: 0x9a7850, buckle: 0xf0e6c8, torn: 0.026, neck: 0.052, sides: 44 });
    const { shoulder, chest, waist, lean = 0 } = m;
    hair(
      k,
      [
        { at: [0, shoulder.y + 0.06, lean * 0.7], w: 0.048, h: 0.036 },
        { at: [0, shoulder.y + 0.02, lean - chest.h * 0.72], w: 0.052, h: 0.032 },
        { at: [0, chest.y + 0.01, lean * 0.8 - chest.h * 0.98], w: 0.04, h: 0.024 },
        { at: [0, waist.y + 0.03, -waist.h * 0.9], w: 0.012, h: 0.01 },
      ],
      0xc8562e,
      32,
      ["open", 0.006],
      0.24,
      0.012,
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [-chest.w * 0.65, shoulder.y + 0.01, lean], w: 0.016, h: 0.007 },
            { at: [0, chest.y, chest.h * 1.04 + lean], w: 0.016, h: 0.007 },
            { at: [waist.w * 0.82, waist.y + 0.01, waist.h * 0.8], w: 0.016, h: 0.007 },
          ],
          16,
        ),
        { sides: 12, ends: ["open", "open"] },
      ),
      DARK_LEATHER,
    );
    k.add(new SphereGeometry(0.012, 16, 12), GOLD, { y: chest.y, z: chest.h * 1.08 + lean, shine: 0.8 });
  },
  hand(k, m, at, from) {
    const size = 0.033 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.82, 18, 14), shade(TROLLS.skin, 0.92), { x: c * 0.3, z: d * 0.3 });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(
          sweep(
            [0, 0.16, 0.35, 0.54, 0.72, 0.88, 1].map((t) => {
              const e = wrist + a + (b - a) * t;
              return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.18) };
            }),
            { sides: 14, ends: ["open", w * 0.5], side: [0, 1, 0] },
          ),
          TROLLS.skin,
        );
      [-0.65, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.5) * 0.15, 0.84, 0.26));
      finger(0.55, -0.4, -2.1, 0.9, 0.26, 0.15);
    });
  },
  foot: (k, m, ankle, knee) => bareFoot(k, m, ankle, knee, TROLLS.skin, { claw: 0xf0e6c8, wide: 1.25, long: 1.15 }),
};

const BASE = finished("war-mammoths")!;

const DRIVER: EquipmentSet = {
  gait: BASE.gait,
  stance: { handR: [-0.35, -0.4, 0.55], handL: [0.3, -0.62, 0.55], elbowR: [-0.8, -0.3, -0.6], elbowL: [1, -0.3, -0.4], feet: { left: 0, right: 0 } },
  dress: (banner) => ({ tunic: banner }),
  covers: "none",
  weapon(k, f) {
    k.group({ rx: 0.95, ry: 0.12 }, () => {
      k.add(sweep([{ at: [0, -0.22, 0], w: 0.017 }, { at: [0, 0.46, 0], w: 0.013 }], { sides: 24, ends: [0, "open"] }), WOOD);
      k.add(lathe(Array.from({ length: 15 }, (_, i) => [i % 2 ? 0.019 : 0.016, -0.06 + i * 0.009] as const), 24, { ends: ["open", "open"] }), DARK_LEATHER);
      k.add(sweep([{ at: [0, 0.43, 0], w: 0.021 }, { at: [0, 0.47, 0], w: 0.019 }], { sides: 24, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
      k.add(shape.box(0.056, 0.01, 0.01), DARK_STEEL, { y: 0.462, shine: 0.75 });
      k.add(
        sweep(
          [
            { at: [0, 0.47, 0], w: 0.016, h: 0.012 },
            { at: [0, 0.52, 0], w: 0.05, h: 0.016 },
            { at: [0, 0.665, 0], w: 0.003, h: 0.003 },
          ],
          { sides: 8, ends: ["open", 0.002] },
        ),
        STEEL,
        { facet: true, shine: 0.9 },
      );
      pennon(k, 0.445, 0.25, 0.125, f.banner, 5);
    });
  },
};

function buildMammoth(k: Kit, banner: number): void {
  k.group({ z: -0.2 }, () => {
    const trunkRings: Ring[] = smooth(
      [
        { at: [0, 0.5, -0.42], w: 0.112, h: 0.122 },
        { at: [0, 0.525, -0.36], w: 0.182, h: 0.186 },
        { at: [0, 0.545, -0.22], w: 0.217, h: 0.212 },
        { at: [0, 0.565, 0], w: 0.224, h: 0.222 },
        { at: [0, 0.59, 0.15], w: 0.217, h: 0.227 },
        { at: [0, 0.6, 0.27], w: 0.172, h: 0.192 },
      ],
      64,
    );
    k.add(sweep(trunkRings, { sides: 80, ends: [0.03, 0.03] }), furPaint);

    // Lower shaggy coat skirt with deep fur fringe.
    k.group({ z: -0.08 }, () =>
      tier(
        k,
        [
          { at: [0, 0.2, 0], w: 0.226, h: 0.36 },
          { at: [0, 0.36, 0], w: 0.244, h: 0.376 },
          { at: [0, 0.55, 0], w: 0.214, h: 0.342 },
        ],
        128,
        0.085,
        0.3,
        0.55,
      ),
    );
    // Rump and shoulder fur tiers.
    k.group({ z: -0.3 }, () =>
      tier(
        k,
        [
          { at: [0, 0.4, 0], w: 0.226, h: 0.174 },
          { at: [0, 0.55, 0.01], w: 0.21, h: 0.152 },
          { at: [0, 0.68, 0.04], w: 0.132, h: 0.102 },
        ],
        96,
        0.06,
        0.4,
        0.62,
      ),
    );
    k.group({ z: 0.16 }, () =>
      tier(
        k,
        [
          { at: [0, 0.42, 0.01], w: 0.24, h: 0.167 },
          { at: [0, 0.58, 0.01], w: 0.23, h: 0.162 },
          { at: [0, 0.74, 0], w: 0.162, h: 0.117 },
        ],
        96,
        0.06,
        0.42,
        0.66,
      ),
    );

    // Dense layered 3D shaggy fur locks on exposed flanks, rump, and shoulders.
    both((s) => {
      applyPelt(
        k,
        trunkRings,
        Array.from({ length: 16 }, (_, idx) => 0.12 + (idx / 15) * 0.77).map((t) => ({
          t,
          from: s > 0 ? -0.94 : Math.PI + 0.45,
          to: s > 0 ? -0.45 : Math.PI + 0.94,
          n: 18,
        })),
        (_t, _turn, i) => ({
          long: 0.11,
          w: 0.02,
          flow: [0, -1, -0.18],
          lift: 0.11,
          colour: i % 2 ? FUR : LONG_FUR,
          tip: DARK_FUR,
          ridge: 0.3,
          flat: true,
        }),
      );
      applyPelt(
        k,
        trunkRings,
        [
          { t: 0.05, from: s > 0 ? -0.55 : Math.PI - 0.55, to: s > 0 ? 0.55 : Math.PI + 0.55, n: 18 },
          { t: 0.1, from: s > 0 ? -0.58 : Math.PI - 0.48, to: s > 0 ? 0.48 : Math.PI + 0.58, n: 17 },
          { t: 0.15, from: s > 0 ? -0.62 : Math.PI - 0.4, to: s > 0 ? 0.4 : Math.PI + 0.62, n: 16 },
          { t: 0.2, from: s > 0 ? -0.65 : Math.PI - 0.35, to: s > 0 ? 0.35 : Math.PI + 0.65, n: 15 },
        ],
        (_t, _turn, i) => ({
          long: 0.105,
          w: 0.02,
          flow: [0, -1, -0.25],
          lift: 0.11,
          colour: i % 2 ? LONG_FUR : FUR,
          tip: DARK_FUR,
          ridge: 0.3,
          flat: true,
        }),
      );
      applyPelt(
        k,
        trunkRings,
        [
          { t: 0.78, from: s > 0 ? -0.45 : Math.PI - 0.55, to: s > 0 ? 0.55 : Math.PI + 0.45, n: 16 },
          { t: 0.84, from: s > 0 ? -0.42 : Math.PI - 0.6, to: s > 0 ? 0.6 : Math.PI + 0.42, n: 16 },
          { t: 0.9, from: s > 0 ? -0.38 : Math.PI - 0.65, to: s > 0 ? 0.65 : Math.PI + 0.38, n: 16 },
          { t: 0.95, from: s > 0 ? -0.35 : Math.PI - 0.65, to: s > 0 ? 0.65 : Math.PI + 0.35, n: 15 },
        ],
        (_t, _turn, i) => ({
          long: 0.1,
          w: 0.02,
          flow: [0, -1, 0.15],
          lift: 0.11,
          colour: i % 2 ? FUR : LONG_FUR,
          tip: DARK_FUR,
          ridge: 0.3,
          flat: true,
        }),
      );
    });

    both((s) => {
      leg(k, s, true);
      leg(k, s, false);
    });
    head(k);

    k.part("tail", [0, 0.58, -0.44], () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.59, -0.42], w: 0.031 },
              { at: [0, 0.47, -0.485], w: 0.021 },
              { at: [0, 0.36, -0.49], w: 0.036 },
              { at: [0, 0.25, -0.48], w: 0.004 },
            ],
            16,
          ),
          { sides: 32, ends: ["open", "open"] },
        ),
        (_x, y) => (y < 0.36 ? DARK_FUR : LONG_FUR),
      );
    });

    platform(k, banner);
    k.group({ y: 0.882, z: -0.08, s: 0.72 }, () => soldier(k, TROLLS_FINE, DRIVER, banner, { y: 0, z: 0, spread: 0.1 }));
  });
}

export const warMammoths: Finished = {
  gait: BASE.gait,
  wide: BASE.wide,
  build: buildMammoth,
};
