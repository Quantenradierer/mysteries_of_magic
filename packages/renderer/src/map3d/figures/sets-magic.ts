// Equipment sets of magic users (docs/art/models-3d.md, B): shamans, priests and magicians. They cast their shots.
import { type Kit, shape } from "../kit";
import { dome, lathe, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { onHead } from "./sets";
import { both, CREAM, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, shade, WOOD, withLeg } from "./soldier";

const HALF = Math.PI / 2;
const BONE = 0xf0e6cd;

/** A robe from the belt to the ground, one half on each leg, so that it swings with the steps; it falls in deep folds. */
function skirt(k: Kit, { m }: Fit, side: 1 | -1, colour: number, trim: number, front: number): void {
  const { waist } = m;
  const top = waist.y - 0.003;
  const long = top - 0.016;
  const [wide, deep] = [Math.max(waist.w * 1.75, m.hip.x * 1.35 + 0.05 * m.leg), Math.max(waist.h * 1.85, 0.05 + 0.045 * m.leg)];
  // Its upper edge is hidden by the belt; over the hips it lies outside the trunk.
  const under = (0.016 * m.unit) / long;
  const grow = (t: number): number => (t <= under ? (t / under) * 0.1 : 0.1 + 0.9 * ((t - under) / (1 - under)) ** 0.6);
  const point = (t: number, a: number, fold: number): V3 => {
    const g = grow(t);
    const r = 1 + fold * 0.085 * t ** 0.7;
    return [side * Math.sin(a) ** 0.92 * (waist.w * 0.96 + (wide - waist.w * 0.96) * g) * r, top - t * long, Math.cos(a) * (waist.h * 0.96 + (deep - waist.h * 0.96) * g) * r];
  };
  const turns = [0, 0.62, 1.2, 1.85, 2.5, Math.PI];
  k.soft((x, y) => Math.min(1, Math.abs(x) / (m.hip.x * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.95, () => {
    const rows = [1, 0.93, 0.46, 0.2, under, 0].map((t) => turns.map((a, i) => point(t, a, i === 0 || i === 5 ? 0 : i % 2 ? 1 : -0.6)));
    // The hem is a band of its own; above it the furrows are darker.
    k.add(sheet(side > 0 ? rows.slice(0, 2) : rows.slice(0, 2).map((r) => r.reverse()), 0), trim);
    const furrow = (x: number, z: number): boolean => { const a = Math.atan2(Math.abs(x) / wide, z / deep); return Math.abs(a - turns[2]!) < 0.25 || Math.abs(a - turns[4]!) < 0.25; };
    k.add(sheet(side > 0 ? rows.slice(1) : [rows[1]!, ...rows.slice(2).map((r) => r.reverse())], 0), (x, _y, z) => (furrow(x, z) ? shade(colour, 0.84) : colour));
  });
  if (side < 0) return;
  // The strip down the front stays between the legs.
  k.soft(() => 0, () => {
    const half = 0.026 * m.unit;
    k.add(sheet([1.005, 0.46, 0.2, under * 0.9].map((t): V3[] => [-1, 0, 1].map((s) => [s * half * (0.8 + t * 0.35), top - t * long, point(t, 0, 0)[2] + 0.006 - Math.abs(s) * 0.003])), 0), front);
  });
}

/** A short cape round the shoulders. */
function mantle(k: Kit, { m }: Fit, colour: number, trim: number, low = 0.03): void {
  const w = m.shoulder.x + 0.036 * m.arm;
  const y = m.shoulder.y;
  // Shoulders that lean forward: it reaches from the back of the trunk to the front of the arms.
  const z = (m.shoulder.z ?? 0) / 2;
  const deep = m.chest.h + Math.abs(z);
  k.add(sweep([{ at: [0, y - low * m.unit, z], w: w * 1.06, h: deep * 1.42 }, { at: [0, y - (low - 0.014) * m.unit, z], w: w * 1.05, h: deep * 1.38 }, { at: [0, y + 0.018 * m.unit, z], w: w * 0.8, h: deep * 1.08 }, { at: [0, y + 0.042 * m.unit, 0], w: 0.044 * m.unit, h: 0.042 * m.unit }], { sides: 12, ends: ["open", "open"], square: 2.2 }), (_x, h) => (h < y - (low - 0.013) * m.unit ? trim : colour), { crisp: true });
}

/** A cloth over the hair and neck, for a head whose hair is left out. */
function coif(k: Kit, colour: number): void {
  k.add(sweep([{ at: [0, -0.112, -0.012], w: 0.074, h: 0.064 }, { at: [0, -0.06, -0.022], w: 0.0685, h: 0.058 }, { at: [0, 0.0, -0.02], w: 0.0735, h: 0.0615 }, { at: [0, 0.04, -0.01], w: 0.073, h: 0.069 }], { sides: 9, ends: ["open", 0.052] }), colour);
}

/** A feather standing at 0: flat, a ridge along its middle. */
function feather(k: Kit, long: number, colour: number): void {
  k.add(sheet([[[-0.006, 0, 0], [0, 0, 0.002], [0.006, 0, 0]], [[-0.019, long * 0.58, -0.003], [0, long * 0.6, 0.004], [0.019, long * 0.58, -0.003]], [[-0.002, long, 0], [0, long, 0], [0.002, long, 0]]].reverse() as unknown as V3[][], 0), colour);
}

/** The staff stands on the ground beside the figure; `build` draws its top round its own foot. */
function staff(k: Kit, f: Fit, top: number, build: () => void): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  k.add(sweep([{ at: [0, foot, 0], w: 0.012 }, { at: [0, top, 0], w: 0.0135 }], { sides: 6 }), WOOD);
  k.group({ y: top }, build);
}

const STANCE: EquipmentSet["stance"] = { twist: -0.12, handR: [-0.36, -0.42, 0.58], handL: [0.02, -0.5, 0.6], elbowR: [-0.8, -0.5, -0.5], elbowL: [1, -0.5, -0.3], feet: { left: 0.03, right: -0.02 } };

export const SHAMAN: EquipmentSet = {
  gait: { walk: "march", strike: "chop", shoot: "cast" },
  stance: { ...STANCE, handL: [0.24, -0.6, 0.56] },
  // Bare arms with leather bands.
  dress: (_banner, skin) => ({ tunic: 0xb48a58, sleeve: skin, cuff: skin, belt: DARK_LEATHER }),
  covers: "none",
  head(k, f) {
    // A band of bone beads with a crest of feathers.
    onHead(k, f, () => {
      k.add(lathe([[0.079, 0.026], [0.0815, 0.036], [0.079, 0.05]], 10, { ends: ["open", "open"] }), LEATHER, { z: -0.008 });
      const colours = [0xc8402f, CREAM, f.banner, 0xe8b13c, f.banner, CREAM, 0xc8402f];
      colours.forEach((c, i) => {
        const a = (i - 3) * 0.42;
        const long = 0.128 - Math.abs(i - 3) * 0.013;
        k.group({ x: Math.sin(a) * 0.072, y: 0.044, z: Math.cos(a) * 0.05 - 0.006, rz: -a * 0.72, rx: -0.24 }, () => feather(k, long, c));
      });
      k.add(dome(oval(0.019, 0.019, 6), 0.01, 0.004, 1), BONE, { y: 0.04, z: 0.074 });
    });
  },
  chest(k, f) {
    const { m } = f;
    // A ragged hide cloak in the owner's colour, tied over the shoulders, and a necklace of teeth.
    mantle(k, f, f.banner, shade(f.banner, 0.7), 0.012);
    const [w, h, y] = [m.shoulder.x + 0.02 * m.arm, m.chest.h, m.shoulder.y];
    const long = (y - 0.07) * 0.96;
    const cloak = [0, 0.4, 0.8, 1].map((t, j) => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((a, i): V3 => [a * w * (0.82 + t * 0.3), y + 0.01 - t * long - (j === 3 && i % 2 ? 0.03 : 0), -h * 1.12 - t * 0.055 + a * a * (0.03 + t * 0.025) - (i % 2 ? 0.014 * t : 0)]));
    k.add(sheet(cloak, 0), (_x, py) => (py < y - long * 0.82 ? shade(f.banner, 0.7) : f.banner), { crisp: true });
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.36;
      k.add(shape.cone(0.0105 * m.unit, 0.036 * m.unit, 3), BONE, { x: Math.sin(a) * m.chest.w * 0.8, y: y - 0.034 * m.unit - Math.cos(a) * 0.012, z: (m.shoulder.z ?? 0) + Math.cos(a) * h * 1.36, rx: Math.PI });
    }
  },
  leg(k, f, side) {
    // Strips of hide over the thighs.
    const { waist } = f.m;
    const long = 0.13 * f.m.unit;
    k.soft(withLeg(f.m, 1.1), () => {
      const row = (t: number): V3[] => [0.1, 0.42, 0.74].map((a, i) => [side * waist.w * a * (1.05 + t * 0.35), waist.y - 0.008 - t * long * (i === 1 ? 1.12 : 0.9), waist.h * Math.sqrt(1 - a ** 2.4 * 0.8) * (1.18 + t * 0.44) + 0.013]);
      const rows = [row(1), row(0)];
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), f.banner);
    });
  },
  weapon(k, f) {
    // A totem: a beast's skull with glowing eyes, feathers hanging from it.
    staff(k, f, 0.34, () => {
      k.add(sweep([{ at: [0, 0.05, -0.052], w: 0.026, h: 0.026 }, { at: [0, 0.056, -0.012], w: 0.044, h: 0.04 }, { at: [0, 0.044, 0.03], w: 0.032, h: 0.03 }, { at: [0, 0.026, 0.078], w: 0.018, h: 0.017 }], { sides: 6, ends: [0.01, 0.006] }), BONE);
      both((s) => {
        k.add(sweep([{ at: [s * 0.032, 0.076, -0.02], w: 0.013 }, { at: [s * 0.082, 0.098, -0.026], w: 0.01 }, { at: [s * 0.104, 0.148, -0.012], w: 0.002 }], { sides: 4, side: [0, 0, 1] }), shade(BONE, 0.8));
        k.group({ x: s * 0.024, y: 0.01, rz: Math.PI + s * 0.3 }, () => feather(k, 0.095, s > 0 ? f.banner : 0xe8b13c));
      });
      k.part("spark", [0, 0.056, 0.028], () => both((s) => k.add(shape.gem(0.0125), 0x9dff7a, { x: s * 0.024, y: 0.06, z: 0.034, glow: true })));
      k.add(lathe([[0.018, -0.014], [0.018, 0.012]], 6, { ends: ["open", "open"] }), DARK_LEATHER);
    });
  },
};

export const PRIESTS: EquipmentSet = {
  gait: { walk: "march", strike: "chop", shoot: "cast", stride: 0.5 },
  stance: STANCE,
  dress: () => ({ tunic: 0xece4d2, sleeve: 0xece4d2, cuff: 0xece4d2, belt: GOLD }),
  covers: "hair",
  robe: true,
  long: true,
  wide: true,
  head(k, f) {
    // A tall split cap of white and gold.
    onHead(k, f, () => {
      coif(k, 0xf3ecdc);
      k.add(lathe([[0.076, 0.024], [0.079, 0.034], [0.077, 0.048]], 10, { ends: ["open", "open"] }), GOLD, { z: -0.006, s: [1.02, 1, 1.06], shine: 0.7 });
      const [front, back] = [1, -1].map((s) => (t: number, x: number): V3 => [x * 0.076 * (1 - t * 0.12), 0.044 + t * 0.118 - Math.abs(x) * t * 0.062, s * ((s < 0 ? 0.084 : 0.076) * Math.sqrt(1 - x * x * 0.96) * (1 - t * 0.62)) - 0.004]) as [(t: number, x: number) => V3, (t: number, x: number) => V3];
      const xs = [-1, -0.5, 0, 0.5, 1];
      k.add(sheet([0, 0.55, 1].map((t) => xs.map((x) => front(t, x))), 0), CREAM);
      k.add(sheet([0, 0.55, 1].map((t) => [...xs].reverse().map((x) => back(t, x))), 0), CREAM);
      k.add(sheet([0.02, 0.5, 0.94].map((t) => [-0.17, 0, 0.17].map((x): V3 => { const p = front(t, x); return [p[0], p[1], p[2] + 0.003]; })), 0), GOLD, { shine: 0.6 });
    });
  },
  chest(k, f) {
    const { m } = f;
    mantle(k, f, f.banner, GOLD, 0.05);
    // The holy sign on the breast.
    k.add(plate(oval(0.022, 0.022, 8), 0.007), GOLD, { y: m.chest.y - 0.024 * m.unit, z: m.chest.h * 1.1, shine: 0.7, s: m.unit });
  },
  leg: (k, f, side) => skirt(k, f, side, 0xece4d2, f.banner, f.banner),
  weapon(k, f) {
    // A sun of gold on a staff, its middle alight.
    staff(k, f, 0.36, () => {
      k.group({ y: 0.074 }, () => {
        k.add(sweep([...oval(0.046, 0.046, 10), [0.046, 0] as [number, number]].map(([x, y]) => ({ at: [x, y, 0] as V3, w: 0.0095 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.8 });
        for (let i = 0; i < 8; i++) k.group({ rz: (i * Math.PI) / 4 }, () => k.add(shape.cone(0.012, i % 2 ? 0.03 : 0.052, 4), GOLD, { y: i % 2 ? 0.066 : 0.078, shine: 0.8 }));
        k.part("spark", [0, 0, 0], () => k.add(shape.rock(0.029), 0xfff2b0, { glow: true }));
      });
      k.add(lathe([[0.02, -0.012], [0.013, 0.02]], 6, { ends: [0, "open"] }), GOLD, { shine: 0.8 });
    });
  },
};

export const MAGICIANS: EquipmentSet = {
  gait: { walk: "march", strike: "thrust", shoot: "cast", stride: 0.5 },
  stance: STANCE,
  dress: (banner) => ({ tunic: shade(banner, 0.82), sleeve: shade(banner, 0.82), cuff: shade(banner, 0.82), belt: GOLD }),
  covers: "hair",
  robe: true,
  long: true,
  wide: true,
  head(k, f) {
    // A pointed hat with a broad brim, bent at the tip, a gold band and a star.
    onHead(k, f, () => {
      const cloth = f.banner;
      coif(k, shade(f.banner, 0.95));
      k.add(sweep([{ at: [0, 0.03, -0.004], w: 0.077, h: 0.076 }, { at: [0, 0.09, -0.008], w: 0.056, h: 0.055 }, { at: [0.004, 0.16, -0.006], w: 0.035, h: 0.035 }, { at: [0.022, 0.224, -0.012], w: 0.018, h: 0.018 }, { at: [0.064, 0.248, -0.024], w: 0.003, h: 0.003 }], { sides: 9, ends: ["open", 0.003] }), (_x, y) => (y > 0.2 ? shade(f.banner, 1.12) : cloth));
      const brim = (r: number, y: number): V3[] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * r, y - Math.cos(a) ** 2 * (r - 0.076) * 0.32, Math.cos(a) * r - 0.004]; });
      k.add(sheet([brim(0.074, 0.034), brim(0.122, 0.024)], 0), shade(f.banner, 0.72));
      k.add(lathe([[0.079, 0.034], [0.073, 0.054]], 9, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.7 });
      const star = Array.from({ length: 10 }, (_, i): [number, number] => { const [a, r] = [HALF + (i * Math.PI) / 5, i % 2 ? 0.0095 : 0.022]; return [Math.cos(a) * r, Math.sin(a) * r]; });
      k.add(plate(star, 0.006), 0xffe08a, { y: 0.09, z: 0.053, rx: -0.42, shine: 0.6 });
    });
  },
  chest(k, f) {
    mantle(k, f, shade(f.banner, 0.95), GOLD, 0.034);
  },
  leg: (k, f, side) => skirt(k, f, side, shade(f.banner, 0.82), GOLD, 0xd9c48a),
  weapon(k, f) {
    // A twisted staff whose claws hold a light.
    staff(k, f, 0.33, () => {
      for (let i = 0; i < 3; i++) k.group({ ry: (i * Math.PI * 2) / 3 }, () => k.add(sweep([{ at: [0, -0.012, 0.004], w: 0.013 }, { at: [0, 0.034, 0.042], w: 0.011 }, { at: [0, 0.092, 0.036], w: 0.004 }], { sides: 4, ends: ["open", 0.004] }), WOOD));
      k.part("spark", [0, 0.056, 0], () => k.add(lathe([[0.022, 0.026], [0.037, 0.048], [0.035, 0.068], [0.018, 0.088]], 8, { ends: [0.007, 0.007] }), (_x, y) => (y > 0.06 ? 0xc8f6ff : 0x6fd4ff), { glow: true }));
      k.add(lathe([[0.019, -0.03], [0.019, -0.004]], 6, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    });
  },
};
