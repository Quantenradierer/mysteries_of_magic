// High-detail mount of the High Elves (docs/art/high-detail.md): slim white steed with pale-gold mane, ornate gold brow leaf and long silver-trimmed caparison.
import { Kit, type ModelGeometry, shape } from "../kit";
import { horse } from "../figures/horse";
import { MOUNT_LOOKS } from "../figures/mounts";
import { both, GOLD, shade } from "../figures/soldier";
import { plate, sweep } from "../shapes";
import { fineBreastStrap, fineHorse, type FineHorseLook } from "./fine-horse";

export const limit = 4000;

const mount = MOUNT_LOOKS["high-elves"]!;

export function highElvesHorseLook(banner: number): FineHorseLook {
  const base = mount(banner);
  const silver = 0xe6ecf2;
  return {
    ...base,
    face: undefined,
    tack: undefined,
    metal: GOLD,
    metalShine: 0.85,
    saddle: 0x9c7b56,
    saddleTrim: GOLD,
    padColour: 0xf6f3ec,
    maneStyle: "elven",
    fineFace(k) {
      // Sculpted bevelled gold brow leaf with central gem and delicate cheek filigrees.
      k.add(
        plate(
          [
            [0, -0.036],
            [0.017, -0.004],
            [0.011, 0.024],
            [0, 0.044],
            [-0.011, 0.024],
            [-0.017, -0.004],
          ],
          0.0065,
          0.002,
        ),
        GOLD,
        { y: 0.062, z: 0.032, rx: -1.45, shine: 0.85 },
      );
      k.add(shape.gem(0.0052), shade(banner, 1.2), { y: 0.065, z: 0.032, shine: 0.9 });
      both((s) => {
        k.add(
          sweep(
            [
              { at: [s * 0.016, 0.056, 0.028], w: 0.003, h: 0.0025 },
              { at: [s * 0.036, 0.038, 0.032], w: 0.0032, h: 0.0025 },
              { at: [s * 0.042, 0.024, 0.024], w: 0.0028, h: 0.0025 },
            ],
            { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          GOLD,
          { shine: 0.85 },
        );
      });
    },
    fineTack(k) {
      fineBreastStrap(k, silver, GOLD, 0.88, 0.85, ([x, y, z], a) => {
        if (a === 0) {
          // Sapphire jewel inset in the center of the gold breastcollar medallion.
          k.add(shape.gem(0.0068), shade(banner, 1.3), { x, y, z: z + 0.012, s: [0.85, 1.2, 0.6], shine: 0.9 });
          return;
        }
        // Hanging gold filigree teardrops flanking the medallion.
        k.add(shape.gem(0.0058), GOLD, {
          x: x + Math.sin(a) * 0.005,
          y: y - 0.015,
          z: z + Math.cos(a) * 0.006,
          s: [0.8, 1.4, 0.7],
          shine: 0.85,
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
  fineHorse(k, highElvesHorseLook(banner));
  return k.build();
};
