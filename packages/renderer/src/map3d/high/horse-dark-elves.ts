// High-detail mount of the Dark Elves (docs/art/high-detail.md): black warhorse with violet mane and glowing eyes, fluted dark-steel chamfron and spiked breastplate.
import { Kit, type ModelGeometry } from "../kit";
import { horse } from "../figures/horse";
import { MOUNT_LOOKS } from "../figures/mounts";
import { DARK_STEEL, spike, STEEL } from "../figures/soldier";
import { lathe } from "../shapes";
import { fineBreastStrap, fineChamfron, fineHorse, type FineHorseLook } from "./fine-horse";

export const limit = 4000;

const mount = MOUNT_LOOKS["dark-elves"]!;

export function darkElvesHorseLook(banner: number): FineHorseLook {
  const base = mount(banner);
  return {
    ...base,
    face: undefined,
    tack: undefined,
    metal: STEEL,
    metalShine: 0.88,
    glowEyes: true,
    saddle: 0x35313d,
    saddleTrim: 0xa9afbd,
    padColour: 0x423e4e,
    notchedHem: true,
    maneStyle: "spiked",
    fineFace(k) {
      fineChamfron(k, DARK_STEEL, 0xa9afbd, 0.88);
      // Collared forehead spike.
      k.add(lathe([[0.017, 0], [0.012, 0.012]], 6, { ends: ["open", "open"] }), 0xa9afbd, { y: 0.068, z: 0.008, rx: 0.5, shine: 0.85 });
      k.add(spike(0.0135, 0.085, 5), STEEL, { y: 0.1, z: 0.02, rx: 0.5, shine: 0.92 });
    },
    fineTack(k) {
      fineBreastStrap(k, DARK_STEEL, 0xa9afbd, 1, 0.88, ([x, y, z], a) => {
        k.add(spike(0.013, 0.052, 5), STEEL, {
          x: x + Math.sin(a) * 0.022,
          y,
          z: z + Math.cos(a) * 0.022,
          rx: Math.PI / 2,
          rz: -a,
          shine: 0.9,
        });
      });
    },
  };
}

export const low = (banner: number): ModelGeometry => {
  const k = new Kit({ walk: "ride", strike: "lance" });
  horse(k, mount(banner));
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit({ walk: "ride", strike: "lance" });
  fineHorse(k, darkElvesHorseLook(banner));
  return k.build();
};
