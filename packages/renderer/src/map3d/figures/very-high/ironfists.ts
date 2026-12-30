// Very-high-detail Ironfists: stout dwarf in full plate and mail under a 60-sided riveted
// horned great helm with 16-col layered banner plume and mail aventail, multi-braid beard with gold rings,
// 40-sided layered banner pauldrons with lames and 20 rivets, scalloped back scales, 14x9 riveted thigh
// tassets, steel gauntlets with gold knuckles, and a massive rune-banded war hammer with shaft langets.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { hair, inHead, tunic } from "../body";
import { DWARVES } from "../dwarves";
import type { Finished } from "../finished";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, MAIL, type Race, shade, soldier, STEEL, WOOD } from "../soldier";
import { alongShaft } from "../war-gear";

const BEARD = 0xc4672a;
const TAU = Math.PI * 2;
const links =
  (colour: number, cell = 0.0052, round = 24): Paint =>
  (x, y, z) =>
    shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.86 : 1.06);

const RACE: Race = {
  ...DWARVES,
  cloth: { ...DWARVES.cloth, legs: 0x77818c, boots: 0x86909b },
  gear: { ...DWARVES.gear, wood: 0x7d5232 },
  fine: { sides: 48, rings: 72, relief: 0.032, sleeve: (c) => links(c) },

  head(k, m) {
    inHead(k, m, () => {
      // Rich layered copper beard with twin braids and engraved gold beard rings.
      hair(
        k,
        [
          { at: [0, -0.204, 0.07], w: 0.014, h: 0.012 },
          { at: [0, -0.15, 0.08], w: 0.052, h: 0.027 },
          { at: [0, -0.09, 0.062], w: 0.068, h: 0.037 },
          { at: [0, -0.04, 0.034], w: 0.068, h: 0.037 },
        ],
        BEARD,
        48,
        [0.008, "open"],
        0.16,
      );
      both((s) => {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.026, -0.055, 0.062], w: 0.014 },
                { at: [s * 0.032, -0.12, 0.086], w: 0.013 },
                { at: [s * 0.03, -0.185, 0.092], w: 0.008 },
              ],
              24,
            ),
            { sides: 28, ends: ["open", 0.004] },
          ),
          shade(BEARD, 1.08),
        );
        k.add(
          lathe(
            [
              [0.0145, -0.012],
              [0.016, 0],
              [0.0145, 0.012],
            ],
            32,
            { ends: ["open", "open"] },
          ),
          GOLD,
          { x: s * 0.03, y: -0.165, z: 0.092, shine: 0.8 },
        );
      });
    });
  },

  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.076, flare: 1.18, trim: DARK_STEEL, neck: 0.06, buckle: 0xe3ae3f, sides: 32 });
    const { waist, unit } = m;
    const front = waist.h * 1.13;
    for (const [w, h, x, y] of [
      [0.034, 0.006, 0, 0.015],
      [0.034, 0.006, 0, -0.015],
      [0.006, 0.03, 0.015, 0],
      [0.006, 0.03, -0.015, 0],
    ] as const) {
      k.add(shape.box(w * unit, h * unit, 0.007), GOLD, { x, y: waist.y + y, z: front, shine: 0.78 });
    }
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * TAU;
      if (Math.sin(a) > 0.8 && Math.abs(Math.cos(a)) < 0.35) continue;
      k.add(new SphereGeometry(0.0045, 14, 10), GOLD, {
        x: Math.cos(a) * waist.w * 1.09,
        y: waist.y,
        z: Math.sin(a) * waist.h * 1.09,
        shine: 0.75,
      });
    }
  },

  hand(k, m, at, from) {
    const size = 0.034 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 24, 18), STEEL, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1], shine: 0.85 });
      k.add(shape.box(0.55, 1.4, 0.35), GOLD, { x: -c * 0.25, z: -d * 0.25, ry: -wrist, shine: 0.78 });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(
          sweep(
            smooth(
              [0, 0.32, 0.66, 1].map((t): Ring => {
                const e = wrist + a + (b - a) * t;
                return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
              }),
              10,
            ),
            { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] },
          ),
          (_px, _py, pz) => (pz > 0.25 ? STEEL : DARK_STEEL),
          { shine: 0.85 },
        );
      [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => {
        finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.86, 0.25);
        k.add(new SphereGeometry(0.16, 12, 8), GOLD, { x: Math.cos(wrist + 1.3) * 0.92, y, z: Math.sin(wrist + 1.3) * 0.92, shine: 0.8 });
      });
      finger(0.55, -0.4, -2.1, 0.92, 0.25, 0.15);
    });
  },

  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): Ring => ({
      at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
      w: w * m.leg,
    });
    k.add(sweep(smooth([on(-0.15, 0.028), on(0.15, 0.031), on(0.55, 0.035, 0.003), on(0.8, 0.037)], 12), { sides: 36, ends: ["open", "open"] }), dress.boots, {
      shine: 0.8,
    });
    k.add(sweep(smooth([on(0.74, 0.04, 0.001), on(0.95, 0.042), on(1, 0.038)], 8), { sides: 36, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.8 });
    k.add(new SphereGeometry(0.026 * m.leg, 22, 16), STEEL, {
      x: knee[0],
      y: knee[1] + 0.002,
      z: knee[2] + 0.022 * m.leg,
      s: [0.95, 1, 0.6],
      shine: 0.88,
    });
    k.add(new SphereGeometry(0.006, 12, 8), GOLD, { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.038 * m.leg, shine: 0.8 });
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
      const shoe = smooth(
        [
          { at: [0, 0.023, -0.03], w: 0.022 * m.leg, h: 0.02 },
          { at: [0, 0.026, 0.004], w: 0.028 * m.leg, h: 0.024 },
          { at: [0, 0.017, 0.052], w: 0.027 * m.leg, h: 0.016 },
        ],
        20,
      );
      k.add(
        sweep(shoe, { sides: 32, ends: [0.008, 0.012], square: 2.5 }),
        (_px, _py, pz) => (Math.floor(pz * 105) % 2 ? DARK_STEEL : dress.boots),
        { shine: 0.8, crisp: true },
      );
      k.add(
        sweep(
          shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.08, h: 0.0045 })),
          { sides: 12, turn: Math.PI / 4, ends: [0.006, 0.012] },
        ),
        0x2c2520,
      );
    });
  },
};

const SET: EquipmentSet = {
  gait: finished("ironfists")!.gait,
  stance: {
    twist: -0.4,
    handR: [0.15, 0.07, 0.92],
    onShaft: [0.72, -0.6, 0.18],
    handL: [-0.5, -0.5, 0.6],
    elbowR: [-1, -0.3, -0.4],
    elbowL: [1, -0.4, 0.2],
    feet: { left: 0.045, right: -0.04 },
  },
  dress: () => ({ tunic: 0x828c97, sleeve: MAIL, cuff: STEEL, belt: DARK_LEATHER }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    inHead(k, f.m, () => {
      // Closed great helm with smooth crown, vertical & lateral reinforcing bands and rivets.
      k.add(
        lathe(
          smooth(
            [
              [0.083, -0.05],
              [0.087, 0.01],
              [0.084, 0.05],
              [0.058, 0.088],
            ].map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
            24,
          ).map(({ at, w }) => [w, at[1]] as const),
          60,
          { ends: ["open", 0.012] },
        ),
        STEEL,
        { z: -0.002, shine: 0.88 },
      );

      const half = (s: number): V3[][] =>
        [0, 0.25, 0.5, 0.75, 1].map((v) =>
          [0, 0.25, 0.5, 0.75, 1].map((u) => {
            const x = s * (0.002 + u * (0.064 + v * 0.008));
            const y = -0.066 + v * 0.068 + u * (0.016 - v * 0.016);
            const z = 0.106 + v * 0.002 - u * (0.038 + v * 0.008);
            return [x, y, z] as V3;
          }),
        );
      both((s) => {
        k.add(sheet(half(s).map((r) => (s > 0 ? r : [...r].reverse())), 0.006), shade(STEEL, 1.08), { shine: 0.9 });
        const slit = [0.007, 0.02].map((y) =>
          [
            [0.009, 0.0845],
            [0.0275, 0.0845],
            [0.052, 0.0665],
          ].map(([x, z]): V3 => [s * x!, y, z!]),
        );
        k.add(sheet(s > 0 ? slit : slit.map((r) => r.reverse()), 0), 0x1c1614);
        for (const [x, y] of [
          [0.024, -0.02],
          [0.024, -0.038],
          [0.044, -0.029],
        ] as const) {
          k.add(shape.box(0.014, 0.007, 0.003), 0x2a2220, { x: s * x, y, z: 0.1095 - x * 0.6, ry: s * 0.55 });
        }
        for (const ry of [-0.048, -0.028, -0.008]) {
          k.add(new SphereGeometry(0.0038, 12, 8), GOLD, { x: s * 0.068, y: ry, z: 0.066, shine: 0.8 });
        }
        // Fluted golden dwarven horns with ringed collars.
        const horn = sweep(
          smooth(
            [
              { at: [s * 0.078, 0.03, 0], w: 0.023 },
              { at: [s * 0.114, 0.048, 0.004], w: 0.017 },
              { at: [s * 0.128, 0.098, 0.012], w: 0.002 },
            ],
            28,
          ),
          { sides: 32, ends: ["open", 0.001], side: [0, 0, 1] },
        );
        const hp = horn.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < 28; i++) {
          const kRing = i % 3 === 1 ? 0.94 : 1.05;
          for (let j = 0; j < 32; j++) {
            const idx = i * 32 + j;
            hp.setY(idx, hp.getY(idx) + (kRing - 1) * 0.02);
          }
        }
        horn.computeVertexNormals();
        k.add(horn, GOLD, { shine: 0.78 });
        k.add(
          lathe(
            [
              [0.025, -0.006],
              [0.027, 0],
              [0.025, 0.006],
            ],
            32,
          ),
          DARK_STEEL,
          { x: s * 0.084, y: 0.033, rz: -s * 1.15, shine: 0.7 },
        );
      });

      // Gold brow band + vertical crown crossbands with rivets.
      k.add(
        lathe(
          [
            [0.089, 0.022],
            [0.092, 0.03],
            [0.087, 0.044],
          ],
          60,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { z: -0.002, shine: 0.8 },
      );
      for (let i = 0; i < 32; i++) {
        const a = ((i + 0.5) / 32) * TAU;
        k.add(new SphereGeometry(0.004, 12, 8), shade(GOLD, 1.15), {
          x: Math.cos(a) * 0.093,
          y: 0.031,
          z: Math.sin(a) * 0.093 - 0.002,
          shine: 0.85,
        });
      }
      // Side steel cross-band proud of the crown.
      k.add(
        sweep(
          smooth(
            [
              { at: [-0.088, 0.04, -0.002], w: 0.009, h: 0.006 },
              { at: [-0.064, 0.088, -0.002], w: 0.009, h: 0.006 },
              { at: [0, 0.104, -0.002], w: 0.01, h: 0.006 },
              { at: [0.064, 0.088, -0.002], w: 0.009, h: 0.006 },
              { at: [0.088, 0.04, -0.002], w: 0.009, h: 0.006 },
            ],
            18,
          ),
          { sides: 16, ends: ["open", "open"], side: [0, 0, 1] },
        ),
        DARK_STEEL,
        { shine: 0.85 },
      );

      // Textured layered banner horsehair plume crest in gold channel.
      const row = (r: number, x: number): V3[] =>
        Array.from({ length: 16 }, (_, i) => 0.45 + (i / 15) * 2.1).map((a) => [x, 0.012 + Math.sin(a) * r, -0.002 + Math.cos(a) * r]);
      k.add(
        sheet([row(0.082, 0.018), row(0.094, 0.014), row(0.104, 0.01), row(0.114, 0.005), row(0.124, 0)], 0),
        (_x, y, z) => shade(f.banner, Math.sin(z * 140 + y * 50) > 0 ? 1.08 : 0.88),
        { crisp: true },
      );
      k.add(
        sheet([row(0.124, 0), row(0.114, -0.005), row(0.104, -0.01), row(0.094, -0.014), row(0.082, -0.018)], 0),
        (_x, y, z) => shade(f.banner, Math.sin(z * 140 + y * 50) > 0 ? 1.08 : 0.88),
        { crisp: true },
      );
      k.add(sweep(row(0.088, 0).map((at) => ({ at, w: 0.013, h: 0.009 })), { sides: 18, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    });
  },
  chest(k, f) {
    const { m } = f;
    const { chest, waist, shoulder, unit } = m;
    const low = waist.y + 0.012 * unit;
    const over = (y: number, by: number, front = 0): Ring => {
      const t = Math.min(1, (y - waist.y) / (chest.y - waist.y));
      return {
        at: [0, y, front],
        w: (waist.w + (chest.w - waist.w) * t) * by,
        h: (waist.h + (chest.h - waist.h) * t) * (by + 0.05),
      };
    };
    k.group({ ry: f.trunk }, () => {
      k.add(
        sweep(
          smooth(
            [
              over(low, 1.15),
              over(low + (chest.y - low) * 0.38, 1.09, 0.002),
              over(chest.y + 0.004, 1.1, 0.005),
              { at: [0, shoulder.y + 0.012 * unit, 0.002], w: chest.w * 1.02, h: chest.h * 0.99 },
              { at: [0, shoulder.y + 0.034 * unit, 0], w: 0.064 * unit, h: 0.06 * unit },
            ],
            16,
          ),
          { sides: 56, ends: ["open", "open"], square: 2.3 },
        ),
        (_x, y) => (y > shoulder.y + 0.014 * unit ? DARK_STEEL : y < low + (chest.y - low) * 0.25 ? shade(STEEL, 0.84) : STEEL),
        { shine: 0.9, crisp: true },
      );
      k.add(
        lathe(
          [
            [1.02, -0.004],
            [1.04, 0],
            [1.02, 0.004],
          ],
          52,
          { square: 2.3, ends: ["open", "open"] },
        ),
        GOLD,
        { y: low + 0.006, s: [waist.w * 1.16, 1, waist.h * 1.21], shine: 0.78 },
      );
      k.add(
        plate(
          [
            [0, -0.026],
            [0.018, 0],
            [0, 0.026],
            [-0.018, 0],
          ],
          0.007,
          0.002,
        ),
        GOLD,
        { y: chest.y + 0.008, z: chest.h * 1.14, shine: 0.8 },
      );
      k.add(
        lathe(
          [
            [0.064 * unit, -0.005],
            [0.067 * unit, 0],
            [0.064 * unit, 0.005],
          ],
          48,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { y: shoulder.y + 0.015 * unit, shine: 0.8 },
      );
      k.add(
        plate(
          [
            [-0.03, -0.03],
            [0.03, -0.03],
            [0.014, -0.006],
            [0.016, 0.008],
            [0.044, 0.024],
            [-0.036, 0.024],
            [-0.014, 0.004],
            [-0.014, -0.006],
          ],
          0.008,
          0.002,
        ),
        GOLD,
        { y: chest.y + 0.006, z: -chest.h * 1.2, ry: Math.PI, shine: 0.75 },
      );
      both((s) =>
        k.add(shape.box(0.022, 0.03, 0.012), DARK_LEATHER, {
          x: s * chest.w * 0.56,
          y: shoulder.y - 0.005,
          z: -chest.h * 0.85,
          rz: s * 0.25,
        }),
      );
    });

    // Multi-layered shoulder pauldrons in owner's colour with lower articulated lames, rivets and spikes.
    both((s) =>
      k.group({ x: s * shoulder.x * 1.06, y: shoulder.y + 0.012, rz: -s * 0.4 }, () => {
        k.add(
          sweep(
            [
              { at: [0, -0.042, 0], w: 0.088, h: 0.092 },
              { at: [0, -0.026, 0], w: 0.084, h: 0.088 },
            ],
            { sides: 40, ends: ["open", "open"] },
          ),
          (_x, y) => (y < -0.037 ? GOLD : STEEL),
          { shine: 0.88, crisp: true },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.028, 0], w: 0.085, h: 0.09 },
                { at: [0, -0.012, 0], w: 0.085, h: 0.09 },
                { at: [0, 0.026, 0], w: 0.066, h: 0.07 },
                { at: [0, 0.052, 0], w: 0.026, h: 0.028 },
              ],
              22,
            ),
            { sides: 40, ends: ["open", 0.006] },
          ),
          (_x, y) => (y < -0.012 ? STEEL : f.banner),
          { crisp: true, shine: 0.5 },
        );
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * TAU;
          k.add(new SphereGeometry(0.0046, 12, 8), GOLD, { x: Math.cos(a) * 0.085, y: -0.016, z: Math.sin(a) * 0.09, shine: 0.82 });
        }
        k.add(shape.cone(0.019, 0.052, 24), STEEL, { y: 0.066, shine: 0.88 });
      }),
    );
  },
  leg(k, f, side) {
    const { waist: w, unit: u } = f.m;
    // Three overlapping rows of scalloped dwarven scales behind.
    k.soft(
      (_x, y) => Math.min(1, Math.max(0, (w.y - y) / 0.09)) * 0.8,
      () => {
        for (const [t0, t1, c] of [
          [0.58, 1, DARK_STEEL],
          [0.28, 0.68, shade(STEEL, 0.88)],
          [0, 0.4, STEEL],
        ] as const) {
          const row = (t: number, out: number): V3[] =>
            Array.from({ length: 16 }, (_, i) => 0.02 + (i / 15) * 0.98).map((a, i) => [
              side * w.w * a * (1.06 + t * 0.34),
              w.y - 0.006 - t * 0.088 * u - (t === t1 && i % 2 ? 0.012 : 0),
              -w.h * Math.sqrt(1 - a * a * 0.86) * (1.18 + t * 0.42) - out,
            ]);
          const rows = [row(t0, 0.008), row((t0 + t1) / 2, 0.011), row(t1, 0.014)];
          k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), c, { shine: 0.85 });
        }
      },
    );
    // Articulated thigh tassets with clean horizontal gold trim + prominent banner tabard.
    k.soft(
      (_x, y) => Math.min(1, Math.max(0, (w.y - y) / 0.09)) * 0.8,
      () => {
        const row = (t: number, w0: number, w1: number, out: number): V3[] =>
          Array.from({ length: 9 }, (_, i) => w0 + (i / 8) * (w1 - w0)).map((a) => [
            side * w.w * a * (1.05 + t * 0.4),
            w.y - 0.006 - t * 0.088 * u,
            w.h * Math.sqrt(1 - Math.min(0.96, a * a * 0.86)) * (1.18 + t * 0.46) + out,
          ]);
        const piece = (w0: number, w1: number, out: number, long: number, c: Paint, shine: number): void => {
          const rows = Array.from({ length: 14 }, (_, i) => row((i / 13) * long, w0, w1, out)).reverse();
          k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.004), c, { shine, crisp: true });
        };
        piece(
          0.26,
          1.02,
          0.012,
          1,
          (_x, y) => (y < w.y - 0.006 - 0.85 * 0.088 * u ? GOLD : Math.floor((w.y - y) * 95) % 2 ? shade(STEEL, 0.88) : STEEL),
          0.84,
        );
        piece(0, 0.28, 0.016, 1.15, (_x, y) => (y < w.y - 0.006 - 0.85 * 1.15 * 0.088 * u ? GOLD : f.banner), 0.15);
      },
    );
  },
  weapon(k, f) {
    alongShaft(k, f, () => {
      k.add(
        lathe(
          [
            [0.0155, -0.24],
            [0.0145, 0.24],
          ],
          36,
        ),
        WOOD,
      );
      k.add(
        lathe(
          Array.from({ length: 14 }, (_, i) => [i % 2 ? 0.018 : 0.015, -0.04 + i * 0.0065] as const),
          28,
          { ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      both((s) => k.add(shape.box(0.006, 0.13, 0.01), DARK_STEEL, { x: s * 0.015, y: 0.17, shine: 0.75 }));
      k.add(
        lathe(
          [
            [0.02, -0.26],
            [0.02, -0.23],
          ],
          32,
        ),
        DARK_STEEL,
        { shine: 0.72 },
      );
      k.add(shape.cone(0.018, 0.04, 20), GOLD, { y: -0.28, rx: Math.PI, shine: 0.78 });
      k.group({ y: 0.26, ry: 0.5 }, () => {
        const block = (z0: number, z1: number, w: number, c: number, shine: number): void =>
          void k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0, z0], w: w * 0.88 },
                  { at: [0, 0, z0 + 0.012], w },
                  { at: [0, 0, z1 - 0.012], w },
                  { at: [0, 0, z1], w: w * 0.88 },
                ],
                12,
              ),
              { sides: 16, turn: Math.PI / 16, square: 6, ends: [0, 0] },
            ),
            c,
            { facet: true, shine },
          );
        block(-0.125, 0.125, 0.062, STEEL, 0.88);
        both((s) =>
          k.add(
            sweep(
              [
                { at: [0, 0, s * 0.07 - 0.013], w: 0.067 },
                { at: [0, 0, s * 0.07 + 0.013], w: 0.067 },
              ],
              { sides: 16, turn: Math.PI / 16, square: 6, ends: [0, 0] },
            ),
            GOLD,
            { facet: true, shine: 0.78 },
          ),
        );
        both((s) => {
          k.add(
            plate(
              [
                [-0.032, 0],
                [0, -0.032],
                [0.032, 0],
                [0, 0.032],
              ],
              0.006,
              0.002,
            ),
            GOLD,
            { x: s * 0.063, ry: (s * Math.PI) / 2, shine: 0.78 },
          );
          k.add(new SphereGeometry(0.0085, 16, 12), f.banner, { x: s * 0.067, shine: 0.88 });
          for (const [sx, sy] of [
            [-0.018, -0.018],
            [0.018, -0.018],
            [-0.018, 0.018],
            [0.018, 0.018],
          ] as const) {
            k.add(shape.cone(0.009, 0.016, 12), STEEL, { x: sx, y: sy, z: s * 0.128, rx: (s * Math.PI) / 2, shine: 0.88 });
          }
        });
        k.add(shape.cone(0.022, 0.076, 20), DARK_STEEL, { y: 0.09, shine: 0.85 });
      });
    });
  },
};

export const ironfists: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, RACE, SET, banner) };
