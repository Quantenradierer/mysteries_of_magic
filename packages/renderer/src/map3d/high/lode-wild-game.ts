// High-detail wild game lode: standing stag with multi-tined antlers and grazing doe with muscled limbs, hooves, cupped ears, eyes, and grazing grass tuft.
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { featureModel } from "../places";
import { blend, crystal, shade, still } from "../places/parts";
import { sheet, smooth, sweep, type V3 } from "../shapes";

/** Sculpted deer: standing stag with antlers or smaller grazing doe. */
function deer(k: Kit, stag: boolean): void {
  const coat: Paint = (_x, y, z) => {
    if (y < 0.2) return 0xe8cfa4;
    if (z < -0.135 && y > 0.23) return 0xf2e4c8;
    return y > 0.285 ? 0xa96c32 : 0xc07f42;
  };

  // Smoothly muscled barrel chest, tapered flank, and haunches.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.256, -0.152], w: 0.024, h: 0.03 },
          { at: [0, 0.254, -0.105], w: 0.055, h: 0.063 },
          { at: [0, 0.242, -0.03], w: 0.051, h: 0.053 },
          { at: [0, 0.244, 0.052], w: 0.055, h: 0.064 },
          { at: [0, 0.264, 0.112], w: 0.041, h: 0.058 },
        ],
        9,
      ),
      { sides: 10, ends: [0.02, 0.02] },
    ),
    coat,
  );

  // Articulated legs: upper thigh/shoulder, hock/knee, cannon bone, fetlock, and cloven hoof sunk to -0.015.
  for (const s of [-1, 1]) {
    for (const hind of [true, false]) {
      const z = hind ? -0.105 : 0.08;
      const legPaint: Paint = (_x, y) => (y < 0.018 ? 0x453020 : y < 0.12 ? 0xb98050 : y > 0.2 ? 0xc07f42 : 0xc88b52);
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.032, 0.252, z], w: hind ? 0.027 : 0.024, h: hind ? 0.045 : 0.035 },
              { at: [s * 0.038, 0.168, z + (hind ? 0.014 : 0.005)], w: 0.018, h: hind ? 0.024 : 0.018 },
              { at: [s * 0.037, 0.1, z - (hind ? 0.024 : -0.002)], w: 0.0105, h: 0.0125 },
              { at: [s * 0.037, 0.024, z + 0.001], w: 0.0095, h: 0.011 },
              { at: [s * 0.037, -0.015, z + 0.004], w: 0.011, h: 0.014 },
            ],
            6,
          ),
          { sides: 6, ends: ["open", "open"] },
        ),
        legPaint,
      );
    }
  }

  // Smooth arched neck with pale throat patch.
  const head: V3 = stag ? [0, 0.44, 0.17] : [0, 0.09, 0.26];
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.268, 0.09], w: 0.037, h: 0.052 },
          { at: [0, (head[1] + 0.29) / 2, stag ? 0.135 : 0.195], w: 0.026, h: 0.035 },
          { at: [head[0], head[1], head[2] - 0.01], w: 0.023, h: 0.027 },
        ],
        6,
      ),
      { sides: 9, ends: ["open", 0] },
    ),
    (_x, y, z) => {
      if (stag && z > 0.11 && y < 0.42) {
        const t = Math.min(1, Math.max(0, (z - 0.11) / 0.04)) * Math.min(1, Math.max(0, (0.42 - y) / 0.06)) * Math.min(1, Math.max(0, (y - 0.255) / 0.045));
        return blend(0xc07f42, 0xe8cfa4, t);
      }
      return 0xc07f42;
    },
  );

  // Sculpted head: brow, tapered muzzle, dark nose pad, glossy eyes, cupped ears, and branching antlers.
  k.group({ x: head[0], y: head[1], z: head[2], rx: stag ? 0 : 0.7 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.008, -0.032], w: 0.027, h: 0.026 },
            { at: [0, 0.004, 0.01], w: 0.029, h: 0.028 },
            { at: [0, -0.004, 0.042], w: 0.021, h: 0.02 },
            { at: [0, -0.014, 0.086], w: 0.013, h: 0.012 },
          ],
          5,
        ),
        { sides: 9, ends: [0.01, 0.005] },
      ),
      (_x, y, z) => (z > 0.072 ? 0x3b2619 : y < -0.014 ? 0xe6cda0 : 0xc98a4c),
    );

    for (const s of [-1, 1]) {
      // Dark glossy eye.
      k.add(shape.gem(0.0068), 0x1e1510, { x: s * 0.0215, y: 0.0085, z: 0.021, s: [0.65, 0.95, 0.95], shine: 0.9 });

      // Cupped ear with paler inner lining.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.016, 0.016, -0.018], w: 0.008, h: 0.005 },
              { at: [s * 0.042, 0.034, -0.028], w: 0.014, h: 0.006 },
              { at: [s * 0.068, 0.042, -0.034], w: 0.004, h: 0.003 },
            ],
            4,
          ),
          { sides: 6, ends: ["open", 0.004], side: [0, 0, 1] },
        ),
        (_px, _py, pz) => (pz > -0.025 ? 0xebd3ad : 0xc98a4c),
      );

      if (!stag) continue;

      // Antler burr at skull crown.
      k.add(crystal(0.012, 0.014, 6, 0.2), 0x9b8362, { x: s * 0.015, y: 0.02, z: -0.01, rz: -s * 0.3 });
      // Swept curved antler main beam.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.014, 0.022, -0.01], w: 0.0095 },
              { at: [s * 0.048, 0.064, -0.03], w: 0.009 },
              { at: [s * 0.078, 0.105, -0.046], w: 0.008 },
              { at: [s * 0.088, 0.158, -0.03], w: 0.0065 },
              { at: [s * 0.084, 0.206, -0.008], w: 0.0035 },
            ],
            6,
          ),
          { sides: 5, ends: ["open", 0.009] },
        ),
        (_px, py) => (py < 0.05 ? 0xd9c6a0 : 0xf6ead0),
      );
      // Brow tine, bez tine, and royal crown fork.
      k.add(crystal(0.0065, 0.065, 5, 0.7), 0xf6ead0, { x: s * 0.026, y: 0.038, z: -0.014, rx: 1.05, rz: -s * 0.2 });
      k.add(crystal(0.007, 0.088, 5, 0.7), 0xf6ead0, { x: s * 0.052, y: 0.07, z: -0.03, rx: 0.85 });
      k.add(crystal(0.0068, 0.085, 5, 0.7), 0xf6ead0, { x: s * 0.078, y: 0.122, z: -0.042, rz: -s * 0.72, rx: 0.2 });
      k.add(crystal(0.0055, 0.065, 5, 0.75), 0xf8eed8, { x: s * 0.086, y: 0.156, z: -0.026, rz: -s * 0.4, rx: -0.45 });
    }
  });

  // Short upright white-edged tail.
  k.add(crystal(0.017, 0.058, 6, 0.5), (_px, _py, pz) => (pz < 0 ? 0xfbf4e4 : 0xc07f42), { y: 0.266, z: -0.152, rx: -0.9 });
}

function buildWildGame(k: Kit): void {
  k.group({ x: -0.03, z: 0.02, ry: 0.75 }, () => deer(k, true));
  k.group({ x: 0.08, z: -0.13, ry: 1.9, s: 0.78 }, () => deer(k, false));

  // Small grass tuft at the grazing doe's muzzle.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add(
      sheet([
        [[-0.005, -0.005, 0], [0.005, -0.005, 0]],
        [[-0.004, 0.024, 0.012], [0.004, 0.024, 0.012]],
        [[0, 0.048, 0.026], [0.001, 0.048, 0.026]],
      ], 0),
      i % 2 ? 0x5c9640 : 0x4b8036,
      { x: 0.23, z: -0.18, ry: a },
    );
  }
  void shade;
}

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("wild-game")!;
export const high = (_banner: number): ModelGeometry => still(buildWildGame);
