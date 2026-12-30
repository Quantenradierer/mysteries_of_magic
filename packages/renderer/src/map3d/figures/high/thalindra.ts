// High-detail Thalindra, the Elven Archer (docs/art/high-detail.md): sculpted elven face with layered eyes and ears,
// 3-strand woven golden plait with beaded rings, feathered winged circlet with faceted emerald, leaf-veined cuirass,
// layered sculpted leaf skirt over pleated tunic, embroidered cloak with elven crest, quiver with shoulder strap,
// articulated archer's hands, laced boots with leaf knee-guards, and laminated recurve bow.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { thalindra as ordinary } from "../thalindra";
import { inHead, point, rosy } from "../body";
import type { Finished } from "../finished";
import { CREST, gaze, hair } from "../hero-form";
import { cloak, lock, measures } from "../heroes-17";
import { tone } from "../pelt";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, type Measures, shade, WOOD } from "../soldier";

const SKIN = 0xf5d5b6;
const HAIR = 0xf0c65a;
const GREEN = 0x4f9558;
const LEAF = 0x6fb56a;
const EMERALD = 0x58d08a;
const BOOT = 0x5c9150;
const TUNIC = 0xf0e9d2;
const HOSE = 0xe9e2c8;

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const M: Measures = measures({ unit: 1.18, legs: 1.36, wide: 0.86, waist: 0.76, deep: 0.88, head: 0.93, arms: 1.1, arm: 0.78, leg: 0.86 });
const STANCE = {
  twist: -0.55,
  handR: [0.62, 0.04, 0.68] as V3,
  handL: [-0.34, 0.06, 0.93] as V3,
  elbowR: [-1, 0.2, 0.3] as V3,
  elbowL: [1, -0.7, 0] as V3,
  feet: { left: 0.075, right: -0.06 },
};

/** A sculpted 3D leaf with curved edges, raised central vein and clean rich colour (shine <= 0.22 so green stays rich). */
function leaf(k: Kit, long: number, w: number, colour: number, bulge = 0.009, goldEdge = false): void {
  const row = (t: number, wide: number, up: number): V3[] =>
    [-1, -0.5, 0, 0.5, 1].map((a) => [a * wide * w, -long * t, (1 - a * a) * bulge * up - Math.abs(a) * 0.0015]);
  const rows = [
    row(1, 0.04, 0),
    row(0.76, 0.66, 0.72),
    row(0.44, 1.0, 1.05),
    row(0.18, 0.86, 0.82),
    row(0, 0.66, 0.56),
  ];
  k.add(sheet(rows, 0.0022), (x, y) => {
    const shadeK = Math.max(0, 1 - Math.abs(x) / (w * 1.1)) * 0.35 + Math.max(0, 1 + y / long) * 0.15;
    return tone(shade(colour, 0.92), shade(colour, 1.1), shadeK);
  }, { shine: 0.18 });
  // Raised gold central vein.
  k.add(sweep([
    { at: [0, 0, bulge * 0.56 + 0.0018], w: w * 0.095, h: 0.0022 },
    { at: [0, -long * 0.44, bulge * 1.05 + 0.0018], w: w * 0.085, h: 0.002 },
    { at: [0, -long * 0.99, 0.0015], w: w * 0.025, h: 0.001 },
  ], { sides: 5, ends: [0.002, 0.001] }), GOLD, { shine: 0.82 });
  if (!goldEdge) return;
  // Crisp 3D gold rim piping along both margins of the leaf.
  both((s) => {
    k.add(sweep([
      { at: [s * w * 0.64, 0, -0.0004], w: 0.0015 },
      { at: [s * w * 0.96, -long * 0.44, -0.0004], w: 0.0016 },
      { at: [s * w * 0.64, -long * 0.76, -0.0004], w: 0.0014 },
      { at: [s * w * 0.04, -long * 1.02, 0.0005], w: 0.0011 },
    ], { sides: 4, ends: [0.001, 0.001], side: [0, 0, 1] }), GOLD, { shine: 0.82 });
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Smooth sculpted elven face and slender neck.
    k.add(sweep(smooth([
      { at: [0, -0.086, 0.018], w: 0.018, h: 0.019 },
      { at: [0, -0.064, 0.011], w: 0.037, h: 0.041 },
      { at: [0, -0.025, 0.005], w: 0.059, h: 0.062 },
      { at: [0, 0.022, 0], w: 0.065, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
    ], 12), { sides: 24, ends: [0.004, 0.014] }), rosy(SKIN));
    k.add(sweep([
      { at: [0, -0.122, -0.01], w: 0.029, h: 0.03 },
      { at: [0, -0.05, -0.004], w: 0.025, h: 0.026 },
    ], { sides: 14, ends: ["open", "open"] }), shade(SKIN, 0.89));

    // Delicate nose with bridge, tip and subtle wings; fuller sculpted lips.
    k.add(sweep(smooth([
      { at: [0, 0.019, 0.061], w: 0.0045, h: 0.0055 },
      { at: [0, -0.008, 0.072], w: 0.006, h: 0.0072 },
      { at: [0, -0.022, 0.0745], w: 0.0074, h: 0.0075 },
      { at: [0, -0.028, 0.066], w: 0.0052, h: 0.0048 },
    ], 7), { sides: 10, ends: [0, 0.002] }), shade(SKIN, 0.96));
    both((s) => k.add(new SphereGeometry(0.0036, 7, 5), shade(SKIN, 0.95), { x: s * 0.0068, y: -0.0225, z: 0.0665 }));
    k.add(sweep([-0.016, -0.007, 0, 0.007, 0.016].map((x): Ring => ({
      at: [x, -0.045 + Math.abs(x) * 0.06, 0.0585 - x * x * 14],
      w: Math.abs(x) > 0.011 ? 0.0016 : 0.0044,
    })), { sides: 8, side: [0, 1, 0], ends: ["open", "open"] }), 0xc86b64);

    // Expressive emerald eyes with fine lash line and slender golden brows.
    both((s) => {
      gaze(k, s, [0.0275, 0.001, 0.0595], 0.0138, 0x2f8a5a, { tall: 1.12 });
      k.add(sweep(smooth([
        { at: [s * 0.011, 0.0105, 0.065], w: 0.0014 },
        { at: [s * 0.028, 0.0148, 0.064], w: 0.0023 },
        { at: [s * 0.047, 0.0112, 0.053], w: 0.0014 },
      ], 7), { sides: 6, side: [0, 1, 0] }), 0x453228);
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.0225, 0.0665], w: 0.0028 },
        { at: [s * 0.028, 0.0275, 0.064], w: 0.0034 },
        { at: [s * 0.048, 0.0215, 0.05], w: 0.0017 },
      ], 7), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(HAIR, 0.72));
    });

    // Combed golden hair crown + sweeping temple waves + face-framing side locks.
    hair(k, [
      { at: [0, -0.056, -0.034], w: 0.05, h: 0.034 },
      { at: [0, -0.02, -0.022], w: 0.07, h: 0.05 },
      { at: [0, 0.03, -0.012], w: 0.0755, h: 0.07 },
      { at: [0, 0.066, -0.004], w: 0.06, h: 0.064 },
      { at: [0, 0.088, -0.006], w: 0.026, h: 0.03 },
    ], HAIR, { sides: 30, steps: 10, depth: 0.085, tips: 0 });

    both((s) => {
      lock(k, [
        [s * 0.004, 0.075, 0.048],
        [s * 0.03, 0.062, 0.058],
        [s * 0.058, 0.032, 0.048],
        [s * 0.067, -0.018, 0.035],
        [s * 0.064, -0.076, 0.033],
        [s * 0.055, -0.132, 0.038],
      ], 0.0155, (_x, y) => tone(HAIR, shade(HAIR, 1.14), (y + 0.13) / 0.2), { side: [0, 0, 1], sides: 10, tip: 0.12 });

      // Long pointed elven ears with inner ridge + filigree emerald drop earring.
      k.add(point([s * 0.058, -0.014, 0.0], [s * 0.108, 0.02, -0.022], [s * 0.172, 0.08, -0.054], 0.019, { flat: 0.38, full: 0.85, sides: 12 }), SKIN);
      k.add(point([s * 0.065, -0.011, 0.002], [s * 0.104, 0.017, -0.016], [s * 0.145, 0.056, -0.04], 0.0085, { flat: 0.35, full: 0.7, sides: 8 }), shade(SKIN, 0.88));
      k.add(lathe([[0.003, -0.01], [0.0075, -0.003], [0.0045, 0.008], [0.002, 0.014]], 10), GOLD, { x: s * 0.071, y: -0.036, z: 0.004, shine: 0.85 });
      k.add(shape.gem(0.0045), EMERALD, { x: s * 0.071, y: -0.047, z: 0.004, shine: 0.75 });

      // Winged circlet: 4 sculpted feathered gold pinions per side with raised central quill.
      for (let i = 0; i < 4; i++) {
        k.group({ x: s * 0.075, y: 0.041, z: 0.021 - i * 0.005, rx: -0.45 - i * 0.36, rz: -s * (0.18 + i * 0.04) }, () => {
          const len = 0.114 - i * 0.018;
          k.add(sweep(smooth([
            { at: [0, 0, 0], w: 0.0045, h: 0.0095 },
            { at: [0, len * 0.38, 0.002], w: 0.0055, h: 0.014 - i * 0.0012 },
            { at: [0, len * 0.76, -0.004], w: 0.0035, h: 0.009 },
            { at: [0, len, -0.007], w: 0.0012, h: 0.0018 },
          ], 8), { sides: 10, ends: ["open", 0.002] }), (_x, y) => tone(GOLD, shade(GOLD, 1.18), y / 0.1), { shine: 0.88 });
          k.add(sweep([
            { at: [s * 0.004, 0.005, 0], w: 0.0016 },
            { at: [s * 0.0045, len * 0.5, 0], w: 0.0014 },
            { at: [s * 0.002, len * 0.92, -0.006], w: 0.0008 },
          ], { sides: 4, ends: [0.001, 0.001] }), shade(GOLD, 1.16), { shine: 0.9 });
        });
      }
    });

    // Bevelled gold circlet band with engraved rim and prong-set emerald centerpiece.
    k.add(lathe([[0.0755, 0.031], [0.0795, 0.034], [0.0805, 0.039], [0.079, 0.044], [0.0755, 0.046]], 32, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.88 });
    k.add(plate([[0, -0.016], [0.012, 0.006], [0, 0.034], [-0.012, 0.006]], 0.009, 0.0025), GOLD, { y: 0.035, z: 0.074, shine: 0.85 });
    k.add(plate([[0, -0.011], [0.0085, 0.006], [0, 0.028], [-0.0085, 0.006]], 0.007, 0.002), EMERALD, { y: 0.035, z: 0.078, shine: 0.85 });

    // Woven 3-strand chevron golden plait down her back, bound with 3 beaded gold rings and wispy tassel tail.
    const spine = (t: number): V3 => {
      const i = t * 13;
      return [0, -0.03 - i * 0.024, -0.078 - Math.sin(Math.min(1, i / 3) * HALF) * 0.03 - i * 0.0085];
    };
    const braidNodes = Array.from({ length: 24 }, (_, j) => j / 23);
    both((s) => {
      const sideStrand = braidNodes.map((t): Ring => {
        const [bx, by, bz] = spine(t);
        const w = (1 - t * 0.36) * 0.0145;
        const weave = Math.sin(t * 20 + (s > 0 ? 0 : Math.PI));
        return { at: [bx + s * (0.0095 + weave * 0.004) * (1 - t * 0.3), by, bz - weave * 0.0045], w, h: w * 0.8 };
      });
      k.add(sweep(sideStrand, { sides: 8, ends: [0.006, 0.008] }), (_x, _y, _z, n) => shade(HAIR, n.x * s > 0 ? 1.12 : 0.96));
    });
    const centerStrand = braidNodes.map((t): Ring => {
      const [bx, by, bz] = spine(t);
      const w = (1 - t * 0.38) * 0.013;
      return { at: [bx + Math.sin(t * 22) * 0.003, by, bz - 0.0035], w, h: w * 0.9 };
    });
    k.add(sweep(centerStrand, { sides: 8, ends: [0.006, 0.008] }), shade(HAIR, 0.92));
    // Tapered hair tassel below the bottom gold ring.
    const tipBase = spine(0.95);
    k.add(sweep([
      { at: tipBase, w: 0.014, h: 0.012 },
      { at: [tipBase[0], tipBase[1] - 0.036, tipBase[2] - 0.012], w: 0.009, h: 0.008 },
      { at: [tipBase[0], tipBase[1] - 0.068, tipBase[2] - 0.02], w: 0.0015, h: 0.0015 },
    ], { sides: 8, ends: ["open", 0.002] }), shade(HAIR, 1.06));
    for (const [y, z, r] of [[-0.1, -0.131, 0.0245], [-0.205, -0.168, 0.022], [-0.31, -0.203, 0.0195]] as const) {
      k.add(lathe([[r * 0.92, -0.008], [r * 1.1, -0.004], [r * 1.1, 0.004], [r * 0.92, 0.008]], 16), GOLD, { y, z, rx: 0.33, shine: 0.85 });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  // Softly fluted cream under-skirt tucked cleanly INSIDE the leaf skirt so it peeks from below without clipping leaves.
  k.add(sweep([
    { at: [0, w.y - 0.066 * u, 0], w: w.w * 1.24, h: w.h * 1.26 },
    { at: [0, w.y - 0.034 * u, 0], w: w.w * 1.12, h: w.h * 1.14 },
    { at: [0, w.y, 0], w: w.w * 0.98, h: w.h * 0.98 },
  ], { sides: 24, ends: ["open", "open"], square: 2.2 }), (x, y) => (y < w.y - 0.058 * u ? GOLD : shade(TUNIC, 0.96 + Math.sin(x * 90) * 0.04)), { crisp: true });

  // Sculpted green & leaf-green cuirass (low shine so the green stays lush and clean).
  k.add(sweep(smooth([
    { at: [0, w.y - 0.006, 0], w: w.w * 1.04, h: w.h * 1.06 },
    { at: [0, w.y + 0.03 * u, 0.001], w: w.w * 1.08, h: w.h * 1.08 },
    { at: [0, c.y - 0.006, 0.005], w: c.w * 0.97, h: c.h * 1.13 },
    { at: [0, c.y + 0.016, 0.009], w: c.w * 1.01, h: c.h * 1.21 },
    { at: [0, s.y + 0.004, 0.002], w: c.w * 0.97, h: c.h * 0.94 },
    { at: [0, s.y + 0.03 * u, 0], w: 0.036 * u, h: 0.034 * u },
  ], 14), { sides: 28, ends: ["open", "open"], square: 2.2 }), (_x, y) => (y > s.y + 0.014 ? GOLD : y > c.y + 0.028 ? LEAF : GREEN), { crisp: true, shine: 0.22 });

  // Raised 3D gold leaf-vein piping running along front V-ribs and center seam.
  k.add(sweep([
    { at: [0, w.y + 0.01, w.h * 1.09], w: 0.004 },
    { at: [0, c.y + 0.015, c.h * 1.23], w: 0.004 },
    { at: [0, s.y + 0.012, c.h * 0.94], w: 0.0035 },
  ], { sides: 6, ends: [0.002, 0.002], side: [1, 0, 0] }), GOLD, { shine: 0.85 });
  both((sd) => {
    k.add(sweep(smooth([
      { at: [sd * 0.005, w.y + 0.01, w.h * 1.1], w: 0.0045 },
      { at: [sd * 0.034, c.y - 0.006, c.h * 1.18], w: 0.0045 },
      { at: [sd * 0.068, c.y + 0.036, c.h * 0.92], w: 0.004 },
    ], 8), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
  });

  // Profiled gold belt with ornate leaf-clasp buckle and emerald cabochon.
  k.add(lathe([[1.02, -0.013 * u], [1.09, -0.009 * u], [1.11, 0], [1.09, 0.009 * u], [1.02, 0.013 * u]], 28, { square: 2.2, ends: ["open", "open"] }), GOLD, { y: w.y, s: [w.w * 1.03, 1, w.h * 1.05], shine: 0.82 });
  k.add(plate([[0, -0.02], [0.016, 0], [0, 0.022], [-0.016, 0]], 0.008, 0.002), GOLD, { y: w.y, z: w.h * 1.15, shine: 0.88 });
  k.add(shape.gem(0.0075), EMERALD, { y: w.y, z: w.h * 1.19, s: [0.8, 1.15, 0.6], shine: 0.85 });

  // Two staggered tiers of sculpted curved leaves forming the tasset skirt (flared cleanly outside the under-skirt).
  for (const [n, y, r, long, c0, rim] of [[12, -0.032, 1.27, 0.088, shade(GREEN, 0.94), true], [10, -0.006, 1.16, 0.068, LEAF, false]] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + (n % 2 ? 0 : 0.5)) / n) * TAU;
      k.group({ x: Math.sin(a) * w.w * r, y: w.y + y, z: Math.cos(a) * w.h * r, ry: a }, () => {
        k.group({ rx: -0.44 }, () => leaf(k, long * u, 0.03 * u, c0, 0.009, rim));
      });
    }
  }
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // Three-tiered overlapping leaf pauldrons on both shoulders.
  both((s) => {
    for (let i = 2; i >= 0; i--) {
      k.group({ x: s * (m.shoulder.x * 0.9 + i * 0.011), y: m.shoulder.y + 0.048 - i * 0.021, ry: s * HALF }, () => {
        k.group({ rx: -0.68 + i * 0.19 }, () => leaf(k, 0.084 - i * 0.005, 0.048 - i * 0.003, i === 1 ? LEAF : GREEN, 0.017, i === 0));
      });
    }
  });

  // Flowing cloak (`x1`) in owner's colour, gold border, green lining, with gold leaf crest placed cleanly below the braid.
  cloak(k, m, {
    colour: banner,
    trim: GOLD,
    edge: 0.065,
    lining: GREEN,
    end: 0.18,
    top: 0.095,
    hem: 0.175,
    back: 0.13,
    depth: 0.016,
    wrap: 0.032,
    folds: 7,
    crest: { outline: CREST.leaf, colour: GOLD, at: 0.7, size: 0.048 },
  });

  // Draped owner-colour collar/stole around neck and shoulders with gold edge trim, gold leaf brooch and emerald.
  k.add(sweep([
    [-0.1, 0.012, 0.01], [-0.072, 0.036, -0.03], [0, 0.044, -0.052], [0.072, 0.036, -0.03],
    [0.1, 0.012, 0.01], [0.052, 0.004, 0.056], [0, -0.01, 0.068], [-0.052, 0.004, 0.056], [-0.1, 0.012, 0.01],
  ].map(([x, y, z]) => ({ at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.0145, h: 0.012 })), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => (y < m.shoulder.y + 0.001 ? GOLD : banner), { crisp: true });
  k.group({ y: m.shoulder.y + 0.016, z: 0.08 }, () => {
    leaf(k, 0.046, 0.018, GOLD, 0.007);
    k.add(shape.gem(0.0075), EMERALD, { y: -0.014, z: 0.008, s: [0.85, 1.2, 0.6], shine: 0.85 });
  });

  // Ornate leather & green quiver on her back + diagonal leather shoulder strap sitting cleanly over the cuirass with gold buckle.
  k.add(sweep(smooth([
    { at: [-0.048, m.shoulder.y + 0.032, 0.022], w: 0.009, h: 0.004 },
    { at: [-0.018, m.chest.y + 0.016, m.chest.h * 1.28], w: 0.009, h: 0.004 },
    { at: [0.014, m.chest.y - 0.016, m.chest.h * 1.25], w: 0.009, h: 0.004 },
    { at: [0.042, m.waist.y + 0.022, m.waist.h * 1.18], w: 0.009, h: 0.004 },
    { at: [0.074, m.waist.y + 0.012, 0.0], w: 0.009, h: 0.004 },
    { at: [0.02, m.waist.y + 0.02, -m.waist.h * 1.12], w: 0.009, h: 0.004 },
    { at: [-0.055, m.chest.y + 0.02, -m.chest.h * 1.14], w: 0.009, h: 0.004 },
  ], 12), { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), DARK_LEATHER);
  k.add(shape.box(0.016, 0.018, 0.006), GOLD, { x: -0.012, y: m.chest.y + 0.012, z: m.chest.h * 1.3, rz: -0.65, shine: 0.85 });

  k.group({ x: -0.055, y: m.chest.y + 0.03, z: -m.chest.h - 0.052, rz: 0.36, rx: -0.12, s: m.unit }, () => {
    k.add(lathe([[0.011, -0.135], [0.025, -0.1], [0.031, 0.082]], 20, { ends: [0.004, "open"] }), GREEN, { shine: 0.2 });
    for (const y of [-0.08, -0.005, 0.076]) {
      const r = 0.03 + y * 0.03;
      k.add(lathe([[r, y - 0.008], [r + 0.005, y], [r, y + 0.008]], 20, { ends: ["open", y > 0.05 ? 0 : "open"] }), GOLD, { shine: 0.85 });
    }
    // Six fletched arrows at varied heights and angles.
    const arrows: readonly [number, number, number, number][] = [
      [-0.014, 0.008, 0.006, 0.05],
      [0.014, 0.01, 0, -0.06],
      [0.0, -0.014, 0.014, 0.02],
      [0.004, 0.003, 0.024, -0.03],
      [-0.008, -0.006, 0.018, 0.04],
      [0.009, -0.004, -0.004, -0.04],
    ];
    for (const [x, z, h, tilt] of arrows) {
      k.group({ x, y: 0.07 + h, z, rz: tilt }, () => {
        k.add(lathe([[0.0026, 0], [0.0026, 0.082]], 8), WOOD);
        k.add(lathe([[0.0032, 0.078], [0.004, 0.084], [0.0025, 0.088]], 8), GOLD, { shine: 0.8 });
        for (const ry of [0, (TAU / 3), (TAU * 2) / 3]) {
          k.add(plate([[0, -0.024], [0.011, -0.02], [0.012, 0.018], [0, 0.03]], 0.0022), h > 0.01 ? LEAF : CREAM, { y: 0.056, ry, thin: 0.4 });
        }
      });
    }
  });
}

/** Articulated elven hand: palm + 4 multi-segment fingers + opposable thumb. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3, isDrawHand: boolean): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.76, 12, 9), SKIN, { x: c * 0.28, z: d * 0.28, s: [0.95, 1.02, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.28, 0.62, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const kn = idx === 1 || idx === 2 ? 1.15 : 0.92;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) * kn };
      });
      k.add(sweep(pts, { sides: 8, ends: ["open", w * 0.45], side: [0, 1, 0] }), isDrawHand && Math.abs(y) < 0.4 ? LEATHER : shade(SKIN, 1.02));
    };
    [-0.62, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.65, (isDrawHand ? 3.1 : 3.8) - Math.abs(i - 1.5) * 0.14, 0.84, 0.2));
    finger(0.54, -0.4, -2.0, 0.88, 0.21, 0.14);
  });
}

function buildBoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const s = Math.sign(x) || 1;
  // Smooth 18-sided sculpted high boot with calf curve, ankle folds and gold cuff.
  k.add(sweep(smooth([
    { at: [x, y - 0.012 * u, z], w: 0.024 * m.leg },
    { at: lerp(ankle, knee, 0.12), w: 0.0225 * m.leg },
    { at: [lerp(ankle, knee, 0.55)[0], lerp(ankle, knee, 0.55)[1], lerp(ankle, knee, 0.55)[2] - 0.005], w: 0.0355 * m.leg },
    { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.038 * m.leg },
  ], 10), { sides: 18, ends: ["open", 0] }), (_px, py) => (py > knee[1] - 0.01 ? GOLD : BOOT), { crisp: true });
  // Leather calf & ankle straps with gold buckles and outer boot lacing.
  for (const [t, r] of [[0.14, 0.0245], [0.78, 0.0375]] as const) {
    const p = lerp(ankle, knee, t);
    k.add(lathe([[r * m.leg, -0.0045], [(r + 0.002) * m.leg, 0], [r * m.leg, 0.0045]], 16), DARK_LEATHER, { x: p[0], y: p[1], z: p[2] });
    k.add(shape.box(0.009, 0.011, 0.006), GOLD, { x: p[0] + s * r * m.leg, y: p[1], z: p[2], shine: 0.8 });
  }
  for (let i = 0; i < 4; i++) {
    const p = lerp(ankle, knee, 0.25 + i * 0.12);
    k.add(shape.box(0.006, 0.004, 0.012), GOLD, { x: p[0] + s * 0.03 * m.leg, y: p[1], z: p[2], shine: 0.75 });
  }
  // Leaf-shaped knee guard with raised gold vein and rim.
  k.group({ x: knee[0], y: knee[1] - 0.044, z: knee[2] + 0.037 * m.leg, rx: Math.PI - 0.12 }, () => leaf(k, 0.088 * u, 0.028 * u, LEAF, 0.009, true));
  // Pointed elven shoe with separate dark leather sole and heel.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    const shoe = smooth([
      { at: [0, 0.021, -0.03], w: 0.0185, h: 0.018 },
      { at: [0, 0.024, 0.004], w: 0.0235, h: 0.024 },
      { at: [0, 0.015, 0.046], w: 0.022, h: 0.014 },
      { at: [0, 0.017, 0.076], w: 0.004, h: 0.005 },
    ], 8);
    k.add(sweep(shoe, { sides: 14, ends: [0.007, 0.003], square: 2.3 }), shade(BOOT, 0.88));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.02] as V3, w: w * 1.06, h: 0.004 })), { sides: 8, ends: [0.005, 0.003] }), DARK_LEATHER);
  });
}

function buildBow(k: Kit): void {
  const [tip, back, nock] = [0.3, -0.066, -0.122];
  k.group({ rz: 0.12 }, () => {
    const line: readonly (readonly [number, number])[] = [
      [0, 0.012], [0.05, 0.016], [0.11, 0.004], [0.18, -0.034], [0.24, -0.062], [0.285, -0.064], [0.312, -0.036],
    ];
    const at = (i: number): V3 => { const [y, z] = line[Math.abs(i)]!; return [0, Math.sign(i) * y, z]; };
    const bowPts = smooth(Array.from({ length: 13 }, (_, j) => j - 6).map((i) => ({
      at: at(i),
      w: 0.0135 - Math.abs(i) * 0.0011,
      h: 0.0125 - Math.abs(i) * 0.0012,
    })), 31);
    k.add(sweep(bowPts, { sides: 16, ends: [0.005, 0.005] }), (_x, _y, z) => (z < -0.04 ? 0xd9c28a : 0xe9d9ae), { shine: 0.25 });
    // Sculpted green leather grip with wrapped cord rings and gold ferrules.
    k.add(lathe(Array.from({ length: 9 }, (_, i) => [0.017 + (i % 2 ? 0.0022 : 0), -0.036 + i * 0.009] as const), 16), (_x, y) => (Math.abs(y) > 0.03 ? GOLD : GREEN), { z: 0.014, crisp: true });
    both((s) => {
      for (const [y, z, rx] of [[0.078, 0.012, -0.1], [0.175, -0.034, -0.45], [0.25, -0.063, -0.15]] as const) {
        k.add(lathe([[0.016, -0.007], [0.019, 0], [0.016, 0.007]], 14), GOLD, { y: s * y, z, rx: s * rx, shine: 0.85 });
      }
      k.add(lathe([[0.007, -0.012], [0.0115, 0], [0.003, 0.02]], 12), GOLD, { y: s * 0.312, z: -0.036, rx: s * 0.65, shine: 0.85 });
    });

    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.003 }, { at: [0, s * 0.285, back], w: 0.003 }], { sides: 6, ends: ["open", "open"] }), 0xfff6da)));
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.0052 }, { at: [0, 0.004, 0.11], w: 0.0052 }], { sides: 10 }), CREAM);
        k.add(lathe([[0.006, 0], [0.007, 0.008], [0.005, 0.014]], 10), GOLD, { y: 0, z: nock, rx: HALF, shine: 0.8 });
        k.add(lathe([[0.0062, 0.098], [0.007, 0.106]], 10), GOLD, { y: 0.004, rx: HALF, shine: 0.85 });
        k.add(sweep([
          { at: [0, 0.004, 0.106], w: 0.005, h: 0.004 },
          { at: [0, 0.004, 0.12], w: 0.017, h: 0.0055 },
          { at: [0, 0.004, 0.168], w: 0.001, h: 0.001 },
        ], { sides: 4 }), GOLD, { shine: 0.9, facet: true });
        for (const rz of [0, (TAU / 3), (TAU * 2) / 3]) {
          k.group({ rz, z: nock + 0.03 }, () => {
            k.add(sheet([[[0, 0.004, -0.025], [0, 0.004, 0.026]], [[0, 0.021, -0.029], [0, 0.018, 0.011]]], 0.0015), (_x, y) => (y > 0.014 ? CREAM : LEAF), { thin: 0.4 });
          });
        }
      });
    });
  });
}

function buildThalindra(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  // Legs: right then left (matching ordinary soldier.ts order).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.039 * M.leg },
        { at: lerp(hip, mid, 0.8), w: 0.034 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 10), { sides: 18, ends: ["open", 0.014 * M.leg] }), HOSE);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildBoot(k, M, end, mid));
    });
  });

  // Upper body: chest (with cloak x1), head, armR -> foreR, armL -> foreL (with bow, string, arrow).
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, M, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              // Smooth pleated cream sleeve.
              k.add(sweep(smooth([up(-0.14, 0.029), up(0.22, 0.039), up(0.86, 0.031), down(0.24, 0.03)], 12), { sides: 18, ends: [0.014 * M.arm, "open"] }), TUNIC);
              // Contoured green archer's bracer with gold cuff bands.
              k.add(sweep([
                down(0.12, 0.0345), down(0.17, 0.0365), down(0.22, 0.034),
                down(0.5, 0.031), down(0.76, 0.0265), down(0.82, 0.0285), down(0.86, 0.0265),
              ], { sides: 18, ends: ["open", "open"] }), (x, y, z) => {
                const t = past(x, y, z);
                return t < 0.19 || t > 0.79 ? GOLD : GREEN;
              }, { shine: 0.2, crisp: true });
            });
            buildHand(k, M, end, mid, side < 0);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {});
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildBow(k));
      });
    });
  });
}

export const thalindra: Finished = {
  ...ordinary,
  build: buildThalindra,
};
