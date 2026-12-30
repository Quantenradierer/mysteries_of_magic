// Centaurs (docs/art/models-3d.md, D): the body of a horse, the upper half of a beastborn, and a bow.
import { type Kit, shape } from "../kit";
import { add, curve } from "../motion";
import type { Pose } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { BEASTBORN } from "./beastborn";
import { belt, mantle, NONE } from "./body";
import type { Finished } from "./finished";
import { BOWMEN } from "./sets";
import { both, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier } from "./soldier";
import { chestStrap } from "./special-riding";
import { hairTail, rear, steed } from "./steed";

const COAT = 0xa06a42;
const MANE = 0x6b4632;
const HIDE = BEASTBORN.skin;
const SEAT = { y: 0.425, z: 0.135, spread: 0.03 };

/** A beastborn from the hips up: what would be his legs are stumps inside the horse's chest. */
const RACE: Race = {
  ...BEASTBORN,
  m: { ...BEASTBORN.m, thigh: 0.02, shin: 0.02, leg: 0.5, hip: { x: 0.02, y: 0.22 } },
  cloth: { legs: COAT, boots: COAT, belt: LEATHER },
  head: (k, m, covered) => void k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => BEASTBORN.head(k, m, covered)),
  trunk(k, m) {
    const { waist, chest, shoulder, unit, lean = 0 } = m;
    // Bare hide, growing out of the horse's coat.
    k.add(sweep([{ at: [0, waist.y - 0.13, -0.03], w: waist.w * 1.12, h: waist.h * 1.6 }, { at: [0, waist.y - 0.06, -0.008], w: waist.w * 1.1, h: waist.h * 1.36 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.045 * unit, h: 0.042 * unit }], { sides: 11, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < waist.y - 0.04 ? COAT : HIDE), { crisp: true });
    both((s) => k.add(shape.ball(0.046, 7), shade(HIDE, 1.08), { x: s * chest.w * 0.42, y: chest.y + 0.012, z: chest.h * 0.8 + lean, s: [1.05, 0.68, 0.36] }));
    belt(k, m, LEATHER, 11, GOLD);
    mantle(k, m, MANE, { drop: 0.03, wide: 1.2, up: 0.075, sides: 14 });
    // The mane goes on down the back in tufts.
    for (const [y, z, h] of [[shoulder.y + 0.03, -chest.h * 0.72, 0.1], [chest.y + 0.02, -chest.h * 0.92, 0.1], [chest.y - 0.04, -chest.h * 0.86, 0.085]] as const) k.add(shape.cone(0.034, h, 5), MANE, { y, z: z + lean, rx: -2.5, s: [1.2, 1, 0.6] });
  },
  foot: NONE,
};

const SET: EquipmentSet = {
  ...BOWMEN,
  covers: "none",
  head: NONE,
  // A leather guard on the bow arm.
  dress: () => ({ belt: LEATHER }),
};

/** The hooves strike; the bow is held out of the way. */
const kick = (p: number): Pose => add(rear(p, 0.55), { rider: { rx: curve(p, [[0, 0], [0.36, 0.22], [0.58, 0.16], [1, 0]]) }, chest: { ry: curve(p, [[0, 0], [0.36, 0.35], [0.7, 0.2], [1, 0]]) } });

function build(k: Kit, banner: number): void {
  steed(k, { coat: (_x, y) => (y < 0.3 ? shade(COAT, 0.86) : COAT), shanks: 0xe2cda8, hoof: 0x51423a, girth: 1.08 });
  hairTail(k, MANE);
  chestStrap(k, { y: 0.35, z: 0.12, w: 0.104, h: 0.122, colour: LEATHER });
  // A blanket in the owner's colour over the back, with a fringe, and a strap that holds it.
  const across = [-1, -0.95, -0.8, -0.45, 0, 0.45, 0.8, 0.95, 1];
  const at = (z: number, a: number, wide: number): V3 => {
    const t = Math.abs(a);
    return t > 0.8 ? [Math.sign(a) * wide, 0.36 - (t - 0.8) * (t > 0.95 ? 0.42 : 0.3), z] : [Math.sin((a / 0.8) * 1.57) * wide, 0.36 + Math.cos((a / 0.8) * 1.57) * 0.126, z];
  };
  const rows = [[-0.19, 0.122], [-0.12, 0.126], [-0.05, 0.12], [0.03, 0.118]].map(([z, w]) => [...across].reverse().map((a) => at(z!, a, w!)));
  k.add(sheet(rows, 0), (_x, y) => (y < 0.31 ? 0xf0dfb4 : banner), { crisp: true });
  soldier(k, RACE, SET, banner, SEAT);
}

export const centaurs: Finished = { gait: { walk: "ride", strike: "lance", shoot: "bow", own: { strike: kick } }, build };
