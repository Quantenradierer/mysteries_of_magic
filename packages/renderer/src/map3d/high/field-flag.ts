// High-detail battlefield flag (docs/art/high-detail.md): turned wooden staff with iron ferrule, brass
// collars, faceted gold spearhead finial, braided cords with tassels, brass hoist rings, and a full-sized
// fluttering defender banner carrying a bold expanse of the owner's colour with a thin pale border.
import { type ModelGeometry, shape } from "../kit";
import { shade } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { flagModel } from "../../battle3d/shots";

export const low = (banner: number): ModelGeometry => flagModel(0, banner);

const WOOD = 0xc99a62;
const DARK_WOOD = 0x8f663a;
const IRON = 0x6b727a;
const GOLD = 0xf0c14e;
const BORDER = 0xf6ecd2;

const { rock } = shape;

/** `side` 0 is the square flag of the defenders, 1 the pointed one of the attackers. */
export const high = (banner: number, side = 0): ModelGeometry =>
  scenic((k) => {
    // Turned wooden banner pole with iron ground ferrule and brass collar rings.
    k.add(
      lathe(
        [
          [0.017, 0],
          [0.016, 0.05],
          [0.019, 0.056],
          [0.015, 0.064],
          [0.0145, 0.36],
          [0.013, 0.505],
          [0.0155, 0.512],
          [0.0125, 0.52],
          [0.012, 0.706],
          [0.0155, 0.714],
          [0.0115, 0.73],
        ],
        10,
        { ends: ["open", "open"] },
      ),
      (_x, y) => {
        if (y < 0.058) return IRON;
        if (Math.abs(y - 0.512) < 0.008 || Math.abs(y - 0.714) < 0.008) return GOLD;
        return tone(WOOD, 0.92 + Math.sin(y * 42) * 0.06);
      },
      { shine: 0.2 },
    );

    // Ornate faceted gold spearhead finial with turned collar and cross-lugs.
    k.add(
      lathe(
        [
          [0.012, 0.728],
          [0.02, 0.738],
          [0.014, 0.746],
          [0.026, 0.758],
          [0.018, 0.782],
        ],
        8,
        { ends: ["open", 0.036] },
      ),
      GOLD,
      { shine: 0.85, facet: true },
    );
    for (const s of [-1, 1]) {
      k.add(rock(0.008), GOLD, { x: s * 0.02, y: 0.744, s: [1.3, 0.65, 0.65], shine: 0.8 });
    }

    // Brass hoist rings binding the banner hoist cleanly to the pole.
    for (const ry of [0.528, 0.573, 0.618, 0.663, 0.702]) {
      k.add(
        lathe(
          [
            [0.015, -0.003],
            [0.017, 0],
            [0.015, 0.003],
          ],
          10,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { x: 0.004, y: ry, rz: 0.1, shine: 0.8 },
      );
    }

    // Braided gold cord & two hanging tassels below the top collar.
    for (const [tx, tz, len] of [
      [-0.015, 0.01, 0.125],
      [-0.011, -0.011, 0.095],
    ] as const) {
      k.add(
        sweep(
          [
            { at: [0, 0.712, 0], w: 0.003 },
            { at: [tx * 0.7, 0.712 - len * 0.5, tz * 0.7], w: 0.0028 },
            { at: [tx, 0.712 - len, tz], w: 0.003 },
          ],
          { sides: 5, ends: ["open", "open"], side: [1, 0, 0] },
        ),
        GOLD,
        { shine: 0.6 },
      );
      k.add(
        lathe(
          [
            [0.009, -0.022],
            [0.006, -0.006],
            [0.004, 0],
          ],
          7,
          { ends: [0.002, "open"] },
        ),
        shade(GOLD, 0.95),
        { x: tx, y: 0.712 - len, z: tz, shine: 0.65 },
      );
    }

    // Full-sized waving defender banner: at least as long (0.265) and tall (0.186) as the ordinary
    // flag (0.25 x 0.175), with only a thin pale border along top & bottom so owner's colour dominates.
    const width = 0.265;
    const baseY = 0.52;
    const height = 0.186;
    const xs = Array.from({ length: 15 }, (_, i) => (i / 14) * width);
    const ts = [1, 0.905, 0.72, 0.5, 0.28, 0.095, 0];

    const waveZ = (x: number, t: number): number => {
      const u = x / width;
      const flutter = Math.sin(x * 24 - t * 0.6) * 0.017 + Math.sin(x * 48 + 0.4) * 0.0035;
      return flutter * Math.min(1, u * 4.5);
    };

    const narrow = (x: number): number => (side === 0 ? 1 : Math.max(0.12, 1 - x / (width * 1.12)));

    const grid: V3[][] = ts.map((t) =>
      xs.map((x) => {
        const ripple = Math.sin(x * 24) * 0.0025 * (x / width);
        return [x + 0.008, baseY + (0.5 + (t - 0.5) * narrow(x)) * height + ripple, waveZ(x, t)];
      }),
    );

    k.add(
      sheet(grid, 0.004),
      (x, y) => {
        const u = Math.max(0, Math.min(1, (x - 0.008) / width));
        const ripple = Math.sin((u * width) * 24) * 0.0025 * u;
        const t = Math.max(0, Math.min(1, 0.5 + ((y - ripple - baseY) / height - 0.5) / narrow(u * width)));
        if (t > 0.905 || t < 0.095) return BORDER;
        return shade(banner, 0.96 + Math.sin(u * Math.PI * 3) * 0.06);
      },
      { crisp: true, thin: 0.45 },
    );

    // Subtle dark wood collar beneath the finial.
    k.add(
      lathe(
        [
          [0.014, 0],
          [0.014, 0.008],
        ],
        8,
        { ends: ["open", "open"] },
      ),
      DARK_WOOD,
      { y: 0.72 },
    );
  });
