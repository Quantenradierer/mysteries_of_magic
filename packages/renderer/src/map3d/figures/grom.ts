// Grom, the chaos warrior (docs/art/models-3d.md, F): a hulk in red armour that bristles with spikes, a horned helm with
// burning eyes, a wide stance, a claw of a gauntlet and a sword that is all flame.
import { type Kit, type Paint, shape } from "../kit";
import { envelope, TAU } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, point } from "./body";
import { CREST } from "./hero-form";
import { cuirass, cuisse, flowing, gauntlet, greave, measures, openHand, pauldron, tabard } from "./heroes-17";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";

const RED = 0xb93226;
const DARK = 0x5a3436;
const SPIKE = 0xe2d6bd;
const EMBER = 0xffc040;

const spike = (k: Kit, at: V3, rz: number, rx: number, long: number, r = 0.0135): void => void k.add(lathe([[r * 1.25, -0.006], [r, 0.006], [r * 0.55, long * 0.55], [0.001, long]], 7, { ends: ["open", 0.001] }), (_x, y) => (y < 0.006 ? GOLD : SPIKE), { x: at[0], y: at[1], z: at[2], rz, rx, shine: 0.5, crisp: true });

const CHAOS: Race = {
  m: measures({ unit: 1.28, legs: 0.98, trunk: 1.02, wide: 1.36, waist: 1.12, deep: 1.3, head: 0.88, arms: 1.14, arm: 1.34, leg: 1.26, lean: 0.025 }),
  skin: 0x9a4a38,
  cloth: { legs: DARK, boots: RED, belt: DARK },
  gear: { steel: RED },
  head(k, m) {
    inHead(k, m, () => {
      // A beast of a helm: a snout with teeth, eyes that burn, four horns.
      k.add(sweep([{ at: [0, -0.1, -0.01], w: 0.07, h: 0.062 }, { at: [0, -0.05, -0.004], w: 0.07, h: 0.068 }, { at: [0, 0.02, -0.004], w: 0.077, h: 0.076 }, { at: [0, 0.062, -0.01], w: 0.062, h: 0.066 }, { at: [0, 0.088, -0.014], w: 0.028, h: 0.034 }], { sides: 13, ends: [0, 0.006] }), RED, { shine: 0.85 });
      k.add(sweep([{ at: [0, -0.012, 0.052], w: 0.036, h: 0.03 }, { at: [0, -0.034, 0.088], w: 0.026, h: 0.026 }, { at: [0, -0.052, 0.108], w: 0.013, h: 0.015 }], { sides: 8, ends: ["open", 0.004], square: 2.6 }), shade(RED, 0.88), { shine: 0.85 });
      k.add(sweep([{ at: [0, 0.092, -0.02], w: 0.007, h: 0.018 }, { at: [0, 0.062, 0.048], w: 0.0085, h: 0.015 }, { at: [0, 0.016, 0.078], w: 0.008, h: 0.012 }, { at: [0, -0.03, 0.111], w: 0.003, h: 0.005 }], { sides: 5, ends: [0.002, 0.002] }), GOLD, { shine: 0.8 });
      both((s) => {
        k.add(shape.rock(0.0165, 1), 0x2a1614, { x: s * 0.037, y: -0.002, z: 0.061, s: [1.25, 0.72, 0.6], rz: s * 0.4 });
        k.add(sweep([{ at: [s * 0.022, -0.0055, 0.0755], w: 0.003 }, { at: [s * 0.038, -0.0005, 0.0715], w: 0.0065 }, { at: [s * 0.055, 0.009, 0.0585], w: 0.0015 }], { sides: 5, side: [0, 1, 0] }), EMBER, { glow: true });
        for (let i = 0; i < 3; i++) k.add(shape.cone(0.007, 0.024 + (i === 0 ? 0.012 : 0), 5), SPIKE, { x: s * (0.017 + i * 0.008), y: -0.066 + i * 0.006, z: 0.096 - i * 0.015, rx: Math.PI });
        // The great horns sweep out and up, the small ones forward.
        k.add(sweep([{ at: [s * 0.058, 0.044, -0.01], w: 0.024 }, { at: [s * 0.108, 0.058, -0.016], w: 0.022 }, { at: [s * 0.152, 0.098, -0.012], w: 0.0165 }, { at: [s * 0.162, 0.152, 0.004], w: 0.01 }, { at: [s * 0.142, 0.2, 0.022], w: 0.0015 }], { sides: 8, ends: ["open", 0.001], side: [0, 0, 1] }), (x, y) => (y > 0.14 ? shade(SPIKE, 1.06) : Math.abs(x) < 0.085 ? GOLD : shade(SPIKE, 0.82)), { crisp: true, shine: 0.3 });
        k.add(point([s * 0.034, 0.066, 0.044], [s * 0.042, 0.1, 0.066], [s * 0.036, 0.14, 0.066], 0.0115, { sides: 6, side: [1, 0, 0] }), SPIKE);
        k.add(point([s * 0.064, -0.05, 0.024], [s * 0.088, -0.074, 0.044], [s * 0.086, -0.108, 0.07], 0.0115, { sides: 5 }), SPIKE);
      });
    });
  },
  trunk(k, m) {
    cuirass(k, m, { plate: RED, lames: 3, flare: 1.36, ridge: 0.16, belt: DARK, gorget: 1.15 });
    // A maw of gold on the belly.
    k.group({ y: m.chest.y - 0.02, z: m.chest.h * 1.24 + (m.lean ?? 0) }, () => {
      k.add(plate([[-0.06, 0.03], [-0.03, 0.012], [0, 0.02], [0.03, 0.012], [0.06, 0.03], [0.042, -0.026], [0, -0.05], [-0.042, -0.026]], 0.012, 0.003), DARK, { shine: 0.4 });
      for (const [x, y, d] of [[-0.036, 0.018, -1], [-0.013, 0.015, -1], [0.013, 0.015, -1], [0.036, 0.018, -1], [-0.024, -0.032, 1], [0, -0.042, 1], [0.024, -0.032, 1]] as const) k.add(shape.cone(0.0095, 0.032, 5), GOLD, { x, y: y + d * 0.01, z: 0.008, rx: d < 0 ? Math.PI : 0, shine: 0.8 });
    });
  },
  hand(k, m, at, from) {
    if (at[0] < 0) return gauntlet(k, m, at, from, RED, GOLD, 1.12);
    // The other hand is an iron claw.
    gauntlet(k, { ...m, arm: m.arm * 1.02 }, at, from, RED, GOLD, 1.12);
    openHand(k, 0.027 * m.unit, [at[0] + 0.004, at[1] + 0.012, at[2] + 0.014], [(at[0] - from[0]) * 3, 0.35, 0.85], DARK, { claw: 1.2, thumb: -1 });
  },
  foot: (k, m, ankle, knee) => greave(k, m, ankle, knee, RED, GOLD, { toe: 1.4, spike: 0.026 }),
};

/** A tongue of fire along `at`, wide in its middle. */
const tongue = (k: Kit, at: readonly V3[], w: number, colour: Paint, flat = 0.5): void => void k.add(sweep(at.map((p, i) => ({ at: p, w: i === at.length - 1 ? 0.001 : w * (0.75 + Math.sin(((i + 0.4) / at.length) * Math.PI) * 0.45), h: i === at.length - 1 ? 0.001 : w * flat * (0.75 + Math.sin(((i + 0.4) / at.length) * Math.PI) * 0.45) })), { sides: 6, ends: [0.004, "open"] }), colour, { glow: true });

// The flames of the blade are the `spark`: they flare up before the shot, and sink when it has left.
// He stamps, swaying from foot to foot; the rag behind him is `x1`, and the one before him
// (`x2`) swings clear of his knee.
const GAIT = flowing({ walk: "march", strike: "slash", shoot: "cast" }, {
  walk: (k, at) => ({ body: { rx: 0.06 * k, rz: Math.sin(at * 1.5 * TAU) * 0.06 * k }, armL: { rz: 0.12 * k }, x2: { rx: -0.22 * k } }),
  strike: (p) => ({ x2: { rx: -0.42 * envelope(p, 1, 0.45) } }),
  shoot: (p) => ({ x2: { rx: -0.42 * envelope(p, 1, 0.4) } }),
  idle: (p) => ({ spark: { s: 1 + envelope(p, 1, 0.4) * (0.22 + Math.sin(p * 3 * TAU) * 0.08) }, armL: { rx: -envelope(p, 1, 0.4) * 0.5 } }),
});
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.12, handR: [-0.7, -0.36, 0.46], handL: [0.72, -0.46, 0.4], elbowR: [-0.9, -0.5, -0.5], elbowL: [1, -0.2, -0.6], feet: { left: 0.075, right: -0.03 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    both((s) => {
      pauldron(k, f, s, { plate: RED, size: 1.32, lames: 3, out: 0.26, up: 0.012 });
      const [x, y] = [s * m.shoulder.x * 1.06, m.shoulder.y + 0.03];
      spike(k, [x - s * 0.018, y + 0.034, 0], -s * 0.12, 0, 0.135, 0.018);
      spike(k, [x + s * 0.034, y + 0.022, 0.0], -s * 0.72, 0, 0.115, 0.016);
      spike(k, [x + s * 0.062, y - 0.02, 0.0], -s * 1.3, 0, 0.08, 0.0135);
      spike(k, [x + s * 0.01, y + 0.01, 0.048], -s * 0.3, 0.8, 0.07, 0.0125);
      spike(k, [x + s * 0.01, y + 0.01, -0.048], -s * 0.3, -0.8, 0.09, 0.0135);
    });
    // Spikes down the back.
    for (let i = 0; i < 4; i++) spike(k, [0, m.shoulder.y + 0.02 - i * 0.05, -m.chest.h * (1.0 + (i === 1 || i === 2 ? 0.05 : 0))], 0, -1.25 - i * 0.12, 0.1 - i * 0.014, 0.015);
    // Rags of the owner's colour before and behind, and hanging from the belt at both sides.
    k.part("x2", [0, m.waist.y, m.waist.h], () => tabard(k, m, banner, { wide: 0.06, long: 0.18, out: 1.85, point: -0.045 }));
    k.part("x1", [0, m.waist.y, -m.waist.h], () => {
      tabard(k, m, banner, { wide: 0.1, long: 0.17, out: 2, way: -1, point: -0.04 });
      for (const o of CREST.claw) k.add(plate(o, 0.1), GOLD, { y: m.waist.y - 0.09, z: -m.waist.h * 1.75 - 0.017, rx: 0.3, s: 0.045, shine: 0.6 });
    });
    both((s) => k.add(sheet([[[s * m.waist.w * 1.62, m.waist.y - 0.135, 0.046], [s * m.waist.w * 1.68, m.waist.y - 0.165, 0], [s * m.waist.w * 1.62, m.waist.y - 0.13, -0.046]], [[s * m.waist.w * 1.36, m.waist.y - 0.06, 0.042], [s * m.waist.w * 1.42, m.waist.y - 0.06, 0], [s * m.waist.w * 1.36, m.waist.y - 0.06, -0.042]], [[s * m.waist.w * 1.1, m.waist.y - 0.004, 0.036], [s * m.waist.w * 1.14, m.waist.y - 0.004, 0], [s * m.waist.w * 1.1, m.waist.y - 0.004, -0.036]]], 0.006), shade(banner, 0.86)));
    k.add(lathe([[0.034, -0.006], [0.03, 0.01], [0.008, 0.02]], 8, { ends: ["open", 0.002] }), GOLD, { y: m.waist.y, z: m.waist.h * 1.1, rx: Math.PI / 2, shine: 0.8 });
  },
  leg: (k, f, s) => cuisse(k, f, s, RED),
  weapon(k) {
    k.group({ rx: 0.24, rz: 0.3 }, () => {
      // A black jagged blade inside its fire.
      const side: [number, number][] = [[0.022, 0.05], [0.03, 0.12], [0.02, 0.14], [0.033, 0.22], [0.022, 0.24], [0.028, 0.32]];
      k.add(plate([...side, [0, 0.42], ...side.map(([x, y]) => [-x, y] as [number, number]).reverse()], 0.016, 0.005), 0x6a2a20, { shine: 0.7 });
      k.add(sweep([{ at: [-0.09, 0.09, 0], w: 0.002 }, { at: [-0.072, 0.052, 0], w: 0.013 }, { at: [0, 0.042, 0], w: 0.017 }, { at: [0.072, 0.052, 0], w: 0.013 }, { at: [0.09, 0.09, 0], w: 0.002 }], { sides: 6, side: [0, 0, 1] }), GOLD, { shine: 0.8 });
      k.add(lathe([[0.0125, -0.055], [0.014, -0.02], [0.0125, 0.034]], 7), DARK);
      spike(k, [0, -0.054, 0], Math.PI, 0, 0.05, 0.015);
      k.part("spark", [0, 0.16, 0], () => {
        const hot: Paint = (_x, y) => (y < 0.16 ? 0xfff0a0 : y < 0.28 ? 0xffc83c : 0xff9a28);
        const outer: Paint = (_x, y) => (y < 0.12 ? 0xffb030 : y < 0.27 ? 0xff7a1e : 0xf04a18);
        for (const z of [0.012, -0.012]) tongue(k, [[0, 0.07, z], [0.006, 0.15, z], [-0.006, 0.24, z], [0.004, 0.33, z], [0, 0.41, z * 0.5]], 0.0135, hot, 0.35);
        both((s) => {
          tongue(k, [[s * 0.022, 0.06, 0], [s * 0.042, 0.11, 0], [s * 0.034, 0.17, 0], [s * 0.058, 0.232, 0]], 0.0145, outer);
          tongue(k, [[s * 0.024, 0.16, 0], [s * 0.042, 0.22, 0.004], [s * 0.026, 0.29, 0], [s * 0.05, 0.372, 0]], 0.0155, outer);
          tongue(k, [[s * 0.018, 0.28, 0], [s * 0.028, 0.34, -0.004], [s * 0.008, 0.41, 0], [s * 0.024, 0.476, 0]], 0.0145, outer);
        });
        tongue(k, [[0, 0.33, 0], [-0.004, 0.41, 0], [0.012, 0.47, 0], [0, 0.545, 0]], 0.016, outer);
      });
    });
  },
};

export const grom = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, CHAOS, KIT, banner) };
