// Morte, the black knight (docs/art/models-3d.md, F): broad and still in black plate, a closed flat-topped helm with red eyes
// and a tall plume, both hands on a great dark sword that stands before him on its point.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { CREST } from "./hero-form";
import { blade, cloak, cuirass, cuisse, flowing, gauntlet, greave, measures, pauldron, tabard } from "./heroes-17";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";

const BLACK = 0x434853;
const DULL = 0xd6a445;
const EYES = 0xff5030;

export const KNIGHT: Race = {
  m: measures({ unit: 1.24, legs: 1.02, trunk: 1.06, wide: 1.26, waist: 1.12, deep: 1.18, head: 0.98, arm: 1.2, leg: 1.18, arms: 1.06 }),
  skin: BLACK,
  cloth: { legs: 0x383c46, boots: BLACK, belt: 0x5a4636 },
  gear: { steel: BLACK },
  head(k, m) {
    inHead(k, m, () => {
      // A great helm, nearly a bucket: it widens to the eyes and draws in to a keel at the chin.
      k.add(sweep([{ at: [0, -0.112, 0.012], w: 0.056, h: 0.062 }, { at: [0, -0.07, 0.008], w: 0.068, h: 0.078 }, { at: [0, 0.0, 0.002], w: 0.076, h: 0.084 }, { at: [0, 0.06, -0.002], w: 0.072, h: 0.077 }, { at: [0, 0.088, -0.004], w: 0.058, h: 0.06 }], { sides: 14, ends: [0, 0.012] }), BLACK, { shine: 0.92 });
      k.add(lathe([[1, -0.007], [1.05, 0], [1, 0.007]], 14, { ends: ["open", "open"] }), DULL, { y: 0.074, z: -0.003, s: [0.07, 1, 0.074], shine: 0.75 });
      // The eye slit, dark with two embers, and a ridge with breath holes under it.
      k.add(sweep([-1, -0.5, 0, 0.5, 1].map((a) => ({ at: [Math.sin(a * 0.95) * 0.077, 0.006 + Math.abs(a) * 0.006, 0.002 + Math.cos(a * 0.95) * 0.085] as V3, w: 0.011 - Math.abs(a) * 0.003, h: 0.004 })), { sides: 4, ends: [0, 0], side: [0, 1, 0] }), 0x15151a);
      both((s) => {
        k.add(sweep([{ at: [s * 0.012, 0.003, 0.0895], w: 0.004 }, { at: [s * 0.026, 0.007, 0.0855], w: 0.0062 }, { at: [s * 0.042, 0.014, 0.0775], w: 0.002 }], { sides: 5, side: [0, 1, 0] }), EYES, { glow: true });
        k.add(sheet([[[s * 0.006, 0.016, 0.0905], [s * 0.05, 0.03, 0.073], [s * 0.078, 0.034, 0.022]], [[s * 0.006, 0.027, 0.0905], [s * 0.05, 0.043, 0.073], [s * 0.078, 0.045, 0.022]]], 0.005), DULL, { shine: 0.75 });
        for (let i = 0; i < 3; i++) k.add(shape.gem(0.0052), 0x15151a, { x: s * (0.017 + (i % 2) * 0.012), y: -0.034 - i * 0.017, z: 0.0825 - i * 0.004 });
      });
      k.add(sweep([{ at: [0, 0.03, 0.084], w: 0.006, h: 0.006 }, { at: [0, -0.04, 0.0915], w: 0.007, h: 0.008 }, { at: [0, -0.108, 0.075], w: 0.005, h: 0.006 }], { sides: 5, ends: [0.002, 0.002] }), DULL, { shine: 0.75 });
    });
  },
  trunk: (k, m) => cuirass(k, m, { plate: BLACK, edge: DULL, lames: 4, flare: 1.4, ridge: 0.2, belt: 0x5a4636, gorget: 1.18 }),
  hand: (k, m, at, from) => gauntlet(k, m, at, from, BLACK, DULL, 1.15),
  foot: (k, m, ankle, knee) => greave(k, m, ankle, knee, BLACK, DULL, { toe: 1.6 }),
};

// The sword stands on its point, so for a blow it first swings up over the front.
export const GAIT = flowing(
  { walk: "march", strike: "slash" },
  {
    walk: (k) => ({ weapon: { rx: -0.75 * k }, armR: { rx: -0.15 * k } }),
    strike: (p) => ({ weapon: { rx: -Math.PI * curve(p, [[0, 0], [0.34, 1], [0.7, 1], [1, 0]]) }, armR: { rx: -0.3 * curve(p, [[0, 0], [0.34, 1], [0.56, 0], [1, 0]]), rz: -0.45 * curve(p, [[0, 0], [0.34, 1], [0.56, 0], [1, 0]]) } }),
    idle: (p) => ({ weapon: { rx: 0.22 * curve(p, [[0, 0], [0.4, 1], [0.6, 1], [1, 0]]) } }),
  },
);
export const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: 0, handR: [0.55, -0.5, 0.56], onShaft: [0.04, 0.27, 0.0], handL: [-0.4, -0.2, 0.6], elbowR: [-1, -0.7, 0.1], elbowL: [1, -0.6, 0.1], feet: { left: 0.015, right: 0.0 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    // The plume: a fall of hair in the owner's colour, high over the helm and down the back.
    inHead(k, f.m, () => {
      k.add(lathe([[0.017, 0.092], [0.02, 0.104], [0.012, 0.122]], 8), DULL, { z: -0.006, shine: 0.75 });
      for (const [x, far, w] of [[0, 1, 0.024], [0.016, 0.9, 0.019], [-0.016, 0.9, 0.019]] as const) k.add(sweep([{ at: [x * 0.3, 0.112, -0.004], w: w * 0.4 }, { at: [x * 0.8, 0.166 * (0.9 + far * 0.1), -0.03], w }, { at: [x * 1.4, 0.158, -0.092 * far], w: w * 1.15 }, { at: [x * 1.7, 0.088, -0.142 * far], w: w * 1.05 }, { at: [x * 1.8, 0.0, -0.158 * far], w: w * 0.7 }, { at: [x * 1.5, -0.066, -0.15 * far], w: 0.003 }], { sides: 7, ends: [0.004, 0.004] }), x ? shade(f.banner, 0.84) : f.banner);
    });
  },
  chest(k, f) {
    const { m, banner } = f;
    both((s) => {
      pauldron(k, f, s, { plate: BLACK, edge: DULL, lames: 4, size: 1.2, out: 0.3 });
      // An upright plate guards each side of the neck.
      k.add(sheet([-0.9, -0.3, 0.3, 0.9].map((a): V3[] => [[s * (0.074 + Math.cos(a) * 0.03), m.shoulder.y + 0.036, Math.sin(a) * 0.066], [s * (0.09 + Math.cos(a) * 0.034), m.shoulder.y + 0.09 - Math.abs(a) * 0.02, Math.sin(a) * 0.072]]), 0.007), BLACK, { shine: 0.9 });
    });
    // A black sword of gold on the breast.
    k.group({ y: m.chest.y + 0.004, z: m.chest.h * 1.31, s: 0.036 }, () => k.add(plate(CREST.sword[0]!, 0.2, 0.05), DULL, { shine: 0.8 }));
    tabard(k, m, (x) => (Math.abs(x) > 0.052 ? DULL : banner), { wide: 0.058, long: 0.165, out: 1.5, point: 0.04 });
    // A black cloak with a torn hem, under a thick roll of fur.
    k.add(sweep([[-0.15, 0.03, -0.03], [-0.1, 0.05, -0.08], [0, 0.056, -0.098], [0.1, 0.05, -0.08], [0.15, 0.03, -0.03]].map(([x, y, z]) => ({ at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.028 })), { sides: 7, ends: [0.014, 0.014], side: [0, 1, 0] }), 0x5a5260);
    cloak(k, m, { colour: 0x57505f, trim: DULL, edge: 0.05, lining: 0x9c3038, end: 0.04, hem: 0.24, back: 0.12, depth: 0.019, torn: 0.05, wrap: 0.05, crest: { outline: CREST.sword, colour: DULL, at: 0.5, size: 0.06 } });
  },
  leg: (k, f, s) => cuisse(k, f, s, BLACK, DULL),
  weapon(k, f) {
    const long = f.handR[1] / f.m.unit - 0.012;
    k.group({ rx: Math.PI }, () => {
      blade(k, 0.062, long - 0.062, 0.036, 0x5d6472, 0xaab3c2, 0.8);
      // Embers glow in the groove.
      k.add(plate([[-0.0075, 0.09], [0.0075, 0.09], [0.006, 0.26], [0, 0.31], [-0.006, 0.26]], 0.0165, 0.001), EYES, { glow: true });
      k.add(sweep([{ at: [-0.115, 0.082, 0], w: 0.004 }, { at: [-0.085, 0.066, 0], w: 0.014 }, { at: [0, 0.056, 0], w: 0.018 }, { at: [0.085, 0.066, 0], w: 0.014 }, { at: [0.115, 0.082, 0], w: 0.004 }], { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] }), 0x4a4d57, { shine: 0.9 });
      k.add(plate([[0, -0.026], [0.02, 0], [0, 0.026], [-0.02, 0]], 0.045, 0.006), DULL, { y: 0.058, shine: 0.8 });
      k.add(shape.gem(0.011), EYES, { y: 0.058, z: -0.024, s: [1, 1.3, 0.6], glow: true });
      k.add(lathe([[0.0125, -0.09], [0.0145, -0.03], [0.0125, 0.045]], 8), 0x5a4030);
      k.add(shape.rock(0.023, 1), DULL, { y: -0.103, shine: 0.8 });
    });
  },
};

export const morte = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, KNIGHT, KIT, banner) };
