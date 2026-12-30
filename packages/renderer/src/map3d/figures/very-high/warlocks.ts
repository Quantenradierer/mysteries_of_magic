// Very-high-detail Warlocks: dark elves in pleated long mage robes with banner hem, silver pinstripe
// and glowing violet runes on the banner tabard; sculpted elf face with ear-cuffed pointed ears,
// combed white hair, layered beard and silver circlet with ridged horns and violet gem; scalloped
// high fan collar with peak-aligned silver ribs, double-tiered pointed shoulders and tattered folded
// cloak with silver moon crest; wide hollow bell sleeves, articulated fingers, spiral-bound twisted
// staff with sculpted toothed skull finial, and swirling violet eldritch fire in the open left palm.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import { DARK_ELVES } from "../dark-elves";
import type { Finished } from "../finished";
import { flame, VIOLET_FIRE } from "../flame";
import { byCell, CREST } from "../hero-form";
import { tone } from "../pelt";
import { both, type Measures, shade, withLeg } from "../soldier";
import { warlocks as ordinary } from "../warlocks";

const SKIN = DARK_ELVES.skin;
const SKIN_LIGHT = shade(SKIN, 1.08);
const HAIR = 0xf0eef6;
const HAIR_DARK = 0xc9c6dc;
const ROBE = 0x5b477c;
const ROBE_DARK = shade(ROBE, 0.8);
const ROBE_LIGHT = shade(ROBE, 1.15);
const TRIM = 0x9a63c8;
const SILVER = 0xc9b8ea;
const WOOD = 0x5c4a62;
const HORN = 0x6b6186;
const BONE = 0xfff8e2;
const BONE_OLD = 0xd6ccb0;
const BOOTS = 0x4c465c;

const M: Measures = DARK_ELVES.m;
const TWIST = -0.05;
const TRUNK_RY = -TWIST * 0.3;
const STANCE = {
  twist: TWIST,
  handR: [-0.46, -0.42, 0.52] as V3,
  handL: [0.52, -0.02, 0.66] as V3,
  elbowR: [-0.8, -0.5, -0.5] as V3,
  elbowL: [0.7, -1, -0.1] as V3,
  feet: { left: 0.03, right: -0.02 },
} as const;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // Slender sculpted Dark Elf face & neck.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.019, h: 0.018 },
      { at: [0, -0.064, 0.01], w: 0.038, h: 0.042 },
      { at: [0, -0.026, 0.004], w: 0.059, h: 0.061 },
      { at: [0, 0.02, 0], w: 0.066, h: 0.066 },
      { at: [0, 0.056, -0.004], w: 0.052, h: 0.054 },
    ], 32), { sides: 56, ends: [0.005, 0.014] }), (_x, y, z) => (z > 0.02 && y < 0 ? SKIN_LIGHT : SKIN));
    k.add(sweep([{ at: [0, -0.12, -0.01], w: 0.031 }, { at: [0, -0.05, -0.004], w: 0.028 }], { sides: 32, ends: ["open", "open"] }), shade(SKIN, 0.86));

    // Sharp elf nose, subtle lips & layered white chin beard.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.062], w: 0.005, h: 0.005 },
      { at: [0, -0.012, 0.071], w: 0.007, h: 0.007 },
      { at: [0, -0.023, 0.073], w: 0.008, h: 0.007 },
      { at: [0, -0.029, 0.065], w: 0.006, h: 0.005 },
    ], 14), { sides: 20, ends: ["open", 0.002] }), SKIN_LIGHT);
    const bSides = 36;
    const beard = sweep(smooth([
      { at: [0, -0.068, 0.055], w: 0.017, h: 0.012 },
      { at: [0, -0.104, 0.064], w: 0.0125, h: 0.01 },
      { at: [0, -0.154, 0.066], w: 0.002, h: 0.002 },
    ], 24), { sides: bSides, ends: [0.004, 0.002] });
    const bg = beard.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < bg.count; i++) if ((i % bSides) % 2) bg.setX(i, bg.getX(i) * 0.8);
    beard.computeVertexNormals();
    k.add(beard, (_x, y) => (y < -0.11 ? HAIR : HAIR_DARK));

    both((s) => {
      // Glowing golden elf eyes with dark iris & fierce white brows.
      k.add(new SphereGeometry(0.012, 22, 16), 0xffe9a8, { x: s * 0.027, y: 0.001, z: 0.057, s: [0.95, 1.15, 0.55], glow: true });
      k.add(shape.box(0.0065, 0.015, 0.008), 0x2a1838, { x: s * 0.027, y: 0.001, z: 0.063 });
      k.add(sweep(smooth([
        { at: [s * 0.012, 0.014, 0.061], w: 0.0045 },
        { at: [s * 0.028, 0.022, 0.059], w: 0.005 },
        { at: [s * 0.044, 0.028, 0.051], w: 0.003 },
      ], 14), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), HAIR);
      // Long swept pointed Dark Elf ears with silver ear cuff.
      k.add(sweep(smooth([
        { at: [s * 0.056, -0.014, -0.002], w: 0.02, h: 0.008 },
        { at: [s * 0.106, 0.012, -0.036], w: 0.017, h: 0.007 },
        { at: [s * 0.168, 0.064, -0.084], w: 0.002, h: 0.002 },
      ], 24), { sides: 24, ends: ["open", 0.001], side: [0, 1, 0] }), (_x, y) => (y < 0.005 ? SKIN : SKIN_LIGHT));
      k.add(new TorusGeometry(0.011, 0.0032, 12, 28), SILVER, { x: s * 0.102, y: 0.01, z: -0.034, rx: 0.6, ry: s * 0.5, shine: 0.85 });
    });

    // Combed flowing white hair to the shoulders.
    const hSteps = 36;
    const hSides = 64;
    const hairRings = smooth([
      { at: [0, -0.18, -0.054], w: 0.038, h: 0.015 },
      { at: [0, -0.11, -0.05], w: 0.063, h: 0.027 },
      { at: [0, -0.03, -0.028], w: 0.069, h: 0.048 },
      { at: [0, 0.034, -0.012], w: 0.074, h: 0.069 },
      { at: [0, 0.066, -0.002], w: 0.061, h: 0.063 },
      { at: [0, 0.086, -0.004], w: 0.028, h: 0.032 },
    ], hSteps);
    const hg = sweep(hairRings, { sides: hSides, ends: [0.01, 0.004] });
    const hp = hg.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < hSteps; j++) {
      const c = hairRings[j]!.at;
      for (let i = 0; i < hSides; i++) {
        const idx = j * hSides + i;
        const f = i % 2 ? 0.91 : 1.04;
        hp.setX(idx, c[0] + (hp.getX(idx) - c[0]) * f);
        hp.setZ(idx, c[2] + (hp.getZ(idx) - c[2]) * f);
        if (j === 0) hp.setY(idx, hp.getY(idx) + (i % 2 ? 0.016 : -0.014));
      }
    }
    hg.computeVertexNormals();
    k.add(hg, (x, y) => (Math.sin(x * 160) > 0.25 && y < 0.05 ? HAIR_DARK : HAIR));

    // Ornate Dark Elf silver circlet with violet gem and ridged curved horns.
    k.add(lathe([[0.075, 0.027], [0.079, 0.033], [0.08, 0.039], [0.079, 0.045], [0.075, 0.051]], 64, { ends: ["open", "open"] }), SILVER, { z: -0.005, shine: 0.85 });
    k.add(lathe([[0.021, -0.005], [0.023, 0], [0.021, 0.005]], 32, { ends: [0, 0] }), SILVER, { y: 0.044, z: 0.074, rx: Math.PI / 2, shine: 0.85 });
    k.add(shape.gem(0.0165), 0xe08aff, { y: 0.044, z: 0.078, glow: true });

    both((s) => {
      const hornRings = smooth([
        { at: [s * 0.052, 0.044, 0.036], w: 0.0165 },
        { at: [s * 0.078, 0.098, 0.044], w: 0.0135 },
        { at: [s * 0.07, 0.152, 0.022], w: 0.009 },
        { at: [s * 0.048, 0.19, -0.012], w: 0.0015 },
      ], 48).map((r, idx): Ring => {
        const ridge = idx > 3 && idx < 44 ? 1 + Math.sin(idx * Math.PI * 0.5) * 0.07 : 1;
        return { ...r, w: r.w * ridge, h: r.w * ridge };
      });
      k.add(sweep(hornRings, { sides: 32, ends: ["open", "open"] }), (_x, y) => (y > 0.14 ? shade(HORN, 0.8) : Math.floor(y * 120) % 2 ? HORN : shade(HORN, 1.15)), { shine: 0.45, crisp: true });
    });
  });
}

function buildTrunkAndSkirt(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  // Upper mage tunic (`ROBE`) with bevelled `TRIM` belt & silver clasp.
  const upperRings = smooth([
    { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.04 * unit, h: 0.036 * unit },
  ], 36);
  k.add(sweep(upperRings, { sides: 64, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > shoulder.y + 0.024 ? TRIM : ROBE), { crisp: true });

  // Bevelled belt in `TRIM` with silver filigree buckle.
  k.add(lathe([[1.0, -0.015], [1.06, -0.011], [1.06, 0.011], [1.0, 0.015]], 64, { square: 2.3, ends: ["open", "open"] }), TRIM, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  k.add(plate([[0, -0.018], [0.016, 0], [0, 0.018], [-0.016, 0]], 0.008, 0.002), SILVER, { y: waist.y, z: waist.h * 1.12, shine: 0.8 });
  k.add(shape.gem(0.0065), 0xe08aff, { y: waist.y, z: waist.h * 1.17, glow: true });

  // Flowing pleated long mage skirt (`legR`/`legL`) with vivid banner hem, silver pinstripe & glowing front runes.
  const top = waist.y - 0.003;
  const long = top - 0.016;
  const [wide, deep] = [Math.max(waist.w * 1.75, M.hip.x * 1.35 + 0.05 * M.leg), Math.max(waist.h * 1.85, 0.05 + 0.045 * M.leg)];
  const under = (0.016 * unit) / long;
  const grow = (t: number): number => (t <= under ? (t / under) * 0.1 : 0.1 + 0.9 * ((t - under) / (1 - under)) ** 0.6);
  const point = (side: 1 | -1, t: number, a: number, fold: number): V3 => {
    const g = grow(t);
    const r = 1 + fold * 0.085 * t ** 0.7;
    return [side * Math.sin(a) ** 0.92 * (waist.w * 0.96 + (wide - waist.w * 0.96) * g) * r, top - t * long, Math.cos(a) * (waist.h * 0.96 + (deep - waist.h * 0.96) * g) * r];
  };
  const turns = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI);
  const tSteps = [1, 0.96, 0.92, 0.89, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42, 0.34, 0.26, 0.18, under, under * 0.5, 0];

  both((side) => {
    k.follow(side > 0 ? "legL" : "legR", withLeg(M, 0.8), () => {
      const rows = tSteps.map((t) =>
        turns.map((a, i) => {
          const fold = i === 0 || i === 40 ? 0 : Math.cos(a * 4) * 0.75;
          return point(side, t, a, fold);
        }),
      );
      k.add(sheet(side > 0 ? rows : rows.map((r) => [...r].reverse()), 0), byCell(turns.length - 1, (row, col) => {
        if (row <= 1) return banner;
        if (row === 2) return SILVER;
        return shade(ROBE, 0.92 + Math.cos((turns[col]! + turns[col + 1]!) * 2) * 0.12);
      }));
    });
  });

  // Bright banner front tabard strip between the legs with subtle silver edge piping & glowing violet runes.
  k.soft(() => 0, () => {
    const half = 0.026 * unit;
    const stripT = Array.from({ length: 16 }, (_, i) => 1.005 - (i / 15) * (1.005 - under * 0.9));
    const stripCols = [-1, -0.82, -0.55, -0.28, 0, 0.28, 0.55, 0.82, 1];
    const stripRows = stripT.map((t): V3[] =>
      stripCols.map((s) => [s * half * (0.8 + t * 0.35), top - t * long, point(1, t, 0, 0)[2] + 0.007 - Math.abs(s) * 0.002]),
    );
    k.add(sheet(stripRows, 0.003), byCell(stripCols.length - 1, (_row, col) => (col === 0 || col === stripCols.length - 2 ? SILVER : banner)));
    for (const [i, y] of [0.8, 0.6, 0.4, 0.2].entries()) {
      k.add(plate(i % 2 ? [[0, -0.014], [0.011, 0], [0, 0.014], [-0.011, 0]] : [[-0.012, -0.01], [0.012, -0.01], [0, 0.013]], 0.0045), 0xd98aff, {
        y: waist.y * y,
        z: waist.h * (1.3 + (1 - y) * 0.78) + 0.014,
        rx: -0.12,
        s: unit,
        glow: true,
      });
    }
  });
}

function buildCollarAndCloak(k: Kit, banner: number): void {
  const u = M.unit;
  // Scalloped high fan collar behind the head and curving onto the chest, with peak-aligned silver ribs & gems.
  const ribSteps = 6;
  const cols = ribSteps * 12;
  const angles = Array.from({ length: cols + 1 }, (_, i) => ((i / cols) * 2 - 1) * 2.35);
  const tLevels = Array.from({ length: 13 }, (_, i) => i / 12);
  const collarAt = (a: number, t: number, colIdx: number, rOff = 0): V3 => {
    const front = (1 - Math.cos(a)) / 2;
    const scallop = Math.cos((colIdx / 12) * Math.PI * 2) * 0.011;
    const high = (0.228 - front * 0.21 + scallop) * u * t;
    const r = (0.056 + t * (0.074 - front * 0.02) + rOff) * u;
    return [Math.sin(a) * r * 1.14, M.shoulder.y + 0.006 + high, -Math.cos(a) * r - 0.004];
  };
  const outerRows = tLevels.map((t) => [...angles].reverse().map((a, i) => collarAt(a, t, cols - i)));
  const innerRows = tLevels.map((t) => angles.map((a, i) => collarAt(a, t, i, -0.002)));
  k.add(sheet(outerRows, 0), byCell(cols, (row) => (row >= tLevels.length - 3 ? SILVER : shade(ROBE, 1.05))));
  k.add(sheet(innerRows, 0), byCell(cols, (row) => (row >= tLevels.length - 3 ? SILVER : banner)));

  for (let i = 12; i <= 60; i += 8) {
    const a = angles[i]!;
    const line = tLevels.map((t) => collarAt(a, t, i, -0.0005));
    const p2 = line[tLevels.length - 2]!;
    const p3 = line[tLevels.length - 1]!;
    const tip: V3 = [p3[0] + (p3[0] - p2[0]) * 3.5, p3[1] + (p3[1] - p2[1]) * 3.4, p3[2] + (p3[2] - p2[2]) * 3.5];
    k.add(sweep([...line.map((at, j) => ({ at, w: 0.0055 - (j / (tLevels.length - 1)) * 0.002 })), { at: tip, w: 0.001 }], { sides: 14, ends: ["open", "open"] }), SILVER, { shine: 0.85 });
  }

  // Silver chain and glowing amethyst amulet over the chest.
  k.group({ ry: TRUNK_RY }, () => {
    both((s) => k.add(sweep(smooth([
      { at: [s * 0.042, M.shoulder.y + 0.012, M.chest.h * 0.82], w: 0.0042 },
      { at: [s * 0.024, M.chest.y + 0.022, M.chest.h * 1.06], w: 0.0042 },
      { at: [0, M.chest.y, M.chest.h * 1.12], w: 0.0042 },
    ], 20), { sides: 18, ends: ["open", "open"] }), SILVER, { shine: 0.8 }));
    k.add(lathe([[0.02, -0.005], [0.023, 0], [0.02, 0.005]], 40, { ends: [0, 0] }), SILVER, { y: M.chest.y - 0.012, z: M.chest.h * 1.1, rx: Math.PI / 2, shine: 0.85 });
    k.add(shape.gem(0.0145), 0xe08aff, { y: M.chest.y - 0.012, z: M.chest.h * 1.1 + 0.006, glow: true });
  });

  // Double-tiered pointed Dark Elf shoulder pauldrons (`TRIM` lower, `banner` upper, with silver rivets).
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * M.shoulder.x * 0.4, M.shoulder.y + 0.022, 0], w: 0.052, h: 0.032 },
      { at: [s * M.shoulder.x * 1.05, M.shoulder.y + 0.012, 0], w: 0.058, h: 0.032 },
      { at: [s * M.shoulder.x * 1.78, M.shoulder.y + 0.036, -0.006], w: 0.003 },
    ], 24), { sides: 36, ends: ["open", "open"], side: [0, 0, 1] }), (_x, y) => (y > M.shoulder.y + 0.03 ? SILVER : TRIM), { crisp: true });
    k.add(sweep(smooth([
      { at: [s * M.shoulder.x * 0.5, M.shoulder.y + 0.046, 0], w: 0.037, h: 0.021 },
      { at: [s * M.shoulder.x * 1.0, M.shoulder.y + 0.036, 0], w: 0.041, h: 0.021 },
      { at: [s * M.shoulder.x * 1.58, M.shoulder.y + 0.076, -0.006], w: 0.0025 },
    ], 24), { sides: 36, ends: ["open", "open"], side: [0, 0, 1] }), banner);
    k.add(new SphereGeometry(0.0055, 14, 10), SILVER, { x: s * M.shoulder.x * 1.02, y: M.shoulder.y + 0.056, z: 0.008, shine: 0.8 });
  });

  // Rich tattered folded warlock train cloak down the back with deep banner border & silver crescent crest.
  const cTop = M.shoulder.y + 0.018 * u;
  const cDrop = M.shoulder.y * 0.94;
  const half = (t: number): number => M.shoulder.x * (0.85 + (1.45 - 0.85) * t);
  const cCols = 80;
  const cDown = Array.from({ length: 20 }, (_, i) => i / 19);
  const cloakAt = (a: number, t: number, liningOff = 0): V3 => {
    const fold = -Math.cos(a * Math.PI * 3) * 0.012 * ease(t / 0.5);
    const torn = t === 1 ? (1 - Math.cos(a * Math.PI * 5)) * 0.016 : 0;
    return [a * half(t), cTop - t * cDrop - torn, -M.chest.h * 1.16 - t * 0.075 * u + a * a * (0.035 + t * 0.02) + fold + liningOff];
  };
  const cRows = cDown.map((t) => Array.from({ length: cCols + 1 }, (_, i) => cloakAt((i / cCols) * 2 - 1, t)));
  const cLining = [...cDown].reverse().map((t) => Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * 2 - 1;
    return [a * half(t), cTop - t * cDrop, -M.chest.h * 1.16 - t * 0.075 * u + a * a * (0.035 + t * 0.02) + 0.016] as V3;
  }));
  k.add(sheet(cRows, 0), byCell(cCols, (row, col) => {
    if (row >= cDown.length - 3) return SILVER;
    if (row >= cDown.length - 6) return banner;
    return shade(ROBE, 0.96 + (Math.floor(col / 2) % 2 ? 0.04 : -0.04));
  }));
  k.add(sheet(cLining, 0), ROBE_DARK);

  // Silver crescent-moon crest on the back of the cloak.
  const [p, q] = [0.34, 0.52].map((t) => cloakAt(0, t)) as [V3, V3];
  k.group({ x: 0, y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
    k.group({ rx: -Math.atan2(p[2] - q[2], p[1] - q[1]), s: 0.045 }, () => {
      for (const o of CREST.moon) k.add(plate(o, 0.12), SILVER, { shine: 0.75 });
    }),
  );
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.027 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 22, 16), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const rings = [0, 0.16, 0.35, 0.54, 0.72, 0.88, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(rings, { sides: 14, ends: ["open", w * 0.42], side: [0, 1, 0] }), SKIN_LIGHT);
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.84, 0.22));
    finger(0.55, -0.35, -2.05, 0.9, 0.22, 0.14);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const mLong = { ...M, leg: M.leg * 0.85 };
  const topShort = lerp(ankle, knee, 0.3);
  const [x, y, z] = ankle;
  const top: V3 = [topShort[0], topShort[1] - 0.004, topShort[2]];
  k.add(sweep([{ at: [x, y - 0.012 * mLong.unit, z], w: 0.027 * mLong.leg }, { at: top, w: 0.036 * mLong.leg }], { sides: 32, ends: ["open", 0] }), BOOTS);
  k.group({ x, y: y - 0.04 * mLong.unit, z, ry: Math.sign(x) * 0.22, s: mLong.unit }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.022, -0.03], w: 0.02 * mLong.leg, h: 0.02 },
      { at: [0, 0.025, 0.004], w: 0.027 * mLong.leg, h: 0.025 },
      { at: [0, 0.015, 0.052], w: 0.022 * mLong.leg, h: 0.014 },
    ], 20), { sides: 32, ends: [0.008, 0.01], square: 2.5 }), shade(BOOTS, 0.85));
  });
}

function buildStaff(k: Kit): void {
  const foot = -STANCE.handR[1] * (M.upper + M.fore) / M.unit + 0.012;
  // Twisted dark twilight-wood staff with spiral silver vine/wire coil & sculpted talon skull mount.
  const staffRings = smooth([
    { at: [0, foot, 0], w: 0.013 },
    { at: [0.004, -0.06, 0.003], w: 0.012 },
    { at: [0.007, 0.05, -0.004], w: 0.012 },
    { at: [-0.003, 0.16, 0.005], w: 0.013 },
    { at: [0.002, 0.26, -0.002], w: 0.014 },
    { at: [0, 0.305, 0], w: 0.0155 },
  ], 48);
  k.add(sweep(staffRings, { sides: 36, ends: [0.004, 0.004] }), (_x, y) => (Math.abs(y) < 0.04 ? DARK_ELVES.gear!.darkLeather! : WOOD));
  const coilPts = Array.from({ length: 72 }, (_, i): Ring => {
    const t = i / 71;
    const a = t * Math.PI * 6;
    const y = 0.08 + t * 0.21;
    return { at: [Math.cos(a) * 0.016, y, Math.sin(a) * 0.016], w: 0.003 };
  });
  k.add(sweep(coilPts, { sides: 12, ends: [0.002, 0.002] }), SILVER, { shine: 0.85 });
  k.add(lathe([[0.018, 0.29], [0.02, 0.312]], 36), SILVER, { shine: 0.85 });

  // Sculpted bone skull finial with cheekbones, nasal cavity, tooth row, glowing violet eyes & silver cradle.
  k.group({ y: 0.352 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.052, 0.014], w: 0.021, h: 0.02 },
      { at: [0, -0.026, 0.01], w: 0.029, h: 0.03 },
      { at: [0, 0.004, 0], w: 0.043, h: 0.045 },
      { at: [0, 0.034, -0.006], w: 0.033, h: 0.037 },
    ], 28), { sides: 48, ends: [0.004, 0.012] }), (_x, y) => tone(BONE_OLD, BONE, (y + 0.05) * 12));
    k.add(shape.box(0.026, 0.012, 0.012), 0x2c2520, { y: -0.038, z: 0.034 });
    for (let t = -2; t <= 2; t++) {
      k.add(shape.box(0.004, 0.007, 0.005), BONE, { x: t * 0.0055, y: -0.034, z: 0.039 });
    }
    k.add(shape.box(0.008, 0.01, 0.008), 0x2c2520, { y: -0.018, z: 0.041 });
    both((s) => {
      k.add(shape.gem(0.0145), 0xd070ff, { x: s * 0.0175, y: -0.003, z: 0.04, glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.012, -0.06, 0], w: 0.012 },
        { at: [s * 0.054, -0.036, -0.004], w: 0.01 },
        { at: [s * 0.066, 0.032, 0], w: 0.002 },
      ], 24), { sides: 20, ends: ["open", "open"], side: [0, 0, 1] }), SILVER, { shine: 0.85 });
    });
  });
}

function buildWarlock(k: Kit, banner: number): void {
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
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunkAndSkirt(k, banner)));
    k.group({ ry: TWIST }, () => {
      buildCollarAndCloak(k, banner);
      k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (at: V3) => void): void => {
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
                up(-0.14, 0.03),
                up(0.24, 0.038),
                up(0.84, 0.031),
                down(0.14, 0.033),
                down(0.55, 0.045),
                down(0.88, 0.056),
              ], 40);
              const foreLenSq = (end[0] - mid[0]) ** 2 + (end[1] - mid[1]) ** 2 + (end[2] - mid[2]) ** 2 || 1;
              k.add(sweep(sleeveRings, { sides: 52, ends: ["open", -0.03 * M.arm] }), (x, y, z) => {
                const alongFore = ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / foreLenSq;
                if (alongFore > 0.8) return SILVER;
                return alongFore > 0.2 ? ROBE_LIGHT : ROBE;
              }, { crisp: true });
            });
            buildHand(k, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (hand) => {
        k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: M.unit }, () => buildStaff(k)));
      });
      buildArm(1, hands.L, hintL, (hand) => {
        k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: M.unit }, () => {
          k.part("spark", [0, 0.03, 0.01], () => k.group({ y: 0.03, z: 0.01 }, () => {
            k.add(shape.rock(0.04, 2), 0xf2b8ff, { y: 0.034, glow: true });
            flame(k, [0, 0.034, 0], [0.012, 0.19, -0.03], 0.043, VIOLET_FIRE, [-0.01, 0, 0.01], 14);
            for (const [x, z, h] of [
              [0.03, 0.012, 0.13],
              [-0.03, 0.006, 0.145],
              [0.004, -0.03, 0.12],
              [-0.018, 0.022, 0.115],
              [0.02, -0.018, 0.11],
              [0.002, 0.028, 0.105],
            ] as const) {
              flame(k, [x * 0.8, 0.028, z], [x * 1.9, h, z * 1.6 - 0.014], 0.026, VIOLET_FIRE, [x * 0.35, 0, 0], 10);
            }
          }));
        });
      });
    });
  });
}

export const warlocks: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildWarlock(k, banner),
};
