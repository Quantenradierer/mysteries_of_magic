// High-detail equipment set: shaman (docs/art/high-detail.md).
// Same silhouette, stance, colours, gait and Fit-based placement as ordinary SHAMAN, enriched with sculpted feathers,
// braided leather and bone beadwork, layered hide mantle and pleated cloak, carved teeth necklace, and a detailed beast-skull totem staff.
import { BufferAttribute, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { dome, lathe, oval, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { SHAMAN } from "../figures/sets-magic";
import { both, CREAM, DARK_LEATHER, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, withLeg, WOOD } from "../figures/soldier";

export const limit = 12000;

const BONE = 0xf0e6cd;
const OLD_BONE = 0xcbb78d;
const SOCKET = 0x2c2520;
const TURQUOISE = 0x4ca89c;
const FEATHER_RED = 0xc8402f;
const FEATHER_GOLD = 0xe8b13c;
const EYE_GLOW = 0x9dff7a;
const EYE_CORE = 0xe6ffd6;

/** A sculpted feather with cambered vane, notched edges, and central rachis shaft, standing from 0 up to `long`. */
function richFeather(k: Kit, long: number, wide: number, colour: number, curl = 0.018): void {
  const rows = [
    [0.0, 0.28, 0.0],
    [0.14, 0.62, -0.001],
    [0.36, 0.92, -0.002],
    [0.58, 1.0, -0.004],
    [0.74, 0.84, -0.007], // slight natural vane notch
    [0.84, 0.88, -0.01],
    [0.95, 0.48, -0.014],
    [1.0, 0.08, -curl],
  ] as const;
  const cols = [-1, 0, 1] as const;
  const grid: V3[][] = rows.map(([t, w, dz], rIdx) => {
    const notch = rIdx === 4 ? 0.72 : 1;
    return cols.map((e): V3 => {
      const x = e * wide * w * (e > 0 ? notch : 1);
      const arch = (1 - Math.abs(e)) * 0.0032 - Math.abs(e) * 0.0018;
      return [x, t * long, dz + arch];
    });
  });
  const vane = grid.reverse();
  const baseColour = shade(colour, 0.84);
  const tipColour = shade(colour, 1.12);
  k.add(
    sheet(vane, 0),
    (_x, y) => {
      const t = Math.max(0, Math.min(1, y / long));
      if (t < 0.22) return CREAM;
      if (t > 0.78) return tipColour;
      return t < 0.45 ? baseColour : colour;
    },
    { thin: 0.6 },
  );
  // Central quill shaft (rachis).
  k.add(
    sweep(
      [
        { at: [0, -0.006, 0.001], w: 0.0028, h: 0.0028 },
        { at: [0, long * 0.48, -0.001], w: 0.0022, h: 0.0022 },
        { at: [0, long * 0.94, -curl * 0.75], w: 0.0011, h: 0.0011 },
      ],
      { sides: 3, ends: ["open", "open"] },
    ),
    CREAM,
  );
}

/** A curved animal tooth / claw along a three-point arc. */
function claw(k: Kit, a: V3, b: V3, c: V3, r: number, rootColour = OLD_BONE, tipColour = BONE): void {
  k.add(
    sweep(
      smooth(
        [
          { at: a, w: r, h: r * 0.72 },
          { at: b, w: r * 0.68, h: r * 0.52 },
          { at: c, w: r * 0.14, h: r * 0.14 },
        ],
        4,
      ),
      { sides: 5, ends: ["open", 0.001], side: [0, 0, 1] },
    ),
    (_x, y) => (y < (a[1] + c[1]) * 0.5 ? tipColour : rootColour),
  );
}

/** A totem staff standing on the ground beside the figure; `build` draws its top round `y = top`. */
function totemStaff(k: Kit, f: Fit, top: number, build: () => void): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  const h = top - foot;
  const rings: Ring[] = [];
  const steps = 11;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = foot + t * h;
    const knot = Math.sin(t * Math.PI * 5) * 0.0014;
    const bendX = Math.sin(t * Math.PI * 2.1) * 0.0045;
    const bendZ = Math.cos(t * Math.PI * 1.4) * 0.003;
    const r = 0.0112 + t * 0.0024 + knot;
    rings.push({ at: [bendX, y, bendZ], w: r, h: r * 0.96 });
  }
  k.add(sweep(rings, { sides: 9, ends: [0.005, 0.004] }), (_x, y) => (Math.sin(y * 95) > 0.3 ? shade(WOOD, 0.86) : WOOD));

  // Brass-and-iron shod ferrule at bottom (stays strictly above `foot`).
  k.add(
    lathe(
      [
        [0.01, foot + 0.003],
        [0.0135, foot + 0.014],
        [0.0128, foot + 0.036],
        [0.0142, foot + 0.04],
      ],
      10,
      { ends: [0.003, "open"] },
    ),
    DARK_LEATHER,
  );

  // Cord-wrapped leather grip near the hand (y = -0.05..0.05).
  k.add(
    lathe(
      Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.0148 : 0.0128, -0.05 + i * 0.01] as const),
      10,
      { ends: ["open", "open"] },
    ),
    (_x, y) => (Math.round((y + 0.05) / 0.01) % 2 ? DARK_LEATHER : LEATHER),
  );
  // Two carved bone grip-rings bracketing the hand wrap.
  for (const ry of [-0.054, 0.054]) {
    k.add(lathe([[0.012, ry - 0.004], [0.0165, ry], [0.012, ry + 0.004]], 10, { ends: ["open", "open"] }), BONE);
  }

  k.group({ y: top }, build);
}

export const set: EquipmentSet = {
  ...SHAMAN,

  head(k, f) {
    onHead(k, f, () => {
      // Fitted woven leather & fur shaman crown-cap (closes skull top neatly without hiding brow/face or side curls/horns).
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.022, -0.005], w: 0.069, h: 0.068 },
              { at: [0, 0.044, -0.006], w: 0.061, h: 0.062 },
              { at: [0, 0.062, -0.006], w: 0.042, h: 0.044 },
              { at: [0, 0.072, -0.006], w: 0.016, h: 0.018 },
            ],
            7,
          ),
          { sides: 16, ends: ["open", 0.006] },
        ),
        (_x, y) => (y < 0.032 ? shade(DARK_LEATHER, 0.9) : shade(LEATHER, 0.82)),
      );

      // Thick braided leather headband with rolled top/bottom rims.
      k.add(
        lathe(
          smooth(
            [
              [0.075, 0.022],
              [0.0825, 0.027],
              [0.081, 0.037],
              [0.083, 0.047],
              [0.076, 0.052],
            ].map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
            7,
          ).map(({ at, w }) => [w, at[1]] as const),
          20,
          { ends: ["open", "open"] },
        ),
        (_x, y) => (Math.abs(y - 0.037) > 0.008 ? DARK_LEATHER : LEATHER),
        { z: -0.007 },
      );

      // Bone beads & gold studs spaced round the headband.
      for (let i = 0; i < 16; i++) {
        const a = ((i + 0.5) / 16) * Math.PI * 2;
        const x = Math.cos(a) * 0.0825;
        const z = Math.sin(a) * 0.0825 - 0.007;
        if (z > 0.062 && Math.abs(x) < 0.026) continue; // front medallion covers center
        k.add(new SphereGeometry(i % 2 ? 0.0046 : 0.0038, 5, 3), i % 2 ? BONE : GOLD, { x, y: 0.037, z, shine: i % 2 ? 0.15 : 0.7 });
      }

      // Sculpted front bone medallion with carved rim, turquoise cabochon and flanking beads.
      k.group({ y: 0.039, z: 0.074 }, () => {
        k.add(dome(oval(0.021, 0.021, 12), 0.009, 0.004, 2), BONE);
        k.add(lathe([[0.0215, -0.002], [0.0225, 0.002], [0.0195, 0.005]], 12, { ends: ["open", "open"] }), OLD_BONE, { rx: Math.PI / 2 });
        k.add(new SphereGeometry(0.0075, 7, 5), TURQUOISE, { z: 0.0085, s: [1, 1, 0.6], shine: 0.5 });
        both((s) => k.add(new SphereGeometry(0.0048, 5, 3), f.banner, { x: s * 0.026, y: -0.002, z: -0.004 }));
      });

      // Seven cambered multi-barbed feathers fanned across the crown, plus shorter covert plumes at the base.
      const colours = [FEATHER_RED, CREAM, f.banner, FEATHER_GOLD, f.banner, CREAM, FEATHER_RED];
      colours.forEach((c, i) => {
        const a = (i - 3) * 0.42;
        const long = 0.134 - Math.abs(i - 3) * 0.013;
        k.group({ x: Math.sin(a) * 0.075, y: 0.045, z: Math.cos(a) * 0.054 - 0.005, rz: -a * 0.74, rx: -0.28 }, () => {
          richFeather(k, long, 0.021, c);
          // Leather quill wrap at base.
          k.add(lathe([[0.005, -0.004], [0.0055, 0.014]], 6), DARK_LEATHER);
        });
      });

      // Curved beaded leather nape-drape + hanging bone-bead tassels down the back of the headband.
      const napeCols = [-0.056, -0.028, 0, 0.028, 0.056];
      const napeRows = [0, 0.45, 0.85, 1].map((t, rIdx) =>
        napeCols.map((bx, cIdx): V3 => {
          const arcZ = -0.076 + (bx * bx) * 5.2 - t * 0.014;
          const notch = rIdx === 3 ? (cIdx % 2 ? 0.018 : -0.004) : 0;
          return [bx * (1 + t * 0.1), 0.028 - t * 0.108 + notch, arcZ];
        }),
      );
      k.add(
        sheet(napeRows, 0.003),
        (_x, py) => (py < -0.062 ? f.banner : DARK_LEATHER),
        { crisp: true },
      );
      for (const [bx, bz, len] of [
        [-0.042, -0.076, 0.096],
        [0, -0.085, 0.108],
        [0.042, -0.076, 0.096],
      ] as const) {
        k.add(
          sweep(
            [
              { at: [bx, 0.028, bz], w: 0.0085, h: 0.0035 },
              { at: [bx * 1.05, -len * 0.45, bz - 0.009], w: 0.0075, h: 0.003 },
              { at: [bx * 1.08, -len, bz - 0.015], w: 0.0028, h: 0.002 },
            ],
            { sides: 5, ends: ["open", 0.002], side: [1, 0, 0] },
          ),
          LEATHER,
        );
        k.add(new SphereGeometry(0.0058, 5, 3), BONE, { x: bx * 1.05, y: -len * 0.45, z: bz - 0.012 });
        k.add(new SphereGeometry(0.0048, 5, 3), f.banner, { x: bx * 1.08, y: -len * 0.85, z: bz - 0.017 });
      }
      // Side temple leather ties with bone beads.
      both((s) => {
        k.add(
          sweep(
            [
              { at: [s * 0.076, 0.024, 0.006], w: 0.004 },
              { at: [s * 0.078, -0.022, 0.008], w: 0.0032 },
              { at: [s * 0.074, -0.056, 0.012], w: 0.002 },
            ],
            { sides: 5, ends: ["open", 0.001] },
          ),
          LEATHER,
        );
        k.add(new SphereGeometry(0.0052, 5, 3), BONE, { x: s * 0.077, y: -0.026, z: 0.009 });
      });
    });
  },

  chest(k, f) {
    const { m } = f;
    const u = m.unit;
    const w = m.shoulder.x + 0.036 * m.arm;
    const y = m.shoulder.y;
    const z = (m.shoulder.z ?? 0) / 2;
    const deep = m.chest.h + Math.abs(z);
    const trim = shade(f.banner, 0.7);
    const dark = shade(f.banner, 0.56);

    // Layered ragged hide mantle round the shoulders with fluted folds and stitched collar.
    const mantleSides = 20;
    const mantleGeo = sweep(
      smooth(
        [
          { at: [0, y - 0.022 * u, z], w: w * 1.09, h: deep * 1.46 },
          { at: [0, y - 0.006 * u, z], w: w * 1.06, h: deep * 1.4 },
          { at: [0, y + 0.018 * u, z], w: w * 0.82, h: deep * 1.1 },
          { at: [0, y + 0.044 * u, 0], w: 0.046 * u, h: 0.044 * u },
        ],
        6,
      ),
      { sides: mantleSides, ends: ["open", "open"], square: 2.2 },
    );
    const mp = mantleGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < mantleSides; i++) {
      // Ragged notched lower border.
      mp.setY(i, mp.getY(i) + (i % 2 ? 0.011 * u : -0.005 * u));
      if (i % 2) {
        mp.setX(i, mp.getX(i) * 0.96);
        mp.setZ(i, z + (mp.getZ(i) - z) * 0.96);
      }
    }
    mantleGeo.computeVertexNormals();
    k.add(mantleGeo, (_x, py) => (py < y - 0.004 * u ? trim : f.banner), { crisp: true });

    // Stitched leather collar band + raised fur-trimmed neck wrap at the back/sides (closes neck gap cleanly).
    k.add(
      lathe(
        [
          [1.02, -0.006 * u],
          [1.14, 0],
          [1.02, 0.006 * u],
        ],
        18,
        { ends: ["open", "open"] },
      ),
      DARK_LEATHER,
      { y: y + 0.036 * u, s: [0.05 * u, 1, 0.046 * u] },
    );
    k.add(
      sweep(
        [
          { at: [0, y + 0.032 * u, -0.006 * u], w: 0.048 * u, h: 0.045 * u },
          { at: [0, y + 0.056 * u, -0.01 * u], w: 0.042 * u, h: 0.041 * u },
          { at: [0, y + 0.072 * u, -0.01 * u], w: 0.036 * u, h: 0.036 * u },
        ],
        { sides: 14, ends: ["open", "open"] },
      ),
      (_x, py, pz) => (pz > 0.01 * u && py > y + 0.048 * u ? DARK_LEATHER : shade(LEATHER, 0.78)),
    );
    both((s) => {
      k.group({ x: s * m.chest.w * 0.68, y: y + 0.014 * u, z: (m.shoulder.z ?? 0) + deep * 0.92, ry: s * 0.4, rx: -0.35 }, () => {
        k.add(dome(oval(0.016 * u, 0.016 * u, 8), 0.006 * u, 0.003 * u, 1), BONE);
        k.add(new SphereGeometry(0.0055 * u, 5, 3), GOLD, { z: 0.005 * u, shine: 0.7 });
      });
    });

    // Flowing pleated & tattered hide cloak down the back (rich multi-row sheet with dark underside lining).
    const cw = m.shoulder.x + 0.024 * m.arm;
    const ch = m.chest.h;
    const long = (y - 0.07 * u) * 0.97;
    const cols = 13;
    const rowsT = [0, 0.16, 0.36, 0.58, 0.8, 0.92, 1];
    const cloakAt = (t: number, i: number, backOff = 0): V3 => {
      const a = (i / (cols - 1)) * 2 - 1;
      const fold = Math.cos(a * Math.PI * 3) * 0.013 * u * Math.sin(t * Math.PI * 0.85);
      const tatter = t === 1 && i % 2 ? 0.028 * u : t === 1 && i % 4 === 2 ? 0.012 * u : 0;
      return [
        a * cw * (0.84 + t * 0.34),
        y + 0.01 * u - t * long + tatter,
        -ch * 1.12 - t * 0.062 * u + a * a * (0.032 + t * 0.026) * u + fold + backOff,
      ];
    };
    const outerRows = rowsT.map((t) => Array.from({ length: cols }, (_, i) => cloakAt(t, i, 0)));
    const innerRows = [...rowsT].reverse().map((t) => Array.from({ length: cols }, (_, i) => cloakAt(t, i, 0.004 * u)));
    k.add(sheet(outerRows, 0), (_x, py) => (py < y - long * 0.82 ? trim : f.banner), { crisp: true });
    k.add(sheet(innerRows, 0), dark);

    // Twisted leather necklace cord with bone beads and 7 curved animal fangs + central carved totem.
    const cordPts: V3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * 2 - 1;
      const a = t * 1.1;
      cordPts.push([
        Math.sin(a) * m.chest.w * 0.86,
        y - 0.018 * u - Math.cos(a) * 0.018 * u,
        (m.shoulder.z ?? 0) + Math.cos(a) * ch * 1.32,
      ]);
    }
    k.add(sweep(cordPts.map((at) => ({ at, w: 0.0042 * u })), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), DARK_LEATHER);

    for (let i = -3; i <= 3; i++) {
      const a = i * 0.3;
      const nx = Math.sin(a) * m.chest.w * 0.84;
      const ny = y - 0.02 * u - Math.cos(a) * 0.016 * u;
      const nz = (m.shoulder.z ?? 0) + Math.cos(a) * ch * 1.35;
      const len = (0.044 - Math.abs(i) * 0.005) * u;
      if (i === 0) {
        // Central carved bone fetish pendant.
        k.group({ x: nx, y: ny - 0.014 * u, z: nz + 0.004 * u, rx: 0.18 }, () => {
          k.add(dome(oval(0.013 * u, 0.018 * u, 8), 0.005 * u, 0.003 * u, 1), BONE);
          k.add(new SphereGeometry(0.005 * u, 5, 3), TURQUOISE, { z: 0.005 * u, shine: 0.5 });
        });
      } else {
        claw(
          k,
          [nx, ny, nz],
          [nx * 1.04, ny - len * 0.55, nz + 0.008 * u],
          [nx * 1.06, ny - len, nz + 0.002 * u],
          0.0068 * u,
        );
      }
      // Small bone bead beside each tooth.
      k.add(new SphereGeometry(0.0052 * u, 5, 3), i % 2 ? OLD_BONE : TURQUOISE, { x: nx * 0.96, y: ny + 0.003 * u, z: nz });
    }
  },

  leg(k, f, side) {
    const { waist, unit: u } = f.m;
    const long = 0.135 * u;
    const trim = shade(f.banner, 0.72);
    k.soft(withLeg(f.m, 1.1), () => {
      // Sculpted hide tasset wrapping the thigh in soft folds with ragged hem and leather trim.
      const rowsT = [1, 0.84, 0.58, 0.3, 0];
      const colsA = [0.08, 0.24, 0.42, 0.6, 0.76, 0.9];
      const grid = (off: number): V3[][] =>
        rowsT.map((t, rIdx) =>
          colsA.map((a, cIdx) => {
            const fold = Math.sin(cIdx * Math.PI * 0.85) * 0.005 * u * t;
            const raggedTip = rIdx === 0 ? (cIdx % 2 ? -0.015 * u : 0.008 * u) : 0;
            return [
              side * waist.w * a * (1.06 + t * 0.36),
              waist.y - 0.008 * u - t * long + raggedTip,
              waist.h * Math.sqrt(Math.max(0.05, 1 - a ** 2.4 * 0.8)) * (1.18 + t * 0.44) + 0.013 * u + fold + off,
            ];
          }),
        );
      const front = grid(0);
      const back = [...grid(-0.003 * u)].reverse();
      k.add(sheet(side > 0 ? front : front.map((r) => [...r].reverse()), 0), (_x, y) => (y < waist.y - long * 0.84 ? trim : f.banner), { crisp: true });
      k.add(sheet(side > 0 ? back : back.map((r) => [...r].reverse()), 0), shade(f.banner, 0.6));

      // Small hanging bone beads on the upper thigh flap.
      for (const a of [0.28, 0.56]) {
        const px = side * waist.w * a * 1.12;
        const py = waist.y - 0.025 * u;
        const pz = waist.h * Math.sqrt(1 - a ** 2.4 * 0.8) * 1.24 + 0.016 * u;
        k.add(new SphereGeometry(0.0055 * u, 5, 3), BONE, { x: px, y: py, z: pz });
      }
    });
  },

  weapon(k, f) {
    totemStaff(k, f, 0.34, () => {
      // Leather collar & bone binding rings holding the beast skull.
      k.add(
        lathe(
          [
            [0.018, -0.018],
            [0.021, -0.004],
            [0.021, 0.01],
            [0.018, 0.018],
          ],
          12,
          { ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(lathe([[0.022, -0.006], [0.0235, 0], [0.022, 0.006]], 12, { ends: ["open", "open"] }), LEATHER);

      // Sculpted beast skull cranium & tapering snout.
      const skull = sweep(
        smooth(
          [
            { at: [0, 0.05, -0.056], w: 0.026, h: 0.025 },
            { at: [0, 0.058, -0.02], w: 0.045, h: 0.04 },
            { at: [0, 0.052, 0.016], w: 0.04, h: 0.036 },
            { at: [0, 0.038, 0.048], w: 0.026, h: 0.025 },
            { at: [0, 0.024, 0.084], w: 0.017, h: 0.015 },
          ],
          8,
        ),
        { sides: 13, ends: [0.01, 0.005] },
      );
      k.add(skull, (_x, y, z) => (z < -0.02 || y < 0.025 ? OLD_BONE : BONE));

      // Recessed nasal opening & dark mouth backing at tip of snout.
      k.add(shape.gem(0.0085), SOCKET, { y: 0.028, z: 0.082, s: [0.9, 0.7, 0.9] });

      // Zygomatic cheek ridges & brow crests + recessed dark eye sockets.
      both((s) => {
        k.add(new SphereGeometry(0.018, 7, 5), SOCKET, { x: s * 0.025, y: 0.058, z: 0.025, s: [0.9, 0.95, 0.75] });
        // Brow ridge over the eye socket.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.008, 0.068, 0.036], w: 0.005, h: 0.0045 },
                { at: [s * 0.026, 0.077, 0.024], w: 0.006, h: 0.005 },
                { at: [s * 0.042, 0.064, 0.006], w: 0.005, h: 0.0045 },
              ],
              6,
            ),
            { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
          ),
          OLD_BONE,
        );
        // Cheekbone arch.
        k.add(
          sweep(
            [
              { at: [s * 0.024, 0.038, 0.046], w: 0.0048, h: 0.005 },
              { at: [s * 0.044, 0.042, 0.016], w: 0.005, h: 0.005 },
              { at: [s * 0.042, 0.048, -0.012], w: 0.0045, h: 0.0045 },
            ],
            { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          BONE,
        );
        // Sharp upper fangs along the snout.
        for (const [tz, len] of [
          [0.056, 0.016],
          [0.072, 0.013],
        ] as const) {
          claw(
            k,
            [s * 0.016, 0.026, tz],
            [s * 0.017, 0.026 - len * 0.6, tz + 0.002],
            [s * 0.014, 0.026 - len, tz + 0.001],
            0.0038,
            OLD_BONE,
            0xfff8e4,
          );
        }

        // Sculpted curved ridged horns rising from the skull.
        const hornRings: Ring[] = smooth(
          [
            { at: [s * 0.03, 0.074, -0.018], w: 0.014 },
            { at: [s * 0.068, 0.092, -0.026], w: 0.012 },
            { at: [s * 0.098, 0.122, -0.02], w: 0.0085 },
            { at: [s * 0.108, 0.156, -0.006], w: 0.0025 },
          ],
          9,
        ).map((g, idx) => ({ ...g, w: g.w * (idx % 2 ? 1.08 : 0.94), h: g.w * (idx % 2 ? 1.08 : 0.94) }));
        k.add(sweep(hornRings, { sides: 10, ends: ["open", 0.002], side: [0, 0, 1] }), (_x, y) => (y > 0.12 ? shade(OLD_BONE, 0.85) : OLD_BONE));

        // Hanging detailed totem feathers under each horn/cheek.
        k.group({ x: s * 0.026, y: 0.008, z: -0.004, rz: Math.PI + s * 0.3, ry: s * 0.25 }, () => {
          richFeather(k, 0.105, 0.018, s > 0 ? f.banner : FEATHER_GOLD, 0.012);
          k.add(new SphereGeometry(0.0055, 5, 3), BONE, { y: 0.002 });
        });
      });

      // Glowing undead eyes in `spark` (exact same part name and pivot `[0, 0.056, 0.028]` as ordinary SHAMAN).
      k.part("spark", [0, 0.056, 0.028], () =>
        both((s) => {
          k.add(new SphereGeometry(0.0135, 7, 5), EYE_GLOW, { x: s * 0.025, y: 0.06, z: 0.032, s: [0.95, 1, 0.65], glow: true });
          k.add(shape.gem(0.006), EYE_CORE, { x: s * 0.025, y: 0.06, z: 0.037, s: [0.85, 0.85, 0.5], glow: true });
        }),
      );
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(SHAMAN.gait);
  soldier(k, HUMAN, SHAMAN, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
