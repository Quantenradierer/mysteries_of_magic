// Shadowblades (docs/art/models-3d.md, D): dark elves in black, hooded and masked, with a curved blade in each hand.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { lathe, sweep, type V3 } from "../shapes";
import { inHead, point, tunic } from "./body";
import { DARK_ELVES } from "./dark-elves";
import type { Finished } from "./finished";
import { baldric } from "./sets";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, pauldron, type Race, shade, soldier } from "./soldier";
import { cloak, ribbon } from "./war-gear";

const BLACK = 0x46415a;
const STEEL_BLUE = 0xd9d6f2;

const RACE: Race = {
  ...DARK_ELVES,
  // Under the hood only a strip of the face shows, and the ears.
  head(k, m) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.07, 0.01], w: 0.04, h: 0.044 }, { at: [0, -0.02, 0.006], w: 0.06, h: 0.062 }, { at: [0, 0.03, 0.002], w: 0.062, h: 0.063 }], { sides: 9, ends: ["open", "open"] }), DARK_ELVES.skin);
      both((s) => {
        k.add(shape.gem(0.014), 0xff5a6e, { x: s * 0.026, y: 0.003, z: 0.063, s: [1.25, 0.72, 0.5], rz: s * 0.3, glow: true });
        k.add(point([s * 0.056, -0.004, 0.0], [s * 0.112, 0.016, -0.03], [s * 0.172, 0.058, -0.07], 0.02, { flat: 0.4, full: 0.85 }), shade(DARK_ELVES.skin, 1.04));
      });
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { drop: 0.088, flare: 1.42, trim: shade(BLACK, 1.35), buckle: GOLD, torn: 0.03 }),
};

/** A blade that curves outwards to `s`, with a small guard. */
function sabre(k: Kit, s: 1 | -1): void {
  const at = (t: number): V3 => [s * (0.1 * t * t - 0.02 * t), 0.035 + t * 0.32, 0];
  k.add(sweep([0, 0.3, 0.62, 0.84].map((t, i) => ({ at: at(t), w: [0.0165, 0.0195, 0.025, 0.02][i]!, h: 0.0065 })).concat([{ at: at(1), w: 0.002, h: 0.002 }]), { sides: 4 }), STEEL_BLUE, { facet: true, shine: 0.9 });
  k.add(shape.box(0.07, 0.014, 0.026), GOLD, { y: 0.034, shine: 0.7 });
  k.add(lathe([[0.0115, -0.05], [0.011, 0.032]], 5), DARK_LEATHER);
}

/** Two cuts that cross: the left blade first, the right one after it, low and quick. */
function cross(p: number): Pose {
  const l = curve(p, [[0, 0], [0.2, -0.5], [0.4, 0.9], [0.62, 0.75], [1, 0]]);
  const r = curve(p, [[0, 0], [0.34, -0.7], [0.55, 1], [0.7, 0.95], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.2, 0.45], [0.4, -0.55], [0.55, 0.6], [0.7, 0.55], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.2, -0.05], [0.5, 0.3], [0.68, 0.28], [1, 0]]);
  return {
    body: { rx: lean, y: -Math.abs(lean) * 0.03 },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armL: { ry: -l * 0.6, rx: l * 0.35 }, foreL: { rx: l * 0.6 },
    armR: { ry: r * 0.6, rx: r * 0.3 }, foreR: { rx: r * 0.3 }, weapon: { rx: r * 0.55 },
    legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 },
  };
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "slash", own: { strike: cross } },
  stance: { twist: 0, handR: [-0.72, -0.36, 0.5], handL: [0.72, -0.36, 0.5], elbowR: [-0.8, -0.8, -0.6], elbowL: [0.8, -0.8, -0.6], feet: { left: 0.055, right: -0.05 } },
  dress: () => ({ tunic: BLACK, sleeve: BLACK, cuff: DARK_LEATHER, legs: shade(BLACK, 0.92), boots: shade(BLACK, 0.8), belt: 0x6a5f86 }),
  covers: "helmet",
  head(k, f) {
    inHead(k, f.m, () => {
      // A hood drawn to a point, open over the eyes, and the mask in the owner's colour.
      k.add(sweep([{ at: [0, -0.03, -0.024], w: 0.071, h: 0.058 }, { at: [0, 0.03, -0.008], w: 0.076, h: 0.076 }, { at: [0, 0.07, -0.004], w: 0.06, h: 0.072 }, { at: [0, 0.112, -0.026], w: 0.03, h: 0.042 }, { at: [0, 0.142, -0.07], w: 0.004, h: 0.004 }], { sides: 9, ends: ["open", "open"] }), BLACK);
      k.add(sweep([{ at: [0, -0.124, -0.004], w: 0.1, h: 0.08 }, { at: [0, -0.082, -0.014], w: 0.066, h: 0.06 }, { at: [0, -0.02, -0.026], w: 0.0705, h: 0.057 }], { sides: 9, ends: ["open", "open"] }), shade(BLACK, 0.88));
      // Its edge catches the light.
      k.add(sweep([-2.0, -1.2, -0.4, 0.4, 1.2, 2.0].map((a) => ({ at: [Math.sin(a) * 0.066, 0.012 + Math.cos(a) * 0.058, 0.046 - Math.sin(a) ** 2 * 0.02 + Math.cos(a) * 0.018] as V3, w: 0.0075 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), 0x7a6d9c);
      k.add(sweep([{ at: [0, -0.09, 0.02], w: 0.03, h: 0.036 }, { at: [0, -0.054, 0.018], w: 0.055, h: 0.058 }, { at: [0, -0.014, 0.012], w: 0.066, h: 0.063 }], { sides: 8, ends: ["open", "open"] }), f.banner);
    });
  },
  chest(k, f) {
    const { m } = f;
    cloak(k, f, (t) => (t > 0.82 ? shade(BLACK, 0.8) : BLACK), { long: 0.7, wide: 0.8, flare: 1.3, torn: 0.06, inside: shade(BLACK, 0.75) });
    baldric(k, f, 0x7a6d9c);
    // Two throwing knives on the strap, and a dark plate with a bright rim on each shoulder.
    for (const [x, y] of [[-0.3, 0.036], [0.06, 0.0]] as const) k.group({ x: x * m.chest.w, y: m.chest.y + y, z: m.chest.h * 1.18, rz: 0.75 }, () => k.add(sweep([{ at: [0, -0.034, 0], w: 0.003 }, { at: [0, 0.006, 0], w: 0.009, h: 0.004 }, { at: [0, 0.03, 0], w: 0.0065, h: 0.005 }], { sides: 4 }), 0xc9c4e4, { facet: true, shine: 0.7 }));
    both((s) => k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.008, rz: -s * 0.35 }, () => pauldron(k, 0.044, 0.044, DARK_STEEL, GOLD)));
    // The scarf: a roll round the neck and two ends that fly behind.
    k.add(lathe([[0.05, -0.012], [0.062, 0.006], [0.046, 0.026]], 9, { ends: ["open", "open"] }), f.banner, { y: m.shoulder.y + 0.022, s: [1.15, 1, 1] });
    both((s) => ribbon(k, [[s * 0.02, m.shoulder.y + 0.026, -0.05], [s * 0.05, m.shoulder.y + 0.03, -0.12], [s * 0.085, m.shoulder.y - 0.01, -0.18], [s * 0.1, m.shoulder.y - (s > 0 ? 0.03 : 0.06), -0.25]], 0.022, f.banner));
  },
  leg(k, f, side) {
    // Two ends of the sash.
    const { waist, unit } = f.m;
    if (side > 0) ribbon(k, [[0.02, waist.y, waist.h * 1.1], [0.026, waist.y - 0.05 * unit, waist.h * 1.5], [0.034, waist.y - 0.13 * unit, waist.h * 1.55]], 0.019, f.banner);
  },
  weapon: (k) => k.group({ rx: 0.34, rz: 0.42 }, () => sabre(k, -1)),
  left: (k) => k.group({ rx: 0.34, rz: -0.42 }, () => sabre(k, 1)),
};

export const shadowblades: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, RACE, SET, banner) };
