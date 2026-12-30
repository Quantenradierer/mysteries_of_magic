// Berserkers (docs/art/models-3d.md, D): clansfolk bare to the waist under a wolf's pelt, an axe in each hand.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import { sheet, sweep, type V3 } from "../shapes";
import { CLANSFOLK } from "./clansfolk";
import { hair, inHead, point, tunic } from "./body";
import type { Finished } from "./finished";
import { baldric } from "./sets";
import { both, type EquipmentSet, type Race, shade, soldier, spike } from "./soldier";
import { axe } from "./war-gear";
import type { Pose } from "../rig";

const SKIN = CLANSFOLK.skin;
const PELT = 0x9b9aa2;
const FUR = 0xaba59f;
const PALE = 0xd6d2cc;
const BEARD = 0xb5521f;

const RACE: Race = {
  ...CLANSFOLK,
  trunk(k, m, dress, mounted) {
    // Skin above the belt, a kilt below it.
    tunic(k, m, dress, mounted, { drop: 0.1, flare: 1.5, trim: PELT, buckle: 0xd8a24a, torn: 0.024, paint: (_x, y) => (y > m.waist.y ? SKIN : undefined) });
    both((s) => k.add(shape.ball(0.048, 6), shade(SKIN, 1.04), { x: s * m.chest.w * 0.44, y: m.chest.y + 0.02, z: m.chest.h * 0.76, s: [1.12, 0.66, 0.36] }));
  },
};

/** Left, then right: the first axe comes down early (one is thrown before the blow), the second one lands it. */
function flurry(p: number): Pose {
  const l = curve(p, [[0, 0], [0.12, -0.75], [0.3, 1.0], [0.42, 1.0], [0.7, 0.2], [1, 0]]);
  const r = curve(p, [[0, 0], [0.34, -1.0], [0.56, 1.1], [0.7, 1.15], [1, 0]]);
  const turn = curve(p, [[0, 0], [0.12, 0.4], [0.3, -0.5], [0.56, 0.6], [0.7, 0.55], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.14, -0.1], [0.3, 0.18], [0.42, 0.06], [0.58, 0.3], [0.72, 0.26], [1, 0]]);
  return {
    body: { rx: lean, y: curve(p, [[0, 0], [0.36, 0.02], [0.45, 0.05], [0.58, 0], [1, 0]]) },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.5 },
    armL: { rx: l * 0.8 }, foreL: { rx: l * 0.35 },
    armR: { rx: r * 0.8 }, weapon: { rx: Math.max(0, r) * 0.6 },
    legL: { rx: -lean * 1.8 }, legR: { rx: lean * 1.6 },
  };
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "chop", own: { strike: flurry } },
  stance: { twist: 0, handR: [-0.62, 0.02, 0.62], handL: [0.68, -0.2, 0.58], elbowR: [-0.7, -1, -0.2], elbowL: [0.7, -1, -0.2], feet: { left: 0.05, right: -0.045 } },
  dress: (banner) => ({ tunic: banner }),
  covers: "hair",
  head(k, f) {
    inHead(k, f.m, () => {
      // A great beard.
      hair(k, [{ at: [0, -0.17, 0.062], w: 0.01, h: 0.009 }, { at: [0, -0.115, 0.066], w: 0.04, h: 0.026 }, { at: [0, -0.07, 0.05], w: 0.056, h: 0.034 }, { at: [0, -0.036, 0.034], w: 0.056, h: 0.033 }], BEARD, 8, ["open", "open"], 0.16);
      // The wolf's mask over the brow: skull, snout, ears and teeth.
      k.add(sweep([{ at: [0, 0.02, -0.084], w: 0.076, h: 0.062 }, { at: [0, 0.062, -0.036], w: 0.086, h: 0.066 }, { at: [0, 0.084, 0.028], w: 0.07, h: 0.046 }, { at: [0, 0.074, 0.074], w: 0.042, h: 0.03 }, { at: [0, 0.066, 0.118], w: 0.027, h: 0.021 }], { sides: 8, ends: ["open", 0.01] }), (_x, _y, z) => (z > 0.068 ? PALE : PELT), { facet: true });
      k.add(shape.gem(0.015), 0x3a3438, { y: 0.076, z: 0.13 });
      both((s) => {
        k.add(point([s * 0.05, 0.104, -0.01], [s * 0.064, 0.142, -0.014], [s * 0.074, 0.196, -0.024], 0.031, { flat: 0.55, full: 0.75 }), PELT, { facet: true });
        k.add(shape.gem(0.0125), 0xffc53a, { x: s * 0.043, y: 0.103, z: 0.066 });
        k.add(spike(0.0075, 0.03, 3), 0xf7f0de, { x: s * 0.022, y: 0.04, z: 0.104, rx: Math.PI });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    // The pelt down the back, its forelegs knotted on the chest; war paint across it.
    const y = m.shoulder.y;
    const back = -m.chest.h * 1.1;
    hair(k, [{ at: [0, y * 0.36, back - 0.054], w: 0.076, h: 0.012 }, { at: [0, y * 0.55, back - 0.044], w: 0.104, h: 0.022 }, { at: [0, y * 0.76, back - 0.03], w: 0.09, h: 0.024 }, { at: [0, y + 0.02, back + 0.008], w: 0.108, h: 0.026 }], FUR, 12, ["open", "open"], 0.2, 0.022);
    k.add(sweep([{ at: [-m.shoulder.x * 1.02, y + 0.01, -0.03], w: 0.04 }, { at: [0, y + 0.03, -m.chest.h * 0.9], w: 0.04 }, { at: [m.shoulder.x * 1.02, y + 0.01, -0.03], w: 0.04 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), FUR);
    baldric(k, f, f.banner);
    both((s) => {
      const line = (dy: number): V3[] => [[s * 0.03, y - 0.03 + dy, m.chest.h * 0.98], [s * m.chest.w * 0.8, y + 0.026 + dy, m.chest.h * 0.5]];
      if (s > 0) k.add(sheet([line(0.014), line(-0.014)], 0.004), PELT);
    });
  },
  weapon: (k) => k.group({ rx: 0.22, rz: 0.3 }, () => k.group({ ry: 0.75 }, () => axe(k, { side: -1, long: 0.27, s: 1.12 }))),
  left: (k) => k.group({ rx: 0.22, rz: -0.34 }, () => k.group({ ry: -0.75 }, () => axe(k, { side: 1, long: 0.23, s: 0.98 }))),
};

export const berserkers: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, RACE, SET, banner) };
