// High-detail Steppefolk body (docs/art/high-detail.md): sculpted desert features, layered eyes, brow ridges,
// trimmed moustache and pointed beard, wavy dark hair, open long desert coat with pleated sand under-tunic,
// wrapped sash belt with gold buckle and pouch, articulated fingers, and cuffed desert boots.
import { fineCurvedBlade, fineRoundShield } from "./fine-gear";
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { hair, inHead, mix, neck, rosy } from "../figures/body";
import { STEPPEFOLK } from "../figures/steppefolk";
import { tone } from "../figures/pelt";
import { both, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, type Race, shade, soldier, STEEL, withLeg } from "../figures/soldier";

export const limit = 6500;

const SKIN = 0xb87c4e;
const HAIR = 0x3f2c22;
const HAIR_DARK = shade(HAIR, 0.72);
const SAND = 0xf0dcae;
const SAND_SHADE = shade(SAND, 0.84);
const CREAM = 0xf1e6cc;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** High-detail wrapped head scarf with layered folds, headband in the owner's colour, and draped neck cloth. */
function scarf(k: Kit, f: Fit): void {
  inHead(k, f.m, () => {
    k.add(sweep(smooth([
      { at: [0, 0.014, -0.004], w: 0.078, h: 0.075 },
      { at: [0, 0.042, -0.01], w: 0.094, h: 0.088 },
      { at: [0, 0.078, -0.014], w: 0.08, h: 0.076 },
      { at: [0, 0.098, -0.014], w: 0.042, h: 0.04 },
    ], 7), { sides: 16, ends: ["open", 0.012] }), (_x, y) => tone(SAND, SAND_SHADE, Math.max(0, Math.sin(y * 160) * 0.4)), { rx: -0.1 });
    k.add(lathe([[0.086, 0.028], [0.096, 0.036], [0.096, 0.048], [0.086, 0.056]], 16, { ends: ["open", "open"] }), f.banner, { z: -0.007, rx: -0.12, s: [1.02, 1, 0.98] });
    k.add(sweep(smooth([
      { at: [0, -0.175, -0.078], w: 0.046, h: 0.012 },
      { at: [0, -0.09, -0.05], w: 0.072, h: 0.034 },
      { at: [0, -0.02, -0.03], w: 0.075, h: 0.05 },
      { at: [0, 0.03, -0.018], w: 0.076, h: 0.06 },
    ], 6), { sides: 14, ends: [0.004, "open"] }), SAND_SHADE);
  });
}

/** Splits a symmetric skirt geometry into +x and -x halves so each leg carries its own side. */
function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

/** Presses soft cloth folds into a skirt sweep. */
function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.65) - 0.32);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export const race: Race = {
  ...STEPPEFOLK,

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 14 : 20;
      // Smoothly sculpted cranium, cheekbones, and jaw.
      k.add(sweep(smooth([
        { at: [0, -0.082, 0.016], w: 0.023, h: 0.02 },
        { at: [0, -0.064, 0.01], w: 0.046, h: 0.044 },
        { at: [0, -0.026, 0.004], w: 0.063, h: 0.062 },
        { at: [0, 0.02, 0], w: 0.067, h: 0.066 },
        { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 },
      ], 9), { sides: n, ends: [0.006, 0.016] }), rosy(SKIN));

      if (covered !== "helmet") neck(k, SKIN, 0.032);

      // Sculpted aquiline nose with bridge and subtle nostrils.
      k.add(sweep([
        { at: [0, 0.013, 0.062], w: 0.0055, h: 0.006 },
        { at: [0, -0.01, 0.072], w: 0.0075, h: 0.009 },
        { at: [0, -0.023, 0.0755], w: 0.011, h: 0.0105 },
        { at: [0, -0.031, 0.067], w: 0.0075, h: 0.007 },
      ], { sides: 8, ends: ["open", 0.002] }), shade(SKIN, 0.96));

      if (covered !== "helmet") {
        both((s) => k.add(new SphereGeometry(0.0045, 6, 4), shade(SKIN, 0.95), { x: s * 0.0085, y: -0.024, z: 0.0665 }));
      }

      // Sculpted dark desert beard (trimmed cheekbones, full chin and pointed tip) + curled moustache.
      k.add(sweep(smooth([
        { at: [0, -0.109, 0.034], w: 0.011, h: 0.011 },
        { at: [0, -0.088, 0.033], w: 0.029, h: 0.024 },
        { at: [0, -0.066, 0.028], w: 0.046, h: 0.036 },
        { at: [0, -0.042, 0.02], w: 0.058, h: 0.049 },
      ], 8), { sides: 16, ends: [0.005, "open"] }), (x, y, z) => {
        const lock = Math.sin(Math.atan2(z - 0.02, x) * 14) * 0.18 + Math.max(0, (-0.065 - y) * 6);
        return tone(HAIR, HAIR_DARK, Math.max(0, lock));
      });

      both((s) => {
        // Swept moustache wings over the upper lip.
        k.add(sweep(smooth([
          { at: [s * 0.001, -0.0365, 0.068], w: 0.005, h: 0.0048 },
          { at: [s * 0.015, -0.0395, 0.064], w: 0.0055, h: 0.005 },
          { at: [s * 0.029, -0.048, 0.053], w: 0.002, h: 0.002 },
        ], 5), { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] }), HAIR);

        // Layered focused eyes under heavy brow (or dark eyes under helmet).
        if (covered === "helmet") {
          k.add(new SphereGeometry(0.0115, 7, 5), 0x221a18, { x: s * 0.026, y: 0.001, z: 0.0585, s: [0.95, 1.2, 0.55] });
        } else {
          k.add(new SphereGeometry(0.0108, 9, 6), 0xefe6d6, { x: s * 0.026, y: 0.0, z: 0.0575, s: [1.0, 0.84, 0.52] });
          k.add(new SphereGeometry(0.0086, 8, 5), 0x3b2416, { x: s * 0.0255, y: 0.0, z: 0.0608, s: [0.94, 0.98, 0.48] });
          k.add(new SphereGeometry(0.0056, 6, 4), 0x15100e, { x: s * 0.0255, y: 0.0, z: 0.0628, s: [0.9, 0.95, 0.44] });
          k.add(shape.gem(0.0028), 0xffffff, { x: s * 0.026 + 0.0032, y: 0.0035, z: 0.064 });
          // Heavy upper eyelid crease & stern angled eyebrow.
          k.add(sweep([
            { at: [s * 0.012, 0.012, 0.0645], w: 0.005, h: 0.0042 },
            { at: [s * 0.027, 0.019, 0.0625], w: 0.0055, h: 0.0045 },
            { at: [s * 0.042, 0.017, 0.053], w: 0.0042, h: 0.0038 },
          ], { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), HAIR);
        }

        // Sculpted ears and sideburns when bareheaded.
        if (covered === "none") {
          k.add(sweep([
            { at: [s * 0.064, -0.022, -0.002], w: 0.0055, h: 0.007 },
            { at: [s * 0.07, -0.006, -0.004], w: 0.007, h: 0.01 },
            { at: [s * 0.066, 0.01, -0.005], w: 0.0055, h: 0.007 },
          ], { sides: 7, ends: [0.002, 0.002], side: [0, 0, 1] }), shade(SKIN, 0.92));
          k.add(sweep([
            { at: [s * 0.058, 0.022, 0.012], w: 0.006, h: 0.009 },
            { at: [s * 0.058, -0.012, 0.014], w: 0.006, h: 0.009 },
            { at: [s * 0.055, -0.042, 0.016], w: 0.005, h: 0.008 },
          ], { sides: 6, ends: [0.002, 0.002], side: [1, 0, 0] }), HAIR);
        }
      });

      if (covered !== "none") return;

      // Full wavy dark hair with furrowed locks and parted front waves.
      hair(k, [
        { at: [0, -0.052, -0.026], w: 0.051, h: 0.036 },
        { at: [0, -0.008, -0.02], w: 0.071, h: 0.055 },
        { at: [0, 0.038, -0.009], w: 0.074, h: 0.068 },
        { at: [0, 0.072, -0.004], w: 0.052, h: 0.054 },
      ], HAIR, 16, [0.004, 0.014], 0.085, 0.003);
      both((s) => {
        k.add(sweep(smooth([
          { at: [s * 0.006, 0.058, 0.044], w: 0.018, h: 0.012 },
          { at: [s * 0.036, 0.046, 0.036], w: 0.02, h: 0.013 },
          { at: [s * 0.058, 0.022, 0.018], w: 0.014, h: 0.01 },
        ], 6), { sides: 8, ends: [0.005, 0.005], side: [0, 1, 0] }), s > 0 ? HAIR : shade(HAIR, 1.08));
      });
    });
  },

  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    const drop = 0.142;
    const flare = 1.62;
    const hem = mounted ? waist.y - 0.045 * u : waist.y - drop * u;
    const edge = 0.015 * u;
    const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
    const hips: Ring = { at: [0, waist.y - 0.035 * u, 0], w: waist.w * 1.16, h: waist.h * 1.38 };

    // Upper desert coat with subtle folds and clean SAND hem/collar trim.
    const upper = smooth([
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, waist.y + (chest.y - waist.y) * 0.5, 0.002 + lean * 0.4], w: (waist.w + chest.w) * 0.5, h: (waist.h + chest.h) * 0.5 },
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * u, lean * 1.3], w: 0.042 * u, h: 0.038 * u },
    ], 11);
    const coatPaint = (_x: number, y: number): number => (!mounted && y < hem + edge ? (y > hem + edge * 0.72 ? GOLD : SAND) : dress.tunic);
    k.add(folds(sweep(upper, { sides: 26, ends: ["open", "open"], square: 2.3 }), 6, (y) => 0.016 * Math.max(0, 1 - Math.abs(y - waist.y - 0.04 * u) / 0.04)), coatPaint, { crisp: true });

    // Layered SAND collar ring + crisp sand V-neck undertunic wedge at the chest opening.
    k.add(lathe([[0.98, -0.006], [1.14, 0], [0.98, 0.006]], 20, { ends: ["open", "open"] }), SAND, { y: shoulder.y + 0.03 * u, z: lean * 1.2, s: [0.047 * u, 1, 0.043 * u] });
    const collarWedge: V3[][] = [
      [[-0.002 * u, chest.y - 0.028 * u, chest.h * 1.04], [0, chest.y - 0.028 * u, chest.h * 1.06], [0.002 * u, chest.y - 0.028 * u, chest.h * 1.04]],
      [[-0.013 * u, chest.y + 0.012 * u, chest.h * 1.05], [0, chest.y + 0.012 * u, chest.h * 1.09], [0.013 * u, chest.y + 0.012 * u, chest.h * 1.05]],
      [[-0.025 * u, shoulder.y + 0.026 * u, chest.h * 0.86], [0, shoulder.y + 0.026 * u, chest.h * 0.91], [0.025 * u, shoulder.y + 0.026 * u, chest.h * 0.86]],
    ];
    k.add(sheet(collarWedge, 0), SAND);

    // Long flowing coat skirt (split per leg) + open front sand kaftan panel underneath.
    if (!mounted) {
      const sides = 28;
      const g = folds(sweep([
        { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.1) },
        { at: [0, hem + edge * 0.72, 0], w: waist.w * (flare - 0.01), h: waist.h * (flare + 0.08) },
        { at: [0, hem + edge * 1.2, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.05) },
        { at: [0, hem + (waist.y - hem) * 0.48, 0], w: waist.w * 1.42, h: waist.h * 1.44 },
        { ...hips, w: hips.w * 1.05, h: waist.h * 1.22 },
        { ...middle, at: [0, waist.y - 0.012 * u, 0] },
      ], { sides, ends: ["open", "open"], square: 2.3, turn: sides % 4 === 0 ? 0 : Math.PI / sides }), 7, (y) => 0.068 * Math.min(1, Math.max(0, (waist.y - 0.012 * u - y) / (waist.y - hem))));
      halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, coatPaint, { crisp: true })));

      // Clean open-front pale SAND under-robe panel down the center front, in front of the coat split.
      const panelZ = (t: number): number => waist.h * (1.13 + t * 0.67);
      const panelRows = [0, 0.3, 0.65, 1].map((t): V3[] => {
        const y = waist.y - 0.014 * u - t * (drop * u - 0.012 * u);
        const halfW = (0.015 + t * 0.022) * u;
        const zBase = panelZ(t);
        return [-1, -0.5, 0, 0.5, 1].map((a) => [a * halfW, y, zBase - Math.abs(a) * 0.002 + (Math.abs(a) > 0.2 && Math.abs(a) < 0.8 ? -0.0015 : 0.0025)]);
      });
      k.add(sheet(panelRows, 0), (x, y) => (y < hem + edge * 0.72 ? SAND : Math.abs(x) > 0.007 && Math.abs(x) < 0.017 ? SAND_SHADE : SAND));

      // Flat gold-and-sand ribbon border edging the coat opening on either side of the sand panel.
      both((s) => {
        k.follow(s > 0 ? "legL" : "legR", withLeg(m), () => {
          const edgeRow = (dx: number): V3[] => [0, 0.35, 0.7, 1].map((t) => {
            const y = waist.y - 0.012 * u - t * (drop * u - 0.014 * u);
            const xBase = s * (0.015 + t * 0.022) * u;
            return [xBase + s * dx * u, y, panelZ(t) + 0.0015];
          });
          const rows = s > 0 ? [edgeRow(0.008), edgeRow(0)] : [edgeRow(0), edgeRow(0.008)];
          k.add(sheet(rows, 0), (x) => (Math.abs(x) < 0.024 * u ? GOLD : SAND));
        });
      });
    }

    // Layered wrapped desert cloth sash + stitched leather belt, brass studs, open gold buckle, side sash tail & pouches.
    const beltS: V3 = [waist.w * 1.06, 1, waist.h * 1.06];
    k.add(lathe([[1.02, -0.022 * u], [1.07, -0.006 * u], [1.07, 0.018 * u], [1.01, 0.024 * u]], 24, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (y < -0.014 * u || y > 0.014 * u ? shade(dress.belt, 0.78) : tone(dress.belt, shade(dress.belt, 1.15), Math.max(0, Math.sin(y * 240)))), { y: waist.y + 0.002 * u, s: beltS });
    k.add(lathe([[1.01, -0.012 * u], [1.09, -0.009 * u], [1.09, 0.009 * u], [1.01, 0.012 * u]], 24, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.007 * u ? shade(DARK_LEATHER, 0.85) : LEATHER), { y: waist.y - 0.002 * u, s: beltS });

    const front = waist.h * 1.16;
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      const [x, z] = [c * f * beltS[0] * 1.095, d * f * beltS[2] * 1.095];
      if (z < front * 0.78 || Math.abs(x) > 0.025 * u) {
        k.add(new SphereGeometry(0.0038 * u, 6, 4), GOLD, { x, y: waist.y - 0.002 * u, z, shine: 0.75 });
      }
    }
    if (!mounted) {
      for (const [w, h, x, y] of [[0.032, 0.005, 0, 0.014], [0.032, 0.005, 0, -0.014], [0.005, 0.028, 0.014, 0], [0.005, 0.028, -0.014, 0], [0.015, 0.0038, 0.005, 0]] as const) {
        k.add(shape.box(w * u, h * u, 0.0065 * u), GOLD, { x: x * u, y: waist.y - 0.002 * u + y * u, z: front, shine: 0.75 });
      }
      // Draped sash end hanging along the left hip (leaving front sand panel unobstructed).
      k.add(sheet([
        [[0.044 * u, waist.y + 0.002 * u, waist.h * 0.92], [0.062 * u, waist.y + 0.002 * u, waist.h * 0.72]],
        [[0.056 * u, waist.y - 0.044 * u, waist.h * 1.08], [0.075 * u, waist.y - 0.042 * u, waist.h * 0.86]],
        [[0.066 * u, waist.y - 0.088 * u, waist.h * 1.24], [0.084 * u, waist.y - 0.084 * u, waist.h * 1.0]],
      ], 0.004), (_x, y) => (y < waist.y - 0.072 * u ? GOLD : shade(dress.belt, 1.1)));

      // Desert leather pouch with brass clasp on the right hip.
      k.group({ x: -waist.w * 0.86, y: waist.y - 0.026 * u, z: waist.h * 0.84, ry: -0.75, s: u }, () => {
        k.add(sweep([{ at: [0, -0.024, 0], w: 0.019, h: 0.012 }, { at: [0, -0.004, 0], w: 0.022, h: 0.015 }, { at: [0, 0.018, 0], w: 0.017, h: 0.01 }], { sides: 10, square: 3, ends: [0.003, 0.002] }), LEATHER);
        k.add(plate([[-0.019, 0.016], [-0.016, -0.004], [0, -0.012], [0.016, -0.004], [0.019, 0.016]], 0.005), DARK_LEATHER, { z: 0.015 });
        k.add(shape.gem(0.005), GOLD, { y: -0.007, z: 0.02, shine: 0.7 });
      });
    }
  },

  hand(k, m, at, from) {
    const size = 0.029 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.82, 10, 6), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) * (1 + 0.08 * Math.cos(t * 14)) };
      }), { sides: 7, ends: ["open", w * 0.5], side: [0, 1, 0] }), shade(SKIN, 1.03));
      [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.84, 0.25));
      finger(0.55, -0.4, -2.1, 0.9, 0.25, 0.15);
    });
  },

  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    const u = m.unit;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * m.leg });
    // Soft leather boot shaft with ankle folds, strap, brass buckle, stitches, and turned-down cuff.
    k.add(sweep([
      on(-0.15, 0.027),
      on(0.03, 0.029),
      on(0.13, 0.0265),
      on(0.24, 0.0298),
      ...(mounted ? [] : [on(0.54, 0.0338, 0.004)]),
      on(0.75, 0.0345, 0.002),
    ], { sides: 16, ends: ["open", "open"] }), dress.boots);
    k.add(sweep([on(0.68, 0.037, 0.002), on(0.72, 0.041, 0.001), on(0.96, 0.041), on(1, 0.0375), on(0.98, 0.032)], { sides: 16, ends: ["open", "open"] }), shade(dress.boots, 1.24));
    k.add(sweep([on(0.36, 0.034, 0.003), on(0.41, 0.0355, 0.003), on(0.46, 0.035, 0.003)], { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
    for (let i = 0; i < 4; i++) {
      k.add(sweep([-1, 0, 1].map((a): Ring => ({ at: [x + a * 0.011, y - 0.004 + i * 0.006, z + 0.0285 * m.leg - Math.abs(a) * 0.004 - i * 0.001], w: 0.0022 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), CREAM);
    }
    k.add(shape.box(0.011, 0.012, 0.006), GOLD, { x: on(0.41, 0).at[0], y: on(0.41, 0).at[1], z: on(0.41, 0).at[2] + 0.034 * m.leg, shine: 0.7 });

    // Desert boot foot with slightly upturned toe and stitched dark sole.
    k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
      const shoe = smooth([
        { at: [0, 0.023, -0.031], w: 0.021 * m.leg, h: 0.019 },
        { at: [0, 0.026, 0.004], w: 0.0275 * m.leg, h: 0.024 },
        { at: [0, 0.019, 0.046], w: 0.0245 * m.leg, h: 0.015 },
        { at: [0, 0.022, 0.06], w: 0.013 * m.leg, h: 0.01 },
      ], 7);
      k.add(sweep(shoe, { sides: 14, ends: [0.008, 0.008], square: 2.4 }), shade(dress.boots, 0.92));
      k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.04] as V3, w: w * 1.08, h: 0.0045 })), { sides: 8, turn: Math.PI / 8, ends: [0.006, 0.008] }), 0x3a2a20);
    });
  },

  own: {
    spearmen: { head: scarf },
    bowmen: { head: scarf },
    swordsmen: {
      head(k, f) {
        scarf(k, f);
        inHead(k, f.m, () => k.add(lathe([[0.058, 0.084], [0.05, 0.11], [0.018, 0.13], [0.002, 0.172]], 14, { ends: ["open", 0.002] }), STEEL, { z: -0.018, rx: -0.1, shine: 0.85 }));
      },
      weapon: (k) => fineCurvedBlade(k, { wide: 0.03, bend: 0.12, long: 0.34 }),
      left: (k, f) => fineRoundShield(k, f, 0.115, { rim: GOLD, boss: GOLD }),
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, STEPPEFOLK, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
