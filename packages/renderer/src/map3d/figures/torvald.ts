// Torvald, the clansfolk hero (docs/art/models-3d.md, F): a giant with a bare chest, a blond mane and plaited beard, a cloak of
// fur, a long axe on his shoulder and a small one to throw.
import { type Kit, shape } from "../kit";
import type { Gait } from "../rig";
import { lathe, plate, sweep, type V3 } from "../shapes";
import { throwAndStrike, throwingAxe } from "./axe-throw";
import { belt, boot, inHead, mix, ragged } from "./body";
import { CREST, hair } from "./hero-form";
import { bracer, cloak, face, flowing, hand, person, plait, strand, tabard } from "./hero-kit-14";
import { both, DARK_LEATHER, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier, STEEL } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xe0a67c;
const HAIR = 0xe9bd5a;
const FUR = 0xa58468;
const PELT = 0x8f4a38;

const BODY: Race = {
  m: person({ s: 1.4, legs: 1, shoulder: 0.128, chest: [0.116, 0.078], waist: [0.083, 0.062], hip: 0.055, head: 0.066, headZ: 0.022, arm: 1.45, leg: 1.25, reach: 1.1, neck: 0.098 }),
  skin: SKIN,
  cloth: { legs: 0x8a6a4c, boots: 0x80603f, belt: 0x6e452a },
  wears: { sleeve: SKIN, cuff: SKIN },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: shade(HAIR, 0.82), jaw: 1.4, nose: 1.25, frown: 0.32, mouth: false });
      // The mane: swept back from the brow, wild locks down to the shoulder blades.
      hair(k, [{ at: [0, -0.17, -0.09], w: 0.07, h: 0.022 }, { at: [0, -0.125, -0.084], w: 0.096, h: 0.036 }, { at: [0, -0.07, -0.062], w: 0.092, h: 0.044 }, { at: [0, 0.01, -0.03], w: 0.083, h: 0.058 }, { at: [0, 0.056, -0.008], w: 0.074, h: 0.074 }, { at: [0, 0.094, -0.008], w: 0.032, h: 0.038 }], HAIR, { sides: 22, steps: 7, depth: 0.14, tips: 0.036 });
      both((s) => {
        strand(k, [[s * 0.012, 0.074, 0.05], [s * 0.05, 0.06, 0.042], [s * 0.08, 0.0, 0.012], [s * 0.088, -0.075, 0.004], [s * 0.076, -0.13, 0.016]], [0.012, 0.02, 0.021, 0.018, 0.003], shade(HAIR, 1.08), { side: [0, 0, 1] });
        // A great moustache.
        strand(k, [[s * 0.002, -0.034, 0.075], [s * 0.028, -0.042, 0.07], [s * 0.05, -0.07, 0.055], [s * 0.054, -0.102, 0.052]], [0.011, 0.0145, 0.011, 0.002], shade(HAIR, 1.1), { side: [0, 1, 0] });
      });
      // The beard, ending in two plaits with gold rings.
      k.add(sweep([{ at: [0, -0.125, 0.052], w: 0.026, h: 0.018 }, { at: [0, -0.09, 0.044], w: 0.05, h: 0.036 }, { at: [0, -0.052, 0.028], w: 0.064, h: 0.048 }, { at: [0, -0.03, 0.014], w: 0.064, h: 0.05 }], { sides: 11, ends: [0.01, "open"] }), shade(HAIR, 0.94));
      both((s) => plait(k, [[s * 0.018, -0.115, 0.062], [s * 0.028, -0.15, 0.074], [s * 0.03, -0.19, 0.074]], 0.0145, HAIR));
      // A gold band with a red stone.
      k.add(sweep([{ at: [0, 0.036, -0.012], w: 0.0875, h: 0.0865 }, { at: [0, 0.052, -0.011], w: 0.083, h: 0.084 }], { sides: 14, ends: ["open", "open"] }), GOLD, { shine: 0.75 });
      k.add(plate([[0, -0.014], [0.014, 0], [0, 0.018], [-0.014, 0]], 0.012, 0.003), 0xc8402f, { y: 0.045, z: 0.075, shine: 0.5 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u } = m;
    // Bare to the belt: a broad chest over a hard belly.
    k.add(sweep([{ at: [0, w.y - 0.05 * u, 0], w: w.w * 1.02, h: w.h }, { at: [0, w.y + 0.012, 0], w: w.w, h: w.h * 0.98 }, { at: [0, (w.y + c.y) / 2 + 0.008, 0.002], w: w.w * 1.14, h: w.h * 1.04 }, { at: [0, c.y + 0.012, 0.004], w: c.w * 1.03, h: c.h }, { at: [0, s.y - 0.002, 0], w: c.w * 0.98, h: c.h * 0.86 }, { at: [0, s.y + 0.034 * u, 0], w: 0.058 * u, h: 0.044 * u }], { sides: 16, ends: ["open", "open"], square: 2.3 }), SKIN);
    both((x) => {
      k.add(shape.ball(0.044 * u, 10), SKIN, { x: x * 0.042 * u, y: c.y + 0.016 * u, z: c.h * 0.72, s: [1.02, 0.76, 0.55], rz: -x * 0.12 });
      for (const i of [0, 1]) k.add(shape.ball(0.017 * u, 7), shade(SKIN, 0.98), { x: x * 0.017 * u, y: w.y + (0.026 + i * 0.024) * u, z: w.h * 0.96, s: [1, 0.72, 0.5] });
    });
    // A strap across the chest.
    k.add(sweep([{ at: [c.w * 0.95, s.y + 0.012, 0.012], w: 0.02, h: 0.008 }, { at: [c.w * 0.56, c.y + 0.045, c.h * 1.02], w: 0.02, h: 0.008 }, { at: [0, c.y - 0.02, c.h * 1.12], w: 0.02, h: 0.008 }, { at: [-w.w * 0.72, w.y + 0.02, w.h * 0.86], w: 0.02, h: 0.008 }], { sides: 6, side: [0.6, 0.8, 0] }), LEATHER);
    k.add(plate(Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * 6.283) * 0.026, Math.sin((i / 10) * 6.283) * 0.026] as [number, number]), 0.014, 0.004), GOLD, { y: c.y - 0.016, z: c.h * 1.2, shine: 0.8 });
    // The kilt in the owner's colour, fur along its edge.
    const n = 14;
    const hem = w.y - 0.108 * u;
    k.add(ragged(sweep([{ at: [0, hem, 0], w: w.w * 1.5, h: w.h * 1.62 }, { at: [0, hem + 0.026 * u, 0], w: w.w * 1.43, h: w.h * 1.52 }, { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.16, h: w.h * 1.18 }, { at: [0, w.y, 0], w: w.w * 1.02, h: w.h * 1.02 }], { sides: n, ends: ["open", "open"], square: 2.3 }), n, 0.016), (_x, y) => (y < hem + 0.02 * u ? FUR : dress.tunic), { crisp: true });
    belt(k, m, dress.belt, 14);
    k.add(plate([[-0.026, -0.022], [0.026, -0.022], [0.032, 0], [0.026, 0.022], [-0.026, 0.022], [-0.032, 0]], 0.016, 0.005), GOLD, { y: w.y, z: w.h * 1.14, s: u, shine: 0.8 });
  },
  hand(k, m, at, from) {
    hand(k, SKIN, 0.0315 * m.unit, at, Math.sign(at[0]));
    bracer(k, at, from, 0.3, 0.86, 0.0275 * m.arm, 0x8a5a38, 0, 1.06);
    for (const t of [0.34, 0.78]) bracer(k, at, from, t, t + 0.09, 0.0285 * m.arm + (t > 0.5 ? 0.005 : 0), GOLD, 0.75, 0.88);
  },
  foot(k, m, ankle, knee, dress) {
    boot(k, m, ankle, knee, dress.boots, false, FUR);
    k.add(ragged(sweep([{ at: mix(ankle, knee, 0.55), w: 0.043 * m.leg }, { at: mix(ankle, knee, 0.8), w: 0.05 * m.leg }, { at: mix(ankle, knee, 1.02), w: 0.043 * m.leg }], { sides: 10, ends: ["open", 0] }), 10, 0.014), FUR, { facet: true });
  },
};

const GAIT: Gait = { walk: "march", strike: "chop" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.18, handR: [-0.56, -0.5, 0.5], handL: [0.5, -0.62, 0.48], elbowR: [-1, -0.4, -0.5], elbowL: [1, -0.4, -0.4], feet: { left: 0.05, right: -0.045 } },
  dress: () => ({}),
  covers: "none",
  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    cloak(k, f, { colour: PELT, trim: FUR, top: m.shoulder.x * 1.05, bottom: m.shoulder.x * 1.5, hem: 0.07, torn: 0.03, fold: 0.018, edge: 0.1, lining: 0x5c3428, crest: { outline: CREST.claw, colour: GOLD, at: 0.55, size: 0.05 } });
    // The fur collar: two rows of tufts round the shoulders, open over the chest.
    for (const [r, y, n, size] of [[1.14, -0.016, 15, 0.037], [0.86, 0.026, 11, 0.036]] as const)
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i / (n - 1) - 0.5) * 4.5;
        const at: V3 = [Math.sin(a) * (m.shoulder.x + 0.012) * r, m.shoulder.y + y * u - Math.max(0, Math.cos(a)) * 0.05, Math.cos(a) * m.chest.h * 1.12 * r];
        k.add(shape.rock(size * u), i % 2 ? FUR : shade(FUR, 1.14), { x: at[0], y: at[1], z: at[2], s: [1, 0.72, 0.9], ry: a, rx: 0.5, facet: true });
      }
    both((s) => k.add(lathe([[0.022, -0.007], [0.026, 0], [0.022, 0.007]], 10, { ends: [0.004, 0.004] }), GOLD, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.012, z: m.chest.h * 1.06, rx: 1.2, shine: 0.8 }));
    tabard(k, f, FUR, { half: 0.026, long: 0.1, z: 1.24, tip: 0.03 });
  },
  weapon(k) {
    // A long-bearded axe on a tall shaft, laid back towards the shoulder.
    k.group({ rx: -0.12, rz: 0.2, ry: 0.5 }, () => {
      k.add(lathe([[0.0145, -0.2], [0.0125, 0], [0.0145, 0.34]], 9), 0x9a6a3c);
      for (const y of [-0.035, 0.015, 0.065]) k.add(lathe([[0.0165, y - 0.009], [0.0165, y + 0.009]], 8, { ends: ["open", "open"] }), DARK_LEATHER);
      k.add(lathe([[0.012, -0.226], [0.022, -0.212], [0.018, -0.19]], 8, { ends: [0.005, 0] }), GOLD, { shine: 0.8 });
      for (const y of [0.215, 0.3]) k.add(lathe([[0.02, y - 0.014], [0.023, y], [0.02, y + 0.014]], 9, { ends: [0, 0] }), GOLD, { shine: 0.8 });
      const blade: [number, number][] = [[0.008, 0.225], [0.05, 0.205], [0.085, 0.14], [0.13, 0.105], [0.162, 0.16], [0.17, 0.23], [0.16, 0.3], [0.13, 0.355], [0.085, 0.315], [0.045, 0.295], [0.008, 0.29]];
      k.add(plate(blade, 0.024, 0.0095), (x) => (x > 0.128 ? 0xe4eaf0 : 0x9aa4ae), { rx: 0, ry: Math.PI, shine: 0.95 });
      k.add(plate([[0.02, 0.236], [0.066, 0.226], [0.104, 0.2], [0.104, 0.262], [0.066, 0.28], [0.02, 0.278]], 0.03, 0.003), GOLD, { ry: Math.PI, shine: 0.75 });
      k.add(shape.cone(0.02, 0.075, 5), STEEL, { x: 0.052, y: 0.258, rz: -Math.PI / 2, shine: 0.9 });
      k.add(shape.cone(0.014, 0.05, 6), STEEL, { y: 0.362, shine: 0.9 });
    });
  },
  left: (k) => throwingAxe(k, 0x9aa4ae, 0xe4eaf0, 0x9a6a3c, GOLD),
};

export const TORVALD: Finished = { gait: { ...GAIT, own: { walk: flowing(GAIT, 0.32), strike: throwAndStrike(GAIT) } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
