// Longbowmen (docs/art/models-3d.md, D): high elves in green cloaks with a bow as tall as they are.
import type { Kit } from "../kit";
import { plate, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { bow, type BowLook, cape, drawn, quiver } from "./special-archery";
import type { Finished } from "./finished";
import { HIGH_ELVES } from "./high-elves";
import { BOWMEN } from "./sets";
import { type EquipmentSet, GOLD, shade, soldier } from "./soldier";

const GREEN = 0x3f9150;
const LONGBOW: BowLook = { tip: 0.335, back: 0.105, wood: 0xd0a45c, recurve: 0.02, thick: 1.25, fletch: 0xf0ead6 };
const { m } = HIGH_ELVES;
const TWIST = -0.62;

const SET: EquipmentSet = {
  ...BOWMEN,
  stance: { ...BOWMEN.stance, twist: TWIST, ...drawn(m, TWIST, [0.03, m.shoulder.y + 0.004, 0.226], LONGBOW) },
  dress: (banner) => ({ tunic: banner, sleeve: shade(banner, 0.86) }),
  head(k, f) {
    // A pointed hood, wide enough for an elf's long hair, that lies on the shoulders.
    inHead(k, f.m, () => {
      const c = shade(GREEN, 0.98);
      k.add(sweep([{ at: [0, -0.055, -0.036], w: 0.08, h: 0.063 }, { at: [0, 0.032, -0.024], w: 0.087, h: 0.083 }, { at: [0, 0.078, -0.016], w: 0.069, h: 0.077 }, { at: [0, 0.126, -0.03], w: 0.04, h: 0.04 }, { at: [0, 0.146, -0.088], w: 0.01, h: 0.012 }], { sides: 10, ends: ["open", 0.01] }), c);
      // Its turned-back edge round the face.
      k.add(sweep([-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1].map((a) => ({ at: [Math.sin(a) * 0.081, 0.004 + Math.cos(a) * 0.07, 0.044 - Math.sin(a) ** 2 * 0.03 + Math.cos(a) * 0.02] as V3, w: 0.0085 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), shade(GREEN, 1.4));
      k.add(sweep([{ at: [0, -0.122, -0.012], w: 0.112, h: 0.09 }, { at: [0, -0.088, -0.026], w: 0.08, h: 0.072 }, { at: [0, -0.02, -0.034], w: 0.072, h: 0.055 }], { sides: 10, ends: ["open", "open"] }), c);
    });
  },
  chest(k, f) {
    cape(k, f, GREEN, { drop: 0.3, back: 0.075, wide: 0.135 });
    // A leaf of gold pins the cloak.
    k.add(plate([[0, -0.024], [0.016, 0], [0, 0.024], [-0.016, 0]], 0.007), GOLD, { y: m.shoulder.y - 0.006, z: m.chest.h * 1.5, rx: -0.3, shine: 0.7 });
    quiver(k, { x: -m.chest.w * 0.35, y: m.chest.y + 0.03, z: -m.chest.h - 0.07, rz: 0.42, rx: -0.14, s: m.unit }, { hide: 0xa8743c, vanes: 0xf0ead6 });
  },
  left: (k: Kit) => k.group({ rz: 0.1 }, () => bow(k, LONGBOW)),
};

export const longbowmen: Finished = { gait: SET.gait, build: (k, banner) => soldier(k, HIGH_ELVES, SET, banner) };
