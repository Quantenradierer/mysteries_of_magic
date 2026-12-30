// High-detail Starwardens (docs/art/high-detail.md): sculpted silver-barded white warhorse with chanfron, leaf scales,
// fluted flowing mane/tail and pleated caparison; tall starwarden in fluted silver plate, winged helm, flowing cape
// and pennoned war lance.
import { BufferGeometry, SphereGeometry, Vector3 } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, rosy } from "../body";
import type { Finished } from "../finished";
import { HIGH_ELVES } from "../high-elves";
import { SADDLE } from "../horse";
import { tone } from "../pelt";
import { CAVALRY, onHead } from "../sets";
import { both, DARK_LEATHER, type EquipmentSet, GOLD, LEATHER, MAIL, type Race, shade, soldier, STEEL } from "../soldier";
import { feather } from "../special-wings";

const ORDINARY = finished("starwardens")!;
const TAU = Math.PI * 2;
const SILVER = 0xd3deea;
const SILVER_LIGHT = 0xe9f1f9;
const SILVER_DARK = 0xb0bfcf;
const COAT = 0xf6f4ef;
const COAT_SHADE = 0xddd9cf;
const MANE = 0xf3dfa4;
const MANE_DARK = 0xcfb46c;
const SKIN = 0xf3d3b2;
const HAIR = 0xe9c868;
const TRIM_WHITE = 0xeef3f8;

const links = (colour: number, cell = 0.0055, round = 26): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.85 : 1.08);

const softProfile = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

/** Flowing wavy mane along the neck crest, parted cleanly above the silver neck scales. */
function wavyMane(k: Kit, side: 1 | -1, crest: readonly V3[]): void {
  const n = 13;
  const along = Array.from({ length: n }, (_, i): V3 => {
    const t = (i / (n - 1)) * (crest.length - 1);
    const j = Math.min(crest.length - 2, Math.floor(t));
    return mix(crest[j]!, crest[j + 1]!, t - j);
  });
  const drop = (i: number): number => 0.058 + Math.sin(((i + 0.5) / n) * Math.PI) * 0.016 + (i % 2 ? 0.004 : 0.028);
  const top = along.map(([, y, z]): V3 => [side * -0.004, y + 0.018, z - 0.004]);
  const mid1 = along.map(([, y, z], i): V3 => [side * (0.031 - (i % 2 ? 0.005 : 0)), y + 0.012, z + 0.004]);
  const mid2 = along.map(([, y, z], i): V3 => [side * (0.052 - (i / (n - 1)) * 0.012 - (i % 2 ? 0.008 : 0)), y - drop(i) * 0.45, z + 0.01 + Math.sin(i * 1.1) * 0.003]);
  const ends = along.map(([, y, z], i): V3 => [side * (0.062 - (i / (n - 1)) * 0.016 - (i % 2 ? 0.01 : 0)), y - drop(i), z + 0.016 + drop(i) * 0.2]);
  const rows = side > 0 ? [top, mid1, mid2, ends] : [ends, mid2, mid1, top];
  const dark = new Set(rows.flatMap((r) => r.filter((_, i) => i % 2)).map((p) => p.map(Math.fround).join()));
  k.add(sheet(rows, 0.003), (x, y, z) => (dark.has([x, y, z].join()) ? MANE_DARK : tone(MANE, 0xfbf0cc, 0.28)));
}

/** Overlapping fluted silver scale-leaves on the horse's neck and chest. */
function silverLeaf(k: Kit, from: V3, way: V3, long: number, w: number, face: V3, bend = -0.01): void {
  const d = new Vector3(...way).normalize();
  const s = new Vector3().crossVectors(d, new Vector3(...face)).normalize();
  const u = new Vector3().crossVectors(s, d);
  const rows = ([[0, 0.58], [0.35, 1.0], [0.72, 0.86], [1, 0.08]] as const).map(([t, wide]) => {
    const c = new Vector3(...from).addScaledVector(d, long * t).addScaledVector(u, bend * t * t);
    return [
      c.clone().addScaledVector(s, -w * wide).toArray() as V3,
      c.clone().addScaledVector(u, w * 0.22 * (1 - t * 0.5)).toArray() as V3,
      c.clone().addScaledVector(s, w * wide).toArray() as V3,
    ];
  });
  k.add(sheet(rows, 0.005), (x, y, z) => {
    const dist = Math.hypot(x - from[0], y - from[1], z - from[2]);
    return dist > long * 0.82 ? GOLD : SILVER_LIGHT;
  }, { shine: 0.78, crisp: true });
}

function horseLeg(k: Kit, side: 1 | -1, z: number, front: boolean, step: number): void {
  const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
  const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
  const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
  const g = 0.9;
  const names = front
    ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
    : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    const upper = smooth([
      { at: top, w: 0.035 * g, h: (front ? 0.052 : 0.068) * g },
      { at: [knee[0] * 0.94, 0.275, (z * 1.55 + knee[2] * 0.45) / 2], w: 0.037 * g, h: (front ? 0.046 : 0.056) * g },
      { at: [knee[0], 0.22, (z * 1.1 + knee[2] * 0.9) / 2], w: 0.029 * g, h: (front ? 0.034 : 0.04) * g },
      { at: knee, w: 0.0235 * g, h: 0.0255 * g },
    ], 9);
    k.add(sweep(upper, { sides: 14, ends: ["open", 0.01] }), (_x, y) => tone(COAT_SHADE, COAT, Math.min(1, Math.max(0, (y - 0.18) * 5))));
    k.add(new SphereGeometry(0.024 * g, 9, 6), COAT_SHADE, { x: knee[0], y: knee[1], z: knee[2], s: [0.95, 1.1, 1.05] });
    k.part(names[1], knee, () => {
      const lower = smooth([
        { at: knee, w: 0.023 * g, h: 0.0245 * g },
        { at: [fetlock[0], 0.115, (knee[2] * 0.6 + fetlock[2] * 0.4)], w: 0.0175 * g, h: 0.0195 * g },
        { at: [fetlock[0], 0.072, (knee[2] * 0.2 + fetlock[2] * 0.8)], w: 0.017 * g, h: 0.0185 * g },
        { at: fetlock, w: 0.022 * g, h: 0.024 * g },
      ], 8);
      k.add(sweep(lower, { sides: 12, ends: ["open", "open"] }), (_x, y) => (y < 0.095 ? 0xf6f3ec : COAT));
      k.add(shape.cone(0.013, 0.035, 5), MANE, { x: fetlock[0], y: 0.042, z: fetlock[2] - 0.014, rx: -2.4 });
      k.add(lathe(softProfile([[0.032, 0], [0.0295, 0.008], [0.027, 0.024], [0.023, 0.046]], 5), 14, { ends: [0, "open"] }), (_x, y) => (y < 0.007 ? SILVER : y < 0.016 ? 0x2d241f : 0x453932), { x: fetlock[0], z: fetlock[2] + 0.008, shine: 0.35, crisp: true });
    });
  });
}

function buildHorse(k: Kit, banner: number): void {
  const g = 0.9;
  const trunk = ([
    { at: [0, 0.372, -0.238], w: 0.048, h: 0.05 },
    { at: [0, 0.374, -0.19], w: 0.094, h: 0.094 },
    { at: [0, 0.368, -0.1], w: 0.096, h: 0.092 },
    { at: [0, 0.356, 0.02], w: 0.094, h: 0.088 },
    { at: [0, 0.364, 0.13], w: 0.092, h: 0.104 },
    { at: [0, 0.382, 0.196], w: 0.068, h: 0.082 },
  ] as { at: V3; w: number; h: number }[]).map((r): Ring => ({ ...r, w: r.w * g, h: r.h * (1 + (g - 1) * 0.5) }));
  k.add(sweep(smooth(trunk, 12), { sides: 18, ends: [0.02, 0.034] }), (_x, y, _z, n) => {
    const belly = y < 0.305 ? 0.65 : 0;
    const flank = Math.max(0, -n.y) * 0.35;
    return tone(COAT, COAT_SHADE, Math.min(1, belly + flank));
  });

  horseLeg(k, 1, 0.135, true, 0.028);
  horseLeg(k, -1, 0.135, true, -0.02);
  horseLeg(k, 1, -0.165, false, -0.03);
  horseLeg(k, -1, -0.165, false, 0.016);

  k.part("neck", [0, 0.4, 0.16], () => {
    const crest: V3[] = [[0, 0.448, 0.085], [0, 0.535, 0.14], [0, 0.625, 0.205], [0, 0.685, 0.262]];
    k.soft((_x, y) => (y - 0.36) / 0.12, () => {
      k.add(sweep(smooth([
        { at: [0, 0.385, 0.145], w: 0.07 * g, h: 0.098 },
        { at: [0, 0.48, 0.205], w: 0.05 * g, h: 0.076 },
        { at: [0, 0.57, 0.25], w: 0.04 * g, h: 0.058 },
        { at: [0, 0.635, 0.285], w: 0.037 * g, h: 0.048 },
      ], 10), { sides: 14, ends: ["open", "open"] }), (_x, _y, _z, n) => tone(COAT, COAT_SHADE, Math.max(0, -n.y * 0.4)));
      wavyMane(k, 1, crest);
    });

    k.part("head", [0, 0.655, 0.285], () => {
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        k.add(sweep(smooth([
          { at: [0, 0.018, -0.035], w: 0.034, h: 0.04 },
          { at: [0, 0.008, 0.02], w: 0.045, h: 0.052 },
          { at: [0, 0.008, 0.085], w: 0.032, h: 0.036 },
          { at: [0, 0.002, 0.142], w: 0.029, h: 0.031 },
        ], 10), { sides: 16, ends: ["open", 0.016] }), (_x, _y, z) => (z > 0.128 ? 0x9c8b80 : COAT));

        k.add(sweep([
          { at: [0, -0.024, -0.01], w: 0.028, h: 0.018 },
          { at: [0, -0.02, 0.05], w: 0.024, h: 0.014 },
          { at: [0, -0.016, 0.12], w: 0.018, h: 0.01 },
        ], { sides: 8, ends: [0.006, 0.008] }), COAT_SHADE);

        both((s) => {
          k.add(shape.gem(0.0055), 0x2c201d, { x: s * 0.019, y: 0.008, z: 0.148, s: [0.7, 1.1, 0.7] });
          k.add(new SphereGeometry(0.0135, 9, 6), 0x1a1310, { x: s * 0.041, y: 0.024, z: 0.028, s: [0.5, 1, 1.2], shine: 0.6 });
          k.add(shape.gem(0.004), 0xffffff, { x: s * 0.043, y: 0.028, z: 0.034 });
          k.add(sweep([
            { at: [s * 0.022, 0.044, -0.024], w: 0.015, h: 0.008 },
            { at: [s * 0.026, 0.072, -0.028], w: 0.012, h: 0.006 },
            { at: [s * 0.028, 0.098, -0.036], w: 0.002, h: 0.002 },
          ], { sides: 7, ends: ["open", 0.002], side: [1, 0, 0] }), (_x, _y, z) => (z > -0.024 ? 0xf2dcd0 : COAT));
        });

        // Silver chanfron with median ridge, gold trim and brow gem crest.
        const chanRow = (z: number, w: number, y: number): V3[] => [
          [-w, y - 0.024, z],
          [-w * 0.45, y - 0.006, z],
          [0, y + 0.003, z],
          [w * 0.45, y - 0.006, z],
          [w, y - 0.024, z],
        ];
        k.add(sheet([
          chanRow(-0.028, 0.035, 0.063),
          chanRow(0.005, 0.043, 0.068),
          chanRow(0.042, 0.044, 0.067),
          chanRow(0.082, 0.033, 0.056),
          chanRow(0.118, 0.024, 0.046),
        ].reverse(), 0.004), (x, _y, z) => (Math.abs(x) < 0.005 || z > 0.108 ? GOLD : SILVER), { shine: 0.85, crisp: true });
        k.add(plate([[0, -0.046], [0.022, 0], [0, 0.032], [-0.022, 0]], 0.008, 0.002), GOLD, { y: 0.072, z: 0.034, rx: -1.45, shine: 0.85 });
        k.add(shape.gem(0.007), shade(banner, 1.3), { y: 0.075, z: 0.034, s: [0.8, 0.6, 1.2], shine: 0.9 });

        // Leather & gold bridle straps and bit rings.
        k.add(lathe([[1, -0.006], [1, 0.006]], 14, { ends: ["open", "open"] }), DARK_LEATHER, { z: 0.095, y: 0.006, rx: Math.PI / 2, s: [0.034, 1, 0.039] });
        k.add(lathe([[1, -0.006], [1, 0.006]], 14, { ends: ["open", "open"] }), DARK_LEATHER, { z: -0.005, y: 0.014, rx: Math.PI / 2 + 0.15, s: [0.046, 1, 0.052] });
        both((s) => k.add(shape.ring(0.009, 0.0024), GOLD, { x: s * 0.034, y: -0.008, z: 0.112, ry: Math.PI / 2, shine: 0.85 }));

        // Overlapping silver leaf-scales placed neatly along the lower/front neck sides (clear of the mane).
        k.soft(() => 0, () => k.group({ rx: -0.72 }, () => k.group({ y: -0.655, z: -0.29 }, () => both((s) => {
          for (const [y, z] of [[0.585, 0.294], [0.53, 0.268], [0.475, 0.242]] as const) {
            silverLeaf(k, [s * 0.037, y + 0.025, z + 0.018], [s * 0.34, -1, -0.08], 0.095, 0.028, [s, 0.3, 0.35]);
          }
        }))));

        k.add(sweep([
          { at: [0, 0.052, 0.002], w: 0.018, h: 0.014 },
          { at: [0.004, 0.066, 0.036], w: 0.014, h: 0.01 },
          { at: [0.006, 0.06, 0.072], w: 0.003, h: 0.003 },
        ], { sides: 7, ends: ["open", 0.002] }), MANE);
      });
    });
  });

  k.part("tail", [0, 0.42, -0.24], () => k.soft((_x, y) => (0.44 - y) / 0.1, () => {
    const tailRings = smooth([
      { at: [0, 0.432, -0.222], w: 0.016, h: 0.016 },
      { at: [0, 0.412, -0.278], w: 0.032, h: 0.028 },
      { at: [0, 0.31, -0.315], w: 0.046, h: 0.038 },
      { at: [0, 0.195, -0.306], w: 0.034, h: 0.028 },
      { at: [0, 0.115, -0.298], w: 0.006, h: 0.006 },
    ], 12);
    const tailGeo: BufferGeometry = sweep(tailRings, { sides: 16, ends: ["open", 0.004] });
    const tp = tailGeo.getAttribute("position");
    for (let i = 0; i < tailRings.length; i++) {
      const { at: [cx, , cz] } = tailRings[i]!;
      for (let j = 0; j < 16; j++) {
        const idx = i * 16 + j;
        const f = j % 2 ? 0.84 : 1.08;
        tp.setX(idx, cx + (tp.getX(idx) - cx) * f);
        tp.setZ(idx, cz + (tp.getZ(idx) - cz) * f);
      }
    }
    tailGeo.computeVertexNormals();
    k.add(tailGeo, (x, y) => (Math.sin(x * 110 + y * 25) > 0.15 ? MANE_DARK : MANE));
  }));

  // Draped pleated caparison blanket in owner's colour with clean white & gold borders.
  const capY = 0.355;
  const capZ = -0.05;
  const capLong = 0.285;
  const capDrop = 0.106;
  const capHalf = 0.103;
  const capHigh = 0.122;
  const zSteps = Array.from({ length: 11 }, (_, i) => -1 + (2 * i) / 10);
  const aSteps = Array.from({ length: 13 }, (_, i) => 1 - (2 * i) / 12);
  const capRows = zSteps.map((e, iz) =>
    aSteps.map((a): V3 => {
      const t = Math.abs(a);
      const pleat = Math.sin(e * Math.PI * 3.5) * 0.006 * Math.max(0, (t - 0.55) / 0.45);
      const scallop = t > 0.88 ? (iz % 2 === 0 ? 0.018 : 0) : 0;
      if (t > 0.74) {
        return [
          Math.sign(a) * (capHalf * 1.02 + pleat),
          capY - ((t - 0.74) / 0.26) * capDrop + scallop,
          capZ + (e * capLong) / 2,
        ];
      }
      const turn = (a / 0.74) * (Math.PI / 2);
      return [Math.sin(turn) * capHalf, capY + Math.cos(turn) * capHigh, capZ + (e * capLong) / 2];
    }),
  );
  k.add(sheet(capRows, 0.004), (x, y, z) => {
    if (y < capY - capDrop + 0.018) return GOLD;
    if (y < capY - capDrop + 0.036) return TRIM_WHITE;
    const pleatShade = 1 + Math.sin(z * 42 + Math.abs(x) * 15) * 0.07;
    return shade(banner, pleatShade);
  }, { crisp: true });

  // War saddle with silver-edged cantle and pommel, plus stirrups.
  k.add(sweep(smooth([
    { at: [0, 0.492, -0.105], w: 0.064, h: 0.024 },
    { at: [0, 0.472, -0.02], w: 0.066, h: 0.02 },
    { at: [0, 0.494, 0.06], w: 0.052, h: 0.024 },
  ], 9), { sides: 14, ends: [0.012, 0.012] }), (_x, y) => (y > 0.486 ? SILVER : DARK_LEATHER), { shine: 0.4, crisp: true });
  both((s) => {
    k.add(sweep([
      { at: [s * 0.088, 0.46, -0.01], w: 0.007, h: 0.003 },
      { at: [s * 0.116, 0.36, 0.005], w: 0.007, h: 0.003 },
      { at: [s * 0.128, 0.285, 0.02], w: 0.007, h: 0.003 },
    ], { sides: 4, ends: ["open", "open"] }), LEATHER);
    k.add(shape.ring(0.016, 0.0035), SILVER, { x: s * 0.13, y: 0.27, z: 0.022, ry: Math.PI / 2, shine: 0.85 });
  });

  // Prominent banner-coloured chest apron sitting cleanly outside the horse's chest under the silver pectoral & leaves.
  const chestCloth = [0, 0.33, 0.66, 1].map((t) =>
    [-1.25, -0.65, 0, 0.65, 1.25].map((a): V3 => [
      Math.sin(a) * (0.082 + t * 0.006),
      0.37 - t * 0.115 + Math.abs(a) * 0.014,
      0.135 + Math.cos(a) * (0.105 + t * 0.01),
    ]),
  );
  k.add(sheet(chestCloth, 0.004), (x, y) => (y < 0.28 ? GOLD : shade(banner, 1 + Math.sin(x * 65) * 0.07)), { crisp: true });

  // Silver pectoral strap + central gold medallion + 5 overlapping silver leaf-scales.
  const turns = [-1.6, -1.0, -0.5, 0, 0.5, 1.0, 1.6];
  const atStrap = (a: number, dy: number): V3 => [Math.sin(a) * 0.096, 0.375 + dy + Math.abs(a) * 0.02, 0.11 + Math.cos(a) * 0.132];
  k.add(sheet([-0.016, 0.016].map((dy) => turns.map((a) => atStrap(a, dy))), 0.004), (_x, y) => (y > 0.386 || y < 0.364 ? GOLD : SILVER), { shine: 0.78, crisp: true });
  k.add(shape.rock(0.018), GOLD, { y: 0.375, z: 0.246, s: [1, 1, 0.6], shine: 0.85 });
  k.add(shape.gem(0.009), shade(banner, 1.3), { y: 0.375, z: 0.254, s: [0.8, 1.1, 0.6], shine: 0.9 });
  for (const a of [-1.25, -0.62, 0, 0.62, 1.25]) {
    silverLeaf(k, [Math.sin(a) * 0.092, 0.366, 0.11 + Math.cos(a) * 0.129], [Math.sin(a) * 0.38, -1, Math.cos(a) * 0.16], 0.096, 0.028, [Math.sin(a), 0, Math.cos(a)]);
  }
}

const ELF_HIGH: Race = {
  ...HIGH_ELVES,
  cloth: { legs: SILVER, boots: SILVER_DARK, belt: GOLD },
  gear: { ...HIGH_ELVES.gear, steel: SILVER, darkSteel: SILVER_DARK, mail: SILVER_DARK },
  fine: { sides: 12, rings: 13, relief: 0.032, sleeve: (c) => links(c, 0.005, 24) },

  head(k, m, covered) {
    inHead(k, m, () => {
      k.add(sweep(smooth([
        { at: [0, -0.082, 0.016], w: 0.019, h: 0.018 },
        { at: [0, -0.062, 0.01], w: 0.039, h: 0.042 },
        { at: [0, -0.022, 0.004], w: 0.059, h: 0.06 },
        { at: [0, 0.02, 0], w: 0.064, h: 0.064 },
      ], 9), { sides: 18, ends: [0.006, "open"] }), rosy(SKIN));
      k.add(sweep([
        { at: [0, 0.012, 0.061], w: 0.005, h: 0.005 },
        { at: [0, -0.012, 0.069], w: 0.007, h: 0.008 },
        { at: [0, -0.024, 0.073], w: 0.01, h: 0.009 },
        { at: [0, -0.03, 0.065], w: 0.007, h: 0.006 },
      ], { sides: 7, ends: ["open", 0.002] }), shade(SKIN, 0.96));
      k.add(sweep([-0.015, -0.005, 0, 0.005, 0.015].map((x): Ring => ({
        at: [x, -0.046 + Math.abs(x) * 0.08, 0.059 - x * x * 14],
        w: Math.abs(x) > 0.009 ? 0.001 : 0.0028,
      })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), 0xc8846a);
      both((s) => {
        k.add(new SphereGeometry(0.0115, 8, 6), 0xf4eee4, { x: s * 0.025, y: -0.001, z: 0.056, s: [1.05, 1, 0.55] });
        k.add(new SphereGeometry(0.0078, 7, 5), 0x266242, { x: s * 0.025, y: -0.001, z: 0.06, s: [0.9, 1.1, 0.5] });
        k.add(new SphereGeometry(0.005, 6, 4), 0x141814, { x: s * 0.025, y: -0.001, z: 0.062, s: [0.9, 1.1, 0.45] });
        k.add(shape.gem(0.0032), 0xffffff, { x: s * 0.025 + 0.0035, y: 0.0035, z: 0.0635 });
        k.add(sweep([
          { at: [s * 0.058, -0.014, -0.002], w: 0.017, h: 0.007 },
          { at: [s * 0.1, 0.014, -0.02], w: 0.014, h: 0.006 },
          { at: [s * 0.148, 0.066, -0.046], w: 0.002, h: 0.002 },
        ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), SKIN);
      });
      const under = covered === "helmet";
      const hairRings = smooth([
        { at: [0, -0.215, -0.054], w: 0.038, h: 0.016 },
        { at: [0, -0.14, -0.054], w: 0.068, h: 0.032 },
        { at: [0, -0.06, -0.044], w: 0.076, h: 0.042 },
        { at: [0, 0.008, -0.022], w: under ? 0.075 : 0.07, h: under ? 0.054 : 0.052 },
      ], 10);
      const hg = sweep(hairRings, { sides: 16, ends: [0.008, "open"] });
      const hp = hg.getAttribute("position");
      for (let j = 0; j < hairRings.length; j++) {
        const { at: [cx, , cz] } = hairRings[j]!;
        for (let i = 0; i < 16; i++) {
          const idx = j * 16 + i;
          const f = i % 2 ? 0.85 : 1.09;
          hp.setX(idx, cx + (hp.getX(idx) - cx) * f);
          hp.setZ(idx, cz + (hp.getZ(idx) - cz) * f);
        }
      }
      hg.computeVertexNormals();
      k.add(hg, (x, y) => (Math.sin(x * 120 + y * 30) > 0.15 ? shade(HAIR, 0.78) : shade(HAIR, 1.08)));
    });
  },

  trunk(k, m, dress) {
    const { waist, chest, shoulder } = m;
    k.add(sweep(smooth([
      { at: [0, waist.y - 0.048, 0], w: waist.w * 1.18, h: waist.h * 1.18 },
      { at: [0, waist.y, 0], w: waist.w, h: waist.h },
      { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036, 0], w: 0.04, h: 0.036 },
    ], 12), { sides: 20, ends: ["open", "open"], square: 2.3 }), dress.tunic, { crisp: true });
    k.add(lathe([[1.0, -0.013], [1.06, -0.01], [1.06, 0.01], [1.0, 0.013]], 20, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.06], shine: 0.75 });
    k.add(plate([[0, -0.018], [0.018, 0], [0, 0.018], [-0.018, 0]], 0.008, 0.002), GOLD, { y: waist.y, z: waist.h * 1.14, shine: 0.8 });
  },

  hand(k, m, at, from) {
    const size = 0.027 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 10, 7), SILVER, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1], shine: 0.85 });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(sweep([0, 0.35, 0.7, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
        }), { sides: 7, ends: ["open", w * 0.48], side: [0, 1, 0] }), SILVER_LIGHT, { shine: 0.8 });
      [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.85, 0.24));
      finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.14);
    });
  },

  foot(k, m, ankle, knee, _dress, mounted) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): Ring => ({
      at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
      w: w * m.leg,
    });
    k.add(sweep([on(-0.12, 0.026), on(0.15, 0.029), on(0.52, 0.034, 0.003), on(0.84, 0.036, 0.001), on(1.0, 0.038)], { sides: 14, ends: ["open", 0.008] }), (_px, py) => (py > top[1] - 0.015 ? GOLD : SILVER), { shine: 0.85, crisp: true });
    k.add(new SphereGeometry(0.036 * m.leg, 9, 6), SILVER_LIGHT, { x: knee[0], y: knee[1] + 0.005, z: knee[2] + 0.01, s: [0.95, 1.1, 0.85], shine: 0.9 });
    if (!mounted) return;
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
      k.add(sweep(smooth([
        { at: [0, 0.024, -0.03], w: 0.02 * m.leg, h: 0.02 },
        { at: [0, 0.027, 0.004], w: 0.027 * m.leg, h: 0.024 },
        { at: [0, 0.018, 0.056], w: 0.021 * m.leg, h: 0.014 },
        { at: [0, 0.012, 0.072], w: 0.006 * m.leg, h: 0.006 },
      ], 7), { sides: 12, ends: [0.007, 0.003] }), SILVER_DARK, { shine: 0.85 });
    });
  },
};

const SET_HIGH: EquipmentSet = {
  ...CAVALRY,
  stance: { ...CAVALRY.stance, handR: [-0.5, -0.5, 0.36] },
  dress: () => ({ tunic: 0xe9eef4, sleeve: MAIL, cuff: STEEL }),
  head(k, f) {
    onHead(k, f, () => {
      // Swept conical elven helm sitting flush on the gold coronet brow (no gap at forehead) with sculpted crest ridge.
      k.add(sweep(smooth([
        { at: [0, 0.012, -0.004], w: 0.074, h: 0.074 },
        { at: [0, 0.046, -0.006], w: 0.068, h: 0.07 },
        { at: [0, 0.088, -0.022], w: 0.042, h: 0.046 },
        { at: [0, 0.14, -0.042], w: 0.021, h: 0.024 },
        { at: [0, 0.19, -0.058], w: 0.004, h: 0.004 },
      ], 10), { sides: 18, ends: ["open", 0.004] }), SILVER, { shine: 0.9 });
      // Raised fluted central ridge from brow to crown tip.
      k.add(sweep(smooth([
        { at: [0, 0.026, 0.073], w: 0.007, h: 0.005 },
        { at: [0, 0.065, 0.058], w: 0.007, h: 0.006 },
        { at: [0, 0.115, 0.01], w: 0.006, h: 0.006 },
        { at: [0, 0.185, -0.056], w: 0.004, h: 0.004 },
      ], 9), { sides: 6, ends: ["open", 0.002] }), SILVER_LIGHT, { shine: 0.92 });
      // Gold coronet brow band with embossed rivets.
      k.add(lathe(softProfile([[0.076, 0.002], [0.084, 0.01], [0.083, 0.02], [0.076, 0.028]], 6), 18, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.82 });
      for (let i = 0; i < 14; i++) {
        const a = ((i + 0.5) / 14) * TAU;
        k.add(new SphereGeometry(0.0042, 6, 4), shade(GOLD, 1.15), { x: Math.cos(a) * 0.084, y: 0.015, z: Math.sin(a) * 0.084 - 0.004, shine: 0.85 });
      }
      // Sculpted nasal bar and curved cheek-guards.
      k.add(sweep([
        { at: [0, 0.028, 0.081], w: 0.009, h: 0.005 },
        { at: [0, 0.004, 0.083], w: 0.006, h: 0.005 },
        { at: [0, -0.026, 0.084], w: 0.007, h: 0.004 },
      ], { sides: 6, ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
      both((s) => k.add(sheet([
        [[s * 0.073, 0.008, 0.03], [s * 0.076, 0.008, -0.012]],
        [[s * 0.065, -0.035, 0.034], [s * 0.072, -0.025, -0.012]],
        [[s * 0.054, -0.078, 0.036], [s * 0.065, -0.055, -0.012]],
      ], 0.006), (x, y) => (y < -0.065 || Math.abs(x) < 0.056 ? GOLD : SILVER), { shine: 0.82, crisp: true }));
      // Mail aventail over neck & shoulders.
      k.add(sweep(smooth([
        { at: [0, -0.104, -0.012], w: 0.078, h: 0.064 },
        { at: [0, -0.05, -0.022], w: 0.065, h: 0.052 },
        { at: [0, 0.012, -0.012], w: 0.073, h: 0.062 },
      ], 10), { sides: 20, ends: ["open", "open"] }), links(SILVER_DARK, 0.0052, 24), { shine: 0.45, crisp: true });
      // Multi-layered sculpted silver-and-white helm wings: primary flight feathers + shorter covert feathers.
      both((s) => {
        for (const [i, long, w] of [[0, 0.215, 0.022], [1, 0.178, 0.021], [2, 0.145, 0.019], [3, 0.112, 0.017], [4, 0.082, 0.015]] as const) {
          k.add(feather([s * 0.072, 0.024 - i * 0.012, 0.014 - i * 0.012], [s * (0.34 + i * 0.1), 1.0 - i * 0.22, -0.52 - i * 0.18], long, w, [1, 0, 0.35], -0.018), i % 2 ? 0xffffff : SILVER_LIGHT, { shine: 0.45, thin: 0.35 });
        }
        for (const [i, long, w] of [[0, 0.108, 0.02], [1, 0.088, 0.018], [2, 0.068, 0.016]] as const) {
          k.add(feather([s * 0.079, 0.02 - i * 0.011, 0.016 - i * 0.012], [s * (0.34 + i * 0.12), 0.96 - i * 0.24, -0.5 - i * 0.18], long, w, [1, 0, 0.35], -0.01), SILVER, { shine: 0.65 });
        }
        k.add(lathe([[0.019, 0], [0.015, 0.008], [0.005, 0.014]], 10, { ends: ["open", 0.002] }), GOLD, { x: s * 0.076, y: 0.016, z: 0.012, rz: -s * Math.PI / 2, shine: 0.85 });
      });
    });
  },
  chest(k, f) {
    const { m } = f;
    const { chest, waist, shoulder, unit, lean = 0 } = m;
    const low = waist.y + 0.006 * unit;
    const over = (y: number, by: number, front = 0): Ring => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      return {
        at: [0, y, lean * (t - 1) + front],
        w: (waist.w + (chest.w - waist.w) * t) * by,
        h: (waist.h + (chest.h - waist.h) * t) * (by + 0.05),
      };
    };
    k.group({ ry: f.trunk }, () => {
      k.add(sweep(smooth([
        over(low, 1.16),
        over(low + (chest.y - low) * 0.35, 1.09, 0.003),
        over(chest.y + 0.004, 1.11, 0.006),
        { at: [0, shoulder.y + 0.012 * unit, 0.003], w: chest.w * 1.03, h: chest.h * 1.0 },
        { at: [0, shoulder.y + 0.034 * unit, lean * 0.3], w: 0.062 * unit, h: 0.058 * unit },
      ], 11), { sides: 20, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > shoulder.y + 0.014 * unit ? GOLD : y < low + 0.012 ? GOLD : SILVER), { shine: 0.9, crisp: true });
    });
    both((s) => k.group({ x: s * shoulder.x * 1.03, y: shoulder.y + 0.008, rz: -s * 0.35 }, () => {
      const lame = (y: number, r: number, h: number, last: boolean): void =>
        void k.add(sweep([{ at: [0, y, 0], w: r * 1.03 }, { at: [0, y + 0.004, 0], w: r * 1.05 }, { at: [0, y + h, 0], w: r * 0.93 }], { sides: 16, ends: ["open", "open"] }), (_x, py) => (last && py < y + 0.0025 ? GOLD : SILVER), { shine: 0.88, crisp: true });
      lame(-0.028, 0.051, 0.019, true);
      lame(-0.012, 0.048, 0.019, false);
      k.add(sweep([{ at: [0, 0.003, 0], w: 0.046 }, { at: [0, 0.008, 0], w: 0.047 }, { at: [0, 0.024, 0], w: 0.04 }, { at: [0, 0.039, 0], w: 0.024 }], { sides: 16, ends: ["open", 0.006] }), SILVER_LIGHT, { shine: 0.9 });
      k.add(shape.gem(0.007), GOLD, { y: 0.047, shine: 0.85 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.add(new SphereGeometry(0.003, 5, 3), GOLD, { x: Math.cos(a) * 0.052, y: -0.018, z: Math.sin(a) * 0.052, shine: 0.85 });
      }
    }));
    k.add(plate([[0, -0.038], [0.018, 0.004], [0, 0.032], [-0.018, 0.004]], 0.01, 0.003), GOLD, { y: chest.y + 0.012, z: chest.h * 1.2, rx: -0.1, shine: 0.8 });
    k.add(shape.gem(0.008), shade(f.banner, 1.3), { y: chest.y + 0.012, z: chest.h * 1.2 + 0.005, rx: -0.1, s: [0.8, 1.2, 0.6], shine: 0.9 });

    // Flowing noble cape with graceful S-curve drape (natural fabric hang from side view) & deep pleats.
    const top = shoulder.y + 0.022 * unit;
    const drop = 0.225;
    const back = 0.19;
    const wide = 0.155;
    const cols = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    const tSteps = [0, 0.18, 0.36, 0.54, 0.72, 0.88, 0.94, 1];
    const capeRow = (t: number): V3[] =>
      cols.map((a): V3 => {
        const w = chest.w * 1.12 + (wide * unit - chest.w * 1.12) * t ** 0.72;
        const deep = (chest.h * 1.02 + 0.012 * unit) * (1 - 0.72 * a * a * (1 - t * 0.7));
        const sway = Math.sin(t * Math.PI * 0.85) * 0.025 + t ** 0.8 * back * unit;
        const fold = Math.sin(a * Math.PI * 3.5) * 0.015 * t;
        return [a * w, top - drop * unit * t - Math.abs(a) * 0.01 * (1 - t), -deep - sway + fold];
      });
    k.group({ ry: f.trunk * 2.2 }, () => {
      k.soft((_x, y) => 1 - (top - y) / Math.max(0.01, 0.06 * unit * 6), () => {
        k.add(sheet(tSteps.map(capeRow), 0.005), (x, y) => {
          if (y < top - drop * unit * 0.94) return GOLD;
          if (y < top - drop * unit * 0.85) return TRIM_WHITE;
          return shade(f.banner, 1 + Math.sin(x * 48) * 0.08);
        }, { crisp: true });
      });
      k.add(sweep([
        { at: [0, shoulder.y - 0.022 * unit, -0.006], w: chest.w * 1.34, h: chest.h * 1.24 },
        { at: [0, shoulder.y + 0.02 * unit, -0.004], w: chest.w * 1.12, h: chest.h * 1.12 },
        { at: [0, shoulder.y + 0.05 * unit, -0.002], w: 0.046 * unit, h: 0.044 * unit },
      ], { sides: 14, ends: ["open", "open"] }), shade(f.banner, 1.08));
      both((s) => k.add(new SphereGeometry(0.011, 7, 5), GOLD, { x: s * 0.056, y: shoulder.y + 0.018, z: chest.h * 1.02, shine: 0.85 }));
    });
  },
  weapon(k: Kit, f) {
    k.group({ rx: 0.1, rz: 0.05 }, () => {
      k.add(sweep(smooth([
        { at: [0, -0.22, 0], w: 0.013 },
        { at: [0, 0.02, 0], w: 0.0115 },
        { at: [0, 0.3, 0], w: 0.0105 },
        { at: [0, 0.5, 0], w: 0.0095 },
      ], 10), { sides: 14, ends: [0.01, "open"] }), 0xf2ead2);
      k.add(lathe(softProfile([[0.036, 0.03], [0.032, 0.048], [0.022, 0.072], [0.012, 0.1]], 6), 18, { ends: [0, "open"] }), GOLD, { shine: 0.85 });
      k.add(shape.ring(0.035, 0.003), shade(GOLD, 1.15), { y: 0.032, rx: Math.PI / 2, shine: 0.85 });
      k.add(lathe([[0.014, 0.48], [0.015, 0.495], [0.012, 0.505]], 12, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
      k.add(sweep([
        { at: [0, 0.495, 0], w: 0.011, h: 0.008 },
        { at: [0, 0.55, 0], w: 0.032, h: 0.011 },
        { at: [0, 0.62, 0], w: 0.019, h: 0.008 },
        { at: [0, 0.705, 0], w: 0.002, h: 0.002 },
      ], { sides: 4, ends: ["open", 0.002] }), SILVER_LIGHT, { facet: true, shine: 0.95 });
      // Bold billowing forked pennons in owner's colour with gold edge trim along the shaft edge.
      k.group({ ry: -0.8 }, () => {
        for (const [y, long] of [[0.47, 0.27], [0.41, 0.21]] as const) {
          const cols = [0, 0.22, 0.48, 0.74, 1];
          const topRow = cols.map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.014, y - t * 0.022, -0.01 - long * t]);
          const midRow = cols.map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.016, y - 0.028 - t * 0.004, -0.01 - long * t * (0.72 + 0.28 * (1 - t))]);
          const botRow = cols.map((t): V3 => [0.004 + Math.sin(t * 4.5) * 0.014, y - 0.056 + t * 0.03, -0.01 - long * t]);
          k.add(sheet([topRow, midRow, botRow], 0.003), (_x, _py, z) => (z > -0.03 ? GOLD : f.banner), { crisp: true });
        }
      });
    });
  },
};

export const starwardens: Finished = {
  gait: ORDINARY.gait,
  plain: ORDINARY.plain,
  wide: ORDINARY.wide,
  lift: ORDINARY.lift,
  ghost: ORDINARY.ghost,
  whole: ORDINARY.whole,
  build(k, banner) {
    buildHorse(k, banner);
    soldier(k, ELF_HIGH, SET_HIGH, banner, { ...SADDLE, y: 0.485, z: -0.02 });
  },
};
