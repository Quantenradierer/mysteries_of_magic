// Gabriel, the chosen (docs/art/models-3d.md, F): bare-headed, with a great golden beard, in white plate edged with gold, a halo
// of light behind his head and a heavy glowing hammer. No cloak: a sash in the owner's colour.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { CREST, hair } from "./hero-form";
import { cuirass, cuisse, face, flowing, gauntlet, greave, HALF, hoop, lock, measures, pauldron, tabard } from "./heroes-17";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier, STEEL } from "./soldier";

const SKIN = 0xd99c74;
const HAIR = 0xc9742c;
const WHITE = 0xf3efe6;
const LIGHT = 0xfff3bc;

const CHOSEN: Race = {
  m: measures({ unit: 1.24, legs: 1.08, trunk: 1.08, wide: 1.2, waist: 1.02, deep: 1.14, head: 1.0, arm: 1.2, leg: 1.12 }),
  skin: SKIN,
  cloth: { legs: 0xc9bfa6, boots: WHITE, belt: 0x9a6a34 },
  gear: { steel: WHITE },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, eye: 0x3a78b0, brow: shade(HAIR, 0.8), tilt: 0.16, jaw: 1.2, nose: 1.1, neck: 0.04 });
      // Hair swept back from the brow to the neck, a gold band round it.
      hair(k, [{ at: [0, -0.125, -0.07], w: 0.05, h: 0.02 }, { at: [0, -0.07, -0.056], w: 0.073, h: 0.038 }, { at: [0, -0.01, -0.034], w: 0.076, h: 0.055 }, { at: [0, 0.035, -0.014], w: 0.077, h: 0.072 }, { at: [0, 0.078, -0.012], w: 0.062, h: 0.066 }, { at: [0, 0.104, -0.018], w: 0.026, h: 0.032 }], HAIR, { sides: 20, steps: 7, depth: 0.12, tips: 0.026, light: 1.16 });
      for (let i = -1; i <= 1; i++) lock(k, [[i * 0.024, 0.05, 0.057 - Math.abs(i) * 0.008], [i * 0.031, 0.083, 0.05 - Math.abs(i) * 0.008], [i * 0.034, 0.105, 0.012], [i * 0.03, 0.103, -0.04], [i * 0.024, 0.07, -0.078]], 0.0165, i ? shade(HAIR, 1.14) : HAIR, { tip: 0.1 });
      k.add(lathe([[0.98, 0.022], [1.03, 0.031], [0.98, 0.041]], 16, { ends: ["open", "open"] }), GOLD, { z: -0.013, s: [0.079, 1, 0.084], shine: 0.85 });
      both((s) => {
        lock(k, [[s * 0.063, 0.01, 0.02], [s * 0.062, -0.04, 0.036], [s * 0.05, -0.088, 0.056], [s * 0.036, -0.14, 0.074]], 0.023, HAIR);
        lock(k, [[s * 0.002, -0.032, 0.076], [s * 0.026, -0.043, 0.075], [s * 0.048, -0.07, 0.066], [s * 0.054, -0.1, 0.066]], 0.013, shade(HAIR, 1.2), { side: [0, 1, 0] });
      });
      lock(k, [[0, -0.056, 0.05], [0, -0.09, 0.07], [0, -0.14, 0.084], [0, -0.196, 0.082], [0, -0.225, 0.074]], 0.034, shade(HAIR, 1.08), { sides: 8 });
      k.add(lathe([[0.02, -0.009], [0.023, 0], [0.02, 0.009]], 8), GOLD, { y: -0.186, z: 0.082, rx: 0.1, shine: 0.85 });
      // The halo: a bright ring with rays, a little behind him.
      k.group({ y: 0.03, z: -0.115 }, () => k.part("x2", [0, 0, 0], () => {
        k.add(hoop(0.142, 0.0072, 24), LIGHT, { glow: true });
        k.add(hoop(0.12, 0.0026, 20), 0xffd86a, { glow: true });
        for (let i = 0; i < 12; i++) k.group({ rz: (i / 12) * Math.PI * 2 }, () => k.add(sweep([{ at: [0, 0.152, 0], w: 0.0085, h: 0.003 }, { at: [0, i % 2 ? 0.174 : 0.196, 0], w: 0.001 }], { sides: 4, ends: [0, "open"] }), 0xffe08a, { glow: true }));
      }));
    });
  },
  trunk: (k, m) => cuirass(k, m, { plate: WHITE, lames: 3, flare: 1.3, ridge: 0.12, belt: 0x9a6a34, gorget: 1.05 }),
  hand: (k, m, at, from) => gauntlet(k, m, at, from, WHITE, GOLD, 1.1),
  foot: (k, m, ankle, knee) => greave(k, m, ankle, knee, WHITE, GOLD, { toe: 0.7 }),
};

// The halo (`x2`) swells with a blow; the cloth behind him is `x1`.
const GAIT = flowing({ walk: "march", strike: "chop" }, {
  strike: (p) => ({ x2: { s: curve(p, [[0, 1], [0.38, 1.1], [0.58, 1.3], [1, 1]]) }, armR: { rz: curve(p, [[0, 0], [0.38, -0.35], [0.6, 0], [1, 0]]) } }),
  idle: (p) => ({ x2: { s: 1 + envelope(p, 1, 0.45) * 0.22, rz: Math.sin(p * TAU) * envelope(p, 1, 0.25) * 0.26 } }),
});
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.14, handR: [-0.44, -0.4, 0.6], handL: [0.06, -0.58, 0.55], elbowR: [-1, -0.5, -0.1], elbowL: [1, -0.5, 0], feet: { left: 0.045, right: -0.04 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "none",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    both((s) => pauldron(k, f, s, { plate: WHITE, size: 1.16, out: 0.36 }));
    // A sun on the breast.
    k.group({ y: m.chest.y + 0.006, z: m.chest.h * 1.23 }, () => {
      k.add(lathe([[0.024, -0.004], [0.02, 0.008], [0.006, 0.012]], 12, { ends: ["open", 0.001] }), GOLD, { rx: HALF, shine: 0.85 });
      for (let i = 0; i < 8; i++) k.group({ rz: (i / 8) * Math.PI * 2 }, () => k.add(plate([[-0.0065, 0.025], [0.0065, 0.025], [0, i % 2 ? 0.042 : 0.054]], 0.006, 0.0015), GOLD, { shine: 0.85 }));
    });
    // The sash: over the left shoulder, round the waist, its ends flying at the right hip.
    const [w, h] = [m.chest.w * 1.09, m.chest.h * 1.24];
    const band = (d: number): V3[] => [[w * 0.62, m.shoulder.y + 0.026, -h * 0.5], [w * 0.66 + d * 0.4, m.shoulder.y + 0.034, 0], [w * 0.6 + d * 0.6, m.shoulder.y - 0.01 + d * 0.3, h * 0.72], [w * 0.36 + d * 0.5, m.chest.y + 0.012 + d * 0.8, h * 0.99], [-w * 0.1 + d * 0.3, m.chest.y - 0.042 + d, h * 0.99], [-w * 0.52, m.waist.y + 0.018 + d, h * 0.86], [-w * 0.84, m.waist.y - 0.004 + d, h * 0.3]];
    k.add(sheet([band(-0.026), band(-0.018), band(0.018), band(0.026)], 0.005), banner);
    tabard(k, m, (x, y) => (Math.abs(x) > 0.056 || y < m.waist.y - 0.15 ? GOLD : banner), { wide: 0.062, long: 0.17, out: 1.42, point: 0.03 });
    k.part("x1", [0, m.waist.y, -m.waist.h], () => {
      tabard(k, m, (_x, y) => (y < m.waist.y - 0.15 ? GOLD : banner), { wide: 0.1, long: 0.17, out: 1.55, way: -1, point: 0 });
      k.add(plate(CREST.sun[0]!, 0.1), GOLD, { y: m.waist.y - 0.088, z: -m.waist.h * 1.42 - 0.017, rx: 0.16, s: 0.046, shine: 0.6 });
    });
    // Behind: the sash runs back down to the belt.
    k.add(sheet([[[w * 0.66, m.shoulder.y + 0.02, -h * 0.5], [w * 0.36, m.shoulder.y + 0.026, -h * 0.72]], [[w * 0.3, m.chest.y + 0.012, -h * 0.94], [-w * 0.02, m.chest.y + 0.03, -h * 0.95]], [[-w * 0.44, m.waist.y - 0.008, -h * 0.86], [-w * 0.62, m.waist.y + 0.03, -h * 0.8]], [[-w * 0.84, m.waist.y - 0.03, -h * 0.36], [-w * 0.86, m.waist.y + 0.022, -h * 0.36]]], 0.005), banner);
  },
  leg: (k, f, s) => cuisse(k, f, s, WHITE),
  weapon(k) {
    k.group({ rx: 0.12, rz: 0.12 }, () => {
      k.add(lathe([[0.0145, -0.2], [0.0135, 0], [0.0145, 0.24]], 8), 0xa8743e);
      for (const at of [-0.05, 0.05, 0.1]) k.add(lathe([[0.017, at - 0.008], [0.017, at + 0.008]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      k.add(lathe([[0.008, -0.232], [0.022, -0.212], [0.018, -0.194]], 8), GOLD, { shine: 0.85 });
      // The head: a block of white steel bound in gold, light in its middle and on both faces.
      k.group({ y: 0.29, ry: 0.5 }, () => {
        k.add(sweep([{ at: [-0.105, 0, 0], w: 0.052, h: 0.052 }, { at: [-0.09, 0, 0], w: 0.06, h: 0.06 }, { at: [-0.06, 0, 0], w: 0.05, h: 0.05 }, { at: [0.06, 0, 0], w: 0.05, h: 0.05 }, { at: [0.09, 0, 0], w: 0.06, h: 0.06 }, { at: [0.105, 0, 0], w: 0.052, h: 0.052 }], { sides: 8, side: [0, 0, 1], square: 5, turn: Math.PI / 8 }), (px) => (Math.abs(px) > 0.058 ? GOLD : WHITE), { shine: 0.85, crisp: true });
        both((s) => {
          k.add(lathe([[0.038, 0], [0.03, 0.007]], 8, { ends: ["open", 0.003], turn: Math.PI / 8 }), LIGHT, { x: s * 0.105, rz: -s * HALF, glow: true });
          k.add(plate([[0, -0.036], [0.013, -0.011], [0.036, 0], [0.013, 0.011], [0, 0.036], [-0.013, 0.011], [-0.036, 0], [-0.013, -0.011]], 0.006), LIGHT, { z: s * 0.051, glow: true });
        });
        k.add(lathe([[0.024, 0.05], [0.018, 0.066], [0.002, 0.1]], 8, { ends: ["open", 0.001] }), GOLD, { shine: 0.85 });
      });
    });
  },
};

export const gabriel = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, CHOSEN, KIT, banner) };
