// High-detail Sylvi, the thief (docs/art/high-detail.md): sculpted face with bevelled domino mask and wavy
// copper locks, creased deep-green hood with tassel and dark lining, woven folded scarf with fringed flying tails,
// boned & laced leather corset, throwing-knife bandolier, pleated drawstring purses, keyring with warded keys &
// lockpick roll, split swallowtail coat, buckled bracers, laced thigh boots with ankle dagger, and fullered daggers.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, drape, gaze } from "../hero-form";
import { person } from "../hero-kit-14";
import { finished } from "..";
import { both, type EquipmentSet, type Fit, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xf0c39c;
const SKIN_SHADE = shade(SKIN, 0.9);
const HAIR = 0xd8893a;
const GREEN = 0x3f7f5e;
const HOOD = 0x4a8f69;
const LEATHER = 0x8a6248;
const DARK = 0x5e4c4a;
const MASK = 0x3a3440;
const GLOVE = 0x6b5752;
const LEGGINGS = 0x6e6168;
const PURSE = 0xb98a58;
const STEEL = 0xe0e8ee;
const EMERALD = 0x2f9a6e;

const M = person({
  s: 1.14,
  legs: 1.12,
  torso: 0.98,
  shoulder: 0.077,
  chest: [0.069, 0.055],
  waist: [0.05, 0.042],
  hip: 0.042,
  head: 0.068,
  headZ: 0.03,
  arm: 0.82,
  leg: 0.92,
  reach: 1.02,
  lean: 0.012,
  neck: 0.1,
});

const STANCE: EquipmentSet["stance"] = {
  twist: -0.35,
  handR: [-0.55, -0.5, 0.4],
  handL: [0.1, -0.24, 0.76],
  elbowR: [-0.8, 0.2, -0.9],
  elbowL: [1, -0.4, -0.1],
  feet: { left: 0.075, right: -0.07 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted face & neck.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.018, h: 0.017 },
            { at: [0, -0.064, 0.01], w: 0.037, h: 0.039 },
            { at: [0, -0.024, 0.004], w: 0.059, h: 0.061 },
            { at: [0, 0.022, 0], w: 0.065, h: 0.065 },
            { at: [0, 0.056, -0.004], w: 0.05, h: 0.052 },
          ],
          11,
        ),
        { sides: 26, ends: [0.005, "open"] },
      ),
      (x, y, z) => {
        if (z > 0.02 && Math.abs(x) > 0.026 && y > -0.046 && y < -0.006) return 0xf2b594;
        if (y < -0.065) return SKIN_SHADE;
        return SKIN;
      },
    );
    k.add(
      sweep(
        [
          { at: [0, -0.13, -0.012], w: 0.029 },
          { at: [0, -0.052, -0.006], w: 0.027 },
        ],
        { sides: 16, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
    );
    // Petite sculpted nose.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.008, 0.062], w: 0.0046 },
            { at: [0, -0.011, 0.072], w: 0.007 },
            { at: [0, -0.023, 0.07], w: 0.009, h: 0.007 },
          ],
          7,
        ),
        { sides: 10, ends: ["open", 0.003] },
      ),
      shade(SKIN, 0.96),
    );
    // Sculpted lips with sly smirk.
    k.add(
      sweep(
        [-0.014, -0.006, 0, 0.006, 0.014].map((x): Ring => ({
          at: [x, -0.046 + (x > 0 ? x * 0.14 : Math.abs(x) * 0.05), 0.0595 - x * x * 14],
          w: Math.abs(x) > 0.01 ? 0.0014 : 0.0036,
          h: 0.0028,
        })),
        { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      0xc0564e,
    );

    both((s) => {
      gaze(k, s, [0.0275, -0.001, 0.0585], 0.0142, 0x2f8a6a, { tall: 1.15 });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.013, 0.012, 0.066], w: 0.0028 },
              { at: [s * 0.029, 0.017, 0.063], w: 0.0042 },
              { at: [s * 0.046, 0.009, 0.05], w: 0.002 },
            ],
            6,
          ),
          { sides: 6, ends: [0.001, 0.002], side: [0, 1, 0] },
        ),
        0x33211d,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.01, 0.019, 0.066], w: 0.003 },
              { at: [s * 0.029, 0.031, 0.063], w: 0.0036 },
              { at: [s * 0.05, 0.027, 0.047], w: 0.002 },
            ],
            6,
          ),
          { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.8),
      );
    });

    // Sleek sculpted leather domino mask hugging the face cleanly around both eyes, with raised brow ridge & edge piping.
    const maskRow = (y: number, w: number, out: number): V3[] =>
      [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((a) => [
        a * w,
        y + Math.abs(a) * 0.0085,
        0.0705 * Math.sqrt(Math.max(0.05, 1 - (a * w) ** 2 / 0.0052)) + out - 0.003,
      ]);
    k.add(sheet([maskRow(-0.024, 0.051, 0.0), maskRow(-0.0155, 0.062, 0.0014)], 0.0035), MASK);
    k.add(sheet([maskRow(0.015, 0.062, 0.0014), maskRow(0.026, 0.057, 0.0)], 0.0035), MASK);
    k.add(
      sweep(
        [
          { at: [0, -0.017, 0.0695], w: 0.006, h: 0.0035 },
          { at: [0, 0.002, 0.0685], w: 0.0065, h: 0.0035 },
          { at: [0, 0.019, 0.069], w: 0.007, h: 0.0035 },
        ],
        { sides: 6, ends: [0.001, 0.001] },
      ),
      MASK,
    );
    both((s) => {
      k.add(
        sweep(
          [
            { at: [s * 0.048, -0.013, 0.048], w: 0.004, h: 0.005 },
            { at: [s * 0.057, 0.004, 0.036], w: 0.0045, h: 0.016 },
            { at: [s * 0.06, 0.021, 0.02], w: 0.003, h: 0.007 },
          ],
          { sides: 6, ends: [0.001, 0.001] },
        ),
        MASK,
      );
      // Thin raised leather brow border along top of mask.
      k.add(
        sweep(
          [
            { at: [s * 0.005, 0.022, 0.0685], w: 0.002 },
            { at: [s * 0.032, 0.025, 0.062], w: 0.0022 },
            { at: [s * 0.056, 0.022, 0.042], w: 0.0018 },
          ],
          { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        shade(MASK, 1.35),
      );
    });

    // Rich asymmetric layered copper-blond hair locks sweeping out of the hood.
    const locks: readonly { pts: V3[]; w: number[]; col: number }[] = [
      {
        pts: [[-0.03, 0.056, 0.056], [0.012, 0.048, 0.069], [0.046, 0.024, 0.06], [0.062, -0.03, 0.044], [0.058, -0.085, 0.046], [0.066, -0.125, 0.05]],
        w: [0.01, 0.0165, 0.015, 0.0135, 0.014, 0.002],
        col: HAIR,
      },
      {
        pts: [[-0.01, 0.062, 0.06], [0.024, 0.048, 0.064], [0.054, 0.014, 0.054], [0.068, -0.044, 0.038], [0.074, -0.104, 0.044]],
        w: [0.007, 0.011, 0.011, 0.009, 0.002],
        col: shade(HAIR, 1.18),
      },
      {
        pts: [[0.008, 0.054, 0.065], [0.04, 0.032, 0.062], [0.058, -0.015, 0.052], [0.053, -0.068, 0.053], [0.058, -0.102, 0.058]],
        w: [0.006, 0.0095, 0.0085, 0.006, 0.0015],
        col: shade(HAIR, 0.9),
      },
      {
        pts: [[0.022, 0.045, 0.064], [0.052, 0.008, 0.058], [0.066, -0.052, 0.046], [0.076, -0.114, 0.054]],
        w: [0.005, 0.0075, 0.007, 0.0015],
        col: shade(HAIR, 1.24),
      },
      {
        pts: [[-0.02, 0.052, 0.062], [-0.046, 0.026, 0.056], [-0.06, -0.014, 0.044], [-0.056, -0.045, 0.042]],
        w: [0.012, 0.012, 0.008, 0.002],
        col: shade(HAIR, 1.12),
      },
    ];
    for (const l of locks) {
      k.add(
        sweep(
          smooth(
            l.pts.map((at, i) => ({ at, w: l.w[i]!, h: l.w[i]! * 0.7 })),
            11,
          ),
          { sides: 9, ends: [0.003, 0.002], side: [0, 1, 0.3] },
        ),
        l.col,
      );
    }

    // Sculpted deep-green hood with fabric creases, center seam, gold-piped tassel tip, and dark interior recess.
    const hoodSpine = smooth(
      [
        { at: [0, -0.1, -0.03], w: 0.072, h: 0.052 },
        { at: [0, -0.04, -0.03], w: 0.076, h: 0.056 },
        { at: [0, 0.01, -0.02], w: 0.082, h: 0.069 },
        { at: [0, 0.052, -0.008], w: 0.077, h: 0.082 },
        { at: [0, 0.096, -0.016], w: 0.056, h: 0.072 },
        { at: [0, 0.114, -0.062], w: 0.028, h: 0.036 },
        { at: [0, 0.084, -0.12], w: 0.013, h: 0.014 },
        { at: [0, 0.05, -0.16], w: 0.003, h: 0.003 },
      ],
      20,
    );
    const hoodGeo = sweep(hoodSpine, { sides: 28, ends: ["open", 0.004] });
    const hp = hoodGeo.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      if (z < 0.02) {
        const fold = Math.sin(z * 65 + Math.abs(x) * 40) * 0.0042 + Math.cos(y * 55) * 0.0022;
        hp.setXYZ(i, x * (1 + fold * 4.5), y + fold * 0.6, z);
      }
    }
    hoodGeo.computeVertexNormals();
    k.add(hoodGeo, (_x, _y, z) => (z < -0.07 ? shade(HOOD, 0.88) : HOOD));

    // Raised dorsal seam & small gold tassel at the hood tip.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.088, 0.042], w: 0.0025 },
            { at: [0, 0.122, -0.018], w: 0.0025 },
            { at: [0, 0.122, -0.065], w: 0.0025 },
            { at: [0, 0.086, -0.122], w: 0.002 },
            { at: [0, 0.05, -0.16], w: 0.0018 },
          ],
          10,
        ),
        { sides: 5, ends: [0.001, 0.001], side: [1, 0, 0] },
      ),
      shade(HOOD, 1.25),
    );
    k.add(new SphereGeometry(0.0065, 8, 6), GOLD, { y: 0.048, z: -0.164, shine: 0.85 });
    k.add(shape.cone(0.0085, 0.022, 8), GOLD, { y: 0.035, z: -0.166, shine: 0.8 });

    const rim: V3[] = [
      [-0.05, -0.088, 0.024],
      [-0.074, -0.04, 0.032],
      [-0.077, 0.01, 0.04],
      [-0.062, 0.056, 0.056],
      [-0.032, 0.076, 0.07],
      [0, 0.074, 0.083],
      [0.032, 0.076, 0.07],
      [0.062, 0.056, 0.056],
      [0.077, 0.01, 0.04],
      [0.074, -0.04, 0.032],
      [0.05, -0.088, 0.024],
    ];
    const smoothRim = smooth(rim.map((at) => ({ at, w: 0.008 })), 25).map((r) => r.at);
    k.add(sheet([smoothRim, smoothRim.map(([x, y, z]): V3 => [x * 1.04, y + 0.004, z - 0.06])], 0), shade(HOOD, 1.08));
    k.add(sheet([smoothRim.map(([x, y, z]): V3 => [x * 0.96, y - 0.002, z - 0.058]), smoothRim], 0), shade(GREEN, 0.48));
    k.add(sweep(smoothRim.map((at) => ({ at, w: 0.0075 })), { sides: 10, ends: [0.004, 0.004], side: [0, 0, 1] }), shade(HOOD, 1.35));
    // Fine gold embroidery thread just behind the light-green hood edge.
    k.add(sweep(smoothRim.map(([x, y, z]) => ({ at: [x * 1.01, y + 0.002, z - 0.01] as V3, w: 0.0022 })), { sides: 5, ends: [0.001, 0.001], side: [0, 0, 1] }), GOLD, { shine: 0.75 });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  // Fitted green tunic body.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y - 0.035 * u, 0], w: w.w * 1.28, h: w.h * 1.28 },
          { at: [0, w.y - 0.01 * u, 0], w: w.w * 1.12, h: w.h * 1.12 },
          { at: [0, w.y + 0.01, 0], w: w.w, h: w.h },
          { at: [0, c.y - 0.02 * u, lean * 0.6 + 0.002], w: c.w * 0.86, h: c.h * 0.88 },
          { at: [0, c.y + 0.006 * u, lean + 0.006], w: c.w, h: c.h * 1.1 },
          { at: [0, s.y - 0.002, lean], w: c.w * 0.96, h: c.h * 0.84 },
          { at: [0, s.y + 0.032 * u, lean * 1.3], w: 0.036 * u, h: 0.034 * u },
        ],
        14,
      ),
      { sides: 26, ends: ["open", "open"], square: 2.15 },
    ),
    GREEN,
  );

  // Tailored leather corset with vertical boning ribs, brass grommets, crisscross lacing, and gold studs.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y - 0.012 * u, 0], w: w.w * 1.15, h: w.h * 1.17 },
          { at: [0, w.y + 0.012 * u, 0], w: w.w * 1.05, h: w.h * 1.06 },
          { at: [0, c.y - 0.018 * u, lean * 0.6 + 0.003], w: c.w * 0.92, h: c.h * 0.97 },
        ],
        7,
      ),
      { sides: 26, ends: ["open", 0], square: 2.15 },
    ),
    (_x, y) => (y > c.y - 0.024 * u || y < w.y - 0.007 * u ? shade(LEATHER, 0.82) : LEATHER),
    { crisp: true },
  );
  // Vertical stitched boning ribs around corset.
  for (const ang of [-1.2, -0.65, 0.65, 1.2, 2.2, -2.2]) {
    const sa = Math.sin(ang);
    const ca = Math.cos(ang);
    k.add(
      sweep(
        [
          { at: [sa * w.w * 1.16, w.y - 0.01 * u, ca * w.h * 1.18], w: 0.0024 },
          { at: [sa * w.w * 1.06, w.y + 0.012 * u, ca * w.h * 1.08], w: 0.0024 },
          { at: [sa * c.w * 0.93, c.y - 0.018 * u, ca * c.h * 0.99 + lean * 0.6 + 0.003], w: 0.0024 },
        ],
        { sides: 5, ends: [0.001, 0.001] },
      ),
      DARK,
    );
  }
  for (let i = 0; i < 4; i++) {
    const ly = w.y + (0.006 + i * 0.016) * u;
    const lz = w.h * (1.09 + i * 0.07);
    both((x) => {
      k.add(new TorusGeometry(0.0032 * u, 0.001, 5, 10), GOLD, { x: x * (0.013 + i * 0.0025) * u, y: ly, z: lz + 0.002, shine: 0.8 });
      k.add(new SphereGeometry(0.0048, 7, 5), GOLD, { x: x * (0.024 + i * 0.003) * u, y: ly, z: lz - 0.002, shine: 0.8 });
    });
    if (i < 3) {
      k.add(sweep([{ at: [-0.013 * u, ly, lz + 0.003], w: 0.002 }, { at: [0.013 * u, ly + 0.016 * u, lz + 0.005], w: 0.002 }], { sides: 4 }), DARK);
      k.add(sweep([{ at: [0.013 * u, ly, lz + 0.003], w: 0.002 }, { at: [-0.013 * u, ly + 0.016 * u, lz + 0.005], w: 0.002 }], { sides: 4 }), DARK);
    }
  }

  // Pleated, ragged green coat tails at sides and behind with dark forest-green hem border.
  const n = 34;
  const hem = w.y - 0.122 * u;
  const tails = sweep(
    smooth(
      [
        { at: [0, hem, -0.014], w: w.w * 1.9, h: w.h * 1.88 },
        { at: [0, hem + 0.02 * u, -0.012], w: w.w * 1.82, h: w.h * 1.8 },
        { at: [0, w.y - 0.06 * u, -0.01], w: w.w * 1.62, h: w.h * 1.6 },
        { at: [0, w.y - 0.004, 0], w: w.w * 1.12, h: w.h * 1.12 },
      ],
      9,
    ),
    { sides: n, ends: ["open", "open"], square: 2.15 },
  );
  const tp = tails.getAttribute("position");
  for (let i = 0; i < tp.count; i++) {
    const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    const a = Math.atan2(z, x);
    const t = Math.min(1, Math.max(0, (w.y - 0.004 - y) / (w.y - 0.004 - hem)));
    const f = 1 + 0.095 * t * Math.cos(a * 9);
    const rag = y < hem + 0.015 ? Math.abs(Math.sin(a * 7)) * 0.028 : 0;
    tp.setXYZ(i, x * f, y + rag, z * f);
  }
  tails.computeVertexNormals();
  k.add(tails, (_x, y) => (y < hem + 0.026 ? shade(GREEN, 0.72) : GREEN), { crisp: true });

  // Angled leather belt with open engraved gold buckle, studs and dangling strap end.
  k.add(lathe([[0.98, -0.013 * u], [1.06, -0.007 * u], [1.06, 0.007 * u], [0.98, 0.013 * u]], 26, { ends: ["open", "open"], square: 2.15 }), DARK, { y: w.y - 0.014, rz: -0.14, s: [w.w * 1.22, 1, w.h * 1.24] });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    if (Math.cos(a) > 0.8) continue;
    k.add(new SphereGeometry(0.0038 * u, 6, 4), GOLD, { x: Math.sin(a) * w.w * 1.3, y: w.y - 0.014 - Math.sin(a) * 0.006, z: Math.cos(a) * w.h * 1.32, shine: 0.85 });
  }
  for (const [bw, bh, bx, by] of [[0.03, 0.005, 0, 0.012], [0.03, 0.005, 0, -0.012], [0.005, 0.026, 0.013, 0], [0.005, 0.026, -0.013, 0], [0.014, 0.0035, 0.005, 0]] as const) {
    k.add(shape.box(bw, bh, 0.007), GOLD, { x: bx, y: w.y - 0.014 + by, z: w.h * 1.33, s: u, shine: 0.85 });
  }
  k.add(
    sheet(
      [
        [[0.022, w.y - 0.01, w.h * 1.28], [0.034, w.y - 0.01, w.h * 1.25]],
        [[0.028, w.y - 0.042, w.h * 1.38], [0.039, w.y - 0.04, w.h * 1.35]],
        [[0.03, w.y - 0.072, w.h * 1.48], [0.038, w.y - 0.068, w.h * 1.45]],
      ],
      0.003,
    ),
    LEATHER,
  );

  // Two sculpted drawstring coin purses with pleated gathers, belt loops & dangling cords on right hip.
  for (const [x, y, z, r] of [[-1.42, -0.055, 0.034, 0.026], [-1.5, -0.066, -0.016, 0.022]] as const) {
    k.group({ x: x * w.w, y: w.y + y, z, s: u }, () => {
      const purseGeo = lathe([[r * 0.65, -r], [r, -r * 0.35], [r * 0.88, r * 0.35], [r * 0.36, r * 0.8], [r * 0.62, r * 1.15]], 18, { ends: [0.003, 0.001] });
      const pp = purseGeo.getAttribute("position");
      for (let i = 0; i < pp.count; i++) {
        const [px, py, pz] = [pp.getX(i), pp.getY(i), pp.getZ(i)];
        const ang = Math.atan2(pz, px);
        const f = 1 + (py > r * 0.35 ? 0.16 : 0.06) * Math.cos(ang * 8);
        pp.setXYZ(i, px * f, py, pz * f);
      }
      purseGeo.computeVertexNormals();
      k.add(purseGeo, (_px, py) => (py > r * 0.7 ? shade(PURSE, 1.12) : PURSE));
      k.add(lathe([[r * 0.44, r * 0.68], [r * 0.44, r * 0.92]], 14, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });
      k.add(shape.box(0.006, 0.02, 0.008), DARK, { x: r * 0.45, y: r * 1.15 });
    });
  }

  // Brass keyring with 3 sculpted medieval keys + leather lockpick roll on left hip.
  k.add(new TorusGeometry(0.019 * u, 0.0032, 7, 18), GOLD, { x: w.w * 1.5, y: w.y - 0.048, z: 0.032, ry: 0.9, shine: 0.85 });
  for (const i of [0, 1, 2]) {
    k.group({ x: w.w * 1.55, y: w.y - 0.068, z: 0.02 + i * 0.012, rx: 0.25 - i * 0.32, rz: (i - 1) * 0.16 }, () => {
      k.add(new TorusGeometry(0.0055 * u, 0.0016, 5, 10), GOLD, { y: 0.014, shine: 0.85 });
      k.add(shape.cylinder(0.0022 * u, 0.0022 * u, 0.036 * u, 6), GOLD, { y: -0.006, shine: 0.85 });
      k.add(shape.box(0.008 * u, 0.008 * u, 0.0025 * u), GOLD, { x: 0.004 * u, y: -0.019, shine: 0.85 });
    });
  }
  k.group({ x: w.w * 1.5, y: w.y - 0.05, z: -0.02, rx: 0.2, ry: 0.4, s: u }, () => {
    k.add(shape.cylinder(0.012, 0.012, 0.052, 12), LEATHER);
    for (const sy of [-0.014, 0.014]) k.add(shape.cylinder(0.013, 0.013, 0.006, 12), DARK, { y: sy });
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  // Short shoulder cape of the hood's cloth, gold-embroidered hem, dark lining and emerald shoulder clasps.
  drape(k, {
    y: m.shoulder.y + 0.034 * u,
    end: m.waist.y - 0.01,
    top: m.shoulder.x * 0.92,
    hem: m.shoulder.x * 1.44,
    z: m.chest.h * 0.92,
    back: 0.042,
    wrap: [m.chest.h * 0.88, m.chest.h * 0.88],
    folds: 7,
    depth: 0.011,
    torn: 0.02,
    colour: HOOD,
    trim: GOLD,
    edge: 0.09,
    lining: DARK,
  });
  both((s) => {
    k.add(new SphereGeometry(0.0085 * u, 8, 6), GOLD, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.006 * u, z: m.chest.h * 0.96, s: [1, 1, 0.6], shine: 0.85 });
    k.add(shape.gem(0.0045 * u), EMERALD, { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.006 * u, z: m.chest.h * 0.99, s: [0.9, 1.1, 0.6], shine: 0.75 });
  });

  // Layered woven scarf in the owner's colour, wound twice with sculpted cloth pleats, plus flying tasselled tails.
  const top = m.shoulder.y + 0.03 * u;
  for (const [y, r, tilt] of [[-0.008, 0.069, 0.12], [0.014, 0.059, -0.1]] as const) {
    k.group({ y: top + y * u, z: 0.008, rz: tilt, rx: 0.14 }, () => {
      const coil = sweep(
        Array.from({ length: 33 }, (_, i) => {
          const a = (i / 32) * TAU;
          const rib = 1 + 0.06 * Math.cos(a * 16);
          return {
            at: [Math.sin(a) * r * u, Math.sin(a * 3) * 0.0022 * u, Math.cos(a) * r * 0.95 * u] as V3,
            w: 0.019 * u * rib,
            h: 0.016 * u * rib,
          };
        }),
        { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
      );
      k.add(coil, (_x, _y, z) => (z < -r * 0.5 ? shade(banner, 0.85) : banner));
    });
  }

  const back = -0.056 * u;
  k.part("tail", [0, top, back], () =>
    k.soft(
      (_x, _y, z) => (back + 0.01 - z) / 0.1,
      () => {
        for (const [x, long, drop, w] of [
          [0.022, 0.255, 0.125, 0.032],
          [-0.02, 0.198, 0.17, 0.029],
        ] as const) {
          const cols = 7;
          const tLevels = [0, 0.14, 0.3, 0.48, 0.66, 0.82, 0.92, 1];
          const rows = tLevels.map((t): V3[] =>
            Array.from({ length: cols }, (_, ci) => {
              const a = (ci / (cols - 1)) * 2 - 1;
              const pleat = Math.cos(a * Math.PI * 2) * 0.0045 * t;
              return [
                x * (1 + t * 1.6) + a * w * (0.7 + t * 0.52),
                top - drop * t ** 1.5 + Math.sin(t * 5.8) * 0.022 + pleat,
                back - 0.004 - long * t * 0.92 - (t === 1 && Math.abs(a) > 0.4 ? 0.018 : 0),
              ];
            }),
          );
          k.add(
            sheet(rows, 0.004),
            byCell(cols - 1, (j) => (j >= 5 ? GOLD : j === 4 ? shade(banner, 0.82) : banner)),
          );
          // Individual gold tassels hanging from the end of each scarf tail.
          const lastRow = rows[rows.length - 1]!;
          for (let ti = 0; ti < lastRow.length; ti += 1) {
            if (ti % 2 === 1 && ti > 0 && ti < lastRow.length - 1) continue;
            const p = lastRow[ti]!;
            k.add(
              sweep(
                [
                  { at: p, w: 0.003 },
                  { at: [p[0] * 1.02, p[1] - 0.014, p[2] - 0.01], w: 0.0022 },
                  { at: [p[0] * 1.03, p[1] - 0.028, p[2] - 0.018], w: 0.0008 },
                ],
                { sides: 5, ends: [0.001, 0.001] },
              ),
              GOLD,
              { shine: 0.7 },
            );
          }
        }
      },
    ),
  );

  // Leather throwing-knife bandolier across the breast with brass buckle, stitched holsters and 3 knives.
  k.add(
    sweep(
      smooth(
        [
          { at: [m.chest.w * 0.7, m.shoulder.y + 0.012, 0.01], w: 0.016, h: 0.0055 },
          { at: [m.chest.w * 0.5, m.chest.y + 0.03, m.chest.h * 1.06], w: 0.016, h: 0.0055 },
          { at: [0, m.chest.y - 0.018 * u, m.chest.h * 1.16], w: 0.016, h: 0.0055 },
          { at: [-m.waist.w * 0.95, m.waist.y + 0.014, m.waist.h * 0.7], w: 0.016, h: 0.0055 },
        ],
        12,
      ),
      { sides: 8, side: [0.6, 0.8, 0] },
    ),
    LEATHER,
  );
  for (const [x, y, z] of [
    [0.44, 0.026, 1.14],
    [0.14, 0.0, 1.21],
    [-0.18, -0.026, 1.17],
  ] as const) {
    k.group({ x: x * m.chest.w, y: m.chest.y + y * u, z: z * m.chest.h, rz: -0.28 }, () => {
      k.add(sweep([{ at: [0, -0.034, 0], w: 0.0045, h: 0.0035 }, { at: [0, -0.004, 0], w: 0.0105, h: 0.006 }], { sides: 8, ends: [0.002, "open"] }), DARK);
      k.add(sweep([{ at: [0, -0.006, 0], w: 0.0085, h: 0.004 }, { at: [0, 0.005, 0], w: 0.009, h: 0.004 }], { sides: 4 }), STEEL, { shine: 0.92 });
      k.add(lathe([[0.0065, 0.002], [0.0065, 0.027]], 8), GOLD, { shine: 0.85 });
      k.add(new TorusGeometry(0.006, 0.0016, 5, 10), GOLD, { y: 0.033, shine: 0.85 });
    });
  }
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.78, 12, 9), GLOVE, { x: c * 0.28, z: d * 0.28, s: [1, 1.02, 0.96] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.24, 0.5, 0.78, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return {
          at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
          w: w * (1 - t * 0.22) * (1 + 0.1 * Math.cos(t * 16)),
        };
      });
      k.add(sweep(pts, { sides: 8, ends: ["open", w * 0.45], side: [0, 1, 0] }), tCol(GLOVE));
    };
    function tCol(col: number): Paint {
      return (_x, _y, z) => (z > 0.35 ? shade(col, 0.9) : col);
    }
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.22));
    finger(0.55, -0.35, -2.05, 0.88, 0.22, 0.16);
  });

  // Detailed stitched leather bracer with 3 buckled straps, gold middle band and brass rivets.
  k.add(
    sweep(
      [
        { at: mix(at, from, 0.88), w: 0.0365 * m.arm },
        { at: mix(at, from, 0.56), w: 0.0325 * m.arm },
        { at: mix(at, from, 0.22), w: 0.0285 * m.arm },
      ],
      { sides: 20, ends: [0.002, 0.002] },
    ),
    LEATHER,
  );
  for (const t of [0.3, 0.53, 0.76]) {
    const r = (0.03 + t * 0.009) * m.arm;
    k.add(
      sweep(
        [
          { at: mix(at, from, t), w: r },
          { at: mix(at, from, t + 0.06), w: r + 0.001 },
        ],
        { sides: 18, ends: [0.001, 0.001] },
      ),
      t === 0.53 ? GOLD : DARK,
      { shine: t === 0.53 ? 0.8 : 0.2 },
    );
    const p = mix(at, from, t + 0.03);
    k.add(new SphereGeometry(0.0038, 6, 4), GOLD, { x: p[0] + side * 0.026 * m.arm, y: p[1], z: p[2] + 0.015 * m.arm, shine: 0.85 });
  }
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  // Soft calf boots with ankle wrinkles, front lacing, folded cuffs, and ankle boot-knife on right leg.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.012, z], w: 0.0225 },
          { at: mix(ankle, knee, 0.14), w: 0.025 },
          { at: mix(ankle, knee, 0.24), w: 0.0232 },
          { at: mix(ankle, knee, 0.36), w: 0.028 },
          { at: mix(ankle, knee, 0.56), w: 0.033 },
          { at: mix(ankle, knee, 0.82), w: 0.0345 },
          { at: mix(ankle, knee, 1.0), w: 0.032 },
        ],
        12,
      ),
      { sides: 20, ends: ["open", 0.01] },
    ),
    DARK,
  );
  // Folded suede turn-down cuff at knee with raised stitched trim.
  k.add(
    sweep(
      [
        { at: mix(ankle, knee, 0.74), w: 0.042 },
        { at: mix(ankle, knee, 0.9), w: 0.041 },
        { at: mix(ankle, knee, 0.99), w: 0.0365 },
      ],
      { sides: 20, ends: ["open", 0.003] },
    ),
    LEATHER,
  );
  k.add(sweep([{ at: mix(ankle, knee, 0.74), w: 0.0426 }, { at: mix(ankle, knee, 0.78), w: 0.0426 }], { sides: 18, ends: ["open", "open"] }), shade(LEATHER, 0.75));
  // Front boot straps & crisscross laces.
  for (const t of [0.18, 0.44, 0.62]) {
    const p = mix(ankle, knee, t);
    const rad = 0.026 + t * 0.014;
    k.add(sweep([{ at: p, w: rad }, { at: mix(ankle, knee, t + 0.06), w: rad + 0.001 }], { sides: 16, ends: [0.001, 0.001] }), LEATHER);
    k.add(new SphereGeometry(0.0038, 6, 4), GOLD, { x: p[0] + side * rad * 0.65, y: p[1], z: p[2] + rad * 0.75, shine: 0.8 });
  }
  // Hidden ankle dagger tucked into right outer boot cuff.
  if (side < 0) {
    const p = mix(ankle, knee, 0.72);
    k.group({ x: p[0] - 0.036, y: p[1], z: p[2] + 0.005, rz: 0.14 }, () => {
      k.add(sweep([{ at: [0, -0.055, 0], w: 0.003 }, { at: [0, 0, 0], w: 0.0085, h: 0.005 }], { sides: 8, ends: [0.002, "open"] }), LEATHER);
      k.add(lathe([[0.0055, 0], [0.0055, 0.024]], 8), GOLD, { shine: 0.85 });
      k.add(new SphereGeometry(0.0065, 6, 4), GOLD, { y: 0.028, shine: 0.85 });
    });
  }

  // Pointed flexible thief-boot foot with stitched sole and heel counter.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.16, s: m.unit }, () => {
    const boot = smooth(
      [
        { at: [0, 0.022, -0.026], w: 0.018, h: 0.018 },
        { at: [0, 0.024, 0.004], w: 0.0225, h: 0.021 },
        { at: [0, 0.018, 0.034], w: 0.021, h: 0.015 },
        { at: [0, 0.012, 0.054], w: 0.015, h: 0.011 },
      ],
      8,
    );
    k.add(sweep(boot, { sides: 18, ends: [0.008, 0.014], square: 2.3 }), shade(DARK, 0.92));
    k.add(
      sweep(
        boot.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.04] as V3, w: w * 1.06, h: 0.0038 })),
        { sides: 12, ends: [0.005, 0.01] },
      ),
      0x342a28,
    );
  });
}

function buildDagger(k: Kit, under: boolean): void {
  k.group(under ? { rx: Math.PI - 0.55, rz: 0.12 } : { rx: 0.75, rz: 0.1 }, () => {
    const bladeRings: Ring[] = [
      { at: [0, 0.036, 0], w: 0.021, h: 0.0075 },
      { at: [0, 0.09, 0], w: 0.02, h: 0.0072 },
      { at: [0, 0.145, 0], w: 0.0185, h: 0.0068 },
      { at: [0, 0.185, 0], w: 0.011, h: 0.005 },
      { at: [0, 0.218, 0], w: 0.0015, h: 0.0015 },
    ];
    const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.001] });
    const bp = blade.getAttribute("position");
    for (let j = 0; j < bladeRings.length - 1; j++) {
      if (j > 2) continue;
      for (const idx of [2, 6]) {
        const kIdx = j * 8 + idx;
        bp.setZ(kIdx, bp.getZ(kIdx) * 0.52);
      }
      for (const idx of [1, 3, 5, 7]) {
        const kIdx = j * 8 + idx;
        bp.setX(kIdx, bp.getX(kIdx) * 0.65);
        bp.setZ(kIdx, bp.getZ(kIdx) * 1.15);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (x) => (Math.abs(x) < 0.006 ? 0x8f9aa8 : STEEL), { facet: true, shine: 0.95 });

    // Swept gold crossguard with bulbous finials + emerald center gem.
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.048, 0.045, 0], w: 0.008 },
            { at: [-0.022, 0.036, 0], w: 0.0072 },
            { at: [0, 0.033, 0], w: 0.011 },
            { at: [0.022, 0.036, 0], w: 0.0072 },
            { at: [0.048, 0.045, 0], w: 0.008 },
          ],
          11,
        ),
        { sides: 10, ends: [0.004, 0.004], side: [0, 1, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    k.add(shape.gem(0.0055), EMERALD, { y: 0.035, z: 0.009, shine: 0.8 });
    // Cord-bound dark grip + faceted gold pommel.
    k.add(lathe(Array.from({ length: 7 }, (_, i) => [i % 2 ? 0.0115 : 0.0095, -0.034 + i * 0.0105] as const), 14, { ends: ["open", "open"] }), DARK);
    k.add(lathe([[0.008, -0.055], [0.015, -0.045], [0.014, -0.038], [0.008, -0.033]], 14, { ends: [0.003, "open"] }), GOLD, { shine: 0.85 });
  });
}

function buildSylvi(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: GREEN, sleeve: shade(GREEN, 1.1), cuff: shade(GREEN, 1.1), legs: LEGGINGS, boots: DARK, belt: LEATHER },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  // Legs (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      const thighRings = smooth(
        [
          { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
          { at: lerp(hip, mid, 0.42), w: 0.038 * M.leg },
          { at: lerp(hip, mid, 0.78), w: 0.0335 * M.leg },
          { at: lerp(hip, mid, 1.05), w: 0.0305 * M.leg },
        ],
        10,
      );
      k.add(sweep(thighRings, { sides: 20, ends: ["open", 0.015 * M.leg] }), LEGGINGS as Paint);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, M, end, mid));
    });
  });

  // Upper body: chest -> tail -> head, armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      k.group({ z: M.lean ?? 0 }, () => buildChestGear(k, { ...fit, m: { ...M, shoulder: { ...M.shoulder, z: 0 } } }));
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const sleeveCol = shade(GREEN, 1.1);
              // Cloth elbow folds & puffed cuff gathering into bracer.
              const armRings = smooth(
                [
                  up(-0.16, 0.029),
                  up(0.22, 0.039),
                  up(0.75, 0.031),
                  up(0.92, 0.0285),
                  down(0.06, 0.032),
                  down(0.18, 0.033),
                  down(0.45, 0.0315),
                  down(0.84, 0.024),
                ],
                16,
              );
              k.add(sweep(armRings, { sides: 20, ends: [0.014 * M.arm, "open"] }), sleeveCol);
            });
            buildHand(k, M, end, mid, side);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildDagger(k, false)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildDagger(k, true));
      });
    });
  });
}

export const sylvi: Finished = {
  gait: finished("sylvi")!.gait,
  build: (k, banner) => buildSylvi(k, banner),
};
