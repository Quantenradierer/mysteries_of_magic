// Dark elves (docs/art/models-3d.md, A): slim, violet-grey, white hair, long ears laid back, black metal with violet light on it.
import { type Kit, shape } from "../kit";
import { lathe, sweep, type V3 } from "../shapes";
import { boot, brow, eye, hair, inHead, neck, point, rosy, skull, tallHelm, tunic } from "./body";
import { curve, LOOSE } from "../motion";
import type { Gait, Pose } from "../rig";
import { CAVALRY, SPEARMEN, SWORDSMEN } from "./sets";
import { HALBERDIERS, onShaft } from "./sets-arms";
import { both, cap, DARK_STEEL, fist, type Race, shade, STEEL } from "./soldier";

const SKIN = 0x9284b4;
const HAIR = 0xf0eef6;
const BLACK = 0x55536b;
const SILVER = 0xc9b8ea;

const VIOLET = 0xc46bff;
const PALE = 0xe3b4ff;

/**
 * Every dark elf is a mage: the weapon goes up while the violet stone at its tip flares, and is thrown forward to point at
 * the enemy as the light leaves it. The shield stays before the body; a rider does it from the saddle.
 */
const cast = (mounted: boolean, tilt: number) => (p: number): Pose => {
  const at = (up: number, on: number): number => curve(p, [[0, 0], [LOOSE * 0.62, up], [LOOSE * 0.84, up], [LOOSE + 0.05, on], [0.66, on * 0.95], [1, 0]]);
  const [arm, turn, lean] = [at(-1.45, -0.75), at(-0.3, 0.4), at(-0.14, mounted ? 0.12 : 0.18)];
  const upper: Pose = {
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armR: { rx: arm },
    weapon: { rx: at(-0.25, tilt) - arm - lean },
    armL: { rx: at(-0.25, 0.05), ry: -turn * 0.4 },
    spark: { s: curve(p, [[0, 1], [LOOSE * 0.3, 1.6], [LOOSE * 0.84, 6], [LOOSE, 5], [LOOSE + 0.05, 0.2], [0.72, 0.2], [1, 1]]) },
  };
  // The horse gathers itself a little.
  if (mounted) return { ...upper, rider: { rx: lean }, neck: { rx: at(-0.12, 0.08) } };
  return { ...upper, body: { rx: lean }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
};
const casting = (gait: Gait, tilt: number): Gait => ({ ...gait, shoot: "cast", own: { shoot: cast(gait.walk === "ride", tilt) } });
/** A violet stone at `y` on the weapon, that flares into a star of `rays` crossed crystals. */
function stone(k: Kit, y: number, rays = 3): void {
  const long: readonly V3[] = [[0.5, 1.45, 0.5], [1.45, 0.5, 0.5], [0.5, 0.5, 1.45]];
  k.part("spark", [0, y, 0], () => long.slice(0, rays).forEach((s, i) => k.add(shape.gem(0.0165), i === 0 && rays > 1 ? PALE : VIOLET, { y, s, glow: true })));
}

export const DARK_ELVES: Race = {
  m: {
    unit: 1.02,
    hip: { x: 0.04, y: 0.231 },
    thigh: 0.099,
    shin: 0.094,
    shoulder: { x: 0.088, y: 0.4 },
    upper: 0.09,
    fore: 0.09,
    head: { y: 0.503, z: 0.012, r: 0.063 },
    chest: { y: 0.358, w: 0.08, h: 0.056 },
    waist: { y: 0.28, w: 0.057, h: 0.045 },
    arm: 0.84,
    leg: 0.86,
  },
  skin: SKIN,
  cloth: { legs: 0x55506a, boots: 0x4c465c, belt: 0x4a4158 },
  gear: { steel: BLACK, darkSteel: 0x44415a, mail: 0x6a6782, blade: 0x8f8bb0, gold: SILVER, leather: 0x544a68, darkLeather: 0x3e384e, wood: 0x5c4a62, cream: 0xb9a6e0, hair: HAIR, shine: 1.15 },

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 7 : 10;
      skull(k, rosy(SKIN), n, 0.85);
      if (covered !== "helmet") neck(k, SKIN, 0.028);
      k.add(shape.cone(0.011, 0.038, 4), shade(SKIN, 1.05), { y: -0.014, z: 0.067, rx: -0.3 });
      both((s) => {
        eye(k, s, [0.027, 0.001, 0.058], 0xffe9a8, undefined, covered === "helmet");
        k.add(shape.box(0.007, 0.016, 0.008), 0x2a1838, { x: s * 0.027, y: 0.001, z: 0.064 });
        if (covered !== "helmet") brow(k, s, HAIR, 0.34);
        k.add(point([s * 0.056, -0.014, -0.002], [s * 0.106, 0.012, -0.036], [s * 0.168, 0.064, -0.084], 0.02, { flat: 0.4, full: 0.85 }), shade(SKIN, 1.04));
      });
      // Hair to the shoulders; drawn back from the brow.
      // A cap or hood that hides the hair wraps it up; from a helmet it falls over the mail.
      if (covered === "hair") return;
      const under = covered === "helmet";
      const top = under ? [{ at: [0, 0.008, -0.018] as const, w: 0.077, h: 0.056 }] : [{ at: [0, 0.034, -0.012] as const, w: 0.073, h: 0.068 }, { at: [0, 0.066, -0.002] as const, w: 0.06, h: 0.062 }, { at: [0, 0.086, -0.004] as const, w: 0.026, h: 0.03 }];
      hair(k, [{ at: [0, -0.18, -0.054], w: 0.036, h: 0.014 }, { at: [0, -0.11, -0.05], w: under ? 0.078 : 0.062, h: under ? 0.04 : 0.026 }, { at: [0, -0.03, under ? -0.034 : -0.028], w: under ? 0.078 : 0.068, h: under ? 0.052 : 0.047 }, ...top], HAIR, under ? 6 : 10, [0.012, under ? "open" : 0.004]);
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { drop: 0.12, flare: 1.55, trim: 0x4a4460, buckle: SILVER, torn: 0.028 }),
  hand: (k, m, at) => fist(k, SKIN, 0.027 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted),

  own: {
    // A black circlet with a spike at each temple.
    spearmen: {
      gait: casting(SPEARMEN.gait, 1.05),
      weapon: (k, f) => { SPEARMEN.weapon!(k, f); stone(k, 0.545); },
      covers: "none",
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.074, 0.02], [0.075, 0.042]], 10, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.005, s: [1.09, 1, 1.12], shine: 0.9 });
          k.add(point([0, 0.008, 0.074], [0, 0.036, 0.08], [0, 0.07, 0.074], 0.015, { flat: 0.4, side: [1, 0, 0], full: 1 }), DARK_STEEL, { shine: 0.9 });
        });
      },
    },
    swordsmen: {
      gait: casting(SWORDSMEN.gait, 0.95),
      weapon: (k, f) => { SWORDSMEN.weapon!(k, f); k.group({ rx: 0.3, rz: 0.1 }, () => stone(k, 0.33)); },
      head(k, f) {
        tallHelm(k, f, { high: 0.13, back: 0.05 });
        inHead(k, f.m, () => both((s) => k.add(point([s * 0.05, 0.05, -0.01], [s * 0.076, 0.105, -0.03], [s * 0.084, 0.19, -0.075], 0.02, { flat: 0.4, side: [0, 0, 1], full: 0.9 }), DARK_STEEL, { shine: 0.9 })));
      },
    },
    halberdiers: { gait: casting(HALBERDIERS.gait, 0.9), weapon: (k, f) => { HALBERDIERS.weapon!(k, f); onShaft(k, f, () => stone(k, 0.455)); } },
    cavalry: {
      gait: casting(CAVALRY.gait, 1.15),
      weapon: (k, f) => { CAVALRY.weapon!(k, f); k.group({ rx: 0.1 }, () => stone(k, 0.522, 1)); },
      // Plainer shoulder pieces than the common ones: horse and rider are at their limit.
      chest: (k, { m }) => both((s) => k.add(cap(0.046, 0.04, 5), STEEL, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.008, rz: -s * 0.35, shine: 0.85 })),
    },
  },
};
