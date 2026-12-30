// High-detail Clansfolk race body (docs/art/high-detail.md): sculpted square-jawed head with fierce brows,
// combed copper-red mane and full drooping moustache, layered fur mantle with combed pelt locks and bronze clasps,
// folded tunic with laced V-placket and fur hem, studded belt and hip pouch, bracered hands, and fur-cuffed boots.
import { fineRoundShield, hornedHelmet } from "./fine-gear";
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { CLANSFOLK } from "../figures/clansfolk";
import { inHead, ragged, rosy } from "../figures/body";
import { pelt, tone } from "../figures/pelt";
import { both, type Dress, type EquipmentSet, type Measures, type Race, shade, soldier, withLeg, STEEL } from "../figures/soldier";

export const limit = 6500;

/** A body on its own: bare hands and head, plain clothes (copied from map3d/catalogue.ts). */
const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const TAU = Math.PI * 2;
const SKIN = CLANSFOLK.skin;
const HAIR = 0xb5521f;
const FUR = 0x8d7a6a;
const FUR_DARK = 0x6b5b4e;
const FUR_LIGHT = 0xa89583;
const BRONZE = 0xb98a4a;
const LEATHER = 0x7a5232;
const DARK_LEATHER = 0x563822;
const CREAM = 0xe8d9be;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Rings of mail: light and dark links in turn, for sets that give mail sleeves. */
const links = (colour: number, cell = 0.006, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

/** Splits a symmetric skirt geometry (with vertices along x = 0) into left (+x) and right (-x) halves. */
function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

/** Presses natural cloth folds into a skirt sweep. */
function folds(g: BufferGeometry, count: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * count + Math.sin(a * 2) * 0.5) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Combed hair/mane sweep whose lock depth grows gently from the crown down to ragged pointed tips. */
function sculptedMane(k: Kit, rings: readonly Ring[], colour: number, sides: number, ends: readonly [number | "open", number | "open"], maxDeep = 0.12, tips = 0.015): void {
  const g = sweep(rings, { sides, ends });
  const p = g.getAttribute("position") as BufferAttribute;
  const furrows = new Set<string>();
  const last = Math.max(1, rings.length - 1);
  rings.forEach(({ at: [x, , z] }, j) => {
    // Keep the crown smooth and deepen the locks towards the hanging ends.
    const t = 1 - j / last;
    const deep = maxDeep * (0.25 + 0.75 * t);
    for (let i = 0; i < sides; i++) {
      const n = j * sides + i;
      const f = i % 2 ? 1 - deep : 1 + deep * 0.3;
      p.setX(n, x + (p.getX(n) - x) * f);
      p.setZ(n, z + (p.getZ(n) - z) * f);
      if (j === 0) p.setY(n, p.getY(n) + (i % 2 ? tips : -tips));
      if (i % 2 && t > 0.2) furrows.add([p.getX(n), p.getY(n), p.getZ(n)].join());
    }
  });
  g.computeVertexNormals();
  const [light, dark] = [shade(colour, 1.08), shade(colour, 0.76)];
  k.add(g, (x, y, z) => (furrows.has([x, y, z].join()) ? dark : light));
}

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    const rich = covered !== "helmet";
    const craniumSides = covered === "none" ? 16 : 12;
    // Sculpted square-jawed head with strong brow and muscular neck.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.016], w: 0.03, h: 0.025 },
            { at: [0, -0.064, 0.011], w: 0.056, h: 0.048 },
            { at: [0, -0.026, 0.004], w: 0.064, h: 0.063 },
            { at: [0, 0.02, 0], w: 0.0675, h: 0.067 },
            ...(covered === "none" ? [{ at: [0, 0.058, -0.004] as const, w: 0.052, h: 0.054 }] : []),
          ],
          rich ? 8 : 6,
        ),
        { sides: craniumSides, ends: [0.006, covered === "none" ? 0.014 : "open"] },
      ),
      rosy(SKIN),
    );
    if (rich) {
      k.add(
        sweep(
          [
            { at: [0, -0.128, -0.012], w: 0.041, h: 0.038 },
            { at: [0, -0.052, -0.004], w: 0.036, h: 0.034 },
          ],
          { sides: 10, ends: ["open", "open"] },
        ),
        shade(SKIN, 0.88),
      );
    }

    // Broad sculpted nose with bridge, nostrils and flared tip.
    k.add(
      sweep(
        [
          { at: [0, 0.014, 0.061], w: 0.007, h: 0.0065 },
          { at: [0, -0.01, 0.072], w: 0.0095, h: 0.01 },
          { at: [0, -0.024, 0.075], w: 0.0135, h: 0.011 },
          { at: [0, -0.031, 0.066], w: 0.009, h: 0.007 },
        ],
        { sides: 7, ends: ["open", 0.002] },
      ),
      shade(SKIN, 0.96),
    );
    if (rich) {
      both((s) => k.add(new SphereGeometry(0.0058, 6, 4), shade(SKIN, 0.93), { x: s * 0.0105, y: -0.0245, z: 0.067 }));
      if (covered === "none") {
        both((s) => k.add(new SphereGeometry(0.0155, 7, 5), shade(SKIN, 0.92), { x: s * 0.065, y: -0.006, z: -0.002, s: [0.46, 1.05, 0.78] }));
      }
    }

    // Lower lip / chin cleft subtly peeking below the moustache.
    k.add(
      sweep(
        [-0.015, -0.005, 0, 0.005, 0.015].map((x) => ({
          at: [x, -0.053 + Math.abs(x) * 0.08, 0.057 - x * x * 12] as V3,
          w: Math.abs(x) > 0.01 ? 0.0014 : 0.0032,
        })),
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xb67258,
    );

    // Eyes with upper eyelid shadow, sclera, steel-blue iris, pupil, and heavy furrowed red brows.
    both((s) => {
      if (rich) {
        k.add(new SphereGeometry(0.0112, 8, 6), 0xf0e9dc, { x: s * 0.0265, y: -0.002, z: 0.0565, s: [1.05, 0.85, 0.55] });
        k.add(new SphereGeometry(0.008, 7, 5), 0x3b5873, { x: s * 0.026, y: -0.002, z: 0.0602, s: [0.92, 0.96, 0.5] });
        k.add(new SphereGeometry(0.0052, 6, 4), 0x16110f, { x: s * 0.026, y: -0.002, z: 0.0622, s: [0.92, 0.96, 0.45] });
        k.add(shape.gem(0.0028), 0xffffff, { x: s * 0.026 + 0.0034, y: 0.002, z: 0.0642 });
        // Upper eyelid fold to keep the gaze fierce rather than wide-eyed.
        k.add(
          sweep(
            [
              { at: [s * 0.014, 0.005, 0.061], w: 0.0032, h: 0.0035 },
              { at: [s * 0.027, 0.007, 0.0635], w: 0.0038, h: 0.0035 },
              { at: [s * 0.04, 0.003, 0.056], w: 0.0028, h: 0.003 },
            ],
            { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
          ),
          shade(SKIN, 0.86),
        );
        // Thick angry brow lock angling down toward the nose bridge.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.007, 0.011, 0.066], w: 0.006, h: 0.005 },
                { at: [s * 0.028, 0.019, 0.0645], w: 0.0075, h: 0.0055 },
                { at: [s * 0.05, 0.019, 0.049], w: 0.0045, h: 0.004 },
              ],
              5,
            ),
            { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
          ),
          HAIR,
        );
      } else {
        k.add(shape.gem(0.0115), 0x221a18, { x: s * 0.026, y: 0.001, z: 0.0585, s: [0.85, 1.3, 0.6] });
      }

      // Lush drooping clansfolk moustache joined smoothly under the nose.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.036, 0.068], w: 0.009, h: 0.0075 },
              { at: [s * 0.018, -0.041, 0.065], w: 0.0115, h: 0.009 },
              { at: [s * 0.037, -0.058, 0.056], w: 0.0105, h: 0.008 },
              { at: [s * 0.046, -0.088, 0.048], w: 0.007, h: 0.0055 },
              { at: [s * 0.047, -0.108, 0.045], w: 0.002, h: 0.002 },
            ],
            8,
          ),
          { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        (_x, y) => (y < -0.07 ? shade(HAIR, 1.18) : shade(HAIR, 1.08)),
      );
    });

    // Small chin tuft under the lip for rugged character.
    k.add(
      sweep(
        [
          { at: [0, -0.063, 0.056], w: 0.013, h: 0.006 },
          { at: [0, -0.081, 0.046], w: 0.008, h: 0.005 },
        ],
        { sides: 6, ends: [0.002, 0.002] },
      ),
      shade(HAIR, 0.92),
    );

    // Swept copper-red mane down to the shoulder blades.
    const top =
      covered === "helmet"
        ? [{ at: [0, 0.02, -0.02] as const, w: 0.079, h: 0.059 }]
        : covered === "hair"
          ? [{ at: [0, 0.024, -0.014] as const, w: 0.068, h: 0.058 }]
          : [
              { at: [0, 0.03, -0.012] as const, w: 0.075, h: 0.068 },
              { at: [0, 0.065, -0.004] as const, w: 0.064, h: 0.066 },
              { at: [0, 0.089, -0.004] as const, w: 0.028, h: 0.032 },
            ];
    const maneRings = smooth(
      [
        { at: [0, -0.172, -0.068], w: 0.044, h: 0.018 },
        { at: [0, -0.115, -0.06], w: 0.083, h: covered === "helmet" ? 0.042 : 0.032 },
        { at: [0, -0.03, -0.034], w: 0.08, h: covered === "helmet" ? 0.056 : 0.05 },
        ...top,
      ],
      covered === "helmet" ? 5 : 8,
    );
    sculptedMane(k, maneRings, HAIR, covered === "helmet" ? 8 : 16, [0.012, covered === "helmet" ? "open" : 0.004], 0.12, 0.015);

    if (covered === "none") {
      // Side hair locks tucked neatly behind the temples below the headband so the band stays unbroken.
      both((s) =>
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.068, 0.022, 0.022], w: 0.012, h: 0.009 },
                { at: [s * 0.074, -0.02, 0.005], w: 0.015, h: 0.011 },
                { at: [s * 0.076, -0.076, -0.008], w: 0.013, h: 0.009 },
                { at: [s * 0.066, -0.118, 0.002], w: 0.003, h: 0.003 },
              ],
              5,
            ),
            { sides: 6, ends: [0.002, 0.002], side: [0, 0, 1] },
          ),
          shade(HAIR, 1.04),
        ),
      );
      // Stitched leather headband with bronze brow-clasp, fitting cleanly over the crown hair.
      k.add(
        lathe(
          [
            [0.074, 0.02],
            [0.0785, 0.024],
            [0.0785, 0.036],
            [0.074, 0.04],
          ],
          18,
          { ends: ["open", "open"] },
        ),
        (_x, y) => (y < 0.023 || y > 0.037 ? DARK_LEATHER : LEATHER),
        { z: 0.001, s: [1.08, 1, 1.04] },
      );
      k.add(plate([[-0.013, -0.008], [0.013, -0.008], [0.017, 0], [0.013, 0.008], [-0.013, 0.008], [-0.017, 0]], 0.007, 0.002), BRONZE, {
        y: 0.03,
        z: 0.08,
        shine: 0.7,
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.088 * unit;
  const sides = 20;
  const edge = 0.015 * unit;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };

  // Smooth upper tunic in the owner's colour with subtle waist folds.
  const upper: Ring[] = smooth(
    [
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.04 * unit, h: 0.036 * unit },
    ],
    7,
  );
  k.add(
    folds(sweep(upper, { sides, ends: ["open", "open"], square: 2.3 }), 5, (y) => 0.018 * Math.max(0, 1 - Math.abs(y - waist.y - 0.03) / 0.04)),
    dress.tunic,
  );

  // Sculpted leather-trimmed V-placket with skin throat insert and cross-lacing (no blocky triangle colouring).
  const collarY = shoulder.y + 0.022 * unit;
  const notchY = chest.y + 0.006 * unit;
  const chestZ = chest.h * 0.98 + lean;
  k.add(
    sheet(
      [
        [
          [-0.024 * unit, collarY, chest.h * 0.62 + lean],
          [0, collarY - 0.004 * unit, chest.h * 0.68 + lean],
          [0.024 * unit, collarY, chest.h * 0.62 + lean],
        ],
        [
          [-0.018 * unit, (collarY + notchY) * 0.5, chestZ * 0.92],
          [0, (collarY + notchY) * 0.5, chestZ * 0.96],
          [0.018 * unit, (collarY + notchY) * 0.5, chestZ * 0.92],
        ],
        [
          [-0.006 * unit, notchY, chestZ * 1.03],
          [0, notchY - 0.006 * unit, chestZ * 1.05],
          [0.006 * unit, notchY, chestZ * 1.03],
        ],
      ],
      0.004,
    ),
    SKIN,
  );
  both((s) =>
    k.add(
      sweep(
        [
          { at: [s * 0.026 * unit, collarY, chest.h * 0.63 + lean], w: 0.0055 * unit, h: 0.004 * unit },
          { at: [s * 0.018 * unit, (collarY + notchY) * 0.5, chestZ * 0.94], w: 0.005 * unit, h: 0.004 * unit },
          { at: [0, notchY - 0.006 * unit, chestZ * 1.05], w: 0.0055 * unit, h: 0.004 * unit },
        ],
        { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] },
      ),
      DARK_LEATHER,
    ),
  );
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3;
    const ly = notchY + t * (collarY - notchY) * 0.72;
    const lz = chestZ * (1.03 - t * 0.14);
    k.add(shape.box(0.026 * unit * (0.45 + t * 0.55), 0.0035 * unit, 0.006 * unit), CREAM, {
      y: ly,
      z: lz,
      rz: i % 2 ? 0.24 : -0.24,
    });
  }

  // Folded skirt / kilt split cleanly onto left and right legs, with a smooth fur hem band.
  if (!mounted) {
    const flare = 1.4;
    const torn = 0.011 * unit;
    const trimmed = hem + edge * 0.75 + torn * 0.65;
    const g = folds(
      sweep(
        smooth(
          [
            { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05) },
            { at: [0, hem + edge + torn, 0], w: waist.w * (flare - 0.025), h: waist.h * (flare + 0.02) },
            { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
            { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
          ],
          7,
        ),
        { sides, ends: ["open", "open"], square: 2.3, turn: 0 },
      ),
      6,
      (y) => 0.095 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))),
    );
    ragged(g, sides, torn);
    halves(g).forEach((half, right) =>
      k.follow(right ? "legR" : "legL", withLeg(m), () =>
        k.add(
          half,
          (_x, y) => (y < trimmed ? (y < hem + torn * 0.55 ? FUR_DARK : FUR) : dress.tunic),
          { crisp: true },
        ),
      ),
    );
  }

  // Thick stitched leather belt with bronze studs, open-frame buckle, loose belt strap and hip pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe(
      [
        [0.98, -0.015 * unit],
        [1.07, -0.012 * unit],
        [1.07, 0.012 * unit],
        [0.98, 0.015 * unit],
      ],
      20,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.01 * unit ? DARK_LEATHER : dress.belt),
    { y: waist.y, s },
  );
  const front = waist.h * 1.13;
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    const [rx, rz] = [c * f * s[0] * 1.075, d * f * s[2] * 1.075];
    if (rz < front * 0.8 || Math.abs(rx) > 0.025) {
      k.add(new SphereGeometry(0.004, 6, 4), BRONZE, { x: rx, y: waist.y, z: rz, shine: 0.7 });
    }
  }
  if (!mounted) {
    for (const [w, h, x, y] of [
      [0.035, 0.0055, 0, 0.015],
      [0.035, 0.0055, 0, -0.015],
      [0.0055, 0.03, 0.015, 0],
      [0.0055, 0.03, -0.015, 0],
      [0.017, 0.004, 0.005, 0],
    ] as const) {
      k.add(shape.box(w, h, 0.007), BRONZE, { x: x * unit, y: waist.y + y * unit, z: front, s: [unit, unit, 1], shine: 0.7 });
    }
  }
  k.add(
    sheet(
      [
        [
          [0.022, waist.y + 0.004, front - 0.004],
          [0.037, waist.y + 0.004, front - 0.006],
        ],
        [
          [0.027, waist.y - 0.032, front + 0.005],
          [0.041, waist.y - 0.032, front + 0.002],
        ],
        [
          [0.031, waist.y - 0.064, front + 0.014],
          [0.042, waist.y - 0.062, front + 0.011],
        ],
      ],
      0.004,
    ),
    shade(dress.belt, 1.15),
  );
  k.group({ x: -waist.w * 0.85, y: waist.y - 0.026 * unit, z: waist.h * 0.82, ry: -0.75, s: unit }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.024, 0], w: 0.019, h: 0.012 },
          { at: [0, -0.004, 0], w: 0.022, h: 0.015 },
          { at: [0, 0.018, 0], w: 0.017, h: 0.01 },
        ],
        { sides: 8, square: 3, ends: [0.003, 0.002] },
      ),
      LEATHER,
    );
    k.add(plate([[-0.019, 0.016], [-0.016, -0.004], [0, -0.012], [0.016, -0.004], [0.019, 0.016]], 0.005), DARK_LEATHER, { z: 0.015 });
    k.add(shape.gem(0.0048), BRONZE, { y: -0.007, z: 0.02, shine: 0.7 });
  });

  // Plush fur pelt mantle draped smoothly over the shoulders with combed fur locks lying along the slope.
  const drop = 0.048;
  const wide = 1.38;
  const mantleSides = 20;
  const mantleRings: Ring[] = [
    { at: [0, shoulder.y - drop * unit, lean], w: chest.w * wide, h: chest.h * 1.34 },
    { at: [0, shoulder.y - drop * 0.45 * unit, lean], w: chest.w * (wide - 0.06), h: chest.h * 1.29 },
    { at: [0, shoulder.y + 0.016 * unit, lean], w: chest.w * (wide - 0.16), h: chest.h * 1.2 },
    { at: [0, shoulder.y + 0.052 * unit, lean * 1.35], w: 0.048 * unit, h: 0.045 * unit },
  ];
  const mantleGeo = ragged(sweep(mantleRings, { sides: mantleSides, ends: ["open", "open"] }), mantleSides, 0.022 * unit);
  const mp = mantleGeo.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < mp.count; i++) {
    const [x, y, z] = [mp.getX(i), mp.getY(i), mp.getZ(i)];
    if (y > shoulder.y + 0.042 * unit) continue;
    const ridge = (i % mantleSides) % 2 ? 0.965 : 1.035;
    mp.setXYZ(i, x * ridge, y, lean + (z - lean) * ridge);
  }
  mantleGeo.computeVertexNormals();
  k.add(mantleGeo, (_x, y) => tone(FUR_DARK, FUR, (y - (shoulder.y - drop * unit)) / (drop * 1.4 * unit)), { facet: true });

  // Soft combed fur locks hugging the mantle slope (kept clear of the swinging upper arms at turn 0 and pi).
  pelt(
    k,
    mantleRings,
    [
      { t: 0.62, from: 0.25, to: Math.PI - 0.25, n: 8 },
      { t: 0.62, from: Math.PI + 0.25, to: TAU - 0.25, n: 8 },
      { t: 0.34, from: 0.65, to: Math.PI - 0.65, n: 7 },
      { t: 0.34, from: Math.PI + 0.65, to: TAU - 0.65, n: 7 },
    ],
    (t, turn) => ({
      long: (t > 0.45 ? 0.036 : 0.04) * unit,
      w: 0.014 * unit,
      flow: [Math.cos(turn) * 0.35, -1, Math.sin(turn) * 0.35],
      lift: 0.1,
      colour: FUR,
      tip: FUR_LIGHT,
      ridge: 0.42,
      flat: true,
    }),
  );

  // Refined bronze round brooches and leather clasp strap across the collarbone.
  both((s) => {
    const bx = s * shoulder.x * 0.54;
    const by = shoulder.y + 0.004 * unit;
    const bz = chest.h * 1.05 + lean;
    k.add(lathe([[0.013, -0.003], [0.015, 0], [0.012, 0.004], [0.004, 0.0055]], 10, { ends: ["open", 0.002] }), BRONZE, {
      x: bx,
      y: by,
      z: bz,
      rx: 1.15,
      s: unit,
      shine: 0.75,
    });
    k.add(shape.gem(0.0042 * unit), shade(BRONZE, 0.72), { x: bx, y: by + 0.001 * unit, z: bz + 0.004 * unit, shine: 0.65 });
  });
  k.add(
    sweep(
      [
        { at: [-shoulder.x * 0.52, shoulder.y + 0.004 * unit, chest.h * 1.03 + lean], w: 0.0065 * unit, h: 0.0035 * unit },
        { at: [0, shoulder.y - 0.006 * unit, chest.h * 1.1 + lean], w: 0.0065 * unit, h: 0.0035 * unit },
        { at: [shoulder.x * 0.52, shoulder.y + 0.004 * unit, chest.h * 1.03 + lean], w: 0.0065 * unit, h: 0.0035 * unit },
      ],
      { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    DARK_LEATHER,
  );
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.031 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 7, 5), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.28, 0.58, 0.84, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return {
              at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
              w: w * (1 - t * 0.18) * (1 + 0.08 * Math.cos(t * 12)),
            };
          }),
          { sides: 5, ends: ["open", w * 0.48], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.03),
      );
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.85, 0.26));
    finger(0.55, -0.4, -2.1, 0.9, 0.26, 0.15);
  });

  // Clean sculpted wrist cuff and forearm leather strap + bronze ring (clear of forearm base mesh so no z-fighting).
  const ring = (t: number, r: number): Ring => ({ at: lerp(from, at, t), w: r * m.arm });
  k.add(
    sweep([ring(0.72, 0.0285), ring(0.77, 0.0295), ring(0.88, 0.0275), ring(0.92, 0.0255)], { sides: 10, ends: [0.002, 0.002] }),
    (_x, y) => (y > lerp(from, at, 0.76)[1] ? DARK_LEATHER : LEATHER),
  );
  k.add(sweep([ring(0.78, 0.0305), ring(0.84, 0.0305)], { sides: 10, ends: ["open", "open"] }), BRONZE, { shine: 0.72 });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * m.leg,
  });

  // Wrinkled leather boot shaft with calf contour and leather shin strap.
  k.add(
    sweep(
      [
        on(-0.14, 0.027),
        on(0.03, 0.0288),
        on(0.14, 0.0265),
        on(0.24, 0.03),
        ...(mounted ? [] : [on(0.52, 0.034, 0.003)]),
        on(0.74, 0.0355, 0.002),
      ],
      { sides: 12, ends: ["open", "open"] },
    ),
    dress.boots,
  );
  if (!mounted) {
    k.add(sweep([on(0.36, 0.0345, 0.002), on(0.42, 0.036, 0.002), on(0.48, 0.0355, 0.002)], { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
    k.add(shape.box(0.011 * m.unit, 0.011 * m.unit, 0.006 * m.unit), BRONZE, {
      x: on(0.42, 0).at[0],
      y: on(0.42, 0).at[1],
      z: on(0.42, 0).at[2] + 0.035 * m.leg,
      shine: 0.65,
    });
  }

  // Smooth 16-sided turned-down fur boot cuff with fluted shaggy lower points.
  k.add(
    ragged(
      sweep(
        [
          on(0.64, 0.042, 0.001),
          on(0.76, 0.044, 0.001),
          on(0.95, 0.0415),
          on(1, 0.036),
        ],
        { sides: 16, ends: ["open", 0] },
      ),
      16,
      0.008 * m.unit,
    ),
    (_px, py) => (py > y + (top[1] - y) * 0.78 ? FUR_LIGHT : FUR),
  );

  // Sculpted leather boot with stitched sole and instep laces.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.023, -0.031], w: 0.021 * m.leg, h: 0.019 },
        { at: [0, 0.027, 0.004], w: 0.028 * m.leg, h: 0.025 },
        { at: [0, 0.019, 0.05], w: 0.027 * m.leg, h: 0.016 },
      ],
      5,
    );
    k.add(sweep(shoe, { sides: 10, ends: [0.008, 0.012], square: 2.5 }), shade(dress.boots, 0.92));
    k.add(
      sweep(
        shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.1, h: 0.0045 })),
        { sides: 4, turn: Math.PI / 4, ends: [0.006, 0.012] },
      ),
      0x3a2a20,
    );
    for (let i = 0; i < 3; i++) {
      k.add(
        sweep(
          [-1, 0, 1].map((a) => ({
            at: [a * 0.011 * m.leg, 0.028 + i * 0.005, 0.022 - Math.abs(a) * 0.004 - i * 0.006] as V3,
            w: 0.0022,
          })),
          { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        CREAM,
      );
    }
  });
}

export const race: Race = {
  ...CLANSFOLK,
  fine: {
    sides: 14,
    rings: 12,
    relief: 0.028,
    sleeve: (c) => links(c),
  },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  own: {
    ...CLANSFOLK.own,
    swordsmen: {
      ...CLANSFOLK.own!.swordsmen,
      head: (k, f) => hornedHelmet(k, f.m, 0x8d7a6a, 0xeadfc4),
      left: (k, f) => fineRoundShield(k, f, 0.118, { rim: 0x8a6238, boss: STEEL }),
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, CLANSFOLK, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
