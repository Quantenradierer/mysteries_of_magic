// Jin, the ninja (docs/art/models-3d.md, F): crouched, wrapped in dark cloth, a straight sword raised behind the head and
// a scarf in the owner's colour that streams behind.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Gait } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { along, band, face, fineBoot, openHand, poised, strand, trunkOf } from "./heroes-16";
import { cap, DARK_LEATHER, type Dress, type EquipmentSet, fist, GOLD, limb, type Race, shade } from "./soldier";

const SKIN = 0xe0b088;
const CLOTH = 0x4a5474;
const WRAP = 0x8791ae;
const DARK = 0x363e58;

const BODY: Race = {
  m: { unit: 1.12, hip: { x: 0.05, y: 0.205 }, thigh: 0.106, shin: 0.1, shoulder: { x: 0.112, y: 0.375, z: 0.035 }, upper: 0.098, fore: 0.096, head: { y: 0.492, z: 0.07, r: 0.08 }, chest: { y: 0.33, w: 0.096, h: 0.07 }, waist: { y: 0.25, w: 0.074, h: 0.058 }, arm: 1.12, leg: 1.12, lean: 0.035 },
  skin: SKIN,
  cloth: { legs: CLOTH, boots: DARK, belt: DARK },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, brow: 0x241c1c, tilt: -0.2, ears: 0, neck: 0.036 });
      // The hood, open only at the eyes, and the mask over nose and mouth.
      k.add(sweep([{ at: [0, -0.125, -0.02], w: 0.056, h: 0.05 }, { at: [0, -0.07, -0.014], w: 0.06, h: 0.052 }, { at: [0, -0.01, -0.02], w: 0.0735, h: 0.058 }, { at: [0, 0.03, -0.012], w: 0.0755, h: 0.066 }, { at: [0, 0.064, -0.008], w: 0.063, h: 0.066 }, { at: [0, 0.088, -0.01], w: 0.034, h: 0.04 }], { sides: 16, ends: ["open", 0.008] }), CLOTH);
      k.add(sweep([{ at: [0, -0.098, -0.004], w: 0.04, h: 0.036 }, { at: [0, -0.078, 0.01], w: 0.046, h: 0.049 }, { at: [0, -0.045, 0.01], w: 0.064, h: 0.064 }, { at: [0, -0.018, 0.006], w: 0.069, h: 0.071 }], { sides: 14, ends: ["open", "open"] }), DARK);
      k.add(sweep([{ at: [0, -0.052, 0.07], w: 0.02, h: 0.014 }, { at: [0, -0.02, 0.079], w: 0.013, h: 0.012 }], { sides: 6, ends: [0.006, 0.004] }), DARK);
      // A steel plate with a gold edge on the brow, tied behind; the ends of the band fly.
      k.add(sweep([{ at: [0, 0.03, -0.006], w: 0.074, h: 0.072 }, { at: [0, 0.036, -0.006], w: 0.079, h: 0.077 }, { at: [0, 0.055, -0.007], w: 0.075, h: 0.073 }], { sides: 16, ends: ["open", "open"] }), DARK);
      for (const [wide, high, c, z] of [[0.7, 0.0165, GOLD, 0], [0.6, 0.011, 0xb9c3ce, 0.003]] as const) {
        const row = (y: number): V3[] => [-1, -0.5, 0, 0.5, 1].map((a) => [Math.sin(a * wide) * (0.081 + z), 0.044 + y, Math.cos(a * wide) * (0.079 + z) - 0.006]);
        k.add(sheet([row(-high), row(high)], 0.003), c, { shine: 0.8 });
      }
      // Two golden blades like a moon rise from it.
      for (const s of [1, -1]) k.add(sweep([[0.004, 0.052, 0.082], [0.036, 0.064, 0.082], [0.062, 0.094, 0.074], [0.068, 0.138, 0.062]].map(([x, y, z], i) => ({ at: [s * x!, y!, z!] as V3, w: [0.013, 0.014, 0.0105, 0.001][i]!, h: 0.004 })), { sides: 5, ends: [0.002, "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
      k.add(shape.gem(0.011), 0xd23a34, { y: 0.054, z: 0.086, s: [1, 1, 0.6], shine: 0.5 });
      k.add(shape.ball(0.014, 7), DARK, { y: 0.044, z: -0.086 });
      for (const [x, y] of [[0.05, 0.012], [-0.028, -0.02]] as const) strand(k, [[0, 0.044, -0.088], [x, 0.05 + y, -0.13], [x * 1.7, 0.028 + y, -0.175]], 0.015, DARK, { flat: 0.25, sides: 5, root: 0.6 });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    const l = 0.035;
    // A jacket crossed over the breast, short in the skirts.
    trunkOf(k, [[w.y - 0.075, w.w * 1.36, w.h * 1.42], [w.y - 0.06, w.w * 1.34, w.h * 1.4], [w.y - 0.02, w.w * 1.1, w.h * 1.12], [w.y + 0.012, w.w, w.h, 0.004], [c.y - 0.01, c.w * 0.96, c.h * 0.98, l * 0.65], [c.y + 0.025, c.w, c.h, l * 0.9], [s.y + 0.006, c.w * 0.95, c.h * 0.84, l], [s.y + 0.04, 0.05, 0.046, l * 1.3]], (_x, y) => (y < w.y - 0.06 ? WRAP : dress.tunic), { crisp: true });
    for (const e of [1, -1]) k.add(sheet([0, 0.35, 0.7, 1].map((t): V3[] => { const at = (o: number): V3 => { const x = e * (0.052 - t * 0.092) + e * o; const y = s.y + 0.026 - t * (s.y - w.y + 0.01); return [x, y, l * (1 - t) + 0.006 + (t < 0.2 ? 0.045 : c.h * (1.02 - t * 0.16)) * Math.sqrt(Math.max(0.1, 1 - (x / c.w) ** 2)) + (e > 0 ? 0.003 : 0)]; }; return e > 0 ? [at(-0.012), at(0.012)] : [at(0.012), at(-0.012)]; }), 0.004), WRAP);
    band(k, w.y + 0.002, [w.w * 1.08, w.h * 1.12], 0.024, dress.belt);
    band(k, w.y + 0.002, [w.w * 1.12, w.h * 1.16], 0.007, WRAP);
  },
  hand(k, m, at, from) {
    const on = along(at, from);
    // Bands wound round the forearm.
    for (let i = 0; i < 5; i++) k.add(sweep([{ at: on(0.32 + i * 0.12), w: (0.0275 + i * 0.0022) * m.arm }, { at: on(0.42 + i * 0.12), w: (0.0315 + i * 0.0022) * m.arm }], { sides: 9, ends: ["open", "open"] }), i % 2 ? WRAP : shade(WRAP, 0.82));
    if (at[0] > 0) openHand(k, SKIN, at, from, { size: 0.032, palm: [-1, 0.15, 0], way: [-0.1, 0.95, 0.35], curl: 0.1, side: 1 });
    else fist(k, SKIN, 0.034, at, 8);
    k.add(sweep([{ at: on(0.3), w: 0.03 * m.arm }, { at: on(0.02), w: 0.0285 * m.arm }], { sides: 9, ends: ["open", 0.004] }), CLOTH);
  },
  foot(k, m, ankle, knee, dress) {
    fineBoot(k, m, ankle, knee, { colour: dress.boots, top: 0.8, wide: 0.9 });
    const on = along(ankle, knee);
    for (let i = 0; i < 4; i++) k.add(sweep([{ at: on(0.12 + i * 0.17), w: (0.029 + i * 0.0028) * m.leg }, { at: on(0.26 + i * 0.17), w: (0.034 + i * 0.0028) * m.leg }], { sides: 9, ends: ["open", "open"] }), i % 2 ? WRAP : shade(WRAP, 0.82));
    k.add(cap(0.036, 0.03, 8), DARK, { x: knee[0], y: knee[1], z: knee[2] + 0.018, rx: 1.3 });
  },
};

/** From over the head the sword comes down across, with a leap forward. */
const GAIT: Gait = {
  walk: "march", strike: "slash",
  own: {
    strike(p) {
      const arm = curve(p, [[0, 0], [0.3, -0.35], [0.54, 1.75], [0.7, 1.8], [1, 0]]);
      const turn = curve(p, [[0, 0], [0.3, -0.3], [0.54, 0.85], [0.7, 0.8], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.3, -0.12], [0.54, 0.3], [0.7, 0.26], [1, 0]]);
      const up = curve(p, [[0, 0], [0.18, -0.03], [0.4, 0.12], [0.56, 0], [1, 0]]);
      const stride = curve(p, [[0, 0], [0.4, 1], [0.7, 0.8], [1, 0]]);
      return { body: { rx: lean, y: up, z: stride * 0.05 }, chest: { ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.4 }, armR: { rx: arm, rz: curve(p, [[0, 0], [0.54, 0.35], [1, 0]]) }, weapon: { rx: curve(p, [[0, 0], [0.3, -0.35], [0.54, -0.9], [0.7, -0.85], [1, 0]]) }, armL: { rx: curve(p, [[0, 0], [0.54, 1.1], [0.7, 1.05], [1, 0]]) }, legL: { rx: -stride * 0.55 }, shinL: { rx: curve(p, [[0, 0], [0.35, 0.7], [0.56, 0.2], [1, 0]]) }, legR: { rx: stride * 0.6 }, tail: { rx: curve(p, [[0, 0], [0.4, 0.5], [0.6, -0.2], [1, 0]]) } };
    },
  },
};

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.45, handR: [-0.62, 0.42, -0.1], handL: [0.1, -0.12, 0.8], elbowR: [-1, -0.1, 0.1], elbowL: [0.8, -0.9, 0], feet: { left: 0, right: 0 } },
  dress: () => ({ tunic: CLOTH, sleeve: CLOTH, cuff: CLOTH }),
  covers: "hair",
  chest(k, { m, banner, trunk }) {
    const { shoulder: s, chest: c, waist: w } = m;
    // The scarf: a thick roll round the neck and two long ends in the wind.
    k.add(sweep([{ at: [0, s.y - 0.022, 0.034], w: 0.07, h: 0.07 }, { at: [0, s.y - 0.004, 0.032], w: 0.092, h: 0.09 }, { at: [0, s.y + 0.026, 0.03], w: 0.088, h: 0.086 }, { at: [0, s.y + 0.046, 0.028], w: 0.066, h: 0.064 }], { sides: 14, ends: ["open", "open"] }), (_x, _y, z) => (z > 0.03 ? shade(banner, 1.08) : banner));
    k.part("tail", [0.03, s.y + 0.035, -0.07], () => {
      k.soft((_x, _y, z) => (-0.06 - z) / 0.16, () => {
        for (const [x, dy, long] of [[0.075, 0.03, 0.27], [-0.02, -0.035, 0.2]] as const) {
          const row = (t: number): V3[] => { const y = s.y + 0.036 + dy * t + Math.sin(t * 5.2) * 0.026; const w = 0.02 + t * 0.018; return [-1, 0, 1].map((a) => [0.02 + x * t + a * w * 0.55, y + a * w - (t === 1 && a === 0 ? 0 : 0), -0.068 - t * long + (t === 1 && a === 0 ? 0.03 : 0)]); };
          k.add(sheet([0, 0.18, 0.36, 0.54, 0.72, 0.88, 1].map(row), 0.005), (_x, _y, z) => (z < -0.068 - long * 0.86 ? shade(banner, 0.72) : banner), { crisp: true });
        }
      });
    });
    // Shoulder guards of three lapped rows, tied in the owner's colour.
    for (const e of [1, -1]) k.group({ x: e * s.x * 1.02, y: s.y + 0.014, z: 0.035, rz: -e * 0.42 }, () => {
      for (let i = 2; i >= 0; i--) k.add(sweep([{ at: [0, -0.03 - i * 0.023, 0], w: 0.056 - i * 0.001, h: 0.062 }, { at: [0, -0.021 - i * 0.023, 0], w: 0.055 - i * 0.001, h: 0.061 }, { at: [0, 0.004 - i * 0.023, 0], w: 0.05, h: 0.055 }, { at: [0, 0.024 - i * 0.02, 0], w: 0.026, h: 0.03 }], { sides: 10, ends: ["open", 0.006] }), (_x, y) => (y < -0.0205 - i * 0.023 ? GOLD : i === 1 ? banner : DARK), { crisp: true, shine: 0.3 });
    });
    // The sheath across the back, held by a strap with a gold clasp.
    k.group({ ry: trunk }, () => {
      // The sash and its two ends.
      band(k, w.y + 0.002, [w.w * 1.14, w.h * 1.18], 0.017, banner);
      for (const [x, long] of [[0.03, 0.15], [0.052, 0.12]] as const) k.add(sheet([1, 0.86, 0.45, 0].map((t): V3[] => [-1, 1].map((a) => [x + t * 0.022 + a * (0.013 + t * 0.008), w.y - t * long + (t === 1 ? a * 0.012 : 0), w.h * 1.24 + t * 0.045])), 0.005), (_x, y) => (y < w.y - long * 0.84 ? GOLD : banner), { crisp: true });
      for (const lean of [0.75, -0.75]) k.group({ x: 0.01, y: c.y + 0.015, z: -c.h - 0.018 - (lean < 0 ? 0.022 : 0), rz: lean }, () => {
        k.add(sweep([{ at: [0, -0.19, 0], w: 0.0155, h: 0.0105 }, { at: [0, 0.13, 0], w: 0.0175, h: 0.012 }], { sides: 8, ends: [0.006, 0] }), DARK_LEATHER, { shine: 0.25 });
        // The second sword is still in its sheath.
        if (lean < 0) k.add(sweep([{ at: [0, 0.128, 0], w: 0.0225, h: 0.018 }, { at: [0, 0.14, 0], w: 0.0225, h: 0.018 }, { at: [0, 0.141, 0], w: 0.0115 }, { at: [0, 0.225, 0], w: 0.0125 }], { sides: 7, ends: [0, 0.006] }), (_x, y) => (y < 0.1405 ? GOLD : 0x8b2f36), { crisp: true });
        for (const y of [-0.187, 0.118]) k.add(sweep([{ at: [0, y - 0.01, 0], w: 0.0195, h: 0.0145 }, { at: [0, y + 0.012, 0], w: 0.0195, h: 0.0145 }], { sides: 8, ends: [0.003, 0] }), GOLD, { shine: 0.8 });
      });
      k.add(sheet([0, 0.25, 0.5, 0.75, 1].map((t): V3[] => [-0.011, 0.011].map((o): V3 => { const x = -0.075 + t * 0.15; return [x, s.y + 0.01 - t * 0.115 + o, (c.h + 0.012) * Math.sqrt(1 - (x / (c.w * 1.25)) ** 2)]; })).reverse(), 0.005), 0x8a5c38);
      k.add(lathe([[0.017, 0], [0.013, 0.008]], 8), GOLD, { y: c.y - 0.005, z: c.h + 0.016, rx: Math.PI / 2, shine: 0.8 });
    });
  },
  weapon(k) {
    // A straight, single-edged blade with a small square guard; it points forward over the head.
    k.group({ rx: 0.95, rz: -0.32 }, () => {
      k.add(sweep([{ at: [0, 0.03, 0], w: 0.0065, h: 0.0175 }, { at: [0, 0.35, 0.004], w: 0.006, h: 0.0165 }, { at: [0, 0.4, 0.014], w: 0.002, h: 0.003 }], { sides: 4, ends: [0, 0.002] }), 0xd3dbe3, { facet: true, shine: 0.95 });
      k.add(shape.box(0.05, 0.011, 0.05), GOLD, { y: 0.034, shine: 0.85 });
      for (let i = 0; i < 5; i++) k.add(lathe([[0.0125, 0], [0.0148, 0.008], [0.0125, 0.016]], 7, { ends: ["open", "open"] }), i % 2 ? WRAP : 0x8b2f36, { y: -0.055 + i * 0.0165 });
      k.add(lathe([[0.013, 0], [0.0165, 0.007], [0.0145, 0.015]], 7), GOLD, { y: -0.068, shine: 0.85 });
    });
  },
};
const DRESS: Dress = { tunic: CLOTH, sleeve: CLOTH, cuff: CLOTH, ...BODY.cloth };

export const jin = {
  gait: GAIT,
  build: (k: Kit, banner: number): void => {
    poised(k, BODY, SET, banner, { L: { x: 0.105, z: 0.1, knee: [0.45, 0, 1] }, R: { x: -0.12, z: -0.07, knee: [-0.7, 0, 1] } }, DRESS, (kit, hip, knee) => limb(kit, hip, knee, [[0, 0.054], [0.45, 0.056], [0.95, 0.046]], CLOTH, 0, 10));
  },
};
