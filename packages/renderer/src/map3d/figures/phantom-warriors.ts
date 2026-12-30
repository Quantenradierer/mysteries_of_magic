// The Phantom Warriors (docs/art/models-3d.md, E): dead soldiers of blue light with sword and shield, plumes and rags
// streaming behind them, fading away towards the ground.
import { type Kit, shape } from "../kit";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { boot, tunic } from "./body";
import type { Finished } from "./finished";
import { HUMAN } from "./human";
import { SWORDSMEN, onHead } from "./sets";
import { both, type EquipmentSet, fist, type Race, soldier } from "./soldier";
import { blend, flow } from "./sorcery";

const LIGHT = 0xc6dffc;
const BLUE = 0x86b4f2;
const MIDDLE = 0x5b8be0;
const DARK = 0x2f56a8;

const PHANTOM: Race = {
  ...HUMAN,
  skin: BLUE,
  cloth: { legs: MIDDLE, boots: DARK, belt: DARK },
  gear: { steel: LIGHT, darkSteel: BLUE, mail: BLUE, blade: 0x9cc8ff, gold: LIGHT, leather: DARK, darkLeather: DARK, wood: DARK, cream: LIGHT, shine: 0.5 },
  head(k, m) {
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      // Under the helmet there is only darkness and two lights.
      k.add(sweep([{ at: [0, -0.07, 0.01], w: 0.036 }, { at: [0, -0.02, 0.002], w: 0.06 }, { at: [0, 0.03, 0], w: 0.063 }], { sides: 8, ends: [0.01, 0.01] }), 0x1d3570, { solid: 0.95 });
      both((s) => k.add(shape.gem(0.017), 0xffffff, { x: s * 0.027, y: -0.002, z: 0.06, s: [1.1, 0.9, 0.7], glow: true }));
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { trim: LIGHT, buckle: LIGHT, torn: 0.03, drop: 0.115 }),
  hand: (k, m, at) => fist(k, BLUE, 0.029 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted, BLUE),
};

const ARMS: EquipmentSet = {
  ...SWORDSMEN,
  head(k, f) {
    onHead(k, f, () => {
      // An open helm with cheek pieces, and a crest that streams away like smoke.
      k.add(lathe([[0.073, 0.004], [0.079, 0.02], [0.07, 0.066], [0.034, 0.1]], 9, { ends: ["open", 0.01] }), LIGHT, { z: -0.004, solid: 0.9, shine: 0.7 });
      k.add(sweep([{ at: [0, -0.095, -0.03], w: 0.066, h: 0.04 }, { at: [0, 0.012, -0.014], w: 0.075, h: 0.062 }], { sides: 8, ends: ["open", "open"] }), BLUE);
      both((s) => k.add(sheet(s > 0 ? [[[0.074, 0.01, 0.022], [0.052, 0.01, 0.058]], [[0.062, -0.075, 0.026], [0.034, -0.07, 0.062]]] : [[[-0.052, 0.01, 0.058], [-0.074, 0.01, 0.022]], [[-0.034, -0.07, 0.062], [-0.062, -0.075, 0.026]]], 0.006), LIGHT, { solid: 0.9 }));
      k.add(sweep(flow([[0, 0.09, 0.062, 0.006, 0.012], [0, 0.128, 0.03, 0.013, 0.034], [0, 0.145, -0.03, 0.017, 0.044], [0, 0.118, -0.1, 0.015, 0.042], [0, 0.066, -0.155, 0.01, 0.03], [0, 0.04, -0.215, 0.005, 0.016], [0, 0.052, -0.265, 0.001, 0.002]], 10), { sides: 6, ends: [0.004, 0.001] }), (_x, y, z) => blend(LIGHT, BLUE, -z * 3.2 + (0.1 - y) * 3));
    });
  },
  chest(k, f) {
    SWORDSMEN.chest?.(k, f);
    // A cloak in tatters, thinner towards its ends.
    const { m } = f;
    const cloak = (t: number): V3[] => [-1, -0.5, 0, 0.5, 1].map((a, i) => [a * (0.085 + t * 0.075), m.shoulder.y + 0.022 - t * (i % 2 ? 0.24 : 0.31), -0.062 - t * (0.085 + (i % 2) * 0.03) + a * a * 0.03]);
    const rows = [0, 0.25, 0.5, 0.75, 1].map(cloak);
    k.add(sheet(rows, 0.005), (_x, y) => blend(LIGHT, MIDDLE, (m.shoulder.y - y) / 0.16), { solid: 0.5 });
  },
};

export const phantomWarriors: Finished = {
  gait: { walk: "march", strike: "slash" },
  build: (k: Kit) => soldier(k, PHANTOM, ARMS, MIDDLE),
  plain: true,
  ghost: (_x, y) => 0.22 + y * 1.3,
};
