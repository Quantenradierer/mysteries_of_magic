// Very-high-detail Shadowblades (~8x geometric resolution): masked dark elf assassin with large
// glowing crimson eyes, 24-sided swept pointed ears, 48-sided pleated banner face mask, 56-sided
// peaked hood and 52-sided cowl, billowing 42x21 folded cloak, baldric with throwing knives,
// articulated 52-sided riveted pauldrons, streaming scarf tails, banner leg sash, 48-sided
// leather-braced limbs, and twin 20-sided curved sabres.
import { type BufferGeometry, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, point } from "../body";
import { DARK_ELVES } from "../dark-elves";
import type { Finished } from "../finished";
import { baldric } from "../sets";
import { both, GOLD, pauldron, shade, withLeg } from "../soldier";

const M = DARK_ELVES.m;
const SKIN = DARK_ELVES.skin;
const BLACK = 0x46415a;
const TUNIC_TRIM = shade(BLACK, 1.35);
const LEGS = shade(BLACK, 0.92);
const BOOTS = shade(BLACK, 0.8);
const BELT = 0x6a5f86;
const DARK_STEEL = 0x44415a;
const DARK_LEATHER = 0x3e384e;
const SILVER = 0xc9b8ea;
const HOOD_TRIM = 0x7a6d9c;
const STEEL_BLUE = 0xd9d6f2;
const EDGE = 0xf1effb;
const SHINE = DARK_ELVES.gear?.shine ?? 1.15;

const STANCE = {
  handR: [-0.72, -0.36, 0.5] as V3,
  handL: [0.72, -0.36, 0.5] as V3,
  elbowR: [-0.8, -0.8, -0.6] as V3,
  elbowL: [0.8, -0.8, -0.6] as V3,
  feet: { left: 0.055, right: -0.05 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.55) - 0.25);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Very-high-detail dark elf hooded head with glowing crimson eyes, long ears, and pleated banner mask. */
function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.068, 0.01], w: 0.04, h: 0.044 },
            { at: [0, -0.02, 0.006], w: 0.06, h: 0.062 },
            { at: [0, 0.03, 0.002], w: 0.062, h: 0.063 },
          ],
          18,
        ),
        { sides: 44, ends: ["open", "open"] },
      ),
      SKIN,
    );

    both((s) => {
      // Fierce large glowing crimson eyes with bright core + dark slit brows.
      k.add(new SphereGeometry(0.0165, 24, 18), 0xff5a6e, { x: s * 0.026, y: 0.003, z: 0.0625, s: [1.22, 0.72, 0.5], rz: s * 0.3, glow: true });
      k.add(new SphereGeometry(0.0072, 16, 12), 0xffc4ce, { x: s * 0.026, y: 0.003, z: 0.067, s: [1, 0.65, 0.4], glow: true });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.009, 0.014, 0.067], w: 0.0042 },
              { at: [s * 0.044, 0.025, 0.056], w: 0.0045 },
            ],
            10,
          ),
          { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        0x2a2236,
      );
      // Long swept pointed dark-elf ears with helix ridge piercing the hood slits.
      k.add(point([s * 0.056, -0.004, 0.0], [s * 0.114, 0.017, -0.032], [s * 0.176, 0.062, -0.074], 0.021, { flat: 0.38, full: 0.85, sides: 24 }), shade(SKIN, 1.04));
    });

    // Peaked assassin hood and draped shoulder cowl with soft cloth folds + dorsal seam ridge.
    const hood = folds(
      sweep(
        smooth(
          [
            { at: [0, -0.03, -0.024], w: 0.071, h: 0.058 },
            { at: [0, 0.03, -0.008], w: 0.076, h: 0.076 },
            { at: [0, 0.072, -0.004], w: 0.058, h: 0.071 },
            { at: [0, 0.114, -0.028], w: 0.028, h: 0.04 },
            { at: [0, 0.146, -0.074], w: 0.0035, h: 0.0035 },
          ],
          32,
        ),
        { sides: 56, ends: ["open", "open"] },
      ),
      9,
      (y) => (y > 0.06 ? 0.04 : 0.022),
    );
    k.add(hood, BLACK);

    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.124, -0.004], w: 0.102, h: 0.081 },
            { at: [0, -0.082, -0.014], w: 0.067, h: 0.061 },
            { at: [0, -0.02, -0.026], w: 0.071, h: 0.057 },
          ],
          20,
        ),
        { sides: 52, ends: ["open", "open"] },
      ),
      shade(BLACK, 0.88),
    );

    // Violet-silver piped hood brim catching top light.
    k.add(
      sweep(
        smooth(
          [-2.0, -1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5, 2.0].map((a) => ({
            at: [Math.sin(a) * 0.066, 0.012 + Math.cos(a) * 0.058, 0.046 - Math.sin(a) ** 2 * 0.02 + Math.cos(a) * 0.018] as V3,
            w: 0.0075,
          })),
          32,
        ),
        { sides: 20, ends: ["open", "open"], side: [0, 0, 1] },
      ),
      HOOD_TRIM,
    );

    // Pleated owner-colour assassin face mask + darker stitched top border.
    const maskRings = smooth(
      [
        { at: [0, -0.09, 0.02], w: 0.032, h: 0.037 },
        { at: [0, -0.055, 0.018], w: 0.056, h: 0.059 },
        { at: [0, -0.014, 0.012], w: 0.0665, h: 0.0635 },
      ],
      20,
    );
    k.add(
      sweep(
        maskRings.map((r, i) => ({ ...r, w: r.w! * (i % 2 ? 1.018 : 0.992), h: r.h! * (i % 2 ? 1.018 : 0.992) })),
        { sides: 48, ends: ["open", "open"] },
      ),
      (_x, y) => {
        if (y > -0.021) return shade(banner, 0.84);
        return shade(banner, y > -0.05 ? 1.05 : 0.95);
      },
      { crisp: true },
    );
  });
}

/** Very-high-detail dark-elf tunic, quilted leather harness, purple belt with gold buckle, belt pouches, and dagger sheath. */
function buildTrunk(k: Kit): void {
  const { waist, chest, shoulder, unit } = M;
  const hem = waist.y - 0.088 * unit;
  const torn = 0.03 * unit;
  const rings: Ring[] = [
    { at: [0, hem, 0], w: waist.w * 1.42, h: waist.h * 1.46 },
    { at: [0, hem + 0.018 + torn, 0], w: waist.w * 1.38, h: waist.h * 1.4 },
    { at: [0, waist.y - 0.03 * unit, 0], w: waist.w * 1.18, h: waist.h * 1.18 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.04 * unit, h: 0.036 * unit },
  ];
  const g = folds(sweep(smooth(rings, 32), { sides: 64, ends: ["open", "open"], square: 2.3 }), 11, (y) => 0.085 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.08)));
  const p = g.getAttribute("position");
  for (let i = 0; i < 64; i++) if (i % 3) p.setY(i, p.getY(i) + torn * ((i % 3) * 0.5));
  g.computeVertexNormals();
  k.add(g, (_x, y) => (y < hem + 0.025 ? TUNIC_TRIM : BLACK), { crisp: true });

  // Fitted dark leather chest harness straps + front pouch + silver rivets.
  both((s) => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * waist.w * 0.56, waist.y + 0.01, waist.h * 1.02], w: 0.0085, h: 0.0035 },
            { at: [s * chest.w * 0.52, chest.y + 0.01, chest.h * 1.06], w: 0.0095, h: 0.0035 },
            { at: [s * chest.w * 0.48, shoulder.y + 0.008, 0.01], w: 0.0095, h: 0.0035 },
          ],
          12,
        ),
        { sides: 16, ends: ["open", "open"] },
      ),
      DARK_LEATHER,
    );
    k.add(new SphereGeometry(0.0038, 12, 8), SILVER, { x: s * chest.w * 0.52, y: chest.y + 0.005, z: chest.h * 1.12, shine: SHINE });
    k.add(shape.box(0.016, 0.018, 0.011), DARK_LEATHER, { x: s * waist.w * 0.88, y: waist.y - 0.012, z: waist.h * 0.72, ry: s * 0.4 });
    k.add(new SphereGeometry(0.003, 12, 8), SILVER, { x: s * waist.w * 0.94, y: waist.y - 0.01, z: waist.h * 0.78, shine: SHINE });
  });

  // Wide belt with open-frame gold buckle, silver belt studs, collar brooch clasps, and left-hip dagger scabbard.
  k.add(lathe([[1.03, -0.014 * unit], [1.055, 0], [1.03, 0.014 * unit]], 56, { square: 2.3, ends: ["open", "open"] }), BELT, { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.06] });
  for (const a of [-1.4, -1.0, -0.6, 0.6, 1.0, 1.4, 2.0, -2.0, 2.6, -2.6]) {
    k.add(new SphereGeometry(0.0032, 12, 8), SILVER, { x: Math.sin(a) * waist.w * 1.08, y: waist.y, z: Math.cos(a) * waist.h * 1.08, shine: SHINE });
  }
  both((s) => k.add(new SphereGeometry(0.0055, 16, 12), SILVER, { x: s * chest.w * 0.42, y: shoulder.y + 0.016, z: chest.h * 0.96, s: [1, 1, 0.6], shine: SHINE }));
  k.group({ y: waist.y, z: waist.h * 1.12, s: unit }, () => {
    k.add(shape.box(0.032, 0.007, 0.01), GOLD, { y: 0.012, shine: 0.7 });
    k.add(shape.box(0.032, 0.007, 0.01), GOLD, { y: -0.012, shine: 0.7 });
    k.add(shape.box(0.007, 0.024, 0.01), GOLD, { x: -0.013, shine: 0.7 });
    k.add(shape.box(0.007, 0.024, 0.01), GOLD, { x: 0.013, shine: 0.7 });
    k.add(shape.box(0.02, 0.004, 0.006), GOLD, { z: 0.003, shine: 0.7 });
  });
  k.add(
    sweep(
      smooth(
        [
          { at: [-waist.w * 0.96, waist.y - 0.008, 0.002], w: 0.011, h: 0.007 },
          { at: [-waist.w * 1.1, waist.y - 0.095, -0.022], w: 0.005, h: 0.0035 },
        ],
        10,
      ),
      { sides: 20, ends: ["open", 0.0025] },
    ),
    DARK_LEATHER,
  );
  k.add(shape.cone(0.005, 0.018, 16), SILVER, { x: -waist.w * 1.11, y: waist.y - 0.1, z: -0.024, rx: -2.85, rz: -0.15, shine: SHINE });
}

/** Billowing multi-fold cloak, baldric with 3 throwing knives, articulated 2-lame pauldrons, and scarf tails. */
function buildChestGear(k: Kit, banner: number): void {
  const { shoulder, chest, unit } = M;
  const topY = shoulder.y + 0.018 * unit;
  const drop = shoulder.y * 0.72;
  const half = (t: number): number => shoulder.x * (0.82 + 0.5 * t);
  const cols = 42;
  const tSteps = Array.from({ length: 21 }, (_, i) => i / 20);
  const rows = tSteps.map((t) =>
    Array.from({ length: cols }, (_, ci): V3 => {
      const a = -1 + (2 * ci) / (cols - 1);
      const wave = Math.cos(a * Math.PI * 5.5) * (0.005 + 0.017 * t);
      const jag = t === 1 ? (ci % 4 === 1 ? 0.048 : ci % 2 ? 0.022 : 0) : 0;
      return [a * half(t), topY - t * drop - jag, -chest.h * 1.16 - t * 0.062 * unit + a * a * (0.036 + t * 0.022) + wave];
    }),
  );
  k.add(sheet(rows, 0), (_x, py) => ((topY - py) / drop > 0.8 ? BOOTS : BLACK), { crisp: true });
  k.add(sheet(rows.map((r) => [...r].reverse()), 0), shade(BLACK, 0.74), { z: 0.0025 });

  // Diagonal baldric with stitched silver trim + throwing knives.
  const fit = {
    m: M,
    banner,
    handR: STANCE.handR,
    handL: STANCE.handL,
    dress: { tunic: BLACK, sleeve: BLACK, cuff: DARK_LEATHER, legs: LEGS, boots: BOOTS, belt: BELT },
    skin: SKIN,
    foreL: [0, 0, 0] as V3,
    shaft: [0, 0, 0] as V3,
    trunk: 0,
    twoHands: false,
  };
  baldric(k, fit, HOOD_TRIM);

  // Three throwing knives slotted along the front baldric.
  for (const [x, y] of [[-0.36, 0.042], [-0.14, 0.018], [0.08, -0.004]] as const) {
    k.group({ x: x * chest.w, y: chest.y + y, z: chest.h * 1.19, rz: 0.75 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.036, 0], w: 0.0025 },
              { at: [0, 0.004, 0], w: 0.0085, h: 0.0038 },
              { at: [0, 0.032, 0], w: 0.006, h: 0.0045 },
            ],
            10,
          ),
          { sides: 14 },
        ),
        0xc9c4e4,
        { facet: true, shine: 0.85 },
      );
      k.add(shape.box(0.019, 0.004, 0.009), SILVER, { y: 0.005, shine: SHINE });
    });
  }

  // Articulated 2-lame shoulder pauldrons with rolled silver rim & dome rivets.
  both((s) =>
    k.group({ x: s * shoulder.x * 1.04, y: shoulder.y + 0.008, rz: -s * 0.35 }, () => {
      pauldron(k, 0.045, 0.045, DARK_STEEL, SILVER, 52);
      k.add(lathe([[0.046, -0.022], [0.048, -0.013], [0.044, -0.009]], 52, { ends: ["open", "open"] }), DARK_STEEL, { shine: SHINE });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        k.add(new SphereGeometry(0.0038, 12, 8), SILVER, { x: Math.cos(a) * 0.046, y: -0.007, z: Math.sin(a) * 0.046, shine: SHINE });
      }
    }),
  );

  // Wrapped banner collar scarf + two sculpted streaming tails behind the shoulders.
  k.add(
    lathe(
      [
        [0.048, -0.014],
        [0.063, -0.004],
        [0.066, 0.006],
        [0.063, 0.014],
        [0.055, 0.021],
        [0.045, 0.027],
      ],
      56,
      { ends: ["open", "open"] },
    ),
    banner,
    { y: shoulder.y + 0.022, s: [1.16, 1, 1.02] },
  );

  both((s) => {
    const line = smooth(
      [
        { at: [s * 0.02, shoulder.y + 0.026, -0.05], w: 0.023, h: 0.004 },
        { at: [s * 0.052, shoulder.y + 0.031, -0.12], w: 0.024, h: 0.004 },
        { at: [s * 0.085, shoulder.y - 0.012, -0.185], w: 0.02, h: 0.0035 },
        { at: [s * 0.102, shoulder.y - (s > 0 ? 0.03 : 0.062), -0.255], w: 0.012, h: 0.003 },
      ],
      32,
    );
    k.add(sweep(line, { sides: 16, ends: ["open", 0.002], side: [1, 0, 0] }), banner);
  });
}

/** 5-fingered dark-elf hand cleanly holding weapons/hilts. */
function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.027 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 20, 14), SKIN, { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      k.add(
        sweep(
          [0, 0.18, 0.38, 0.55, 0.72, 0.86, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) };
          }),
          { sides: 16, ends: ["open", w * 0.4], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.04),
      );
    };
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.84, 0.22));
    finger(0.55, -0.4, -2.1, 0.9, 0.22, 0.15);
  });
}

/** High-detail curved scimitar with fullered steel-blue blade, swept silver crossguard, leather grip, and pommel. */
function sabre(k: Kit, s: 1 | -1): void {
  const at = (t: number): V3 => [s * (0.1 * t * t - 0.02 * t), 0.035 + t * 0.32, 0];
  const blade = smooth(
    [0, 0.16, 0.34, 0.52, 0.7, 0.86]
      .map((t, i) => ({
        at: at(t),
        w: [0.0165, 0.0185, 0.021, 0.024, 0.0255, 0.019][i]!,
        h: 0.0068,
      }))
      .concat([{ at: at(1), w: 0.002, h: 0.002 }]),
    26,
  );
  k.add(sweep(blade, { sides: 20 }), (_x, _y, z) => (Math.abs(z) < 0.002 ? EDGE : STEEL_BLUE), { facet: true, shine: 0.95 });
  // Raised swept quillon crossguard & wire-wrapped leather grip + pommel.
  k.add(
    sweep(
      smooth(
        [-1, -0.5, 0, 0.5, 1].map((t): Ring => ({ at: [t * 0.04, 0.034 + t * t * 0.009, 0], w: 0.0075, h: 0.011 })),
        20,
      ),
      { sides: 18, ends: [0.003, 0.003], side: [0, 0, 1] },
    ),
    SILVER,
    { shine: SHINE },
  );
  k.add(lathe(Array.from({ length: 19 }, (_, i) => [i % 2 ? 0.0125 : 0.0102, -0.05 + i * 0.0044] as const), 24, { ends: ["open", "open"] }), DARK_LEATHER);
  k.add(new SphereGeometry(0.011, 18, 12), SILVER, { y: -0.056, shine: SHINE });
}

/** 52-sided sculpted arm sleeve + strapped leather forearm vambrace + weapon mount. */
function buildArm(k: Kit, side: 1 | -1, targetRel: V3, hint: V3, hold: (hand: V3) => void): void {
  const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
  const reach = M.upper + M.fore;
  const target: V3 = [shoulder[0] + targetRel[0] * reach, shoulder[1] + targetRel[1] * reach, shoulder[2] + targetRel[2] * reach];
  const { mid, end } = elbow(shoulder, target, M.upper, M.fore, hint);
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });

  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

  k.part(side > 0 ? "armL" : "armR", shoulder, () => {
    k.part(side > 0 ? "foreL" : "foreR", mid, () => {
      k.soft(bent, () => {
        k.add(sweep(smooth([up(-0.14, 0.03), up(0.24, 0.039), up(0.86, 0.031), down(0.24, 0.03)], 24), { sides: 52, ends: ["open", "open"] }), BLACK);
        k.add(
          sweep(
            smooth(
              [
                down(0.14, 0.035),
                down(0.2, 0.037),
                down(0.5, 0.033),
                down(0.82, 0.0255),
                down(0.88, 0.0285),
              ],
              22,
            ),
            { sides: 48, ends: ["open", "open"] },
          ),
          DARK_LEATHER,
        );
        for (const t of [0.28, 0.54, 0.78]) {
          k.add(sweep([down(t - 0.035, 0.0365 - t * 0.008), down(t + 0.035, 0.0365 - t * 0.008)], { sides: 32, ends: ["open", "open"] }), shade(DARK_LEATHER, 0.8));
          const c = down(t, 0.037 - t * 0.008);
          k.add(new SphereGeometry(0.0032, 12, 8), SILVER, { x: c.at[0] + side * c.w, y: c.at[1], z: c.at[2], shine: SHINE });
        }
        k.add(new SphereGeometry(0.035 * M.arm, 28, 18), DARK_LEATHER, { x: mid[0], y: mid[1], z: mid[2] });
      });
      buildHand(k, end, mid);
      hold(end);
    });
  });
}

/** 48-sided dark-elf leg, pointed cuffed boot with buckle, and owner-colour waist sash on left hip. */
function buildLeg(k: Kit, side: 1 | -1, forward: number, banner: number): void {
  const hip: V3 = [side * M.hip.x, M.hip.y, 0];
  const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    k.add(
      sweep(
        smooth(
          [
            { at: lerp(hip, mid, 0.06), w: 0.036 * M.leg },
            { at: lerp(hip, mid, 0.4), w: 0.0385 * M.leg },
            { at: lerp(hip, mid, 0.76), w: 0.0345 * M.leg },
            { at: lerp(hip, mid, 1.05), w: 0.0315 * M.leg },
          ],
          22,
        ),
        { sides: 48, ends: ["open", 0.015 * M.leg] },
      ),
      LEGS,
    );

    if (side > 0) {
      k.follow("legL", withLeg(M, 0.4), () => {
        const sash = smooth(
          [
            { at: [0.02, M.waist.y, M.waist.h * 1.12], w: 0.021, h: 0.0045 },
            { at: [0.026, M.waist.y - 0.055 * M.unit, M.waist.h * 1.54], w: 0.022, h: 0.004 },
            { at: [0.034, M.waist.y - 0.138 * M.unit, M.waist.h * 1.6], w: 0.018, h: 0.0035 },
          ],
          24,
        );
        k.add(sweep(sash, { sides: 16, ends: ["open", 0.0025], side: [1, 0, 0] }), (_x, y) => (y < M.waist.y - 0.115 * M.unit ? shade(banner, 0.85) : banner), { crisp: true });
      });
    } else {
      const strapAt = lerp(hip, mid, 0.46);
      k.add(
        sweep(
          [
            { at: lerp(hip, mid, 0.4), w: 0.04 * M.leg },
            { at: lerp(hip, mid, 0.52), w: 0.04 * M.leg },
          ],
          { sides: 32, ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(shape.box(0.012, 0.016, 0.01), DARK_LEATHER, { x: strapAt[0] - 0.036 * M.leg, y: strapAt[1], z: strapAt[2] });
    }

    k.part(side > 0 ? "shinL" : "shinR", mid, () => {
      const [x, y, z] = end;
      const top: V3 = [mid[0], mid[1] - 0.004, mid[2]];
      const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * M.leg });
      k.add(sweep(smooth([on(-0.14, 0.026), on(0.16, 0.0285), on(0.55, 0.0325, 0.003), on(0.76, 0.0345)], 20), { sides: 44, ends: ["open", "open"] }), BOOTS);
      k.add(sweep(smooth([on(0.7, 0.0375, 0.001), on(0.92, 0.041), on(1.01, 0.0365)], 12), { sides: 44, ends: ["open", "open"] }), shade(BOOTS, 1.25));
      k.add(new SphereGeometry(0.031 * M.leg, 24, 16), DARK_STEEL, { x: mid[0], y: mid[1], z: mid[2] + 0.012 * M.leg, s: [0.95, 1.05, 0.72], shine: SHINE });
      k.add(new SphereGeometry(0.0035, 12, 8), SILVER, { x: mid[0], y: mid[1], z: mid[2] + 0.035 * M.leg, shine: SHINE });
      const buckleAt = on(0.45, 0).at;
      k.add(shape.box(0.011, 0.011, 0.005), SILVER, { x: buckleAt[0], y: buckleAt[1], z: buckleAt[2] + 0.034 * M.leg, shine: SHINE });

      k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
        const shoe = smooth(
          [
            { at: [0, 0.021, -0.029], w: 0.02 * M.leg, h: 0.018 },
            { at: [0, 0.025, 0.004], w: 0.0265 * M.leg, h: 0.022 },
            { at: [0, 0.016, 0.056], w: 0.022 * M.leg, h: 0.014 },
          ],
          20,
        );
        k.add(sweep(shoe, { sides: 36, ends: [0.007, 0.008], square: 2.4 }), shade(BOOTS, 0.85));
      });
    });
  });
}

function build(k: Kit, banner: number): void {
  both((s) => buildLeg(k, s, s > 0 ? STANCE.feet.left : STANCE.feet.right, banner));
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => buildTrunk(k));
    buildChestGear(k, banner);
    k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner));
    buildArm(k, -1, STANCE.handR, STANCE.elbowR, (hand) => {
      k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], s: M.unit }, () => k.group({ rx: 0.34, rz: 0.42 }, () => sabre(k, -1))));
    });
    buildArm(k, 1, STANCE.handL, STANCE.elbowL, (hand) => {
      k.group({ x: hand[0], y: hand[1], z: hand[2], s: M.unit }, () => k.group({ rx: 0.34, rz: -0.42 }, () => sabre(k, 1)));
    });
  });
}

export const shadowblades: Finished = { gait: finished("shadowblades")!.gait, build };
