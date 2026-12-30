// High-detail Iron Beetle (docs/art/high-detail.md): sculpted 8-ribbed fluted elytra with clean bevelled gold & banner
// war-paint stripe, humeral calluses, folded veined under-wings and segmented dorsal tergites; high-resolution pronotum
// with flared lateral flange and keeled thoracic horn; broad armored head with glowing amber compound eyes in dark
// sockets, fiery mouth furnace and segmented palps; elbowed antennae with 4-lamella comb fans; 6 articulated legs with
// ridged femurs, 5-spurred serrated tibiae, 4-bead tarsi and twin curved claws; and sculpted forked antler mandibles.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { between, mixed } from "../machines";
import { both, GOLD, shade } from "../soldier";
import { IRON_BEETLE } from "../iron-beetle";

const SHELL = 0xb4502a;
const SHELL_BRIGHT = 0xc96236;
const DARK = 0x5e2a24;
const CHITIN_DEEP = 0x421c18;
const LEG = 0x65382e;
const HORN = 0x54302a;
const TINE = 0xe0ad6c;
const TINE_TIP = 0xf4cfa0;
const AMBER = 0xe9a24a;

const LEGS: readonly (readonly [thighL: PartName, shinL: PartName, thighR: PartName, shinR: PartName])[] = [
  ["legL", "shinL", "legR", "shinR"],
  ["x1", "x2", "x3", "x4"],
  ["legBL", "shinBL", "legBR", "shinBR"],
];
const [CASE_L, CASE_R, JAW_L, JAW_R, FEELER_L, FEELER_R] = ["x5", "x6", "x7", "x8", "x9", "x10"] as const;

const [MID, LONG, WIDE, HIGH] = [-0.25, 0.36, 0.275, 0.3];
const BASE = 0.27;
const COLS = 32;

/** Smoothly sculpted elytron dome with 8 crisp longitudinal striae/costae ribs and a clean sutural flange. */
function dome(t: number, u: number, s: number): V3 {
  const z = -1 + t * 1.86;
  const w = Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 2.5));
  const a = u * 1.72;
  // 8 crisp longitudinal ribs across each wing-case, fading cleanly near the front & rear tips.
  const ribFade = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
  const rib = 1 + Math.cos(u * 8 * Math.PI * 2) * 0.018 * ribFade;
  // Humeral shoulder callus near the outer front corner.
  const humerus = Math.exp(-(((t - 0.78) / 0.14) ** 2) - (((u - 0.62) / 0.22) ** 2)) * 0.025;
  const rScale = w * (rib + humerus);
  return [
    s * (0.003 + Math.sin(a) * WIDE * rScale),
    BASE + Math.cos(a) * HIGH * rScale,
    MID + z * LONG,
  ];
}

function buildShell(k: Kit, banner: number): void {
  // Segmented soft beetle abdomen & folded veined membranous under-wings (seen when elytra open).
  const abdRings = smooth([-0.97, -0.7, -0.35, 0.05, 0.45, 0.88].map((z) => {
    const w = Math.sqrt(1 - Math.abs(z) ** 2.5);
    return { at: [0, BASE + 0.026, MID + z * LONG] as V3, w: WIDE * w * 0.88, h: HIGH * w * 0.68 };
  }), 16);
  const abd = sweep(abdRings, { sides: 18, ends: [0.02, 0.02] });
  const ap = abd.getAttribute("position") as BufferAttribute;
  for (let j = 1; j < abdRings.length - 1; j++) {
    // Crisp tergite segment ridges along the dorsal abdomen.
    const step = j % 2 ? 1.02 : 0.985;
    for (let i = 0; i < 18; i++) {
      const idx = j * 18 + i;
      ap.setY(idx, BASE + 0.026 + (ap.getY(idx) - (BASE + 0.026)) * step);
    }
  }
  abd.computeVertexNormals();
  k.add(abd, (_x, y, z) => {
    if (y < BASE - 0.015) return Math.sin(z * 58) > 0 ? 0x8a5a3c : 0x6b422c;
    return Math.sin(z * 52) > 0.4 ? shade(AMBER, 0.78) : AMBER;
  }, { shine: 0.25 });

  // Folded translucent-amber veined wing fans tucked over the abdomen.
  both((s) => {
    const wingRows = [0, 0.25, 0.55, 0.85, 1].map((t) =>
      [0, 0.35, 0.7, 1].map((u): V3 => {
        const z = MID + (0.68 - t * 1.48) * LONG;
        const w = Math.sqrt(Math.max(0.05, 1 - Math.abs((z - MID) / LONG) ** 2.5));
        const ang = 0.14 + u * 1.05;
        return [s * Math.sin(ang) * WIDE * w * 0.86, BASE + 0.032 + Math.cos(ang) * HIGH * w * 0.68, z];
      }),
    );
    k.add(sheet(s > 0 ? wingRows : wingRows.map((r) => [...r].reverse()), 0.004), (x, _y, z) => {
      const vein = Math.sin(Math.abs(x) * 110 + z * 28) > 0.75;
      return vein ? 0x8d5422 : AMBER;
    }, { thin: 0.45, shine: 0.25 });
  });

  // High-resolution fluted elytra (`CASE_L`, `CASE_R`) with razor-clean war-paint band & raised rolled rim.
  const rows = [
    0, 0.025, 0.06, 0.11, 0.17, 0.238, 0.242, 0.28, 0.298, 0.302, 0.34, 0.385, 0.428,
    0.432, 0.455, 0.468, 0.472, 0.52, 0.58, 0.65, 0.72, 0.79, 0.86, 0.92, 0.97, 1,
  ];
  both((s) => k.part(s > 0 ? CASE_L : CASE_R, [s * 0.09, 0.42, 0.04], () => {
    k.add(
      sheet(rows.map((t) => Array.from({ length: COLS + 1 }, (_, i) => dome(t, (s > 0 ? i : COLS - i) / COLS, s))), 0.014),
      (x, y, z) => {
        const t = ((z - MID) / LONG + 1) / 1.86;
        if (t > 0.3 && t < 0.43) return banner;
        if ((t > 0.24 && t < 0.3) || (t > 0.43 && t < 0.47)) return GOLD;
        const u = Math.atan2(Math.abs(x) / WIDE, (y - BASE) / HIGH) / 1.72;
        const ribShade = 0.5 + 0.5 * Math.cos(u * 8 * Math.PI * 2);
        return mixed(DARK, mixed(SHELL, SHELL_BRIGHT, ribShade), (0.55 + ribShade * 0.45) * (1.05 - u * 0.48));
      },
      { shine: 0.82 },
    );

    // Raised chitin border along the outer hem and subtle inner sutural flange.
    k.add(sweep(rows.slice(1).map((t) => ({ at: dome(t, 1, s), w: 0.012, h: 0.01 })), { sides: 7, ends: [0.004, 0.004] }), shade(DARK, 1.15), { shine: 0.68 });
    k.add(sweep(rows.slice(1, -1).map((t) => ({ at: dome(t, 0.006, s), w: 0.005, h: 0.005 })), { sides: 5, ends: [0.003, 0.003] }), CHITIN_DEEP, { shine: 0.72 });
  }));
}

/** Articulated 6-legged beetle limb: coxa/trochanter, ridged femur, 5-spurred serrated tibia, 4-bead tarsus & twin claws. */
function buildLimb(k: Kit, s: 1 | -1, i: number): void {
  const [thigh, shin] = s > 0 ? [LEGS[i]![0], LEGS[i]![1]] : [LEGS[i]![2], LEGS[i]![3]];
  const z = [0.16, 0.0, -0.17][i]!;
  const way = [0.13, 0.0, -0.12][i]!;
  const hip: V3 = [s * 0.12, 0.23, z];
  const knee: V3 = [s * 0.36, 0.37, z + way];
  const ankle: V3 = [s * 0.475, 0.06, z + way * 1.75];

  k.part(thigh, hip, () => {
    // Coxal socket collar & trochanter.
    k.add(new SphereGeometry(0.052, 10, 7), CHITIN_DEEP, { x: hip[0], y: hip[1], z: hip[2], s: [0.9, 0.9, 1.1], shine: 0.5 });
    const femurRings = smooth([
      { at: hip, w: 0.05, h: 0.048 },
      { at: between(hip, knee, 0.22), w: 0.065, h: 0.07 },
      { at: between(hip, knee, 0.52), w: 0.062, h: 0.066 },
      { at: between(hip, knee, 0.82), w: 0.045, h: 0.046 },
      { at: knee, w: 0.04, h: 0.04 },
    ], 11);
    k.add(sweep(femurRings, { sides: 12, ends: ["open", 0.02], side: [0, 0, 1] }), (_x, y) => mixed(CHITIN_DEEP, LEG, (y - 0.2) * 5.5), { shine: 0.55 });
    // Knee patella cap.
    k.add(new SphereGeometry(0.043, 9, 7), HORN, { x: knee[0], y: knee[1], z: knee[2], shine: 0.6 });

    k.part(shin, knee, () => {
      const tibiaRings = smooth([
        { at: knee, w: 0.04, h: 0.04 },
        { at: between(knee, ankle, 0.28), w: 0.044, h: 0.044 },
        { at: between(knee, ankle, 0.65), w: 0.034, h: 0.034 },
        { at: ankle, w: 0.023, h: 0.023 },
      ], 10);
      k.add(sweep(tibiaRings, { sides: 10, ends: [0.012, "open"], side: [0, 0, 1] }), (_x, y) => mixed(HORN, 0xa8643e, (y - 0.14) * 5), { shine: 0.55 });

      // 5 curved serrated coleopteran tibial spurs along outer margin + distal spur.
      for (const [idx, t] of [0.22, 0.36, 0.5, 0.65, 0.8].entries()) {
        const [x, y, pz] = between(knee, ankle, t);
        const len = 0.048 - idx * 0.003;
        k.add(sweep([
          { at: [x + s * 0.018, y + 0.004, pz], w: 0.011 },
          { at: [x + s * (0.018 + len * 0.72), y - len * 0.35, pz + Math.sign(way) * 0.006], w: 0.006 },
          { at: [x + s * (0.018 + len), y - len * 0.65, pz + Math.sign(way) * 0.01], w: 0.001 },
        ], { sides: 5, ends: ["open", 0.001], side: [0, 0, 1] }), HORN, { shine: 0.45 });
      }

      // 4-bead segmented beetle tarsus leading to twin curved claws.
      const toe: V3 = [ankle[0] + s * 0.058, 0.012, ankle[2] + Math.sign(way) * 0.032];
      for (let b = 0; b < 4; b++) {
        const p0 = between(ankle, toe, b / 4);
        const p1 = between(ankle, toe, (b + 0.88) / 4);
        const w = 0.02 - b * 0.0018;
        k.add(sweep([
          { at: p0, w: w * 0.72 },
          { at: between(p0, p1, 0.55), w },
          { at: p1, w: w * 0.82 },
        ], { sides: 7, ends: [0.004, 0.005], side: [0, 0, 1] }), (_x, y) => (y < 0.028 ? DARK : HORN), { shine: 0.45 });
      }
      // Twin curved tarsal claws + central claw pad.
      for (const d of [-1, 1]) {
        k.add(sweep([
          { at: toe, w: 0.011 },
          { at: [toe[0] + s * 0.024, 0.022, toe[2] + d * 0.018], w: 0.009 },
          { at: [toe[0] + s * 0.044, 0.014, toe[2] + d * 0.026], w: 0.005 },
          { at: [toe[0] + s * 0.056, 0.001, toe[2] + d * 0.032], w: 0.001 },
        ], { sides: 6, ends: ["open", 0.001] }), TINE, { shine: 0.5 });
      }
    });
  });
}

/** Sculpted forked antler mandible with basal condyle, dorsal keel, 4 inner serrated teeth, and gleaming forked tines. */
function buildJaw(k: Kit, s: 1 | -1): void {
  const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
  k.part(s > 0 ? JAW_L : JAW_R, p(0.075, 0.33, 0.44), () => {
    const look = { shine: 0.7 };
    const paint = (_x: number, y: number): number => mixed(0x9a4a2e, TINE, (y - 0.42) * 3.6);
    const beamRings = smooth([
      { at: p(0.06, 0.33, 0.42), w: 0.055, h: 0.052 },
      { at: p(0.15, 0.37, 0.505), w: 0.058, h: 0.054 },
      { at: p(0.235, 0.45, 0.58), w: 0.054, h: 0.05 },
      { at: p(0.255, 0.555, 0.645), w: 0.049, h: 0.045 },
      { at: p(0.205, 0.655, 0.695), w: 0.042, h: 0.039 },
      { at: p(0.125, 0.72, 0.72), w: 0.029, h: 0.027 },
      { at: p(0.06, 0.75, 0.72), w: 0.002, h: 0.002 },
    ], 22);
    const jawGeo = sweep(beamRings, { sides: 12, ends: ["open", "open"], side: [0, 0, 1] });
    // Sculpt outer dorsal ridge along the antler curve for crisp bevelled highlights.
    const jp = jawGeo.getAttribute("position") as BufferAttribute;
    for (let j = 2; j < beamRings.length - 2; j++) {
      const idx = j * 12 + 3;
      jp.setZ(idx, jp.getZ(idx) - 0.006);
    }
    jawGeo.computeVertexNormals();
    k.add(jawGeo, paint, look);

    // Sculpted basal jaw condyle collar.
    k.add(new SphereGeometry(0.052, 10, 8), DARK, { x: s * 0.072, y: 0.332, z: 0.436, shine: 0.6 });

    // Fork tines + inner serrated denticles along the mandible blade.
    const tooth = (a: V3, b: V3, c: V3, w: number, col: number): void => void k.add(sweep([
      { at: a, w },
      { at: between(a, b, 0.5), w: w * 0.85 },
      { at: b, w: w * 0.64 },
      { at: c, w: 0.001 },
    ], { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), (_x, y) => (y > 0.64 ? TINE_TIP : col), look);

    // Main outer fork tine & prominent inner stag tine.
    tooth(p(0.22, 0.63, 0.68), p(0.242, 0.72, 0.715), p(0.225, 0.815, 0.72), 0.035, TINE);
    tooth(p(0.25, 0.49, 0.61), p(0.175, 0.53, 0.645), p(0.102, 0.585, 0.65), 0.035, TINE);
    // Basal & intermediate inner teeth.
    tooth(p(0.14, 0.37, 0.505), p(0.09, 0.39, 0.56), p(0.048, 0.422, 0.582), 0.025, TINE);
    tooth(p(0.21, 0.43, 0.56), p(0.165, 0.455, 0.605), p(0.132, 0.475, 0.615), 0.017, 0xc88a50);
    tooth(p(0.24, 0.57, 0.65), p(0.195, 0.6, 0.68), p(0.16, 0.625, 0.69), 0.018, TINE);
  });
}

function buildPronotumAndBelly(k: Kit, banner: number): void {
  // Sculpted ventral sternites (segmented belly plates between the legs).
  const bellyRings = smooth([
    { at: [0, 0.23, -0.3], w: 0.15, h: 0.072 },
    { at: [0, 0.225, -0.14], w: 0.16, h: 0.08 },
    { at: [0, 0.225, 0], w: 0.166, h: 0.086 },
    { at: [0, 0.235, 0.14], w: 0.152, h: 0.088 },
    { at: [0, 0.25, 0.26], w: 0.13, h: 0.09 },
  ], 12);
  k.add(sweep(bellyRings, { sides: 14, ends: [0.03, 0.02] }), (_x, _y, z) => (Math.sin(z * 54) > 0.45 ? CHITIN_DEEP : DARK), { shine: 0.42 });

  // High-resolution pronotum (neck shield) with smooth lateral flange, median groove, sharp gold & banner war-paint, and scutellum.
  const pronotumBase: Ring[] = [
    { at: [0, 0.34, 0.045], w: 0.226, h: 0.172 },
    { at: [0, 0.348, 0.088], w: 0.251, h: 0.195 },
    { at: [0, 0.35, 0.092], w: 0.252, h: 0.196 },
    { at: [0, 0.35, 0.143], w: 0.248, h: 0.194 },
    { at: [0, 0.35, 0.147], w: 0.247, h: 0.193 },
    { at: [0, 0.35, 0.18], w: 0.236, h: 0.186 },
    { at: [0, 0.34, 0.265], w: 0.188, h: 0.148 },
    { at: [0, 0.33, 0.33], w: 0.132, h: 0.102 },
  ];
  const pronotum = sweep(pronotumBase, { sides: 32, ends: [0.01, 0.01], square: 2.3 });
  const pp = pronotum.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    let [x, y, z] = [pp.getX(i), pp.getY(i), pp.getZ(i)];
    if (y > 0.34) {
      const sulcus = Math.exp(-((x / 0.028) ** 2)) * 0.011 * Math.sin(Math.min(1, Math.max(0, (z - 0.05) / 0.26)) * Math.PI);
      y -= sulcus;
    }
    // Smooth Gaussian lateral margin carina (no sudden creases).
    const flange = Math.exp(-(((y - 0.335) / 0.036) ** 2)) * Math.max(0, Math.sin(Math.min(1, Math.max(0, (z - 0.06) / 0.25)) * Math.PI)) * (Math.abs(x) / 0.25) * 0.013;
    x += Math.sign(x) * flange;
    pp.setXYZ(i, x, y, z);
  }
  pronotum.computeVertexNormals();
  k.add(pronotum, (x, y, z) => {
    if (z < 0.09) return GOLD;
    if (z < 0.145) return banner;
    if (Math.abs(x) < 0.024 && y > 0.42 && z < 0.29) return CHITIN_DEEP;
    return mixed(DARK, SHELL, (y - 0.3) * 6);
  }, { shine: 0.8 });

  // Sculpted dorsal scutellum shield between elytra & pronotum + smooth pronotum collar studs.
  k.add(sweep([
    { at: [0, 0.525, 0.055], w: 0.048, h: 0.012 },
    { at: [0, 0.522, 0.01], w: 0.03, h: 0.01 },
    { at: [0, 0.516, -0.025], w: 0.004, h: 0.005 },
  ], { sides: 6, ends: ["open", 0.002] }), (_x, _y, z) => (z > 0.038 ? GOLD : CHITIN_DEEP), { shine: 0.78 });
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.32;
    k.add(shape.gem(0.0075), shade(GOLD, 1.18), { x: Math.sin(a) * 0.22, y: 0.35 + Math.cos(a) * 0.195, z: 0.072, shine: 0.85 });
  }

  // Sculpted dorsal thoracic horn with dorsal keel + smooth flanking tubercles.
  const hornRings = smooth([
    { at: [0, 0.5, 0.17], w: 0.052, h: 0.056 },
    { at: [0, 0.56, 0.205], w: 0.04, h: 0.044 },
    { at: [0, 0.625, 0.255], w: 0.03, h: 0.033 },
    { at: [0, 0.685, 0.315], w: 0.021, h: 0.022 },
    { at: [0, 0.73, 0.4], w: 0.002, h: 0.002 },
  ], 12);
  k.add(sweep(hornRings, { sides: 14, ends: ["open", "open"] }), (_x, y) => mixed(SHELL, TINE, (y - 0.53) * 5), { shine: 0.72 });
  both((s) => {
    k.add(sweep([
      { at: [s * 0.115, 0.445, 0.205], w: 0.026 },
      { at: [s * 0.13, 0.485, 0.23], w: 0.014 },
      { at: [s * 0.136, 0.51, 0.25], w: 0.003 },
    ], { sides: 8, ends: ["open", 0.002] }), (_x, y) => mixed(HORN, SHELL, (y - 0.44) * 12), { shine: 0.62 });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.33, 0.3], () => {
    // Sculpted armored beetle head capsule with median cranial crest and beveled clypeus.
    const headRings = smooth([
      { at: [0, 0.325, 0.29], w: 0.116, h: 0.092 },
      { at: [0, 0.325, 0.36], w: 0.152, h: 0.102 },
      { at: [0, 0.32, 0.43], w: 0.136, h: 0.084 },
      { at: [0, 0.31, 0.48], w: 0.082, h: 0.052 },
    ], 10);
    k.add(sweep(headRings, { sides: 18, ends: [0.01, 0.02], square: 2.5 }), (_x, y) => (y > 0.33 ? SHELL : DARK), { shine: 0.68 });

    // Sculpted armored brow crest & clypeus teeth.
    k.add(sweep(smooth([
      { at: [-0.132, 0.385, 0.38], w: 0.019, h: 0.016 },
      { at: [-0.065, 0.408, 0.408], w: 0.025, h: 0.018 },
      { at: [0, 0.418, 0.422], w: 0.03, h: 0.02 },
      { at: [0.065, 0.408, 0.408], w: 0.025, h: 0.018 },
      { at: [0.132, 0.385, 0.38], w: 0.019, h: 0.016 },
    ], 11), { sides: 8, ends: [0.01, 0.01], side: [0, 0, 1] }), HORN, { shine: 0.58 });

    // Glowing fiery furnace mouth throat with inner flame core & serrated labrum rim.
    k.add(new SphereGeometry(0.042, 12, 9), 0xff8a24, { y: 0.292, z: 0.475, s: [1.22, 0.62, 0.84], glow: true });
    k.add(new SphereGeometry(0.024, 8, 6), 0xffe478, { y: 0.292, z: 0.488, s: [1.1, 0.5, 0.6], glow: true });
    k.add(sweep([
      { at: [-0.045, 0.308, 0.495], w: 0.008 },
      { at: [0, 0.312, 0.506], w: 0.01 },
      { at: [0.045, 0.308, 0.495], w: 0.008 },
    ], { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] }), CHITIN_DEEP, { shine: 0.6 });

    both((s) => {
      // Sculpted dark eye socket bezel + large glowing amber compound eye + bright specular catchlight.
      k.add(new SphereGeometry(0.049, 14, 10), 0x2a1512, { x: s * 0.134, y: 0.343, z: 0.383, s: [0.7, 0.9, 1.1], shine: 0.68 });
      k.add(new SphereGeometry(0.039, 14, 10), 0xffb52e, { x: s * 0.146, y: 0.349, z: 0.39, s: [0.7, 0.82, 1], glow: true });
      k.add(shape.gem(0.01), 0xfff0a8, { x: s * 0.162, y: 0.362, z: 0.41, glow: true });

      // Multi-segmented maxillary feeding palps under the mouth.
      k.add(sweep(smooth([
        { at: [s * 0.05, 0.27, 0.46], w: 0.015 },
        { at: [s * 0.062, 0.242, 0.488], w: 0.014 },
        { at: [s * 0.056, 0.22, 0.512], w: 0.012 },
        { at: [s * 0.025, 0.198, 0.526], w: 0.004 },
      ], 8), { sides: 7, ends: ["open", 0.003] }), (_x, y) => (y < 0.225 ? HORN : LEG), { shine: 0.45 });

      buildJaw(k, s);

      // Elbowed lamellate comb antenna (`FEELER_L`, `FEELER_R`): scape, beaded funicle, and 4 curved amber lamellae!
      k.part(s > 0 ? FEELER_L : FEELER_R, [s * 0.12, 0.36, 0.44], () => {
        const p = (x: number, y: number, z: number): V3 => [s * x, y, z];
        k.add(sweep(smooth([
          { at: p(0.11, 0.35, 0.43), w: 0.013 },
          { at: p(0.24, 0.43, 0.47), w: 0.01 },
          { at: p(0.28, 0.415, 0.515), w: 0.009 },
          { at: p(0.31, 0.4, 0.56), w: 0.01 },
        ], 9), { sides: 7, ends: ["open", 0.004] }), HORN, { shine: 0.5 });
        // Jointed beads along funicle.
        for (const t of [0.35, 0.6, 0.82]) {
          const [bx, by, bz] = between(p(0.24, 0.43, 0.47), p(0.31, 0.4, 0.56), t);
          k.add(new SphereGeometry(0.012, 6, 5), HORN, { x: bx, y: by, z: bz, shine: 0.5 });
        }
        // 4 curved tapered amber fan lamellae.
        for (let i = 0; i < 4; i++) {
          const root: V3 = [s * (0.298 + i * 0.014), 0.405 - i * 0.004, 0.556 + i * 0.01];
          const mid: V3 = [root[0] + s * 0.025, root[1] + 0.006, root[2] + 0.026];
          const tip: V3 = [root[0] + s * 0.052, root[1] + 0.002, root[2] + 0.042];
          k.add(sweep([
            { at: root, w: 0.0045, h: 0.007 },
            { at: mid, w: 0.0055, h: 0.01 },
            { at: tip, w: 0.002, h: 0.003 },
          ], { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] }), AMBER, { shine: 0.6 });
        }
      });
    });
  });
}

export const ironBeetle: Finished = {
  gait: IRON_BEETLE,
  wide: true,
  build(k, banner) {
    k.group({ z: -0.05, s: 0.94 }, () => {
      buildShell(k, banner);
      buildPronotumAndBelly(k, banner);
      both((s) => {
        for (let i = 0; i < 3; i++) buildLimb(k, s, i);
      });
      buildHead(k);
    });
  },
};
