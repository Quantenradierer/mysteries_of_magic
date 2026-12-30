// High-detail Cavalry set (docs/art/high-detail.md): Human horse with highMenFine(2) rider on SADDLE.
import { SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { highMenFine } from "../figures/human-fine";
import { HUMAN } from "../figures/human";
import { HUMAN_HORSE, horse, SADDLE } from "../figures/horse";
import { CAVALRY, onHead } from "../figures/sets";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, MAIL, shade, soldier, STEEL, WOOD } from "../figures/soldier";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { fineHorse } from "./fine-horse";
import { highMenHorseLook } from "./horse-human";

export const limit = 12000;

const TAU = Math.PI * 2;
const links = (colour: number, cell = 0.0058, round = 24): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.86 : 1.06);

const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(
    profile.map(([w, y]) => ({ at: [0, y, 0], w })),
    n,
  ).map(({ at, w }) => [w, at[1]] as const);

export const set: EquipmentSet = {
  ...CAVALRY,

  head(k, f) {
    onHead(k, f, () => {
      const n = 20;
      // Domed steel helm bowl with gold brow crown, studs, cruciform bands, nasal bar and mail aventail.
      k.add(
        lathe(soft([[0.0735, 0.012], [0.0755, 0.026], [0.074, 0.042], [0.066, 0.064], [0.052, 0.083], [0.03, 0.098]], 8), n, { ends: ["open", 0.008] }),
        STEEL,
        { z: -0.003, shine: 0.9 },
      );
      k.add(
        lathe(soft([[0.075, 0.003], [0.082, 0.007], [0.0835, 0.015], [0.082, 0.023], [0.076, 0.028]], 6), n, { ends: ["open", "open"] }),
        GOLD,
        { z: -0.003, shine: 0.8 },
      );
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * TAU;
        k.add(new SphereGeometry(0.0042, 5, 3), shade(GOLD, 1.12), {
          x: Math.cos(a) * 0.084,
          y: 0.015,
          z: Math.sin(a) * 0.084 - 0.003,
          shine: 0.85,
        });
      }
      // Raised steel crown bands with rivets.
      const crown = [
        [0.0765, 0.026],
        [0.0752, 0.042],
        [0.0672, 0.0655],
        [0.053, 0.085],
        [0.0295, 0.1],
      ] as const;
      const over = (raise: number, w: number, high: number, turn: number): void => {
        const half = crown.map(([r, y]): V3 => [0, y + raise * (y - 0.026) * 12, r + raise]);
        const line = [...half, [0, 0.1075 + raise, 0] as V3, ...half.map(([, y, z]): V3 => [0, y, -z]).reverse()];
        k.add(sweep(smooth(line.map((at) => ({ at, w, h: high })), 17), { sides: 5, turn: Math.PI / 4, ends: ["open", "open"] }), shade(STEEL, 0.85), {
          ry: turn,
          z: -0.003,
          shine: 0.9,
        });
      };
      over(0.002, 0.008, 0.007, 0);
      over(0, 0.008, 0.0045, Math.PI / 2);
      for (const turn of [0, 1, 2, 3]) {
        for (const [r, y] of crown.slice(1, 4)) {
          k.group({ ry: (turn * Math.PI) / 2, z: -0.003 }, () =>
            k.add(shape.gem(0.0035), shade(STEEL, 1.2), { y: y + 0.004, z: r + (turn % 2 ? 0.004 : 0.008), shine: 0.9 }),
          );
        }
      }
      // Sculpted steel nasal guard.
      k.add(
        sweep(
          [
            { at: [0, 0.026, 0.079], w: 0.012, h: 0.005 },
            { at: [0, 0.004, 0.0815], w: 0.007, h: 0.005 },
            { at: [0, -0.026, 0.0835], w: 0.0095, h: 0.005 },
            { at: [0, -0.039, 0.083], w: 0.006, h: 0.004 },
          ],
          { sides: 6, ends: ["open", 0.002] },
        ),
        STEEL,
        { shine: 0.85 },
      );
      // Mail coif / aventail falling in scalloped points over the collar.
      const mailRings = smooth(
        [
          { at: [0, -0.104, -0.012], w: 0.08, h: 0.066 },
          { at: [0, -0.05, -0.022], w: 0.066, h: 0.052 },
          { at: [0, 0.012, -0.012], w: 0.073, h: 0.063 },
        ],
        11,
      ).map((g, i, all): Ring => (i === 0 || i === all.length - 1 ? g : { ...g, w: g.w * (1 + (i % 2 ? 0.02 : -0.02)), h: g.h! * (1 + (i % 2 ? 0.02 : -0.02)) }));
      const mail = sweep(mailRings, { sides: n, ends: ["open", "open"] });
      const mp = mail.getAttribute("position");
      for (let i = 0; i < n; i++) mp.setY(i, mp.getY(i) + Math.cos((i / n) * TAU * 10) * 0.008);
      k.add(mail, links(MAIL), { shine: 0.4, crisp: true });
    });
  },

  chest(k, f) {
    const { m } = f;
    // Articulated 3-lame steel pauldrons with gold rim and rivets.
    both((s) =>
      k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008, rz: -s * 0.35 }, () => {
        const lame = (y: number, r: number, h: number, last: boolean): void =>
          void k.add(
            sweep([{ at: [0, y, 0], w: r * 1.03 }, { at: [0, y + 0.004, 0], w: r * 1.05 }, { at: [0, y + h, 0], w: r * 0.93 }], {
              sides: 12,
              ends: ["open", "open"],
            }),
            (_x, py) => (last && py < y + 0.0025 ? GOLD : last ? shade(STEEL, 0.94) : STEEL),
            { shine: 0.85, crisp: true },
          );
        lame(-0.027, 0.05, 0.019, true);
        lame(-0.012, 0.0475, 0.019, false);
        k.add(
          sweep([{ at: [0, 0.003, 0], w: 0.0455 }, { at: [0, 0.007, 0], w: 0.0465 }, { at: [0, 0.022, 0], w: 0.04 }, { at: [0, 0.031, 0], w: 0.033 }, { at: [0, 0.038, 0], w: 0.024 }], {
            sides: 12,
            ends: ["open", 0.006],
          }),
          STEEL,
          { shine: 0.9 },
        );
        k.add(shape.gem(0.0065), GOLD, { y: 0.046, shine: 0.8 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          k.add(shape.gem(0.0032), GOLD, { x: Math.cos(a) * 0.0515, y: -0.017, z: Math.sin(a) * 0.0515, shine: 0.8 });
        }
      }),
    );
    // Knight's breastplate medallion & leather baldric strap across the tunic.
    const z = m.chest.h * 1.06;
    k.add(plate([[0, -0.032], [0.022, 0], [0, 0.032], [-0.022, 0]], 0.01, 0.003), GOLD, { y: m.chest.y, z, shine: 0.75 });
    k.add(shape.gem(0.009), shade(f.banner, 1.3), { y: m.chest.y, z: z + 0.005, s: [0.8, 1.2, 0.6], shine: 0.9 });
  },

  weapon(k, f) {
    k.group({ rx: 0.1 }, () => {
      // Tapered wooden lance shaft with leather-bound grip and iron butt ferrule.
      k.add(
        sweep(
          [
            { at: [0, -0.22, 0], w: 0.0115 },
            { at: [0, -0.18, 0], w: 0.0145 },
            { at: [0, -0.04, 0], w: 0.0155 },
            { at: [0, 0.04, 0], w: 0.0145 },
            { at: [0, 0.28, 0], w: 0.012 },
            { at: [0, 0.52, 0], w: 0.0095 },
          ],
          { sides: 8, ends: [0.004, "open"] },
        ),
        (_x, y) => (y < -0.195 ? DARK_STEEL : y > -0.05 && y < 0.03 ? DARK_LEATHER : WOOD),
        { crisp: true },
      );
      // Conical steel vamplate hand guard with gold rim and riveted collar.
      k.add(
        lathe(
          [
            [0.041, 0.024],
            [0.042, 0.028],
            [0.036, 0.035],
            [0.022, 0.054],
            [0.0135, 0.072],
          ],
          12,
          { ends: [0, "open"] },
        ),
        (_x, y) => (y < 0.03 ? GOLD : DARK_STEEL),
        { shine: 0.78, crisp: true },
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.add(shape.gem(0.003), GOLD, { x: Math.cos(a) * 0.034, y: 0.038, z: Math.sin(a) * 0.034, shine: 0.8 });
      }
      // Faceted diamond-sectioned lance head with socket ring.
      k.group({ y: 0.512 }, () => {
        k.add(lathe([[0.016, -0.004], [0.017, 0.006], [0.014, 0.026]], 8, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.65 });
        k.add(
          sweep(
            [
              { at: [0, 0.018, 0], w: 0.012, h: 0.01 },
              { at: [0, 0.052, 0], w: 0.036, h: 0.012 },
              { at: [0, 0.1, 0], w: 0.022, h: 0.008 },
              { at: [0, 0.155, 0], w: 0.0025, h: 0.0025 },
            ],
            { sides: 4, ends: ["open", 0.002] },
          ),
          STEEL,
          { facet: true, shine: 0.92 },
        );
      });
      // Flowing double-sided swallow-tail pennon with gold trim border.
      const at = (t: number, v: number): V3 => {
        const wave = Math.sin(t * 7.2) * 0.022;
        return [longPt(t) * 0.72 + wave * 0.7, 0.5 - 0.118 * v - longPt(t) * 0.1, -0.008 - longPt(t) * 0.68 + wave];
      };
      const longPt = (t: number): number => 0.24 * t;
      const row = (end: number, v0: number, v1: number): V3[] =>
        Array.from({ length: 6 }, (_, i) => {
          const t = i / 5;
          return at(t * end, v0 + (v1 - v0) * t);
        });
      k.add(
        sheet([row(1, 0, 0.14), row(0.7, 0.5, 0.5), row(1, 1, 0.86)], 0.0025),
        (_x, y, z) => (y > 0.488 - Math.hypot(0, z) * 0.1 || y < 0.398 - Math.hypot(0, z) * 0.1 ? GOLD : shade(f.banner, 1.3)),
        { crisp: true },
      );
      for (const y of [0.496, 0.445, 0.392]) {
        k.add(lathe([[0.013, y - 0.004], [0.013, y + 0.004]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.7 });
      }
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(CAVALRY.gait);
  horse(k, HUMAN_HORSE(banner));
  soldier(k, HUMAN, CAVALRY, banner, SADDLE);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  fineHorse(k, { ...highMenHorseLook(banner), stirrupY: 0.305 });
  soldier(k, highMenFine(2), set, banner, SADDLE);
  return k.build();
};
