// High-detail equipment set: magicians (docs/art/high-detail.md).
// Same silhouette, stance, colours, gait and Fit-based placement as ordinary MAGICIANS, enriched with a creased pointed
// wizard hat with gold-piped brim and 3D star, pleated mantle with arcane brooch & scroll, deeply fluted robe with
// gold-embroidered hem, and a gnarled clawed arcane staff cradling a glowing crystal orb.
import { BufferAttribute, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { MAGICIANS } from "../figures/sets-magic";
import { both, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, WOOD } from "../figures/soldier";

export const limit = 12000;

const TABARD = 0xd9c48a;
const STAR_GOLD = 0xffe08a;
const ARCANE_CYAN = 0x6fd4ff;
const ARCANE_PALE = 0xd4f8ff;

const smoothProfile = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(
    profile.map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
    n,
  ).map(({ at, w }) => [w, at[1]] as const);

/** Deeply pleated half-skirt of a magician's long robe with gold rune-bordered hem and front parchment tabard. */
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
      const ts = [1, 0.96, 0.92, 0.895, 0.76, 0.62, 0.48, 0.34, 0.22, 0.12, under, 0];
      const oriented = (list: V3[][]): V3[][] => (side > 0 ? list : list.map((r) => [...r].reverse()));
      const rows = ts.map((t) => turns.map((a, i) => point(t, a, foldAt(a, i))));
      const trimRows = oriented(rows.slice(0, 4));
      const bodyRows = oriented(rows.slice(3));

      // Gold embroidered lower border with clean geometric rune blocks.
      const lowerBandY = top - 0.962 * long;
      const upperBandY = top - 0.922 * long;
      k.add(
        sheet(trimRows, 0),
        (x, py, z) => {
          if (py > upperBandY && py < top - 0.905 * long) return shade(cloth, 0.78);
          if (py < lowerBandY || py > upperBandY) return trim;
          const a = Math.atan2(Math.abs(x), z);
          return Math.floor(a * 12) % 2 ? trim : shade(cloth, 0.86);
        },
        { crisp: true, shine: 0.45 },
      );
      // Inner cloth hem lining (correctly wound for both sides).
      const liningRows = ts.slice(0, 3).map((t) => turns.map((a, i) => {
        const p = point(t, a, foldAt(a, i));
        return [p[0] * 0.96, p[1], p[2] * 0.96] as V3;
      }));
      k.add(sheet(side > 0 ? [...liningRows].reverse() : liningRows.map((r) => [...r].reverse()), 0), shade(cloth, 0.52));

      // Pleated dark magician robe body with shaded fold troughs.
      k.add(sheet(bodyRows, 0), (x, _py, z) => {
        const a = Math.atan2(Math.abs(x) / wide, z / deep);
        const crest = Math.cos(a * 5);
        return crest < -0.25 ? shade(cloth, 0.78) : crest > 0.45 ? shade(cloth, 1.08) : cloth;
      });
    },
  );

  if (side < 0) return;

  // Front parchment-gold tabard strip with gold edging and arcane diamond rune near the hem.
  k.soft(
    () => 0,
    () => {
      const half = 0.028 * u;
      const tabTs = [1.004, 0.93, 0.83, 0.62, 0.4, 0.2, under * 0.9];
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
          if (Math.abs(x) > edgeX || (t > 0.91 && t < 0.955)) return GOLD;
          // Small arcane diamond motif near the lower tabard.
          if (t > 0.72 && t < 0.86 && Math.abs(x) + Math.abs(t - 0.79) * 0.14 < 0.014 * u) return ARCANE_CYAN;
          return front;
        },
        { crisp: true },
      );
    },
  );
}

/** Tailored magician's hood/coif framing the face with subtle cloth folds at the nape. */
function richCoif(k: Kit, colour: number): void {
  const g = sweep(
    smooth(
      [
        { at: [0, -0.114, -0.012], w: 0.075, h: 0.065 },
        { at: [0, -0.074, -0.022], w: 0.069, h: 0.059 },
        { at: [0, -0.022, -0.022], w: 0.0735, h: 0.0615 },
        { at: [0, 0.028, -0.012], w: 0.073, h: 0.068 },
      ],
      8,
    ),
    { sides: 18, ends: ["open", 0.044] },
  );
  const gp = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < gp.count; i++) {
    const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
    if (z < -0.03 && y < -0.01) gp.setZ(i, z * (1 + Math.sin(x * 75) * 0.035));
  }
  g.computeVertexNormals();
  k.add(g, (_x, y, z) => (z < -0.035 && y < -0.02 ? shade(colour, 0.9) : colour));
}

/** Gnarled spiral wooden wizard's staff standing on the ground beside the figure; `build` draws its head at `y = top`. */
function arcaneStaff(k: Kit, f: Fit, top: number, build: () => void): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  const h = top - foot;
  const rings: Ring[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = foot + t * h;
    const twist = t > 0.45 ? (t - 0.45) * 8 : 0;
    const sway = t > 0.45 ? Math.sin(twist) * 0.004 * ((t - 0.45) / 0.55) : 0;
    const r = 0.0116 + t * 0.0022 + Math.sin(t * Math.PI * 6) * 0.0008;
    rings.push({ at: [sway, y, Math.cos(twist) * sway * 0.6], w: r, h: r });
  }
  k.add(sweep(rings, { sides: 14, ends: [0.004, 0.004] }), (x, y, z) => (Math.sin(y * 70 + Math.atan2(z, x) * 2) > 0.2 ? shade(WOOD, 0.86) : WOOD));

  // Ornate gold shod bottom ferrule (strictly above `foot`).
  k.add(
    lathe(
      [
        [0.01, foot + 0.003],
        [0.014, foot + 0.012],
        [0.0132, foot + 0.036],
        [0.0148, foot + 0.042],
      ],
      12,
      { ends: [0.003, "open"] },
    ),
    GOLD,
    { shine: 0.78 },
  );

  // Cord-bound leather grip near the hand with gold collars.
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
  ...MAGICIANS,

  head(k, f) {
    onHead(k, f, () => {
      const cloth = f.banner;
      richCoif(k, shade(cloth, 0.95));

      // Creased, bent pointed wizard hat cone (`24` sides, smooth curve to curled tip + gold tip ornament).
      const cone = sweep(
        smooth(
          [
            { at: [0, 0.028, -0.004], w: 0.077, h: 0.076 },
            { at: [0, 0.068, -0.006], w: 0.066, h: 0.065 },
            { at: [0.001, 0.108, -0.007], w: 0.05, h: 0.05 },
            { at: [0.006, 0.155, -0.006], w: 0.036, h: 0.036 },
            { at: [0.021, 0.214, -0.011], w: 0.02, h: 0.02 },
            { at: [0.044, 0.244, -0.018], w: 0.01, h: 0.01 },
            { at: [0.065, 0.248, -0.024], w: 0.0025, h: 0.0025 },
          ],
          13,
        ),
        { sides: 24, ends: ["open", 0.003] },
      );
      // Natural fabric creases where the tall spire bends to the side.
      const cp = cone.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
        if (y > 0.065 && y < 0.21) {
          const t = (y - 0.065) / 0.145;
          const crease = Math.sin(y * 105 - x * 18) * 0.0022 * Math.sin(t * Math.PI);
          cp.setX(i, x + crease);
          cp.setZ(i, z + crease * 0.5);
        }
      }
      cone.computeVertexNormals();
      k.add(cone, (_x, y) => (y > 0.195 ? shade(cloth, 1.12) : y < 0.07 ? shade(cloth, 0.94) : cloth));

      // Tiny gold finial bead dangling from the curled hat tip.
      k.add(new SphereGeometry(0.006, 7, 5), GOLD, { x: 0.066, y: 0.242, z: -0.024, shine: 0.85 });

      // Broad drooping wizard hat brim with shaded underside & gold-piped outer rim.
      const brimCols = 27;
      const brimAt = (r: number, y: number, zOff = 0): V3[] =>
        Array.from({ length: brimCols }, (_, i) => {
          const a = (i / (brimCols - 1)) * Math.PI * 2;
          const drop = Math.cos(a) ** 2 * (r - 0.076) * 0.32;
          const ripple = Math.sin(a * 5) * 0.0028 * ((r - 0.074) / 0.048);
          return [Math.sin(a) * r, y - drop + ripple, Math.cos(a) * r - 0.004 + zOff];
        });
      const topBrim = [brimAt(0.074, 0.035), brimAt(0.092, 0.031), brimAt(0.11, 0.027), brimAt(0.123, 0.024)];
      const underBrim = [brimAt(0.123, 0.0215), brimAt(0.098, 0.0265), brimAt(0.074, 0.0315)];
      k.add(sheet(topBrim, 0), (_x, y) => (y < 0.022 ? shade(cloth, 0.72) : shade(cloth, 0.82)));
      k.add(sheet(underBrim, 0), shade(cloth, 0.6));

      // Gold piping around the outer rim of the hat brim.
      k.add(
        sweep(
          brimAt(0.123, 0.023).map((at) => ({ at, w: 0.0036 })),
          { sides: 6, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        GOLD,
        { shine: 0.75 },
      );

      // Ornate gold hatband with side buckle and celestial gems.
      k.add(
        lathe(
          smoothProfile(
            [
              [0.077, 0.032],
              [0.0815, 0.037],
              [0.0785, 0.046],
              [0.075, 0.055],
            ],
            6,
          ),
          22,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { z: -0.004, shine: 0.78 },
      );
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        k.add(new SphereGeometry(0.004, 6, 5), i % 2 ? ARCANE_CYAN : STAR_GOLD, {
          x: Math.cos(a) * 0.08,
          y: 0.043,
          z: Math.sin(a) * 0.08 - 0.004,
          shine: 0.85,
        });
      }

      // Bevelled 5-pointed star on the front of the wizard hat with glowing arcane sapphire center.
      const star = Array.from({ length: 10 }, (_, i): [number, number] => {
        const [a, r] = [Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? 0.0098 : 0.0235];
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      k.group({ y: 0.092, z: 0.054, rx: -0.42 }, () => {
        k.add(plate(star, 0.007, 0.002), STAR_GOLD, { shine: 0.75 });
        k.add(new SphereGeometry(0.0055, 8, 6), ARCANE_CYAN, { z: 0.006, s: [1, 1, 0.55], glow: true });
      });

      // Small golden star studs on the back and sides of the spire.
      for (const [sx, sy, sz] of [
        [-0.036, 0.12, -0.022],
        [0.038, 0.135, -0.014],
        [-0.006, 0.145, -0.042],
      ] as const) {
        k.add(shape.gem(0.006), STAR_GOLD, { x: sx, y: sy, z: sz, shine: 0.8 });
      }
    });
  },

  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    const w = m.shoulder.x + 0.036 * m.arm;
    const y = m.shoulder.y;
    const z = (m.shoulder.z ?? 0) / 2;
    const deep = m.chest.h + Math.abs(z);
    const cloth = shade(f.banner, 0.95);

    // High-collared pleated wizard mantle in `f.banner` with crisp gold trim & back star embroidery.
    const mantleSides = 24;
    const mantleGeo = sweep(
      [
        { at: [0, y - 0.036 * u, z], w: w * 1.09, h: deep * 1.46 },
        { at: [0, y - 0.021 * u, z], w: w * 1.06, h: deep * 1.4 },
        { at: [0, y - 0.008 * u, z], w: w * 0.98, h: deep * 1.3 },
        { at: [0, y + 0.008 * u, z], w: w * 0.88, h: deep * 1.18 },
        { at: [0, y + 0.026 * u, z], w: w * 0.74, h: deep * 1.02 },
        { at: [0, y + 0.045 * u, 0], w: 0.046 * u, h: 0.044 * u },
      ],
      { sides: mantleSides, ends: ["open", "open"], square: 2.2 },
    );
    const mp = mantleGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < mantleSides * 4; i++) {
      const idx = i % mantleSides;
      const ring = Math.floor(i / mantleSides);
      const wave = 1 + Math.cos((idx / mantleSides) * Math.PI * 12) * 0.028 * (1 - ring * 0.22);
      mp.setX(i, mp.getX(i) * wave);
      mp.setZ(i, z + (mp.getZ(i) - z) * wave);
    }
    mantleGeo.computeVertexNormals();
    k.add(
      mantleGeo,
      (_x, py) => {
        if (py < y - 0.022 * u) return GOLD;
        if (py > y + 0.029 * u) return GOLD;
        return cloth;
      },
      { crisp: true },
    );
    // Crisp sculpted gold arcane star emblem on the back of the mantle.
    const backStar = Array.from({ length: 8 }, (_, i): [number, number] => {
      const a = (i * Math.PI) / 4;
      const r = i % 2 ? 0.008 : 0.017;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    k.add(plate(backStar, 0.004, 0.001), GOLD, { x: 0, y: y - 0.002 * u, z: z - deep * 1.18, rx: 0.35, s: u, shine: 0.8 });

    // Shoulder clasps & curved gold chain holding an arcane star brooch at the chest.
    const chestZ = (m.shoulder.z ?? 0) + m.chest.h * 1.13;
    const broochY = m.chest.y - 0.008 * u;
    both((s) => {
      k.add(new SphereGeometry(0.007 * u, 7, 5), GOLD, { x: s * m.chest.w * 0.62, y: y + 0.006 * u, z: chestZ * 0.94, shine: 0.85 });
      k.add(
        sweep(
          [
            { at: [s * m.chest.w * 0.62, y + 0.006 * u, chestZ * 0.94], w: 0.003 * u },
            { at: [s * m.chest.w * 0.3, y - 0.01 * u, chestZ * 1.02], w: 0.003 * u },
            { at: [0, broochY + 0.008 * u, chestZ], w: 0.003 * u },
          ],
          { sides: 5, ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.8 },
      );
    });
    k.group({ x: 0, y: broochY, z: chestZ, s: u }, () => {
      const star = Array.from({ length: 16 }, (_, i): [number, number] => {
        const a = (i * Math.PI) / 8;
        const r = i % 2 ? 0.01 : 0.018;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      k.add(plate(star, 0.005, 0.0015), GOLD, { shine: 0.85 });
      k.add(new SphereGeometry(0.0075, 8, 6), ARCANE_CYAN, { z: 0.0045, s: [1, 1, 0.55], glow: true });
    });

    // Rolled parchment scroll in a gold-capped case at the right hip (opposite the left-hip pouch in highMenFine).
    k.group({ x: m.waist.w * 0.86, y: m.waist.y - 0.018 * u, z: m.waist.h * 0.72, rz: 0.32, ry: 0.6, s: u }, () => {
      k.add(lathe([[0.013, -0.036], [0.014, 0.036]], 10, { ends: [0.002, 0.002] }), TABARD);
      k.add(lathe([[0.0145, -0.038], [0.0155, -0.024]], 10, { ends: [0.002, "open"] }), GOLD, { shine: 0.75 });
      k.add(lathe([[0.0155, 0.024], [0.0145, 0.038]], 10, { ends: ["open", 0.002] }), GOLD, { shine: 0.75 });
      k.add(lathe([[0.0145, -0.004], [0.0145, 0.004]], 10, { ends: ["open", "open"] }), DARK_LEATHER);
    });
  },

  leg: (k, f, side) => richSkirt(k, f, side, shade(f.banner, 0.82), GOLD, TABARD),

  weapon(k, f) {
    arcaneStaff(k, f, 0.33, () => {
      // Ornate turned golden head socket with embedded cyan gems.
      k.add(
        lathe(
          smoothProfile(
            [
              [0.018, -0.034],
              [0.022, -0.022],
              [0.017, -0.01],
              [0.023, 0.001],
              [0.016, 0.01],
            ],
            8,
          ),
          14,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.85 },
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.add(shape.gem(0.004), ARCANE_CYAN, { x: Math.cos(a) * 0.022, y: -0.011, z: Math.sin(a) * 0.022, glow: true });
      }

      // Three sculpted gnarled wooden claws cradling the floating arcane crystal orb.
      for (let i = 0; i < 3; i++) {
        k.group({ ry: (i * Math.PI * 2) / 3 }, () => {
          const clawRings = smooth(
            [
              { at: [0, -0.01, 0.006], w: 0.0125, h: 0.011 },
              { at: [0.005, 0.018, 0.032], w: 0.011, h: 0.0095 },
              { at: [0.008, 0.05, 0.047], w: 0.0085, h: 0.008 },
              { at: [0.002, 0.08, 0.039], w: 0.0052, h: 0.0052 },
              { at: [-0.003, 0.098, 0.024], w: 0.0015, h: 0.0015 },
            ],
            10,
          );
          k.add(sweep(clawRings, { sides: 8, ends: ["open", 0.002], side: [1, 0, 0] }), (_x, y) => (y > 0.07 ? shade(WOOD, 1.15) : WOOD));
          // Gold filigree cuff near the base of each claw.
          k.add(
            sweep(
              [
                { at: [0.002, 0.004, 0.018], w: 0.0135 },
                { at: [0.004, 0.014, 0.028], w: 0.013 },
              ],
              { sides: 8, ends: ["open", "open"], side: [1, 0, 0] },
            ),
            GOLD,
            { shine: 0.8 },
          );
        });
      }

      // Delicate tilted golden astrolabe ring encircling the arcane core.
      k.group({ y: 0.056, rx: 0.42, rz: 0.35 }, () => {
        const ringPts = Array.from({ length: 21 }, (_, i) => {
          const a = (i / 20) * Math.PI * 2;
          return { at: [Math.cos(a) * 0.035, 0, Math.sin(a) * 0.035] as V3, w: 0.0025 };
        });
        k.add(sweep(ringPts, { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      });

      // Radiant arcane crystal orb in `spark` (exact same pivot `[0, 0.056, 0]` as ordinary MAGICIANS).
      k.part("spark", [0, 0.056, 0], () => {
        k.add(
          lathe(
            smoothProfile(
              [
                [0.018, 0.024],
                [0.036, 0.044],
                [0.038, 0.058],
                [0.031, 0.073],
                [0.014, 0.09],
              ],
              8,
            ),
            12,
            { ends: [0.006, 0.008] },
          ),
          (_x, y) => (y > 0.062 ? ARCANE_PALE : ARCANE_CYAN),
          { glow: true },
        );
        k.add(shape.gem(0.021), ARCANE_PALE, { y: 0.056, s: [0.85, 1.3, 0.85], glow: true });
      });
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(MAGICIANS.gait);
  soldier(k, HUMAN, MAGICIANS, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
