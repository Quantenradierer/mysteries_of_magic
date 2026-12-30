// Starwardens (docs/art/models-3d.md, D): slim knights in bright silver, wings on the helmet, on tall white horses.
import { type Kit, shape } from "../kit";
import { plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, tallHelm } from "./body";
import type { Finished } from "./finished";
import { HIGH_ELVES } from "./high-elves";
import { horse, SADDLE } from "./horse";
import { CAVALRY } from "./sets";
import { breastplate } from "./sets-arms";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";
import { cape } from "./special-archery";
import { blanket, chestStrap, onNeck, saddle } from "./special-riding";
import { feather } from "./special-wings";

const SILVER = 0xd3deea;
const ELF: Race = { ...HIGH_ELVES, cloth: { legs: SILVER, boots: 0xb9c7d5, belt: 0xefd88e }, gear: { ...HIGH_ELVES.gear, steel: SILVER, mail: 0xb9c7d5 } };

const SET: EquipmentSet = {
  ...CAVALRY,
  stance: { ...CAVALRY.stance, handR: [-0.5, -0.5, 0.36] },
  dress: () => ({ tunic: 0xe9eef4, sleeve: STEEL, cuff: STEEL }),
  head(k, f) {
    tallHelm(k, f, { high: 0.19, back: 0.05, sides: 9 });
    inHead(k, f.m, () => both((s) => {
      for (const [i, long] of [0.2, 0.155, 0.11].entries()) k.add(feather([s * 0.072, 0.02 - i * 0.014, 0.012 - i * 0.016], [s * (0.36 + i * 0.12), 1 - i * 0.26, -0.55 - i * 0.2], long, 0.021, [1, 0, 0.35]), i === 1 ? 0xffffff : SILVER, { shine: 0.35 });
      k.add(shape.rock(0.017), GOLD, { x: s * 0.076, y: 0.016, z: 0.012, s: [0.6, 1, 1], shine: 0.8 });
    }));
  },
  chest(k, f) {
    breastplate(k, f);
    k.add(plate([[0, -0.036], [0.017, 0.004], [0, 0.03], [-0.017, 0.004]], 0.008), GOLD, { y: f.m.chest.y + 0.012, z: f.m.chest.h * 1.2, rx: -0.1, shine: 0.7 });
    cape(k, f, f.banner, { drop: 0.21, back: 0.2, wide: 0.14, trim: 0xe6ecf2, collar: false, calm: 0.06 });
  },
  weapon(k: Kit, f) {
    // A long slender lance with a leaf of silver, a gold guard and a forked streamer.
    k.group({ rx: 0.1, rz: 0.05 }, () => {
      k.add(sweep([{ at: [0, -0.22, 0], w: 0.013 }, { at: [0, 0.5, 0], w: 0.0095 }], { sides: 6, ends: [0.01, "open"] }), 0xf2ead2);
      k.add(sweep([{ at: [0, 0.03, 0], w: 0.034 }, { at: [0, 0.05, 0], w: 0.026 }, { at: [0, 0.1, 0], w: 0.012 }], { sides: 7, ends: [0, "open"] }), GOLD, { shine: 0.8 });
      k.add(sweep([{ at: [0, 0.49, 0], w: 0.011 }, { at: [0, 0.55, 0], w: 0.031, h: 0.012 }, { at: [0, 0.7, 0], w: 0.002 }], { sides: 4, ends: ["open", 0.002] }), 0xe9f1f9, { facet: true, shine: 0.95 });
      k.group({ ry: -0.8 }, () => { for (const [y, long] of [[0.47, 0.25], [0.41, 0.19]] as const) k.add(sheet([[[0.004, y, -0.01], [0.016, y - 0.012, -long * 0.5], [-0.014, y - 0.02, -long]], [[0.004, y - 0.056, -0.01], [0.016, y - 0.05, -long * 0.5], [-0.014, y - 0.024, -long]]], 0), f.banner); });
    });
  },
};

export const starwardens: Finished = {
  gait: SET.gait,
  build(k, banner) {
    horse(k, {
      coat: 0xf6f4ef, mane: 0xf3dfa4, socks: 0xf6f3ec, girth: 0.9, fine: true,
      face(k) {
        // A silver mask with a gold leaf lying on the brow (standing up it looked like a unicorn's horn), and overlapping leaves of silver down the neck.
        const row = (z: number, w: number, y: number): V3[] => [[-w, y - 0.022, z], [0, y, z], [w, y - 0.022, z]];
        k.add(sheet([row(-0.026, 0.034, 0.063), row(0.03, 0.044, 0.067), row(0.115, 0.024, 0.046)].reverse(), 0), SILVER, { shine: 0.75, facet: true });
        k.add(plate([[0, -0.045], [0.02, 0], [0, 0.03], [-0.02, 0]], 0.007), GOLD, { y: 0.07, z: 0.034, rx: -1.45, shine: 0.8 });
        onNeck(k, () => both((s) => {
          for (const [y, z] of [[0.6, 0.29], [0.54, 0.262], [0.48, 0.234]] as const) k.add(feather([s * 0.038, y + 0.03, z + 0.01], [s * 0.35, -1, -0.12], 0.1, 0.03, [s, 0.3, 0.3]), SILVER, { shine: 0.6 });
        }));
      },
      tack(k) {
        blanket(k, { y: 0.355, z: -0.05, half: 0.103, high: 0.122, drop: 0.1, long: 0.27, colour: banner, trim: 0xe6ecf2, points: true });
        saddle(k, 0.476, -0.02, shade(SILVER, 0.92), 0.95);
        chestStrap(k, { y: 0.375, z: 0.11, w: 0.094, h: 0.128, colour: SILVER });
        // Leaves of silver over the chest.
        for (const a of [-1.15, -0.4, 0.4, 1.15]) k.add(feather([Math.sin(a) * 0.09, 0.365, 0.11 + Math.cos(a) * 0.125], [Math.sin(a) * 0.4, -1, Math.cos(a) * 0.1], 0.1, 0.03, [Math.sin(a), 0, Math.cos(a)]), SILVER, { shine: 0.6 });
      },
    });
    soldier(k, ELF, SET, banner, { ...SADDLE, y: 0.485, z: -0.02 });
  },
};
