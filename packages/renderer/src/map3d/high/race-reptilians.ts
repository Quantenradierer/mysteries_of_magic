// High-detail Reptilians body (docs/art/high-detail.md): sculpted scaly cranium, jaw with interlocking bone teeth,
// side eyes under bony ridges, curved dorsal spines, pleated tunic with bone-buckled belt and pouch, clawed hands and
// three-toed clawed feet, and a segmented plated tail with dorsal crests.
import { BufferAttribute, BufferGeometry, SphereGeometry, type Vector3 } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { BARE_HEAD, inHead, mix } from "../figures/body";
import { REPTILIANS } from "../figures/reptilians";
import { tone } from "../figures/pelt";
import { both, CREAM, DARK_LEATHER, type EquipmentSet, LEATHER, type Race, shade, soldier, STEEL, withLeg } from "../figures/soldier";

export const limit = 6500;

const SCALE = 0x74b455;
const SCALE_DARK = shade(SCALE, 0.8);
const SCALE_LIGHT = shade(SCALE, 1.12);
const BELLY = 0xe2dc9c;
const BELLY_DARK = shade(BELLY, 0.84);
const BONE = 0xefe5cb;
const BONE_OLD = 0xcbb992;
const SPINE = 0xd9703a;
const SPINE_TIP = 0x9b441f;
const EYE_GOLD = 0xffd23c;
const HIDE_TRIM = 0xa07a4c;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** Smooth stylised reptilian scale shading: darker along dorsal ridges and subtle diamond scale relief without harsh stripes. */
const scalePaint = (base = SCALE) => (x: number, y: number, z: number, n: Vector3): number => {
  const diamond = Math.sin(x * 165 + y * 135) * Math.cos(z * 165 - y * 135);
  const scaleBump = Math.max(0, diamond) * 0.22;
  const dorsal = n.y > 0.45 ? (n.y - 0.45) * 0.42 : 0;
  return tone(base, SCALE_DARK, scaleBump + dorsal);
};

/** A curved dorsal spine with a scaly collar base and tapered tip. */
function dorsalSpine(k: Kit, base: V3, tip: V3, w: number, flat = 0.42, sides = 6): void {
  const mid: V3 = [
    base[0] + (tip[0] - base[0]) * 0.52,
    base[1] + (tip[1] - base[1]) * 0.58 + w * 0.15,
    base[2] + (tip[2] - base[2]) * 0.48 - w * 0.15,
  ];
  // Scale collar socket around the base.
  k.add(sweep([
    { at: mix(base, mid, -0.08), w: w * 1.15, h: w * flat * 1.35 },
    { at: mix(base, mid, 0.2), w: w * 0.9, h: w * flat * 1.08 },
  ], { sides, ends: ["open", 0.002], side: [1, 0, 0] }), SCALE_DARK, { shine: 0.15 });
  // Curved spine blade.
  const len = Math.hypot(tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]) || 1;
  k.add(sweep(smooth([
    { at: mix(base, mid, 0.08), w: w * 0.88, h: w * flat },
    { at: mid, w: w * 0.6, h: w * flat * 0.85 },
    { at: tip, w: 0.0018, h: 0.0018 },
  ], 5), { sides, ends: ["open", 0.001], side: [1, 0, 0] }), (x, y, z) => {
    const t = Math.min(1, Math.max(0, Math.hypot(x - base[0], y - base[1], z - base[2]) / len));
    return tone(SPINE, SPINE_TIP, t * 0.72);
  }, { shine: 0.18 });
}

/** The spines over the head; `up` lifts them onto a helmet. */
const headSpines = (k: Kit, up = 0): void => {
  dorsalSpine(k, [0, 0.044 + up, 0.036], [0, 0.095 + up, 0.012], 0.016, 0.4);
  dorsalSpine(k, [0, 0.042 + up, -0.008], [0, 0.114 + up, -0.042], 0.019, 0.4);
  dorsalSpine(k, [0, 0.02 + up, -0.048], [0, 0.082 + up, -0.092], 0.017, 0.4);
};

/** Splits a symmetric skirt geometry into +x and -x halves so each thigh carries its own side. */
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
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export const race: Race = {
  ...REPTILIANS,
  fine: { sides: 14, rings: 10, sleeve: (c) => c },
  coat: scalePaint(),

  head(k, m, covered) {
    inHead(k, m, () => {
      // Sculpted reptilian cranium with brow shelf and occipital taper.
      k.add(sweep(smooth([
        { at: [0, -0.06, -0.01], w: 0.043, h: 0.044 },
        { at: [0, -0.022, -0.002], w: 0.058, h: 0.061 },
        { at: [0, 0.02, 0], w: 0.056, h: 0.06 },
        { at: [0, 0.048, -0.005], w: 0.042, h: 0.046 },
      ], 7), { sides: covered === "helmet" ? 10 : 14, ends: [0.005, 0.011] }), scalePaint(), { shine: 0.18 });

      // Muscular scaly neck + ribbed throat scutes underneath (hidden under helmet).
      if (covered !== "helmet") {
        k.group({ rx: 0.35 }, () => {
          k.add(sweep(smooth([
            { at: [0, -0.15, -0.012], w: 0.056, h: 0.05 },
            { at: [0, -0.09, -0.01], w: 0.052, h: 0.047 },
            { at: [0, -0.03, -0.008], w: 0.047, h: 0.044 },
          ], 5), { sides: 14, ends: ["open", "open"] }), (x, y, z, n) => (z > 0.024 && Math.abs(x) < 0.022 ? tone(BELLY, BELLY_DARK, Math.sin(y * 190) > 0.2 ? 0.35 : 0) : scalePaint()(x, y, z, n)), { shine: 0.15 });
        });
      }

      // Upper snout with cheek taper, bridge ridge and rounded tip.
      k.add(sweep(smooth([
        { at: [0, -0.005, 0.03], w: 0.053, h: 0.034 },
        { at: [0, -0.01, 0.072], w: 0.044, h: 0.027 },
        { at: [0, -0.014, 0.115], w: 0.037, h: 0.022 },
        { at: [0, -0.016, 0.168], w: 0.029, h: 0.018 },
      ], 8), { sides: 14, ends: ["open", 0.012], square: 2.6 }), (x, y, z, n) => {
        if (y < -0.026 && z > 0.06) return SCALE_DARK;
        return scalePaint()(x, y, z, n);
      }, { shine: 0.18 });

      // Dark mouth recess between jaws.
      k.add(sweep([
        { at: [0, -0.03, 0.045], w: 0.038, h: 0.011 },
        { at: [0, -0.031, 0.145], w: 0.021, h: 0.008 },
      ], { sides: 8, ends: ["open", 0.004] }), 0x3b221e);

      // Lower jaw with pale ribbed belly scales underneath.
      k.add(sweep(smooth([
        { at: [0, -0.042, 0.02], w: 0.044, h: 0.018 },
        { at: [0, -0.044, 0.078], w: 0.036, h: 0.014 },
        { at: [0, -0.044, 0.12], w: 0.029, h: 0.011 },
        { at: [0, -0.042, 0.158], w: 0.022, h: 0.009 },
      ], 7), { sides: 12, ends: ["open", 0.01], square: 2.6 }), (_x, _y, z, n) => (n.y > 0.3 ? 0x62342c : tone(BELLY, BELLY_DARK, Math.sin(z * 160) > 0.25 ? 0.45 : 0)), { shine: 0.12 });

      // Bony snout crest, nostrils, sculpted brow ridges, multi-layered eyes, and interlocking teeth.
      k.add(sweep([
        { at: [0, 0.024, 0.056], w: 0.014, h: 0.008 },
        { at: [0, 0.012, 0.105], w: 0.01, h: 0.006 },
        { at: [0, 0.004, 0.152], w: 0.007, h: 0.004 },
      ], { sides: 6, ends: ["open", 0.003] }), SCALE_LIGHT, { shine: 0.2 });

      both((s) => {
        // Raised nostril boss & dark slit.
        k.add(new SphereGeometry(0.007, 6, 4), SCALE_LIGHT, { x: s * 0.016, y: -0.004, z: 0.156, s: [0.85, 0.75, 1.3] });
        k.add(shape.gem(0.0038), 0x1c1814, { x: s * 0.017, y: -0.003, z: 0.161, s: [0.7, 0.8, 1.1] });

        // Prominent bony supraorbital brow ridge curving around the eye socket.
        if (covered !== "helmet") {
          k.add(sweep(smooth([
            { at: [s * 0.033, 0.034, 0.026], w: 0.008, h: 0.0065 },
            { at: [s * 0.044, 0.04, 0.048], w: 0.009, h: 0.007 },
            { at: [s * 0.042, 0.028, 0.068], w: 0.007, h: 0.0055 },
          ], 5), { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] }), SCALE_LIGHT, { shine: 0.2 });
        }

        // Golden reptile eye with dark vertical slit pupil and crisp highlight.
        const eyeY = covered === "helmet" ? 0.02 : 0.026;
        k.add(new SphereGeometry(0.0155, 10, 7), EYE_GOLD, { x: s * 0.045, y: eyeY, z: 0.044, s: [0.85, 1.25, 0.65] });
        k.add(new SphereGeometry(0.0085, 7, 5), 0x1c1a10, { x: s * 0.0518, y: eyeY, z: 0.0525, s: [0.7, 1.65, 0.6] });
        k.add(shape.gem(0.0032), 0xfff8dc, { x: s * 0.053, y: eyeY + 0.005, z: 0.055 });

        // Upper fangs & serrated teeth along jaw (stout conical reptilian teeth).
        for (const [z, len, rad] of [[0.09, 0.011, 0.0048], [0.118, 0.014, 0.0058], [0.143, 0.012, 0.005], [0.161, 0.014, 0.0056]] as const) {
          const x = s * (0.041 - (z - 0.08) * 0.21);
          k.add(sweep([{ at: [x, -0.026, z], w: rad }, { at: [x * 0.97, -0.026 - len, z + 0.001], w: 0.0014 }], { sides: 5, ends: ["open", 0.001] }), (_px, py) => (py > -0.031 ? BONE_OLD : BONE), { shine: 0.25 });
        }
        // Lower teeth interlocking between upper teeth.
        for (const [z, len] of [[0.104, 0.01], [0.131, 0.012], [0.153, 0.011]] as const) {
          const x = s * (0.033 - (z - 0.09) * 0.18);
          k.add(sweep([{ at: [x, -0.039, z], w: 0.0044 }, { at: [x * 0.97, -0.039 + len, z + 0.001], w: 0.0012 }], { sides: 4, ends: ["open", 0.001] }), BONE, { shine: 0.25 });
        }
      });

      if (covered === "none") headSpines(k);
    });
  },

  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder, unit, lean = 0 } = m;
    const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.07 * unit;
    const edge = 0.016 * unit;
    const torn = 0.02 * unit;
    const trimmed = hem + edge / 2 + (torn * 2) / 3;
    const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
    const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };
    const tunicColour = (_x: number, y: number): number => (!mounted && y < trimmed ? HIDE_TRIM : dress.tunic);

    // Sculpted tunic over chest and shoulders (clean folds, no jagged V-notch).
    const upper = smooth([
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, waist.y + (chest.y - waist.y) * 0.5, 0.002 + lean * 0.4], w: (waist.w + chest.w) * 0.5, h: (waist.h + chest.h) * 0.5 },
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.052 * unit, h: 0.047 * unit },
    ], 10);
    k.add(folds(sweep(upper, { sides: 22, ends: ["open", "open"], square: 2.3 }), 5, (y) => 0.022 * Math.max(0, 1 - Math.abs(y - waist.y - 0.04 * unit) / 0.04)), tunicColour, { crisp: true });

    // Subtle leather collar trim around the neckline (flush so breastplate covers it cleanly).
    k.add(lathe([[0.98, -0.006], [1.09, 0], [0.98, 0.006]], 18, { ends: ["open", "open"] }), HIDE_TRIM, { y: shoulder.y + 0.032 * unit, z: lean * 1.25, s: [0.055 * unit, 1, 0.05 * unit] });

    // Pleated ragged kilt/skirt over the hips, split onto legL and legR so knees never clip in a step.
    if (!mounted) {
      const flare = 1.34;
      const sides = 22;
      const g = folds(sweep([
        { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05) },
        { at: [0, hem + edge + torn * 0.6, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.01) },
        { at: [0, hem + edge + torn * 1.5, 0], w: waist.w * 1.24, h: waist.h * 1.26 },
        { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
        { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
      ], { sides, ends: ["open", "open"], square: 2.3, turn: Math.PI / sides }), 6, (y) => 0.075 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))));
      // Ragged torn notches along the hem.
      const p = g.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sides; i++) {
        if (i % 2 === 1) p.setY(i, p.getY(i) + torn * (i % 4 === 1 ? 0.9 : 0.55));
      }
      g.computeVertexNormals();
      halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, tunicColour, { crisp: true })));
    }

    // Thick hide belt with stitched edges, bone studs, carved open bone buckle and hanging strap.
    const beltS: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
    k.add(lathe([[1, -0.015 * unit], [1.07, -0.011 * unit], [1.07, 0.011 * unit], [1, 0.015 * unit]], 20, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.01 * unit ? shade(dress.belt, 0.82) : dress.belt), { y: waist.y, s: beltS });
    const front = waist.h * 1.13;
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      const [x, z] = [c * f * beltS[0] * 1.075, d * f * beltS[2] * 1.075];
      if (z < front * 0.78 || Math.abs(x) > 0.025 * unit) {
        k.add(new SphereGeometry(0.004 * unit, 5, 4), BONE, { x, y: waist.y, z, shine: 0.3 });
      }
    }
    if (!mounted) {
      for (const [w, h, x, y] of [[0.036, 0.006, 0, 0.016], [0.036, 0.006, 0, -0.016], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0], [0.018, 0.004, 0.006, 0]] as const) {
        k.add(shape.box(w * unit, h * unit, 0.007 * unit), BONE, { x: x * unit, y: waist.y + y * unit, z: front, shine: 0.35 });
      }
      // Loose belt tongue hanging at the hip.
      k.add(sheet([
        [[0.022 * unit, waist.y + 0.004 * unit, front - 0.004], [0.036 * unit, waist.y + 0.004 * unit, front - 0.006]],
        [[0.026 * unit, waist.y - 0.03 * unit, front + 0.004], [0.04 * unit, waist.y - 0.03 * unit, front + 0.001]],
        [[0.03 * unit, waist.y - 0.056 * unit, front + 0.012], [0.04 * unit, waist.y - 0.054 * unit, front + 0.01]],
      ], 0.004), shade(dress.belt, 1.15));
      // Small bone-clasped hide pouch on the right hip.
      k.group({ x: -waist.w * 0.88, y: waist.y - 0.024 * unit, z: waist.h * 0.8, ry: -0.75, s: unit }, () => {
        k.add(sweep([{ at: [0, -0.022, 0], w: 0.018, h: 0.011 }, { at: [0, -0.003, 0], w: 0.021, h: 0.014 }, { at: [0, 0.016, 0], w: 0.016, h: 0.009 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), LEATHER);
        k.add(plate([[-0.018, 0.015], [-0.015, -0.004], [0, -0.011], [0.015, -0.004], [0.018, 0.015]], 0.005), DARK_LEATHER, { z: 0.014 });
        k.add(shape.gem(0.005), BONE, { y: -0.006, z: 0.019, shine: 0.3 });
      });
    }

    // Curved dorsal spine row down the back (same silhouette as ordinary reptilians, much crisper).
    const back = -chest.h - 0.002;
    dorsalSpine(k, [0, shoulder.y + 0.016, -0.036 + lean * 0.8], [0, shoulder.y + 0.058, -0.095 + lean * 0.5], 0.021, 0.42);
    dorsalSpine(k, [0, chest.y + 0.004, back + lean * 0.5], [0, chest.y + 0.024, back - 0.062 + lean * 0.5], 0.022, 0.42);
    dorsalSpine(k, [0, waist.y + 0.024, back + 0.014], [0, waist.y + 0.022, back - 0.044], 0.019, 0.42);
  },

  hand(k, m, at, from) {
    const size = 0.029 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      // Scaly reptilian palm + wrist cuff ridge.
      k.add(new SphereGeometry(0.84, 9, 6), shade(SCALE, 0.88), { x: c * 0.28, z: d * 0.28, s: [1, 1.04, 1], shine: 0.16 });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
        const pts = [0, 0.35, 0.72, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) };
        });
        k.add(sweep(pts, { sides: 6, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SCALE, 0.94), { shine: 0.15 });
        // Short, stout curved bone claw tucked into the curl of the finger.
        const eTip = wrist + b;
        const eNext = wrist + b + (b - a) * 0.16;
        const tipAt: V3 = [Math.cos(eTip) * r, y + rise, Math.sin(eTip) * r];
        const clawTip: V3 = [Math.cos(eNext) * r * 0.86, y + rise - 0.06, Math.sin(eNext) * r * 0.86];
        k.add(sweep([{ at: tipAt, w: w * 0.48 }, { at: clawTip, w: 0.06 }], { sides: 4, ends: ["open", 0.03], side: [0, 1, 0] }), BONE_OLD, { shine: 0.22 });
      };
      [-0.64, -0.2, 0.24, 0.66].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.15, 0.86, 0.24));
      finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.14);
    });
  },

  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    const u = m.unit;
    const side = Math.sign(x) || 1;
    // Muscular scaly calf from ankle up to knee (honouring shortened knee under long robes).
    const calf = smooth([
      { at: [x, y - 0.014 * u, z], w: 0.022 * m.leg },
      { at: [mix(ankle, knee, 0.32)[0], mix(ankle, knee, 0.32)[1], mix(ankle, knee, 0.32)[2] - 0.002 * u], w: 0.028 * m.leg },
      { at: [mix(ankle, knee, 0.64)[0], mix(ankle, knee, 0.64)[1], mix(ankle, knee, 0.64)[2] - 0.006 * u], w: 0.0365 * m.leg },
      { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0325 * m.leg },
    ], 7);
    k.add(sweep(calf, { sides: 14, ends: ["open", 0.014 * m.leg] }), scalePaint(), { shine: 0.16 });

    // Wide reptilian foot with 3 articulated toes, curved bone claws, and rear spur claw.
    k.group({ x, y: y - 0.04 * u, z, ry: side * 0.22, s: u }, () => {
      k.add(sweep(smooth([
        { at: [0, 0.022, -0.03], w: 0.018 * m.leg, h: 0.018 },
        { at: [0, 0.024, 0.002], w: 0.026 * m.leg, h: 0.022 },
        { at: [0, 0.014, 0.028], w: 0.032 * m.leg, h: 0.014 },
      ], 5), { sides: 10, ends: [0.007, 0.006], square: 2.4 }), scalePaint(), { shine: 0.16 });

      for (const i of [-1, 0, 1]) {
        const tx = i * 0.024 * m.leg;
        const len = 0.056 - Math.abs(i) * 0.007;
        const rot = i * 0.22;
        const toeEnd: V3 = [tx + Math.sin(rot) * 0.03, 0.011, 0.024 + Math.cos(rot) * (len - 0.024)];
        const clawEnd: V3 = [toeEnd[0] + Math.sin(rot) * 0.024, 0.004, toeEnd[2] + Math.cos(rot) * 0.024];
        k.add(sweep([
          { at: [tx * 0.65, 0.015, 0.022], w: 0.0095 * m.leg, h: 0.009 },
          { at: mix([tx * 0.65, 0.015, 0.022], toeEnd, 0.55), w: 0.0105 * m.leg, h: 0.0085 },
          { at: toeEnd, w: 0.0075 * m.leg, h: 0.007 },
        ], { sides: 7, ends: ["open", 0.003] }), SCALE_DARK, { shine: 0.16 });
        k.add(sweep([
          { at: [toeEnd[0], toeEnd[1] - 0.001, toeEnd[2] - 0.002], w: 0.0065 * m.leg, h: 0.006 },
          { at: mix(toeEnd, clawEnd, 0.55), w: 0.0048 * m.leg, h: 0.005 },
          { at: clawEnd, w: 0.001, h: 0.001 },
        ], { sides: 5, ends: ["open", 0.001] }), (_px, _py, pz) => (pz > toeEnd[2] + 0.008 ? BONE : BONE_OLD), { shine: 0.28 });
      }
      // Small rear heel spur claw.
      k.add(sweep([
        { at: [0, 0.014, -0.032], w: 0.0055, h: 0.0055 },
        { at: [0, 0.01, -0.05], w: 0.0015, h: 0.0015 },
      ], { sides: 4, ends: ["open", 0.001] }), BONE_OLD);
    });
  },

  extra(k, m) {
    const u = m.unit;
    const line: readonly V3[] = [
      [0, m.hip.y + 0.012, -0.036],
      [0, 0.155 * u, -0.115],
      [0.004, 0.09 * u, -0.19],
      [0.014, 0.048 * u, -0.27],
      [0.034, 0.04 * u, -0.345],
      [0.06, 0.06 * u, -0.405],
    ];
    const widthAt = (t: number): number => 0.058 * u * (1 - t ** 1.2 * 0.94);
    const root = line[0]!;
    const middle = line[2]!;
    const pts = smooth(line.map((at, i) => ({ at, w: widthAt(i / (line.length - 1)) })), 13);
    const tailRingsA = pts.slice(0, 6);
    const tailRingsB = pts.slice(5);

    const tailPaint = (x: number, y: number, z: number, n: Vector3): number => {
      if (n.y < -0.42) return tone(BELLY, BELLY_DARK, Math.sin(z * 140) > 0.2 ? 0.35 : 0);
      return scalePaint()(x, y, z, n);
    };

    const tailFin = (at: V3, w: number, h: number): void => {
      dorsalSpine(k, [at[0], at[1] + w * 0.82, at[2]], [at[0], at[1] + w * 0.82 + h, at[2] - h * 0.55], Math.max(0.011, w * 0.44), 0.38, 5);
    };

    k.part("tail", root, () => {
      k.soft((_x, _y, z) => (root[2] - z) / 0.06 + 0.2, () => {
        k.add(sweep(tailRingsA, { sides: 14, ends: ["open", "open"] }), tailPaint, { shine: 0.16 });
        for (const i of [1, 3, 5]) tailFin(tailRingsA[i]!.at, tailRingsA[i]!.w, 0.036 * u);
      });
      k.part("tailEnd", middle, () => {
        k.soft((_x, y, z) => Math.hypot(y - middle[1], z - middle[2]) / 0.05, () => {
          k.add(sweep(tailRingsB, { sides: 12, ends: ["open", 0.005] }), tailPaint, { shine: 0.16 });
          for (const i of [2, 4, 6]) tailFin(tailRingsB[i]!.at, tailRingsB[i]!.w, (0.032 - i * 0.0025) * u);
        });
      });
    });
  },

  own: {
    settlers: { covers: "hair" },
    spearmen: BARE_HEAD,
    swordsmen: {
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.064, 0.036], [0.062, 0.05], [0.045, 0.073], [0.016, 0.085]], 14, { ends: ["open", 0.005] }), STEEL, { z: -0.004, rx: -0.12, shine: 0.8 });
          k.add(lathe([[0.067, 0.032], [0.068, 0.04], [0.064, 0.045]], 14, { ends: ["open", "open"] }), CREAM, { z: -0.004, rx: -0.12, shine: 0.5 });
          k.add(sweep([{ at: [0, -0.07, -0.04], w: 0.052, h: 0.03 }, { at: [0, 0.04, -0.02], w: 0.062, h: 0.046 }], { sides: 12, ends: ["open", "open"] }), LEATHER);
          headSpines(k, 0.02);
        });
      },
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, REPTILIANS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
