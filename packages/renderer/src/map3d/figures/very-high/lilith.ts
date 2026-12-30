// Very-high-detail Lilith, the witch (~8x geometric resolution): sculpted face with eyelids,
// lash wings, arched witch brows, nostrils, crimson lips, and drop earrings; richly combed
// flowing hair with 96-sided silhouette and 10 curled side tresses per side; interwoven thorny
// gold diadem with 13 thorns and 3 bezel-set rubies; gold-piped spiked fan collar; boned
// corset bodice with gold boning ribs, 6-tier lacing & eyelet rings, and pointed filigree belt
// with linked hip chain; wide owner-colour cloak with gold shoulder clasps; layered-feather
// perched raven with 9 tail blades; 56-sided folded bell sleeves and articulated clawed hands
// with crimson nails and gold ring; deeply pleated 85x28 two-tier gown with gold trim; and
// gnarled vine-wrapped branch staff with thorny vine, chain-hung 6-ribbed gothic lantern,
// and faceted glowing pink crystal.
import { SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, drape, gaze, hair } from "../hero-form";
import { hoop, person, strand } from "../persons";
import { both, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xecd2c6;
const SKIN_SHADE = 0xdcb8a8;
const HAIR = 0x7a3a68;
const HAIR_LIGHT = 0x9b5486;
const HAIR_DARK = 0x5c274d;
const BLACK = 0x453b50;
const BLACK_DARK = 0x322a3c;
const RED = 0xc02c44;
const RED_DARK = 0x8b1b2e;
const PINK = 0xff6ac8;
const PINK_CORE = 0xffd4f4;
const BARK = 0x7d5d4e;
const BARK_DARK = 0x553d32;
const HALF = Math.PI / 2;

const ORD = finished("lilith")!;

const M: Measures = person(1.17, {
  hip: { y: 0.21 },
  shoulder: { x: 0.08, y: 0.37 },
  chest: { y: 0.334, w: 0.07, h: 0.058 },
  waist: { y: 0.268, w: 0.047, h: 0.041 },
  head: { y: 0.476, z: 0.014, r: 0.066 },
  reach: 0.176,
  arm: 0.84,
});

const TWIST = -0.14;
const STANCE = {
  handR: [-0.62, -0.3, 0.5] as V3,
  handL: [0.5, -0.16, 0.56] as V3,
  elbowR: [-0.8, -0.6, -0.4] as V3,
  elbowL: [0.8, -1, -0.3] as V3,
  feet: { left: 0.03, right: -0.02 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // High-res sculpted face & slender neck.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.0185, h: 0.02 },
            { at: [0, -0.064, 0.01], w: 0.038, h: 0.044 },
            { at: [0, -0.024, 0.004], w: 0.062, h: 0.063 },
            { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ],
          36,
        ),
        { sides: 72, ends: [0.004, 0.014] },
      ),
      (_x, y, z) => (y < -0.055 && z < 0.035 ? SKIN_SHADE : SKIN),
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.14, -0.012], w: 0.034 },
            { at: [0, -0.09, -0.008], w: 0.031 },
            { at: [0, -0.05, -0.004], w: 0.03 },
          ],
          20,
        ),
        { sides: 40, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
    );
    // Refined nose bridge, tip & nostril wings.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.013, 0.06], w: 0.0052, h: 0.0052 },
            { at: [0, -0.011, 0.072], w: 0.0085, h: 0.0082 },
            { at: [0, -0.02, 0.075], w: 0.0105, h: 0.0088 },
          ],
          20,
        ),
        { sides: 28, ends: ["open", 0.005] },
      ),
      shade(SKIN, 0.96),
    );
    // Sculpted crimson witch lips (upper cupid's bow + fuller lower lip).
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.018, -0.0445, 0.053], w: 0.0028 },
            { at: [-0.007, -0.044, 0.0595], w: 0.0048, h: 0.0046 },
            { at: [0, -0.046, 0.0605], w: 0.0056, h: 0.0054 },
            { at: [0.007, -0.044, 0.0595], w: 0.0048, h: 0.0046 },
            { at: [0.018, -0.0445, 0.053], w: 0.0028 },
          ],
          24,
        ),
        { sides: 20, ends: [0.002, 0.002], side: [0, 1, 0] },
      ),
      0xb01c3c,
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.015, -0.047, 0.053], w: 0.0022 },
            { at: [0, -0.0495, 0.06], w: 0.0052, h: 0.0046 },
            { at: [0.015, -0.047, 0.053], w: 0.0022 },
          ],
          18,
        ),
        { sides: 16, ends: [0.0015, 0.0015], side: [0, 1, 0] },
      ),
      0x9e1634,
    );

    both((s) => {
      // Nostril wing & cheekbone sculpt.
      k.add(new SphereGeometry(0.0045, 16, 10), shade(SKIN, 0.92), { x: s * 0.0075, y: -0.02, z: 0.068, s: [0.9, 0.8, 1.1] });
      k.add(new SphereGeometry(0.013, 20, 14), SKIN, { x: s * 0.032, y: -0.016, z: 0.044, s: [1.1, 0.8, 0.7] });

      // Smoky mauve eyeshadow, crimson-violet eyes, upper lash-line & heavy upper lid crease.
      k.add(new SphereGeometry(0.0165, 24, 18), 0xa86a92, { x: s * 0.027, y: 0.003, z: 0.0535, s: [1.14, 1, 0.55] });
      gaze(k, s, [0.0275, -0.001, 0.0595], 0.0124, 0x451238, { tall: 1.08 });
      // Upper lid / lash wing giving a fierce narrowed witch gaze.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.014, 0.009, 0.064], w: 0.003 },
              { at: [s * 0.03, 0.014, 0.0625], w: 0.0042 },
              { at: [s * 0.048, 0.012, 0.05], w: 0.0022 },
            ],
            14,
          ),
          { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        0x2a1826,
      );
      // Fierce arched brow (lower near bridge, arched high at mid-brow).
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.01, 0.019, 0.069], w: 0.0045 },
              { at: [s * 0.031, 0.027, 0.065], w: 0.0055 },
              { at: [s * 0.052, 0.02, 0.048], w: 0.0026 },
            ],
            16,
          ),
          { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        0x3a2434,
      );
      // Sculpted ear & dangling gold-and-ruby earring.
      k.add(new SphereGeometry(0.0145, 20, 16), shade(SKIN, 0.94), { x: s * 0.065, y: -0.008, z: -0.004, s: [0.45, 1.05, 0.78] });
      k.add(new TorusGeometry(0.006, 0.0016, 10, 20), GOLD, { x: s * 0.068, y: -0.024, z: -0.002, ry: HALF, shine: 0.85 });
      k.add(new SphereGeometry(0.0055, 16, 12), GOLD, { x: s * 0.068, y: -0.028, z: -0.002, shine: 0.85 });
      k.add(new SphereGeometry(0.0065, 20, 14), RED, { x: s * 0.069, y: -0.043, z: 0.002, s: [0.8, 1.35, 0.6], shine: 0.7 });
    });

    // Richly combed flowing witch hair (96 sides x 44 smooth steps) tapering gracefully down her back.
    hair(
      k,
      [
        { at: [0, -0.275, -0.125], w: 0.095, h: 0.026 },
        { at: [0, -0.18, -0.105], w: 0.124, h: 0.044 },
        { at: [0, -0.09, -0.084], w: 0.112, h: 0.064 },
        { at: [0, -0.015, -0.056], w: 0.092, h: 0.078 },
        { at: [0, 0.046, -0.016], w: 0.079, h: 0.072 },
        { at: [0, 0.098, -0.014], w: 0.032, h: 0.038 },
      ],
      HAIR,
      { sides: 96, steps: 44, depth: 0.16, tips: 0.054, light: 1.22 },
    );

    both((s) => {
      // Signature front lock (pale silver-white on left + bright plum on right) waving cleanly over cheeks/shoulders.
      const frontLock = smooth(
        [
          { at: [s * 0.005, 0.096, 0.022], w: 0.012, h: 0.007 },
          { at: [s * 0.044, 0.07, 0.04], w: 0.019, h: 0.011 },
          { at: [s * 0.076, 0.02, 0.024], w: 0.019, h: 0.011 },
          { at: [s * 0.088, -0.05, 0.018], w: 0.021, h: 0.012 },
          { at: [s * 0.11, -0.125, 0.035], w: 0.018, h: 0.011 },
          { at: [s * 0.102, -0.195, 0.058], w: 0.0025, h: 0.002 },
        ],
        36,
      );
      k.add(sweep(frontLock, { sides: 22, ends: [0.004, 0.002] }), s > 0 ? 0xe6d6e4 : HAIR_LIGHT);

      // 9 finer curled side tresses per side flowing smoothly down along the hair silhouette.
      for (let i = 0; i < 9; i++) {
        const a = 0.5 + i * 0.175;
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const out = 0.116 + (i % 2) * 0.018;
        const wave = (i % 2 ? 1 : -1) * 0.01;
        const pts = smooth(
          [
            { at: [s * x * 0.056, 0.052, z * 0.044 - 0.014], w: 0.011, h: 0.0075 },
            { at: [s * x * 0.084, 0.005, z * 0.056 - 0.026], w: 0.015, h: 0.0095 },
            { at: [s * x * out * 0.85 + s * wave, -0.072, z * 0.056 - 0.054], w: 0.017, h: 0.0105 },
            { at: [s * x * out - s * wave * 0.5, -0.15 - (i % 2) * 0.014, z * 0.054 - 0.076], w: 0.012, h: 0.0075 },
            { at: [s * x * (out + 0.012) + s * wave, -0.22 - (i % 2) * 0.016, z * 0.068 - 0.094], w: 0.002, h: 0.002 },
          ],
          28,
        );
        const tint = i % 3 === 0 ? HAIR_LIGHT : i % 3 === 1 ? HAIR : HAIR_DARK;
        k.add(sweep(pts, { sides: 16, ends: [0.003, 0.0015], side: [z, 0, -s * x] }), tint);
      }
    });

    // Interwoven thorny gold diadem with 13 curved thorns and three bezel-set rubies.
    for (const wave of [1, -1]) {
      k.add(
        sweep(
          Array.from({ length: 57 }, (_, i): Ring => {
            const t = i / 56;
            const a = (t * 2 - 1) * 1.95;
            return {
              at: [Math.sin(a) * 0.082, 0.05 + Math.cos(a) * 0.006 + Math.sin(t * Math.PI * 6) * 0.0035 * wave, Math.cos(a) * 0.075 - 0.006],
              w: 0.0036,
            };
          }),
          { sides: 16, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        GOLD,
        { shine: 0.88 },
      );
    }
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.19;
      const h = i === 0 ? 0.068 : Math.abs(i) === 3 ? 0.052 : Math.abs(i) === 6 ? 0.036 : 0.042;
      k.group({ x: Math.sin(a) * 0.082, y: 0.052 + Math.cos(a) * 0.005, z: Math.cos(a) * 0.075 - 0.006, ry: a, rx: 0.14, rz: -i * 0.07 }, () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0, 0], w: 0.0072 },
                { at: [0, h * 0.5, -0.005], w: 0.0044 },
                { at: [0, h, 0.003], w: 0.001 },
              ],
              18,
            ),
            { sides: 16, ends: ["open", 0.001] },
          ),
          GOLD,
          { shine: 0.88 },
        );
      });
    }
    // Central ruby + two smaller side rubies in chased gold bezels.
    for (const [a, r, s] of [[0, 0.0115, 1], [-0.52, 0.007, 0.72], [0.52, 0.007, 0.72]] as const) {
      k.group({ x: Math.sin(a) * 0.082, y: 0.055 + Math.cos(a) * 0.002, z: Math.cos(a) * 0.076 - 0.006, ry: a }, () => {
        k.add(lathe([[0.012 * s, 0], [0.014 * s, 0.004], [0.01 * s, 0.007]], 28), GOLD, { rx: HALF, shine: 0.85 });
        k.add(new TorusGeometry(0.0115 * s, 0.0018 * s, 10, 24), GOLD, { z: 0.005, shine: 0.88 });
        k.add(new SphereGeometry(r, 20, 14), RED, { z: 0.005, s: [0.8, 1.25, 0.6], shine: 0.72 });
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u } = m;
  // Tight boned black & crimson corset bodice.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y - 0.03, 0], w: waist.w * 1.2, h: waist.h * 1.2 },
          { at: [0, waist.y, 0], w: waist.w, h: waist.h },
          { at: [0, waist.y + 0.04, 0.002], w: waist.w * 1.12, h: waist.h * 1.12 },
          { at: [0, chest.y, 0.006], w: chest.w * 0.98, h: chest.h * 1.08 },
          { at: [0, chest.y + 0.018, 0.004], w: chest.w, h: chest.h * 1.02 },
        ],
        32,
      ),
      { sides: 64, ends: ["open", 0.004], square: 2.1 },
    ),
    (x, _y, z) => (z > 0 && Math.abs(x) < 0.024 ? RED : BLACK),
    { crisp: true },
  );
  both((s) => k.add(new SphereGeometry(0.034, 30, 22), BLACK, { x: s * 0.03, y: chest.y + 0.006, z: chest.h * 0.66, s: [1, 0.9, 0.95] }));

  // Vertical gold boning piping along the crimson front panel & side ribs.
  both((s) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.024, waist.y + 0.005, waist.h * 1.04], w: 0.0024 },
            { at: [s * 0.025, waist.y + 0.04, waist.h * 1.14], w: 0.0024 },
            { at: [s * 0.024, chest.y + 0.014, chest.h * 1.06], w: 0.0022 },
          ],
          16,
        ),
        { sides: 10, ends: [0.001, 0.001] },
      ),
      GOLD,
      { shine: 0.85 },
    );
  });

  // Upper chest & slender shoulders + gold choker with pink crystal pendant.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, chest.y + 0.012, 0.002], w: chest.w * 0.96, h: chest.h * 0.92 },
          { at: [0, shoulder.y + 0.006, 0], w: chest.w * 0.94, h: chest.h * 0.78 },
          { at: [0, shoulder.y + 0.034 * u, 0], w: 0.034 * u, h: 0.032 * u },
        ],
        24,
      ),
      { sides: 52, ends: ["open", "open"] },
    ),
    SKIN,
  );
  k.add(lathe([[1.02, -0.0045], [1.09, 0], [1.02, 0.0045]], 48, { ends: ["open", "open"] }), GOLD, { y: shoulder.y + 0.026 * u, s: [0.042 * u, 1, 0.04 * u], shine: 0.85 });
  k.add(new TorusGeometry(0.0065, 0.0015, 10, 20), GOLD, { y: shoulder.y + 0.022 * u, z: 0.044 * u, shine: 0.88 });
  k.add(shape.gem(0.0065), PINK, { y: shoulder.y + 0.022 * u, z: 0.044 * u, s: [0.9, 1.3, 0.6], glow: true });

  // Gold corset lacing with eyelet torus rings.
  for (let i = 0; i < 6; i++) {
    const y0 = waist.y + 0.009 + i * 0.0115;
    const z0 = waist.h * (1.06 + i * 0.09);
    both((s) => {
      strand(k, [[-s * 0.018, y0, z0], [s * 0.018, y0 + 0.0095, z0 + 0.003]], [0.003, 0.003], GOLD, { flat: 1, sides: 10, side: [0, 1, 0], shine: 0.75 });
      k.add(new TorusGeometry(0.0032, 0.001, 8, 16), GOLD, { x: s * 0.02, y: y0, z: z0, shine: 0.85 });
    });
  }

  // Pointed gold filigree waist belt with central ruby clasp & linked gold hip chain/talisman.
  k.add(
    sweep(
      Array.from({ length: 73 }, (_, i): Ring => {
        const a = (i / 72) * Math.PI * 2;
        return {
          at: [
            Math.sin(a) * waist.w * 1.14,
            waist.y + 0.003 - Math.max(0, Math.cos(a)) ** 4 * 0.026,
            Math.cos(a) * waist.h * (1.16 + Math.max(0, Math.cos(a)) ** 4 * 0.64),
          ],
          w: 0.009,
          h: 0.0064,
        };
      }),
      { sides: 18, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    GOLD,
    { shine: 0.85 },
  );
  k.add(new TorusGeometry(0.0095, 0.0018, 10, 24), GOLD, { y: waist.y - 0.014, z: waist.h * 1.76, shine: 0.88 });
  k.add(new SphereGeometry(0.009, 20, 14), RED, { y: waist.y - 0.014, z: waist.h * 1.78, s: [0.85, 1.3, 0.55], shine: 0.7 });
  // Hanging gold chain links & crescent charm at right hip.
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const cx = -waist.w * (0.98 + t * 0.3);
    const cy = waist.y - 0.006 - t * 0.102;
    const cz = waist.h * (0.62 + t * 0.2);
    k.add(new TorusGeometry(0.0052, 0.0014, 8, 16), GOLD, { x: cx, y: cy, z: cz, ry: (i % 2) * HALF, shine: 0.85 });
  }
  k.add(new SphereGeometry(0.0085, 18, 12), RED, { x: -waist.w * 1.29, y: waist.y - 0.115, z: waist.h * 0.83, s: [0.8, 1.2, 0.5], shine: 0.7 });
}

/** Perched raven on Lilith's left shoulder with layered feather tiers, fanned tail, and talons. */
function buildRaven(k: Kit, m: Measures): void {
  const c = 0x4a4658;
  const cLight = 0x645e78;
  k.group({ x: m.shoulder.x * 1.75, y: m.shoulder.y + 0.056, z: 0.03, ry: 0.35, s: 1.4 }, () => {
    // Sleek sculpted feathered body & head.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.004, -0.052], w: 0.016, h: 0.013 },
            { at: [0, 0.012, -0.012], w: 0.028, h: 0.027 },
            { at: [0, 0.03, 0.02], w: 0.022, h: 0.022 },
            { at: [0, 0.052, 0.03], w: 0.0185, h: 0.0185 },
          ],
          30,
        ),
        { sides: 40, ends: [0.008, 0.014] },
      ),
      (_x, y) => (y > 0.04 ? cLight : c),
      { shine: 0.38 },
    );
    // Fanned tail feathers (9 sculpted overlapping blades).
    for (let i = -4; i <= 4; i++) {
      k.add(
        plate([[-0.0045, 0], [0.0045, 0], [0.0065, -0.072], [0, -0.084], [-0.0065, -0.072]], 0.0032, 0.0012),
        i % 2 ? shade(c, 0.85) : c,
        { x: i * 0.003, y: 0.008, z: -0.044, rx: -HALF + 0.28, ry: i * 0.08 },
      );
    }
    both((s) => {
      // Three layered wing feather tiers.
      k.add(
        sheet(
          [
            [[s * 0.021, 0.034, 0.012], [s * 0.032, 0.012, 0.008]],
            [[s * 0.029, 0.022, -0.03], [s * 0.035, -0.004, -0.028]],
            [[s * 0.012, 0.008, -0.088], [s * 0.014, 0.002, -0.08]],
          ],
          0.005,
        ),
        cLight,
        { shine: 0.3 },
      );
      k.add(
        sheet(
          [
            [[s * 0.023, 0.03, 0.01], [s * 0.03, 0.018, 0.008]],
            [[s * 0.031, 0.022, -0.02], [s * 0.034, 0.006, -0.018]],
            [[s * 0.021, 0.012, -0.056], [s * 0.023, 0.004, -0.052]],
          ],
          0.004,
        ),
        shade(cLight, 1.14),
      );
      // Sharp golden eye & talons gripping shoulder pad.
      k.add(new SphereGeometry(0.0055, 18, 14), 0xffd23c, { x: s * 0.014, y: 0.053, z: 0.042 });
      k.add(new SphereGeometry(0.0025, 12, 10), 0x181014, { x: s * 0.0155, y: 0.053, z: 0.046 });
      k.add(shape.cylinder(0.003, 0.003, 0.028, 14), GOLD, { x: s * 0.01, y: -0.022, z: 0.004 });
      for (const t of [-0.005, 0.005]) {
        k.add(shape.cone(0.0026, 0.014, 12), GOLD, { x: s * 0.01 + t, y: -0.034, z: 0.01, rx: HALF });
      }
    });
    // Curved golden beak.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.054, 0.044], w: 0.0085, h: 0.008 },
            { at: [0, 0.053, 0.064], w: 0.0055, h: 0.005 },
            { at: [0, 0.047, 0.079], w: 0.0015, h: 0.0015 },
          ],
          16,
        ),
        { sides: 20, ends: ["open", 0.001] },
      ),
      GOLD,
      { shine: 0.5 },
    );
  });
}

function buildChestKit(k: Kit, m: Measures, banner: number): void {
  // Deeply folded owner-colour cloak (`part("tail")`) wrapping slightly over shoulders so owner colour reads in front/game/step too.
  const y0 = m.shoulder.y + 0.026 * m.unit;
  const z0 = m.chest.h * 1.12;
  k.part("tail", [0, y0, -z0], () =>
    k.soft(
      (_x, y) => Math.max(0, (y0 - y) / (y0 - 0.05)) ** 1.3,
      () =>
        drape(k, {
          y: y0,
          end: 0.05,
          top: m.shoulder.x * 1.06,
          hem: m.shoulder.x * 2.28,
          z: z0,
          back: 0.155,
          wrap: [m.chest.h * 1.1, m.chest.h * 1.15 + 0.065],
          folds: 15,
          depth: 0.024,
          torn: 0.036,
          colour: banner,
          trim: RED,
          edge: 0.065,
          lining: 0x8c2a48,
        }),
    ),
  );

  // High fan of 13 sculpted black-and-red spiked collar points with gold edge trim, flaring clearly behind cheeks/neck.
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * 1.66;
    const long = 0.132 - Math.abs(i - 6) * 0.007;
    k.group({ x: Math.sin(a) * 0.072, y: m.shoulder.y + 0.024, z: -Math.cos(a) * 0.058 - 0.002, ry: Math.PI - a }, () =>
      k.group({ rx: 0.48 }, () => {
        k.add(
          plate([[-0.019, 0], [0.019, 0], [0.014, long * 0.52], [0, long], [-0.014, long * 0.52]], 0.007, 0.0024),
          (x, y, _z, nrm) => {
            if (Math.abs(x) > 0.011 && y > long * 0.25) return GOLD;
            return nrm.z < -0.5 ? RED : BLACK;
          },
          { crisp: true },
        );
      }),
    );
  }

  // Sculpted shoulder caps, ornate gold-and-banner cloak clasps, and glowing pink chest brooch.
  both((s) => {
    k.add(new SphereGeometry(0.035, 32, 24), BLACK, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.004, s: [1.05, 0.95, 1.05] });
    k.add(lathe([[0.034, -0.004], [0.037, 0], [0.034, 0.004]], 36), RED, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y - 0.006, rz: -s * 0.3 });
    // Cloak clasp on front shoulder.
    k.add(lathe([[0.012, 0], [0.015, 0.003], [0.01, 0.006]], 28), GOLD, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.018, z: m.chest.h * 0.88, rx: HALF - 0.3, shine: 0.85 });
    k.add(new TorusGeometry(0.009, 0.0016, 10, 22), GOLD, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.018, z: m.chest.h * 0.91, rx: -0.3, shine: 0.88 });
    k.add(new SphereGeometry(0.0065, 18, 12), banner, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.018, z: m.chest.h * 0.93, shine: 0.4 });
  });
  k.add(lathe([[0.015, 0], [0.018, 0.004], [0.013, 0.007]], 32), GOLD, { y: m.shoulder.y - 0.008, z: m.chest.h * 0.96, rx: HALF, shine: 0.85 });
  k.add(shape.gem(0.0145), PINK, { y: m.shoulder.y - 0.008, z: m.chest.h * 1.02, s: [0.8, 1.3, 0.6], glow: true });

  buildRaven(k, m);
}

function buildSleeveAndHand(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const u = m.unit;
  const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const long = Math.hypot(...way);
  const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
  const flat = Math.hypot(tx, tz) || 1;
  const [sx, sz] = [tz / flat, -tx / flat];
  const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const wide = 0.068;
  const drop = 0.15;
  const to = 0.74;
  const sides = 56;

  const ring = (t: number, w: number, hang: number): V3[] =>
    Array.from({ length: sides + 1 }, (_, i): V3 => {
      const a = -HALF + (i / sides) * Math.PI * 2;
      const under = Math.max(0, -Math.sin(a)) * hang;
      const [x, y] = [Math.cos(a) * w * (1 - 0.35 * hang - 0.3 * under), Math.sin(a) * w];
      const along = t * long - under * drop * u * 0.35;
      return [from[0] + tx * along + sx * x + up[0] * y, from[1] + ty * along + up[1] * y - under ** 1.3 * drop * u, from[2] + tz * along + sz * x + up[2] * y];
    });
  const rim = ring(to, wide * u, 1);
  k.add(
    sheet(
      [
        ring(-0.12, 0.033 * m.arm, 0),
        ring(0.02, wide * 0.44 * u, 0.1),
        ring(0.16, wide * 0.56 * u, 0.25),
        ring(0.28, wide * 0.66 * u, 0.38),
        ring(0.4, wide * 0.76 * u, 0.52),
        ring(0.52, wide * 0.86 * u, 0.72),
        ring(to - 0.14, wide * 0.94 * u, 0.9),
        rim,
      ],
      0,
    ),
    BLACK,
  );
  k.add(sheet([rim, ring(to - 0.18, wide * 0.65 * u, 0.7), ring(to - 0.32, wide * 0.38 * u, 0.5)], 0), BLACK_DARK);
  k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.0055 * u })), { sides: 16, ends: ["open", "open"], side: [tx, ty, tz] }), RED, { shine: 0.35 });
  // Delicate gold cuff piping slightly inside the crimson border.
  const goldRim = ring(to - 0.04, wide * 0.95 * u, 0.95);
  k.add(sweep(goldRim.map((p): Ring => ({ at: p, w: 0.0024 * u })), { sides: 12, ends: ["open", "open"], side: [tx, ty, tz] }), GOLD, { shine: 0.8 });

  // Sculpted hand with knuckle swells, gold ring & long crimson witch-nails.
  const size = 0.026 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 28, 20), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, nail: boolean, rise = 0): void => {
      const pts = [0, 0.16, 0.32, 0.48, 0.65, 0.82, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const kn = idx === 2 || idx === 4 ? 1.12 : 1;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.25) * kn };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), SKIN);
      if (nail) {
        const last = pts[pts.length - 1]!.at;
        const e = wrist + b;
        k.add(
          sweep(
            [
              { at: last, w: w * 0.65 },
              { at: [last[0] + Math.cos(e) * 0.34, last[1] - 0.07, last[2] + Math.sin(e) * 0.34], w: w * 0.35 },
              { at: [last[0] + Math.cos(e) * 0.68, last[1] - 0.14, last[2] + Math.sin(e) * 0.68], w: 0.04 },
            ],
            { sides: 12, ends: ["open", 0.02], side: [0, 1, 0] },
          ),
          RED,
          { shine: 0.45 },
        );
      }
    };
    if (side > 0) {
      [-0.64, -0.2, 0.22, 0.64].forEach((y, i) => finger(y, 0.45, 2.25 - Math.abs(i - 1.5) * 0.12, 0.96, 0.21, true));
      finger(0.56, -0.3, -1.6, 0.96, 0.22, true, 0.18);
    } else {
      [-0.66, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.7, 3.85 - Math.abs(i - 1.5) * 0.15, 0.85, 0.21, true));
      finger(0.54, -0.4, -2.0, 0.92, 0.22, true, 0.15);
    }
  });
}

function buildGown(k: Kit, m: Measures, side: 1 | -1): void {
  const { waist, hip, leg } = m;
  const top = waist.y - 0.004;
  const wide = 3.35;
  const deep = 3.6;
  const bell = 0.55;
  const fold = 0.1;
  const [w0, w1] = [waist.w * 0.99, Math.max(waist.w * wide, hip.x * 1.35 + 0.045 * leg)];
  const [h0, h1] = [waist.h * 0.99, Math.max(waist.h * deep, 0.05 + 0.04 * leg)];

  // Deeply pleated torn outer black-and-red gown (97 cols x 28 rows per side).
  const cols = 97;
  const down = Array.from({ length: 28 }, (_, i) => {
    const u = i / 27;
    return 1 - u ** 1.15;
  });
  const outerPt = (t: number, a: number, i: number): V3 => {
    const hem = Math.round((a / Math.PI) * 18) % 2 ? 0.032 : 0;
    const long = top - 0.014 - hem * t ** 3;
    const grow = t ** bell;
    const r = 1 - Math.sin((i * Math.PI) / 10) * 1.05 * fold * t;
    return [side * Math.sin(a) ** 0.95 * (w0 + (w1 - w0) * grow) * r, top - t * long, Math.cos(a) * (h0 + (h1 - h0) * grow) * r];
  };
  const outerColour = (t: number, a: number): number => {
    const i = Math.floor((a / Math.PI) * 18);
    if (i === 0 || i === 6 || i === 12) return t > 0.93 ? RED_DARK : RED;
    if (t > 0.96) return GOLD;
    return t > 0.91 ? RED : BLACK;
  };
  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (waist.y - y) / (waist.y - 0.018))) * 0.85,
    () => {
      const rows = down.map((t) => Array.from({ length: cols }, (_, i) => outerPt(t, (i / (cols - 1)) * Math.PI, i)));
      k.add(
        sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0),
        byCell(cols - 1, (j, i) => outerColour((down[j]! + down[j + 1]!) / 2, (((side > 0 ? i : cols - 2 - i) + 0.5) / (cols - 1)) * Math.PI)),
      );

      // Visible lower tier of crimson inner petticoat peeking cleanly below torn hem.
      const innerDown = [1, 0.97, 0.93, 0.89, 0.86];
      const innerCols = 49;
      const innerRows = innerDown.map((t) =>
        Array.from({ length: innerCols }, (_, i): V3 => {
          const a = (i / (innerCols - 1)) * Math.PI;
          const grow = t ** bell;
          return [side * Math.sin(a) ** 0.95 * (w0 + (w1 * 0.86 - w0) * grow), top - t * (top - 0.012), Math.cos(a) * (h0 + (h1 * 0.86 - h0) * grow)];
        }),
      );
      k.add(sheet(side > 0 ? innerRows : innerRows.map((r) => r.reverse()), 0), RED_DARK);
    },
  );
}

function buildFoot(k: Kit, _m: Measures, [x, y, z]: V3): void {
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.024, z], w: 0.022, h: 0.02 },
          { at: [x * 1.06, y - 0.027, z + 0.036], w: 0.023, h: 0.017 },
          { at: [x * 1.09, y - 0.029, z + 0.072], w: 0.019, h: 0.013 },
          { at: [x * 1.12, y - 0.034, z + 0.112], w: 0.004, h: 0.005 },
        ],
        24,
      ),
      { sides: 32, ends: [0.008, 0.006] },
    ),
    (_px, py) => (py > y - 0.022 ? GOLD : RED),
    { crisp: true },
  );
}

function buildWeapon(k: Kit, handR: V3, m: Measures): void {
  const foot = -handR[1] / m.unit + 0.014;
  // Gnarled crooked witch-wood staff with twisted creeping vine, side twigs, thorns, and crimson ribbon.
  const mainPts: readonly V3[] = [
    [0.014, foot, 0.006],
    [-0.012, foot * 0.68, 0],
    [0.014, foot * 0.34, 0.004],
    [0, 0, 0],
    [-0.012, 0.1, 0.002],
    [0.016, 0.19, 0],
    [-0.012, 0.275, 0],
    [0.004, 0.345, 0.006],
    [0.05, 0.38, 0.012],
    [0.094, 0.36, 0.016],
    [0.102, 0.315, 0.018],
  ];
  const mainRadii = [0.011, 0.014, 0.0125, 0.0135, 0.0155, 0.0135, 0.016, 0.015, 0.0125, 0.01, 0.003];
  const staffRings = smooth(
    mainPts.map((at, i) => ({ at, w: mainRadii[i]!, h: mainRadii[i]! * 0.9 })),
    72,
  );
  const barkPaint: Paint = (_x, y, z) => (Math.sin(y * 80 + z * 95) > 0.15 ? BARK : BARK_DARK);
  k.add(sweep(staffRings, { sides: 32, ends: [0.006, 0.002] }), barkPaint);
  // Spiralling thorny vine wrapped around the upper shaft.
  const vineRings: Ring[] = staffRings.slice(18, 60).map((r, i) => {
    const a = i * 0.36;
    return {
      at: [r.at[0] + Math.cos(a) * (r.w + 0.002), r.at[1], r.at[2] + Math.sin(a) * (r.h! + 0.002)],
      w: 0.0036 - i * 0.00004,
    };
  });
  k.add(sweep(vineRings, { sides: 14, ends: [0.002, 0.002] }), BARK_DARK);

  // Twisted branch offshoots & crimson ribbon tied below the crook.
  strand(k, [[-0.014, 0.27, 0], [-0.052, 0.312, -0.006], [-0.056, 0.36, -0.004]], [0.011, 0.008, 0.002], barkPaint, { flat: 1, sides: 18 });
  strand(k, [[0.014, 0.185, 0], [0.048, 0.218, 0.012], [0.062, 0.238, 0.018]], [0.009, 0.005, 0.0015], barkPaint, { flat: 1, sides: 16 });
  strand(k, [[-0.008, 0.09, 0.002], [-0.034, 0.122, -0.008]], [0.008, 0.002], barkPaint, { flat: 1, sides: 14 });
  strand(k, [[0.004, 0.335, 0.006], [-0.012, 0.295, -0.008], [-0.02, 0.245, -0.014]], [0.0065, 0.007, 0.002], RED, { flat: 0.35, sides: 14 });
  // Leather grip wrap.
  k.add(lathe([[0.0155, -0.035], [0.0165, 0.035]], 32), RED_DARK);

  // Hanging gothic six-ribbed gold lantern with glowing multifaceted pink crystal (`part("spark")`).
  k.group({ x: 0.092, y: 0.262, z: 0.016 }, () => {
    hoop(k, 0.013, 0.004, GOLD, { y: 0.054 }, 36);
    k.add(lathe([[0.036, 0.021], [0.028, 0.03], [0.016, 0.038], [0.005, 0.046]], 36, { ends: ["open", 0.003] }), GOLD, { shine: 0.85 });
    k.add(lathe([[0.02, -0.049], [0.036, -0.036], [0.036, -0.029]], 36, { ends: [0.008, 0] }), GOLD, { shine: 0.85 });
    k.add(shape.cone(0.0075, 0.018, 16), GOLD, { y: -0.057, rx: Math.PI, shine: 0.85 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      k.add(shape.cylinder(0.0028, 0.0028, 0.056, 14), GOLD, { x: Math.cos(a) * 0.032, y: -0.004, z: Math.sin(a) * 0.032, shine: 0.78 });
    }
    k.part("spark", [0, -0.004, 0], () => {
      k.add(shape.rock(0.0255, 2), PINK, { y: -0.004, glow: true });
      k.add(new SphereGeometry(0.015, 24, 16), PINK_CORE, { y: -0.004, glow: true });
    });
  });
}

function buildLilith(k: Kit, banner: number): void {
  const m = M;
  const reach = m.upper + m.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);

  // Legs (right then left, matching soldier.ts with robe: true).
  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildGown(k, m, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end));
    });
  });

  // Chest -> tail (cloak), head, arms -> weapon -> spark.
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: TWIST }, () => {
      buildChestKit(k, m, banner);
      k.group({ ry: -TWIST }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (h: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(
                sweep(
                  smooth(
                    [
                      { at: lerp(shoulder, mid, -0.16), w: 0.029 * m.arm },
                      { at: lerp(shoulder, mid, 0.2), w: 0.0385 * m.arm },
                      { at: lerp(shoulder, mid, 0.86), w: 0.03 * m.arm },
                      { at: lerp(mid, end, 0.14), w: 0.033 * m.arm },
                      { at: lerp(mid, end, 0.88), w: 0.054 * m.arm },
                    ],
                    36,
                  ),
                  { sides: 48, ends: [0.014 * m.arm, -0.03 * m.arm] },
                ),
                BLACK,
              );
            });
            buildSleeveAndHand(k, m, end, mid, side);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (hand) => {
        k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: m.unit }, () => buildWeapon(k, hands.R, m)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const lilith: Finished = {
  gait: ORD.gait,
  build: (k, banner) => buildLilith(k, banner),
};
