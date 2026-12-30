// Very-high-detail Centaurs: ~8x vertex resolution over high/centaurs.ts with finely sculpted
// equine musculature, vein/tendon/ribcage definition, combed fetlocks, bevelled hooves with nailed
// horseshoes, multi-strand tail; stitched leather breast-collar with beaded medallion & brass rings;
// draped banner blanket with woven gold trim, multi-row fringe & sculpted folds; seamless beastborn
// torso with detailed pectorals/abs/serratus, combed fur mantle & layered spine/shoulder pelt,
// stitched baldric, detailed quiver; sculpted goat head with brow/eyelid/nostril/jaw definition,
// multi-lock beard & finely ringed curved horns; muscular arms, strapped bracer, articulated hands
// and laminated recurve bow.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { BEASTBORN } from "../beastborn";
import { inHead } from "../body";
import { centaurs as ordinary } from "../centaurs";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { pelt, tone } from "../pelt";
import { BOWMEN } from "../sets";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, type Measures, shade, STEEL, WOOD } from "../soldier";

const COAT = 0xa06a42;
const COAT_DARK = 0x794c2c;
const COAT_LIGHT = 0xb87d50;
const MANE = 0x6b4632;
const MANE_DARK = 0x4b3022;
const MANE_LIGHT = 0x8a5d44;
const SHANK = 0xe2cda8;
const HOOF = 0x51423a;
const HIDE = BEASTBORN.skin;
const HIDE_DARK = shade(HIDE, 0.8);
const HIDE_LIGHT = shade(HIDE, 1.12);
const MUZZLE = 0xd3ad84;
const HORN = 0xf4e9cc;
const HORN_RING = 0xcbb992;

const SEAT = { y: 0.425, z: 0.135, spread: 0.03 } as const;
const M: Measures = { ...BEASTBORN.m, thigh: 0.02, shin: 0.02, leg: 0.5, hip: { x: 0.02, y: 0.22 } };
const TWIST = BOWMEN.stance.twist ?? -0.5;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Equine coat colouring: darker belly and lower flanks, warmer highlights over shoulders and croup. */
const coatPaint: Paint = (x, y, z, n) => {
  const belly = y < 0.31 ? Math.min(1, (0.31 - y) / 0.07) : 0;
  const top = Math.max(0, n.y * 0.6 + (Math.abs(z) > 0.1 ? 0.15 : 0));
  const base = tone(COAT, COAT_LIGHT, top * 0.65);
  return tone(base, COAT_DARK, belly * 0.72 + (Math.abs(x) < 0.02 && y > 0.42 ? 0.15 : 0));
};

function buildHorseBody(k: Kit, banner: number): void {
  // Muscular equine barrel with sculpted chest, shoulder girth, dorsal furrow, ribcage subtle relief and rounded croup.
  const barrelRings = smooth([
    { at: [0, 0.38, -0.248], w: 0.052, h: 0.056 },
    { at: [0, 0.38, -0.205], w: 0.098, h: 0.098 },
    { at: [0, 0.376, -0.135], w: 0.109, h: 0.105 },
    { at: [0, 0.368, -0.05], w: 0.102, h: 0.096 },
    { at: [0, 0.366, 0.04], w: 0.103, h: 0.102 },
    { at: [0, 0.372, 0.12], w: 0.105, h: 0.112 },
    { at: [0, 0.384, 0.185], w: 0.088, h: 0.098 },
    { at: [0, 0.398, 0.218], w: 0.056, h: 0.072 },
  ], 52);
  const barrel = sweep(barrelRings, { sides: 60, ends: [0.022, 0.028] });
  const bp = barrel.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const [x, y, z] = [bp.getX(i), bp.getY(i), bp.getZ(i)];
    if (y > 0.44 && Math.abs(x) < 0.036 && z < 0.06) {
      bp.setY(i, y - (1 - Math.abs(x) / 0.036) * 0.008);
    }
    // Subtle ribcage relief along mid-flank.
    if (z > -0.1 && z < 0.08 && Math.abs(x) > 0.075 && y > 0.32 && y < 0.43) {
      const rib = Math.sin(z * 165) * 0.0014 * Math.sin(((y - 0.32) / 0.11) * Math.PI);
      bp.setX(i, x + Math.sign(x) * rib);
    }
  }
  barrel.computeVertexNormals();
  k.add(barrel, coatPaint);

  // Sculpted pectoral chest muscles, shoulder point, and haunch/gaskin definition.
  both((s) => {
    k.add(new SphereGeometry(0.054, 30, 22), coatPaint, { x: s * 0.046, y: 0.355, z: 0.165, s: [0.88, 1.18, 0.92] });
    k.add(new SphereGeometry(0.058, 30, 22), coatPaint, { x: s * 0.058, y: 0.375, z: -0.155, s: [0.86, 1.15, 1.12] });
    k.add(new SphereGeometry(0.038, 22, 16), coatPaint, { x: s * 0.066, y: 0.365, z: 0.115, s: [0.75, 1.25, 0.95] });
  });

  // 4 articulated equine legs with exact steed.ts pivots.
  for (const side of [1, -1] as const) {
    for (const front of [true, false]) {
      const g = 1.08;
      const z = front ? 0.135 : -0.165;
      const top: V3 = [side * 0.056, front ? 0.35 : 0.36, z];
      const step = front ? (side > 0 ? 0.03 : -0.022) : side > 0 ? -0.03 : 0.018;
      const knee: V3 = [side * 0.068, 0.17, z + (front ? 0.014 : -0.036) + step * 0.5];
      const hoofAt: V3 = [side * 0.07, 0.045, z + (front ? 0 : -0.012) + step];
      const [upper, lower] = front
        ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
        : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);

      k.part(upper, top, () => {
        const upRings = smooth([
          { at: lerp(top, knee, -0.12), w: 0.033 * g, h: (front ? 0.052 : 0.07) * g },
          { at: lerp(top, knee, 0.28), w: 0.046 * g, h: (front ? 0.052 : 0.068) * g },
          { at: lerp(top, knee, 0.65), w: 0.033 * g, h: 0.037 * g },
          { at: knee, w: 0.027 * g, h: 0.029 * g },
        ], 24);
        k.add(sweep(upRings, { sides: 34, ends: ["open", "open"] }), coatPaint);
        k.add(new SphereGeometry(0.027 * g, 24, 18), coatPaint, { x: knee[0], y: knee[1], z: knee[2], s: [0.95, 1.05, 1.05] });

        k.part(lower, knee, () => {
          const loRings = smooth([
            { at: lerp(knee, hoofAt, -0.04), w: 0.0265 * g, h: 0.028 * g },
            { at: lerp(knee, hoofAt, 0.3), w: 0.021 * g, h: 0.022 * g },
            { at: lerp(knee, hoofAt, 0.62), w: 0.02 * g, h: 0.021 * g },
            { at: lerp(knee, hoofAt, 0.88), w: 0.0285 * g, h: 0.0305 * g },
            { at: hoofAt, w: 0.024 * g, h: 0.026 * g },
          ], 24);
          k.add(sweep(loRings, { sides: 32, ends: ["open", "open"] }), (_x, y) => (y < 0.085 ? shade(SHANK, 0.9) : SHANK));

          // Soft organic combed fetlock cuff hugging the pastern.
          const fet = sweep(smooth([
            { at: [hoofAt[0], hoofAt[1] + 0.026, hoofAt[2] - 0.002], w: 0.026 * g, h: 0.028 * g },
            { at: [hoofAt[0], hoofAt[1] + 0.008, hoofAt[2] - 0.004], w: 0.031 * g, h: 0.034 * g },
            { at: [hoofAt[0], hoofAt[1] - 0.008, hoofAt[2] - 0.004], w: 0.028 * g, h: 0.03 * g },
          ], 8), { sides: 32, ends: ["open", "open"] });
          const fp = fet.getAttribute("position") as BufferAttribute;
          for (let j = 4; j < 8; j++) {
            for (let i = 0; i < 32; i++) {
              const idx = j * 32 + i;
              if (i % 2) fp.setY(idx, fp.getY(idx) + (j - 3) * 0.0018);
            }
          }
          fet.computeVertexNormals();
          k.add(fet, (_x, y) => (y < hoofAt[1] + 0.005 ? shade(SHANK, 0.82) : SHANK));

          // Bevelled hoof with dark iron shoe rim.
          const way = lerp(hoofAt, knee, -0.33);
          const toeY = Math.max(hoofAt[1] - 0.045, way[1]);
          k.add(sweep(smooth([
            { at: hoofAt, w: 0.025 * g, h: 0.028 * g },
            { at: lerp(hoofAt, [way[0], toeY, way[2] + 0.012], 0.78), w: 0.035 * g, h: 0.039 * g },
            { at: [way[0], toeY, way[2] + 0.012], w: 0.037 * g, h: 0.041 * g },
          ], 8), { sides: 32, ends: ["open", "open"] }), (_x, y) => (y < toeY + 0.008 ? 0x626a73 : HOOF), { shine: 0.25, crisp: true });
        });
      });
    }
  }

  // Flowing sculpted horse tail (dock + layered combed strands + outer wisps) with exact pivot [0, 0.42, -0.25].
  k.part("tail", [0, 0.42, -0.25], () => k.soft((_x, y) => (0.45 - y) / 0.1, () => {
    const core = smooth([
      { at: [0, 0.43, -0.235], w: 0.022 },
      { at: [0, 0.425, -0.285], w: 0.035 },
      { at: [0, 0.34, -0.33], w: 0.048, h: 0.042 },
      { at: [0, 0.22, -0.335], w: 0.042, h: 0.036 },
      { at: [0, 0.125, -0.35], w: 0.005 },
    ], 32);
    const tg = sweep(core, { sides: 40, ends: ["open", 0.004] });
    const tp = tg.getAttribute("position") as BufferAttribute;
    for (let j = 1; j < 32; j++) {
      const c = core[j]!.at;
      for (let i = 0; i < 40; i++) {
        const idx = j * 40 + i;
        const f = i % 2 ? 0.85 : 1.13;
        tp.setX(idx, c[0] + (tp.getX(idx) - c[0]) * f);
        tp.setZ(idx, c[2] + (tp.getZ(idx) - c[2]) * f);
        if (j >= 26) tp.setY(idx, tp.getY(idx) - (i % 2 ? 0 : 0.022));
      }
    }
    tg.computeVertexNormals();
    k.add(tg, (x, y) => tone(MANE_DARK, MANE_LIGHT, (y - 0.12) * 1.4 + Math.sin(x * 110) * 0.25));
    // Outer and mid flowing locks curving down the sides of the tail.
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.022, 0.405, -0.295], w: 0.015 },
        { at: [s * 0.046, 0.31, -0.335], w: 0.018, h: 0.014 },
        { at: [s * 0.034, 0.19, -0.348], w: 0.011, h: 0.009 },
        { at: [s * 0.016, 0.132, -0.356], w: 0.002 },
      ], 20), { sides: 18, ends: ["open", 0.002] }), (_x, y) => tone(MANE, MANE_LIGHT, (y - 0.13) * 2));
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.39, -0.305], w: 0.011 },
        { at: [s * 0.028, 0.28, -0.352], w: 0.012, h: 0.009 },
        { at: [s * 0.012, 0.15, -0.358], w: 0.003 },
      ], 16), { sides: 14, ends: ["open", 0.0015] }), (_x, y) => tone(MANE_DARK, MANE_LIGHT, (y - 0.14) * 2.2));
    });
  }));

  // Studded leather breast-collar with central gold medallion and side rings.
  const turns = Array.from({ length: 25 }, (_, i) => -1.65 + (3.3 * i) / 24);
  const strapAt = (a: number, dy: number): V3 => [Math.sin(a) * 0.108, 0.35 + dy + Math.abs(a) * 0.02, 0.12 + Math.cos(a) * 0.126];
  k.add(sheet([-0.015, -0.008, 0, 0.008, 0.015].map((dy) => turns.map((a) => strapAt(a, dy))), 0.004), (_x, y) => (Math.abs(y - 0.35) > 0.01 ? DARK_LEATHER : LEATHER));
  k.add(lathe([[0.022, -0.005], [0.024, 0], [0.022, 0.005]], 32, { ends: [0, 0] }), GOLD, { y: 0.35, z: 0.248, rx: Math.PI / 2, shine: 0.78 });
  k.add(lathe([[0.015, -0.003], [0.017, 0], [0.015, 0.003]], 24, { ends: [0, 0] }), shade(GOLD, 1.15), { y: 0.35, z: 0.252, rx: Math.PI / 2, shine: 0.85 });
  k.add(shape.gem(0.011), shade(banner, 1.25), { y: 0.35, z: 0.254, shine: 0.7 });
  for (const a of [-1.4, -1.1, -0.8, -0.5, -0.25, 0.25, 0.5, 0.8, 1.1, 1.4]) {
    const p = strapAt(a, 0);
    k.add(new SphereGeometry(0.0055, 14, 10), GOLD, { x: p[0] * 1.03, y: p[1], z: p[2] + 0.004, shine: 0.75 });
  }

  // Crisp draped saddle blanket in owner's banner colour with woven gold border and cream fringe.
  const across = [
    -1, -0.97, -0.94, -0.91, -0.88, -0.83, -0.78, -0.65, -0.52, -0.39, -0.26, -0.13,
    0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.83, 0.88, 0.91, 0.94, 0.97, 1,
  ];
  const blanketAt = (z: number, a: number, wide: number): V3 => {
    const t = Math.abs(a);
    const wave = Math.sin(z * 48) * 0.004;
    if (t > 0.78) {
      const f = (t - 0.78) / 0.22;
      return [Math.sign(a) * (wide + wave + f * 0.006), 0.365 - f * 0.105, z];
    }
    const ang = (a / 0.78) * (Math.PI / 2);
    return [Math.sin(ang) * wide, 0.365 + Math.cos(ang) * 0.128, z];
  };
  const zKey: readonly [number, number][] = [[-0.195, 0.123], [-0.165, 0.125], [-0.12, 0.127], [-0.06, 0.122], [-0.005, 0.12], [0.032, 0.119]];
  const zRows: [number, number][] = [];
  for (let i = 0; i < zKey.length - 1; i++) {
    const [z0, w0] = zKey[i]!;
    const [z1, w1] = zKey[i + 1]!;
    const subs = 3;
    for (let s = 0; s < subs; s++) {
      const t = s / subs;
      zRows.push([z0 + (z1 - z0) * t, w0 + (w1 - w0) * t]);
    }
  }
  zRows.push([...zKey[zKey.length - 1]!]);
  const rows = zRows.map(([z, w]) => [...across].reverse().map((a) => blanketAt(z, a, w)));
  k.add(sheet(rows, 0.004), byCell(across.length - 1, (row, col) => {
    const isSideFringe = col <= 1 || col >= across.length - 3;
    const isSideGold = (col >= 2 && col <= 3) || (col >= across.length - 5 && col <= across.length - 4);
    const isEndGold = row <= 1 || row >= zRows.length - 3;
    if (isSideFringe) return 0xf0dfb4;
    if (isSideGold || isEndGold) return shade(GOLD, 0.95);
    return shade(banner, (Math.floor(row / 2) % 2) ? 1.04 : 0.96);
  }));
  // Subtle scalloped gold studs along the blanket corners.
  for (const [z, s] of [[-0.17, 1], [-0.17, -1], [0.015, 1], [0.015, -1]] as const) {
    const p = blanketAt(z, s * 0.88, 0.123);
    k.add(new SphereGeometry(0.0065, 14, 10), GOLD, { x: p[0] + s * 0.004, y: p[1], z: p[2], shine: 0.75 });
  }
  // Leather girth strap wrapping around the barrel to hold the blanket.
  k.add(sweep(Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    return { at: [Math.sin(a) * 0.112, 0.364 + Math.cos(a) * 0.105, -0.02] as V3, w: 0.011, h: 0.004 };
  }), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), DARK_LEATHER);
  both((s) => k.add(shape.box(0.006, 0.022, 0.024), GOLD, { x: s * 0.113, y: 0.31, z: -0.02, shine: 0.75 }));
}

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // Sculpted goat-man skull + cheek planes + strong neck.
    const cranium = smooth([
      { at: [0, -0.066, -0.004], w: 0.037, h: 0.037 },
      { at: [0, -0.03, 0], w: 0.056, h: 0.057 },
      { at: [0, 0.018, 0], w: 0.063, h: 0.064 },
      { at: [0, 0.056, -0.003], w: 0.048, h: 0.051 },
    ], 28);
    k.add(sweep(cranium, { sides: 44, ends: [0.005, 0.012] }), (_x, y) => tone(HIDE_DARK, HIDE, (y + 0.06) * 8));
    k.add(sweep(smooth([
      { at: [0, -0.125, -0.012], w: 0.046, h: 0.044 },
      { at: [0, -0.05, -0.004], w: 0.042, h: 0.04 },
    ], 14), { sides: 32, ends: ["open", "open"] }), shade(HIDE, 0.88));

    // Sculpted goat muzzle with brow bridge, flared nostrils and parted mouth.
    const muzzle = smooth([
      { at: [0, -0.01, 0.032], w: 0.046, h: 0.044 },
      { at: [0, -0.026, 0.075], w: 0.034, h: 0.033 },
      { at: [0, -0.042, 0.116], w: 0.028, h: 0.026 },
      { at: [0, -0.048, 0.128], w: 0.022, h: 0.02 },
    ], 28);
    k.add(sweep(muzzle, { sides: 40, ends: ["open", 0.007], square: 2.3 }), (_x, y, z) => {
      if (z > 0.095) return tone(HIDE, MUZZLE, Math.min(1, (z - 0.095) / 0.028));
      if (y < -0.05) return MUZZLE;
      return HIDE;
    });
    // Dark snout tip and sculpted nostrils.
    k.add(sweep(smooth([
      { at: [0, -0.026, 0.122], w: 0.018, h: 0.008 },
      { at: [0, -0.038, 0.132], w: 0.015, h: 0.007 },
    ], 8), { sides: 24, ends: [0.003, 0.003] }), 0x3a2620);
    both((s) => k.add(new SphereGeometry(0.0045, 14, 10), 0x241612, { x: s * 0.011, y: -0.034, z: 0.131, s: [0.7, 1.1, 0.6] }));

    // Lower jaw & multi-layered combed goat beard.
    k.add(sweep(smooth([
      { at: [0, -0.056, 0.052], w: 0.024, h: 0.013 },
      { at: [0, -0.058, 0.108], w: 0.019, h: 0.011 },
    ], 10), { sides: 24, ends: ["open", 0.004] }), shade(MUZZLE, 0.92));
    const beard = sweep(smooth([
      { at: [0, -0.06, 0.09], w: 0.024, h: 0.017 },
      { at: [0, -0.092, 0.096], w: 0.018, h: 0.015 },
      { at: [0, -0.136, 0.098], w: 0.003, h: 0.003 },
    ], 22), { sides: 32, ends: [0.004, 0.002] });
    const bg = beard.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < bg.count; i++) if (i % 32 % 2) bg.setX(i, bg.getX(i) * 0.78);
    beard.computeVertexNormals();
    k.add(beard, (_x, y) => (y < -0.105 ? MANE_LIGHT : MANE));
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.015, -0.064, 0.088], w: 0.008, h: 0.007 },
        { at: [s * 0.013, -0.108, 0.094], w: 0.005, h: 0.005 },
        { at: [s * 0.006, -0.13, 0.097], w: 0.0015 },
      ], 12), { sides: 14, ends: ["open", 0.001] }), (_x, y) => (y < -0.1 ? MANE_LIGHT : MANE_DARK));
    });

    both((s) => {
      // Sculpted eye socket, amber goat eye with horizontal slit pupil, upper eyelid and brow ridge.
      k.add(new SphereGeometry(0.016, 22, 16), HIDE_DARK, { x: s * 0.038, y: 0.004, z: 0.049, s: [0.85, 1.1, 0.6] });
      k.add(new SphereGeometry(0.014, 24, 18), 0xf6b93b, { x: s * 0.041, y: 0.004, z: 0.053, s: [0.85, 1.15, 0.65], glow: true });
      k.add(shape.box(0.007, 0.017, 0.01), 0x1f1613, { x: s * 0.046, y: 0.003, z: 0.06, ry: s * 0.45 });
      k.add(sweep(smooth([
        { at: [s * 0.018, 0.019, 0.058], w: 0.0075, h: 0.006 },
        { at: [s * 0.044, 0.022, 0.05], w: 0.0085, h: 0.007 },
        { at: [s * 0.058, 0.008, 0.036], w: 0.006, h: 0.005 },
      ], 12), { sides: 18, ends: ["open", "open"], side: [0, 1, 0] }), HIDE_DARK);

      // Sculpted drooping goat ears with inner ear hollow.
      k.add(sweep(smooth([
        { at: [s * 0.05, 0.008, -0.012], w: 0.022, h: 0.009 },
        { at: [s * 0.098, 0.002, -0.022], w: 0.019, h: 0.007 },
        { at: [s * 0.142, -0.028, -0.026], w: 0.002, h: 0.002 },
      ], 20), { sides: 28, ends: ["open", 0.001], side: [0, 1, 0] }), (_x, y, z) => (z > -0.017 && y < 0.006 ? MUZZLE : HIDE_DARK));

      // Smoothly curved, finely ribbed keratin goat horns with dark tips.
      const hornBase = smooth([
        { at: [s * 0.032, 0.04, 0.016], w: 0.029 },
        { at: [s * 0.062, 0.098, 0.004], w: 0.025 },
        { at: [s * 0.108, 0.146, -0.026], w: 0.0185 },
        { at: [s * 0.148, 0.182, -0.078], w: 0.002 },
      ], 64);
      const hornRings = hornBase.map((r, idx): Ring => {
        const wave = idx > 3 && idx < 56 ? 1 + Math.sin(idx * 0.95) * 0.065 : 1;
        return { ...r, w: r.w * wave, h: r.w * 0.88 * wave };
      });
      k.add(sweep(hornRings, { sides: 32, ends: ["open", "open"] }), (_x, y) => {
        if (y > 0.16) return 0x625444;
        const band = Math.floor(y * 92) % 2;
        return band ? HORN : HORN_RING;
      }, { shine: 0.35, crisp: true });
    });
  });
}

function buildTorso(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit, lean = 0 } = M;
  // Seamless transition from horse withers to muscular beastborn torso.
  const torsoRings = smooth([
    { at: [0, waist.y - 0.13, -0.03], w: waist.w * 1.14, h: waist.h * 1.62 },
    { at: [0, waist.y - 0.065, -0.01], w: waist.w * 1.11, h: waist.h * 1.38 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y - 0.025, 0.002 + lean * 0.6], w: chest.w * 0.98, h: chest.h * 0.96 },
    { at: [0, chest.y + 0.008, 0.004 + lean], w: chest.w * 1.02, h: chest.h * 1.02 },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.88 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.045 * unit, h: 0.042 * unit },
  ], 44);
  k.add(sweep(torsoRings, { sides: 52, ends: ["open", "open"], square: 2.3 }), (_x, y, z, n) => {
    if (y < waist.y - 0.042) return tone(COAT, COAT_LIGHT, Math.max(0, n.z * 0.4));
    if (y < waist.y - 0.025) return tone(COAT, HIDE, (y - (waist.y - 0.042)) / 0.017);
    return tone(HIDE, HIDE_LIGHT, Math.max(0, n.z * 0.45 + (z > 0.03 ? 0.15 : 0)));
  });

  // Pectorals and abdominal muscle packs.
  both((s) => {
    k.add(new SphereGeometry(0.048, 24, 18), HIDE_LIGHT, { x: s * chest.w * 0.43, y: chest.y + 0.01, z: chest.h * 0.78 + lean, s: [1.05, 0.72, 0.38] });
    for (const [py, w] of [[waist.y + 0.02, 0.024], [waist.y + 0.048, 0.026], [waist.y + 0.072, 0.024]] as const) {
      k.add(new SphereGeometry(w, 18, 14), HIDE_LIGHT, { x: s * 0.022, y: py, z: waist.h * 0.95 + lean * 0.4, s: [1.0, 0.75, 0.4] });
    }
  });

  // Leather waist belt with open-frame gold buckle and studs.
  const beltS: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[0.99, -0.014], [1.06, -0.011], [1.06, 0.011], [0.99, 0.014]], 52, { square: 2.3, ends: ["open", "open"] }), LEATHER, { y: waist.y, s: beltS });
  const frontZ = waist.h * 1.12;
  for (const [w, h, x, y] of [[0.034, 0.0055, 0, 0.014], [0.034, 0.0055, 0, -0.014], [0.0055, 0.028, 0.015, 0], [0.0055, 0.028, -0.015, 0]] as const) {
    k.add(shape.box(w, h, 0.007), GOLD, { x, y: waist.y + y, z: frontZ, shine: 0.75 });
  }
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    if (Math.cos(a) > 0.85 && Math.abs(Math.sin(a)) < 0.35) continue;
    k.add(new SphereGeometry(0.0042, 12, 8), GOLD, { x: Math.sin(a) * beltS[0] * 1.05, y: waist.y, z: Math.cos(a) * beltS[2] * 1.05, shine: 0.75 });
  }

  // Smooth combed beastborn fur mantle over shoulders + layered fur locks around chest & spine.
  const mantleBase = smooth([
    { at: [0, shoulder.y - 0.024 * unit, lean], w: chest.w * 1.2, h: chest.h * 1.28 },
    { at: [0, shoulder.y + 0.016 * unit, lean], w: chest.w * 1.08, h: chest.h * 1.16 },
    { at: [0, shoulder.y + 0.068 * unit, lean * 1.4], w: 0.048 * unit, h: 0.046 * unit },
  ], 18);
  const mantleG = sweep(mantleBase, { sides: 56, ends: ["open", "open"] });
  const mp = mantleG.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < 18; j++) {
    for (let i = 0; i < 56; i++) {
      const idx = j * 56 + i;
      const furrow = i % 2 ? 0.94 : 1.03;
      const lift = j === 0 && i % 2 ? 0.009 : 0;
      mp.setXYZ(idx, mp.getX(idx) * furrow, mp.getY(idx) + lift, mp.getZ(idx) * furrow);
    }
  }
  mantleG.computeVertexNormals();
  k.add(mantleG, (x, y) => {
    const furrow = Math.sin(Math.atan2(x, y) * 12) * 0.1;
    return y < shoulder.y - 0.008 ? shade(MANE_DARK, 1 + furrow) : shade(MANE, 1 + furrow);
  });

  // Layered fur locks over the shoulders, upper chest and down the spine.
  const collarRows = [
    { t: 0.88, from: 0.15, to: Math.PI * 2 - 0.15, n: 26 },
    { t: 0.72, from: Math.PI * 1.15, to: Math.PI * 1.85, n: 10 },
    { t: 0.56, from: Math.PI * 1.2, to: Math.PI * 1.8, n: 8 },
    { t: 0.4, from: Math.PI * 1.28, to: Math.PI * 1.72, n: 6 },
  ];
  pelt(k, torsoRings, collarRows, (t, turn) => ({
    long: t > 0.82 ? 0.048 : 0.068,
    w: t > 0.82 ? 0.015 : 0.019,
    flow: [Math.cos(turn) * 0.2, -1, Math.sin(turn) * 0.15 - 0.15],
    lift: 0.22,
    colour: MANE,
    tip: MANE_LIGHT,
    flat: true,
  }));

  // Stitched leather baldric across chest with brass buckle.
  const band = (dy: number): V3[] => [
    [-chest.w * 0.76, shoulder.y + 0.02 + dy, 0],
    ...Array.from({ length: 16 }, (_, i): V3 => {
      const x = -0.6 + (1.46 * i) / 15;
      const y = shoulder.y - 0.006 + ((waist.y + 0.006 - shoulder.y) * (i + 1.2)) / 16.2;
      const t = Math.min(1, (y - waist.y) / (chest.y - waist.y));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      return [x * w * 1.07, y + dy, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.14 + 0.002 + lean * (t - 1)];
    }),
  ];
  k.add(sheet([band(0.013), band(0.006), band(-0.006), band(-0.013)], 0.003), (_x, y) => (Math.abs(y) > 0.001 ? LEATHER : DARK_LEATHER));
  k.add(shape.box(0.022, 0.028, 0.006), GOLD, { x: -chest.w * 0.22, y: chest.y + 0.008, z: chest.h * 1.12 + lean, rz: -0.5, shine: 0.7 });

  // Detailed quiver over the right shoulder with 5 arrows (crimson & cream fletchings matching ordinary centaurs).
  k.group({ x: -chest.w * 0.3, y: chest.y + 0.01, z: -chest.h - 0.03, rz: 0.42, rx: -0.08, s: unit }, () => {
    k.add(lathe([[0.025, -0.1], [0.031, -0.03], [0.035, 0.04], [0.037, 0.072]], 36, { ends: [0.004, "open"] }), LEATHER);
    k.add(lathe([[0.04, 0.054], [0.041, 0.074]], 36, { ends: ["open", 0] }), DARK_LEATHER);
    k.add(lathe([[0.034, -0.02], [0.034, -0.008]], 36, { ends: ["open", "open"] }), GOLD, { shine: 0.6 });
    for (const [x, z, h, red] of [
      [-0.017, 0.008, 0.008, true],
      [0.016, 0.012, 0.002, false],
      [0.003, -0.016, 0.014, true],
      [-0.006, -0.006, 0.02, false],
      [0.012, -0.008, 0.006, true],
    ] as const) {
      k.add(sweep([{ at: [x, 0.068, z], w: 0.0042 }, { at: [x, 0.114 + h, z], w: 0.0042 }], { sides: 12, ends: ["open", "open"] }), WOOD);
      const fletch = red ? 0xc8402f : CREAM;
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
    k.add(new SphereGeometry(0.84, 20, 14), shade(HIDE, 0.88), { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const rings = Array.from({ length: 10 }, (_, idx): Ring => {
        const t = idx / 9;
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(rings, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(HIDE, 0.94));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.85, 0.24));
    finger(0.55, -0.35, -2.05, 0.9, 0.24, 0.14);
  });
}

function buildBow(k: Kit): void {
  const [tip, back, nock] = [0.215, -0.075, -0.118];
  k.group({ rz: 0.14 }, () => {
    const limbAt = (t: number): V3 => [0, t * tip, 0.012 - 0.09 * t * t + (Math.abs(t) > 0.9 ? 0.014 : 0)];
    const bowRings = smooth([-1, -0.82, -0.58, -0.3, 0, 0.3, 0.58, 0.82, 1].map((t) => ({
      at: limbAt(t),
      w: 0.0155 - Math.abs(t) * 0.0065,
      h: 0.0135 - Math.abs(t) * 0.0055,
    })), 42);
    k.add(sweep(bowRings, { sides: 24, ends: [0.008, 0.008] }), (_x, y, z) => {
      if (Math.abs(y) > tip * 0.88) return HORN;
      return z < -0.01 ? shade(WOOD, 0.82) : WOOD;
    }, { crisp: true });
    k.add(lathe([[0.0185, -0.032], [0.02, 0], [0.0185, 0.032]], 28), DARK_LEATHER, { z: 0.012 });
    for (const y of [-0.032, 0.032]) k.add(lathe([[0.021, y - 0.004], [0.021, y + 0.004]], 28), GOLD, { z: 0.012, shine: 0.7 });

    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip, back], w: 0.0036 }], { sides: 10, ends: ["open", "open"] }), 0xf4eedd)));
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 16 }), CREAM);
        k.add(plate([[0, 0.042], [0.017, -0.016], [0, -0.004], [-0.017, -0.016]], 0.006, 0.002), STEEL, { y: 0.004, z: 0.104, rx: Math.PI / 2, shine: 0.85 });
        for (let v = 0; v < 3; v++) {
          k.group({ z: nock + 0.03, rz: (v * Math.PI * 2) / 3 }, () => {
            k.add(plate([[0.003, -0.018], [0.016, -0.014], [0.014, 0.016], [0.003, 0.022]], 0.0025), 0xc8402f, { rx: Math.PI / 2 });
          });
        }
      });
    });
  });
}

function buildCentaur(k: Kit, banner: number): void {
  buildHorseBody(k, banner);

  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, BOWMEN.stance.handR), L: target(1, BOWMEN.stance.handL) };
  const hintR = turned(BOWMEN.stance.elbowR, -TWIST);
  const hintL = turned(BOWMEN.stance.elbowL, -TWIST);

  k.group({ y: SEAT.y - M.hip.y, z: SEAT.z }, () => {
    k.part("rider", [0, M.hip.y, 0], () => {
      k.part("chest", [0, M.waist.y, 0], () => {
        k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTorso(k, banner)));
        k.group({ ry: TWIST }, () => {
          k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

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
                  const armRings = smooth([
                    up(-0.14, 0.033),
                    up(0.22, 0.041),
                    up(0.6, 0.036),
                    up(0.88, 0.031),
                    down(0.2, 0.033),
                    down(0.55, 0.029),
                    down(0.86, 0.024),
                  ], 36);
                  k.add(sweep(armRings, { sides: 36, ends: ["open", "open"] }), (_x, _y, _z, n) => tone(HIDE, HIDE_LIGHT, Math.max(0, n.y * 0.4 + n.z * 0.25)));
                  // Leather bow-arm bracer with straps and brass studs on the left forearm.
                  if (bracer) {
                    const bracerRings = smooth([
                      down(0.32, 0.035),
                      down(0.55, 0.0325),
                      down(0.82, 0.028),
                    ], 18);
                    k.add(sweep(bracerRings, { sides: 36, ends: ["open", "open"] }), (_x, y) => (y < mid[1] - 0.05 ? DARK_LEATHER : LEATHER), { crisp: true });
                    for (const t of [0.38, 0.58, 0.78]) {
                      k.add(sweep([down(t - 0.03, 0.0365), down(t + 0.03, 0.0365)], { sides: 28, ends: ["open", "open"] }), DARK_LEATHER);
                      const p = down(t, 0.035).at;
                      k.add(new SphereGeometry(0.0048, 12, 8), GOLD, { x: p[0], y: p[1] + 0.026, z: p[2], shine: 0.75 });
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
            k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: M.unit }, () => buildBow(k));
          });
        });
      });
    });
  });
}

export const centaurs: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildCentaur(k, banner),
};
