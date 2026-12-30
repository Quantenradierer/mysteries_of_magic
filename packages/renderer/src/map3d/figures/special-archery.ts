// Bows, quivers and capes of the special troops (docs/art/models-3d.md, D). `sets.ts` has those of the ordinary bowmen.
import { type Kit, shape } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { CREAM, DARK_LEATHER, type EquipmentSet, type Fit, LEATHER, type Measures, shade, STEEL, WOOD } from "./soldier";

const HALF = Math.PI / 2;

export interface BowLook {
  /** Half its height. */
  tip: number;
  /** How far behind the hand the string is when loosed; half drawn, as it is held, it is `SLACK` further back. */
  back: number;
  wood: number;
  /** How far the ends bend forward again. */
  recurve?: number;
  /** Points to the figure's left by this angle: past a horse's neck. */
  yaw?: number;
  thick?: number;
  fletch?: number;
}
/** What the common shot (`motion.ts`) pushes the string forward when it is loosed. */
const SLACK = 0.043;

/** A bow in the left hand with an arrow on its string. */
export function bow(k: Kit, { tip, back, wood, recurve = 0.012, yaw = 0, thick = 1, fletch = 0xc8402f }: BowLook): void {
  const nock = -back - SLACK;
  k.group({ ry: yaw }, () => {
    const depth = 0.018 + recurve + back - 0.012;
    const at = (t: number): V3 => [0, t * tip, 0.012 - depth * t * t + (Math.abs(t) > 0.9 ? recurve : 0)];
    k.add(sweep([-1, -0.78, -0.42, 0, 0.42, 0.78, 1].map((t) => ({ at: at(t), w: (0.0155 - Math.abs(t) * 0.006) * thick, h: (0.0135 - Math.abs(t) * 0.005) * thick })), { sides: 5, ends: [0.012, 0.012] }), wood);
    k.add(lathe([[0.019, -0.032], [0.019, 0.032]], 6), DARK_LEATHER, { z: 0.012 });
    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () => { for (const s of [-1, 1]) k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip, -back], w: 0.0036 }], { sides: 3, ends: ["open", "open"] }), 0xf4eedd); });
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 4 }), CREAM);
        k.add(shape.cone(0.0165, 0.052, 4), STEEL, { y: 0.004, z: 0.112, rx: HALF, shine: 0.8 });
        k.add(shape.box(0.03, 0.005, 0.04), fletch, { z: nock + 0.03 }).add(shape.box(0.005, 0.03, 0.04), fletch, { z: nock + 0.03 });
      });
    });
  });
}

/** Both hands of an archer in arm lengths, as a stance wants them: the left one at `hand`, the right one on the string. */
export function drawn(m: Measures, twist: number, hand: V3, look: BowLook): Pick<EquipmentSet["stance"], "handR" | "handL"> {
  const reach = m.upper + m.fore;
  const from = (side: number, p: V3): V3 => {
    const [x, z] = [side * m.shoulder.x, m.shoulder.z ?? 0];
    return [(p[0] - x * Math.cos(twist) - z * Math.sin(twist)) / reach, (p[1] - m.shoulder.y) / reach, (p[2] - z * Math.cos(twist) + x * Math.sin(twist)) / reach];
  };
  const pull = (look.back + SLACK) * m.unit;
  const yaw = look.yaw ?? 0;
  return { handL: from(1, hand), handR: from(-1, [hand[0] - Math.sin(yaw) * pull, hand[1], hand[2] - Math.cos(yaw) * pull]) };
}

/** A full quiver; `at` places its middle. */
export function quiver(k: Kit, at: { x: number; y: number; z: number; rx?: number; rz?: number; s: number }, { hide = LEATHER, vanes = 0xc8402f } = {}): void {
  k.group(at, () => {
    k.add(lathe([[0.026, -0.1], [0.036, 0.07]], 7), hide);
    k.add(lathe([[0.039, 0.05], [0.039, 0.074]], 7, { ends: ["open", 0] }), DARK_LEATHER);
    for (const [x, z, h] of [[-0.016, 0.006, 0.006], [0.014, 0.012, 0], [0.004, -0.014, 0.012]] as const) {
      k.add(sweep([{ at: [x, 0.07, z], w: 0.004 }, { at: [x, 0.11 + h, z], w: 0.004 }], { sides: 3, ends: ["open", "open"] }), WOOD);
      k.add(plate([[-0.013, -0.026], [0.013, -0.026], [0.013, 0.018], [0, 0.028], [-0.013, 0.018]], 0.006), h > 0.01 ? CREAM : vanes, { x, y: 0.128 + h, z, ry: 0.5 });
    }
  });
}

export interface CapeLook {
  /** From the shoulders down, and how far its hem stands back and to the sides, all in human tiles. */
  drop: number;
  back: number;
  wide: number;
  trim?: number;
  /** Cloth over the shoulders too. */
  collar?: boolean;
  /** The height, from the shoulders down, below which it stays behind while the shoulders turn. */
  calm?: number;
}
/** A cape or a cloak. It hangs from the shoulders and turns less than they do. */
export function cape(k: Kit, f: Fit, colour: number, { drop, back, wide, trim, collar = true, calm = 0.05 }: CapeLook): void {
  const { chest, shoulder, unit: u } = f.m;
  const top = shoulder.y + 0.022 * u;
  const cols = [-1, -0.6, -0.2, 0.2, 0.6, 1];
  const row = (t: number): V3[] =>
    cols.map((a, i): V3 => {
      const w = chest.w * 1.12 + (wide * u - chest.w * 1.12) * t ** 0.8;
      const deep = (chest.h * 1.02 + 0.012 * u) * (1 - 0.75 * a * a * (1 - t * 0.7));
      return [a * w, top - drop * u * t - Math.abs(a) * 0.012 * (1 - t), -deep - back * u * t ** 1.4 + (i % 2 ? 0.016 : -0.012) * u * t];
    });
  k.group({ ry: f.trunk * 2.2 }, () => {
    k.soft((_x, y) => 1 - (top - y) / Math.max(0.01, calm * u * 6), () => k.add(sheet([0, 0.3, 0.62, trim === undefined ? 1 : 0.93, ...(trim === undefined ? [] : [1])].map(row), 0.005), (_x, y) => (trim !== undefined && y < top - drop * u * 0.93 ? trim : colour), { crisp: true }));
    if (collar) k.add(sweep([{ at: [0, shoulder.y - 0.022 * u, -0.006], w: chest.w * 1.34, h: chest.h * 1.24 }, { at: [0, shoulder.y + 0.02 * u, -0.004], w: chest.w * 1.12, h: chest.h * 1.12 }, { at: [0, shoulder.y + 0.05 * u, -0.002], w: 0.046 * u, h: 0.044 * u }], { sides: 9, ends: ["open", "open"] }), shade(colour, 1.08));
  });
}
