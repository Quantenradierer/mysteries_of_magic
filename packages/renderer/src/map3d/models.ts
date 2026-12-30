// The 3D models of the units, about one tile wide, standing at y = 0 and facing +z. What is built here from simple
// shapes is a stand-in: a unit whose finished model exists (`figures/`, docs/art/models-3d.md) gets that one. Cities, sites,
// minerals and trees are in `places/`.
import { finished } from "./figures";
import { Kit, shape, type ModelGeometry } from "./kit";
import type { Look } from "./looks";

const { box, cylinder, cone, ball, rock, ring } = shape;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const WOOD = 0x7a5226;
const STEEL = 0xd4dbe3;
const GOLD = 0xe4b64b;
const STONE = 0xb9b4aa;
const LIGHT = 0xffca62;
const around = (n: number, r: number, each: (x: number, z: number, angle: number, i: number) => void, from = 0): void => {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * TAU;
    each(Math.cos(a) * r, Math.sin(a) * r, a, i);
  }
};
const both = (each: (k: 1 | -1) => void): void => {
  each(-1);
  each(1);
};
/** A darker or lighter shade of a colour. */
const shade = (c: number, f: number): number => {
  const part = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * f)) << s;
  return part(16) | part(8) | part(0);
};

function wing(k: Kit, side: 1 | -1, colour: number, span: number, at: { y: number; z: number }): void {
  // Three flat, pointed panels: a leading arm and the trailing skin.
  k.group({ x: side * 0.06, y: at.y, z: at.z, rz: side * 0.35 }, () => {
    for (let i = 0; i < 3; i++) k.add(cone(span * 0.2, span * (1 - i * 0.2), 4), i === 0 ? shade(colour, 1.15) : shade(colour, 1 - i * 0.12), { x: side * span * (0.48 - i * 0.09), z: -i * span * 0.16, rz: -side * HALF, ry: side * i * 0.35, s: [1, 1, 0.16] });
  });
}

/** Legs, body, arms and head of a person; `cloth` is the owner's colour. Hands are near (±0.15, 0.36, 0.08). */
function person(k: Kit, skin: number, cloth: number, opt: { robe?: boolean; helmet?: number; hood?: number } = {}): void {
  if (opt.robe) k.add(cylinder(0.075, 0.16, 0.44, 12), cloth, { y: 0.24 });
  else {
    both((s) => k.add(cylinder(0.042, 0.05, 0.22, 8), 0x4f3a28, { x: s * 0.06, y: 0.13 }));
    k.add(cylinder(0.09, 0.125, 0.28, 12), cloth, { y: 0.36 });
  }
  k.add(cylinder(0.105, 0.11, 0.035, 12), WOOD, { y: 0.29 });
  both((s) => {
    k.add(cylinder(0.033, 0.036, 0.2, 7), cloth, { x: s * 0.125, y: 0.4, z: 0.04, rx: -0.55, rz: s * 0.3 });
    k.add(ball(0.034, 7), skin, { x: s * 0.15, y: 0.31, z: 0.1 });
  });
  k.add(ball(0.08, 12), skin, { y: 0.58 });
  if (opt.helmet !== undefined) k.add(ball(0.09, 12), opt.helmet, { y: 0.605, z: -0.012, s: [1, 0.85, 1] }).add(cone(0.03, 0.08, 6), shade(opt.helmet, 0.8), { y: 0.7 });
  if (opt.hood !== undefined) k.add(cone(0.105, 0.22, 10), opt.hood, { y: 0.66, z: -0.025, rx: -0.15 });
}

const shield = (k: Kit, cloth: number): void => {
  k.add(cylinder(0.12, 0.12, 0.028, 16), cloth, { x: -0.17, y: 0.36, z: 0.13, rx: HALF });
  k.add(ball(0.034, 8), GOLD, { x: -0.17, y: 0.36, z: 0.15 });
};
const pole = (k: Kit, length: number, top: number): void => void k.add(cylinder(0.013, 0.013, length, 6), WOOD, { x: 0.17, y: length / 2, z: 0.1 }).add(cone(0.032, 0.12, 6), top, { x: 0.17, y: length + 0.05, z: 0.1 });

function horse(k: Kit, coat: number, blanket: number): void {
  k.add(cylinder(0.105, 0.115, 0.32, 10), coat, { y: 0.36, rx: HALF });
  k.add(ball(0.12), coat, { y: 0.36, z: -0.16 }).add(ball(0.12), coat, { y: 0.37, z: 0.16 });
  both((s) => {
    for (const z of [-0.18, 0.18]) k.add(cylinder(0.034, 0.026, 0.3, 7), shade(coat, 0.9), { x: s * 0.065, y: 0.16, z });
    k.add(cone(0.02, 0.06, 5), coat, { x: s * 0.035, y: 0.77, z: 0.31 });
  });
  k.add(cylinder(0.055, 0.09, 0.32, 9), coat, { y: 0.55, z: 0.24, rx: 0.5 }).add(cylinder(0.036, 0.06, 0.2, 8), coat, { y: 0.68, z: 0.39, rx: 1.9 });
  k.add(box(0.028, 0.28, 0.07), shade(coat, 0.55), { y: 0.59, z: 0.18, rx: 0.5 }).add(cone(0.045, 0.3, 7), shade(coat, 0.55), { y: 0.3, z: -0.31, rx: Math.PI + 0.35 });
  k.add(box(0.26, 0.15, 0.2), blanket, { y: 0.41 });
}

function beast(k: Kit, look: Look): void {
  const { skin, trim } = look;
  k.add(ball(0.2, 12), skin, { y: 0.36, s: [0.95, 0.9, 1.4] }).add(ball(0.15), shade(skin, 1.08), { y: 0.42, z: 0.2 });
  both((s) => {
    for (const z of [-0.17, 0.17]) k.add(cylinder(0.055, 0.045, 0.28, 8), shade(skin, 0.85), { x: s * 0.11, y: 0.14, z });
    k.add(cone(0.028, 0.18, 6), trim, { x: s * 0.07, y: 0.6, z: 0.36, rx: 0.5, rz: -s * 0.4 });
    k.add(ball(0.018, 6), 0xffd23a, { x: s * 0.055, y: 0.5, z: 0.455, glow: true });
    if (look.wings) wing(k, s, trim, 0.62, { y: 0.52, z: 0.02 });
  });
  k.add(ball(0.115), skin, { y: 0.46, z: 0.37, s: [0.9, 0.9, 1.1] }).add(cylinder(0.05, 0.065, 0.12, 8), shade(skin, 0.9), { y: 0.42, z: 0.48, rx: HALF });
  k.add(cone(0.035, 0.32, 6), shade(skin, 0.8), { y: 0.34, z: -0.38, rx: -2 });
  for (let i = 0; i < 4; i++) k.add(cone(0.035, 0.09, 4), trim, { y: 0.55 - Math.abs(i - 1.5) * 0.02, z: 0.16 - i * 0.12 });
}

function dragon(k: Kit, look: Look): void {
  const { skin, trim } = look;
  k.add(ball(0.19, 14), skin, { y: 0.38, s: [0.9, 0.85, 1.45] }).add(ball(0.155, 12), trim, { y: 0.32, z: 0.04, s: [0.8, 0.8, 1.4] });
  const spine: [number, number, number, number][] = [];
  for (let i = 0; i < 8; i++) spine.push([0, 0.44 + i * 0.055, 0.22 + Math.sin(i * 0.45) * 0.13, 0.115 - i * 0.007]);
  for (let i = 0; i < 12; i++) spine.push([Math.sin(i * 0.4) * 0.12, 0.36 - i * 0.012, -0.2 - i * 0.06, 0.125 - i * 0.0088]);
  spine.forEach(([x, y, z, r], i) => {
    k.add(ball(r, 9), skin, { x, y, z });
    if (i % 2 === 0) k.add(cone(0.022, 0.07, 4), shade(trim, 0.8), { x, y: y + r * 0.95, z: i < 8 ? z - r * 0.5 : z });
  });
  k.add(ball(0.095, 12), skin, { y: 0.86, z: 0.3, s: [0.9, 0.8, 1.2] }).add(cone(0.065, 0.2, 8), skin, { y: 0.84, z: 0.43, rx: HALF });
  both((s) => {
    k.add(cone(0.02, 0.17, 6), 0xeadfc8, { x: s * 0.05, y: 0.95, z: 0.21, rx: -0.9 }).add(ball(0.016, 6), 0xffd23a, { x: s * 0.06, y: 0.89, z: 0.36, glow: true });
    for (const z of [-0.13, 0.13]) k.add(cylinder(0.05, 0.032, 0.24, 7), shade(skin, 0.85), { x: s * 0.12, y: 0.15, z });
    wing(k, s, shade(skin, 0.7), 0.95, { y: 0.5, z: 0.05 });
  });
}

function giant(k: Kit, look: Look): void {
  const { skin, trim } = look;
  k.add(rock(0.2, 1), skin, { y: 0.52, s: [1.15, 1, 0.85], facet: true }).add(rock(0.15, 1), shade(skin, 0.9), { y: 0.36, facet: true }).add(rock(0.1, 1), skin, { y: 0.77, z: 0.03, facet: true });
  both((s) => {
    k.add(rock(0.1), shade(skin, 1.08), { x: s * 0.25, y: 0.62, facet: true }).add(cylinder(0.06, 0.05, 0.22, 6), skin, { x: s * 0.29, y: 0.46, rz: s * 0.15, facet: true }).add(rock(0.085), shade(skin, 0.9), { x: s * 0.31, y: 0.3, z: 0.04, facet: true });
    k.add(cylinder(0.075, 0.09, 0.3, 6), shade(skin, 0.85), { x: s * 0.11, y: 0.15, facet: true }).add(ball(0.017, 6), 0xffe27a, { x: s * 0.04, y: 0.79, z: 0.12, glow: true });
    k.add(rock(0.06), trim, { x: s * 0.2, y: 0.7, z: -0.03, facet: true });
  });
}

function demon(k: Kit, look: Look): void {
  const { skin, trim } = look;
  person(k, skin, shade(skin, 0.8));
  k.add(cone(0.14, 0.3, 8), trim, { y: 0.28, rx: Math.PI });
  both((s) => {
    k.add(cone(0.024, 0.15, 6), 0xe8dcc0, { x: s * 0.06, y: 0.69, rz: -s * 0.5 }).add(ball(0.016, 6), 0xffd23a, { x: s * 0.03, y: 0.59, z: 0.073, glow: true });
    wing(k, s, shade(skin, 0.6), 0.55, { y: 0.46, z: -0.08 });
  });
}

/** The model of a unit in its owner's colours; `base` is the disc it stands on, which a figure of a battle formation lacks; `made` is the finished model to use, if not the ordinary one. */
export function unitModel(look: Look, banner: number, base = true, made = look.made === undefined ? undefined : finished(look.made)): ModelGeometry {
  const k = new Kit(made?.gait, made?.ghost);
  // The base: a dark disc with the owner's ring, so a unit reads as a piece from every side.
  if (base && look.body !== "ship") k.add(cylinder(0.3, 0.33, 0.045, 24), 0x2e2621, { y: 0.02, solid: 1 }).add(ring(0.315, 0.02), banner, { y: 0.045, rx: HALF, glow: true });
  if (made) {
    // On the map one figure stands for its stack, with room around it: troops are a little larger there.
    k.group({ y: base ? 0.04 : 0, s: base && !look.hero && made.gait.walk !== "fly" ? 1.15 : 1 }, () => made.build(k, banner));
    return k.build();
  }
  const { skin, trim, hero } = look;
  k.group({ y: !base || look.body === "ship" ? 0 : 0.04, s: hero ? 1.18 : 1 }, () => {
    const helmet = hero ? GOLD : 0xaeb6bf;
    switch (look.body) {
      case "spear":
        person(k, skin, banner, { helmet });
        pole(k, 0.86, STEEL);
        shield(k, shade(banner, 1.15));
        break;
      case "halberd":
        person(k, skin, banner, { helmet });
        pole(k, 0.92, STEEL);
        k.add(box(0.13, 0.13, 0.015), STEEL, { x: 0.23, y: 0.82, z: 0.1, rz: 0.3 });
        break;
      case "sword":
        person(k, skin, look.wings ? trim : banner, { helmet: look.wings ? GOLD : helmet });
        k.add(box(0.034, 0.42, 0.012), STEEL, { x: 0.17, y: 0.55, z: 0.14, rx: 0.25 }).add(box(0.12, 0.024, 0.03), GOLD, { x: 0.17, y: 0.34, z: 0.09 });
        if (hero) k.add(cone(0.17, 0.46, 10), trim, { y: 0.32, z: -0.07, s: [1, 1, 0.6] });
        shield(k, shade(banner, 1.15));
        if (look.wings) both((s) => wing(k, s, 0xf6f2e6, 0.6, { y: 0.5, z: -0.08 }));
        break;
      case "hammer":
        person(k, skin, banner);
        k.add(cylinder(0.015, 0.015, 0.46, 6), WOOD, { x: 0.17, y: 0.5, z: 0.12, rx: 0.3 }).add(box(0.09, 0.09, 0.18), 0x8a9098, { x: 0.17, y: 0.72, z: 0.19, rx: 0.3 });
        k.add(cone(0.05, 0.12, 7), shade(trim, 0.7), { y: 0.5, z: 0.06, rx: Math.PI });
        break;
      case "bow":
        person(k, skin, banner, { hood: hero ? trim : shade(banner, 0.7) });
        k.add(ring(0.24, 0.014, Math.PI), WOOD, { x: 0.17, y: 0.38, z: 0.12, rz: -HALF }).add(cylinder(0.004, 0.004, 0.48, 4), 0xf0ead8, { x: 0.17, y: 0.38, z: 0.12 });
        k.add(cylinder(0.04, 0.034, 0.24, 7), WOOD, { x: -0.05, y: 0.45, z: -0.13, rz: 0.4 });
        break;
      case "staff":
        person(k, skin, banner, { robe: true, hood: hero ? trim : shade(banner, 0.75) });
        k.add(cylinder(0.014, 0.014, 0.8, 6), WOOD, { x: 0.17, y: 0.4, z: 0.1 }).add(rock(0.055), 0x9fe0ff, { x: 0.17, y: 0.85, z: 0.1, glow: true });
        if (look.wings) both((s) => wing(k, s, 0xd8f0ff, 0.45, { y: 0.45, z: -0.08 }));
        break;
      case "rider":
        horse(k, skin, banner);
        k.group({ y: 0.26, s: 0.86 }, () => person(k, 0xe0ac7e, banner, { helmet }));
        k.add(cylinder(0.012, 0.012, 0.85, 6), WOOD, { x: 0.16, y: 0.8, z: 0.12, rx: 0.2 }).add(box(0.012, 0.12, 0.19), shade(trim, 1.1), { x: 0.16, y: 1.1, z: 0.08, rx: 0.2 });
        if (look.wings) both((s) => wing(k, s, trim, 0.6, { y: 0.5, z: 0 }));
        break;
      case "wagon":
        k.add(box(0.28, 0.12, 0.42), 0x9a6a3a, { y: 0.17, z: -0.04 }).add(cylinder(0.17, 0.17, 0.42, 14), 0xf0e8d4, { y: 0.27, z: -0.04, rx: HALF });
        both((s) => {
          for (const z of [-0.18, 0.12]) k.add(cylinder(0.09, 0.09, 0.03, 12), 0x5a3a1e, { x: s * 0.17, y: 0.09, z, rz: HALF });
        });
        for (const z of [-0.2, 0.12]) k.add(ring(0.175, 0.014), banner, { y: 0.27, z });
        k.group({ z: 0.27, x: 0.02, s: 0.6 }, () => person(k, skin, banner));
        break;
      case "ship":
        k.group({ s: 0.85 }, () => {
          k.add(cylinder(0.17, 0.1, 0.8, 10), skin, { y: 0.07, rx: HALF, s: [1, 1, 0.75] }).add(cone(0.155, 0.3, 10), skin, { y: 0.1, z: 0.54, rx: HALF, s: [1, 1, 0.75] }).add(box(0.25, 0.03, 0.78), 0xc08a4e, { y: 0.17 });
          k.add(cylinder(0.014, 0.02, 0.85, 7), WOOD, { y: 0.58 }).add(cylinder(0.3, 0.3, 0.5, 4), trim, { y: 0.66, z: 0.05, s: [1, 0.9, 0.12], ry: Math.PI / 4 }).add(box(0.16, 0.1, 0.012), banner, { x: 0.08, y: 1, z: 0 });
          both((s) => {
            for (let i = 0; i < 5; i++) k.add(cylinder(0.008, 0.008, 0.3, 4), 0xc08a4e, { x: s * 0.24, y: 0.05, z: -0.28 + i * 0.14, rz: s * 1.1 });
          });
        });
        break;
      case "airship":
        k.add(ball(0.24, 18), skin, { y: 0.62, s: [0.85, 0.8, 1.7] });
        for (const z of [-0.22, 0, 0.22]) k.add(ring(z === 0 ? 0.2 : 0.174, 0.013), banner, { y: 0.62, z });
        k.add(box(0.2, 0.12, 0.44), trim, { y: 0.25 }).add(box(0.24, 0.028, 0.48), 0xa87542, { y: 0.32 });
        both((s) => {
          for (const z of [-0.16, 0.16]) k.add(cylinder(0.007, 0.007, 0.2, 4), 0x3a2a1a, { x: s * 0.09, y: 0.4, z });
        });
        for (const rz of [0, HALF]) k.add(box(0.026, 0.3, 0.16), banner, { y: 0.62, z: -0.42, rz });
        break;
      case "engine":
        k.add(box(0.3, 0.07, 0.5), skin, { y: 0.14 });
        both((s) => {
          for (const z of [-0.17, 0.17]) k.add(cylinder(0.09, 0.09, 0.035, 12), 0x5a3a1e, { x: s * 0.18, y: 0.09, z, rz: HALF });
          k.add(box(0.03, 0.3, 0.04), skin, { x: s * 0.1, y: 0.3, z: 0.05 });
        });
        k.add(cylinder(0.02, 0.026, 0.6, 7), WOOD, { y: 0.4, z: -0.1, rx: -0.75 }).add(rock(0.075), trim, { y: 0.63, z: -0.3, facet: true }).add(box(0.012, 0.12, 0.18), banner, { x: 0.12, y: 0.5, z: 0.12 });
        break;
      case "dragon":
        dragon(k, look);
        break;
      case "serpent":
        for (let i = 0; i < 22; i++) k.add(ball(0.095 - Math.abs(i - 8) * 0.0025, 9), i % 3 === 0 ? trim : skin, { x: Math.cos(i * 0.5) * 0.17 * (1 - i / 34), z: Math.sin(i * 0.5) * 0.17 * (1 - i / 34), y: 0.07 + Math.max(0, i - 7) * 0.043 });
        k.add(ball(0.11, 10), skin, { y: 0.75, z: 0.07, s: [0.9, 0.75, 1.3] });
        both((s) => k.add(ball(0.018, 6), 0xffd23a, { x: s * 0.06, y: 0.79, z: 0.16, glow: true }));
        break;
      case "beast":
        beast(k, look);
        break;
      case "spider":
        k.add(ball(0.17, 12), skin, { y: 0.24, z: -0.14, s: [1, 0.85, 1.2] }).add(ball(0.11), shade(skin, 1.2), { y: 0.2, z: 0.1 }).add(box(0.08, 0.02, 0.2), trim, { y: 0.385, z: -0.14 });
        both((s) => {
          for (let i = 0; i < 4; i++) k.group({ x: s * 0.07, y: 0.2, z: 0.14 - i * 0.07, ry: s * (i - 1.5) * 0.4 }, () => k.add(cylinder(0.014, 0.018, 0.24, 5), skin, { x: s * 0.1, y: 0.07, rz: -s * 1 }).add(cylinder(0.008, 0.014, 0.3, 5), skin, { x: s * 0.26, y: 0.01, rz: s * 0.45 }));
          k.add(ball(0.018, 6), 0xff4a3a, { x: s * 0.04, y: 0.25, z: 0.19, glow: true });
        });
        break;
      case "bird":
        k.add(ball(0.14, 12), skin, { y: 0.42, s: [0.85, 1, 1.3] }).add(ball(0.09), skin, { y: 0.6, z: 0.15 }).add(cone(0.035, 0.11, 6), GOLD, { y: 0.58, z: 0.26, rx: HALF }).add(cone(0.08, 0.3, 5), shade(skin, 0.7), { y: 0.38, z: -0.28, rx: -HALF, s: [1, 1, 0.4] });
        both((s) => {
          k.add(cylinder(0.018, 0.014, 0.26, 5), GOLD, { x: s * 0.06, y: 0.16 }).add(ball(0.015, 6), trim, { x: s * 0.05, y: 0.63, z: 0.21, glow: true });
          wing(k, s, shade(skin, 0.85), 0.7, { y: 0.48, z: 0.02 });
        });
        k.add(cone(0.03, 0.09, 4), trim, { y: 0.7, z: 0.13 });
        break;
      case "giant":
        giant(k, look);
        break;
      case "elemental":
        for (let i = 0; i < 7; i++) k.add(ring(0.08 + i * 0.026, 0.035), i % 2 ? trim : skin, { x: Math.sin(i) * 0.04, z: Math.cos(i) * 0.04, y: 0.1 + i * 0.1, rx: HALF + Math.sin(i * 2) * 0.15, glow: i % 2 === 0 });
        k.add(ball(0.08), trim, { y: 0.85 });
        break;
      case "wraith":
        k.add(cone(0.19, 0.62, 10), skin, { y: 0.4 }).add(ball(0.095), skin, { y: 0.66 }).add(cone(0.115, 0.2, 9), shade(skin, 0.75), { y: 0.74, z: -0.03 });
        both((s) => k.add(ball(0.018, 6), trim, { x: s * 0.035, y: 0.67, z: 0.088, glow: true }).add(cone(0.05, 0.28, 7), skin, { x: s * 0.17, y: 0.46, z: 0.08, rz: s * 0.9 + Math.PI, rx: 0.3 }));
        break;
      case "demon":
        demon(k, look);
        break;
      case "island":
        k.add(cone(0.36, 0.42, 9), skin, { y: 0.3, rx: Math.PI, facet: true }).add(cylinder(0.37, 0.35, 0.07, 9), trim, { y: 0.52, facet: true });
        both((s) => k.add(cylinder(0.02, 0.025, 0.12, 6), WOOD, { x: s * 0.13, y: 0.61, z: s * 0.07 }).add(rock(0.09, 1), shade(trim, 0.8), { x: s * 0.13, y: 0.72, z: s * 0.07, facet: true }));
        break;
    }
  });
  return k.build();
}

export function house(k: Kit, x: number, z: number, s: number, roof: number, turn: number): void {
  k.group({ x, z, s, ry: turn }, () => {
    k.add(box(0.2, 0.14, 0.15), 0xe6d8bd, { y: 0.07 });
    // A cylinder with three sides is the gable roof.
    k.group({ y: 0.18, ry: HALF, s: [1, 0.85, 1] }, () => k.add(cylinder(0.125, 0.125, 0.23, 3), roof, { rx: HALF, ry: 0, rz: 0, facet: true }));
    k.add(box(0.045, 0.075, 0.01), 0x54371f, { y: 0.038, z: 0.077 }).add(box(0.032, 0.032, 0.01), LIGHT, { x: 0.062, y: 0.085, z: 0.077, glow: true }).add(box(0.032, 0.032, 0.01), LIGHT, { x: -0.062, y: 0.085, z: 0.077, glow: true });
  });
}

export function turret(k: Kit, x: number, z: number, r: number, h: number, roof: number): void {
  k.add(cylinder(r, r * 1.12, h, 12), STONE, { x, y: h / 2, z }).add(cylinder(r * 1.22, r * 1.08, h * 0.12, 12), 0xcbc6bb, { x, y: h, z }).add(cone(r * 1.35, r * 2.5, 12), roof, { x, y: h + r * 1.4, z });
  around(3, r * 1.02, (dx, dz, a) => k.add(box(r * 0.35, r * 0.6, 0.02), LIGHT, { x: x + dx, y: h * 0.72, z: z + dz, ry: HALF - a, glow: true }), HALF);
}
