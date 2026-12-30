// The Mortar (docs/art/models-3d.md, D): a brass barrel before an upright boiler with a chimney, on four wheels, and
// the dwarf who fires it. The barrel recoils, the muzzle flashes and the chimney smokes only while it moves or shoots.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE, poseOf } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { DWARVES } from "./dwarves";
import { DARK_OAK, HALF, IRON, jolt, line, OAK, puff, rolled, shaken, spoked, turnsOf } from "./machines";
import { ENGINEERS } from "./sets-arms";
import { both, CREAM, type EquipmentSet, GOLD, shade, soldier } from "./soldier";

const BRASS = 0xe0a848;
const COPPER = 0xc87848;
const [FRONT, REAR] = [0.15, 0.125];
const [CART, BARREL, FLASH, SMOKE, STEAM] = ["x16", "x1", "x2", "x3", "x4"] as const;
/** How the barrel points, and the middle of its breech. */
const UP = 0.2;
const BREECH: V3 = [0, 0.4, -0.02];
const DWARF = { x: 0.37, z: -0.2, s: 0.86 };

/** The dwarf by the common motions of a man on foot; the cart does not move with him. */
const crew = (motion: Parameters<typeof poseOf>[1]): Pose => {
  const { body, ...rest } = poseOf({ walk: "march", strike: "chop", shoot: "cast" }, motion);
  return body ? { ...rest, rider: body } : rest;
};
const roll = (z: number): Pose => ({ wheel: { rx: z / FRONT }, wheelB: { rx: z / REAR } });
/** Smoke that comes out of the chimney, grows, and goes back unseen. */
const smoke = (out: number): Pose => ({ [SMOKE]: { y: out * 0.18, z: -out * 0.05, s: 1 + out * 2.8 } });

const shoot = (p: number): Pose => {
  const back = curve(p, [[LOOSE, 0], [LOOSE + 0.07, -0.085], [LOOSE + 0.13, -0.085], [0.92, 0], [1, 0]]);
  const slide = curve(p, [[LOOSE, 0], [LOOSE + 0.05, -0.085], [LOOSE + 0.12, -0.085], [0.8, 0], [1, 0]]);
  const flash = curve(p, [[LOOSE - 0.02, 0], [LOOSE + 0.025, 1], [LOOSE + 0.08, 0.8], [LOOSE + 0.16, 0], [1, 0]]);
  const steam = curve(p, [[LOOSE, 0], [LOOSE + 0.12, 1], [LOOSE + 0.2, 1], [0.85, 0], [1, 0]]);
  return {
    ...crew({ shoot: p }),
    [CART]: { z: back, rx: curve(p, [[LOOSE, 0], [LOOSE + 0.07, -0.1], [LOOSE + 0.18, 0.025], [0.75, 0], [1, 0]]) },
    ...roll(back),
    [BARREL]: { z: slide * Math.cos(UP), y: slide * Math.sin(UP) },
    [FLASH]: { z: flash * 0.4, y: flash * 0.4 * Math.tan(UP), s: 1 + flash * 1.9 },
    [STEAM]: { z: steam * 0.44, y: steam * 0.15, s: 1 + steam * 1.5 },
    ...smoke(curve(p, [[LOOSE - 0.05, 0], [LOOSE + 0.12, 1], [0.8, 0.9], [1, 0]])),
  };
};

export const MORTAR: Gait = {
  walk: "haul",
  strike: "chop",
  shoot: "cast",
  own: {
    shoot,
    walk: (at, cells) => {
      const e = envelope(at, cells, 0.3);
      return { ...crew({ walk: { at, cells } }), wheel: { rx: rolled(at, cells, turnsOf(FRONT)) }, wheelB: { rx: rolled(at, cells, turnsOf(REAR)) }, [CART]: jolt(at, cells), ...smoke(e * (0.75 + 0.25 * Math.sin(at * 11))) };
    },
    strike: (p) => {
      const z = curve(p, [[0, 0], [0.3, -0.06], [0.55, 0.08], [0.7, 0.06], [1, 0]]);
      return { ...crew({ strike: p }), [CART]: { z, rx: curve(p, [[0, 0], [0.3, 0.03], [0.56, -0.05], [1, 0]]) }, ...roll(z), ...smoke(curve(p, [[0, 0], [0.5, 1], [1, 0]])) };
    },
    hit: (p) => ({ ...crew({ hit: p }), [CART]: shaken(p), ...roll(shaken(p).z!) }),
    idle: (p) => ({ ...crew({ idle: p }), ...smoke(curve(p, [[0, 0], [0.35, 1], [0.6, 0.8], [1, 0]])), [CART]: { y: Math.sin(p * 60) * 0.002 * envelope(p, 1, 0.3) } }),
  },
};

/** An engineer with a burning linstock in place of the hammer. */
const GUNNER: EquipmentSet = {
  ...ENGINEERS,
  weapon(k) {
    k.add(sweep([{ at: [0, -0.2, 0], w: 0.013 }, { at: [0, 0.29, 0], w: 0.012 }], { sides: 5 }), OAK);
    k.add(lathe([[0.012, 0.25], [0.027, 0.28], [0.03, 0.31]], 6), IRON, { shine: 0.5 });
    k.part("spark", [0, 0.33, 0], () => k.add(shape.rock(0.035), 0xff9a2a, { y: 0.335, s: [1, 1.35, 1], glow: true }).add(shape.gem(0.024), 0xfff0a0, { y: 0.345, z: 0.018, glow: true }));
  },
};

export function mortar(k: Kit, banner: number): void {
  k.group({ x: -0.06 }, () => k.part(CART, [0, 0, 0], () => {
    for (const [name, z, r] of [["wheel", 0.17, FRONT], ["wheelB", -0.29, REAR]] as const) {
      line(k, [-0.2, r, z], [0.2, r, z], 0.018, IRON);
      k.part(name, [0, r, z], () => both((s) => k.group({ x: s * 0.215, y: r, z }, () => spoked(k, r, s, { wide: 0.024, spokes: 4, thick: 0.24, tyre: IRON, hub: BRASS }))));
    }
    // The carriage: two cheeks that rise to the barrel, with a panel in the owner's colour.
    both((s) => {
      k.add(sweep([{ at: [s * 0.15, 0.21, -0.45], w: 0.024, h: 0.045 }, { at: [s * 0.15, 0.22, -0.1], w: 0.024, h: 0.055 }, { at: [s * 0.15, 0.27, 0.05], w: 0.024, h: 0.105 }, { at: [s * 0.15, 0.27, 0.2], w: 0.024, h: 0.105 }, { at: [s * 0.15, 0.22, 0.31], w: 0.024, h: 0.045 }], { sides: 4, turn: Math.PI / 4, square: 20 }), 0xb0743f, { facet: true });
      k.add(sheet([[[s * 0.177, 0.205, 0.045], [s * 0.177, 0.345, 0.055]], [[s * 0.177, 0.205, 0.215], [s * 0.177, 0.345, 0.205]]], 0), banner);
      for (const [y, z] of [[0.2, 0.03], [0.2, 0.23], [0.35, 0.04], [0.35, 0.22]] as const) k.add(shape.gem(0.017), GOLD, { x: s * 0.178, y, z, shine: 0.6 });
    });
    k.add(shape.box(0.29, 0.05, 0.5), DARK_OAK, { y: 0.2, z: -0.18 });
    // The barrel, slid back by its own shot. It is thick, and flares at the muzzle.
    k.part(BARREL, BREECH, () => k.group({ x: BREECH[0], y: BREECH[1], z: BREECH[2], rx: HALF - UP }, () => {
      k.add(lathe([[0.06, -0.2], [0.115, -0.17], [0.122, -0.04], [0.112, 0.1], [0.095, 0.34], [0.09, 0.44], [0.118, 0.49], [0.122, 0.53], [0.075, 0.535]], 14, { ends: [0.02, "open"] }), BRASS, { shine: 0.75 });
      k.add(lathe([[0.08, 0.535], [0.074, 0.46], [0.07, 0.29]], 14, { ends: ["open", 0] }), 0x2a211c);
      // Bands that lie close on the tapering barrel, and what the shot blows out: at rest it lies unseen behind the bore.
      for (const [y, r] of [[-0.1, 0.12], [0.06, 0.115], [0.26, 0.1]] as const) k.add(lathe([[r - 0.001, y - 0.022], [r + 0.015, y - 0.016], [r + 0.013, y + 0.016], [r - 0.003, y + 0.022]], 14, { ends: ["open", "open"] }), y > 0.2 ? banner : COPPER, { shine: y > 0.2 ? 0.2 : 0.6 });
      k.part(FLASH, [0, 0.18, 0], () => {
        // A burst: a long bright tongue, and a star of shorter ones round it.
        const dart = (to: V3, w: number, root: number, tip: number): void => void k.add(sweep([{ at: [0, 0.165, 0], w: w * 0.6 }, { at: [to[0] * 0.4, 0.165 + (to[1] - 0.165) * 0.4, to[2] * 0.4], w }, { at: to, w: 0.001 }], { sides: 6, ends: [0.01, "open"] }), (x, y, z) => (Math.hypot(x, y - 0.165, z) > 0.045 ? tip : root), { glow: true });
        dart([0, 0.28, 0], 0.03, 0xfff6c8, 0xffc23a);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const far = i % 2 ? 0.075 : 0.09; dart([Math.sin(a) * far, i % 2 ? 0.235 : 0.2, Math.cos(a) * far], 0.021, 0xffe070, i % 2 ? 0xff8a1e : 0xffa52a); }
      });
      k.part(STEAM, [0, 0.14, 0], () => { for (const [x, y, z, r, c] of [[0.02, 0.15, 0.01, 0.036, 0xf0ede6], [-0.03, 0.135, 0.02, 0.031, 0xe0dcd3], [0.0, 0.125, -0.038, 0.03, 0xd8d3ca], [0.04, 0.105, -0.015, 0.025, 0xcdc8bf], [-0.028, 0.095, -0.02, 0.028, 0xd0cbc3]] as const) puff(k, r, c, { x, y, z }); });
    }));
    // The boiler stands behind it: copper with iron bands, a fire door, a gauge and the chimney.
    k.group({ z: -0.33 }, () => {
      k.add(lathe([[0.13, 0.21], [0.145, 0.24], [0.145, 0.5], [0.12, 0.575], [0.06, 0.61]], 14, { ends: [0, 0.01] }), COPPER, { shine: 0.55 });
      for (const y of [0.26, 0.48]) k.add(lathe([[0.147, y - 0.018], [0.155, y - 0.012], [0.155, y + 0.012], [0.147, y + 0.018]], 14, { ends: ["open", "open"] }), IRON, { shine: 0.5 });
      k.add(lathe([[0.056, 0.58], [0.05, 0.82], [0.078, 0.85], [0.084, 0.9], [0.06, 0.905]], 10, { ends: ["open", "open"] }), 0x707a86, { shine: 0.4 });
      k.add(lathe([[0.06, 0.7], [0.066, 0.71], [0.066, 0.735], [0.06, 0.745]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.6 });
      k.part(SMOKE, [0, 0.8, 0], () => { puff(k, 0.033, 0xf0ede6, { y: 0.8 }); puff(k, 0.026, 0xd9d5cd, { y: 0.782, x: 0.009 }); });
      k.add(shape.box(0.11, 0.1, 0.03), IRON, { y: 0.34, z: -0.147, shine: 0.4 });
      for (const y of [0.315, 0.34, 0.365]) k.add(shape.box(0.082, 0.013, 0.01), 0xff9a30, { y, z: -0.165, glow: true });
      both((s) => {
        k.add(lathe([[0.034, 0], [0.034, 0.014]], 9), GOLD, { x: s * 0.13, y: 0.4, z: 0.03, rz: -s * HALF, shine: 0.6 });
        k.add(lathe([[0.026, 0.01], [0.026, 0.018]], 8), CREAM, { x: s * 0.13, y: 0.4, z: 0.03, rz: -s * HALF });
        // Pipes from the boiler to the breech.
        k.add(sweep([{ at: [s * 0.09, 0.53, 0.08], w: 0.018 }, { at: [s * 0.1, 0.56, 0.17], w: 0.018 }, { at: [s * 0.09, 0.49, 0.26], w: 0.018 }, { at: [s * 0.08, 0.42, 0.28], w: 0.018 }], { sides: 6 }), shade(BRASS, 0.92), { shine: 0.6 });
      });
    });
  }));
  k.group(DWARF, () => k.part("rider", [0, 0, 0], () => soldier(k, DWARVES, GUNNER, banner)));
}
