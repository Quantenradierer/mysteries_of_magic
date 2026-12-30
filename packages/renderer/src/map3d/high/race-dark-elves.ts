// High-detail Dark Elves race body (docs/art/high-detail.md): slim sculpted violet-grey head with
// high cheekbones, aquiline nose, pale-gold eyes with dark kohl, swept-back pointed ears and flowing white hair;
// tailored high-collared tunic with silver piping, pleated dagged skirt, silver-buckled belt with slim hip pouch,
// slender articulated hands with silver-trimmed cuffs, and pointed-cuff elven boots.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { inHead } from "../figures/body";
import { DARK_ELVES } from "../figures/dark-elves";
import { both, type Dress, type EquipmentSet, type Measures, type Race, shade, soldier, withLeg } from "../figures/soldier";

export const limit = 6500;

/** A body on its own: bare hands and head, plain clothes (copied from map3d/catalogue.ts). */
const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const TAU = Math.PI * 2;
const SKIN = 0x9284b4;
const SKIN_SHADE = 0x7b6d9e;
const HAIR = 0xf0eef6;
const HAIR_SHADE = 0xd2cee2;
const TRIM = 0x4a4460;
const DARK_TRIM = 0x38324a;
const SILVER = 0xc9b8ea;
const EYE_GOLD = 0xffe9a8;
const KOHL = 0x2a1838;
const VIOLET_GEM = 0xc46bff;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Rings of dark elven mail: light and dark links in turn. */
const links = (colour: number, cell = 0.0058, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.86 : 1.06);

/** Paint by ring row of a `sweep` of `sides` sides (6 vertices per quad cell, caps come last). */
function byRing(sides: number, of: (ring: number) => number): Paint {
  let n = 0;
  return () => {
    const cell = Math.floor(n++ / 6);
    return of(Math.floor(cell / sides));
  };
}

/** Subtle plum-tinted cheek and under-chin shading for dark elven skin. */
const elvenSkin = (skin: number) => (_x: number, y: number, z: number): number => {
  if (y < -0.072) return shade(skin, 0.88);
  if (z > 0.02 && y > -0.05 && y < -0.008) return shade(skin, 0.95);
  return skin;
};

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

/** Presses crisp cloth folds into a skirt or tunic sweep. */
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

/** Dagged hem points around a sweep of `sides` sides. */
function dagged(g: BufferGeometry, sides: number, by: number): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 1; i < sides; i += 2) p.setY(i, p.getY(i) + by);
  g.computeVertexNormals();
  return g;
}

/** Combed white elven hair sweep with smooth crown and deeper strands toward the pointed tips. */
function sculptedHair(k: Kit, rings: readonly Ring[], sides: number, ends: readonly [number | "open", number | "open"], maxDeep = 0.11, tips = 0.015): void {
  const g = sweep(rings, { sides, ends });
  const p = g.getAttribute("position") as BufferAttribute;
  const furrows = new Set<string>();
  const last = Math.max(1, rings.length - 1);
  rings.forEach(({ at: [x, , z] }, j) => {
    const t = 1 - j / last;
    const deep = maxDeep * (0.2 + 0.8 * t);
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
  k.add(g, (x, y, z) => (furrows.has([x, y, z].join()) ? HAIR_SHADE : HAIR));
}

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    const rich = covered !== "helmet";
    const craniumSides = covered === "none" ? 16 : 12;

    // Slim, aristocratic elven skull with narrow chin and slender neck.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.016], w: 0.019, h: 0.019 },
            { at: [0, -0.064, 0.01], w: 0.038, h: 0.042 },
            { at: [0, -0.026, 0.004], w: 0.059, h: 0.061 },
            { at: [0, 0.02, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.054 },
          ],
          rich ? 8 : 6,
        ),
        { sides: craniumSides, ends: [0.005, 0.014] },
      ),
      elvenSkin(SKIN),
    );
    if (rich) {
      k.add(
        sweep(
          [
            { at: [0, -0.126, -0.01], w: 0.03, h: 0.029 },
            { at: [0, -0.05, -0.004], w: 0.027, h: 0.027 },
          ],
          { sides: 10, ends: ["open", "open"] },
        ),
        SKIN_SHADE,
      );
    }

    // Fine aquiline elven nose bridge and delicate tip.
    k.add(
      sweep(
        [
          { at: [0, 0.014, 0.06], w: 0.005, h: 0.0055 },
          { at: [0, -0.008, 0.07], w: 0.0062, h: 0.0082 },
          { at: [0, -0.022, 0.073], w: 0.0078, h: 0.0082 },
          { at: [0, -0.029, 0.064], w: 0.0055, h: 0.0055 },
        ],
        { sides: 7, ends: ["open", 0.002] },
      ),
      shade(SKIN, 1.07),
    );
    if (rich) both((s) => k.add(new SphereGeometry(0.0042, 6, 4), SKIN, { x: s * 0.007, y: -0.023, z: 0.066 }));

    // Sculpted dark-violet lips.
    k.add(
      sweep(
        [-0.015, -0.005, 0, 0.005, 0.015].map((x) => ({
          at: [x, -0.047 + Math.abs(x) * 0.12, 0.059 - x * x * 14] as V3,
          w: Math.abs(x) > 0.01 ? 0.0012 : 0.003,
        })),
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0x6a5082,
    );

    both((s) => {
      // Luminous pale-gold eyes framed in dark kohl, with sharp vertical pupil and angled white brows.
      if (rich) {
        k.add(new SphereGeometry(0.0126, 8, 6), KOHL, { x: s * 0.027, y: 0.001, z: 0.0555, s: [1.15, 0.88, 0.55], rz: s * 0.16 });
        k.add(new SphereGeometry(0.0104, 8, 6), EYE_GOLD, { x: s * 0.027, y: 0.001, z: 0.0588, s: [1.02, 0.86, 0.55], glow: true });
        k.add(shape.box(0.0046, 0.0135, 0.007), KOHL, { x: s * 0.027, y: 0.001, z: 0.0642 });
        k.add(shape.gem(0.0026), 0xffffff, { x: s * 0.027 + 0.003, y: 0.004, z: 0.0652 });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.008, 0.01, 0.065], w: 0.0038, h: 0.0035 },
                { at: [s * 0.028, 0.017, 0.062], w: 0.0045, h: 0.0036 },
                { at: [s * 0.048, 0.024, 0.046], w: 0.0024, h: 0.0024 },
              ],
              5,
            ),
            { sides: 5, ends: [0.0015, 0.0015], side: [0, 1, 0] },
          ),
          HAIR,
        );
      } else {
        k.add(shape.gem(0.012), EYE_GOLD, { x: s * 0.027, y: 0.001, z: 0.058, s: [0.85, 1.25, 0.6], glow: true });
        k.add(shape.box(0.006, 0.015, 0.007), KOHL, { x: s * 0.027, y: 0.001, z: 0.0635 });
      }

      // Long swept-back pointed elven ears with inner hollow ridge and silver ear-cuff.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.054, -0.014, -0.002], w: 0.02, h: 0.009 },
              { at: [s * 0.086, 0.0, -0.02], w: 0.019, h: 0.0075 },
              { at: [s * 0.124, 0.026, -0.048], w: 0.013, h: 0.0055 },
              { at: [s * 0.168, 0.064, -0.084], w: 0.002, h: 0.002 },
            ],
            7,
          ),
          { sides: 8, ends: ["open", 0.0015], side: [0, 1, 0] },
        ),
        (_x, y, z) => (z > -0.032 && y < 0.008 ? SKIN_SHADE : shade(SKIN, 1.05)),
      );
      k.add(
        sweep(
          [
            { at: [s * 0.095, 0.005, -0.026], w: 0.0195, h: 0.0085 },
            { at: [s * 0.104, 0.012, -0.033], w: 0.018, h: 0.008 },
          ],
          { sides: 8, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        SILVER,
        { shine: 0.85 },
      );
    });

    // Hair to the shoulders, drawn cleanly back from the brow (omitted under hoods/coifs).
    if (covered === "hair") return;
    const under = covered === "helmet";
    const top = under
      ? [{ at: [0, 0.008, -0.018] as const, w: 0.077, h: 0.056 }]
      : [
          { at: [0, 0.034, -0.012] as const, w: 0.073, h: 0.068 },
          { at: [0, 0.066, -0.002] as const, w: 0.06, h: 0.062 },
          { at: [0, 0.086, -0.004] as const, w: 0.026, h: 0.03 },
        ];
    const hairRings = smooth(
      [
        { at: [0, -0.184, -0.056], w: 0.038, h: 0.014 },
        { at: [0, -0.11, -0.05], w: under ? 0.078 : 0.064, h: under ? 0.04 : 0.026 },
        { at: [0, -0.03, under ? -0.034 : -0.028], w: under ? 0.078 : 0.069, h: under ? 0.052 : 0.047 },
        ...top,
      ],
      under ? 5 : 9,
    );
    sculptedHair(k, hairRings, under ? 8 : 22, [0.012, under ? "open" : 0.004], 0.11, 0.016);

    if (!under) {
      // Sleek white side-locks swept smoothly back from the parted hairline behind the ears.
      both((s) =>
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.008, 0.074, 0.044], w: 0.009, h: 0.005 },
                { at: [s * 0.042, 0.056, 0.034], w: 0.014, h: 0.007 },
                { at: [s * 0.066, 0.022, 0.004], w: 0.013, h: 0.008 },
                { at: [s * 0.068, -0.036, -0.024], w: 0.011, h: 0.0075 },
                { at: [s * 0.058, -0.112, -0.026], w: 0.002, h: 0.002 },
              ],
              7,
            ),
            { sides: 7, ends: [0.002, 0.002], side: [0, 0, 1] },
          ),
          HAIR,
        ),
      );
    }
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.12 * unit;
  const edge = 0.015 * unit;
  const sides = 20;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };

  // Slim tailored upper tunic in the owner's colour with subtle torso folds.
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
    folds(sweep(upper, { sides, ends: ["open", "open"], square: 2.3 }), 5, (y) => 0.016 * Math.max(0, 1 - Math.abs(y - waist.y - 0.03) / 0.04)),
    dress.tunic,
  );

  // High-collared dark-violet lapel/collar trim with silver piping and a small violet stone clasp at the throat.
  const collarProfile = smooth(
    [
      { at: [0, -0.008 * unit, 0], w: 0.98 },
      { at: [0, 0.004 * unit, 0], w: 1.14 },
      { at: [0, 0.02 * unit, 0], w: 1.18 },
      { at: [0, 0.024 * unit, 0], w: 1.06 },
    ],
    6,
  ).map(({ at, w }) => [w, at[1]] as const);
  k.add(
    lathe(collarProfile, 18, { ends: ["open", "open"] }),
    (_x, y) => (y > 0.017 * unit ? SILVER : DARK_TRIM),
    { y: shoulder.y + 0.024 * unit, z: lean * 1.2, s: [0.044 * unit, 1, 0.04 * unit], crisp: true },
  );
  // Twin tailored chest lapels sweeping down from the collar to a throat clasp.
  const throatY = shoulder.y + 0.006 * unit;
  const chestZ = chest.h * 1.02 + lean;
  both((s) =>
    k.add(
      sweep(
        [
          { at: [s * 0.034 * unit, shoulder.y + 0.026 * unit, chest.h * 0.56 + lean], w: 0.01 * unit, h: 0.004 * unit },
          { at: [s * 0.024 * unit, throatY + 0.008 * unit, chestZ * 0.88], w: 0.009 * unit, h: 0.004 * unit },
          { at: [0, throatY - 0.016 * unit, chestZ * 1.04], w: 0.009 * unit, h: 0.004 * unit },
        ],
        { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] },
      ),
      TRIM,
    ),
  );
  k.add(lathe([[0.01, -0.003], [0.011, 0], [0.01, 0.003]], 8, { ends: [0, 0] }), SILVER, {
    y: throatY - 0.014 * unit,
    z: chestZ * 1.05,
    rx: Math.PI / 2,
    s: unit,
    shine: 0.85,
  });
  k.add(shape.gem(0.006 * unit), VIOLET_GEM, {
    y: throatY - 0.014 * unit,
    z: chestZ * 1.05 + 0.004 * unit,
    glow: true,
  });

  // Subtle dark-violet shoulder caps/piping framing the shoulders cleanly.
  both((s) =>
    k.add(
      sweep(
        [
          { at: [s * chest.w * 0.72, shoulder.y + 0.02 * unit, lean], w: 0.014 * unit, h: 0.044 * unit },
          { at: [s * shoulder.x * 1.02, shoulder.y + 0.006 * unit, lean], w: 0.014 * unit, h: 0.04 * unit },
        ],
        { sides: 8, ends: [0.002, 0.004], side: [0, 1, 0] },
      ),
      (_x, y) => (y < shoulder.y + 0.004 * unit ? SILVER : TRIM),
      { shine: 0.5 },
    ),
  );

  // Long flared skirt split cleanly onto left and right legs, with crisp silver-piped dagged border.
  if (!mounted) {
    const flare = 1.55;
    const torn = 0.026 * unit;
    const skirtSides = 24;
    const g = folds(
      sweep(
        [
          { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.45) },
          { at: [0, hem + edge * 1.15, 0], w: waist.w * (flare - 0.02), h: waist.h * (flare + 0.42) },
          { at: [0, hem + edge * 1.55, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.4) },
          ...smooth(
            [
              { at: [0, hem + edge * 2.1, 0], w: waist.w * (flare - 0.06), h: waist.h * (flare + 0.34) },
              { ...hips, w: hips.w * 1.05, h: hips.h! * 1.38 },
              { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
            ],
            5,
          ),
        ],
        { sides: skirtSides, ends: ["open", "open"], square: 2.3, turn: 0 },
      ),
      7,
      (y) => 0.08 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))),
    );
    dagged(g, skirtSides, torn * 0.65);
    const bandMid = hem + edge * 1.32;
    const trimTop = hem + edge * 1.68;
    halves(g).forEach((half, right) =>
      k.follow(right ? "legR" : "legL", withLeg(m), () =>
        k.add(
          half,
          (_x, y) => (y < bandMid ? TRIM : y < trimTop ? SILVER : dress.tunic),
          { crisp: true },
        ),
      ),
    );
    // Pointed silver-trimmed front surcoat tab hanging neatly between the legs.
    k.soft(() => 0, () => {
      const z0 = waist.h * 1.12;
      const z1 = waist.h * (flare + 0.44);
      k.add(
        sheet(
          [
            [[-0.017 * unit, waist.y - 0.012 * unit, z0], [0, waist.y - 0.012 * unit, z0 + 0.004], [0.017 * unit, waist.y - 0.012 * unit, z0]],
            [[-0.022 * unit, (waist.y + hem) * 0.52, (z0 + z1) * 0.52], [0, (waist.y + hem) * 0.52, (z0 + z1) * 0.52 + 0.005], [0.022 * unit, (waist.y + hem) * 0.52, (z0 + z1) * 0.52]],
            [[-0.024 * unit, hem + 0.024 * unit, z1], [0, hem + 0.024 * unit, z1 + 0.005], [0.024 * unit, hem + 0.024 * unit, z1]],
            [[-0.003 * unit, hem - 0.006 * unit, z1 + 0.006], [0, hem - 0.008 * unit, z1 + 0.008], [0.003 * unit, hem - 0.006 * unit, z1 + 0.006]],
          ],
          0.0035,
        ),
        (x, y) => (y < hem + 0.026 * unit || Math.abs(x) > 0.017 * unit ? (Math.abs(x) > 0.021 * unit ? SILVER : TRIM) : shade(dress.tunic, 0.9)),
      );
    });
  }

  // Sleek dark belt with silver studs, diamond-shaped open silver buckle, pointed tongue, and slim pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe(
      [
        [0.98, -0.014 * unit],
        [1.07, -0.011 * unit],
        [1.07, 0.011 * unit],
        [0.98, 0.014 * unit],
      ],
      20,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.009 * unit ? DARK_TRIM : dress.belt),
    { y: waist.y, s },
  );
  const front = waist.h * 1.13;
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    const [rx, rz] = [c * f * s[0] * 1.075, d * f * s[2] * 1.075];
    if (rz < front * 0.8 || Math.abs(rx) > 0.02) {
      k.add(shape.gem(0.0036), SILVER, { x: rx, y: waist.y, z: rz, shine: 0.85 });
    }
  }
  if (!mounted) {
    // Angular diamond-framed silver belt buckle.
    for (const [len, x, y, rz] of [
      [0.022, 0.007, 0.007, -0.78],
      [0.022, -0.007, 0.007, 0.78],
      [0.022, 0.007, -0.007, 0.78],
      [0.022, -0.007, -0.007, -0.78],
      [0.016, 0.004, 0, 0],
    ] as const) {
      k.add(shape.box(len, 0.0045, 0.006), SILVER, { x: x * unit, y: waist.y + y * unit, z: front, rz, s: [unit, unit, 1], shine: 0.85 });
    }
  }
  // Pointed hanging belt strap.
  k.add(
    sheet(
      [
        [
          [0.017, waist.y + 0.004, front - 0.003],
          [0.029, waist.y + 0.004, front - 0.005],
        ],
        [
          [0.02, waist.y - 0.028, front + 0.006],
          [0.031, waist.y - 0.028, front + 0.004],
        ],
        [
          [0.024, waist.y - 0.064, front + 0.018],
          [0.027, waist.y - 0.064, front + 0.017],
        ],
      ],
      0.0035,
    ),
    shade(dress.belt, 1.15),
  );
  // Slim dark-leather pouch on the hip.
  k.group({ x: -waist.w * 0.84, y: waist.y - 0.022 * unit, z: waist.h * 0.78, ry: -0.75, s: unit }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.022, 0], w: 0.015, h: 0.009 },
          { at: [0, -0.003, 0], w: 0.018, h: 0.011 },
          { at: [0, 0.016, 0], w: 0.014, h: 0.008 },
        ],
        { sides: 8, square: 3, ends: [0.002, 0.002] },
      ),
      TRIM,
    );
    k.add(plate([[-0.015, 0.014], [-0.012, -0.004], [0, -0.012], [0.012, -0.004], [0.015, 0.014]], 0.004), DARK_TRIM, { z: 0.011 });
    k.add(shape.gem(0.004), SILVER, { y: -0.007, z: 0.015, shine: 0.85 });
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.0265 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 7, 5), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.3, 0.62, 0.86, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return {
              at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
              w: w * (1 - t * 0.22) * (1 + 0.08 * Math.cos(t * 12)),
            };
          }),
          { sides: 5, ends: ["open", w * 0.42], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.04),
      );
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 4.05 - Math.abs(i - 1.5) * 0.14, 0.85, 0.23));
    finger(0.55, -0.4, -2.08, 0.9, 0.23, 0.15);
  });

  // Compact dark-violet & silver wrist cuff at the very end of the forearm (clear of steel cuffs and wide sleeves).
  const ring = (t: number, r: number): Ring => ({ at: lerp(from, at, t), w: r * m.arm });
  k.add(
    sweep([ring(0.81, 0.0265), ring(0.87, 0.027), ring(0.93, 0.0245)], { sides: 10, ends: [0.002, 0.002] }),
    (_x, y) => (y < lerp(from, at, 0.85)[1] ? SILVER : DARK_TRIM),
  );
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * m.leg,
  });

  // Slender high dark-elf boot shaft with subtle ankle creases and calf taper.
  k.add(
    sweep(
      [
        on(-0.14, 0.026),
        on(0.03, 0.0275),
        on(0.14, 0.0255),
        on(0.24, 0.0285),
        ...(mounted ? [] : [on(0.52, 0.033, 0.003)]),
        on(0.75, 0.0345, 0.002),
      ],
      { sides: 12, ends: ["open", "open"] },
    ),
    dress.boots,
  );
  if (!mounted) {
    k.add(sweep([on(0.42, 0.0335, 0.002), on(0.47, 0.034, 0.002)], { sides: 10, ends: ["open", "open"] }), DARK_TRIM);
    k.add(shape.gem(0.0045 * m.unit), SILVER, {
      x: on(0.44, 0).at[0],
      y: on(0.44, 0).at[1],
      z: on(0.44, 0).at[2] + 0.034 * m.leg,
      shine: 0.85,
    });
  }

  // Folded-down boot cuff with crisp ring-aligned silver trim band.
  k.add(
    sweep(
      [
        on(0.68, 0.0385, 0.002),
        on(0.73, 0.0415, 0.001),
        on(0.78, 0.041, 0.001),
        on(0.95, 0.0405),
        on(1, 0.036),
      ],
      { sides: 14, ends: ["open", 0] },
    ),
    byRing(14, (row) => (row === 0 ? SILVER : DARK_TRIM)),
  );

  // Sleek pointed elven boot foot resting cleanly on y = 0.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.022, -0.029], w: 0.019 * m.leg, h: 0.018 },
        { at: [0, 0.025, 0.004], w: 0.026 * m.leg, h: 0.023 },
        { at: [0, 0.017, 0.053], w: 0.019 * m.leg, h: 0.014 },
      ],
      5,
    );
    k.add(sweep(shoe, { sides: 10, ends: [0.007, 0.014], square: 2.3 }), shade(dress.boots, 0.92));
    k.add(
      sweep(
        shoe.map(({ at, w }) => ({ at: [0, 0.0042, at[2] * 1.05] as V3, w: w * 1.08, h: 0.0042 })),
        { sides: 4, turn: Math.PI / 4, ends: [0.005, 0.014] },
      ),
      0x292434,
    );
  });
}

export const race: Race = {
  ...DARK_ELVES,
  fine: {
    sides: 14,
    rings: 12,
    relief: 0.026,
    sleeve: (c) => links(c),
  },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, DARK_ELVES, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
