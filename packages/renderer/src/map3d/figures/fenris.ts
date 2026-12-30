// Fenris, the Wildheart (docs/art/models-3d.md, F): a ram-headed beastborn with curled horns and a white mane, in hides and
// bone, and the grey wolf at his side. He is the part `rider`; the wolf is `x1` with its own head, legs and tail.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, poseOf, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { belt, hoof, inHead, point, ragged } from "./body";
import { hair } from "./hero-form";
import { bracer, common, hand, person, strand, tabard } from "./hero-kit-14";
import { both, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const HIDE = 0xa9805f;
const MANE = 0xe9e6dc;
const FUR = 0x8c6a54;
const BONE = 0xf4ead0;
const HORN = 0xc9b083;
const PELT = 0xdccbab;
/** Where he stands, and where the wolf does. */
const X = -0.13;
const WOLF = 0.27;

const BODY: Race = {
  m: person({ s: 1.24, legs: 1.08, reach: 1.06, shoulder: 0.112, chest: [0.104, 0.076], waist: [0.074, 0.058], hip: 0.05, head: 0.066, headZ: 0.045, arm: 1.28, leg: 1.25, lean: 0.014, neck: 0.1 }),
  skin: HIDE,
  cloth: { legs: FUR, boots: FUR, belt: 0x6e4a30 },
  wears: { sleeve: HIDE, cuff: HIDE },
  head(k, m) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.07, -0.004], w: 0.038, h: 0.038 }, { at: [0, -0.03, 0], w: 0.056, h: 0.058 }, { at: [0, 0.02, 0], w: 0.063, h: 0.064 }, { at: [0, 0.056, -0.004], w: 0.048, h: 0.05 }], { sides: 12, ends: [0.004, 0.014] }), HIDE);
      k.add(sweep([{ at: [0, -0.13, -0.03], w: 0.054 }, { at: [0, -0.03, -0.008], w: 0.045 }], { sides: 9, ends: ["open", "open"] }), shade(HIDE, 0.9));
      // A ram's long, arched nose.
      k.add(sweep([{ at: [0, 0.0, 0.032], w: 0.047, h: 0.05 }, { at: [0, -0.012, 0.078], w: 0.037, h: 0.042 }, { at: [0, -0.038, 0.114], w: 0.031, h: 0.033 }, { at: [0, -0.056, 0.128], w: 0.023, h: 0.022 }], { sides: 10, ends: ["open", 0.008], square: 2.3 }), (_x, y, z) => (z > 0.108 || y < -0.052 ? 0xe2c6a2 : HIDE), { crisp: true });
      k.add(shape.box(0.034, 0.011, 0.012), 0x46302a, { y: -0.041, z: 0.139, rx: -0.6 });
      both((s) => {
        k.add(shape.ball(0.0135, 8), 0x63c4e8, { x: s * 0.044, y: 0.012, z: 0.05, s: [0.7, 1.1, 1] });
        k.add(shape.gem(0.0072), 0x1f1613, { x: s * 0.0505, y: 0.012, z: 0.0555, s: [0.6, 1.4, 1] });
        strand(k, [[s * 0.012, 0.034, 0.064], [s * 0.04, 0.034, 0.056], [s * 0.06, 0.018, 0.034]], [0.008, 0.01, 0.003], MANE, { side: [0, 1, 0] });
        k.add(point([s * 0.05, -0.012, -0.004], [s * 0.1, -0.034, 0.0], [s * 0.136, -0.074, 0.006], 0.02, { flat: 0.45, sides: 6 }), shade(HIDE, 0.92));
        // The horns curl back, down and forward again.
        const curl = Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          const a = 0.5 + t * 5.1;
          const r = 0.068 - t * 0.034;
          return { at: [s * (0.034 + 0.078 * t ** 0.75), 0.012 + Math.sin(a) * r + 0.018, -0.03 - Math.cos(a) * -r] as V3, w: 0.031 * (1 - t * 0.86) * (i % 2 ? 1.07 : 0.93) + 0.001 };
        });
        k.add(sweep(curl, { sides: 8, ends: ["open", 0.003], side: [1, 0, 0] }), (_x, _y, _z) => HORN, { shine: 0.2 });
      });
      // The white mane and a braided beard with a gold ring.
      hair(k, [{ at: [0, -0.26, -0.142], w: 0.036, h: 0.016 }, { at: [0, -0.16, -0.118], w: 0.074, h: 0.034 }, { at: [0, -0.05, -0.062], w: 0.068, h: 0.042 }, { at: [0, 0.03, -0.03], w: 0.056, h: 0.048 }, { at: [0, 0.092, 0.01], w: 0.024, h: 0.032 }], shade(MANE, 0.93), { sides: 16, steps: 7, depth: 0.16, tips: 0.04 });
      k.add(sweep([{ at: [0, -0.178, -0.121], w: 0.066, h: 0.034 }, { at: [0, -0.164, -0.118], w: 0.071, h: 0.037 }, { at: [0, -0.15, -0.114], w: 0.071, h: 0.038 }], { sides: 14, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      strand(k, [[0, 0.09, 0.02], [0.004, 0.07, 0.054], [0.012, 0.036, 0.07]], [0.018, 0.018, 0.002], MANE);
      strand(k, [[0, -0.068, 0.106], [0, -0.1, 0.108], [0, -0.15, 0.094], [0, -0.178, 0.09]], [0.019, 0.022, 0.015, 0.002], MANE, { flat: 0.9 });
      k.add(lathe([[0.0165, -0.007], [0.018, 0], [0.0165, 0.007]], 9, { ends: [0, 0] }), GOLD, { y: -0.142, z: 0.096, shine: 0.8 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
    const n = 14;
    const hem = w.y - 0.1 * u;
    k.add(sweep([{ at: [0, w.y - 0.03 * u, 0], w: w.w * 1.04, h: w.h * 1.04 }, { at: [0, w.y, 0], w: w.w, h: w.h }, { at: [0, c.y, lean], w: c.w, h: c.h }, { at: [0, s.y + 0.002, lean], w: c.w * 0.97, h: c.h * 0.87 }, { at: [0, s.y + 0.036 * u, lean * 1.3], w: 0.05 * u, h: 0.045 * u }], { sides: n, ends: ["open", "open"], square: 2.3 }), HIDE);
    // A hide over one shoulder, and a kilt of hides.
    k.add(ragged(sweep([{ at: [0, hem, 0], w: w.w * 1.5, h: w.h * 1.6 }, { at: [0, hem + 0.03 * u, 0], w: w.w * 1.42, h: w.h * 1.5 }, { at: [0, w.y, 0], w: w.w * 1.04, h: w.h * 1.04 }], { sides: n, ends: ["open", "open"], square: 2.3 }), n, 0.022), PELT);
    k.add(sheet([[-0.9, w.y - 0.004], [-0.5, w.y + 0.03], [0, c.y + 0.0], [0.5, s.y - 0.012], [0.95, s.y + 0.03]].map(([a, y], i): V3[] => [-0.028, 0, 0.03].map((d, j): V3 => [a! * c.w * 0.94 - d * 0.4, y! + d * u * 1.1 + (i % 2 && j === 0 ? -0.012 : 0), Math.sqrt(1 - Math.min(0.96, a! * a!)) * c.h * 1.12 + lean + 0.006])).reverse(), 0.008), PELT);
    belt(k, m, dress.belt, n);
  },
  hand(k, m, at, from) {
    hand(k, shade(HIDE, 0.88), 0.03 * m.unit, at, Math.sign(at[0]));
    bracer(k, at, from, 0.32, 0.84, 0.0275 * m.arm, 0x7d5638);
    for (const t of [0.42, 0.6]) bracer(k, at, from, t, t + 0.08, 0.031 * m.arm, BONE, 0.15, 0.87);
  },
  foot: (k, m, ankle, knee) => {
    hoof(k, m, ankle, knee, FUR, 0x5d4a40);
    k.add(ragged(sweep([{ at: [ankle[0], ankle[1] - 0.012, ankle[2] - 0.004], w: 0.046 }, { at: [ankle[0], ankle[1] + 0.045, ankle[2] - 0.022], w: 0.033 }], { sides: 9, ends: ["open", "open"] }), 9, 0.014), shade(FUR, 1.12));
  },
};

/** The skull of a beast, its nose along +z, on a human's scale. */
function beastSkull(k: Kit): void {
  k.add(sweep([{ at: [0, 0.004, -0.04], w: 0.03, h: 0.026 }, { at: [0, 0.01, -0.008], w: 0.044, h: 0.034 }, { at: [0, 0.0, 0.026], w: 0.03, h: 0.026 }, { at: [0, -0.008, 0.066], w: 0.019, h: 0.017 }], { sides: 9, ends: [0.012, 0.008] }), BONE);
  both((s) => {
    k.add(shape.gem(0.0125), 0x3a2a22, { x: s * 0.024, y: 0.012, z: 0.014 });
    k.add(shape.cone(0.005, 0.02, 4), BONE, { x: s * 0.011, y: -0.03, z: 0.058, rx: Math.PI });
  });
}

const GAIT: Gait = { walk: "march", strike: "thrust" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.14, handR: [-0.46, -0.36, 0.56], handL: [0.44, -0.72, 0.42], elbowR: [-0.9, -0.5, -0.4], elbowL: [1, -0.2, -0.6], feet: { left: 0.045, right: -0.04 } },
  dress: () => ({}),
  covers: "none",
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    // A skull on the right shoulder, plates of bone on the left one, a necklace of fangs.
    k.group({ x: -m.shoulder.x * 1.04, y: m.shoulder.y + 0.034 * u, z: 0.012, ry: -0.75, rx: 0.3, s: u * 1.12 }, () => beastSkull(k));
    for (let i = 0; i < 3; i++) k.group({ x: m.shoulder.x * (1.0 + i * 0.1), y: m.shoulder.y + (0.034 - i * 0.024) * u, rz: -0.35 - i * 0.28 }, () => k.add(sweep([{ at: [0, 0, -0.066 * u], w: 0.012 }, { at: [0.0, 0.016, 0], w: 0.019 }, { at: [0, 0, 0.066 * u], w: 0.012 }], { sides: 7, ends: [0.012, 0.012], side: [1, 0, 0] }), i % 2 ? shade(BONE, 0.88) : BONE));
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.3;
      k.add(shape.cone(0.0095 * u, (0.03 + (i % 2) * 0.012) * u, 5), i === 3 ? GOLD : BONE, { x: Math.sin(a) * m.chest.w * 0.82, y: m.shoulder.y - (0.02 + Math.cos(a) * 0.026) * u, z: Math.cos(a) * m.chest.h * 1.12, rx: Math.PI, shine: 0.3 });
    }
    tabard(k, f, banner, { half: 0.036, long: 0.15, z: 1.5, trim: GOLD });
    tabard(k, f, banner, { half: 0.044, long: 0.15, z: 1.5, back: true, trim: GOLD });
    k.group({ y: m.waist.y, z: m.waist.h * 1.2, s: u * 0.62 }, () => beastSkull(k));
    // A horn to call the pack.
    k.add(sweep([{ at: [m.waist.w * 1.1, m.waist.y - 0.012, 0.05], w: 0.007 }, { at: [m.waist.w * 1.36, m.waist.y - 0.05, 0.03], w: 0.014 }, { at: [m.waist.w * 1.42, m.waist.y - 0.06, -0.02], w: 0.022 }], { sides: 8, ends: [0.004, -0.01] }), BONE, { shine: 0.2 });
  },
  weapon(k, f) {
    // A spear with a blade of bone, feathers and a small skull under it.
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0135 }, { at: [0.003, 0.1, 0], w: 0.0125 }, { at: [0, 0.36, 0], w: 0.0135 }], { sides: 8 }), 0x9a7348);
    k.add(sweep([{ at: [0, 0.34, 0], w: 0.015, h: 0.011 }, { at: [0, 0.39, 0], w: 0.034, h: 0.013 }, { at: [0, 0.44, 0], w: 0.028, h: 0.012 }, { at: [0, 0.52, 0], w: 0.002, h: 0.002 }], { sides: 4, ends: ["open", 0.002] }), BONE, { facet: true, shine: 0.25 });
    for (const s of [-1, 1]) k.add(point([s * 0.02, 0.375, 0], [s * 0.05, 0.375, 0], [s * 0.062, 0.42, 0], 0.011, { sides: 5 }), BONE);
    for (const y of [0.322, 0.34]) k.add(lathe([[0.018, y - 0.009], [0.018, y + 0.009]], 8, { ends: ["open", "open"] }), y > 0.33 ? GOLD : LEATHER, { shine: y > 0.33 ? 0.7 : 0 });
    for (const [s, c] of [[1, f.banner], [-1, 0xd9d4c8]] as const) k.group({ x: s * 0.012, y: 0.31, rz: Math.PI + s * 0.28 }, () => k.add(sheet([[[-0.005, 0, 0], [0, 0, 0.002], [0.005, 0, 0]], [[-0.017, 0.06, -0.003], [0, 0.062, 0.004], [0.017, 0.06, -0.003]], [[-0.002, 0.105, 0], [0, 0.105, 0], [0.002, 0.105, 0]]], 0.003), c));
  },
};

/** The wolf, its shoulders 0.3 tiles high, standing at 0. */
function wolf(k: Kit, banner: number): void {
  const [GREY, PALE, DARK] = [0x8f97a3, 0xe6e6e4, 0x68707e];
  k.part("x1", [0, 0.2, 0], () => {
    const coat = (_x: number, y: number): number => (y < 0.185 ? PALE : y > 0.272 ? DARK : GREY);
    k.add(sweep([{ at: [0, 0.24, -0.215], w: 0.036, h: 0.042 }, { at: [0, 0.235, -0.165], w: 0.064, h: 0.066 }, { at: [0, 0.236, -0.07], w: 0.056, h: 0.058 }, { at: [0, 0.232, 0.03], w: 0.07, h: 0.078 }, { at: [0, 0.246, 0.105], w: 0.068, h: 0.082 }, { at: [0, 0.262, 0.145], w: 0.048, h: 0.06 }], { sides: 12, ends: [0.02, 0.02] }), coat, { crisp: true });
    // Tufts over the shoulders.
    for (let i = 0; i < 7; i++) k.add(shape.cone(0.03, 0.075, 5), i % 2 ? DARK : GREY, { x: (i - 3) * 0.02, y: 0.29 - Math.abs(i - 3) * 0.014, z: 0.058, rx: -1.9, rz: 0, s: [1, 1, 0.6] });
    const leg = (name: "x3" | "x4" | "x5" | "x6", s: 1 | -1, front: boolean, step: number): void => {
      const z = front ? 0.09 : -0.165;
      k.part(name, [s * 0.04, 0.22, z], () => {
        const line: [V3, number, number][] = front
          ? [[[s * 0.046, 0.235, z], 0.034, 0.045], [[s * 0.052, 0.14, z - 0.006], 0.024, 0.028], [[s * 0.052, 0.075, z + step * 0.5], 0.019, 0.02], [[s * 0.052, 0.026, z + step], 0.0195, 0.02]]
          : [[[s * 0.044, 0.24, z], 0.036, 0.056], [[s * 0.054, 0.15, z + 0.018], 0.027, 0.036], [[s * 0.054, 0.09, z - 0.036 + step * 0.5], 0.017, 0.02], [[s * 0.054, 0.026, z - 0.016 + step], 0.0185, 0.019]];
        k.add(sweep(line.map(([at, w, h]) => ({ at, w, h })), { sides: 8, ends: ["open", "open"] }), (_x, y) => (y < 0.1 ? PALE : GREY));
        const [x, , pz] = line[3]![0];
        k.add(sweep([{ at: [x, 0.018, pz - 0.02], w: 0.02, h: 0.017 }, { at: [x, 0.019, pz + 0.012], w: 0.026, h: 0.019 }, { at: [x, 0.012, pz + 0.036], w: 0.021, h: 0.012 }], { sides: 8, ends: [0.006, 0.008] }), PALE);
      });
    };
    leg("x3", 1, true, 0.02);
    leg("x4", -1, true, -0.016);
    leg("x5", 1, false, -0.02);
    leg("x6", -1, false, 0.02);
    k.part("x7", [0, 0.258, -0.205], () => k.soft((_x, _y, z) => (-0.19 - z) / 0.05, () => k.add(sweep([{ at: [0, 0.256, -0.2], w: 0.02 }, { at: [0, 0.248, -0.25], w: 0.034 }, { at: [0, 0.2, -0.3], w: 0.04 }, { at: [0, 0.14, -0.325], w: 0.026 }, { at: [0, 0.1, -0.33], w: 0.003 }], { sides: 8, ends: ["open", 0.004] }), (_x, y) => (y < 0.15 ? DARK : GREY))));
    k.part("x2", [0, 0.265, 0.115], () => {
      k.soft((_x, _y, z) => (z - 0.08) / 0.08, () => k.add(sweep([{ at: [0, 0.255, 0.085], w: 0.062, h: 0.076 }, { at: [0, 0.3, 0.145], w: 0.054, h: 0.062 }, { at: [0, 0.335, 0.185], w: 0.046, h: 0.05 }], { sides: 10, ends: ["open", "open"] }), GREY));
      // A collar in the owner's colour with a gold tag.
      k.add(sweep([{ at: [0, 0.286, 0.128], w: 0.063, h: 0.071 }, { at: [0, 0.304, 0.147], w: 0.06, h: 0.067 }], { sides: 12, ends: [0, 0] }), banner);
      k.add(shape.cylinder(0.015, 0.015, 0.008, 8), GOLD, { y: 0.243, z: 0.19, rx: 1.2, shine: 0.8 });
      k.group({ y: 0.352, z: 0.2, rx: 0.12, s: 1.12 }, () => {
        k.add(sweep([{ at: [0, 0, -0.045], w: 0.04, h: 0.042 }, { at: [0, 0.006, -0.004], w: 0.057, h: 0.05 }, { at: [0, -0.002, 0.03], w: 0.044, h: 0.04 }, { at: [0, -0.012, 0.058], w: 0.026, h: 0.024 }, { at: [0, -0.014, 0.106], w: 0.019, h: 0.017 }], { sides: 10, ends: [0.012, 0.006] }), (x, y, z) => (y < -0.008 && z > -0.02 ? PALE : Math.abs(x) > 0.036 && y < 0.01 ? PALE : z > 0.02 && y > 0.008 ? DARK : GREY), { crisp: true });
        k.add(shape.ball(0.0105, 7), 0x2a2628, { y: -0.006, z: 0.112, s: [1.1, 0.8, 0.8] });
        k.part("x8", [0, -0.024, 0.03], () => {
          k.add(sweep([{ at: [0, -0.028, 0.026], w: 0.022, h: 0.012 }, { at: [0, -0.034, 0.062], w: 0.0165, h: 0.009 }, { at: [0, -0.034, 0.096], w: 0.012, h: 0.007 }], { sides: 7, ends: ["open", 0.005] }), PALE);
          both((s) => k.add(shape.cone(0.0042, 0.016, 4), 0xffffff, { x: s * 0.009, y: -0.022, z: 0.09 }));
        });
        both((s) => {
          k.add(shape.ball(0.0095, 7), 0xffc83a, { x: s * 0.0285, y: 0.018, z: 0.034, s: [1, 0.9, 0.7] });
          k.add(shape.gem(0.0052), 0x1f1613, { x: s * 0.0285, y: 0.018, z: 0.0415 });
          k.add(sweep([{ at: [s * 0.034, 0.03, -0.012], w: 0.0225, h: 0.011 }, { at: [s * 0.042, 0.068, -0.016], w: 0.015, h: 0.008 }, { at: [s * 0.043, 0.1, -0.012], w: 0.001, h: 0.001 }], { sides: 6, ends: ["open", "open"] }), (_x, y) => (y > 0.07 ? DARK : GREY));
          k.add(shape.cone(0.018, 0.05, 4), PALE, { x: s * 0.05, y: -0.022, z: -0.014, rx: -2.1, rz: s * 0.5, s: [0.7, 1, 1] });
        });
      });
    });
  });
}

/** What moves the whole of another figure moves only him. */
const his = ({ body, ...rest }: Pose): Pose => (body ? { ...rest, rider: body } : rest);

/** He marches, the wolf trots beside him. */
function together(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.25);
  const a = at * 1.5 * TAU;
  const step = (phase: number): { rx: number } => ({ rx: -Math.sin(phase) * 0.55 * k });
  return {
    ...his(poseOf(GAIT, { walk: { at, cells } }, offset)),
    x1: { y: Math.abs(Math.sin(a)) * 0.016 * k, rx: Math.sin(a * 2) * 0.025 * k },
    x2: { rx: (0.16 + Math.sin(a * 2) * 0.06) * k },
    x3: step(a),
    x6: step(a - 0.2),
    x4: step(a + Math.PI),
    x5: step(a + Math.PI - 0.2),
    x7: { rx: 0.35 * k, ry: Math.sin(a) * 0.35 * k },
  };
}
/** He thrusts, the wolf leaps and snaps at the same moment. */
function hunt(p: number): Pose {
  const crouch = curve(p, [[0, 0], [0.3, 1], [0.44, 0], [1, 0]]);
  const leap = curve(p, [[0, 0], [0.3, 0], [0.54, 1], [0.7, 0.8], [1, 0]]);
  return add(his(common(GAIT, "strike", p)), {
    x1: { z: leap * 0.13 - crouch * 0.05, y: curve(p, [[0, 0], [0.3, -0.03], [0.5, 0.1], [0.72, 0.02], [1, 0]]), rx: crouch * 0.1 - curve(p, [[0, 0], [0.3, 0], [0.46, 0.45], [0.66, 0.1], [1, 0]]) },
    x2: { rx: crouch * 0.3 + leap * 0.3 },
    x8: { rx: curve(p, [[0, 0], [0.28, 0.3], [0.48, 0.75], [0.6, 0.05], [1, 0]]) },
    x3: { rx: crouch * 0.4 - leap * 0.9 },
    x4: { rx: crouch * 0.4 - leap * 0.7 },
    x5: { rx: -crouch * 0.3 + leap * 0.7 },
    x6: { rx: -crouch * 0.3 + leap * 0.55 },
    x7: { rx: leap * 0.8 },
  });
}
function recoil(p: number): Pose {
  const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
  return { ...his(common(GAIT, "hit", p)), x1: { z: -k * 0.04, y: -k * 0.012 }, x2: { rx: -k * 0.35 }, x3: { rx: -k * 0.25 }, x4: { rx: -k * 0.25 }, x7: { rx: -k * 0.4 } };
}
/** He looks about; the wolf lifts its head to howl. */
function howl(p: number): Pose {
  const k = curve(p, [[0, 0], [0.35, 1], [0.7, 1], [1, 0]]);
  return { ...his(common(GAIT, "idle", p)), x2: { rx: -k * 0.75 }, x8: { rx: k * 0.4 }, x7: { ry: Math.sin(p * TAU * 2) * 0.4 * envelope(p, 1, 0.25) } };
}

export const FENRIS: Finished = {
  gait: { ...GAIT, own: { walk: together, strike: hunt, hit: recoil, idle: howl } },
  build(k: Kit, banner) {
    k.group({ x: X }, () => k.part("rider", [0, 0, 0], () => soldier(k, BODY, KIT, banner)));
    k.group({ x: WOLF, z: 0.05, ry: 0.0, s: 1.12 }, () => wolf(k, banner));
  },
};
