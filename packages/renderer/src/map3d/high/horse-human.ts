// High-detail mount of the Human (docs/art/high-detail.md): brown destrier with cloth caparison, bridle and saddle.
import { Kit, type ModelGeometry } from "../kit";
import { HUMAN_HORSE, horse } from "../figures/horse";
import { LEATHER } from "../figures/soldier";
import { fineBreastStrap, fineHorse, type FineHorseLook } from "./fine-horse";

export const limit = 4000;

export function highMenHorseLook(banner: number): FineHorseLook {
  return {
    ...HUMAN_HORSE(banner),
    fineTack: (k) => fineBreastStrap(k, LEATHER, 0xe3ae3f, 1),
  };
}

export const low = (banner: number): ModelGeometry => {
  const k = new Kit({ walk: "ride", strike: "lance" });
  horse(k, HUMAN_HORSE(banner));
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit({ walk: "ride", strike: "lance" });
  fineHorse(k, highMenHorseLook(banner));
  return k.build();
};
