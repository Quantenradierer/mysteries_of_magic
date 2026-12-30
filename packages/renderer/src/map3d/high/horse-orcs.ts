// High-detail mount of the Orcs (docs/art/high-detail.md): sturdy dark warhorse with glowing red eyes, iron chamfron, nasal bone tusk, boar-tusk breastplate and hide-hemmed war blanket.
import { Kit, type ModelGeometry } from "../kit";
import { horse } from "../figures/horse";
import { MOUNT_LOOKS } from "../figures/mounts";
import { both, DARK_LEATHER, DARK_STEEL, shade } from "../figures/soldier";
import { lathe, smooth, sweep } from "../shapes";
import { fineBreastStrap, fineChamfron, fineHorse, type FineHorseLook } from "./fine-horse";

export const limit = 4000;

const mount = MOUNT_LOOKS.orcs!;
const IVORY = 0xf0e6cd;

export function orcsHorseLook(banner: number): FineHorseLook {
  const base = mount(banner);
  return {
    ...base,
    face: undefined,
    tack: undefined,
    metal: DARK_STEEL,
    metalShine: 0.48,
    glowEyes: true,
    saddle: DARK_LEATHER,
    saddleTrim: DARK_STEEL,
    padColour: false,
    furHem: true,
    notchedHem: true,
    maneStyle: "spiked",
    fineFace(k) {
      fineChamfron(k, shade(DARK_STEEL, 1.05), DARK_STEEL, 0.5);
      // Iron socket + curved ivory nasal horn on the nose bridge.
      k.add(lathe([[0.017, 0], [0.013, 0.012]], 6, { ends: ["open", "open"] }), DARK_STEEL, { y: 0.048, z: 0.085, rx: 0.35, shine: 0.5 });
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.05, 0.086], w: 0.0145 },
              { at: [0, 0.084, 0.106], w: 0.0105 },
              { at: [0, 0.126, 0.1], w: 0.002 },
            ],
            5,
          ),
          { sides: 6, ends: ["open", 0.002] },
        ),
        (_x, y) => (y < 0.068 ? shade(IVORY, 0.85) : IVORY),
      );
    },
    fineTack(k) {
      fineBreastStrap(k, 0x6a4a34, DARK_STEEL, 1.08, 0.48);
      // Twin curved boar tusks mounted in iron sockets on the breaststrap.
      both((s) => {
        k.add(lathe([[0.014, -0.006], [0.012, 0.008]], 6, { ends: ["open", "open"] }), DARK_STEEL, { x: s * 0.052, y: 0.352, z: 0.236, shine: 0.5 });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.052, 0.352, 0.236], w: 0.0125 },
                { at: [s * 0.058, 0.326, 0.244], w: 0.0095 },
                { at: [s * 0.054, 0.304, 0.252], w: 0.002 },
              ],
              5,
            ),
            { sides: 6, ends: ["open", 0.002] },
          ),
          (_x, y) => (y > 0.34 ? shade(IVORY, 0.85) : IVORY),
        );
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
  fineHorse(k, orcsHorseLook(banner));
  return k.build();
};
