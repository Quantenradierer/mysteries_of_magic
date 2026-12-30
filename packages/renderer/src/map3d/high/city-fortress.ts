// High-detail fortress (docs/art/high-detail.md): rock citadel with carved stairs, hexagonal curtain wall, arched
// gatehouse, keep with corbelled battlements and turrets, wizard's tower with arcane crystal, and foothill cottages.
import { TorusGeometry } from "three";
import type { Kit, ModelGeometry, Paint } from "../kit";
import { cityModel } from "../places";
import { still } from "../places/parts";
import {
  around,
  blend,
  block,
  cottageHi,
  crystal,
  faces,
  flagHi,
  fortressRockHi,
  gardenTreeHi,
  GOLD,
  gothicWindow,
  ground,
  HALF,
  IRON,
  lathe,
  LIGHT,
  outward,
  panel,
  pitched,
  shade,
  shape,
  smooth,
  sweep,
  TAU,
  teethHi,
  tiles,
  towerHi,
} from "./cities-shared";

export const limit = 8000;
export const low = (banner: number): ModelGeometry => cityModel("fortress", banner);

export function buildFortress(k: Kit, banner: number): void {
  const roof = shade(banner, 0.95);
  ground(k, 0.485, 0x9fa06c, { sides: 34, seed: 39, wild: 0.02 });
  fortressRockHi(k);

  const wall: Paint = (_x, y) => blend(0xa49d90, 0xded9cc, y / 0.16);
  k.group({ y: 0.17 }, () => {
    // Hexagonal curtain wall with 6 corbelled round towers and front gatehouse.
    const r = 0.31;
    around(
      6,
      r,
      (x, z, a, i) => {
        towerHi(k, x, z, 0.055, 0.27, roof, { sides: 10, corbels: 6 });
        const b = a + TAU / 12;
        const far = r * Math.cos(TAU / 12);
        k.group({ x: Math.cos(b) * far, z: Math.sin(b) * far, ry: outward(b) }, () => {
          const segW = r * 0.98;
          k.add(block(segW, 0.04, 0.048), 0x928b7e);
          k.add(block(segW, 0.17, 0.04), wall);
          k.add(block(r * 0.82, 0.014, 0.054), 0xe8e2d4, { y: 0.15 });
          teethHi(k, r * 0.8, 0.17, 0.009, 5, 0xe4dfd2, 0.023);
          if (i !== 1) {
            // Outer wall buttresses, corbels under parapet, arrow slits, and protruding ashlar stones.
            for (const s of [-1, 1]) {
              k.add(block(0.022, 0.138, 0.014), 0xc7c0b0, { x: s * 0.09, z: 0.022 });
              k.add(panel(0.007, 0.048), 0x2c2622, { x: s * 0.045, y: 0.075, z: 0.021 });
              k.add(panel(0.013, 0.054), 0xdad3c3, { x: s * 0.045, y: 0.072, z: 0.0205 });
            }
            for (const cx of [-0.09, -0.03, 0.03, 0.09]) {
              k.add(block(0.012, 0.018, 0.012), 0xb8b0a0, { x: cx, y: 0.132, z: 0.023 });
            }
            for (const [bx, by, bw] of [[-0.02, 0.042, 0.034], [0.025, 0.105, 0.032], [-0.055, 0.11, 0.028]] as const) {
              k.add(block(bw, 0.016, 0.005), 0xccc5b5, { x: bx, y: by, z: 0.021 });
            }
            return;
          }
          // Projecting front gatehouse with buttresses, studded arch gate, portcullis, lamps, and hanging banners.
          k.add(block(0.154, 0.23, 0.078), wall);
          k.add(block(0.166, 0.015, 0.092), 0xe8e2d4, { y: 0.216 });
          teethHi(k, 0.15, 0.231, 0.028, 4, 0xe4dfd2, 0.024);
          for (const gx of [-0.055, -0.018, 0.018, 0.055]) k.add(block(0.013, 0.02, 0.014), 0xbab2a2, { x: gx, y: 0.196, z: 0.042 });
          for (const s of [-1, 1]) {
            k.add(block(0.022, 0.21, 0.014), 0xcbc4b4, { x: s * 0.064, z: 0.039 });
            k.add(shape.gem(0.007), LIGHT, { x: s * 0.05, y: 0.12, z: 0.044, glow: true });
          }
          k.add(
            faces([[[-0.044, 0, 0], [0.044, 0, 0], [0.044, 0.085, 0], [0.025, 0.122, 0], [-0.025, 0.122, 0], [-0.044, 0.085, 0]]]),
            0xcfc8b8,
            { z: 0.0395 },
          );
          k.add(
            faces([[[-0.034, 0, 0], [0.034, 0, 0], [0.034, 0.08, 0], [0.019, 0.11, 0], [-0.019, 0.11, 0], [-0.034, 0.08, 0]]]),
            0x5b3a22,
            { z: 0.0405 },
          );
          // Portcullis iron bars across upper arch + oak door seam.
          for (const px of [-0.02, -0.007, 0.007, 0.02]) k.add(panel(0.003, 0.042), IRON, { x: px, y: 0.062, z: 0.0414 });
          for (const x of [-0.011, 0.011]) k.add(panel(0.0035, 0.1), 0x2c1c12, { x, z: 0.0412 });
          k.add(panel(0.066, 0.007), IRON, { y: 0.052, z: 0.0412 });
          for (const s of [-1, 1]) {
            k.add(block(0.03, 0.005, 0.006), GOLD, { x: s * 0.058, y: 0.2, z: 0.041, shine: 0.6 });
            k.add(
              faces([[[-0.013, 0.03, 0], [0, 0.01, 0], [0.013, 0.03, 0], [0.013, 0.13, 0], [-0.013, 0.13, 0]]]),
              banner,
              { x: s * 0.058, y: 0.072, z: 0.0405, glow: true },
            );
          }
        });
      },
      0,
    );

    // Central keep: battered plinth, corner quoins, corbelled parapet, inner roof cap, and two slim turrets.
    k.group({ x: -0.045, z: -0.03 }, () => {
      k.add(block(0.212, 0.04, 0.182), 0x9b9486);
      k.add(block(0.2, 0.4, 0.17), (_x, y) => blend(0xaaa396, 0xece7da, y / 0.36));
      for (const cy of [0.135, 0.265]) k.add(block(0.208, 0.01, 0.178), 0xded7c8, { y: cy });
      // Corner pilaster buttresses.
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(block(0.022, 0.37, 0.022), 0xdad3c4, { x: sx * 0.092, z: sz * 0.078 });
      // Corbelled parapet & crenellations on all 4 sides.
      k.add(block(0.216, 0.022, 0.186), 0xe8e2d4, { y: 0.375 });
      for (const sx of [-0.075, -0.025, 0.025, 0.075]) for (const sz of [-0.088, 0.088]) k.add(block(0.014, 0.024, 0.016), 0xcac2b2, { x: sx, y: 0.352, z: sz });
      for (const s of [0.078, -0.078]) teethHi(k, 0.2, 0.397, s, 5, 0xe8e3d6, 0.024);
      for (const s of [0.09, -0.09]) k.group({ ry: HALF }, () => teethHi(k, 0.1, 0.397, s, 2, 0xe8e3d6, 0.024));
      // Small roofed keep cap on top of the battlements.
      k.add(block(0.11, 0.024, 0.09), 0xe2dbcc, { y: 0.395 });
      k.group({ y: 0.415 }, () => k.add(pitched(0.125, 0.042, 0.105, 2, false, 0.008), tiles(roof, 0.042, 2, 0xe2dbcc), { crisp: true }));
      // Framed glowing windows on front & back.
      for (const [x, y] of [[-0.055, 0.26], [0, 0.26], [0.055, 0.26], [-0.055, 0.16], [0.055, 0.16]] as const) {
        gothicWindow(k, 0.022, 0.046, 0xd8d1c2, { x, y, z: 0.086 });
      }
      for (const [x, y] of [[-0.045, 0.27], [0.045, 0.27], [0, 0.17]] as const) {
        gothicWindow(k, 0.022, 0.046, 0xd8d1c2, { x, y, z: -0.086, ry: Math.PI });
      }
    });
    towerHi(k, -0.145, 0.05, 0.046, 0.5, roof, { peak: 2.8, sides: 10, corbels: 6 });
    towerHi(k, 0.06, 0.06, 0.042, 0.44, roof, { peak: 2.8, sides: 10, corbels: 6 });

    // Wizard's Grand Tower with golden rings, arched cyan windows, corbels, and floating arcane crystal.
    k.group({ x: 0.08, z: -0.07 }, () => {
      k.add(
        lathe(
          [[0.094, 0], [0.073, 0.39], [0.068, 0.61], [0.102, 0.675], [0.104, 0.72]],
          16,
          { ends: ["open", 0] },
        ),
        (_x, y) => (y > 0.66 ? 0xf6f0e2 : blend(0xb8b0a2, 0xefe9dc, y / 0.6)),
      );
      around(8, 0.084, (cx, cz, a) => k.add(block(0.015, 0.045, 0.022), 0xdad2c2, { x: cx, y: 0.625, z: cz, ry: outward(a) }));
      for (const [y, w] of [[0.4, 0.077], [0.695, 0.107]] as const) {
        k.add(lathe([[w, 0], [w, 0.016]], 16, { ends: ["open", "open"] }), GOLD, { y, shine: 0.65 });
      }
      k.add(
        lathe(
          [[0.128, 0], [0.096, 0.056], [0.101, 0.06], [0.072, 0.122], [0.076, 0.126], [0.044, 0.184], [0.022, 0.225]],
          16,
          { ends: ["open", 0.07] },
        ),
        (_x, y) => {
          const band = Math.floor(y / 0.055) % 2 ? 0.94 : 1.06;
          return shade(blend(shade(roof, 0.84), shade(roof, 1.24), y / 0.28), band);
        },
        { y: 0.717 },
      );
      // 4 glowing cyan dormer windows around the wizard's roof.
      for (const a of [0.3, 1.85, 3.4, 4.95]) {
        k.group({ ry: a }, () => {
          k.group({ y: 0.74, z: 0.082 }, () => {
            k.add(block(0.022, 0.026, 0.026), 0xf0e8d6);
            k.add(pitched(0.03, 0.018, 0.03, 2, true, 0.004), tiles(roof, 0.018, 2, 0xf0e8d6), { y: 0.024, ry: HALF, crisp: true });
            k.add(panel(0.012, 0.016), 0x9fe8ff, { y: 0.005, z: 0.0135, glow: true });
          });
        });
      }
      for (const [y, z] of [[0.3, 0.0785], [0.47, 0.0725], [0.56, 0.0705]] as const) {
        for (const ry of [0, 2.1, 4.2]) {
          k.group({ ry }, () => gothicWindow(k, 0.024, 0.054, 0xe8e0cf, { y, z, rx: -0.03 }, 0x9fe8ff));
        }
      }
      // Golden 3-claw crown holding the glowing arcane crystal + tilted golden orbit ring.
      for (let i = 0; i < 3; i++) {
        k.group({ y: 1.0, ry: i * 2.1 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.012, 0.004], w: 0.0065 },
                  { at: [0, 0.028, 0.044], w: 0.006 },
                  { at: [0, 0.074, 0.032], w: 0.0022 },
                ],
                5,
              ),
              { sides: 5, ends: ["open", "open"] },
            ),
            GOLD,
            { shine: 0.7 },
          );
        });
      }
      k.add(crystal(0.031, 0.088, 6, 0.45), 0xc8f4ff, { y: 1.012, glow: true });
      k.add(new TorusGeometry(0.05, 0.004, 4, 16), GOLD, { y: 1.052, rx: 1.15, rz: 0.35, shine: 0.7 });
    });
  });

  // Stone lantern posts at the foot of the stairs + foothill rock outcrops.
  for (const s of [-1, 1]) {
    k.group({ x: s * 0.076, y: 0.01, z: 0.455 }, () => {
      k.add(block(0.024, 0.04, 0.024), 0xb8b0a0);
      k.add(shape.gem(0.009), LIGHT, { y: 0.048, glow: true });
    });
  }
  for (const [rx, rz, rs] of [[-0.27, -0.34, 0.045], [0.28, -0.32, 0.04], [-0.41, 0.18, 0.038], [0.4, 0.16, 0.036]] as const) {
    k.add(shape.rock(rs, 0), 0x8e867a, { x: rx, y: 0.015, z: rz, s: [1.3, 0.75, 1.1], ry: rx * 10, facet: true });
  }

  // Foothill cottages & trees round the crag.
  for (const [i, [x, z, a, w]] of (
    [
      [-0.31, 0.3, 0.7, 0.13],
      [0.33, 0.285, -0.7, 0.12],
      [-0.432, 0.03, 1.5, 0.11],
      [0.432, -0.02, -1.5, 0.12],
    ] as const
  ).entries()) {
    cottageHi(
      k,
      { x: x * 0.98, y: 0.02, z: z * 0.98, ry: -a },
      { w, d: 0.09, h: 0.066, rise: 0.075, roof, chimney: w === 0.12, seed: 80 + i },
    );
  }
  for (const [x, z, h] of [
    [-0.2, 0.41, 0.13],
    [0.4, 0.17, 0.13],
    [-0.4, -0.18, 0.15],
    [0.3, -0.35, 0.14],
    [-0.12, -0.44, 0.13],
  ] as const) {
    k.group({ y: 0.01 }, () => gardenTreeHi(k, x, z, h, 0x5f8f3c));
  }
  flagHi(k, banner, 0.8, { x: -0.1, z: -0.08 }, 0.22);
}

export const high = (banner: number): ModelGeometry => still((k) => buildFortress(k, banner));
