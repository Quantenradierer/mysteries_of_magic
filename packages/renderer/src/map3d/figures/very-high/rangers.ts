// Very-high-detail Rangers: steppefolk scouts in deeply folded moss-green cloak with gold hem
// trim and emerald-set leaf brooch; pointed rolled-rim hood with barred hawk feather; pleated banner
// face-scarf with sharp eyes; laced leather jerkin over folded split coat and banner waist sash;
// detailed hunting knife, buckled pouch and stitched ranger boots; feathered quiver with shoulder strap,
// strapped bow-bracer, articulated fingers and recurve bow.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { fluted, inHead } from "../body";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { STEPPEFOLK } from "../steppefolk";
import { tone } from "../pelt";
import { rangers as ordinary } from "../rangers";
import { BOWMEN } from "../sets";
import { both, CREAM, DARK_LEATHER, GOLD, type Measures, shade, STEEL, withLeg, WOOD } from "../soldier";
import { type BowLook, drawn } from "../special-archery";
import { feather } from "../special-wings";

const MOSS = 0x5c7a3a;
const MOSS_DARK = shade(MOSS, 0.7);
const MOSS_LIGHT = shade(MOSS, 1.18);
const HIDE = 0xa06c40;
const SKIN = STEPPEFOLK.skin;
const HAIR = 0x3f2c22;
const SAND = 0xf0dcae;
const TUNIC = 0xb98a55;
const SLEEVE = 0x8a6a42;
const LEGS = 0x8a7048;
const BOOTS = 0x7a4e30;
const JERKIN = 0x7d5534;
const TRIM = 0xc9a860;
const FLETCH = 0xe8d8a8;

const RECURVE: BowLook = { tip: 0.225, back: 0.07, wood: 0x8a4a28, recurve: 0.045, thick: 1.3, fletch: FLETCH };
const M: Measures = STEPPEFOLK.m;
const TWIST = -0.55;
const TRUNK_RY = -TWIST * 0.3;
const STANCE = {
  ...BOWMEN.stance,
  twist: TWIST,
  ...drawn(M, TWIST, [0.026, M.shoulder.y + 0.004, 0.204], RECURVE),
  feet: { left: 0.06, right: -0.05 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

function halves(g: ReturnType<typeof sweep>): readonly [ReturnType<typeof sweep>, ReturnType<typeof sweep>] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1) => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    const out = flat.clone();
    out.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    out.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
    return out;
  };
  return [half(1), half(-1)];
}

function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    // Upper face & cranium inside hood, with fierce eyes and dark brows.
    k.add(sweep(smooth([
      { at: [0, -0.08, 0.016], w: 0.024, h: 0.022 },
      { at: [0, -0.06, 0.01], w: 0.045, h: 0.045 },
      { at: [0, -0.024, 0.004], w: 0.062, h: 0.063 },
      { at: [0, 0.02, 0], w: 0.066, h: 0.066 },
      { at: [0, 0.056, -0.004], w: 0.052, h: 0.054 },
    ], 28), { sides: 46, ends: [0.004, 0.012] }), SKIN);
    k.add(sweep(smooth([{ at: [0, -0.12, -0.01], w: 0.035 }, { at: [0, -0.05, -0.004], w: 0.032 }], 10), { sides: 26, ends: ["open", "open"] }), shade(SKIN, 0.86));

    // Nose bridge showing slightly above the scarf + eyes + upper eyelids + brows.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.061], w: 0.006, h: 0.005 },
      { at: [0, -0.008, 0.068], w: 0.0085, h: 0.008 },
    ], 10), { sides: 18, ends: ["open", 0.002] }), shade(SKIN, 0.96));

    both((s) => {
      k.add(new SphereGeometry(0.0118, 22, 16), 0xf3ece0, { x: s * 0.026, y: 0.002, z: 0.0565, s: [1.0, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0078, 18, 14), 0x261812, { x: s * 0.0255, y: 0.002, z: 0.0605, s: [0.9, 1.05, 0.5] });
      k.add(shape.gem(0.0032), 0xffffff, { x: s * 0.026 + 0.003, y: 0.005, z: 0.0645 });
      k.add(sweep(smooth([
        { at: [s * 0.013, 0.009, 0.061], w: 0.0032 },
        { at: [s * 0.026, 0.012, 0.06], w: 0.0035 },
        { at: [s * 0.039, 0.008, 0.054], w: 0.0028 },
      ], 10), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.78));
      k.add(sweep(smooth([
        { at: [s * 0.012, 0.016, 0.062], w: 0.005 },
        { at: [s * 0.028, 0.021, 0.06], w: 0.0055 },
        { at: [s * 0.042, 0.015, 0.052], w: 0.004 },
      ], 10), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), HAIR);
    });

    // Folded banner face scarf covering nose, mouth and chin.
    const scarfSteps = 38;
    const scarfSides = 64;
    const scarf = sweep(smooth([
      { at: [0, -0.122, 0.006], w: 0.063, h: 0.057 },
      { at: [0, -0.075, 0.014], w: 0.062, h: 0.064 },
      { at: [0, -0.02, 0.008], w: 0.068, h: 0.071 },
    ], scarfSteps), { sides: scarfSides, ends: ["open", "open"] });
    const sp = scarf.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < scarfSteps; j++) {
      for (let i = 0; i < scarfSides; i++) {
        const idx = j * scarfSides + i;
        const fold = 1 + Math.sin(j * 0.9) * 0.032;
        sp.setXYZ(idx, sp.getX(idx) * fold, sp.getY(idx), sp.getZ(idx) * fold);
      }
    }
    scarf.computeVertexNormals();
    k.add(scarf, (_x, y) => shade(banner, 0.96 + Math.sin(y * 120) * 0.06));

    // Deep pointed moss-green hood with cloth creases and thick rolled rim.
    const hoodSteps = 48;
    const hoodSides = 72;
    const hood = sweep(smooth([
      { at: [0, -0.052, -0.03], w: 0.079, h: 0.062 },
      { at: [0, 0.024, -0.016], w: 0.09, h: 0.083 },
      { at: [0, 0.074, -0.012], w: 0.071, h: 0.081 },
      { at: [0, 0.12, -0.034], w: 0.038, h: 0.051 },
      { at: [0, 0.15, -0.086], w: 0.01, h: 0.012 },
    ], hoodSteps), { sides: hoodSides, ends: ["open", 0.009] });
    const hp = hood.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < hoodSteps; j++) {
      for (let i = 0; i < hoodSides; i++) {
        const idx = j * hoodSides + i;
        const f = 1 + Math.sin(i * 0.65 + j * 0.4) * 0.024;
        hp.setXYZ(idx, hp.getX(idx) * f, hp.getY(idx), hp.getZ(idx) * f);
      }
    }
    hood.computeVertexNormals();
    k.add(hood, (_x, y) => tone(MOSS, MOSS_LIGHT, Math.max(0, (y + 0.02) * 3.5)));

    // Rolled hood rim framing the face.
    k.add(sweep(Array.from({ length: 56 }, (_, i) => {
      const a = -2.55 + (i / 55) * 5.1;
      return {
        at: [Math.sin(a) * 0.076, 0.01 + Math.cos(a) * 0.076, 0.052 - Math.sin(a) ** 2 * 0.022 + Math.cos(a) * 0.014] as V3,
        w: 0.0105,
        h: 0.0095,
      };
    }), { sides: 24, ends: ["open", "open"], side: [0, 0, 1] }), shade(MOSS, 1.32));

    // Detailed barred hawk feather tucked into a leather band on the hood's left side.
    k.add(shape.box(0.012, 0.018, 0.012), DARK_LEATHER, { x: 0.085, y: 0.032, z: -0.014, rz: -0.25 });
    k.add(feather([0.085, 0.03, -0.012], [0.28, 1, -0.55], 0.17, 0.021, [1, 0, 0.4]), (_x, y) => {
      if (y > 0.13) return 0x5a3a26;
      return Math.floor(y * 85) % 2 ? 0xe1d1b0 : 0xf4ead2;
    }, { crisp: true, thin: 0.35 });
  });
}

function buildTrunk(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  const hem = waist.y - 0.142 * unit;

  // Inner pale sand robe panel visible at the open front of the coat.
  const panelRows = Array.from({ length: 9 }, (_, r) => r / 8).map((t) =>
    Array.from({ length: 7 }, (__, c) => (c / 6) * 2 - 1).map((u): V3 => [
      u * (0.014 + t * 0.016),
      waist.y - 0.016 - t * (waist.y - 0.016 - hem),
      waist.h * (1.1 + t * 0.61),
    ]),
  );
  k.add(sheet(panelRows, 0.003), SAND);

  // Coat skirt falling in deep smooth folds on each leg.
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.34, h: waist.h * 1.52 };
  const skirtG = sweep(smooth([
    { at: [0, hem, 0], w: waist.w * 1.62, h: waist.h * 2.12 },
    { at: [0, hem + 0.016 * unit, 0], w: waist.w * 1.59, h: waist.h * 2.08 },
    { at: [0, (hem + waist.y - 0.035 * unit) / 2, 0], w: waist.w * 1.48, h: waist.h * 1.82 },
    { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
    { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
  ], 28), { sides: 76, ends: ["open", "open"], square: 2.3 });
  fluted(skirtG, 76, (y) => 0.068 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))));
  halves(skirtG).forEach((half, right) =>
    k.follow(right ? "legR" : "legL", withLeg(M), () =>
      k.add(half, (_x, y) => (y < hem + 0.016 * unit ? SAND : TUNIC), { crisp: true }),
    ),
  );

  // Laced dark leather jerkin (`JERKIN`) over the upper torso with crisp `TRIM` border and cream laces.
  const jerkinRings = smooth([
    { at: [0, waist.y - 0.034, 0], w: waist.w * 1.3, h: waist.h * 1.34 },
    { at: [0, waist.y - 0.022, 0], w: waist.w * 1.24, h: waist.h * 1.28 },
    { at: [0, waist.y, 0], w: waist.w * 1.09, h: waist.h * 1.1 },
    { at: [0, chest.y, 0.003], w: chest.w * 1.07, h: chest.h * 1.1 },
    { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.03, h: chest.h * 0.98 },
    { at: [0, shoulder.y + 0.036, 0], w: 0.05, h: 0.046 },
  ], 46);
  k.add(sweep(jerkinRings, { sides: 64, ends: ["open", "open"], square: 2.3 }), (_x, y, _z, n) => {
    if (y < waist.y - 0.022) return TRIM;
    return shade(JERKIN, 0.94 + n.z * 0.08);
  }, { crisp: true });

  // Criss-cross cream leather lacing with brass eyelets on the chest.
  for (const y of [chest.y - 0.032, chest.y - 0.006, chest.y + 0.02, chest.y + 0.042]) {
    both((s) => {
      k.add(shape.box(0.036, 0.0065, 0.006), FLETCH, { y, z: chest.h * 1.11, rz: s * 0.48 });
      k.add(new SphereGeometry(0.0042, 10, 8), GOLD, { x: s * 0.015, y, z: chest.h * 1.13, shine: 0.75 });
    });
  }

  // Hunting knife in stitched sheath & buckled leather pouch at the waist.
  k.group({ x: -waist.w * 1.2, y: waist.y - 0.012, z: 0.026, rx: -0.35, rz: -0.1 }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.01, 0], w: 0.011, h: 0.017 },
      { at: [0, -0.06, 0.004], w: 0.01, h: 0.015 },
      { at: [0, -0.088, 0.008], w: 0.003, h: 0.004 },
    ], 14), { sides: 26, ends: ["open", 0.002] }), 0x5c3e2a);
    k.add(lathe([[0.009, 0.012], [0.0085, 0.052]], 26), 0xe9dcc0);
    k.add(shape.box(0.015, 0.008, 0.038), GOLD, { y: 0.013, shine: 0.75 });
    k.add(new SphereGeometry(0.0065, 12, 8), GOLD, { y: 0.054, shine: 0.75 });
  });
  k.group({ x: waist.w * 1.2, y: waist.y - 0.034, z: 0.02 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.024, 0], w: 0.018, h: 0.028 },
      { at: [0, 0, 0], w: 0.023, h: 0.035 },
      { at: [0, 0.026, 0], w: 0.017, h: 0.03 },
    ], 14), { sides: 26, ends: [0.006, 0.004] }), (_x, y) => (y > 0.004 ? 0x6b4228 : 0x9a6a40), { crisp: true });
    k.add(shape.box(0.006, 0.01, 0.012), GOLD, { x: 0.021, y: 0.002, shine: 0.75 });
  });

  // Owner's sash around waist + curved pleated sash tail cleanly floating outside the skirt.
  k.add(lathe([[1.08, -0.022], [1.13, -0.01], [1.13, 0.01], [1.08, 0.022]], 52, { square: 2.3, ends: ["open", "open"] }), banner, { y: waist.y + 0.012, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  const sashRows: readonly (readonly V3[])[] = Array.from({ length: 12 }, (_, r) => 1 - r / 11).map((t) =>
    Array.from({ length: 13 }, (__, c) => (c / 12) * 2 - 1).map((u): V3 => [
      0.03 + u * (0.024 + t * 0.007),
      waist.y - t * 0.136,
      waist.h * (1.28 + t * 1.02) - Math.abs(u) * 0.006 + (Math.cos(u * Math.PI * 2) * 0.003),
    ]),
  );
  k.follow("legL", withLeg(M), () => {
    k.add(sheet(sashRows, 0.004), byCell(12, (row, col) => {
      if (row === 0) return GOLD;
      return shade(banner, col % 2 ? 1.06 : 0.94);
    }));
  });
  k.add(lathe([[0.017, -0.006], [0.021, 0], [0.017, 0.006]], 32), GOLD, { x: 0.025, y: waist.y + 0.012, z: waist.h * 1.24, rx: Math.PI / 2, shine: 0.78 });
}

function buildCloakAndQuiver(k: Kit): void {
  const { chest, shoulder, unit } = M;

  // Rich folded moss-green ranger cloak (`MOSS`) with `TRIM` hem border and recessed darker moss lining.
  const top = shoulder.y + 0.022 * unit;
  const drop = 0.335 * unit;
  const back = 0.1 * unit;
  const wide = 0.165 * unit;
  const folds = 5;
  const cols = folds * 24;
  const down = Array.from({ length: 28 }, (_, i) => i / 27);
  const at = (a: number, t: number): V3 => {
    const w = chest.w * 1.12 + (wide - chest.w * 1.12) * t ** 0.8;
    const deep = (chest.h * 1.02 + 0.012 * unit) * (1 - 0.75 * a * a * (1 - t * 0.7));
    const fold = -Math.cos(a * Math.PI * folds) * 0.0125 * ease(t / 0.55);
    return [a * w, top - drop * t - Math.abs(a) * 0.012 * (1 - t), -deep - back * t ** 1.4 + fold];
  };
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at((i / cols) * 2 - 1, t)));
  const liningRows = [...down].reverse().map((t) => Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * 2 - 1;
    const w = chest.w * 1.12 + (wide - chest.w * 1.12) * t ** 0.8;
    const deep = (chest.h * 1.02 + 0.012 * unit) * (1 - 0.75 * a * a * (1 - t * 0.7));
    return [a * w, top - drop * t - Math.abs(a) * 0.012 * (1 - t), -deep - back * t ** 1.4 + 0.018] as V3;
  }));

  k.group({ ry: TRUNK_RY * 2.2 }, () => {
    k.soft((_x, y) => 1 - (top - y) / Math.max(0.01, 0.05 * unit * 6), () => {
      k.add(sheet(rows, 0), byCell(cols, (j, i) => {
        if (j >= down.length - 3 || i <= 1 || i >= cols - 2) return TRIM;
        return shade(MOSS, 0.96 + (i % 2 ? 0.04 : -0.04));
      }));
      k.add(sheet(liningRows, 0), MOSS_DARK);
    });
    k.add(sweep(smooth([
      { at: [0, shoulder.y - 0.022 * unit, -0.006], w: chest.w * 1.34, h: chest.h * 1.24 },
      { at: [0, shoulder.y + 0.02 * unit, -0.004], w: chest.w * 1.12, h: chest.h * 1.12 },
      { at: [0, shoulder.y + 0.05 * unit, -0.002], w: 0.046 * unit, h: 0.044 * unit },
    ], 20), { sides: 48, ends: ["open", "open"] }), shade(MOSS, 1.08));
  });

  // Bevelled gold leaf clasp pinning the cloak at the collarbone.
  k.add(plate([[0, -0.027], [0.018, -0.004], [0.01, 0.017], [0, 0.027], [-0.01, 0.017], [-0.018, -0.004]], 0.008, 0.0025), GOLD, { y: shoulder.y + 0.006, z: chest.h * 1.2, rx: -0.35, shine: 0.78 });
  k.add(new SphereGeometry(0.006, 14, 10), 0x4ca84c, { y: shoulder.y + 0.006, z: chest.h * 1.24, shine: 0.8 });

  // Detailed leather quiver slung over the cloak with 6 barred arrows.
  k.group({ x: -chest.w * 0.35, y: chest.y + 0.022, z: -chest.h - 0.066, rz: 0.42, rx: -0.14, s: 1.02 }, () => {
    k.add(lathe([[0.025, -0.1], [0.031, -0.03], [0.035, 0.04], [0.037, 0.072]], 38, { ends: [0.004, "open"] }), HIDE);
    k.add(lathe([[0.04, 0.052], [0.041, 0.074]], 38, { ends: ["open", 0] }), DARK_LEATHER);
    k.add(lathe([[0.034, -0.02], [0.034, -0.008]], 38), GOLD, { shine: 0.65 });
    k.add(lathe([[0.03, -0.065], [0.03, -0.055]], 38), DARK_LEATHER);
    for (const [x, z, h, dark] of [
      [-0.016, 0.006, 0.006, false],
      [0.014, 0.012, 0, true],
      [0.004, -0.014, 0.012, false],
      [-0.006, -0.006, 0.018, true],
      [0.012, -0.006, 0.008, false],
      [-0.004, 0.014, 0.003, true],
    ] as const) {
      k.add(sweep([{ at: [x, 0.068, z], w: 0.004 }, { at: [x, 0.114 + h, z], w: 0.004 }], { sides: 12, ends: ["open", "open"] }), WOOD);
      const fletch = dark ? CREAM : FLETCH;
      for (let v = 0; v < 3; v++) {
        k.group({ x, y: 0.126 + h, z, ry: (v * Math.PI * 2) / 3 }, () => {
          k.add(plate([[0.002, -0.022], [0.014, -0.018], [0.013, 0.016], [0.002, 0.026]], 0.0025), fletch);
        });
      }
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.029 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 18, 14), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const rings = Array.from({ length: 8 }, (_, idx): Ring => {
        const t = idx / 7;
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(rings, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.84, 0.24));
    finger(0.55, -0.35, -2.05, 0.9, 0.24, 0.14);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * M.leg,
  });
  k.add(sweep(smooth([on(-0.15, 0.027), on(0.04, 0.0285), on(0.16, 0.0265), on(0.32, 0.03), on(0.56, 0.034, 0.004), on(0.74, 0.035, 0.002)], 18), { sides: 40, ends: ["open", "open"] }), BOOTS);
  k.add(sweep(smooth([on(0.68, 0.038, 0.002), on(0.72, 0.041, 0.001), on(0.95, 0.0415), on(1, 0.038), on(0.98, 0.032)], 12), { sides: 40, ends: ["open", "open"] }), shade(BOOTS, 1.24));
  k.add(sweep([on(0.38, 0.034, 0.003), on(0.44, 0.0355, 0.003)], { sides: 32, ends: ["open", "open"] }), DARK_LEATHER);
  k.add(shape.box(0.011, 0.012, 0.006), GOLD, { x: on(0.41, 0).at[0], y: on(0.41, 0).at[1], z: on(0.41, 0).at[2] + 0.034 * M.leg, shine: 0.7 });
  k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () => {
    const shoe = smooth([
      { at: [0, 0.024, -0.031], w: 0.021, h: 0.019 },
      { at: [0, 0.027, 0.004], w: 0.0275, h: 0.024 },
      { at: [0, 0.02, 0.05], w: 0.0265, h: 0.016 },
    ], 22);
    k.add(sweep(shoe, { sides: 32, ends: [0.008, 0.013], square: 2.5 }), shade(BOOTS, 0.9));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.1, h: 0.0045 })), { sides: 14, turn: Math.PI / 6, ends: [0.006, 0.013] }), 0x3a2a20);
  });
}

function buildRecurveBow(k: Kit): void {
  const { tip, back, wood, recurve = 0, thick = 1 } = RECURVE;
  const nock = -back - 0.043;
  k.group({ rz: 0.12 }, () => {
    const depth = 0.018 + recurve + back - 0.012;
    const at = (t: number): V3 => [0, t * tip, 0.012 - depth * t * t + (Math.abs(t) > 0.9 ? recurve : 0)];
    const bowRings = smooth([-1, -0.82, -0.58, -0.3, 0, 0.3, 0.58, 0.82, 1].map((t) => ({
      at: at(t),
      w: (0.0155 - Math.abs(t) * 0.006) * thick,
      h: (0.0135 - Math.abs(t) * 0.005) * thick,
    })), 44);
    k.add(sweep(bowRings, { sides: 28, ends: [0.008, 0.008] }), (_x, y, z) => {
      if (Math.abs(y) > tip * 0.88) return CREAM;
      return z < -0.01 ? shade(wood, 0.82) : wood;
    }, { crisp: true });
    k.add(lathe([[0.0195, -0.032], [0.021, 0], [0.0195, 0.032]], 28), DARK_LEATHER, { z: 0.012 });
    for (const y of [-0.032, 0.032]) k.add(lathe([[0.022, y - 0.004], [0.022, y + 0.004]], 28), GOLD, { z: 0.012, shine: 0.7 });

    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip, -back], w: 0.0036 }], { sides: 10, ends: ["open", "open"] }), 0xf4eedd)));
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 14 }), CREAM);
        k.add(plate([[0, 0.042], [0.017, -0.016], [0, -0.004], [-0.017, -0.016]], 0.006, 0.002), STEEL, { y: 0.004, z: 0.104, rx: Math.PI / 2, shine: 0.85 });
        for (let v = 0; v < 3; v++) {
          k.group({ z: nock + 0.03, rz: (v * Math.PI * 2) / 3 }, () => {
            k.add(plate([[0.003, -0.018], [0.016, -0.014], [0.014, 0.016], [0.003, 0.022]], 0.0025), FLETCH, { rx: Math.PI / 2 });
          });
        }
      });
    });
  });
}

function buildRanger(k: Kit, banner: number): void {
  k.group({ s: 1.14 }, () => {
    const reach = M.upper + M.fore;
    const target = (side: 1 | -1, h: V3): V3 => {
      const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], TWIST);
      return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
    };
    const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
    const hintR = turned(STANCE.elbowR, -TWIST);
    const hintL = turned(STANCE.elbowL, -TWIST);

    both((side) => {
      const hip: V3 = [side * M.hip.x, M.hip.y, 0];
      const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
      const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
      k.part(side > 0 ? "legL" : "legR", hip, () => {
        k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
        k.add(sweep(smooth([
          { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
          { at: lerp(hip, mid, 0.45), w: 0.038 * M.leg },
          { at: lerp(hip, mid, 0.8), w: 0.034 * M.leg },
          { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
        ], 32), { sides: 48, ends: ["open", 0.008] }), LEGS);
        k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
      });
    });

    k.part("chest", [0, M.waist.y, 0], () => {
      k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, banner)));
      k.group({ ry: TWIST }, () => {
        buildCloakAndQuiver(k);
        k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner)));

        const buildArm = (side: 1 | -1, hand: V3, hint: V3, bracer: boolean, hold: (at: V3) => void): void => {
          const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
          const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
          const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
          const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
          const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
          const size = Math.hypot(...way) || 1;
          const bent = (x: number, y: number, z: number): number =>
            0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

          k.part(side > 0 ? "armL" : "armR", shoulder, () => {
            k.part(side > 0 ? "foreL" : "foreR", mid, () => {
              k.soft(bent, () => {
                const sleeveRings = smooth([
                  up(-0.14, 0.031),
                  up(0.24, 0.039),
                  up(0.84, 0.032),
                  down(0.18, 0.033),
                  down(0.45, 0.033),
                  down(0.82, 0.025),
                ], 46);
                const foreLenSq = (end[0] - mid[0]) ** 2 + (end[1] - mid[1]) ** 2 + (end[2] - mid[2]) ** 2 || 1;
                k.add(sweep(sleeveRings, { sides: 48, ends: ["open", "open"] }), (x, y, z, n) => {
                  const alongFore = ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / foreLenSq;
                  if (alongFore > 0.14) return shade(SAND, 0.96 + n.y * 0.06);
                  return shade(SLEEVE, 0.96 + n.y * 0.06);
                }, { crisp: true });
                if (bracer) {
                  k.add(sweep(smooth([down(0.36, 0.0345), down(0.78, 0.0285)], 12), { sides: 34, ends: ["open", "open"] }), DARK_LEATHER);
                  for (const t of [0.44, 0.6, 0.72]) {
                    const p = down(t, 0.032).at;
                    k.add(new SphereGeometry(0.0045, 10, 8), GOLD, { x: p[0], y: p[1] + 0.022, z: p[2], shine: 0.75 });
                  }
                }
              });
              buildHand(k, end, mid);
              hold(end);
            });
          });
        };

        buildArm(-1, hands.R, hintR, false, () => {});
        buildArm(1, hands.L, hintL, true, (hand) => {
          k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: M.unit }, () => buildRecurveBow(k));
        });
      });
    });
  });
}

export const rangers: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildRanger(k, banner),
};
