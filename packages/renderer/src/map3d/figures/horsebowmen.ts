// Horsebowmen (docs/art/models-3d.md, D): steppefolk who shoot from the saddle of a light desert horse.
import { type Kit, shape } from "../kit";
import { lathe, sweep } from "../shapes";
import type { Finished } from "./finished";
import { horse, SADDLE } from "./horse";
import { STEPPEFOLK } from "./steppefolk";
import { BOWMEN } from "./sets";
import { both, CREAM, type EquipmentSet, GOLD, shade, soldier } from "./soldier";
import { bow, type BowLook, drawn, quiver } from "./special-archery";
import { blanket, chestStrap, hooves, saddle } from "./special-riding";

const SHORT: BowLook = { tip: 0.18, back: 0.07, wood: 0x9a5a30, recurve: 0.05, thick: 1.3, yaw: 0.2 };
const { m } = STEPPEFOLK;
const TWIST = -0.95;
const SEAT = { ...SADDLE, y: SADDLE.y + 0.01, z: -0.02 };

const SET: EquipmentSet = {
  ...BOWMEN,
  gait: { walk: "ride", strike: "lance", shoot: "bow", own: { strike: hooves } },
  stance: { ...BOWMEN.stance, twist: TWIST, ...drawn(m, TWIST, [0.1, m.shoulder.y + 0.01, 0.212], SHORT) },
  dress: (banner) => ({ tunic: banner, sleeve: 0xf0dcae }),
  head: STEPPEFOLK.own!.bowmen!.head!,
  chest(k, f) {
    // A short waistcoat of sheepskin.
    const { chest, shoulder } = m;
    k.group({ ry: f.trunk }, () => k.add(sweep([{ at: [0, chest.y - 0.03, 0], w: chest.w * 1.1, h: chest.h * 1.12 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.06, h: chest.h }, { at: [0, shoulder.y + 0.036, 0], w: 0.046, h: 0.042 }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (x, y, z) => (z > 0 && Math.abs(x) < 0.03 ? f.banner : y < chest.y - 0.012 ? CREAM : 0xb8834c), { crisp: true }));
    quiver(k, { x: -m.chest.w * 0.5, y: m.waist.y + 0.03, z: -m.chest.h - 0.03, rz: 0.7, rx: -0.2, s: 0.95 }, { hide: 0xa8693a });
  },
  left: (k: Kit) => bow(k, SHORT),
};

export const horsebowmen: Finished = {
  gait: SET.gait,
  build(k, banner) {
    horse(k, {
      coat: 0xc98f52, mane: 0x3f3029, socks: 0x54423a, girth: 0.84, fine: true,
      face(k) {
        // Tassels at the bridle.
        both((s) => k.add(shape.cone(0.014, 0.05, 5), banner, { x: s * 0.044, y: -0.03, z: 0.07, rx: -0.7 }));
      },
      tack(k) {
        blanket(k, { y: 0.36, z: -0.03, half: 0.1, high: 0.112, drop: 0.075, long: 0.24, colour: banner, trim: 0xf0dcae, points: true });
        saddle(k, 0.472, -0.02, 0xa8693a, 0.9);
        chestStrap(k, { y: 0.36, z: 0.12, w: 0.088, h: 0.115, colour: 0x9a5a34 });
        // A rolled rug behind the saddle.
        k.add(lathe([[0.03, -0.105], [0.034, -0.03], [0.034, 0.03], [0.03, 0.105]], 7), (_x, y) => (Math.abs(y) > 0.07 ? GOLD : shade(banner, 0.8)), { y: 0.485, z: -0.15, rz: Math.PI / 2, crisp: true });
      },
    });
    soldier(k, STEPPEFOLK, SET, banner, SEAT);
  },
};
