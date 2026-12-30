import { TorusGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { featureModel } from "../places";
import {
  around,
  blend,
  block,
  crystal,
  drum,
  faces,
  GOLD,
  ground,
  HALF,
  outward,
  pitched,
  shade,
  spire,
  still,
  TAU,
} from "../places/parts";
import { lathe, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("tower")!;
export const high = (_banner: number): ModelGeometry => still(wizardTower);

/** A gothic lancet window with ivory stone jambs, sill and glowing violet pane. */
function lancetWindow(k: Kit, y: number, z: number, ry: number, w = 0.013, h = 0.056): void {
  k.group({ ry }, () => {
    k.group({ y, z, rx: -0.05 }, () => {
      // Stone sill & side jambs
      k.add(block(w * 2.8, 0.008, 0.012), 0xf6eedb, { y: -0.006, z: 0.002 });
      for (const s of [-1, 1]) {
        k.add(block(0.0055, h * 0.72, 0.009), 0xede2ca, { x: s * (w + 0.0025), z: 0.001 });
      }
      // Glowing pointed lancet glass
      k.add(
        faces([[[-w, 0, 0.002], [w, 0, 0.002], [w, h * 0.68, 0.002], [0, h, 0.002], [-w, h * 0.68, 0.002]]]),
        (_px, py) => blend(0x9a64ff, 0xe8d0ff, py / h),
        { glow: true },
      );
    });
  });
}

function wizardTower(k: Kit): void {
  ground(k, 0.34, 0xa9a27c, { sides: 18, top: 0.03, wild: 0.03 });

  // Stone approach steps at the front leading up to the porch threshold.
  for (let i = 0; i < 3; i++) {
    k.add(
      block(0.14 - i * 0.012, 0.034, 0.068 - i * 0.012),
      (_x, y) => shade(0xd8ccb4, y > 0.025 ? 1.06 : 0.9),
      { y: i * 0.028, z: 0.255 - i * 0.034 },
    );
  }

  // Ashlar masonry ivory paint with subtle course banding.
  const ivory: Paint = (x, y, z) => {
    const course = Math.floor(y / 0.065);
    const mortar = Math.abs((y % 0.065) - 0.0325) > 0.029 ? 0.93 : 1;
    const blockTint = 0.97 + 0.05 * Math.sin(Math.atan2(z, x) * 6 + course * 2.1);
    return shade(blend(0xc9bda8, 0xfdf6e6, Math.min(1, Math.max(0, y / 0.55))), mortar * blockTint);
  };

  // Stepped 16-sided plinth base with crisp bevelled ledges.
  k.add(
    lathe(
      [
        [0.264, 0.0],
        [0.26, 0.056],
        [0.248, 0.062],
        [0.218, 0.064],
        [0.214, 0.106],
        [0.202, 0.112],
        [0.168, 0.114],
      ],
      14,
      { ends: ["open", "open"] },
    ),
    ivory,
    { facet: true },
  );

  // Main tapered tower shaft flaring into the corbelled upper gallery.
  k.add(
    lathe(
      [
        [0.166, 0.1],
        [0.142, 0.21],
        [0.126, 0.31],
        [0.116, 0.44],
        [0.112, 0.56],
        [0.114, 0.7],
        [0.145, 0.735],
        [0.172, 0.762],
        [0.172, 0.805],
      ],
      14,
      { ends: ["open", 0] },
    ),
    ivory,
  );

  // 12 carved stone corbel brackets supporting the upper gallery overhang.
  around(12, 0.142, (x, z, a) => {
    k.add(
      sweep(
        [
          { at: [0, 0, -0.014], w: 0.011, h: 0.012 },
          { at: [0, 0.036, 0.008], w: 0.014, h: 0.018 },
        ],
        { sides: 4, ends: ["open", 0.003], turn: Math.PI / 4 },
      ),
      0xefe4ce,
      { x, y: 0.706, z, ry: outward(a) },
    );
  });

  // Raised gold spiral moulding climbing the shaft, set with glowing violet cabochons.
  const radius = (y: number): number =>
    (y < 0.3 ? 0.166 - ((y - 0.1) / 0.2) * 0.04 : 0.126 - ((y - 0.3) / 0.26) * 0.014) + 0.005;
  const steps = Array.from({ length: 16 }, (_, i) => i / 15);
  k.add(
    sweep(
      steps.map((t) => {
        const a = t * TAU * 1.5 + 2;
        const y = 0.165 + t * 0.45;
        const r = radius(y);
        return { at: [Math.cos(a) * r, y, Math.sin(a) * r] as V3, w: 0.008, h: 0.009 };
      }),
      { sides: 4, ends: [0.005, 0.005], side: [0, 1, 0] },
    ),
    GOLD,
    { shine: 0.65 },
  );
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const a = t * TAU * 1.5 + 2;
    const y = 0.165 + t * 0.45;
    const r = radius(y) + 0.008;
    k.add(shape.gem(0.0075), 0xd4a8ff, { x: Math.cos(a) * r, y, z: Math.sin(a) * r, glow: true });
  }

  // Ornate front porch with bevelled violet gable roof, stone pilasters and glowing arched portal.
  k.group({ y: 0.1, z: 0.152 }, () => {
    k.add(block(0.11, 0.145, 0.055), 0xf4ead4);
    for (const s of [-1, 1]) {
      k.add(block(0.018, 0.152, 0.018), 0xfff8ea, { x: s * 0.048, z: 0.025 });
    }
    k.add(
      pitched(0.092, 0.064, 0.126, 1, false, 0.008),
      (_x, py) => blend(0x5b34b0, 0x9b76f0, Math.max(0, py / 0.064)),
      { y: 0.142, z: 0.01, ry: HALF, shine: 0.25 },
    );
    k.add(crystal(0.01, 0.026, 4, 0.6), GOLD, { y: 0.2, z: 0.024, shine: 0.7 });
    k.add(
      faces([[[-0.031, 0, 0], [0.031, 0, 0], [0.031, 0.076, 0], [0, 0.118, 0], [-0.031, 0.076, 0]]]),
      (_x, py) => blend(0x8852eb, 0xd8b8ff, py / 0.118),
      { y: 0.01, z: 0.029, glow: true },
    );
  });

  // Five framed lancet windows spiralling up the shaft.
  for (const [a, y] of [[1.1, 0.42], [2.3, 0.55], [4.7, 0.36], [5.6, 0.56], [3.6, 0.45]] as const) {
    lancetWindow(k, y, radius(y) - 0.001, outward(a));
  }

  // Upper 12-sided lantern drum with 6 stone pilasters, 6 tall arched glowing windows, and 6 corner turret pinnacles.
  k.add(drum(0.112, 0.107, 0.15, 12, true), ivory, { y: 0.8 });
  around(6, 0.114, (x, z, a) => {
    k.add(block(0.016, 0.14, 0.016), 0xf6eedb, { x, y: 0.805, z, ry: outward(a) });
  }, HALF + TAU / 12);
  around(6, 0.112, (x, z, a) => {
    k.add(
      faces([[[-0.018, 0, 0], [0.018, 0, 0], [0.018, 0.068, 0], [0, 0.092, 0], [-0.018, 0.068, 0]]]),
      (_px, py) => blend(0xb484ff, 0xf2e4ff, py / 0.092),
      { x, y: 0.825, z, ry: outward(a), glow: true },
    );
  }, HALF);

  // Six corner turret pinnacles sitting on the gallery ledge.
  around(
    6,
    0.158,
    (x, z) =>
      k.group({ x, y: 0.8, z }, () => {
        k.add(drum(0.015, 0.013, 0.036, 6, true), 0xf4ead4);
        k.add(spire(0.018, 0.062, 6), (_px, py) => blend(0x522ea8, 0xb896ff, py / 0.062), { y: 0.034, shine: 0.25 });
        k.add(shape.gem(0.006), GOLD, { y: 0.098, shine: 0.7 });
      }),
    Math.PI / 6,
  );

  // Stepped amethyst witch-spire roof with bevelled gold eave collar and spire tip.
  k.add(
    lathe(
      [
        [0.168, 0],
        [0.142, 0.04],
        [0.148, 0.043],
        [0.106, 0.098],
        [0.111, 0.102],
        [0.056, 0.22],
      ],
      14,
      { ends: ["open", 0.17] },
    ),
    (_x, y) => {
      const step = Math.abs(y - 0.041) < 0.005 || Math.abs(y - 0.1) < 0.005 ? 0.85 : 1;
      return shade(blend(0x4a279c, 0xb896ff, Math.min(1, y / 0.36)), step);
    },
    { y: 0.935, shine: 0.28 },
  );
  k.add(lathe([[0.172, -0.004], [0.174, 0.006], [0.168, 0.014]], 14, { ends: ["open", "open"] }), GOLD, { y: 0.93, shine: 0.65 });
  k.add(lathe([[0.014, 0], [0.006, 0.025]], 6, { ends: ["open", 0.01] }), GOLD, { y: 1.31, shine: 0.7 });

  // Radiant arcane star and nested astrolabe rings crowning the spire.
  k.group({ y: 1.4, glow: true }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.075, 0], w: 0.002, h: 0.002 },
          { at: [0, 0, 0], w: 0.032, h: 0.032 },
          { at: [0, 0.078, 0], w: 0.002, h: 0.002 },
        ],
        { sides: 4, ends: ["open", "open"] },
      ),
      0xfff6c0,
      { glow: true },
    );
    k.add(
      sweep(
        [
          { at: [-0.056, 0, 0], w: 0.002, h: 0.002 },
          { at: [0, 0, 0], w: 0.02, h: 0.02 },
          { at: [0.056, 0, 0], w: 0.002, h: 0.002 },
        ],
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xfff2a8,
      { glow: true },
    );
    k.add(new TorusGeometry(0.088, 0.0085, 5, 18).rotateX(HALF - 0.35), GOLD, { glow: true });
    k.add(new TorusGeometry(0.066, 0.0055, 4, 14).rotateX(HALF + 0.45).rotateY(0.6), 0xffe480, { glow: true });
  });
}
