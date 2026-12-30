// High-detail equipment set: priests (docs/art/high-detail.md).
// Same silhouette, stance, colours, gait and Fit-based placement as ordinary PRIESTS, enriched with sculpted wimple & mitre
// with gold orphrey and lappets, pleated mantle & stole, golden sun breastplate, deeply fluted robe, and ornate sun staff.
import { BufferAttribute, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, oval, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { PRIESTS } from "../figures/sets-magic";
import { both, CREAM, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, WOOD } from "../figures/soldier";

export const limit = 12000;

const ROBE_CLOTH = 0xece4d2;
const COIF_CLOTH = 0xf3ecdc;
const SUN_GLOW = 0xfff2b0;
const SUN_CORE = 0xffffff;

/** Smoothly interpolates a lathe profile through `n` steps. */
const smoothProfile = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(
    profile.map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
    n,
  ).map(({ at, w }) => [w, at[1]] as const);

/** Deeply pleated half-skirt of a long clerical robe with gold piping, banner hem, and ornate front tabard. */
function richSkirt(k: Kit, { m }: Fit, side: 1 | -1, cloth: number, trim: number, front: number): void {
  const { waist, unit: u } = m;
  const top = waist.y - 0.003;
  const long = top - 0.016;
  const [wide, deep] = [Math.max(waist.w * 1.84, m.hip.x * 1.38 + 0.052 * m.leg), Math.max(waist.h * 1.94, 0.054 + 0.048 * m.leg)];
  const under = (0.016 * u) / long;
  const grow = (t: number): number => (t <= under ? (t / under) * 0.14 : 0.14 + 0.86 * ((t - under) / (1 - under)) ** 0.52);

  const point = (t: number, a: number, foldAmt: number): V3 => {
    const g = grow(t);
    const r = 1 + foldAmt * 0.058 * t ** 0.65;
    return [
      side * Math.sin(a) ** 0.92 * (waist.w * 0.98 + (wide - waist.w * 0.98) * g) * r,
      top - t * long,
      Math.cos(a) * (waist.h * 0.98 + (deep - waist.h * 0.98) * g) * r,
    ];
  };

  const cols = 17;
  const turns = Array.from({ length: cols }, (_, i) => (i / (cols - 1)) * Math.PI);
  const foldAt = (a: number, i: number): number => (i === 0 || i === cols - 1 ? 0 : 0.35 + Math.cos(a * 5) * 0.65);

  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / (m.hip.x * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.95,
    () => {
      const ts = [1, 0.965, 0.935, 0.915, 0.78, 0.64, 0.5, 0.36, 0.24, 0.13, under, 0];
      const oriented = (list: V3[][]): V3[][] => (side > 0 ? list : list.map((r) => [...r].reverse()));
      const rows = ts.map((t) => turns.map((a, i) => point(t, a, foldAt(a, i))));
      const trimRows = oriented(rows.slice(0, 4));
      const bodyRows = oriented(rows.slice(3));

      // Lower banner hem + crisp gold piping band.
      const goldLineY = top - 0.928 * long;
      k.add(
        sheet(trimRows, 0),
        (_x, py) => (py > goldLineY ? GOLD : trim),
        { crisp: true },
      );
      // Inner cloth hem lining (correctly wound for both sides).
      const liningRows = ts.slice(0, 3).map((t) => turns.map((a, i) => {
        const p = point(t, a, foldAt(a, i));
        return [p[0] * 0.96, p[1], p[2] * 0.96] as V3;
      }));
      k.add(sheet(side > 0 ? [...liningRows].reverse() : liningRows.map((r) => [...r].reverse()), 0), shade(cloth, 0.58));

      // Pleated cream robe body with shaded fold troughs.
      k.add(sheet(bodyRows, 0), (x, _py, z) => {
        const a = Math.atan2(Math.abs(x) / wide, z / deep);
        const crest = Math.cos(a * 5);
        return crest < -0.25 ? shade(cloth, 0.85) : crest > 0.45 ? shade(cloth, 1.04) : cloth;
      });
    },
  );

  if (side < 0) return;

  // Front banner stole-tabard between the legs with gold piping and golden cross-border near the hem.
  k.soft(
    () => 0,
    () => {
      const half = 0.028 * u;
      const tabTs = [1.004, 0.93, 0.84, 0.62, 0.4, 0.2, under * 0.9];
      const tabCols = [-1, -0.68, 0, 0.68, 1];
      const tabRows = tabTs.map((t): V3[] =>
        tabCols.map((s) => [
          s * half * (0.82 + t * 0.36),
          top - t * long,
          point(t, 0, 0)[2] + 0.012 - Math.abs(s) * 0.002,
        ]),
      );
      k.add(
        sheet(tabRows, 0),
        (x, py) => {
          const t = (top - py) / long;
          const edgeX = half * (0.82 + t * 0.36) * 0.72;
          if (Math.abs(x) > edgeX || (t > 0.89 && t < 0.94)) return GOLD;
          if (t > 0.74 && t < 0.86 && (Math.abs(x) < 0.004 * u || (t > 0.785 && t < 0.815 && Math.abs(x) < 0.013 * u))) return GOLD;
          return front;
        },
        { crisp: true },
      );
    },
  );
}

/** Smoothly tailored priestly coif/wimple framing the face and draping over neck and shoulders. */
function richCoif(k: Kit, colour: number, trim: number): void {
  const g = sweep(
    smooth(
      [
        { at: [0, -0.114, -0.012], w: 0.075, h: 0.065 },
        { at: [0, -0.074, -0.022], w: 0.069, h: 0.059 },
        { at: [0, -0.025, -0.022], w: 0.073, h: 0.061 },
        { at: [0, 0.02, -0.014], w: 0.074, h: 0.067 },
        { at: [0, 0.044, -0.008], w: 0.072, h: 0.069 },
      ],
      9,
    ),
    { sides: 18, ends: ["open", 0.044] },
  );
  // Subtle drape folds down the back of the wimple.
  const gp = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
    if (z < -0.03 && y < -0.02) {
      const f = 1 + Math.sin(x * 75) * 0.035;
      gp.setZ(i, z * f);
    }
  }
  g.computeVertexNormals();
  k.add(g, (_x, y, z) => (z < -0.035 && y < -0.02 ? shade(colour, 0.94) : colour));

  // Soft cloth face-frame trim running around cheeks and under the chin.
  const faceRim = [-2.55, -2.0, -1.35, -0.7, 0, 0.7, 1.35, 2.0, 2.55].map((a) => ({
    at: [Math.sin(a) * 0.065, -0.006 + Math.cos(a) * 0.056, 0.038 - Math.sin(a) ** 2 * 0.022 + Math.cos(a) * 0.014] as V3,
    w: 0.0065,
  }));
  k.add(sweep(faceRim, { sides: 6, ends: [0.003, 0.003], side: [0, 0, 1] }), trim);
}

/** Sun staff standing on the ground beside the priest; `build` draws its radiant sun head at `y = top`. */
function sunStaff(k: Kit, f: Fit, top: number, build: () => void): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  const h = top - foot;
  const rings: Ring[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const y = foot + t * h;
    const r = 0.0118 + t * 0.002 + Math.sin(t * Math.PI * 3) * 0.0005;
    rings.push({ at: [0, y, 0], w: r, h: r });
  }
  const shaft = sweep(rings, { sides: 12, ends: [0.004, 0.004] });
  k.add(shaft, (x, _y, z) => (Math.sin(Math.atan2(z, x) * 6) > 0.3 ? shade(WOOD, 0.88) : WOOD));

  // Shod golden bottom ferrule (strictly above `foot`).
  k.add(
    lathe(
      [
        [0.01, foot + 0.003],
        [0.0142, foot + 0.012],
        [0.0135, foot + 0.038],
        [0.015, foot + 0.044],
      ],
      12,
      { ends: [0.003, "open"] },
    ),
    GOLD,
    { shine: 0.75 },
  );

  // Leather grip bound with gold wire rings near the hand.
  k.add(
    lathe(
      Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.015 : 0.0132, -0.048 + i * 0.0096] as const),
      12,
      { ends: ["open", "open"] },
    ),
    (_x, y) => (Math.round((y + 0.048) / 0.0096) % 2 ? DARK_LEATHER : LEATHER),
  );
  for (const ry of [-0.052, 0.052]) {
    k.add(lathe([[0.0125, ry - 0.004], [0.0168, ry], [0.0125, ry + 0.004]], 12, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
  }

  k.group({ y: top }, build);
}

export const set: EquipmentSet = {
  ...PRIESTS,

  head(k, f) {
    onHead(k, f, () => {
      richCoif(k, COIF_CLOTH, shade(COIF_CLOTH, 0.9));

      // Bevelled golden circlet band with upper/lower rolled mouldings & alternating pearls/rubies.
      k.add(
        lathe(
          smoothProfile(
            [
              [0.075, 0.021],
              [0.0815, 0.025],
              [0.08, 0.035],
              [0.0825, 0.045],
              [0.076, 0.051],
            ],
            7,
          ),
          22,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { z: -0.006, s: [1.02, 1, 1.06], shine: 0.78 },
      );
      for (let i = 0; i < 14; i++) {
        const a = ((i + 0.5) / 14) * Math.PI * 2;
        const x = Math.cos(a) * 0.082 * 1.02;
        const z = Math.sin(a) * 0.082 * 1.06 - 0.006;
        if (z > 0.068 && Math.abs(x) < 0.02) continue;
        k.add(new SphereGeometry(0.0042, 6, 5), i % 2 ? 0xd04034 : SUN_GLOW, { x, y: 0.036, z, shine: 0.85 });
      }

      // Tall split mitre (front & back peaks) meeting seamlessly at the sides with gold piping and vertical orphrey.
      const peak = (s: 1 | -1) => (t: number, x: number): V3 => [
        x * 0.078 * (1 - t * 0.12),
        0.042 + t * 0.124 - Math.abs(x) * t * 0.064,
        s * ((s < 0 ? 0.085 : 0.077) * Math.sqrt(Math.max(0, 1 - x * x)) * (1 - t * 0.62)) - 0.004,
      ];
      const xs = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 - 1);
      const ts = [0, 0.22, 0.48, 0.75, 1];
      for (const s of [1, -1] as const) {
        const at = peak(s);
        const rows = ts.map((t) => (s > 0 ? xs : [...xs].reverse()).map((x) => at(t, x)));
        k.add(sheet(rows, 0), (_x, y) => (y > 0.12 ? shade(CREAM, 1.04) : CREAM));

        // Vertical gold orphrey band with raised filigree cross.
        const orphRows = [0.02, 0.34, 0.66, 0.95].map((t) =>
          [-0.17, 0, 0.17].map((x): V3 => {
            const p = at(t, x);
            return [p[0], p[1], p[2] + s * 0.0035];
          }),
        );
        k.add(sheet(s > 0 ? orphRows : orphRows.map((r) => [...r].reverse()), 0), GOLD, { shine: 0.72 });

        // Gold border piping along the upper mitre slopes.
        const leftEdge = ts.map((t): Ring => ({ at: at(t, -1 + t * 0.02), w: 0.004 }));
        const rightEdge = [...ts].reverse().map((t): Ring => ({ at: at(t, 1 - t * 0.02), w: 0.004 }));
        k.add(sweep([...leftEdge, ...rightEdge], { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] }), GOLD, { shine: 0.75 });
      }
      // Inner mitre cap closing the cleft between front and back peaks cleanly.
      k.add(
        sweep(
          [
            { at: [0, 0.044, -0.004], w: 0.072, h: 0.056 },
            { at: [0, 0.082, -0.004], w: 0.052, h: 0.03 },
          ],
          { sides: 14, ends: ["open", 0.006] },
        ),
        shade(GOLD, 0.9),
        { shine: 0.6 },
      );

      // Small golden sun emblem on the front mitre orphrey.
      const frontMid = peak(1)(0.42, 0);
      k.add(shape.gem(0.011), GOLD, { x: frontMid[0], y: frontMid[1], z: frontMid[2] + 0.008, s: [0.9, 1.1, 0.5], shine: 0.85 });
      k.add(shape.gem(0.0055), SUN_GLOW, { x: frontMid[0], y: frontMid[1], z: frontMid[2] + 0.012, s: [0.9, 1.1, 0.4], glow: true });

      // Two flowing mitre lappets (infulae) hanging flush down the back of the coif with gold fringe.
      both((s) => {
        const lappetCols = [0, 1, 2];
        const lappetRows = [0, 0.35, 0.7, 0.9, 1].map((t) =>
          lappetCols.map((c): V3 => {
            const dx = (c - 1) * (0.0072 + t * 0.003);
            return [
              s * 0.028 + dx,
              0.024 - t * 0.125,
              -0.074 - t * 0.008 + Math.sin(t * 3.5) * 0.002,
            ];
          }),
        );
        k.add(
          sheet(lappetRows, 0.0025),
          (_x, y) => (y < -0.086 ? GOLD : COIF_CLOTH),
          { crisp: true },
        );
      });
    });
  },

  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    const w = m.shoulder.x + 0.036 * m.arm;
    const y = m.shoulder.y;
    const z = (m.shoulder.z ?? 0) / 2;
    const deep = m.chest.h + Math.abs(z);

    // Richly pleated priest's shoulder mantle (mozzetta) in `f.banner` with gold-embroidered hem & collar.
    const mantleSides = 24;
    const mantleGeo = sweep(
      smooth(
        [
          { at: [0, y - 0.052 * u, z], w: w * 1.09, h: deep * 1.46 },
          { at: [0, y - 0.034 * u, z], w: w * 1.06, h: deep * 1.4 },
          { at: [0, y - 0.005 * u, z], w: w * 0.94, h: deep * 1.24 },
          { at: [0, y + 0.02 * u, z], w: w * 0.8, h: deep * 1.08 },
          { at: [0, y + 0.044 * u, 0], w: 0.046 * u, h: 0.044 * u },
        ],
        7,
      ),
      { sides: mantleSides, ends: ["open", "open"], square: 2.2 },
    );
    const mp = mantleGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < mantleSides * 3; i++) {
      const idx = i % mantleSides;
      const ring = Math.floor(i / mantleSides);
      const wave = 1 + Math.cos((idx / mantleSides) * Math.PI * 12) * 0.032 * (1 - ring * 0.25);
      mp.setX(i, mp.getX(i) * wave);
      mp.setZ(i, z + (mp.getZ(i) - z) * wave);
    }
    mantleGeo.computeVertexNormals();
    k.add(
      mantleGeo,
      (_x, py) => {
        if (py < y - 0.038 * u) return GOLD;
        if (py > y + 0.03 * u) return GOLD;
        return f.banner;
      },
      { crisp: true },
    );
    // Crisp sculpted gold cross on the back of the mantle.
    const backZ = z - deep * 1.18;
    k.group({ x: 0, y: y - 0.008 * u, z: backZ, rx: -0.32, s: u }, () => {
      k.add(shape.box(0.007, 0.034, 0.005), GOLD, { shine: 0.8 });
      k.add(shape.box(0.024, 0.007, 0.005), GOLD, { y: 0.005, shine: 0.8 });
    });

    // Sculpted gold-edged stole straps descending cleanly from shoulders to just above the belt.
    both((s) => {
      const stole = [0, 0.35, 0.7, 1].map((t) => {
        const sy = y + 0.01 * u - t * (y + 0.01 * u - m.waist.y - 0.022 * u);
        const ct = Math.min(1, Math.max(0, (sy - m.waist.y) / (m.chest.y - m.waist.y)));
        const cz = (m.waist.h + (m.chest.h - m.waist.h) * ct) * 1.13 + (m.shoulder.z ?? 0) * ct;
        const sx = s * (0.042 - t * 0.012) * u;
        return [-1, 0, 1].map((e): V3 => [sx + e * 0.011 * u, sy, cz - Math.abs(e) * 0.002 * u]);
      });
      k.add(
        sheet(s > 0 ? stole : stole.map((r) => [...r].reverse()), 0.0025 * u),
        (x, _py) => (Math.abs(x - s * 0.036 * u) > 0.0075 * u ? GOLD : f.banner),
        { crisp: true },
      );
    });

    // Ornate golden Sun Medallion on the breast suspended from a fine collar chain.
    const chestZ = (m.shoulder.z ?? 0) + m.chest.h * 1.32;
    const sunY = m.chest.y - 0.028 * u;
    both((s) => {
      k.add(
        sweep(
          [
            { at: [s * 0.042 * u, y + 0.032 * u, chestZ * 0.6], w: 0.003 * u },
            { at: [s * 0.026 * u, y - 0.004 * u, chestZ * 0.92], w: 0.003 * u },
            { at: [0, sunY + 0.02 * u, chestZ], w: 0.003 * u },
          ],
          { sides: 5, ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.8 },
      );
    });
    k.group({ x: 0, y: sunY, z: chestZ, s: u }, () => {
      k.add(lathe([[0.024, -0.004], [0.026, 0], [0.023, 0.005], [0.016, 0.006]], 14, { ends: [0, "open"] }), GOLD, { rx: Math.PI / 2, shine: 0.85 });
      for (let i = 0; i < 8; i++) {
        k.group({ rz: (i * Math.PI) / 4 }, () => {
          k.add(shape.cone(0.0055, i % 2 ? 0.016 : 0.024, 4), GOLD, { y: i % 2 ? 0.028 : 0.032, shine: 0.8 });
        });
      }
      k.add(new SphereGeometry(0.011, 8, 6), SUN_GLOW, { z: 0.005, s: [1, 1, 0.5], glow: true });
    });
  },

  leg: (k, f, side) => richSkirt(k, f, side, ROBE_CLOTH, f.banner, f.banner),

  weapon(k, f) {
    sunStaff(k, f, 0.36, () => {
      // Ornate turned golden socket collar supporting the sun halo.
      k.add(
        lathe(
          smoothProfile(
            [
              [0.019, -0.018],
              [0.022, -0.006],
              [0.014, 0.008],
              [0.02, 0.02],
              [0.013, 0.028],
            ],
            8,
          ),
          14,
          { ends: [0, "open"] },
        ),
        GOLD,
        { shine: 0.85 },
      );

      // Twin S-scroll golden cradle arms from socket to the sun halo.
      both((s) => {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.012, 0.014, 0], w: 0.005 },
                { at: [s * 0.044, 0.028, 0], w: 0.0045 },
                { at: [s * 0.046, 0.06, 0], w: 0.004 },
              ],
              7,
            ),
            { sides: 6, ends: ["open", "open"], side: [0, 0, 1] },
          ),
          GOLD,
          { shine: 0.82 },
        );
      });

      k.group({ y: 0.074 }, () => {
        // Bevelled golden sun ring (`24` segments, `8`-sided cross section).
        const haloPts = Array.from({ length: 25 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return { at: [Math.cos(a) * 0.047, Math.sin(a) * 0.047, 0] as V3, w: 0.0095, h: 0.0075 };
        });
        k.add(sweep(haloPts, { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.85 });

        // 12 sculpted sun rays: alternating long wavy flame-rays and crisp diamond bevelled rays.
        for (let i = 0; i < 12; i++) {
          k.group({ rz: (i * Math.PI) / 6 }, () => {
            if (i % 2 === 0) {
              k.add(
                sweep(
                  smooth(
                    [
                      { at: [0, 0.052, 0], w: 0.0095, h: 0.006 },
                      { at: [0.005, 0.072, 0], w: 0.007, h: 0.005 },
                      { at: [-0.004, 0.092, 0], w: 0.0042, h: 0.0035 },
                      { at: [0, 0.108, 0], w: 0.001, h: 0.001 },
                    ],
                    7,
                  ),
                  { sides: 6, ends: ["open", 0.001], side: [0, 0, 1] },
                ),
                GOLD,
                { shine: 0.85 },
              );
            } else {
              k.add(
                sweep(
                  [
                    { at: [0, 0.051, 0], w: 0.0075, h: 0.005 },
                    { at: [0, 0.068, 0], w: 0.005, h: 0.004 },
                    { at: [0, 0.084, 0], w: 0.001, h: 0.001 },
                  ],
                  { sides: 4, ends: ["open", 0.001], side: [0, 0, 1] },
                ),
                shade(GOLD, 1.08),
                { facet: true, shine: 0.85 },
              );
            }
          });
        }

        // Four delicate inner filigree rays cradling the radiant solar orb.
        for (let i = 0; i < 4; i++) {
          k.group({ rz: (i * Math.PI) / 2 + Math.PI / 4 }, () => {
            k.add(shape.cone(0.0045, 0.018, 4), GOLD, { y: 0.036, rz: Math.PI, shine: 0.8 });
          });
        }

        // Glowing sun core in `spark` (exact same pivot `[0, 0, 0]` as ordinary PRIESTS).
        k.part("spark", [0, 0, 0], () => {
          k.add(new SphereGeometry(0.026, 12, 8), SUN_GLOW, { glow: true });
          k.add(shape.gem(0.021), SUN_CORE, { ry: Math.PI / 4, glow: true });
        });
      });
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(PRIESTS.gait);
  soldier(k, HUMAN, PRIESTS, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
