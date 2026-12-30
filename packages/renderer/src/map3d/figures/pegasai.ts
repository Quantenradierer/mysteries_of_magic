// Pegasai (docs/art/models-3d.md, D): white winged horses, each with an elven archer.
import { type Kit, shape } from "../kit";
import { plate } from "../shapes";
import type { Finished } from "./finished";
import { HIGH_ELVES } from "./high-elves";
import { horse } from "./horse";
import { BOWMEN } from "./sets";
import { both, type EquipmentSet, GOLD, shade, soldier } from "./soldier";
import { bow, type BowLook, cape, drawn, quiver } from "./special-archery";
import { airGallop, airHooves, airShot, blanket, chestStrap, saddle } from "./special-riding";
import { featherWing } from "./special-wings";

const WHITE = 0xf8f8fa;
const SKY = 0xb9cdf0;
const BOW: BowLook = { tip: 0.2, back: 0.075, wood: 0xe2bd6a, recurve: 0.045, thick: 1.25, yaw: 0.2, fletch: 0x7fa8e8 };
const { m } = HIGH_ELVES;
const TWIST = -0.95;

const SET: EquipmentSet = {
  ...BOWMEN,
  gait: { walk: "fly", strike: "bite", shoot: "bow", own: { walk: airGallop, strike: airHooves, shoot: airShot } },
  stance: { ...BOWMEN.stance, twist: TWIST, ...drawn(m, TWIST, [0.105, m.shoulder.y + 0.012, 0.224], BOW) },
  dress: (banner) => ({ tunic: banner, sleeve: 0xeef1f6, cuff: 0x9cb4d8, legs: 0xe6eaf2, boots: 0x9cb4d8 }),
  covers: "none",
  head: HIGH_ELVES.own!.spearmen!.head!,
  chest(k, f) {
    cape(k, f, shade(f.banner, 0.9), { drop: 0.15, back: 0.07, wide: 0.105, trim: 0xf0e2b0, collar: false });
    quiver(k, { x: -m.chest.w * 0.35, y: m.chest.y + 0.02, z: -m.chest.h - 0.045, rz: 0.42, rx: -0.14, s: m.unit }, { hide: 0x9cb4d8, vanes: 0xffffff });
  },
  left: (k: Kit) => bow(k, BOW),
};

export const pegasai: Finished = {
  gait: SET.gait,
  wide: true,
  build(k, banner) {
    horse(k, {
      coat: WHITE, mane: SKY, socks: 0xf2f4fa, girth: 0.98, shaggy: true, fine: true,
      face: (k) => k.add(plate([[0, -0.034], [0.018, 0], [0, 0.042], [-0.018, 0]], 0.006), GOLD, { y: 0.062, z: 0.03, rx: -1.45, shine: 0.8 }),
      tack(k) {
        blanket(k, { y: 0.37, z: 0.02, half: 0.106, high: 0.112, drop: 0.09, long: 0.19, colour: banner, trim: 0xf0e2b0 });
        saddle(k, 0.478, 0.03, 0xc9d6ea, 0.95);
        chestStrap(k, { y: 0.37, z: 0.115, w: 0.1, h: 0.125, colour: 0xf0d890 });
        k.add(shape.rock(0.016), banner, { y: 0.37, z: 0.248 });
      },
    });
    both((s) => featherWing(k, s, {
      root: [0.07, 0.44, -0.07], elbow: [0.2, 0.61, -0.12], wrist: [0.33, 0.83, -0.09], hand: [0.4, 0.95, -0.13],
      first: [0.5, 0.85, -0.5], middle: [0.42, 0.05, -1], last: [0.2, -0.42, -0.9], long: [0.3, 0.33, 0.24],
      arm: WHITE, covert: 0xffffff, quill: 0xeaf0fb, tips: SKY,
    }));
    soldier(k, HIGH_ELVES, SET, banner, { y: 0.485, z: 0.025, spread: 0.125 });
  },
};
