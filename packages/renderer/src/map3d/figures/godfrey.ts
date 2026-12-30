// Godfrey, the paladin (docs/art/models-3d.md, F): tall and upright in bright plate, a winged open helm, a wide white cloak to
// the ground, and a holy sword that shines along its blade.
import { type Kit, shape } from "../kit";
import { envelope } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { CREST } from "./hero-form";
import { cloak, cuirass, cuisse, face, flowing, gauntlet, greave, HALF, hoop, lock, measures, pauldron, tabard } from "./heroes-17";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";

const SKIN = 0xeab892;
const HAIR = 0xd9a441;
const BRIGHT = 0xc9d4e0;
const WHITE = 0xfaf7ee;

export const PALADIN: Race = {
  m: measures({ unit: 1.2, legs: 1.2, trunk: 1.05, wide: 1.08, waist: 0.95, deep: 1.05, head: 0.98, arm: 1.02 }),
  skin: SKIN,
  cloth: { legs: 0x8b97a6, boots: BRIGHT, belt: 0x8a5a34 },
  gear: { steel: BRIGHT },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: 0x2f5f9a, brow: shade(HAIR, 0.8), tilt: 0.06, jaw: 1.12, ears: false });
      // Fair hair that curls out under the helm.
      both((s) => { for (let i = 0; i < 3; i++) lock(k, [[s * (0.064 - i * 0.012), 0.01, -0.012 - i * 0.022], [s * (0.074 - i * 0.012), -0.05, -0.016 - i * 0.024], [s * (0.075 - i * 0.014), -0.08, -0.02 - i * 0.022], [s * (0.093 - i * 0.018), -0.09, -0.03 - i * 0.022]], 0.022, i % 2 ? HAIR : shade(HAIR, 1.12)); });
      k.add(sweep([{ at: [0, -0.1, -0.052], w: 0.05, h: 0.024 }, { at: [0, 0.01, -0.024], w: 0.068, h: 0.05 }], { sides: 9, ends: [0.01, "open"] }), HAIR);
      // An open helm with a pointed brow and cheek plates.
      k.add(lathe([[0.075, 0.02], [0.078, 0.042], [0.068, 0.076], [0.043, 0.102], [0.014, 0.114]], 16, { ends: ["open", 0.003] }), BRIGHT, { z: -0.004, shine: 0.95 });
      k.add(lathe([[0.077, 0.016], [0.083, 0.024], [0.082, 0.036], [0.077, 0.042]], 16, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.8 });
      k.add(plate([[0, 0.006], [0.017, 0.03], [0.009, 0.062], [0, 0.078], [-0.009, 0.062], [-0.017, 0.03]], 0.01, 0.003), GOLD, { z: 0.079, rx: -0.18, shine: 0.85 });
      k.add(sweep([0.35, 0.8, 1.3, 1.8, 2.35, 3].map((a) => ({ at: [0, 0.03 + Math.sin(a) * 0.087, -0.004 + Math.cos(a) * 0.082] as V3, w: 0.007, h: 0.011 })), { sides: 5, ends: [0.002, 0.002] }), GOLD, { shine: 0.8 });
      both((s) => {
        k.add(sheet([[[s * 0.074, 0.022, 0.034], [s * 0.081, 0.022, 0.002], [s * 0.078, 0.022, -0.03]], [[s * 0.066, -0.028, 0.044], [s * 0.076, -0.028, 0.008], [s * 0.074, -0.022, -0.02]], [[s * 0.047, -0.07, 0.044], [s * 0.057, -0.064, 0.022], [s * 0.064, -0.044, 0]]], 0.006), BRIGHT, { shine: 0.9 });
        // A wing of three feathers on each side.
        for (let i = 0; i < 4; i++) k.group({ x: s * 0.083, y: 0.028, z: 0.004, rx: -0.42 - i * 0.36, rz: -s * (0.26 - i * 0.02) }, () => k.add(sweep([{ at: [0, 0, 0], w: 0.006, h: 0.013 }, { at: [0, 0.07 - i * 0.009, 0], w: 0.0075, h: 0.022 }, { at: [0, 0.142 - i * 0.022, -0.008], w: 0.002, h: 0.003 }], { sides: 5, ends: [0.002, 0.002] }), WHITE, { shine: 0.1 }));
        k.add(lathe([[0.019, 0], [0.014, 0.008], [0.004, 0.012]], 9, { ends: ["open", 0.002] }), GOLD, { x: s * 0.08, y: 0.028, z: 0.006, rz: -s * HALF, shine: 0.85 });
      });
    });
  },
  trunk: (k, m) => cuirass(k, m, { plate: BRIGHT, lames: 3, flare: 1.32, ridge: 0.12, belt: 0x8a5a34 }),
  hand: (k, m, at, from) => gauntlet(k, m, at, from, BRIGHT, GOLD, 1.08),
  foot: (k, m, ankle, knee) => greave(k, m, ankle, knee, BRIGHT, GOLD, { toe: 1.2 }),
};

export const GAIT = flowing({ walk: "march", strike: "slash" }, { idle: (p) => { const k = envelope(p, 1, 0.4); return { armR: { rx: -0.3 * k, ry: 0.35 * k }, weapon: { rx: 0.45 * k, rz: -0.1 * k } }; } });
export const KIT: EquipmentSet = {
  gait: GAIT,
  // At rest the sword is up beside the head, the other fist on the hip.
  stance: { twist: -0.16, handR: [-0.52, -0.22, 0.56], handL: [0.12, -0.73, 0.18], elbowR: [-0.8, -0.7, -0.3], elbowL: [1, 0.1, -0.5], feet: { left: 0.05, right: -0.035 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    both((s) => pauldron(k, f, s, { plate: BRIGHT, size: 1.05 }));
    // A sun and cross on the breast.
    k.group({ y: m.chest.y + 0.012, z: m.chest.h * 1.22, s: 1.15 }, () => {
      k.add(plate([[-0.008, -0.045], [0.008, -0.045], [0.006, -0.006], [0.03, -0.008], [0.03, 0.008], [0.006, 0.006], [0.008, 0.032], [-0.008, 0.032], [-0.006, 0.006], [-0.03, 0.008], [-0.03, -0.008], [-0.006, -0.006]], 0.007, 0.002), GOLD, { shine: 0.8 });
      k.add(hoop(0.018, 0.0032, 12), GOLD, { shine: 0.8 });
    });
    tabard(k, m, (x, y) => (Math.abs(x) > 0.05 || y < m.waist.y - 0.135 ? GOLD : banner), { wide: 0.054, long: 0.15, point: 0.03 });
    // White outside, and a broad band of the owner's colour over a gold edge.
    cloak(k, m, { colour: WHITE, lining: banner, pattern: (a, t) => (t > 0.94 || Math.abs(a) > 0.92 ? GOLD : t > 0.7 ? banner : WHITE), end: 0.035, hem: 0.27, back: 0.14, depth: 0.019, wrap: 0.075, crest: { outline: CREST.sun, colour: GOLD, at: 0.4, size: 0.062 } });
    k.add(sweep([[-0.13, 0.026, -0.03], [-0.09, 0.052, -0.066], [0, 0.058, -0.08], [0.09, 0.052, -0.066], [0.13, 0.026, -0.03]].map(([x, y, z]) => ({ at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.021 })), { sides: 7, ends: [0.012, 0.012], side: [0, 1, 0] }), WHITE);
    both((s) => k.add(shape.ball(0.017, 8), GOLD, { x: s * 0.088, y: m.shoulder.y + 0.022, z: m.chest.h * 0.86, s: [1, 1, 0.6], shine: 0.85 }));
  },
  leg: (k, f, s) => cuisse(k, f, s, BRIGHT),
  weapon(k) {
    k.group({ rx: 0.16, rz: 0.12 }, () => {
      // Broad flat blade: the core is light itself.
      const w = 0.026;
      const edge = (s: number): V3[] => [[s * w, 0.05, 0], [s * w * 0.93, 0.22, 0], [s * w * 0.82, 0.36, 0], [0, 0.44, 0]];
      const core = (s: number, z: number): V3[] => [[s * 0.011, 0.05, z], [s * 0.01, 0.22, z], [s * 0.0085, 0.36, z * 0.9], [0, 0.42, 0]];
      for (const z of [0.0085, -0.0085]) {
        k.add(sheet([edge(-1), core(-1, z)], 0), 0xf2f8ff, { facet: true, shine: 0.95 });
        k.add(sheet([core(1, z), edge(1)], 0), 0xf2f8ff, { facet: true, shine: 0.95 });
        k.add(sheet([core(-1, z * 1.02), core(1, z * 1.02)], 0), (_x, y) => (y > 0.3 ? 0xffffff : 0xcfeaff), { glow: true });
      }
      k.add(sweep([{ at: [-0.075, 0.056, 0], w: 0.013 }, { at: [-0.05, 0.042, 0], w: 0.0095 }, { at: [0, 0.04, 0], w: 0.014 }, { at: [0.05, 0.042, 0], w: 0.0095 }, { at: [0.075, 0.056, 0], w: 0.013 }], { sides: 7, ends: [0.006, 0.006], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      k.add(shape.rock(0.013, 1), 0xd8f0ff, { y: 0.042, z: 0.013, glow: true });
      k.add(lathe([[0.0105, -0.05], [0.0125, -0.02], [0.0105, 0.034]], 8), 0x3e5f9a);
      k.add(shape.ball(0.0185, 8), GOLD, { y: -0.062, shine: 0.85 });
    });
  },
};

export const godfrey = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, PALADIN, KIT, banner) };
