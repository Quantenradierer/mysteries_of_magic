// Made-up race bodies with extreme measures. Not in the game: the tests and the pictures check with them that every
// equipment set fits any race (docs/art/models-3d.md, rule 10).
import { shape } from "../kit";
import { plate, sweep } from "../shapes";
import { HUMAN } from "./human";
import { both, type Measures, type Race, shade } from "./soldier";

/** The Human body on other measures. */
const of = (m: Partial<Measures>, skin: number, face?: (k: Parameters<Race["head"]>[0]) => void): Race => {
  const own: Measures = { ...HUMAN.m, ...m };
  return {
    ...HUMAN,
    m: own,
    skin,
    head(k, all, covered) {
      HUMAN.head(k, all, covered);
      if (face) k.group({ y: all.head.y, z: all.head.z, s: all.head.r / 0.07 }, () => face(k));
    },
  };
};

export const TEST_BODIES: Readonly<Record<string, Race>> = {
  /** Small and wide, as a dwarf. */
  wide: of({ unit: 1.05, hip: { x: 0.062, y: 0.15 }, thigh: 0.062, shin: 0.055, shoulder: { x: 0.132, y: 0.318 }, upper: 0.083, fore: 0.083, head: { y: 0.42, z: 0.022, r: 0.078 }, chest: { y: 0.272, w: 0.122, h: 0.088 }, waist: { y: 0.192, w: 0.106, h: 0.082 }, arm: 1.2, leg: 1.18 }, 0xd99a74, (k) => {
    k.add(sweep([{ at: [0, -0.03, 0.05], w: 0.05, h: 0.022 }, { at: [0, -0.09, 0.066], w: 0.046, h: 0.026 }, { at: [0, -0.15, 0.062], w: 0.014, h: 0.01 }], { sides: 7, ends: [0.004, 0.01] }), 0x9c4a1c);
  }),
  /** Very small, as a halfling. */
  small: of({ unit: 0.76, hip: { x: 0.038, y: 0.142 }, thigh: 0.06, shin: 0.055, shoulder: { x: 0.078, y: 0.262 }, upper: 0.063, fore: 0.063, head: { y: 0.358, z: 0.01, r: 0.063 }, chest: { y: 0.232, w: 0.074, h: 0.056 }, waist: { y: 0.178, w: 0.064, h: 0.05 }, arm: 0.84, leg: 0.86 }, 0xe6b58c),
  /** Tall with long arms, as a troll. */
  tall: of({ unit: 1.24, hip: { x: 0.058, y: 0.235 }, thigh: 0.102, shin: 0.094, shoulder: { x: 0.136, y: 0.452, z: 0.01 }, upper: 0.138, fore: 0.14, head: { y: 0.556, z: 0.04, r: 0.072 }, chest: { y: 0.396, w: 0.122, h: 0.084 }, waist: { y: 0.292, w: 0.09, h: 0.07 }, arm: 1.25, leg: 1.2 }, 0x7fa08a, (k) => {
    k.add(sweep([{ at: [0, 0, 0.056], w: 0.015 }, { at: [0, -0.02, 0.1], w: 0.019 }, { at: [0, -0.045, 0.112], w: 0.013 }], { sides: 6, ends: ["open", 0.008] }), shade(0x7fa08a, 0.9));
  }),
  /** Hunched with a snout and ears, as a gnasher. */
  hunched: of({ unit: 1.04, hip: { x: 0.05, y: 0.198 }, thigh: 0.085, shin: 0.078, shoulder: { x: 0.104, y: 0.346, z: 0.034 }, upper: 0.096, fore: 0.096, head: { y: 0.424, z: 0.088, r: 0.068 }, chest: { y: 0.312, w: 0.098, h: 0.074 }, waist: { y: 0.24, w: 0.076, h: 0.06 }, arm: 1.05, leg: 1 }, 0xa98650, (k) => {
    k.add(sweep([{ at: [0, -0.026, 0.05], w: 0.036, h: 0.032 }, { at: [0, -0.036, 0.112], w: 0.024, h: 0.021 }], { sides: 7, ends: ["open", 0.012] }), 0xa98650);
    both((s) => k.add(plate([[-0.02, 0], [0.02, 0], [0.012, 0.05], [0, 0.066], [-0.012, 0.05]], 0.01), 0xa98650, { x: s * 0.05, y: 0.045, z: -0.01, rz: -s * 0.35 }));
  }),
  /** Tall and slim with long ears, as an elf. */
  slim: of({ unit: 1.02, hip: { x: 0.04, y: 0.226 }, thigh: 0.098, shin: 0.09, shoulder: { x: 0.084, y: 0.4 }, upper: 0.092, fore: 0.092, head: { y: 0.505, z: 0.01, r: 0.064 }, chest: { y: 0.354, w: 0.078, h: 0.055 }, waist: { y: 0.272, w: 0.06, h: 0.046 }, arm: 0.86, leg: 0.86 }, 0xf0d2b4, (k) => {
    both((s) => k.add(plate([[0, -0.014], [s * 0.075, 0.03], [0, 0.014]].slice()[s > 0 ? "slice" : "reverse"]() as [number, number][], 0.008), 0xf0d2b4, { x: s * 0.058, y: 0, z: -0.004, ry: s * 0.4 }));
  }),
};
