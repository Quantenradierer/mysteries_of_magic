// Pieces that the special troops share (docs/art/models-3d.md, D): axes, a shaft for both hands, cloth on the back.
import type { Kit } from "../kit";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { DARK_LEATHER, DARK_STEEL, type Fit, STEEL, WOOD } from "./soldier";

const EDGE = 0xdfe6ec;

/** An axe standing in the hand: its blade looks to `side` (+1 the figure's left), or to both sides. `s` is the size of its head. */
export function axe(k: Kit, { side, long, foot = -0.09, s = 1, thick = 0.0135 }: { side: 1 | -1 | "both"; long: number; foot?: number; s?: number; thick?: number }): void {
  k.add(lathe([[thick, foot], [thick * 0.92, long]], 6), WOOD);
  k.add(lathe([[thick * 1.25, -0.034], [thick * 1.25, 0.034]], 6, { ends: ["open", "open"] }), DARK_LEATHER);
  k.group({ y: long - 0.045 * s, s }, () => {
    k.add(lathe([[0.02, -0.038], [0.02, 0.04]], 6), DARK_STEEL, { shine: 0.6 });
    for (const d of side === "both" ? ([1, -1] as const) : [side]) {
      const blade: [number, number][] = [[0.01, -0.024], [0.046, -0.036], [0.088, -0.086], [0.116, -0.046], [0.124, 0.004], [0.114, 0.054], [0.088, 0.08], [0.046, 0.034], [0.01, 0.026]];
      k.add(plate(d > 0 ? blade : blade.map(([x, y]): [number, number] => [-x, y]).reverse(), 0.018, 0.006), (x) => (Math.abs(x) > 0.094 ? EDGE : STEEL), { shine: 0.9 });
    }
  });
}

/** Draws along a shaft that both hands hold, the right hand at 0, its head up; the left hand may be over or under the right. */
export function alongShaft(k: Kit, f: Fit, build: () => void): void {
  const up = f.shaft[1] < 0 ? -1 : 1;
  const [x, y, z] = f.twoHands ? f.shaft.map((v) => v * up) as [number, number, number] : [0, 1, 0];
  const long = Math.hypot(x, y, z);
  k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, build);
}

/**
 * Cloth hanging from the shoulders down the back, `long` against the height of the shoulders, its hem torn by `torn`.
 * `wide` and `flare` are its half width at the top and at the hem against the shoulders'; `colour` gets the way down
 * and the place across, from -1 to 1; `pinch` narrows it between, like a hide.
 */
export function cloak(k: Kit, { m }: Fit, colour: (t: number, x: number) => number, { long = 0.8, wide = 0.95, flare = 1.25, torn = 0.03, away = 0.06, pinch = 0, inside }: { long?: number; wide?: number; flare?: number; torn?: number; away?: number; pinch?: number; inside?: number } = {}): void {
  const y = m.shoulder.y + 0.018 * m.unit;
  const drop = m.shoulder.y * long;
  const half = (t: number): number => m.shoulder.x * (wide + (flare - wide) * t) * (1 - pinch * Math.sin(Math.PI * Math.min(1, t * 1.15)));
  const row = (t: number): V3[] => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((a, i) => [a * half(t), y - t * drop - (t === 1 && i % 2 ? torn : 0), -m.chest.h * 1.16 - t * away * m.unit + a * a * (0.035 + t * 0.02) - (i % 2 ? 0.014 * t : 0)]);
  const rows = [0, 0.35, 0.75, 1].map(row);
  k.add(sheet(rows, 0), (x, py) => colour((y - py) / drop, x / half((y - py) / drop)), { crisp: true });
  if (inside !== undefined) k.add(sheet(rows.map((r) => [...r].reverse()), 0), inside, { z: 0.002 });
}

/** A ribbon through `line`, `w` half as wide, seen from both sides. */
export function ribbon(k: Kit, line: readonly V3[], w: number, colour: number, side: V3 = [1, 0, 0]): void {
  k.add(sweep(line.map((at, i) => ({ at, w: w * (i === line.length - 1 ? 0.6 : 1), h: 0.0035 })), { sides: 4, ends: ["open", 0.002], side }), colour);
}
