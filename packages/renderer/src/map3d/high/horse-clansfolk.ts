// High-detail mount of the Clansfolk (docs/art/high-detail.md): heavy shaggy warhorse with feathered hooves, fur-trimmed blanket and studded leather harness.
import { Kit, type ModelGeometry, shape } from "../kit";
import { horse } from "../figures/horse";
import { MOUNT_LOOKS } from "../figures/mounts";
import { DARK_LEATHER, DARK_STEEL, LEATHER } from "../figures/soldier";
import { fineBreastStrap, fineHorse, type FineHorseLook } from "./fine-horse";

export const limit = 4000;

const mount = MOUNT_LOOKS.clansfolk!;

export function clansfolkHorseLook(banner: number): FineHorseLook {
  const base = mount(banner);
  return {
    ...base,
    tack: undefined,
    metal: DARK_STEEL,
    metalShine: 0.45,
    saddle: DARK_LEATHER,
    saddleTrim: 0xcdb48c,
    padColour: false,
    furHem: true,
    maneStyle: "shaggy",
    fineTack(k) {
      fineBreastStrap(k, LEATHER, 0xcdb48c, 1.22, 0.35, ([x, y, z], a) => {
        // Hanging bone fangs/charms along the heavy leather breaststrap.
        k.add(shape.cone(0.0085, 0.032, 4), 0xede2c8, {
          x: x + Math.sin(a) * 0.006,
          y: y - 0.022,
          z: z + Math.cos(a) * 0.008,
          rx: Math.PI,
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
  fineHorse(k, clansfolkHorseLook(banner));
  return k.build();
};
