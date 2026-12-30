// High-detail battlefield house (docs/art/high-detail.md): coursed stone plinth, proud timber framing with
// braces and gable rafters, panelled door with iron straps, leaded windows with hinged shutters, overlapping
// terracotta roof tiles with ridge caps, and a stone-coursed chimney with flue and pot.
import { type BufferGeometry } from "three";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { block, faces, shade } from "../places/parts";
import { lathe, plate, type V3 } from "../shapes";
import { chance, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { townModel } from "../../battle3d/town";

export const low = (_banner: number): ModelGeometry => townModel("house");

const HALF = Math.PI / 2;
const TIMBER = 0x86603f;
const DARK_TIMBER = 0x6a492e;
const PLASTER = 0xf1e5cb;
const FOOT = 0xa8a196;
const LIGHT = 0xffd37a;
const ROOF = 0xc65f42;
const SHUTTER = 0x5f9a86;
const IRON = 0x4f565f;
const BRASS = 0xf0c14e;

const { box, rock } = shape;

/** An open-bottom overlapping roof tile with a slightly arched top ridge and bevelled front lip. 6 triangles. */
function roofTile(w: number, len: number, thick: number): BufferGeometry {
  const hw = w / 2;
  const hl = len / 2;
  const arch = thick * 0.45;
  const fl: V3 = [-hw, 0, hl];
  const fm: V3 = [0, arch, hl];
  const fr: V3 = [hw, 0, hl];
  const bl: V3 = [-hw * 0.94, thick, -hl];
  const bm: V3 = [0, thick + arch * 0.85, -hl];
  const br: V3 = [hw * 0.94, thick, -hl];
  const fl0: V3 = [-hw, -thick * 0.6, hl];
  const fr0: V3 = [hw, -thick * 0.6, hl];
  const fm0: V3 = [0, -thick * 0.25, hl];
  return faces([
    [fl, fm, bm, bl],
    [fm, fr, br, bm],
    [fl0, fm0, fm, fl],
    [fm0, fr0, fr, fm],
  ]);
}

/** Coursed stone blocks along a rectangular plinth perimeter, skipping bottom faces. */
function stonePlinth(k: Kit, w: number, d: number, h: number): void {
  k.add(block(w, h * 0.72, d), shade(FOOT, 0.84));
  // Corner quoins and wall courses along front/back and sides.
  const nx = 5;
  const nz = 3;
  for (const s of [-1, 1]) {
    for (let i = 0; i < nx; i++) {
      const sw = w / nx;
      const x = -w / 2 + (i + 0.5) * sw;
      const sh = h * (0.86 + chance(i, s + 3) * 0.22);
      const sd = 0.022 + chance(i, s + 7) * 0.008;
      k.add(block(sw - 0.006, sh, sd), tone(FOOT, 0.88 + chance(i, s + 11) * 0.2), {
        x,
        z: s * (d / 2 - sd * 0.35),
      });
    }
    for (let i = 1; i < nz - 1; i++) {
      const sz = d / nz;
      const z = -d / 2 + (i + 0.5) * sz;
      const sh = h * (0.86 + chance(i + 10, s + 5) * 0.22);
      const sw = 0.022 + chance(i + 10, s + 9) * 0.008;
      k.add(block(sw, sh, sz - 0.006), tone(FOOT, 0.88 + chance(i + 10, s + 13) * 0.2), {
        x: s * (w / 2 - sw * 0.35),
        z,
      });
    }
  }
}

/** Detailed gable roof along x: courses of overlapping terracotta tiles, ridge caps, bargeboards and rafter tails. */
function tiledRoof(k: Kit, long: number, half: number, rise: number, colour: number): void {
  const slope = Math.hypot(half, rise);
  const pitch = Math.atan2(rise, half);
  const rows = 4;
  const cols = 8;
  const tileW = long / cols;
  const tileLen = slope / rows + 0.024;
  const tileGeo = roofTile(tileW * 0.94, tileLen, 0.014);

  // Under-roof timber soffit board sitting cleanly beneath the tiles.
  for (const s of [-1, 1]) {
    k.add(box(long - 0.022, 0.012, slope - 0.008), DARK_TIMBER, {
      y: rise * 0.5 - 0.004,
      z: s * half * 0.5,
      rx: s * pitch,
    });
  }

  for (const s of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const y = rise * (1 - t) + 0.012;
      const z = s * half * t;
      for (let c = 0; c < cols; c++) {
        const x = -long / 2 + (c + 0.5) * tileW;
        const jitter = (chance(c + r * 13, s + 2) - 0.5) * 0.04;
        const shadeFactor = 0.88 + chance(c * 3 + r, s + 9) * 0.24 + (r % 2 ? 0.04 : -0.02);
        k.add(tileGeo.clone(), tone(colour, shadeFactor), {
          x,
          y,
          z,
          ry: s > 0 ? 0 : Math.PI,
          rx: s * (pitch - 0.08 + jitter * 0.3),
          rz: jitter * 0.35,
        });
      }
    }
    // Exposed rafter tails along the eaves.
    for (let c = 0; c < 5; c++) {
      const x = -long / 2 + 0.055 + (c / 4) * (long - 0.11);
      k.add(box(0.018, 0.016, 0.036), DARK_TIMBER, {
        x,
        y: -0.006,
        z: s * (half - 0.016),
        rx: s * pitch,
      });
    }
  }
  tileGeo.dispose();

  // Bargeboards framing the gable eaves at x = ±long/2.
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) {
      k.add(box(0.016, 0.022, slope + 0.006), TIMBER, {
        x: e * (long / 2 - 0.006),
        y: rise * 0.5 - 0.002,
        z: s * half * 0.5,
        rx: s * pitch,
      });
    }
  }

  // Overlapping semicircular ridge cap tiles along the crest.
  const ridgeCols = 6;
  const rLen = (long + 0.016) / ridgeCols;
  for (let i = 0; i < ridgeCols; i++) {
    const x = -(long + 0.016) / 2 + (i + 0.5) * rLen;
    k.add(
      lathe(
        [
          [0.024, -rLen * 0.52],
          [0.02, rLen * 0.52],
        ],
        6,
        { ends: [i === 0 ? 0 : "open", i === ridgeCols - 1 ? 0 : "open"] },
      ),
      tone(colour, 0.78 + (i % 2) * 0.1),
      {
        x,
        y: rise + 0.013,
        rz: HALF + (i % 2 ? 0.03 : -0.03),
      },
    );
  }
}

/** Framed timber window with glowing leaded glass, sill corbels and hinged sage-green shutters. */
function windowUnit(k: Kit, x: number, y: number, z: number, ry: number): void {
  k.group({ x, y, z, ry }, () => {
    // Glowing recessed glass pane.
    k.add(box(0.074, 0.074, 0.01), LIGHT, { glow: true });
    // Outer frame + cross mullions + diagonal leadwork bars.
    k.add(box(0.088, 0.011, 0.02), TIMBER, { y: 0.04 });
    k.add(box(0.104, 0.014, 0.032), DARK_TIMBER, { y: -0.043 });
    for (const s of [-1, 1]) {
      k.add(box(0.011, 0.076, 0.018), TIMBER, { x: s * 0.04 });
      k.add(box(0.014, 0.014, 0.024), DARK_TIMBER, { x: s * 0.036, y: -0.056, z: 0.003 });
    }
    k.add(box(0.009, 0.072, 0.015), DARK_TIMBER, { z: 0.002 });
    k.add(box(0.072, 0.008, 0.015), DARK_TIMBER, { z: 0.002 });
    // Hinged planked shutters angled slightly open, with iron strap hinges.
    for (const s of [-1, 1]) {
      k.group({ x: s * 0.044, z: 0.005, ry: -s * 0.28 }, () => {
        k.add(box(0.032, 0.084, 0.011), tone(SHUTTER, s > 0 ? 1.04 : 0.94), { x: s * 0.016 });
        for (const hy of [-0.024, 0.024]) {
          k.add(box(0.026, 0.007, 0.014), IRON, { x: s * 0.013, y: hy, shine: 0.6 });
        }
      });
    }
  });
}

export const high = (_banner: number, roof = ROOF): ModelGeometry =>
  scenic((k) => {
    const [w, d, h] = [0.5, 0.36, 0.22];
    const [gw, gd] = [w - 0.01, d - 0.01];

    // Coursed stone foundation plinth.
    stonePlinth(k, w + 0.036, d + 0.036, 0.052);

    // Main plaster body + triangular gable infills.
    k.add(block(gw, h - 0.02, gd), (_x, y) => tone(PLASTER, 0.93 + (y / h) * 0.09), { y: 0.02 });
    k.group({ y: h, ry: HALF }, () => {
      k.add(plate([[-gd / 2, 0], [gd / 2, 0], [0, 0.165]], gw), PLASTER);
    });

    // Proud timber frame: corner posts, intermediate studs, wall-plates, waist rail and diagonal braces.
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        k.add(block(0.038, h, 0.038), DARK_TIMBER, { x: (x * w) / 2, z: (z * d) / 2 });
      }
      // End wallplates, gable tie-beams, king-post and vertical studs.
      k.add(box(0.02, 0.028, d + 0.01), TIMBER, { x: (x * w) / 2, y: h - 0.01 });
      k.add(box(0.02, 0.16, 0.026), DARK_TIMBER, { x: (x * w) / 2, y: h + 0.072 });
      k.add(box(0.016, 0.02, d * 0.6), TIMBER, { x: (x * w) / 2, y: h + 0.07 });
      for (const z of [-0.09, 0.09]) {
        k.add(block(0.016, h - 0.04, 0.02), TIMBER, { x: (x * w) / 2, y: 0.04, z });
      }
    }
    for (const z of [-1, 1]) {
      const gz = (z * d) / 2;
      k.add(box(w + 0.01, 0.028, 0.022), TIMBER, { y: h - 0.01, z: gz });
      k.add(box(w, 0.018, 0.016), DARK_TIMBER, { y: 0.052, z: gz });
      // Diagonal brace at the right end (matching ordinary) + vertical studs framing openings.
      k.add(box(0.024, 0.185, 0.018), TIMBER, { x: 0.19, y: 0.135, z: gz, rz: 0.55 });
      k.add(block(0.02, h - 0.05, 0.016), TIMBER, { x: -0.025, y: 0.05, z: gz });
      k.add(block(0.02, h - 0.05, 0.016), TIMBER, { x: 0.145, y: 0.05, z: gz });
    }

    // Planked oak door with stone architrave, corbelled lintel, two-step stone stoop and iron hardware.
    k.group({ x: -0.12, z: d / 2 }, () => {
      // Two stone steps.
      k.add(block(0.155, 0.024, 0.075), tone(FOOT, 0.96), { z: 0.036 });
      k.add(block(0.128, 0.042, 0.046), tone(FOOT, 1.06), { z: 0.02 });
      // Vertical timber door jambs and chamfered stone lintel.
      for (const s of [-1, 1]) {
        k.add(block(0.022, 0.16, 0.028), DARK_TIMBER, { x: s * 0.054, y: 0.024, z: 0.004 });
      }
      k.add(box(0.14, 0.024, 0.054), tone(FOOT, 1.08), { y: 0.184, z: 0.014 });
      // Four oak door planks.
      for (let i = 0; i < 4; i++) {
        k.add(block(0.023, 0.15, 0.018), tone(0x9b5a34, 0.92 + (i % 2) * 0.14), {
          x: -0.036 + i * 0.024,
          y: 0.028,
          z: 0.006,
        });
      }
      // Iron strap hinges + brass ring handle.
      for (const hy of [0.065, 0.145]) {
        k.add(box(0.075, 0.009, 0.006), IRON, { x: -0.01, y: hy, z: 0.016, shine: 0.65 });
      }
      k.add(rock(0.009), BRASS, { x: 0.034, y: 0.092, z: 0.019, shine: 0.8 });
    });

    // Three detailed windows in the exact same positions as the ordinary house.
    windowUnit(k, 0.065, 0.135, d / 2 + 0.006, 0);
    windowUnit(k, -0.05, 0.135, -d / 2 - 0.006, Math.PI);
    windowUnit(k, w / 2 + 0.006, 0.135, 0, HALF);

    // Tiled gable roof.
    k.group({ y: h - 0.012 }, () => {
      tiledRoof(k, w + 0.1, d / 2 + 0.055, 0.215, roof);
    });

    // Coursed stone chimney with corbelled crown, dark flue and terracotta pot.
    k.group({ x: 0.13, z: -0.085 }, () => {
      k.add(block(0.076, 0.22, 0.076), (_x, y) => tone(0xa99c90, 0.9 + Math.sin(y * 110) * 0.08), { y: 0.285 });
      k.add(block(0.088, 0.016, 0.088), 0xb8aca0, { y: 0.486 });
      k.add(block(0.102, 0.02, 0.102), 0xc7bbb0, { y: 0.496 });
      k.add(box(0.048, 0.005, 0.048), 0x3b332e, { y: 0.515 });
      k.add(lathe([[0.017, 0], [0.019, 0.008], [0.014, 0.022], [0.017, 0.026]], 6, { ends: ["open", "open"] }), tone(roof, 0.88), { y: 0.51 });
    });
  });
