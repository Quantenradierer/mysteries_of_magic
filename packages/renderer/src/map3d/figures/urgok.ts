// Urgok, the orc hero (docs/art/models-3d.md, F): hunched in black iron full of spikes, a red crest of hair, tusks ringed with
// gold, a jagged cleaver of an axe and a small one to throw.
import { type Kit, shape } from "../kit";
import type { Gait } from "../rig";
import { lathe, plate, sweep } from "../shapes";
import { throwAndStrike, throwingAxe } from "./axe-throw";
import { inHead, mix, point } from "./body";
import { CREST as SIGNS, drape } from "./hero-form";
import { bracer, hand, person, tabard } from "./hero-kit-14";
import { both, DARK_LEATHER, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0x7fb043;
const IRON = 0x767b86;
const EDGE = 0xa3a9b4;
const SPIKE = 0xd9d4c8;
const CREST = 0xd2402a;
const HALF = Math.PI / 2;

const spike = (k: Kit, x: number, y: number, z: number, long: number, r: number, turn: { rx?: number; rz?: number } = {}): void =>
  void k.group({ x, y, z, ...turn }, () => {
    k.add(shape.cone(r, long, 6), SPIKE, { y: long / 2, shine: 0.6 });
    k.add(lathe([[r * 1.25, -0.006], [r * 1.05, 0.008]], 7, { ends: ["open", 0] }), GOLD, { shine: 0.75 });
  });

const BODY: Race = {
  m: person({ s: 1.34, legs: 0.86, torso: 1.02, reach: 1.22, shoulder: 0.134, chest: [0.12, 0.092], waist: [0.092, 0.074], hip: 0.062, head: 0.071, headZ: 0.078, arm: 1.5, leg: 1.45, lean: 0.03, neck: 0.07 }),
  skin: SKIN,
  cloth: { legs: 0x6c6a70, boots: IRON, belt: 0x5f4430 },
  wears: { sleeve: SKIN, cuff: SKIN },
  head(k, m) {
    inHead(k, m, () => {
      // A wedge of a head: the jaw is its widest part.
      k.add(sweep([{ at: [0, -0.088, 0.034], w: 0.042, h: 0.036 }, { at: [0, -0.06, 0.028], w: 0.074, h: 0.061 }, { at: [0, -0.024, 0.014], w: 0.072, h: 0.064 }, { at: [0, 0.022, 0], w: 0.064, h: 0.066 }, { at: [0, 0.056, -0.006], w: 0.046, h: 0.052 }], { sides: 14, ends: [0.008, 0.014] }), SKIN);
      k.add(sweep([{ at: [0, -0.12, -0.05], w: 0.068 }, { at: [0, -0.02, -0.014], w: 0.058 }], { sides: 10, ends: ["open", "open"] }), shade(SKIN, 0.86));
      k.add(sweep([{ at: [0, 0.006, 0.066], w: 0.012 }, { at: [0, -0.012, 0.082], w: 0.017 }, { at: [0, -0.024, 0.076], w: 0.023, h: 0.012 }], { sides: 7, ends: ["open", 0.005] }), shade(SKIN, 0.88));
      k.add(sweep([{ at: [-0.062, 0.022, 0.04], w: 0.009 }, { at: [-0.032, 0.031, 0.064], w: 0.0125 }, { at: [0, 0.016, 0.073], w: 0.011 }, { at: [0.032, 0.031, 0.064], w: 0.0125 }, { at: [0.062, 0.022, 0.04], w: 0.009 }], { sides: 6, side: [0, 1, 0], ends: [0.004, 0.004] }), shade(SKIN, 0.76));
      // Teeth along an underbite.
      k.add(sweep([{ at: [-0.046, -0.05, 0.062], w: 0.005 }, { at: [0, -0.053, 0.09], w: 0.006 }, { at: [0.046, -0.05, 0.062], w: 0.005 }], { sides: 5, side: [0, 1, 0] }), 0x4a2f26);
      for (const x of [-0.013, 0.013]) k.add(shape.cone(0.006, 0.016, 4), SPIKE, { x, y: -0.044, z: 0.09 });
      both((s) => {
        k.add(shape.ball(0.0135, 8), 0xffc62e, { x: s * 0.0285, y: 0.006, z: 0.0655, s: [1.1, 1, 0.6] });
        k.add(shape.gem(0.0058), 0x2a1510, { x: s * 0.0275, y: 0.005, z: 0.0745 });
        k.add(sweep([{ at: [s * 0.036, -0.072, 0.074], w: 0.0125 }, { at: [s * 0.045, -0.046, 0.092], w: 0.012 }, { at: [s * 0.049, -0.022, 0.095], w: 0.008 }, { at: [s * 0.048, 0.0, 0.088], w: 0.001 }], { sides: 7, ends: ["open", "open"] }), 0xf6ecd2, { shine: 0.3 });
        k.add(sweep([{ at: [s * 0.0445, -0.05, 0.09], w: 0.015 }, { at: [s * 0.046, -0.038, 0.093], w: 0.0145 }], { sides: 8, ends: [0, 0] }), GOLD, { shine: 0.8 });
        k.add(point([s * 0.058, -0.008, -0.004], [s * 0.11, 0.012, -0.024], [s * 0.166, 0.026, -0.05], 0.029, { flat: 0.4, full: 0.78, sides: 6 }), shade(SKIN, 0.94));
        k.add(lathe([[0.013, -0.003], [0.013, 0.003]], 8, { ends: [0, 0] }), GOLD, { x: s * 0.118, y: -0.012, z: -0.022, rx: HALF, shine: 0.8 });
      });
      // The crest: blades of red hair from the brow to the neck.
      for (let i = 0; i < 8; i++) {
        const a = 0.95 - i * 0.36;
        const [y, z] = [0.006 + Math.cos(a) * 0.066, -0.006 + Math.sin(a) * 0.066];
        const long = 0.075 + Math.sin(((i + 1) / 9) * Math.PI) * 0.05;
        k.group({ y, z, rx: a - 0.25 }, () => k.add(sweep([{ at: [0, -0.012, 0], w: 0.016, h: 0.026 }, { at: [0, long * 0.45, -0.004], w: 0.0135, h: 0.027 }, { at: [0, long, -0.022], w: 0.002, h: 0.003 }], { sides: 6, ends: ["open", 0.002] }), (_x, h) => (h > long * 0.4 ? shade(CREST, 1.12) : shade(CREST, 0.78))));
      }
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
    const hem = w.y - 0.085 * u;
    k.add(sweep([{ at: [0, hem, 0], w: w.w * 1.36, h: w.h * 1.42 }, { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.2, h: w.h * 1.2 }, { at: [0, w.y + 0.01, 0], w: w.w, h: w.h }], { sides: 14, ends: [0.006, "open"], square: 2.3 }), (_x, y) => (y < hem + 0.012 ? DARK_LEATHER : 0x7d6a58));
    // The iron: three bands over the belly under a barrel of a breastplate.
    for (let i = 0; i < 3; i++) {
      const y = w.y + (0.006 + i * 0.021) * u;
      const g = 1.04 + i * 0.085;
      k.add(sweep([{ at: [0, y, lean * i * 0.2], w: w.w * g, h: w.h * g }, { at: [0, y + 0.024 * u, lean * i * 0.2], w: w.w * (g + 0.03), h: w.h * (g + 0.03) }], { sides: 14, ends: [0, 0], square: 2.3 }), i % 2 ? EDGE : IRON, { shine: 0.75 });
    }
    k.add(sweep([{ at: [0, c.y - 0.022 * u, lean * 0.7], w: c.w * 0.98, h: c.h * 0.98 }, { at: [0, c.y + 0.008, lean], w: c.w * 1.05, h: c.h * 1.08 }, { at: [0, s.y + 0.004, lean], w: c.w * 0.98, h: c.h * 0.95 }, { at: [0, s.y + 0.04 * u, lean * 1.2], w: 0.072 * u, h: 0.06 * u }], { sides: 16, ends: [0, 0], square: 2.4 }), IRON, { shine: 0.8 });
    k.add(sweep([{ at: [0, c.y - 0.03 * u, lean * 0.7], w: c.w * 1.01, h: c.h * 1.01 }, { at: [0, c.y - 0.016 * u, lean * 0.7], w: c.w * 1.03, h: c.h * 1.04 }], { sides: 16, ends: [0, 0], square: 2.4 }), GOLD, { shine: 0.75 });
    k.add(lathe([[1.03, -0.017 * u], [1.03, 0.012 * u]], 14, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: w.y, s: [w.w * 1.1, 1, w.h * 1.12] });
    // A gorget with spikes round the neck.
    k.add(sweep([{ at: [0, s.y + 0.022 * u, lean * 1.1], w: 0.086 * u, h: 0.074 * u }, { at: [0, s.y + 0.05 * u, lean * 1.15], w: 0.092 * u, h: 0.079 * u }], { sides: 14, ends: ["open", 0] }), EDGE, { shine: 0.8 });
    for (const a of [0.9, 1.6, 2.3, 3.1416, 3.98, 4.68, 5.38]) spike(k, Math.sin(a) * 0.09 * u, s.y + 0.038 * u, lean * 1.1 + Math.cos(a) * 0.077 * u, 0.038, 0.0095, { rx: Math.cos(a) * 1.0, rz: -Math.sin(a) * 1.0 });
  },
  hand(k, m, at, from) {
    hand(k, SKIN, 0.0335 * m.unit, at, Math.sign(at[0]));
    bracer(k, at, from, 0.24, 0.84, 0.0285 * m.arm, IRON, 0.8, 1.1);
    bracer(k, at, from, 0.22, 0.31, 0.031 * m.arm, GOLD, 0.75, 0.86);
    const [x, y, z] = mix(at, from, 0.55);
    for (const i of [0, 1]) spike(k, x + Math.sign(x) * 0.036, y - i * 0.0, z - 0.02 + i * 0.045, 0.05, 0.0125, { rz: -Math.sign(x) * 1.25 });
  },
  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    k.add(sweep([{ at: [x, y - 0.014, z], w: 0.031 * m.leg }, { at: mix(ankle, knee, 0.55), w: 0.036 * m.leg }, { at: knee, w: 0.035 * m.leg }], { sides: 10, ends: ["open", 0.01] }), IRON, { shine: 0.75 });
    spike(k, knee[0], knee[1] + 0.004, knee[2] + 0.034 * m.leg, 0.055, 0.02, { rx: 1.2 });
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.3, s: m.unit }, () => {
      k.add(sweep([{ at: [0, 0.026, -0.034], w: 0.032, h: 0.026 }, { at: [0, 0.03, 0.006], w: 0.04, h: 0.03 }, { at: [0, 0.02, 0.054], w: 0.042, h: 0.02 }], { sides: 10, ends: [0.01, 0.012], square: 2.6 }), shade(IRON, 0.92), { shine: 0.75 });
      for (const i of [-1, 0, 1]) k.add(shape.cone(0.0115, 0.042, 5), SPIKE, { x: i * 0.024, y: 0.014, z: 0.076 - Math.abs(i) * 0.006, rx: HALF, shine: 0.6 });
    });
  },
};

const GAIT: Gait = { walk: "march", strike: "slash" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.12, handR: [-0.6, -0.6, 0.42], handL: [0.6, -0.66, 0.36], elbowR: [-1, 0.1, -0.6], elbowL: [1, 0.1, -0.6], feet: { left: 0.05, right: -0.04 } },
  dress: () => ({}),
  covers: "none",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    // A torn war cloth hangs from the back plate, marked by claws.
    drape(k, { y: m.shoulder.y + 0.012, end: m.waist.y - 0.06, top: m.shoulder.x * 0.72, hem: m.shoulder.x * 1.12, z: m.chest.h * 1.06, back: 0.07, wrap: [0.03, 0.05], folds: 3, depth: 0.012, torn: 0.04, colour: banner, trim: GOLD, edge: 0.08, lining: DARK_LEATHER, crest: { outline: SIGNS.claw, colour: GOLD, at: 0.48, size: 0.06 } });
    // Shoulder pieces like upturned pots, three spikes on each.
    both((s) => k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.02, z: 0, rz: -s * 0.32 }, () => {
      for (const i of [1, 0]) {
        k.add(sweep([{ at: [s * i * 0.012, -0.03 - i * 0.03, 0], w: 0.066 * u, h: 0.07 * u }, { at: [s * i * 0.008, 0.0 - i * 0.026, 0], w: 0.063 * u, h: 0.066 * u }, { at: [0, 0.034 - i * 0.026, 0], w: 0.036 * u, h: 0.038 * u }], { sides: 12, ends: ["open", 0.01] }), i ? shade(IRON, 0.9) : IRON, { shine: 0.8 });
        k.add(sweep([{ at: [s * i * 0.012, -0.036 - i * 0.03, 0], w: 0.068 * u, h: 0.072 * u }, { at: [s * i * 0.012, -0.024 - i * 0.03, 0], w: 0.068 * u, h: 0.072 * u }], { sides: 12, ends: ["open", "open"] }), i ? EDGE : GOLD, { shine: 0.75 });
      }
      spike(k, s * 0.012, 0.036, 0, 0.115, 0.021, { rz: -s * 0.1 });
      spike(k, s * 0.03, 0.018, 0.045, 0.075, 0.017, { rx: 0.75, rz: -s * 0.3 });
      spike(k, s * 0.03, 0.018, -0.045, 0.075, 0.017, { rx: -0.75, rz: -s * 0.3 });
    }));
    // A row of spikes down the breastplate, a skull for a buckle, and the owner's colour before and behind.
    for (const x of [-0.05, 0, 0.05]) spike(k, x * u, m.chest.y + (0.016 - Math.abs(x) * 0.15) * u, m.chest.h * (1.06 - Math.abs(x) * 1.6), 0.042, 0.0155, { rx: HALF });
    tabard(k, f, banner, { half: 0.044, long: 0.15, z: 1.36, trim: GOLD, tip: 0.0 });
    tabard(k, f, banner, { half: 0.052, long: 0.15, z: 1.36, back: true, trim: GOLD, tip: 0.0 });
    k.group({ y: m.waist.y, z: m.waist.h * 1.2 - 0.022 * u, s: u }, () => {
      k.add(sweep([{ at: [0, -0.026, 0], w: 0.014, h: 0.012 }, { at: [0, -0.008, 0], w: 0.02, h: 0.016 }, { at: [0, 0.014, 0], w: 0.027, h: 0.02 }], { sides: 8, ends: [0.004, 0.012] }), GOLD, { shine: 0.75, z: 0.012 });
      both((s) => k.add(shape.gem(0.0072), 0x2a1d18, { x: s * 0.01, y: 0.006, z: 0.031 }));
    });
  },
  weapon(k) {
    // A jagged cleaver with a hook behind.
    k.group({ rx: 0.3, rz: 0.1, ry: 0.35 }, () => {
      k.add(lathe([[0.017, -0.11], [0.014, 0], [0.017, 0.27]], 8), 0x8a6848);
      for (const y of [-0.05, -0.01, 0.03, 0.12]) k.add(lathe([[0.019, y - 0.008], [0.019, y + 0.008]], 8, { ends: ["open", "open"] }), 0x6b4a34);
      spike(k, 0, -0.11, 0, 0.05, 0.015, { rx: Math.PI });
      k.add(plate([[0.008, 0.15], [0.052, 0.125], [0.075, 0.08], [0.11, 0.1], [0.145, 0.085], [0.15, 0.135], [0.17, 0.165], [0.152, 0.2], [0.168, 0.245], [0.14, 0.275], [0.145, 0.33], [0.08, 0.3], [0.04, 0.27], [0.008, 0.262]], 0.028, 0.01), (x) => (x > 0.125 ? 0xdfe3e8 : EDGE), { ry: Math.PI, shine: 0.85 });
      k.add(sweep([{ at: [0.01, 0.21, 0], w: 0.024, h: 0.012 }, { at: [0.06, 0.222, 0], w: 0.017, h: 0.01 }, { at: [0.1, 0.178, 0], w: 0.002, h: 0.002 }], { sides: 6, ends: ["open", 0.002], side: [0, 1, 0] }), EDGE, { shine: 0.85 });
      for (const y of [0.165, 0.245]) k.add(lathe([[0.023, y - 0.012], [0.025, y], [0.023, y + 0.012]], 9, { ends: [0, 0] }), GOLD, { shine: 0.8 });
      spike(k, 0, 0.27, 0, 0.055, 0.0165);
    });
  },
  left: (k) => throwingAxe(k, EDGE, 0xdfe3e8, 0x8a6848, GOLD),
};

export const URGOK: Finished = { gait: { ...GAIT, own: { strike: throwAndStrike(GAIT) } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
