// What makes the two planes look different on the 3D map and the battlefield: light, sea, beach, snow, rivers and leaves. The ground colours
// are in `relief.ts`. Solarius is warm daylight; Lunarius is a violet twilight, never so dark that a unit is lost.
import type { PlaneName } from "../terrain-art";

type Rgb = readonly [number, number, number];

export interface PlaneLook {
  /** Light from the sky, light thrown back by the ground, and how strong both are. */
  sky: number;
  bounce: number;
  ambient: number;
  sun: number;
  sunPower: number;
  /** The sea at the coast and far out, and its foam. */
  near: number;
  far: number;
  foam: number;
  /** sRGB, 0 to 1. */
  beach: Rgb;
  snow: Rgb;
  river: { edge: number; top: number };
  /** The far country behind a battlefield. */
  haze: number;
  /** Multiplies the colours of the trees; above 1 brings out what their green has little of. */
  leaves: Rgb;
  /** The same for plants under snow, whose white must not take the colour of the leaves. */
  snowed: Rgb;
}

export const PLANE_LOOKS: Readonly<Record<PlaneName, PlaneLook>> = {
  solarius: {
    sky: 0xdbe8ff, bounce: 0x6a5a44, ambient: 1.5, sun: 0xffe9c6, sunPower: 2.5,
    near: 0x3fa9b0, far: 0x14507c, foam: 0xeef9fc,
    beach: [0.91, 0.83, 0.62], snow: [0.96, 0.975, 1], river: { edge: 0x3f7f96, top: 0x58add0 }, leaves: [1, 1, 1], snowed: [1, 1, 1], haze: 0x9db2bf,
  },
  lunarius: {
    sky: 0xd6c8ff, bounce: 0x5f4468, ambient: 1.4, sun: 0xffdcf0, sunPower: 2,
    near: 0x2f2d8a, far: 0x0d0a33, foam: 0xff9cf0,
    beach: [0.7, 0.6, 0.74], snow: [0.78, 0.74, 0.94], river: { edge: 0x40369c, top: 0x949ff0 }, leaves: [0.3, 0.8, 3.1], snowed: [0.72, 0.74, 1.05], haze: 0x2f2650,
  },
};
