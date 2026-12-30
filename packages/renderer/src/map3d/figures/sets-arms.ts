// Equipment sets with long arms and tools (docs/art/models-3d.md, B): halberdiers, pikemen and engineers.
import { type Kit, shape } from "../kit";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { baldric, onHead, spearHead } from "./sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, MAIL, pauldron, pennon, shade, STEEL, withLeg, WOOD } from "./soldier";

const HALF = Math.PI / 2;

/** Mail over the neck and cheeks, from the helmet to the shoulders. */
function aventail(k: Kit): void {
  k.add(sweep([{ at: [0, -0.1, -0.012], w: 0.074, h: 0.062 }, { at: [0, -0.05, -0.022], w: 0.066, h: 0.052 }, { at: [0, 0.012, -0.012], w: 0.073, h: 0.063 }], { sides: 9, ends: ["open", "open"] }), MAIL, { shine: 0.4 });
}

/** A steel breastplate over the tunic: a ridge in front, a flared lower edge, a gorget and shoulder plates. */
export function breastplate(k: Kit, { m, trunk }: Fit): void {
  const { chest, waist, shoulder, unit, lean = 0 } = m;
  const low = waist.y + 0.012 * unit;
  /** Over the trunk at height `y`, by a part of its measures; a bent back starts at the waist. */
  const over = (y: number, by: number, front = 0): Ring => {
    const t = Math.min(1, (y - waist.y) / (chest.y - waist.y));
    return { at: [0, y, lean * (t - 1) + front], w: (waist.w + (chest.w - waist.w) * t) * by, h: (waist.h + (chest.h - waist.h) * t) * (by + 0.05) };
  };
  k.group({ ry: trunk }, () => k.add(sweep([over(low, 1.15), over(low + (chest.y - low) * 0.38, 1.09, 0.002), over(chest.y + 0.004, 1.1, 0.004), { at: [0, shoulder.y + 0.012 * unit, 0.002], w: chest.w * 1.02, h: chest.h * 0.99 }, { at: [0, shoulder.y + 0.034 * unit, lean * 0.3], w: 0.062 * unit, h: 0.058 * unit }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > shoulder.y + 0.014 * unit ? DARK_STEEL : y < low + (chest.y - low) * 0.3 ? shade(STEEL, 0.82) : STEEL), { shine: 0.9, crisp: true }));
  both((s) => k.group({ x: s * shoulder.x * 1.03, y: shoulder.y + 0.008, z: shoulder.z ?? 0, rz: -s * 0.35 }, () => pauldron(k, 0.05 * Math.max(1, m.arm), 0.05 * unit, STEEL, DARK_STEEL)));
}

/** A long shaft from the ground through the right hand; both hands hold it, so it runs through the left one too. */
export function onShaft(k: Kit, f: Fit, build: (foot: number) => void): void {
  const [x, y, z] = f.twoHands ? f.shaft : [0, 1, 0];
  const long = Math.hypot(x, y, z);
  const foot = -f.handR[1] / f.m.unit + 0.014;
  k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, () => build((foot * long) / y));
}

export const HALBERDIERS: EquipmentSet = {
  gait: { walk: "march", strike: "chop" },
  stance: { twist: -0.62, handR: [0.06, -0.72, 0.62], onShaft: [-0.04, 0.56, 0.03], handL: [0.12, -0.72, 0.5], elbowR: [-1, -0.3, -0.5], elbowL: [0.8, -0.6, 0.4], feet: { left: 0.05, right: -0.045 } },
  dress: (banner) => ({ sleeve: shade(banner, 0.86), cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    // A sallet: a round bowl drawn out over the neck, with a feather in the owner's colour.
    onHead(k, f, () => {
      k.add(lathe([[0.076, 0.006], [0.079, 0.034], [0.066, 0.072], [0.034, 0.096]], 10, { ends: ["open", 0.01] }), STEEL, { z: -0.003, shine: 0.85 });
      k.add(sheet([-1, -0.55, 0, 0.55, 1].map((a): V3[] => [[Math.sin(a * 1.75) * 0.1, -0.034 + Math.abs(a) * 0.032, -0.006 - Math.cos(a * 1.75) * 0.112], [Math.sin(a * 1.75) * 0.079, 0.02, -0.003 - Math.cos(a * 1.75) * 0.079]]), 0), shade(STEEL, 0.88), { shine: 0.8 });
      k.add(lathe([[0.078, 0.004], [0.086, 0.012], [0.079, 0.024]], 10, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.003, shine: 0.7 });
      aventail(k);
      const quill: readonly (readonly [number, number, number])[] = [[0.036, 0.062, 0.018], [0.086, 0.034, 0.03], [0.114, -0.02, 0.032], [0.112, -0.082, 0.022], [0.092, -0.128, 0.004]];
      k.add(sweep(quill.map(([y, z, w]) => ({ at: [0.05, y + 0.012, z], w: 0.009, h: w })), { sides: 5, ends: [0.004, 0.012] }), f.banner);
    });
  },
  chest(k, f) {
    breastplate(k, f);
  },
  weapon(k, f) {
    onShaft(k, f, (foot) => {
      k.add(sweep([{ at: [0, foot, 0], w: 0.0135 }, { at: [0, 0.46, 0], w: 0.0115 }], { sides: 6 }), WOOD);
      spearHead(k, 0.445, 1.05);
      // The axe blade to the front, a hook behind it.
      k.group({ y: 0.375, ry: -HALF * 0.72 }, () => {
        k.add(plate([[0.008, -0.032], [0.052, -0.046], [0.098, -0.088], [0.121, -0.036], [0.126, 0.014], [0.112, 0.068], [0.056, 0.034], [0.008, 0.036]], 0.017, 0.006), (x) => (x > 0.092 ? 0xdde4ea : STEEL), { shine: 0.9 });
        k.add(plate([[-0.008, 0.026], [-0.044, 0.02], [-0.094, -0.026], [-0.05, -0.012], [-0.008, -0.02]], 0.014), STEEL, { shine: 0.9 });
        k.add(lathe([[0.018, -0.05], [0.018, 0.052]], 6), DARK_STEEL, { shine: 0.6 });
      });
    });
  },
};

export const PIKEMEN: EquipmentSet = {
  gait: { walk: "march", strike: "thrust" },
  stance: { twist: -0.62, handR: [0.02, -0.7, 0.62], onShaft: [-0.02, 0.56, 0.02], handL: [0.12, -0.72, 0.5], elbowR: [-1, -0.3, -0.5], elbowL: [0.8, -0.6, 0.4], feet: { left: 0.05, right: -0.045 } },
  dress: (banner) => ({ sleeve: CREAM, cuff: shade(banner, 0.86) }),
  covers: "helmet",
  shoulders: true,
  head(k, f) {
    // A morion: a high comb and a brim that sweeps up before and behind.
    onHead(k, f, () => {
      k.add(lathe([[0.075, 0.01], [0.075, 0.036], [0.06, 0.072], [0.028, 0.096]], 10, { ends: ["open", 0.008] }), STEEL, { z: -0.003, shine: 0.85 });
      const brim = (r: number, up: number): V3[] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const c = Math.cos(a); return [Math.sin(a) * r * 0.92, 0.012 + up * (c * c * 1.7 - 0.62), c * r * (1 + up * 6) - 0.003]; });
      k.add(sheet([brim(0.074, 0), brim(0.103, 0.022)], 0.004), (_x, _y, _z, n) => (n.y < 0 ? DARK_STEEL : shade(STEEL, 0.94)), { shine: 0.8 });
      const row = (r: number, x: number): V3[] => [0.35, 0.95, 1.57, 2.2, 2.8].map((a) => [x, 0.03 + Math.sin(a) * r, -0.003 + Math.cos(a) * r * 1.02]);
      k.add(sheet([row(0.062, 0.012), row(0.102, 0)], 0), GOLD, { shine: 0.75 }).add(sheet([row(0.102, 0), row(0.062, -0.012)], 0), GOLD, { shine: 0.75 });
      aventail(k);
    });
  },
  chest(k, f) {
    breastplate(k, f);
    // A sash in the owner's colour over the steel.
    k.group({ ry: f.trunk, s: [1.1, 1, 1.15] }, () => baldric(k, f, f.banner));
  },
  weapon(k, f) {
    onShaft(k, f, (foot) => {
      k.add(sweep([{ at: [0, foot, 0], w: 0.0135 }, { at: [0, 0.94, 0], w: 0.0095 }], { sides: 6 }), WOOD);
      k.add(lathe([[0.0145, 0.81], [0.0135, 0.94]], 5, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.6 });
      spearHead(k, 0.93, 1.05);
      pennon(k, 0.905, 0.27, 0.13, f.banner);
    });
  },
};

/** One half of the apron's skirt, which hangs on the leg of its side. `out` is how far it stands out over a wide kilt. */
export function apron(k: Kit, { m }: Fit, side: 1 | -1, out = 1): void {
  const { waist } = m;
  const long = 0.105 * m.unit;
  k.soft(withLeg(m, 1.5), () => {
    const row = (t: number): V3[] => [0, 0.42, 0.82].map((a) => [side * waist.w * a * (1.02 + t * 0.3 * out), waist.y - 0.004 - t * long, waist.h * Math.sqrt(1 - a ** 2.4 * 0.8) * (1.16 + Math.min(1, t * 3) * 0.08 + t * 0.42 * out) + 0.014]);
    const rows = [row(1), row(0.5), row(0)];
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), 0xa87447);
  });
}

export const ENGINEERS: EquipmentSet = {
  gait: { walk: "march", strike: "chop" },
  stance: { twist: -0.2, handR: [-0.5, -0.4, 0.56], handL: [0.2, -0.72, 0.46], elbowR: [-0.9, -0.6, -0.4], elbowL: [1, -0.2, -0.6], feet: { left: 0.035, right: -0.03 } },
  dress: (banner) => ({ sleeve: shade(banner, 0.86), cuff: 0xb58a5a }),
  covers: "hair",
  head(k, f) {
    // A leather cap with a peak and ear flaps, brass goggles pushed up on it.
    onHead(k, f, () => {
      const hide = 0x96683f;
      k.add(sweep([{ at: [0, -0.088, -0.024], w: 0.052, h: 0.036 }, { at: [0, -0.02, -0.02], w: 0.0735, h: 0.055 }, { at: [0, 0.034, -0.006], w: 0.0775, h: 0.0745 }, { at: [0, 0.072, -0.006], w: 0.06, h: 0.062 }, { at: [0, 0.092, -0.006], w: 0.03, h: 0.032 }], { sides: 10, ends: [0.004, 0.006] }), hide);
      k.add(sheet([[-0.062, -0.03, 0, 0.03, 0.062].map((x): V3 => [x, 0.026, 0.052 + (1 - Math.abs(x) / 0.062) * 0.026]), [-0.066, -0.036, 0, 0.036, 0.066].map((x): V3 => [x, 0.014, 0.068 + (1 - Math.abs(x) / 0.066) * 0.052])].reverse(), 0.006), shade(hide, 0.72));
      k.add(lathe([[0.0795, 0.032], [0.0785, 0.046]], 10, { ends: ["open", "open"] }), DARK_LEATHER, { z: -0.006 });
      both((s) => {
        k.group({ x: s * 0.028, y: 0.05, z: 0.066, rx: HALF - 0.35, ry: 0 }, () => {
          k.add(lathe([[0.0245, -0.008], [0.0225, 0.014]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
          k.add(lathe([[0.02, 0.004], [0.019, 0.009]], 8, { ends: ["open", 0.003] }), 0x9fdcf0, { shine: 0.9 });
        });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    const { chest, waist } = m;
    // The bib of the apron and its straps.
    const at = (x: number, y: number, k_: number): V3 => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      return [x * w, y, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.04 + k_ + (m.lean ?? 0) * (t - 1)];
    };
    const top = chest.y + 0.02 * m.unit;
    // It lies on the trunk, which turns less than the shoulders.
    k.group({ ry: f.trunk }, () => {
      const across = [-0.6, -0.3, 0, 0.3, 0.6];
      k.add(sheet([[waist.y - 0.012, 1.04, 0.012], [top - 0.018 * m.unit, 0.9, 0.013], [top, 0.84, 0.012]].map(([y, w, off]) => across.map((x) => at(x * w!, y!, off!))), 0), (_x, y) => (y > top - 0.016 * m.unit ? shade(0xa87447, 0.78) : 0xa87447), { crisp: true });
      both((s) => {
        const strap = (x: number, y: number, z: number): V3[] => [[s * x - 0.011, y, z], [s * x + 0.011, y, z]];
        k.add(sheet([strap(chest.w * 0.46, top - 0.006, chest.h * 0.98 + 0.014), strap(chest.w * 0.5, m.shoulder.y + 0.014, chest.h * 0.62), strap(chest.w * 0.5, m.shoulder.y + 0.03, 0), strap(chest.w * 0.5, chest.y, -chest.h * 1.12)].reverse(), 0), DARK_LEATHER);
      });
    });
    // The pack: a box with a lid, a blanket roll on it and a pick through its straps.
    k.group({ y: chest.y - 0.004, z: -chest.h * 1.02 - 0.042 * m.unit, s: m.unit }, () => {
      k.add(sweep([{ at: [0, -0.068, 0], w: 0.056, h: 0.036 }, { at: [0, 0.036, 0], w: 0.062, h: 0.042 }], { sides: 4, ends: [0, 0.012], turn: Math.PI / 4, square: 6 }), 0x9c7048);
      k.add(sweep([{ at: [-0.074, 0.074, 0.002], w: 0.026 }, { at: [0.074, 0.074, 0.002], w: 0.026 }], { sides: 7, ends: [0, 0], side: [0, 1, 0] }), CREAM);
      k.group({ x: 0.03, y: 0.02, z: -0.046, rz: 0.5 }, () => {
        k.add(sweep([{ at: [0, -0.11, 0], w: 0.0085 }, { at: [0, 0.12, 0], w: 0.0085 }], { sides: 5 }), WOOD);
        k.add(sweep([{ at: [-0.072, 0.082, 0], w: 0.003 }, { at: [0, 0.112, 0], w: 0.0135, h: 0.011 }, { at: [0.072, 0.082, 0], w: 0.003 }], { sides: 4, side: [0, 1, 0] }), DARK_STEEL, { facet: true, shine: 0.7 });
      });
    });
    // Pouches and pliers on the belt.
    both((s) => k.add(shape.box(0.036 * m.unit, 0.042 * m.unit, 0.026 * m.unit), s > 0 ? LEATHER : 0x9c7048, { x: s * waist.w * 0.86, y: waist.y - 0.022 * m.unit, z: waist.h * 0.98, ry: s * 0.62 }));
  },
  leg: (k, f, side) => apron(k, f, side),
  weapon(k) {
    // A heavy hammer, held up.
    k.group({ rx: 0.28, rz: 0.14 }, () => {
      k.add(lathe([[0.0135, -0.1], [0.0125, 0.22]], 6), WOOD);
      k.add(lathe([[0.016, -0.036], [0.016, 0.036]], 6, { ends: ["open", "open"] }), DARK_LEATHER);
      k.group({ y: 0.225, ry: 0.5 }, () => {
        k.add(sweep([{ at: [0, 0, -0.078], w: 0.034 }, { at: [0, 0, -0.066], w: 0.04 }, { at: [0, 0, 0.066], w: 0.04 }, { at: [0, 0, 0.078], w: 0.034 }], { sides: 4, turn: Math.PI / 4, square: 6, ends: [0, 0] }), STEEL, { facet: true, shine: 0.85 });
        k.add(sweep([{ at: [0, 0, -0.016], w: 0.043 }, { at: [0, 0, 0.016], w: 0.043 }], { sides: 4, turn: Math.PI / 4, square: 6, ends: ["open", "open"] }), DARK_STEEL, { facet: true, shine: 0.6 });
      });
    });
  },
};
