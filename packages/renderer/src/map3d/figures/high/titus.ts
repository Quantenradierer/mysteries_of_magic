// High-detail Titus, the ranger (docs/art/high-detail.md): rugged sculpted woodsman face with layered beard,
// moustache and combed wavy shoulder-length hair; soft pinched ranger hat with stitched brim, leather band, gold
// clasp and plumed banner feather; laced leather jerkin with gold eyelets, crisp pleated banner tunic, hunting knife
// and hip pouch; folded leaf-crested green cloak, full double-lamed pauldrons, strapped quiver of feathered arrows;
// laced archer bracers with buckles and articulated fingers, cuffed laced boots, and a laminated horn-tipped longbow.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, neck, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, hair, visage } from "../hero-form";
import { BODY, KIT, titus as ordinary } from "../titus";
import { cape, strand } from "../persons";
import { baldric } from "../sets";
import { both, CREAM, DARK_LEATHER, type Fit, GOLD, LEATHER, type Measures, shade, STEEL } from "../soldier";

const SKIN = 0xd9a67c;
const HAIR = 0x8a5632;
const GREEN = 0x5d8142;
const LEAF = 0x7a9a4c;
const HIDE = 0x9a7048;
const SLEEVE = 0xd8cba8;
const TROUSERS = 0x7a6a50;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const TWO_THIRDS_PI = (Math.PI * 2) / 3;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    // Rugged sculpted woodsman face with strong jaw, nose, lips, ears, and forest-green eyes.
    visage(k, SKIN, 1.2);
    neck(k, SKIN, 0.036);
    k.add(sweep(smooth([
      { at: [0, 0.014, 0.059], w: 0.0065, h: 0.006 },
      { at: [0, -0.01, 0.072], w: 0.0105, h: 0.0095 },
      { at: [0, -0.022, 0.076], w: 0.0135, h: 0.0105 },
    ], 8), { sides: 10, ends: ["open", 0.005] }), rosy(SKIN));

    both((s) => {
      k.add(new SphereGeometry(0.0055, 7, 5), shade(SKIN, 0.94), { x: s * 0.011, y: -0.023, z: 0.068 });
      // Eye: sclera, forest-green iris, dark pupil, bright highlight, and upper lid crease.
      k.add(new SphereGeometry(0.0124, 10, 7), 0xf4eee4, { x: s * 0.0275, y: 0, z: 0.057, s: [1.02, 1.06, 0.56] });
      k.add(new SphereGeometry(0.0088, 9, 6), 0x2a3820, { x: s * 0.027, y: 0, z: 0.0612, s: [0.92, 1.08, 0.5] });
      k.add(new SphereGeometry(0.0052, 8, 5), 0x10160c, { x: s * 0.027, y: 0, z: 0.0636, s: [0.9, 1.06, 0.45] });
      k.add(shape.gem(0.0032), 0xffffff, { x: s * 0.027 + 0.0036, y: 0.0042, z: 0.0652 });
      k.add(sweep([-1, 0, 1].map((t): Ring => ({
        at: [s * 0.0275 + t * 0.0125, 0.0095 - Math.abs(t) * 0.005, 0.061 - Math.abs(t) * 0.006],
        w: 0.0032,
        h: 0.0034,
      })), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.87));
      // Thick woodsman brows.
      k.add(sweep(smooth([
        { at: [s * 0.008, 0.024, 0.07], w: 0.007, h: 0.0065 },
        { at: [s * 0.03, 0.025, 0.066], w: 0.0088, h: 0.007 },
        { at: [s * 0.052, 0.019, 0.048], w: 0.004, h: 0.004 },
      ], 7), { sides: 7, ends: [0.003, 0.003], side: [0, 1, 0] }), shade(HAIR, 0.8));
      k.add(new SphereGeometry(0.0165, 8, 6), shade(SKIN, 0.94), { x: s * 0.067, y: -0.006, z: -0.004, s: [0.5, 1.05, 0.8] });
    });

    // Full sculpted layered beard, sweeping moustache, and wavy shoulder-length hair locks.
    k.add(sweep(smooth([
      { at: [0, -0.034, 0.03], w: 0.065, h: 0.04 },
      { at: [0, -0.066, 0.034], w: 0.054, h: 0.04 },
      { at: [0, -0.1, 0.044], w: 0.035, h: 0.027 },
      { at: [0, -0.126, 0.048], w: 0.008, h: 0.008 },
    ], 11), { sides: 20, ends: ["open", 0.004] }), (x, y) => shade(HAIR, Math.sin(x * 170 + y * 24) > 0 ? 1.04 : 0.91));

    both((s) => {
      // Flanking layered beard curls and thick curling moustache.
      strand(k, [[s * 0.018, -0.056, 0.042], [s * 0.022, -0.088, 0.048], [s * 0.012, -0.118, 0.049]], [0.014, 0.012, 0.004], shade(HAIR, 0.95), { flat: 0.75, sides: 8 });
      strand(k, [[s * 0.036, -0.048, 0.032], [s * 0.038, -0.078, 0.038], [s * 0.028, -0.104, 0.041]], [0.011, 0.01, 0.003], shade(HAIR, 0.89), { flat: 0.75, sides: 7 });
      strand(k, [[s * 0.003, -0.033, 0.075], [s * 0.026, -0.04, 0.074], [s * 0.052, -0.064, 0.058]], [0.0095, 0.012, 0.003], shade(HAIR, 1.18), { flat: 0.8, sides: 8, side: [0, 1, 0] });
      // Tapered wavy side-locks swept behind the ears down to the shoulders.
      for (const [zOff, dz, col] of [[0.008, 0.008, 1.06], [-0.01, -0.008, 0.96], [-0.026, -0.02, 0.88]] as const) {
        const pts = smooth([
          { at: [s * 0.06, 0.034, zOff], w: 0.016, h: 0.01 },
          { at: [s * 0.074, -0.022, zOff - 0.008], w: 0.018, h: 0.011 },
          { at: [s * 0.079, -0.084, zOff - 0.018], w: 0.016, h: 0.009 },
          { at: [s * 0.086, -0.138, dz - 0.006], w: 0.003, h: 0.003 },
        ], 8);
        k.add(sweep(pts, { sides: 8, ends: ["open", 0.002], side: [0, 0, 1] }), shade(HAIR, s > 0 ? col : col * 0.96));
      }
    });

    hair(k, [
      { at: [0, -0.165, -0.056], w: 0.062, h: 0.02 },
      { at: [0, -0.1, -0.05], w: 0.074, h: 0.036 },
      { at: [0, -0.02, -0.027], w: 0.072, h: 0.051 },
      { at: [0, 0.04, -0.012], w: 0.071, h: 0.062 },
    ], HAIR, { sides: 28, steps: 9, depth: 0.14, tips: 0.032 });

    // Soft pinched ranger hat with sweeping upturned/beaked brim, rolled piping, leather & gold band, buckle, and banner feather.
    k.group({ y: 0.034, rx: 0.06 }, () => {
      k.add(sweep(smooth([
        { at: [0, 0, -0.006], w: 0.077, h: 0.078 },
        { at: [0, 0.04, -0.012], w: 0.074, h: 0.074 },
        { at: [0, 0.074, -0.022], w: 0.052, h: 0.06 },
        { at: [0, 0.088, -0.026], w: 0.02, h: 0.038 },
      ], 10), { sides: 28, ends: ["open", 0.004] }), (x, y) => shade(GREEN, 1 + Math.sin(x * 45) * 0.045 - (y < 0.03 ? 0.04 : 0)));

      const brimCols = 44;
      const brim = (r: number, out: number): V3[] =>
        Array.from({ length: brimCols + 1 }, (_, i) => {
          const a = (i / brimCols) * TAU;
          const c = Math.cos(a);
          const beak = Math.max(0, c) ** 5;
          return [
            Math.sin(a) * (r + out * 0.55) * (1 - beak * 0.1),
            0.004 + out * (c > 0 ? 0.55 * (1 - c) : 0.55 + 0.75 * -c),
            -0.006 + c * (r + out * (c > 0 ? 0.6 + beak * 1.7 : 0.35)),
          ] as V3;
        });
      k.add(sheet([brim(0.075, 0), brim(0.077, 0.014), brim(0.079, 0.028), brim(0.08, 0.042), brim(0.08, 0.052)], 0.005), LEAF);
      k.add(sweep(brim(0.08, 0.052).map((at): Ring => ({ at, w: 0.0034 })), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), shade(LEAF, 0.84));

      // Hatband in dark leather & gold trim with brass side clasp.
      k.add(lathe([[0.0805, 0.009], [0.0805, 0.0135], [0.0795, 0.0225], [0.0785, 0.027]], 28, { ends: ["open", "open"] }), (_x, y) => (y < 0.013 || y > 0.023 ? GOLD : DARK_LEATHER), { z: -0.007, crisp: true, shine: 0.55 });
      k.add(plate([[-0.008, -0.009], [0.008, -0.009], [0.008, 0.009], [-0.008, 0.009]], 0.005, 0.0012), GOLD, { x: 0.079, y: 0.018, z: -0.007, ry: HALF, shine: 0.85 });

      // Plumed feather in the owner's banner colour with curved cream quill.
      const quill = (t: number): V3 => [0.078 + t * 0.03, 0.022 + t * 0.15 - t * t * 0.02, -0.004 - t * t * 0.155];
      const ts = Array.from({ length: 22 }, (_, i) => i / 21);
      const row = (v: number): V3[] =>
        ts.map((t): V3 => {
          const p = quill(t);
          const notch = Math.abs(t - 0.68) < 0.04 && v > 0 ? 0.6 : 1;
          const w = 0.029 * notch * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.08)) ** 0.7 * v;
          return [p[0] + Math.abs(v) * 0.008, p[1] + w * 0.8, p[2] + w * 0.65];
        });
      k.add(sheet([row(1), row(0.45), row(0), row(-0.45), row(-1)], 0.0045), (_x, y) => (y > 0.13 ? shade(banner, 1.1) : banner));
      k.add(sweep(ts.filter((_, i) => i % 2 === 0 || i === ts.length - 1).map((t): Ring => ({ at: quill(t), w: 0.0045 - t * 0.002 })), { sides: 7 }), CREAM);
    });
  });
}

function buildTrunk(k: Kit, m: Measures, banner: number): void {
  const { waist, chest, shoulder, unit: u } = m;
  const hem = waist.y - 0.115 * u;
  // Ring heights aligned at hem + 0.018 so the gold hem border has a clean horizontal edge.
  const trunkRings: Ring[] = [
    { at: [0, hem, 0], w: waist.w * 1.48, h: waist.h * 1.55 },
    { at: [0, hem + 0.018, 0], w: waist.w * 1.44, h: waist.h * 1.5 },
    ...smooth([
      { at: [0, hem + 0.032, 0], w: waist.w * 1.38, h: waist.h * 1.43 },
      { at: [0, waist.y - 0.035 * u, 0], w: waist.w * 1.16, h: waist.h * 1.18 },
      { at: [0, waist.y, 0], w: waist.w, h: waist.h },
      { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.95, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * u, 0], w: 0.042 * u, h: 0.038 * u },
    ], 12),
  ];
  const g = sweep(trunkRings, { sides: 30, ends: ["open", "open"], square: 2.3 });
  const gp = g.getAttribute("position");
  for (let i = 0; i < gp.count; i++) {
    const [gx, gy, gz] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
    if (gy < waist.y - 0.01) {
      const a = Math.atan2(gz, gx);
      const t = Math.min(1, (waist.y - 0.01 - gy) / (waist.y - hem));
      const fold = 1 + Math.sin(a * 8) * 0.045 * t;
      gp.setXYZ(i, gx * fold, gy, gz * fold);
    }
  }
  g.computeVertexNormals();
  k.add(g, (x, y, z) => {
    if (y < hem + 0.0175) return GOLD;
    if (y < waist.y) return banner;
    if (z > 0 && Math.abs(x) < 0.018) return shade(HIDE, 0.72);
    return HIDE;
  }, { crisp: true });

  // Crisscrossed leather jerkin lacing with gold eyelet grommets.
  for (let i = 0; i < 4; i++) {
    const y0 = waist.y + 0.034 + i * 0.026;
    const z0 = chest.h * (0.99 + i * 0.012);
    both((s) => {
      strand(k, [[-s * 0.016, y0, z0], [s * 0.016, y0 + 0.016, z0 + 0.002]], [0.0042, 0.0042], CREAM, { flat: 1, sides: 5, side: [0, 1, 0] });
      k.add(shape.gem(0.0038), GOLD, { x: s * 0.017, y: y0 + 0.008, z: z0 + 0.002, shine: 0.75 });
    });
  }

  // Bevelled dark-leather belt with open-frame gold buckle and rivets.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[1.01, -0.014 * u], [1.06, -0.011 * u], [1.06, 0.011 * u], [1.01, 0.014 * u]], 26, { square: 2.3, ends: ["open", "open"] }), DARK_LEATHER, { y: waist.y, s });
  const frontZ = waist.h * 1.1;
  for (const [w, h, x, y] of [
    [0.032, 0.0055, 0, 0.014],
    [0.032, 0.0055, 0, -0.014],
    [0.0055, 0.028, 0.014, 0],
    [0.0055, 0.028, -0.014, 0],
    [0.015, 0.0038, 0.005, 0],
  ] as const) {
    k.add(shape.box(w, h, 0.007), GOLD, { x, y: waist.y + y * u, z: frontZ, s: u, shine: 0.75 });
  }
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.8 && Math.abs(c) < 0.35) continue;
    k.add(shape.gem(0.0038), GOLD, { x: c * s[0] * 1.06, y: waist.y, z: d * s[2] * 1.06, shine: 0.7 });
  }

  // Hunting knife in stitched scabbard at left hip and leather belt pouch at right hip.
  k.group({ x: waist.w * 1.24, y: waist.y - 0.048, z: 0.036, rx: -0.25, rz: 0.16 }, () => {
    k.add(sweep([
      { at: [0, -0.068, 0], w: 0.004, h: 0.007 },
      { at: [0, -0.042, 0], w: 0.0095, h: 0.017 },
      { at: [0, 0.03, 0], w: 0.0105, h: 0.018 },
    ], { sides: 10 }), DARK_LEATHER);
    k.add(lathe([[0.012, -0.068], [0.015, -0.052]], 8), GOLD, { shine: 0.82 });
    k.add(lathe([[0.017, 0.028], [0.017, 0.04]], 10), GOLD, { shine: 0.85 });
    k.add(lathe([[0.009, 0.04], [0.0115, 0.085]], 10), CREAM);
    k.add(shape.ball(0.011, 8), GOLD, { y: 0.089, shine: 0.85 });
  });

  k.group({ x: -waist.w * 1.08, y: waist.y - 0.032, z: 0.024, ry: -0.95 }, () => {
    k.add(sweep([
      { at: [0, -0.022, 0], w: 0.018, h: 0.011 },
      { at: [0, 0, 0], w: 0.022, h: 0.014 },
      { at: [0, 0.018, 0], w: 0.017, h: 0.01 },
    ], { sides: 10, square: 2.8, ends: [0.003, 0.002] }), LEATHER);
    k.add(plate([[-0.017, 0.016], [-0.013, -0.004], [0, -0.011], [0.013, -0.004], [0.017, 0.016]], 0.004, 0.001), DARK_LEATHER, { z: 0.013 });
    k.add(shape.gem(0.0042), GOLD, { y: -0.005, z: 0.017, shine: 0.75 });
  });
}

function buildCloak(k: Kit, m: Measures): void {
  const y0 = m.shoulder.y + 0.026 * m.unit;
  const end = 0.07;
  const top = m.shoulder.x * 1.02;
  const hem = m.shoulder.x * 1.7;
  const z0 = m.chest.h * 1.12;
  const back = 0.12;
  const wrap: readonly [number, number] = [m.chest.h * 0.95, m.chest.h * 0.95 + back * 0.35];
  const folds = 7;
  const depth = 0.02;
  const edge = 0.1;
  const torn = 0.026;
  const long = y0 - end;
  const ease = (v: number): number => {
    const t = Math.min(1, Math.max(0, v));
    return t * t * (3 - 2 * t);
  };
  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z0 + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y0 - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift, -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold];
  };
  const cols = folds * 6;
  const down = [0, 0.08, 0.18, 0.3, 0.44, 0.58, 0.72, 0.85, 1 - edge, 1];
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;

  k.part("tail", [0, y0, -z0], () =>
    k.soft((_x, y) => Math.max(0, (y0 - y) / (y0 - end)) ** 1.3, () => {
      const rows = down.map((t) =>
        Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 6 === 0 ? torn : t === 1 && i % 3 ? torn * 0.5 : 0)),
      );
      k.add(sheet(rows, 0), byCell(cols, (j, i) => (j === down.length - 2 || i <= 1 || i >= cols - 2 ? LEAF : GREEN)));
      // Inner tan lining matched cleanly inside the cloak folds so it never pokes through the side edges.
      const lineDown = [1 - edge * 0.85, 0.78, 0.55, 0.3, 0.1, 0];
      k.add(
        sheet(lineDown.map((t) => Array.from({ length: 25 }, (_, i) => {
          const a = (i / 12 - 1) * 0.94;
          return at(a, t, deep(a, t) + 0.008);
        })), 0),
        0xc79b5a,
      );
      const down0 = 0.72;
      const reach = (0.05 * 1.15) / long;
      const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
      k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.007, ry: Math.PI }, () =>
        k.group({ rx: -(Math.atan2(p[2] - q[2], p[1] - q[1])), s: 0.052 }, () => {
          k.add(plate(CREST.leaf[0]!, 0.13, 0.03), GOLD, { shine: 0.78 });
        }),
      );
    }),
  );
}

function buildChest(k: Kit, f: Fit): void {
  const { m, banner } = f;
  buildCloak(k, m);
  cape(k, m, shade(GREEN, 0.92), LEAF, { low: 0.012, wide: 0.92, neck: 0.056, up: 0.05, sides: 30 });
  baldric(k, f, LEATHER);

  // Full double-layered leather shoulder pauldrons tilted to cover the bow-stance shoulder cleanly with zero sleeve poke-through.
  both((s) =>
    k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.014, z: 0.006, rz: -s * 0.4, rx: 0.16 }, () => {
      for (let i = 1; i >= 0; i--) {
        k.add(sweep([
          { at: [0, -0.034 - i * 0.026, 0], w: 0.064, h: 0.068 },
          { at: [0, -0.025 - i * 0.026, 0], w: 0.064, h: 0.068 },
          { at: [0, 0.002 - i * 0.024, 0], w: 0.06, h: 0.064 },
          { at: [0, 0.032 - i * 0.02, 0], w: 0.034, h: 0.036 },
        ], { sides: 24, ends: ["open", 0.01] }), (_x, y) => (y < -0.026 - i * 0.026 ? GOLD : i ? LEATHER : HIDE), { shine: 0.35, crisp: true });
        for (let r = 0; r < 6; r++) {
          const a = (r / 6) * TAU;
          k.add(new SphereGeometry(0.0034, 6, 4), GOLD, { x: Math.cos(a) * 0.061, y: -0.016 - i * 0.025, z: Math.sin(a) * 0.065, shine: 0.8 });
        }
      }
    }),
  );

  // Bevelled gold chest brooch.
  k.add(plate([[0, -0.026], [0.02, 0.004], [0, 0.03], [-0.02, 0.004]], 0.009, 0.0022), GOLD, { y: m.shoulder.y - 0.012, z: m.chest.h * 1.2, shine: 0.88 });
  k.add(shape.gem(0.0065), GREEN, { y: m.shoulder.y - 0.011, z: m.chest.h * 1.26, s: [0.85, 1.1, 0.5], shine: 0.9 });

  // Full leather quiver over the right shoulder with gold rings, shoulder strap, and 7 feathered arrows.
  k.group({ x: -m.chest.w * 0.42, y: m.chest.y + 0.022, z: -m.chest.h - 0.075, rz: 0.36, rx: -0.1, s: m.unit }, () => {
    k.add(lathe([[0.028, -0.12], [0.033, -0.06], [0.039, 0.075]], 20), LEATHER);
    for (const y of [-0.1, 0.066]) {
      k.add(lathe([[0.0345 + (y > 0 ? 0.007 : -0.002), y - 0.01], [0.035 + (y > 0 ? 0.007 : -0.002), y + 0.01]], 20, { ends: ["open", 0] }), GOLD, { shine: 0.78 });
    }
    for (const [x, z, h] of [
      [-0.02, 0.008, 0.006],
      [0.018, 0.012, 0],
      [0.004, -0.016, 0.016],
      [-0.004, 0.02, 0.024],
      [0.022, -0.012, 0.012],
      [-0.014, -0.015, 0.018],
      [0.004, 0.002, 0.028],
    ] as const) {
      k.add(shape.cylinder(0.0032, 0.0032, 0.055, 8), 0xb98a52, { x, y: 0.09 + h, z });
      k.add(shape.cylinder(0.0038, 0.0038, 0.008, 6), CREAM, { x, y: 0.148 + h, z });
      for (const ry of [0.4, 0.4 + TWO_THIRDS_PI, 0.4 - TWO_THIRDS_PI]) {
        k.add(plate([[-0.013, -0.026], [0.013, -0.026], [0.012, 0.016], [0, 0.028], [-0.012, 0.016]], 0.0035, 0.0008), h > 0.01 ? banner : CREAM, { x, y: 0.13 + h, z, ry });
      }
    }
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  // Laced leather archer bracer with twin gold arm-bands and buckles.
  k.add(sweep(smooth([
    { at: mix(from, at, 0.18), w: 0.036 * m.arm },
    { at: mix(from, at, 0.5), w: 0.034 * m.arm },
    { at: mix(from, at, 0.84), w: 0.029 * m.arm },
  ], 9), { sides: 18, ends: [0.004, 0.004] }), LEATHER);
  for (const a of [0.3, 0.66]) {
    k.add(sweep([{ at: mix(from, at, a - 0.035), w: 0.037 * m.arm }, { at: mix(from, at, a + 0.035), w: 0.037 * m.arm }], { sides: 16, ends: [0, 0] }), GOLD, { shine: 0.72 });
  }

  // Sculpted hand with palm, 4 articulated fingers and thumb.
  const size = 0.031 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 10, 7), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(sweep([0, 0.3, 0.62, 0.86, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * (1 + 0.08 * Math.cos(t * 14)) };
      }), { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.24));
    finger(0.54, -0.35, -2.05, 0.9, 0.25, 0.15);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const cuff = shade(LEATHER, 1.35);
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * m.leg,
  });

  k.add(sweep([
    on(-0.14, 0.027),
    on(0.04, 0.029),
    on(0.14, 0.0265),
    on(0.24, 0.03),
    on(0.52, 0.0345, 0.004),
    on(0.7, 0.035, 0.002),
  ], { sides: 18, ends: ["open", "open"] }), LEATHER);
  k.add(sweep([
    on(0.66, 0.038, 0.002),
    on(0.71, 0.0415, 0.001),
    on(0.95, 0.042),
    on(1, 0.038),
    on(0.97, 0.032),
  ], { sides: 18, ends: ["open", "open"] }), cuff);
  k.add(sweep([on(0.36, 0.0345, 0.003), on(0.44, 0.036, 0.003)], { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
  k.add(shape.box(0.012, 0.012, 0.006), GOLD, { x: on(0.4, 0).at[0], y: on(0.4, 0).at[1], z: on(0.4, 0).at[2] + 0.034 * m.leg, shine: 0.72 });

  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    const shoe = smooth([
      { at: [0, 0.024, -0.031], w: 0.021 * m.leg, h: 0.019 },
      { at: [0, 0.027, 0.004], w: 0.028 * m.leg, h: 0.024 },
      { at: [0, 0.02, 0.05], w: 0.027 * m.leg, h: 0.016 },
    ], 7);
    k.add(sweep(shoe, { sides: 16, ends: [0.008, 0.013], square: 2.5 }), shade(LEATHER, 0.88));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.1, h: 0.0045 })), { sides: 6, ends: [0.006, 0.013] }), DARK_LEATHER);
  });
}

function buildLeft(k: Kit): void {
  const [tip, back, nock] = [0.305, -0.09, -0.118];
  k.group({ rz: 0.42 }, () => {
    const at = (t: number): V3 => [0, t * tip, 0.014 - 0.118 * t * t + (Math.abs(t) > 0.9 ? 0.02 : 0)];
    const bowTs = Array.from({ length: 21 }, (_, i) => (i / 20) * 2 - 1);
    k.add(sweep(bowTs.map((t): Ring => ({
      at: at(t),
      w: 0.0165 - Math.abs(t) * 0.0085,
      h: 0.0145 - Math.abs(t) * 0.007,
    })), { sides: 16, ends: [0.01, 0.01] }), (_x, y) => (Math.abs(y) > tip * 0.88 ? CREAM : 0xa8683a));
    k.add(lathe([[0.02, -0.034], [0.021, -0.012], [0.0205, 0], [0.021, 0.012], [0.02, 0.034]], 16), DARK_LEATHER, { z: 0.014 });
    for (const y of [-0.042, 0.042, -0.15, 0.15]) {
      k.add(lathe([[0.0185, y - 0.006], [0.0195, y], [0.0185, y + 0.006]], 16), GOLD, { z: at(y / tip)[2], shine: 0.85 });
    }
    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () =>
        both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip * 0.98, back], w: 0.0036 }], { sides: 6, ends: ["open", "open"] }), 0xf4eedd)),
      );
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.0062 }, { at: [0, 0.004, 0.11], w: 0.0062 }], { sides: 10 }), CREAM);
        k.add(lathe([[0.007, 0.1], [0.007, 0.11]], 10), GOLD, { y: 0.004, rx: HALF, shine: 0.85 });
        k.add(sweep([
          { at: [0, 0.004, 0.106], w: 0.007, h: 0.005 },
          { at: [0, 0.004, 0.122], w: 0.019, h: 0.007 },
          { at: [0, 0.004, 0.162], w: 0.002, h: 0.002 },
        ], { sides: 4, ends: ["open", 0.002] }), STEEL, { facet: true, shine: 0.9 });
        for (const rz of [0, TWO_THIRDS_PI, -TWO_THIRDS_PI]) {
          k.add(plate([[-0.018, -0.02], [0.018, -0.02], [0.014, 0.014], [0, 0.022], [-0.014, 0.014]], 0.0035, 0.0008), 0xc8402f, { z: nock + 0.034, rx: HALF, rz });
        }
      });
    });
  });
}

function buildTitus(k: Kit, banner: number): void {
  const { m } = BODY;
  const reach = m.upper + m.fore;
  const twist = KIT.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, KIT.stance.handR), L: target(1, KIT.stance.handL) };
  const hintR = turned(KIT.stance.elbowR, -twist);
  const hintL = turned(KIT.stance.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: SLEEVE, cuff: SLEEVE, ...BODY.cloth },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? KIT.stance.feet.left : KIT.stance.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.036 * m.leg },
        { at: lerp(hip, mid, 0.42), w: 0.039 * m.leg },
        { at: lerp(hip, mid, 0.78), w: 0.034 * m.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * m.leg },
      ], 9), { sides: 18, ends: ["open", 0.014 * m.leg] }), TROUSERS);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, banner)));
    k.group({ ry: twist }, () => {
      buildChest(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (end: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number =>
          0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            // Tapered upper sleeve starting inside the pauldron so nothing ever pokes through.
            k.soft(bent, () => {
              k.add(sweep(smooth([
                { at: lerp(shoulder, mid, 0.04), w: 0.023 * m.arm },
                { at: lerp(shoulder, mid, 0.34), w: 0.033 * m.arm },
                { at: lerp(shoulder, mid, 0.85), w: 0.03 * m.arm },
                { at: lerp(mid, end, 0.18), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.45), w: 0.0315 * m.arm },
                { at: lerp(mid, end, 0.82), w: 0.025 * m.arm },
              ], 13), { sides: 18, ends: ["open", "open"] }), SLEEVE);
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {});
      buildArm(1, hands.L, hintL, (end) => {
        k.group({ x: end[0], y: end[1], z: end[2], ry: -twist, s: m.unit }, () => buildLeft(k));
      });
    });
  });
}

export const titus: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildTitus(k, banner),
};
