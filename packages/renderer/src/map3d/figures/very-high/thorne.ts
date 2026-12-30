// Very-high-detail Thorne, the druid: high-subdivision weathered sage face with bushy brows and
// multi-lock beard with gold clasp, 64-col folded deep-green hood with 21-leaf serrated oak & holly wreath,
// two-tier 42-leaf mantle, 64-col pleated banner cloak with raised 3D branching oak crest, 120-seg twisted
// 3-strand hemp rope belt with herb pouch, horn flask and crescent sickle, 56-sided wide pleated sleeves with
// articulated hands, 84-col rich pleated gown, and gnarled ivy-wrapped stag-antler staff with glowing nature orb.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, gaze } from "../hero-form";
import { gown, person } from "../persons";
import { finished } from "..";
import { both, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, type Measures, shade, WOOD } from "../soldier";

const SKIN = 0xd6a988;
const SKIN_SHADE = shade(SKIN, 0.9);
const BEARD = 0xc4c7c4;
const MOSS = 0x7d9a4c;
const DEEP = 0x5c7a40;
const LEAVES = [0x8fb24a, 0x6c9440, 0xa9b84c, 0xc98f3a, 0x7ba348] as const;
const ANTLER = 0xe9dcbc;
const ROPE = 0xd9c08a;
const BERRY = 0xd6402f;
const ORB = 0xa6ff6a;
const STEEL = 0xaeb8c2;

const M = person(1.17, {
  shoulder: { x: 0.098, y: 0.362 },
  lean: 0.022,
  head: { y: 0.458, z: 0.052, r: 0.069 },
  chest: { w: 0.094, h: 0.07 },
  waist: { w: 0.08, h: 0.064 },
});

const STANCE: EquipmentSet["stance"] = {
  twist: -0.1,
  handR: [-0.42, -0.36, 0.58],
  handL: [0.14, -0.42, 0.56],
  elbowR: [-0.8, -0.5, -0.5],
  elbowL: [1, -0.5, -0.3],
  feet: { left: 0.03, right: -0.02 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** High-subdivision sculpted serrated oak-like leaf hanging down from 0, with raised midrib vein and lobed edges. */
function oakLeaf(k: Kit, long: number, wide: number, colour: number): void {
  const tLevels = [0, 0.09, 0.18, 0.27, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1];
  const lobes = [0.22, 0.56, 0.82, 0.74, 0.64, 0.88, 1.05, 0.9, 0.72, 0.64, 0.52, 0.28, 0.06];
  const rows = tLevels.map((t, idx): V3[] => {
    const w = lobes[idx]! * wide;
    const curl = Math.sin(t * Math.PI) * 0.009 - t * t * 0.007;
    return [
      [-w, -t * long, curl - 0.003],
      [-w * 0.72, -t * long, curl - 0.0005],
      [-w * 0.45, -t * long, curl + 0.002],
      [-w * 0.2, -t * long, curl + 0.0035],
      [0, -t * long, curl + 0.0055],
      [w * 0.2, -t * long, curl + 0.0035],
      [w * 0.45, -t * long, curl + 0.002],
      [w * 0.72, -t * long, curl - 0.0005],
      [w, -t * long, curl - 0.003],
    ];
  });
  k.add(
    sheet(rows.reverse() as V3[][], 0.0022),
    (x, y) => (y > -long * 0.18 ? shade(colour, 0.84) : Math.abs(x) < wide * 0.2 ? shade(colour, 1.18) : colour),
  );
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Weathered sage face & cranium.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.022, h: 0.02 },
            { at: [0, -0.064, 0.01], w: 0.045, h: 0.045 },
            { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 },
            { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ],
          32,
        ),
        { sides: 56, ends: [0.005, "open"] },
      ),
      (x, y, z) => {
        if (z > 0.02 && Math.abs(x) > 0.028 && y > -0.046 && y < -0.004) return shade(SKIN, 0.96);
        if (y < -0.06) return SKIN_SHADE;
        return SKIN;
      },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.13, -0.012], w: 0.037 },
            { at: [0, -0.05, -0.006], w: 0.034 },
          ],
          10,
        ),
        { sides: 36, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
    );

    // Prominent aquiline sage nose with nostrils.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.012, 0.06], w: 0.006, h: 0.006 },
            { at: [0, -0.012, 0.072], w: 0.013, h: 0.012 },
            { at: [0, -0.022, 0.076], w: 0.016, h: 0.013 },
            { at: [0, -0.03, 0.068], w: 0.01, h: 0.008 },
          ],
          20,
        ),
        { sides: 26, ends: ["open", 0.005] },
      ),
      shade(SKIN, 0.95),
    );

    both((s) => {
      gaze(k, s, [0.0275, 0, 0.0595], 0.0125, 0x2c3a22, { tall: 1.12 });
      for (const [offY, light] of [
        [0, 1],
        [0.005, 1.15],
      ] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.008, 0.021 + offY, 0.069], w: 0.0072 },
                { at: [s * 0.03, 0.025 + offY, 0.065], w: 0.009 },
                { at: [s * 0.054, 0.022 + offY, 0.047], w: 0.0045 },
              ],
              20,
            ),
            { sides: 18, ends: [0.003, 0.003], side: [0, 1, 0] },
          ),
          shade(BEARD, light),
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.02, -0.018, 0.064], w: 0.0022 },
              { at: [s * 0.044, -0.028, 0.052], w: 0.0018 },
            ],
            8,
          ),
          { sides: 10, ends: [0.001, 0.001] },
        ),
        SKIN_SHADE,
      );
    });

    // Multi-layered flowing grey druid beard down to the belt, with visible gold clasp.
    const lock = (pts: readonly V3[], w: readonly number[], c: number, sides = 22): void => {
      k.add(
        sweep(
          smooth(
            pts.map((at, i) => ({ at, w: w[i]!, h: w[i]! * 0.78 })),
            32,
          ),
          { sides, ends: [0.004, 0.003], side: [1, 0, 0] },
        ),
        c,
      );
    };
    lock(
      [
        [0, -0.028, 0.052],
        [0, -0.075, 0.068],
        [0, -0.15, 0.084],
        [0, -0.22, 0.078],
        [0, -0.275, 0.068],
      ],
      [0.022, 0.032, 0.032, 0.02, 0.003],
      shade(BEARD, 1.06),
      26,
    );
    lock(
      [
        [0, -0.06, 0.07],
        [0.006, -0.13, 0.09],
        [-0.004, -0.2, 0.085],
        [0, -0.255, 0.074],
      ],
      [0.016, 0.018, 0.012, 0.002],
      shade(BEARD, 1.15),
      22,
    );
    // Visible gold druid beard ring near the lower braid.
    k.add(new TorusGeometry(0.018, 0.0045, 16, 36), GOLD, { y: -0.215, z: 0.081, rx: 1.48, shine: 0.85 });

    both((s) => {
      lock(
        [
          [s * 0.024, -0.034, 0.044],
          [s * 0.032, -0.075, 0.06],
          [s * 0.034, -0.15, 0.082],
          [s * 0.022, -0.19, 0.076],
          [s * 0.012, -0.23, 0.066],
        ],
        [0.018, 0.025, 0.025, 0.016, 0.003],
        s > 0 ? BEARD : shade(BEARD, 0.94),
        24,
      );
      lock(
        [
          [s * 0.044, -0.038, 0.032],
          [s * 0.056, -0.075, 0.048],
          [s * 0.058, -0.125, 0.068],
          [s * 0.038, -0.15, 0.06],
          [s * 0.02, -0.17, 0.05],
        ],
        [0.014, 0.019, 0.019, 0.012, 0.003],
        shade(BEARD, 0.88),
        20,
      );
      k.add(
        sweep(
          smooth(
            (
              [
                [s * 0.003, -0.034, 0.073],
                [s * 0.03, -0.042, 0.072],
                [s * 0.056, -0.072, 0.06],
                [s * 0.064, -0.112, 0.058],
              ] as const
            ).map((at, i) => ({ at, w: [0.01, 0.012, 0.009, 0.002][i]!, h: [0.008, 0.01, 0.007, 0.002][i]! })),
            22,
          ),
          { sides: 18, ends: [0.003, 0.002], side: [0, 1, 0] },
        ),
        shade(BEARD, 1.15),
      );
      lock(
        [
          [s * 0.058, 0.03, 0.03],
          [s * 0.074, -0.03, 0.026],
          [s * 0.078, -0.105, 0.03],
        ],
        [0.014, 0.016, 0.004],
        BEARD,
        20,
      );
    });

    // Sculpted deep-green druid hood with fabric creases, dorsal seam, and moss-green trim.
    const w = 0.088;
    const h = 0.098;
    const front = 0.05;
    const deep = 0.165;
    const droop = 0.05;
    const cols = 64;
    const as = Array.from({ length: cols }, (_, i) => ((i / (cols - 1)) * 2 - 1) * 2.45);
    const hoodAt = (s: number, a: number): V3 => {
      const r = Math.sqrt(Math.max(0, 1 - Math.max(0, s - 0.35) ** 1.8 / 0.65 ** 1.8));
      const fold = Math.sin(s * 18 + Math.abs(a) * 5) * 0.0045 * Math.sin(s * Math.PI);
      return [Math.sin(a) * (w * r + fold), Math.cos(a) * (h * r + fold) + 0.004 - droop * s * s, front - s * deep + (1 - s) * 0.02 * Math.cos(a)];
    };
    const hoodRows = Array.from({ length: 20 }, (_, i) => i / 19).map((s) => as.map((a) => hoodAt(s, a)));
    k.add(sheet(hoodRows, 0.005), (_x, _y, z) => (z < -0.06 ? shade(DEEP, 0.85) : DEEP));
    k.add(sweep(as.map((a): Ring => ({ at: hoodAt(0, a), w: 0.0078 })), { sides: 20, ends: [0.003, 0.003], side: [0, 0, 1] }), shade(MOSS, 1.15), {
      shine: 0.2,
    });

    // Botanical wreath of twisted twigs, serrated veined oak leaves & holly berry clusters around the hood.
    const twigPts: Ring[] = Array.from({ length: 48 }, (_, i) => {
      const a = ((i / 47) * 2 - 1) * 1.7;
      return {
        at: [Math.sin(a) * 0.092, 0.044 + Math.cos(a) * 0.028, 0.008 + Math.cos(a) * 0.056],
        w: 0.0035,
      };
    });
    k.add(sweep(twigPts, { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), WOOD);
    for (let i = 0; i < 21; i++) {
      const a = (i - 10) * 0.17;
      k.group(
        {
          x: Math.sin(a) * 0.092,
          y: 0.038 + Math.cos(a) * 0.028,
          z: 0.012 + Math.cos(a) * 0.058,
          ry: a,
          rz: Math.PI + (i % 2 ? 0.52 : -0.52),
          rx: -0.35,
        },
        () => oakLeaf(k, 0.054, 0.018, LEAVES[i % 5]!),
      );
      if (i % 3 === 1) {
        for (const [bx, by] of [
          [0, 0],
          [0.009, 0.006],
          [-0.008, 0.005],
        ] as const) {
          k.add(new SphereGeometry(0.0075, 18, 12), BERRY, {
            x: Math.sin(a) * 0.096 + bx,
            y: 0.042 + Math.cos(a) * 0.028 + by,
            z: 0.02 + Math.cos(a) * 0.062,
            shine: 0.35,
          });
        }
      }
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u, lean = 0 } = m;
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y - 0.02, 0], w: waist.w * 1.02, h: waist.h * 1.02 },
          { at: [0, waist.y + 0.02, 0], w: waist.w * 1.03, h: waist.h * 1.03 },
          { at: [0, chest.y, lean], w: chest.w, h: chest.h },
          { at: [0, shoulder.y, lean], w: chest.w * 0.95, h: chest.h * 0.9 },
          { at: [0, shoulder.y + 0.036 * u, lean * 1.3], w: 0.045 * u, h: 0.04 * u },
        ],
        28,
      ),
      { sides: 56, ends: ["open", "open"], square: 2.3 },
    ),
    MOSS,
  );

  // Twisted 3-strand helical hemp rope belt + dangling knotted rope ends.
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const phase = (sIdx * TAU) / 3;
    const rings: Ring[] = Array.from({ length: 120 }, (_, i) => {
      const a = (i / 119) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      const rOff = Math.cos(a * 14 + phase) * 0.0045 * u;
      const yOff = Math.sin(a * 14 + phase) * 0.0045 * u;
      return {
        at: [c * f * (waist.w * 1.08 + rOff), waist.y + yOff, d * f * (waist.h * 1.08 + rOff)],
        w: 0.0065 * u,
      };
    });
    k.add(sweep(rings, { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), shade(ROPE, sIdx === 0 ? 1.06 : sIdx === 1 ? 0.92 : 1.0));
  }
  k.add(new SphereGeometry(0.015 * u, 24, 18), ROPE, { x: 0.02, y: waist.y, z: waist.h * 1.12 });
  for (const x of [0.012, 0.032]) {
    k.add(
      sweep(
        smooth(
          [
            { at: [x, waist.y, waist.h * 1.1], w: 0.0065 },
            { at: [x + 0.008, waist.y - 0.055, waist.h * 1.42], w: 0.0055 },
            { at: [x + 0.004, waist.y - 0.115, waist.h * 1.62], w: 0.0085 },
          ],
          22,
        ),
        { sides: 18, ends: [0.002, 0.003] },
      ),
      ROPE,
    );
  }

  // Sculpted leather herb pouch + bronze-banded horn flask on right hip.
  k.group({ x: -waist.w * 0.98, y: waist.y - 0.038, z: 0.048, ry: -0.6 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.024, 0], w: 0.021, h: 0.014 },
            { at: [0, 0, 0], w: 0.024, h: 0.016 },
            { at: [0, 0.02, 0], w: 0.016, h: 0.011 },
          ],
          10,
        ),
        { sides: 36, square: 2.6, ends: [0.004, 0.002] },
      ),
      LEATHER,
    );
    k.add(
      plate(
        [
          [-0.018, 0.018],
          [-0.015, -0.006],
          [0, -0.014],
          [0.015, -0.006],
          [0.018, 0.018],
        ],
        0.004,
        0.001,
      ),
      DARK_LEATHER,
      { z: 0.015 },
    );
    k.add(new SphereGeometry(0.0045, 16, 12), GOLD, { y: -0.008, z: 0.019, shine: 0.8 });
  });
  k.group({ x: -waist.w * 1.05, y: waist.y - 0.032, z: -0.01, ry: -1.3, rz: 0.35 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.045, 0.014], w: 0.003 },
            { at: [0, -0.015, 0.004], w: 0.011 },
            { at: [0, 0.022, 0], w: 0.015 },
          ],
          20,
        ),
        { sides: 26, ends: [0.002, 0.002] },
      ),
      ANTLER,
    );
    k.add(
      lathe(
        [
          [0.015, 0.012],
          [0.016, 0.022],
        ],
        28,
      ),
      GOLD,
      { shine: 0.8 },
    );
  });

  // Bronze druid crescent sickle angled visibly forward on left hip.
  k.group({ x: waist.w * 1.04, y: waist.y - 0.034, z: 0.048, ry: 0.42, rz: -0.25 }, () => {
    k.add(
      lathe(
        [
          [0.0075, -0.038],
          [0.0085, 0.022],
        ],
        24,
      ),
      WOOD,
    );
    k.add(
      lathe(
        [
          [0.0095, 0.018],
          [0.0095, 0.028],
        ],
        24,
      ),
      GOLD,
      { shine: 0.8 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.028, 0], w: 0.0075, h: 0.003 },
            { at: [0.02, 0.056, 0], w: 0.0085, h: 0.003 },
            { at: [0.046, 0.068, 0], w: 0.0065, h: 0.0025 },
            { at: [0.066, 0.052, 0], w: 0.002, h: 0.0015 },
          ],
          16,
        ),
        { sides: 10, ends: ["open", 0.001], side: [0, 0, 1] },
      ),
      STEEL,
      { shine: 0.9, facet: true },
    );
  });
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const u = m.unit;
  const y0 = m.shoulder.y + 0.026 * u;
  const end = 0.06;
  const top = m.shoulder.x * 1.02;
  const hem = m.shoulder.x * 1.7;
  const z0 = m.chest.h * 1.12;
  const back = 0.125;
  const wrap: readonly [number, number] = [m.chest.h * 0.95, m.chest.h * 0.95 + 0.044];
  const folds = 5;
  const depth = 0.016;
  const from = 0.08;
  const torn = 0.03;
  const edge = 0.09;
  const long = y0 - end;

  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z0 + 0.012 + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [
      a * w,
      y0 - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift,
      -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold,
    ];
  };

  k.part("tail", [0, y0, -z0], () =>
    k.soft(
      (_x, y) => Math.max(0, (y0 - y) / (y0 - end)) ** 1.3,
      () => {
        const cols = 64;
        const down = [...Array.from({ length: 20 }, (_, i) => (i / 19) * (1 - edge)), 1 - edge * 0.5, 1];
        const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - from) / 0.55);
        const across = (i: number): number => (i / cols) * 2 - 1;
        const rows = down.map((t) =>
          Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 8 === 0 ? torn : t === 1 && i % 4 === 0 ? torn * 0.5 : 0)),
        );
        k.add(
          sheet(rows, 0),
          byCell(cols, (j, i) => (j >= down.length - 3 || i <= 1 || i >= cols - 2 ? LEAVES[2] : banner)),
        );
        k.add(
          sheet(
            Array.from({ length: 14 }, (_, i) => 1 - edge - (i / 13) * (1 - edge)).map((t) =>
              Array.from({ length: 24 }, (_, i) => at((i / 23) * 2 - 1, t, depth * ease((t - from) / 0.55) + 0.007)),
            ),
            0,
          ),
          DEEP,
        );

        // Raised 3D oak-tree crest sitting flush on the broad central fold.
        const down0 = 0.56;
        const size = 0.062;
        const reach = (size * 1.15) / long;
        const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
        k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.005, ry: Math.PI }, () =>
          k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
            for (const o of CREST.tree) k.add(plate(o, 0.09, 0.018), GOLD, { shine: 0.65 });
          }),
        );
      },
    ),
  );
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  buildCloak(k, m, banner);

  // Deep-green draped cowl cape round the shoulders with jagged organic hem.
  const [y, z] = [m.shoulder.y, (m.shoulder.z ?? 0) / 2];
  const wCape = m.shoulder.x + 0.036 * m.arm;
  const deep = m.chest.h + Math.abs(z);
  const cowlGeo = sweep(
    smooth(
      [
        { at: [0, y - 0.035 * u, z], w: wCape * 1.08, h: deep * 1.5 },
        { at: [0, y - 0.021 * u, z], w: wCape * 1.06, h: deep * 1.44 },
        { at: [0, y + 0.006 * u, z], w: wCape * 0.94, h: deep * 1.22 },
        { at: [0, y + 0.026 * u, z], w: wCape * 0.72, h: deep * 1.02 },
        { at: [0, y + 0.046 * u, z * 1.2], w: 0.048 * u, h: 0.045 * u },
      ],
      14,
    ),
    { sides: 64, ends: ["open", "open"], square: 2.2 },
  );
  const cp = cowlGeo.getAttribute("position");
  for (let i = 1; i < 64; i += 2) cp.setY(i, cp.getY(i) + 0.012 * u);
  cowlGeo.computeVertexNormals();
  k.add(cowlGeo, DEEP);

  // Two lush tiers of 42 serrated veined oak leaves over the shoulders + gold sun-leaf clasp brooch.
  const [wS, dS, yS] = [m.shoulder.x + 0.04 * m.arm, m.chest.h, m.shoulder.y];
  for (const [n, r, up, long] of [
    [24, 1.02, -0.012, 0.072],
    [18, 0.78, 0.026, 0.06],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      const onBack = Math.cos(a) < -0.15;
      const backShort = onBack ? 0.6 : 1;
      k.group(
        {
          x: Math.sin(a) * wS * r,
          y: yS + up * u,
          z: Math.cos(a) * dS * 1.42 * r - (onBack ? 0.014 : 0),
          ry: a,
          rx: onBack ? -0.62 : -0.34,
          rz: i % 2 ? 0.16 : -0.12,
        },
        () => oakLeaf(k, long * backShort, 0.024, LEAVES[(i * 3 + n) % 5]!),
      );
    }
  }
  k.add(
    lathe(
      [
        [0.022, 0],
        [0.018, 0.012],
        [0.006, 0.018],
      ],
      36,
      { ends: ["open", 0.002] },
    ),
    GOLD,
    { x: 0.072, y: yS + 0.004, z: dS * 1.32, rx: Math.PI / 2, shine: 0.85 },
  );
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const u = m.unit;
  const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const long = Math.hypot(...way);
  const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
  const flat = Math.hypot(tx, tz) || 1;
  const [sx, sz] = [tz / flat, -tx / flat];
  const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const sides = 56;
  const ring = (t: number, w: number, hang: number): V3[] =>
    Array.from({ length: sides + 1 }, (_, i): V3 => {
      const a = -Math.PI / 2 + (i / sides) * TAU;
      const under = Math.max(0, -Math.sin(a)) * hang;
      const fold = 1 + 0.06 * Math.sin(a * 6) * hang;
      const [x, y] = [Math.cos(a) * w * (1 - 0.35 * hang - 0.3 * under) * fold, Math.sin(a) * w * fold];
      const along = t * long - under * 0.072 * u * 0.35;
      return [
        from[0] + tx * along + sx * x + up[0] * y,
        from[1] + ty * along + up[1] * y - under ** 1.3 * 0.072 * u,
        from[2] + tz * along + sz * x + up[2] * y,
      ];
    });
  const rim = ring(0.84, 0.058 * u, 1);
  k.add(
    sheet(
      [
        ring(-0.12, 0.033 * m.arm, 0),
        ring(0.02, 0.036 * u, 0.12),
        ring(0.15, 0.039 * u, 0.24),
        ring(0.28, 0.042 * u, 0.35),
        ring(0.44, 0.047 * u, 0.54),
        ring(0.6, 0.052 * u, 0.72),
        ring(0.72, 0.055 * u, 0.86),
        rim,
      ],
      0,
    ),
    MOSS,
  );
  k.add(sheet([rim, ring(0.68, 0.04 * u, 0.72), ring(0.54, 0.025 * u, 0.5)], 0), shade(MOSS, 0.58));
  k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.0058 * u })), { sides: 16, ends: ["open", "open"], side: [tx, ty, tz] }), shade(DEEP, 0.85));

  const size = 0.03 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 28, 20), SKIN, { x: c * 0.25, z: d * 0.25, s: [1, 1.02, 0.94] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.28, 0.62, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.24) };
      });
      k.add(sweep(smooth(pts, 12), { sides: 20, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.02));
    };
    const curl = side > 0 ? 2.4 : 3.8;
    [-0.65, -0.22, 0.22, 0.62].forEach((y, i) => finger(y, 0.68, curl - Math.abs(i - 1.5) * 0.12, 0.85, 0.22));
    finger(0.55, -0.35, side > 0 ? -1.45 : -2.05, 0.9, 0.22, 0.15);
  });
}

function buildFoot(k: Kit, _m: Measures, [x, y, z]: V3): void {
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.026, z - 0.012], w: 0.03, h: 0.022 },
          { at: [x * 1.05, y - 0.026, z + 0.048], w: 0.034, h: 0.022 },
          { at: [x * 1.1, y - 0.034, z + 0.095], w: 0.024, h: 0.014 },
        ],
        22,
      ),
      { sides: 36, ends: [0.01, 0.012] },
    ),
    shade(LEATHER, 0.95),
  );
  k.add(
    sweep(
      smooth(
        [
          { at: [x - 0.028, y - 0.028, z + 0.035], w: 0.004 },
          { at: [x * 1.04, y - 0.008, z + 0.038], w: 0.005 },
          { at: [x + 0.028, y - 0.028, z + 0.035], w: 0.004 },
        ],
        10,
      ),
      { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] },
    ),
    DARK_LEATHER,
  );
}

function buildStaff(k: Kit, f: Fit): void {
  const foot = -f.handR[1] / f.m.unit + 0.014;
  // Gnarled ancient oak staff with organic root-twists, leather grip, spiral climbing ivy vine, and stag antlers.
  const staffSpine = smooth(
    [
      { at: [0.006, foot, 0.004], w: 0.013 },
      { at: [-0.007, foot * 0.55, 0], w: 0.0145 },
      { at: [0.004, -0.02, 0], w: 0.0135 },
      { at: [-0.005, 0.12, 0.005], w: 0.0155 },
      { at: [0.003, 0.25, 0], w: 0.014 },
      { at: [0, 0.32, 0], w: 0.019 },
    ],
    64,
  );
  const staffGeo = sweep(staffSpine, { sides: 36, ends: [0.005, 0.005] });
  const sp = staffGeo.getAttribute("position");
  for (let i = 0; i < sp.count; i++) {
    const [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
    const bark = 1 + 0.08 * Math.cos(Math.atan2(z, x) * 6 + y * 18);
    sp.setXYZ(i, x * bark, y, z * bark);
  }
  staffGeo.computeVertexNormals();
  k.add(staffGeo, (_x, y) => (Math.abs(y) < 0.042 ? DARK_LEATHER : WOOD));

  // Spiral climbing vine with 9 serrated oak leaves along the shaft.
  const vine = Array.from({ length: 84 }, (_, i): V3 => {
    const t = i / 83;
    const a = t * 12;
    return [Math.sin(a) * 0.0185, 0.04 + t * 0.265, Math.cos(a) * 0.0185];
  });
  k.add(sweep(vine.map((at) => ({ at, w: 0.0042 })), { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] }), DEEP);
  for (const i of [6, 15, 24, 34, 44, 54, 64, 74, 80]) {
    k.group({ x: vine[i]![0], y: vine[i]![1], z: vine[i]![2], ry: i * 0.4, rz: 0.9 }, () => oakLeaf(k, 0.048, 0.016, LEAVES[i % 5]!));
  }
  k.add(
    lathe(
      [
        [0.02, -0.014],
        [0.024, 0],
        [0.02, 0.014],
      ],
      36,
      { ends: ["open", "open"] },
    ),
    GOLD,
    { y: 0.318, shine: 0.85 },
  );

  k.group({ y: 0.33 }, () => {
    both((s) => {
      // Antler burr coronet ring at base of each beam.
      k.add(
        lathe(
          [
            [0.017, -0.008],
            [0.022, 0],
            [0.016, 0.008],
          ],
          32,
        ),
        shade(ANTLER, 0.82),
        { x: s * 0.014, y: -0.002, rz: -s * 0.8, shine: 0.15 },
      );
      const beam: V3[] = [
        [s * 0.004, -0.01, 0],
        [s * 0.05, 0.022, -0.012],
        [s * 0.112, 0.07, -0.01],
        [s * 0.135, 0.15, 0.002],
        [s * 0.105, 0.224, 0.016],
      ];
      const beamW = [0.0165, 0.0165, 0.0138, 0.0108, 0.003];
      k.add(
        sweep(
          smooth(
            beam.map((at, i) => ({ at, w: beamW[i]!, h: beamW[i]! * 0.9 })),
            40,
          ),
          { sides: 32, ends: [0.004, 0.003], side: [0, 0, 1] },
        ),
        (_x, y) => (y < 0.03 ? shade(ANTLER, 0.86) : ANTLER),
        { shine: 0.18 },
      );
      for (const [i, to, w] of [
        [1, [s * 0.052, 0.098, 0.03], 0.0108],
        [2, [s * 0.178, 0.098, 0.018], 0.0102],
        [3, [s * 0.186, 0.2, 0.014], 0.0088],
        [3, [s * 0.075, 0.174, 0.022], 0.0082],
      ] as const) {
        const [a, b] = [beam[i]!, to as unknown as V3];
        k.add(
          sweep(
            smooth(
              [
                { at: a, w },
                { at: [(a[0] + b[0]) / 2 + s * 0.008, (a[1] + b[1]) / 2 - 0.008, (a[2] + b[2]) / 2], w: w * 0.82 },
                { at: b, w: 0.0022 },
              ],
              24,
            ),
            { sides: 24, ends: [0.002, 0.002], side: [0, 0, 1] },
          ),
          ANTLER,
          { shine: 0.18 },
        );
      }
    });
    k.part("spark", [0, 0.082, 0], () => {
      k.add(shape.rock(0.032, 3), ORB, { y: 0.082, glow: true });
      k.add(shape.rock(0.018, 2), 0xeaffc8, { y: 0.082, glow: true });
    });
    k.add(shape.cone(0.013, 0.052, 28), DARK_LEATHER, { y: 0.028 });
  });
}

function buildThorne(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 =>
    turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: MOSS, cuff: MOSS, legs: DEEP, boots: LEATHER, belt: LEATHER },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [
      side * 0.15,
      0,
      1,
    ]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      gown(k, fit, side, {
        wide: 1.8,
        deep: 1.85,
        fold: 0.11,
        cols: 84,
        hem: (a) => (Math.round(a * 5) % 2 ? 0.012 : 0),
        colour: (t, a) => (t > 0.94 ? shade(DEEP, 0.85) : t > 0.89 ? LEAVES[2] : a < 0.36 ? shade(MOSS, 1.2) : MOSS),
      });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, M, end));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft(
      (_x, y) => (y - M.waist.y + 0.02) / 0.06,
      () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)),
    );
    k.group({ ry: twist }, () => {
      k.group({ z: M.lean ?? 0 }, () => buildChestGear(k, { ...fit, m: { ...M, shoulder: { ...M.shoulder, z: 0 } } }));
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number =>
          0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const sleeveRings = smooth([up(-0.16, 0.029), up(0.2, 0.0385), up(0.86, 0.03), down(0.14, 0.033), down(0.88, 0.054)], 40);
              k.add(sweep(sleeveRings, { sides: 48, ends: [0.014 * M.arm, -0.03 * M.arm] }), MOSS);
            });
            buildHand(k, M, end, mid, side);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () =>
          k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildStaff(k, fit)),
        );
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const thorne: Finished = {
  gait: finished("thorne")!.gait,
  build: (k, banner) => buildThorne(k, banner),
};
