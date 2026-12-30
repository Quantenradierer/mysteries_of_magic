// High-detail Mortar (docs/art/high-detail.md): 32-sided brass barrel with cascabel, priming vent,
// trunnion saddles and riveted copper/banner bands; riveted copper boiler with vertical seam straps,
// water-level sight glass, safety whistle, twin dial gauges, firebox grate, braced chimney and flanged
// steam pipes with handwheel valve; iron-strapped oak carriage with gold-bossed owner panels and cannonballs;
// 8-spoke iron-straked artillery wheels; and Dwarf Gunner with triple-braided beard, goggles and linstock.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, rosy, skull, tunic } from "../body";
import { DWARVES } from "../dwarves";
import type { Finished } from "../finished";
import { DARK_OAK, HALF, IRON, line, OAK, puff, ROPE } from "../machines";
import { ENGINEERS, apron } from "../sets-arms";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier, STEEL, WOOD } from "../soldier";

const base = finished("mortar")!;

const BRASS = 0xe0a848;
const COPPER = 0xc87848;
const SKIN = 0xdd9c74;
const BEARD = 0xc4672a;
const [FRONT, REAR] = [0.15, 0.125];
const [CART, BARREL, FLASH, SMOKE, STEAM] = ["x16", "x1", "x2", "x3", "x4"] as const;
const UP = 0.2;
const BREECH: V3 = [0, 0.4, -0.02];
const DWARF = { x: 0.37, z: -0.2, s: 0.86 };

/** Heavy 8-spoke artillery wheel with iron strakes, tyre bolts, turned baluster spokes, brass hub and linchpin. */
function cannonWheel(k: Kit, r: number, s: 1 | -1): void {
  const wide = 0.024;
  const thick = 0.24;
  const round = 32;
  k.add(
    sweep(
      Array.from({ length: round + 1 }, (_, i) => {
        const a = (i / round) * TAU;
        const m = r * (1 - thick / 2);
        return { at: [0, Math.sin(a) * m, Math.cos(a) * m] as V3, w: wide, h: (r * thick) / 2 };
      }),
      { sides: 8, turn: Math.PI / 8, square: 6, ends: ["open", "open"] },
    ),
    (_x, y, z) => (Math.hypot(y, z) > r * (1 - thick * 0.22) ? IRON : OAK),
    { crisp: true, shine: 0.3 },
  );
  // 8 iron felloe strake plates + paired rivets.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    k.add(shape.box(wide * 2.04, 0.011, 0.028), shade(IRON, 0.9), {
      y: Math.sin(a) * (r * 0.88),
      z: Math.cos(a) * (r * 0.88),
      rx: -a,
      shine: 0.45,
    });
    for (const da of [-0.08, 0.08]) {
      k.add(shape.gem(0.004), 0xc3ccd4, {
        x: s * wide * 1.04,
        y: Math.sin(a + da) * (r * 0.88),
        z: Math.cos(a + da) * (r * 0.88),
        shine: 0.65,
      });
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.add(shape.gem(0.0052), shade(IRON, 1.25), {
      y: Math.sin(a) * r,
      z: Math.cos(a) * r,
      s: [1.3, 0.7, 0.7],
      shine: 0.65,
    });
  }
  // 8 turned baluster-profile spokes.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.group({ rx: a }, () => {
      k.add(
        sweep(
          [
            { at: [0, r * 0.22, 0], w: wide * 0.44, h: 0.0125 },
            { at: [0, r * 0.34, 0], w: wide * 0.32, h: 0.009 },
            { at: [0, r * 0.5, 0], w: wide * 0.4, h: 0.011 },
            { at: [0, r * 0.66, 0], w: wide * 0.32, h: 0.009 },
            { at: [0, r * 0.78, 0], w: wide * 0.42, h: 0.0125 },
          ],
          { sides: 8, ends: ["open", "open"] },
        ),
        shade(OAK, i % 2 ? 1.08 : 1.02),
      );
    });
  }
  k.add(
    lathe(
      [
        [r * 0.24, -wide * 1.3],
        [r * 0.27, -wide * 0.8],
        [r * 0.27, wide * 0.8],
        [r * 0.22, wide * 1.35],
        [r * 0.14, wide * 2.1],
      ],
      18,
      { ends: [0, 0] },
    ),
    (_x, y) => (Math.abs(y) > wide * 1.05 && Math.abs(y) < wide * 1.4 ? IRON : BRASS),
    { rz: -s * HALF, crisp: true, shine: 0.55 },
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.add(shape.gem(0.0036), GOLD, {
      x: s * wide * 1.2,
      y: Math.sin(a) * r * 0.22,
      z: Math.cos(a) * r * 0.22,
      shine: 0.7,
    });
  }
  k.add(shape.box(0.005, 0.036, 0.006), IRON, { x: s * wide * 1.85, shine: 0.6 });
}

const FINE_DWARVES: Race = {
  ...DWARVES,
  fine: { sides: 12, rings: 12, relief: 0.02, sleeve: (c) => c },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), 14, 1.3);
      k.add(new SphereGeometry(0.019, 10, 7), shade(SKIN, 0.94), { y: -0.014, z: 0.072, s: [1.05, 0.92, 0.95] });
      both((s) => k.add(new SphereGeometry(0.006, 6, 4), shade(SKIN, 0.88), { x: s * 0.011, y: -0.02, z: 0.073 }));

      // Triple-braided dwarf beard with gold beard-cuffs.
      for (const [bx, drop, w, zOff] of [[0, -0.2, 0.028, 0.068], [-0.034, -0.17, 0.021, 0.056], [0.034, -0.17, 0.021, 0.056]] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [bx * 0.7, -0.036, zOff - 0.025], w: w * 1.25, h: 0.022 },
                { at: [bx * 0.9, -0.095, zOff], w: w * 1.15, h: 0.02 },
                { at: [bx, drop + 0.038, zOff + 0.006], w: w * 0.85, h: 0.014 },
                { at: [bx, drop, zOff - 0.002], w: w * 0.3, h: 0.006 },
              ],
              7,
            ),
            { sides: 10, ends: [0.006, "open"] },
          ),
          (_x, y) => (y < drop + 0.048 ? shade(BEARD, 1.14) : BEARD),
          { facet: true },
        );
        k.add(lathe([[w * 0.86, -0.005], [w * 0.86, 0.005]], 10), GOLD, { x: bx, y: drop + 0.036, z: zOff + 0.005, shine: 0.75 });
      }

      both((s) => {
        k.add(new SphereGeometry(0.011, 8, 5), 0xf3ece0, { x: s * 0.028, y: 0.002, z: 0.058, s: [1, 1.15, 0.55] });
        k.add(new SphereGeometry(0.0068, 7, 4), 0x2a1c14, { x: s * 0.028, y: 0.002, z: 0.062, s: [0.95, 1.1, 0.45] });
        if (covered !== "helmet") {
          k.add(
            sweep(
              [
                { at: [s * 0.014, 0.02, 0.064], w: 0.007 },
                { at: [s * 0.032, 0.026, 0.062], w: 0.008 },
                { at: [s * 0.05, 0.02, 0.052], w: 0.005 },
              ],
              { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] },
            ),
            BEARD,
          );
        }
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.002, -0.034, 0.08], w: 0.013 },
                { at: [s * 0.036, -0.046, 0.075], w: 0.014 },
                { at: [s * 0.07, -0.078, 0.056], w: 0.003 },
              ],
              6,
            ),
            { sides: 7, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          shade(BEARD, 1.25),
        );
        if (covered === "none") k.add(new SphereGeometry(0.016, 7, 5), SKIN, { x: s * 0.067, y: -0.008, s: [0.6, 1.2, 0.9] });
      });
    });
  },

  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.076, flare: 1.18, trim: DARK_STEEL, neck: 0.06, buckle: GOLD, sides: 16 });
  },

  hand(k, m, at, from) {
    const size = 0.031 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 8, 5), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(
          sweep(
            [0, 0.35, 0.7, 1].map((t) => {
              const e = wrist + a + (b - a) * t;
              return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.16) };
            }),
            { sides: 5, ends: ["open", w * 0.5], side: [0, 1, 0] },
          ),
          shade(SKIN, 1.03),
        );
      [-0.66, -0.24, 0.2, 0.62].forEach((y, i) => finger(y, 0.7, 3.95 - Math.abs(i - 1.5) * 0.15, 0.85, 0.24));
      finger(0.55, -0.4, -2.05, 0.9, 0.24, 0.15);
    });
  },

  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number): { at: V3; w: number } => ({
      at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t],
      w: w * m.leg,
    });
    k.add(
      sweep([on(-0.14, 0.027), ...(mounted ? [] : [on(0.45, 0.034)]), on(0.82, 0.039), on(1, 0.038)], { sides: 10, ends: ["open", 0] }),
      (_x, py) => (py > y + (top[1] - y) * 0.68 ? DARK_STEEL : dress.boots),
    );
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
      k.add(
        sweep(
          [
            { at: [0, 0.022, -0.03], w: 0.02 * m.leg, h: 0.02 },
            { at: [0, 0.025, 0.004], w: 0.027 * m.leg, h: 0.025 },
            { at: [0, 0.015, 0.05], w: 0.027 * m.leg, h: 0.015 },
          ],
          { sides: 8, ends: [0.008, 0.012], square: 2.6, turn: Math.PI / 8 },
        ),
        shade(dress.boots, 0.85),
      );
      k.add(shape.box(0.011, 0.011, 0.005), GOLD, { y: 0.034, z: 0.022, shine: 0.6 });
    });
  },
};

const FINE_GUNNER: EquipmentSet = {
  ...ENGINEERS,
  head(k, f) {
    inHead(k, f.m, () => {
      const hide = 0x96683f;
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.088, -0.024], w: 0.052, h: 0.036 },
              { at: [0, -0.02, -0.02], w: 0.0735, h: 0.055 },
              { at: [0, 0.034, -0.006], w: 0.0775, h: 0.0745 },
              { at: [0, 0.072, -0.006], w: 0.06, h: 0.062 },
              { at: [0, 0.092, -0.006], w: 0.03, h: 0.032 },
            ],
            7,
          ),
          { sides: 16, ends: [0.004, 0.006] },
        ),
        hide,
      );
      k.add(
        sheet(
          [
            [-0.062, -0.03, 0, 0.03, 0.062].map((x): V3 => [x, 0.026, 0.052 + (1 - Math.abs(x) / 0.062) * 0.026]),
            [-0.066, -0.036, 0, 0.036, 0.066].map((x): V3 => [x, 0.014, 0.068 + (1 - Math.abs(x) / 0.066) * 0.052]),
          ].reverse(),
          0.006,
        ),
        shade(hide, 0.72),
      );
      k.add(lathe([[0.08, 0.032], [0.079, 0.046]], 16, { ends: ["open", "open"] }), DARK_LEATHER, { z: -0.006 });
      k.add(shape.box(0.024, 0.007, 0.008), DARK_LEATHER, { y: 0.05, z: 0.076 });
      both((s) => {
        k.group({ x: s * 0.028, y: 0.05, z: 0.066, rx: HALF - 0.35 }, () => {
          k.add(lathe([[0.0245, -0.008], [0.023, 0.014], [0.018, 0.016]], 14, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
          k.add(lathe([[0.019, 0.004], [0.018, 0.01]], 12, { ends: ["open", 0.003] }), 0x9fdcf0, { shine: 0.9 });
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU;
            k.add(shape.gem(0.0028), BRASS, { x: Math.cos(a) * 0.022, y: 0.014, z: Math.sin(a) * 0.022, shine: 0.75 });
          }
        });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    const { chest, waist } = m;
    const at = (x: number, y: number, k_: number): V3 => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      return [x * w, y, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.04 + k_ + (m.lean ?? 0) * (t - 1)];
    };
    const top = chest.y + 0.02 * m.unit;
    k.group({ ry: f.trunk }, () => {
      const across = [-0.6, -0.3, 0, 0.3, 0.6];
      k.add(
        sheet([[waist.y - 0.012, 1.04, 0.012], [top - 0.018 * m.unit, 0.9, 0.013], [top, 0.84, 0.012]].map(([y, w, off]) => across.map((x) => at(x * w!, y!, off!))), 0),
        (_x, y) => (y > top - 0.016 * m.unit ? shade(0xa87447, 0.78) : 0xa87447),
        { crisp: true },
      );
      both((s) => {
        const strap = (x: number, y: number, z: number): V3[] => [[s * x - 0.011, y, z], [s * x + 0.011, y, z]];
        k.add(sheet([strap(chest.w * 0.46, top - 0.006, chest.h * 0.98 + 0.014), strap(chest.w * 0.5, m.shoulder.y + 0.014, chest.h * 0.62), strap(chest.w * 0.5, m.shoulder.y + 0.03, 0), strap(chest.w * 0.5, chest.y, -chest.h * 1.12)].reverse(), 0), DARK_LEATHER);
        k.add(shape.box(0.016 * m.unit, 0.016 * m.unit, 0.007 * m.unit), GOLD, { x: s * chest.w * 0.44, y: top - 0.012 * m.unit, z: chest.h * 1.04, shine: 0.7 });
      });
    });
    k.group({ y: chest.y - 0.004, z: -chest.h * 1.02 - 0.042 * m.unit, s: m.unit }, () => {
      k.add(sweep([{ at: [0, -0.068, 0], w: 0.056, h: 0.036 }, { at: [0, 0.036, 0], w: 0.062, h: 0.042 }], { sides: 8, ends: [0, 0.012], turn: Math.PI / 8, square: 6 }), 0x9c7048);
      for (const bx of [-0.032, 0.032]) {
        k.add(shape.box(0.01, 0.078, 0.088), DARK_LEATHER, { x: bx, y: -0.005 });
        k.add(shape.box(0.014, 0.014, 0.006), GOLD, { x: bx, y: -0.018, z: -0.044, shine: 0.7 });
      }
      k.add(sweep([{ at: [-0.074, 0.074, 0.002], w: 0.026 }, { at: [0.074, 0.074, 0.002], w: 0.026 }], { sides: 10, ends: [0, 0], side: [0, 1, 0] }), CREAM);
      k.group({ x: 0.03, y: 0.02, z: -0.046, rz: 0.5 }, () => {
        k.add(sweep([{ at: [0, -0.11, 0], w: 0.0085 }, { at: [0, 0.12, 0], w: 0.0085 }], { sides: 6 }), WOOD);
        k.add(sweep([{ at: [-0.072, 0.082, 0], w: 0.003 }, { at: [0, 0.112, 0], w: 0.0135, h: 0.011 }, { at: [0.072, 0.082, 0], w: 0.003 }], { sides: 6, side: [0, 1, 0] }), DARK_STEEL, { facet: true, shine: 0.7 });
      });
    });
    both((s) => k.add(shape.box(0.036 * m.unit, 0.042 * m.unit, 0.026 * m.unit), s > 0 ? LEATHER : 0x9c7048, { x: s * waist.w * 0.86, y: waist.y - 0.022 * m.unit, z: waist.h * 0.98, ry: s * 0.62 }));
  },
  leg: (k, f, side) => apron(k, f, side),
  weapon(k) {
    k.add(sweep([{ at: [0, -0.2, 0], w: 0.0135 }, { at: [0, 0.29, 0], w: 0.012 }], { sides: 8 }), OAK);
    for (let i = 0; i < 6; i++) {
      const y = 0.08 + i * 0.026;
      k.add(lathe([[0.014, y - 0.008], [0.018, y], [0.014, y + 0.008]], 8, { ends: ["open", "open"] }), ROPE);
    }
    k.add(lathe([[0.012, 0.25], [0.028, 0.28], [0.031, 0.31]], 10), IRON, { shine: 0.55 });
    k.part("spark", [0, 0.33, 0], () =>
      k.add(shape.rock(0.036, 1), 0xff9a2a, { y: 0.335, s: [1, 1.35, 1], glow: true }).add(shape.gem(0.024), 0xfff0a0, { y: 0.345, z: 0.018, glow: true }),
    );
  },
};

function build(k: Kit, banner: number): void {
  k.group({ x: -0.06 }, () =>
    k.part(CART, [0, 0, 0], () => {
      for (const [name, z, r] of [["wheel", 0.17, FRONT], ["wheelB", -0.29, REAR]] as const) {
        line(k, [-0.205, r, z], [0.205, r, z], 0.018, IRON, { sides: 10, shine: 0.45 });
        k.part(name, [0, r, z], () =>
          both((s) => k.group({ x: s * 0.215, y: r, z }, () => cannonWheel(k, r, s))),
        );
      }

      // Gun carriage cheeks, bolted iron straps, trunnion saddles, brass-framed banner panels & rivets.
      both((s) => {
        k.add(
          sweep(
            [
              { at: [s * 0.15, 0.21, -0.45], w: 0.025, h: 0.045 },
              { at: [s * 0.15, 0.22, -0.1], w: 0.025, h: 0.055 },
              { at: [s * 0.15, 0.27, 0.05], w: 0.025, h: 0.105 },
              { at: [s * 0.15, 0.27, 0.2], w: 0.025, h: 0.105 },
              { at: [s * 0.15, 0.22, 0.31], w: 0.025, h: 0.045 },
            ],
            { sides: 8, turn: Math.PI / 8, square: 16, ends: [0, 0] },
          ),
          0xb0743f,
          { facet: true },
        );
        // Raised iron trunnion saddle cradling the cannon trunnions at y = 0.425, z = 0.117.
        k.add(shape.box(0.054, 0.055, 0.062), IRON, { x: s * 0.15, y: 0.405, z: 0.117, shine: 0.5 });
        k.add(shape.box(0.054, 0.036, 0.048), IRON, { x: s * 0.15, y: 0.21, z: -0.43, shine: 0.5 });
        k.add(shape.box(0.054, 0.036, 0.048), IRON, { x: s * 0.15, y: 0.22, z: 0.295, shine: 0.5 });

        // Brass-framed heraldic panel + central gold stud on each cheek.
        k.add(plate([[-0.088, -0.072], [0.088, -0.072], [0.078, 0.072], [-0.078, 0.072]], 0.006), BRASS, {
          x: s * 0.175,
          y: 0.275,
          z: 0.13,
          ry: s * HALF,
          shine: 0.6,
        });
        k.add(sheet([[[s * 0.179, 0.208, 0.048], [s * 0.179, 0.342, 0.058]], [[s * 0.179, 0.208, 0.212], [s * 0.179, 0.342, 0.202]]], 0), banner);
        k.add(shape.gem(0.012), GOLD, { x: s * 0.181, y: 0.275, z: 0.13, shine: 0.75 });
        for (const [y, z] of [[0.205, 0.04], [0.205, 0.22], [0.345, 0.05], [0.345, 0.21]] as const) {
          k.add(new SphereGeometry(0.013, 7, 5), GOLD, { x: s * 0.18, y, z, shine: 0.7 });
        }
        for (const [ry, rz] of [[0.21, -0.43], [0.21, -0.29], [0.22, 0.29], [0.405, 0.1], [0.405, 0.134]] as const) {
          k.add(shape.gem(0.006), 0xc3ccd4, { x: s * 0.18, y: ry, z: rz, shine: 0.65 });
        }
      });

      // Planked carriage bed, iron nails, elevation quoin & stacked cannonballs.
      for (let i = 0; i < 5; i++) {
        const px = -0.11 + i * 0.055;
        k.add(shape.box(0.053, 0.05, 0.5), shade(DARK_OAK, i % 2 ? 0.94 : 1.05), { x: px, y: 0.2, z: -0.18 });
        k.add(shape.gem(0.0038), IRON, { x: px, y: 0.227, z: 0.04 });
      }
      k.add(shape.box(0.14, 0.05, 0.08), DARK_OAK, { y: 0.24, z: -0.06, rx: -0.18 });
      k.add(shape.cylinder(0.018, 0.018, 0.01, 10), IRON, { y: 0.21, z: -0.465, rx: HALF, shine: 0.5 });
      for (const [cx, cz] of [[-0.06, -0.14], [0.06, -0.14], [0, -0.11]] as const) {
        k.add(new SphereGeometry(0.032, 10, 7), IRON, { x: cx, y: 0.25, z: cz, shine: 0.55 });
      }

      // Cannon barrel (`x1`) with cascabel, trunnions, priming pan, brass sight & riveted bands.
      k.part(BARREL, BREECH, () =>
        k.group({ x: BREECH[0], y: BREECH[1], z: BREECH[2], rx: HALF - UP }, () => {
          k.add(
            lathe(
              [
                [0.038, -0.225], [0.062, -0.2], [0.048, -0.185], [0.115, -0.17],
                [0.124, -0.04], [0.114, 0.1], [0.097, 0.34], [0.091, 0.44],
                [0.12, 0.49], [0.124, 0.53], [0.076, 0.535],
              ],
              32,
              { ends: [0.018, "open"] },
            ),
            BRASS,
            { shine: 0.78 },
          );
          k.add(lathe([[0.08, 0.535], [0.074, 0.46], [0.068, 0.28]], 22, { ends: ["open", 0] }), 0x221a16);
          k.add(shape.cylinder(0.024, 0.024, 0.34, 14), BRASS, { y: 0.14, rz: HALF, shine: 0.7 });
          k.add(shape.box(0.028, 0.024, 0.022), COPPER, { y: -0.1, z: -0.124, shine: 0.6 });
          // Brass front sight blade on muzzle swell.
          k.add(shape.box(0.007, 0.018, 0.018), GOLD, { y: 0.51, z: -0.126, shine: 0.75 });

          for (const [y, r] of [[-0.1, 0.122], [0.06, 0.116], [0.26, 0.101]] as const) {
            k.add(
              lathe([[r - 0.001, y - 0.023], [r + 0.016, y - 0.016], [r + 0.014, y + 0.016], [r - 0.003, y + 0.023]], 28, { ends: ["open", "open"] }),
              y > 0.2 ? banner : COPPER,
              { shine: y > 0.2 ? 0.2 : 0.65 },
            );
            for (let i = 0; i < 10; i++) {
              const a = (i / 10) * TAU;
              k.add(shape.gem(0.0046), GOLD, { x: Math.cos(a) * (r + 0.016), y, z: Math.sin(a) * (r + 0.016), shine: 0.75 });
            }
          }

          k.part(FLASH, [0, 0.18, 0], () => {
            const dart = (to: V3, w: number, root: number, tip: number): void =>
              void k.add(
                sweep([{ at: [0, 0.165, 0], w: w * 0.6 }, { at: [to[0] * 0.4, 0.165 + (to[1] - 0.165) * 0.4, to[2] * 0.4], w }, { at: to, w: 0.001 }], { sides: 7, ends: [0.01, "open"] }),
                (x, y, z) => (Math.hypot(x, y - 0.165, z) > 0.045 ? tip : root),
                { glow: true },
              );
            dart([0, 0.28, 0], 0.03, 0xfff6c8, 0xffc23a);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              const far = i % 2 ? 0.075 : 0.09;
              dart([Math.sin(a) * far, i % 2 ? 0.235 : 0.2, Math.cos(a) * far], 0.021, 0xffe070, i % 2 ? 0xff8a1e : 0xffa52a);
            }
          });
          k.part(STEAM, [0, 0.14, 0], () => {
            for (const [x, y, z, r, c] of [
              [0.02, 0.15, 0.01, 0.036, 0xf0ede6],
              [-0.03, 0.135, 0.02, 0.031, 0xe0dcd3],
              [0.0, 0.125, -0.038, 0.03, 0xd8d3ca],
              [0.04, 0.105, -0.015, 0.025, 0xcdc8bf],
              [-0.028, 0.095, -0.02, 0.028, 0xd0cbc3],
            ] as const) {
              puff(k, r, c, { x, y, z });
            }
          });
        }),
      );

      // Upright riveted copper steam boiler (`z = -0.33`).
      k.group({ z: -0.33 }, () => {
        k.add(lathe([[0.13, 0.21], [0.146, 0.24], [0.146, 0.5], [0.122, 0.575], [0.06, 0.61]], 30, { ends: [0, 0.01] }), COPPER, { shine: 0.6 });
        for (const y of [0.26, 0.48]) {
          k.add(lathe([[0.147, y - 0.018], [0.156, y - 0.012], [0.156, y + 0.012], [0.147, y + 0.018]], 26, { ends: ["open", "open"] }), IRON, { shine: 0.55 });
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU;
            k.add(shape.gem(0.005), 0xc3ccd4, { x: Math.cos(a) * 0.157, y, z: Math.sin(a) * 0.157, shine: 0.7 });
          }
        }
        // Vertical iron boiler seam straps with rivets.
        both((s) => {
          k.add(shape.box(0.012, 0.22, 0.016), IRON, { x: s * 0.146, y: 0.37, z: -0.02, shine: 0.5 });
          for (const ry of [0.31, 0.37, 0.43]) {
            k.add(shape.gem(0.0042), 0xc3ccd4, { x: s * 0.153, y: ry, z: -0.02, shine: 0.7 });
          }
        });
        // Sight-glass water level gauge on the +x boiler flank.
        k.group({ x: 0.135, y: 0.36, z: -0.07 }, () => {
          k.add(shape.cylinder(0.007, 0.007, 0.08, 8), 0x9fdcf0, { glow: true });
          for (const gy of [-0.04, 0.04]) k.add(shape.box(0.024, 0.012, 0.012), GOLD, { x: -0.008, y: gy, shine: 0.7 });
        });

        // Brass safety whistle on boiler shoulder + stay-rods bracing the chimney.
        k.add(lathe([[0.016, 0], [0.018, 0.04], [0.012, 0.055], [0.005, 0.07]], 10), GOLD, { x: -0.072, y: 0.565, z: 0.02, shine: 0.75 });
        both((s) => line(k, [s * 0.085, 0.57, -0.02], [s * 0.052, 0.72, 0], 0.0045, IRON, { sides: 5, shine: 0.5 }));

        // Smokestack chimney with brass collar & flared crown.
        k.add(lathe([[0.058, 0.58], [0.051, 0.82], [0.08, 0.85], [0.086, 0.9], [0.06, 0.905]], 22, { ends: ["open", "open"] }), 0x707a86, { shine: 0.45 });
        k.add(lathe([[0.061, 0.7], [0.068, 0.71], [0.068, 0.735], [0.061, 0.745]], 20, { ends: ["open", "open"] }), GOLD, { shine: 0.68 });
        k.add(lathe([[0.085, 0.885], [0.088, 0.9], [0.062, 0.904]], 20, { ends: ["open", "open"] }), BRASS, { shine: 0.6 });

        k.part(SMOKE, [0, 0.8, 0], () => {
          puff(k, 0.033, 0xf0ede6, { y: 0.8 });
          puff(k, 0.026, 0xd9d5cd, { y: 0.782, x: 0.009 });
        });

        // Rear firebox door with iron frame, hinges & glowing grate slits.
        k.add(shape.box(0.114, 0.104, 0.032), IRON, { y: 0.34, z: -0.147, shine: 0.45 });
        for (const hy of [0.31, 0.37]) k.add(shape.box(0.018, 0.014, 0.012), BRASS, { x: -0.052, y: hy, z: -0.162, shine: 0.6 });
        k.add(shape.box(0.014, 0.024, 0.012), GOLD, { x: 0.048, y: 0.34, z: -0.162, shine: 0.65 });
        for (const y of [0.315, 0.34, 0.365]) k.add(shape.box(0.082, 0.013, 0.01), 0xff9a30, { y, z: -0.165, glow: true });

        // Twin brass pressure gauges with needles & flanged steam pipes + stem-mounted handwheel valve.
        both((s) => {
          k.group({ x: s * 0.132, y: 0.4, z: 0.03, rz: -s * HALF }, () => {
            k.add(lathe([[0.036, 0], [0.036, 0.015]], 18), GOLD, { shine: 0.7 });
            k.add(lathe([[0.027, 0.01], [0.027, 0.018]], 16), CREAM);
            k.add(shape.box(0.003, 0.003, 0.022), 0x221a16, { y: 0.019, z: 0.004, ry: 0.6 });
          });
          k.add(
            sweep(
              [
                { at: [s * 0.09, 0.53, 0.08], w: 0.018 },
                { at: [s * 0.1, 0.56, 0.17], w: 0.018 },
                { at: [s * 0.09, 0.49, 0.26], w: 0.018 },
                { at: [s * 0.08, 0.42, 0.28], w: 0.018 },
              ],
              { sides: 10 },
            ),
            shade(BRASS, 0.92),
            { shine: 0.65 },
          );
          k.add(lathe([[0.024, -0.007], [0.024, 0.007]], 10), GOLD, { x: s * 0.095, y: 0.525, z: 0.215, rx: -Math.atan2(0.09, 0.07), shine: 0.7 });
        });
        // Red-rimmed brass handwheel valve with brass valve stem on the +x pipe facing the dwarf gunner.
        k.add(shape.cylinder(0.006, 0.006, 0.03, 8), GOLD, { x: 0.115, y: 0.56, z: 0.17, rz: HALF, shine: 0.7 });
        k.group({ x: 0.132, y: 0.56, z: 0.17, rz: HALF }, () => {
          k.add(lathe([[0.024, -0.004], [0.024, 0.004]], 14), 0xb83828, { shine: 0.4 });
          k.add(shape.box(0.044, 0.004, 0.004), BRASS, { shine: 0.6 });
          k.add(shape.box(0.004, 0.004, 0.044), BRASS, { shine: 0.6 });
        });
      });
    }),
  );

  k.group(DWARF, () => k.part("rider", [0, 0, 0], () => soldier(k, FINE_DWARVES, FINE_GUNNER, banner)));
}

export const mortar: Finished = { ...base, build };
