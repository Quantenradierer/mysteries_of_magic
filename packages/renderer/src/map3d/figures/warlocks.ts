// Warlocks (docs/art/models-3d.md, D): dark elves in long robes with a high collar, violet fire in the open hand and a
// skull on the staff.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead, point } from "./body";
import { DARK_ELVES } from "./dark-elves";
import type { Finished } from "./finished";
import { flame, VIOLET_FIRE } from "./flame";
import { PRIESTS } from "./sets-magic";
import { both, type EquipmentSet, type Fit, GOLD, shade, soldier, WOOD } from "./soldier";
import { cloak } from "./war-gear";

const ROBE = 0x5b477c;
const TRIM = 0x9a63c8;
const BONE = 0xfff8e2;
/** The cloth of the priests' robe, dyed here. */
const PRIEST_CLOTH = 0xece4d2;

/** The left hand goes up over the shoulder while its fire grows, and throws it. */
function hurl(p: number): Pose {
  const arm = curve(p, [[0, 0], [LOOSE * 0.72, -1.25], [LOOSE, 0], [LOOSE + 0.08, 0.22], [0.64, 0.2], [1, 0]]);
  const turn = curve(p, [[0, 0], [LOOSE * 0.72, 0.5], [LOOSE, -0.4], [0.6, -0.45], [1, 0]]);
  const lean = curve(p, [[0, 0], [LOOSE * 0.72, -0.14], [LOOSE + 0.02, 0.18], [0.62, 0.16], [1, 0]]);
  return {
    body: { rx: lean },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armL: { rx: arm },
    foreL: { rx: arm * 0.3 },
    armR: { rx: turn * 0.3 },
    weapon: { rx: -lean - turn * 0.3 },
    spark: { s: curve(p, [[0, 1], [LOOSE * 0.85, 1.9], [LOOSE, 1.7], [LOOSE + 0.02, 0.05], [0.7, 0.05], [1, 1]]) },
    legL: { rx: -lean * 2 },
    legR: { rx: lean * 1.8 },
  };
}

/** The collar: a fan that stands behind the head and comes down to the breast on both sides. */
function collar(k: Kit, { m, banner }: Fit): void {
  const u = m.unit;
  const angles = [-1, -0.72, -0.42, -0.14, 0.14, 0.42, 0.72, 1].map((a) => a * 2.35);
  const row = (t: number): V3[] => angles.map((a, i) => {
    const front = (1 - Math.cos(a)) / 2;
    const high = (0.225 - front * 0.21 + (i % 2 ? 0.0 : 0.018)) * u * t;
    const r = (0.056 + t * (0.074 - front * 0.02)) * u;
    return [Math.sin(a) * r * 1.14, m.shoulder.y + 0.006 + high, -Math.cos(a) * r - 0.004];
  });
  // `angles` run round the back: 0 is behind, the ends lie on the breast.
  const rows = [0, 0.5, 0.9, 1].map(row);
  k.add(sheet(rows.map((r) => [...r].reverse()), 0), (_x, y) => (y > m.shoulder.y + 0.19 * u ? GOLD : shade(ROBE, 1.05)));
  k.add(sheet(rows, 0), (_x, y) => (y > m.shoulder.y + 0.2 * u ? GOLD : banner), { s: [0.985, 1, 0.985] });
  // Ribs of metal hold the cloth, each ending in a point.
  for (const i of [1, 2, 3, 4, 5, 6]) {
    const line = rows.map((r) => r[i]!);
    const [a, b] = [line[2]!, line[3]!];
    k.add(sweep([...line.map((at, j) => ({ at, w: 0.006 - j * 0.0005 })), { at: [b[0] + (b[0] - a[0]) * 1.6, b[1] + (b[1] - a[1]) * 1.4, b[2] + (b[2] - a[2]) * 1.6], w: 0.001 }], { sides: 4, ends: ["open", "open"] }), GOLD, { shine: 0.6 });
  }
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "chop", shoot: "cast", stride: 0.5, own: { shoot: hurl } },
  stance: { twist: -0.05, handR: [-0.46, -0.42, 0.52], handL: [0.52, -0.02, 0.66], elbowR: [-0.8, -0.5, -0.5], elbowL: [0.7, -1, -0.1], feet: { left: 0.03, right: -0.02 } },
  dress: () => ({ tunic: ROBE, sleeve: ROBE, cuff: shade(ROBE, 1.15), belt: TRIM, legs: ROBE, boots: shade(ROBE, 0.9) }),
  covers: "none",
  robe: true,
  long: true,
  wide: true,
  head(k, f) {
    // A black circlet with two horns and a violet stone.
    inHead(k, f.m, () => {
      k.add(lathe([[0.0765, 0.028], [0.079, 0.038], [0.0765, 0.05]], 10, { ends: ["open", "open"] }), GOLD, { z: -0.005, shine: 0.8 });
      k.add(shape.gem(0.016), 0xe08aff, { y: 0.044, z: 0.076, glow: true });
      both((s) => k.add(sweep([{ at: [s * 0.052, 0.044, 0.036], w: 0.016 }, { at: [s * 0.078, 0.098, 0.044], w: 0.0135 }, { at: [s * 0.07, 0.152, 0.022], w: 0.009 }, { at: [s * 0.048, 0.19, -0.012], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), 0x6b6186, { shine: 0.4 }));
      // A thin beard.
      k.add(point([0, -0.07, 0.056], [0, -0.1, 0.066], [0, -0.15, 0.066], 0.016, { side: [1, 0, 0] }), 0xf0eef6);
    });
  },
  chest(k, f) {
    const { m } = f;
    collar(k, f);
    // An amulet that burns on a chain.
    k.group({ ry: f.trunk }, () => {
      both((s) => k.add(sweep([{ at: [s * 0.042, m.shoulder.y + 0.012, m.chest.h * 0.82], w: 0.004 }, { at: [s * 0.024, m.chest.y + 0.022, m.chest.h * 1.06], w: 0.004 }, { at: [0, m.chest.y, m.chest.h * 1.12], w: 0.004 }], { sides: 4, ends: ["open", "open"] }), GOLD, { shine: 0.7 }));
      k.add(lathe([[0.02, -0.005], [0.022, 0], [0.02, 0.005]], 8, { ends: [0, 0] }), GOLD, { y: m.chest.y - 0.012, z: m.chest.h * 1.1, rx: Math.PI / 2, shine: 0.7 });
      k.add(shape.gem(0.014), 0xe08aff, { y: m.chest.y - 0.012, z: m.chest.h * 1.1 + 0.006, glow: true });
    });
    // Pointed shoulders and a train down the back.
    both((s) => k.add(sweep([{ at: [s * m.shoulder.x * 0.4, m.shoulder.y + 0.022, 0], w: 0.05, h: 0.03 }, { at: [s * m.shoulder.x * 1.05, m.shoulder.y + 0.012, 0], w: 0.056, h: 0.03 }, { at: [s * m.shoulder.x * 1.75, m.shoulder.y + 0.034, -0.006], w: 0.004 }], { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), TRIM));
    both((s) => k.add(sweep([{ at: [s * m.shoulder.x * 0.5, m.shoulder.y + 0.046, 0], w: 0.036, h: 0.02 }, { at: [s * m.shoulder.x * 1.0, m.shoulder.y + 0.036, 0], w: 0.04, h: 0.02 }, { at: [s * m.shoulder.x * 1.56, m.shoulder.y + 0.075, -0.006], w: 0.003 }], { sides: 7, ends: ["open", "open"], side: [0, 0, 1] }), f.banner));
    cloak(k, f, (t) => (t > 0.92 ? GOLD : t > 0.74 ? f.banner : ROBE), { long: 0.94, wide: 0.85, flare: 1.45, torn: 0.02, away: 0.075 });
  },
  leg(k, f, side) {
    k.dyed((c) => (c === PRIEST_CLOTH ? ROBE : c === shade(PRIEST_CLOTH, 0.84) ? shade(ROBE, 0.84) : c), 1, () => PRIESTS.leg!(k, f, side));
    if (side < 0) return;
    // Runes that glow down the strip between the legs.
    const { waist, unit } = f.m;
    k.soft(() => 0, () => {
      for (const [i, y] of [0.8, 0.6, 0.4, 0.2].entries()) k.add(plate(i % 2 ? [[0, -0.013], [0.01, 0], [0, 0.013], [-0.01, 0]] : [[-0.011, -0.009], [0.011, -0.009], [0, 0.012]], 0.004), 0xd98aff, { y: waist.y * y, z: waist.h * (1.3 + (1 - y) * 0.78) + 0.012, rx: -0.12, s: unit, glow: true });
    });
  },
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0125 }, { at: [0.006, 0.05, 0], w: 0.0115 }, { at: [0, 0.3, 0], w: 0.014 }], { sides: 6 }), WOOD);
    // The skull: brow, jaw, empty eyes with a light in them.
    k.group({ y: 0.352 }, () => {
      k.add(sweep([{ at: [0, -0.052, 0.014], w: 0.021, h: 0.02 }, { at: [0, -0.026, 0.01], w: 0.029, h: 0.03 }, { at: [0, 0.004, 0], w: 0.042, h: 0.044 }, { at: [0, 0.034, -0.006], w: 0.032, h: 0.036 }], { sides: 8, ends: [0.002, 0.012] }), BONE);
      both((s) => {
        k.add(shape.gem(0.0135), 0xd070ff, { x: s * 0.0175, y: -0.004, z: 0.039, glow: true });
        k.add(sweep([{ at: [s * 0.012, -0.06, 0], w: 0.012 }, { at: [s * 0.054, -0.036, -0.004], w: 0.01 }, { at: [s * 0.066, 0.03, 0], w: 0.001 }], { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.7 });
      });
    });
  },
  left(k) {
    // Fire over the open palm.
    k.part("spark", [0, 0.03, 0.01], () => k.group({ y: 0.03, z: 0.01 }, () => {
      k.add(shape.rock(0.04, 1), 0xf2b8ff, { y: 0.034, glow: true });
      flame(k, [0, 0.034, 0], [0.012, 0.19, -0.03], 0.043, VIOLET_FIRE, [-0.01, 0, 0.01], 6);
      for (const [x, z, h] of [[0.03, 0.012, 0.13], [-0.03, 0.006, 0.145], [0.004, -0.03, 0.12]] as const) flame(k, [x * 0.8, 0.028, z], [x * 1.9, h, z * 1.6 - 0.014], 0.026, VIOLET_FIRE, [x * 0.35, 0, 0]);
    }));
  },
};

export const warlocks: Finished = { gait: SET.gait, build: (k: Kit, banner) => soldier(k, DARK_ELVES, SET, banner) };
