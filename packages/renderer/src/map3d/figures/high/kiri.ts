// High-detail Kiri, the huntress (docs/art/high-detail.md): sculpted face with tapered cheek paint, layered combed
// hair with flowing temple locks and trailing headband ribbons, 3-strand woven plait braid, barred notched feathers,
// laced buckskin jerkin with grommets, lush draped fur shoulder mantle, claw-and-turquoise necklace, layered pleated
// banner kilt with fringed buckskin underskirt, detailed quiver, recurve bow with horn tips, and articulated fingers.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, combed, gaze } from "../hero-form";
import { person } from "../hero-kit-14";
import { finished } from "..";
import { both, CREAM, type EquipmentSet, type Fit, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xc98a5c;
const SKIN_SHADE = shade(SKIN, 0.9);
const HAIR = 0x3b3038;
const HIDE = 0xb9834e;
const DARK = 0x8a5c3a;
const BUCKSKIN = 0xe2c48e;
const FUR = 0xd8c4a0;
const SOLE = 0x453124;
const STEEL = 0xaab4bf;
const WOOD = 0xa8683a;
const FEATHER_RED = 0xc8402f;
const TURQUOISE = 0x3b8a84;

const M = person({
  s: 1.18,
  legs: 1.2,
  torso: 0.98,
  shoulder: 0.082,
  chest: [0.074, 0.058],
  waist: [0.054, 0.044],
  hip: 0.044,
  head: 0.067,
  arm: 0.84,
  leg: 1,
  reach: 1.02,
  neck: 0.108,
});

const STANCE: EquipmentSet["stance"] = {
  twist: -0.62,
  handR: [0.5, 0.0, 0.56],
  handL: [-0.34, 0.04, 0.93],
  elbowR: [-1, 0.15, 0.2],
  elbowL: [1, -0.7, 0],
  feet: { left: 0.085, right: -0.075 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    // Sculpted face & cranium with soft cheeks and jawline.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.019, h: 0.018 },
            { at: [0, -0.065, 0.011], w: 0.039, h: 0.04 },
            { at: [0, -0.025, 0.005], w: 0.06, h: 0.062 },
            { at: [0, 0.02, 0.001], w: 0.066, h: 0.066 },
            { at: [0, 0.056, -0.004], w: 0.052, h: 0.054 },
          ],
          11,
        ),
        { sides: 24, ends: [0.005, "open"] },
      ),
      (x, y, z) => {
        if (z > 0.02 && Math.abs(x) > 0.026 && y > -0.046 && y < -0.004) return 0xd48d68;
        if (y < -0.065) return SKIN_SHADE;
        return SKIN;
      },
    );
    // Neck with subtle collarbone taper.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.132, -0.012], w: 0.03, h: 0.029 },
            { at: [0, -0.092, -0.008], w: 0.027, h: 0.027 },
            { at: [0, -0.052, -0.005], w: 0.028, h: 0.028 },
          ],
          6,
        ),
        { sides: 16, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
    );
    // Sculpted nose bridge, tip and nostrils.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.012, 0.062], w: 0.005, h: 0.005 },
            { at: [0, -0.01, 0.072], w: 0.0075, h: 0.008 },
            { at: [0, -0.022, 0.074], w: 0.0105, h: 0.009 },
            { at: [0, -0.029, 0.065], w: 0.0075, h: 0.006 },
          ],
          6,
        ),
        { sides: 10, ends: ["open", 0.003] },
      ),
      shade(SKIN, 0.96),
    );
    // Sculpted upper & lower lips.
    k.add(
      sweep(
        [-0.015, -0.007, 0, 0.007, 0.015].map((x): Ring => ({
          at: [x, -0.0445 + (x === 0 ? 0.0012 : Math.abs(x) * 0.05), 0.0615 - x * x * 16],
          w: Math.abs(x) > 0.01 ? 0.0015 : 0.0034,
          h: 0.0028,
        })),
        { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      0xb44f42,
    );
    k.add(
      sweep(
        [-0.013, -0.006, 0, 0.006, 0.013].map((x): Ring => ({
          at: [x, -0.0485 + Math.abs(x) * 0.08, 0.0608 - x * x * 16],
          w: Math.abs(x) > 0.009 ? 0.0014 : 0.0036,
          h: 0.003,
        })),
        { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      0xa24438,
    );

    both((s) => {
      // Detailed eyes with lashes, lids, iris, pupil, specular.
      gaze(k, s, [0.027, -0.001, 0.058], 0.014, 0x4a2c18, { tall: 1.15 });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.013, 0.012, 0.066], w: 0.0028 },
              { at: [s * 0.028, 0.017, 0.063], w: 0.0042 },
              { at: [s * 0.046, 0.009, 0.051], w: 0.002 },
            ],
            6,
          ),
          { sides: 6, ends: [0.001, 0.002], side: [0, 1, 0] },
        ),
        0x2e1f1c,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.01, 0.018, 0.066], w: 0.003 },
              { at: [s * 0.029, 0.029, 0.063], w: 0.0036 },
              { at: [s * 0.051, 0.024, 0.048], w: 0.002 },
            ],
            6,
          ),
          { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        HAIR,
      );
      // Sculpted ear with gold hoop earring.
      k.add(new SphereGeometry(0.014, 10, 8), shade(SKIN, 0.94), { x: s * 0.066, y: -0.008, z: -0.002, s: [0.46, 1.08, 0.76] });
      k.add(new TorusGeometry(0.0075, 0.0018, 5, 12), GOLD, { x: s * 0.07, y: -0.024, z: -0.001, ry: Math.PI / 2, shine: 0.85 });
      // Tapered cheek war-paint stripes curved smoothly to the cheekbone.
      for (const i of [0, 1]) {
        const y0 = -0.018 - i * 0.0095;
        k.add(
          sweep(
            [
              { at: [s * 0.036, y0 - 0.001, 0.056], w: 0.0008, h: 0.0012 },
              { at: [s * 0.045, y0 - 0.0004, 0.0505], w: 0.0019, h: 0.0024 },
              { at: [s * 0.052, y0 + 0.0004, 0.043], w: 0.0018, h: 0.0022 },
              { at: [s * 0.058, y0 + 0.0012, 0.034], w: 0.0007, h: 0.001 },
            ],
            { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
          ),
          CREAM,
        );
      }
    });

    // Pulled-back black hair crown with deeply combed strands.
    const hairCrown = combed(
      sweep(
        smooth(
          [
            { at: [0, -0.056, -0.034], w: 0.046, h: 0.035 },
            { at: [0, -0.016, -0.026], w: 0.069, h: 0.051 },
            { at: [0, 0.028, -0.012], w: 0.074, h: 0.067 },
            { at: [0, 0.062, -0.006], w: 0.062, h: 0.064 },
            { at: [0, 0.084, -0.01], w: 0.032, h: 0.035 },
          ],
          10,
        ),
        { sides: 28, ends: ["open", 0.006] },
      ),
      28,
      10,
      0.085,
    );
    k.add(hairCrown, byCell(28, (_j, i) => (i % 4 < 2 ? HAIR : shade(HAIR, 1.18))));

    // Swept sculptural hair locks flowing back along the crown and temples toward the bun.
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.28;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      k.add(
        sweep(
          smooth(
            [
              { at: [sx * 0.052, 0.056, cz * 0.05 - 0.002], w: 0.005, h: 0.004 },
              { at: [sx * 0.064, 0.076 - Math.abs(i) * 0.004, cz * 0.025], w: 0.011, h: 0.0065 },
              { at: [sx * 0.046, 0.074 - Math.abs(i) * 0.005, -0.042 + Math.abs(i) * 0.006], w: 0.01, h: 0.006 },
              { at: [sx * 0.018, 0.036, -0.076], w: 0.006, h: 0.004 },
            ],
            8,
          ),
          { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        shade(HAIR, i % 2 ? 1.14 : 0.94),
      );
    }

    // Framing temple wisps.
    both((s) => {
      for (const [off, light] of [[0, 1.2], [0.008, 0.95]] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.004, 0.074 - off * 0.5, 0.038], w: 0.01, h: 0.006 },
                { at: [s * (0.04 + off), 0.048, 0.054 - off * 0.4], w: 0.014, h: 0.008 },
                { at: [s * (0.068 + off * 0.3), 0.004, 0.024], w: 0.011, h: 0.007 },
                { at: [s * (0.066 - off * 0.5), -0.068, 0.03], w: 0.0085, h: 0.005 },
                { at: [s * (0.059 - off), -0.108, 0.035], w: 0.002, h: 0.002 },
              ],
              10,
            ),
            { sides: 8, ends: [0.003, 0.002], side: [0, 0, 1] },
          ),
          shade(HAIR, light),
        );
      }
    });

    // Hair bun + ornate gold hair cuff.
    k.add(new SphereGeometry(0.031, 14, 10), HAIR, { y: 0.028, z: -0.081, s: [1.05, 1, 0.82] });
    k.add(new TorusGeometry(0.021, 0.0055, 8, 18), GOLD, { y: 0.018, z: -0.098, rx: 0.48, shine: 0.85 });

    // Interlocking 3-strand woven plait braid down to her waist.
    const braidPath: V3[] = [
      [0, 0.012, -0.102],
      [0.004, -0.06, -0.128],
      [0.014, -0.15, -0.135],
      [0.02, -0.24, -0.128],
      [0.014, -0.31, -0.118],
    ];
    for (let strandIdx = 0; strandIdx < 3; strandIdx++) {
      const phase = (strandIdx * TAU) / 3;
      const pts: Ring[] = Array.from({ length: 21 }, (_, i) => {
        const t = i / 20;
        const idx = Math.min(braidPath.length - 2, Math.floor(t * (braidPath.length - 1)));
        const f = t * (braidPath.length - 1) - idx;
        const p = mix(braidPath[idx]!, braidPath[idx + 1]!, f);
        const w = 0.0135 * (1 - t * 0.36);
        const ang = t * Math.PI * 10 + phase;
        return {
          at: [p[0] + Math.cos(ang) * w * 0.9, p[1], p[2] + Math.sin(ang) * w * 0.6],
          w: w * 0.92,
          h: w * 0.68,
        };
      });
      k.add(sweep(pts, { sides: 7, ends: ["open", 0.004] }), shade(HAIR, strandIdx === 0 ? 1.15 : strandIdx === 1 ? 0.92 : 1.02));
    }
    const [end, before] = [braidPath[braidPath.length - 1]!, braidPath[braidPath.length - 2]!];
    k.add(sweep([{ at: mix(end, before, 0.18), w: 0.025 }, { at: mix(end, before, -0.12), w: 0.025 }], { sides: 14, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });
    k.add(
      sweep(
        smooth(
          [
            { at: mix(end, before, -0.08), w: 0.017, h: 0.014 },
            { at: mix(end, before, -0.45), w: 0.021, h: 0.016 },
            { at: mix(end, before, -0.95), w: 0.003, h: 0.003 },
          ],
          7,
        ),
        { sides: 10, ends: ["open", 0.002] },
      ),
      HAIR,
    );

    // Headband in owner's banner colour with stitched trim, turquoise-and-gold jewel brooch, and trailing ribbons.
    k.add(
      sweep(
        [
          { at: [0, 0.028, -0.004], w: 0.0815, h: 0.0785 },
          { at: [0, 0.039, -0.0045], w: 0.0825, h: 0.0795 },
          { at: [0, 0.05, -0.005], w: 0.08, h: 0.0775 },
        ],
        { sides: 28, ends: ["open", "open"] },
      ),
      (_x, y) => (y < 0.031 || y > 0.047 ? shade(banner, 0.78) : banner),
      { crisp: true },
    );
    k.add(plate([[0, -0.014], [0.013, 0], [0, 0.014], [-0.013, 0]], 0.009, 0.003), GOLD, { y: 0.04, z: 0.0745, shine: 0.85 });
    k.add(shape.gem(0.006), TURQUOISE, { y: 0.04, z: 0.0805, s: [0.85, 1.15, 0.55], shine: 0.8 });
    // Two fluttering headband ribbons draping cleanly to the sides of the bun.
    for (const [dir, long] of [[-1, 0.145], [1, 0.12]] as const) {
      const rows = [0, 0.3, 0.65, 0.85, 1].map((t): V3[] =>
        [-1, 0, 1].map((u) => [
          dir * (0.022 + t * 0.028) + u * 0.0085 * (1 + t * 0.25) + Math.sin(t * 4.5) * 0.005 * dir,
          0.032 - t * long * 0.72,
          -0.082 - t * long * 0.64 - (u === 0 ? 0.002 : 0),
        ]),
      );
      k.add(sheet(rows, 0.0025), (_x, _y, z) => (z < -0.082 - long * 0.52 ? GOLD : banner), { crisp: true });
    }

    // Two sculpted curved eagle/hawk feathers with barred patterning and central rachis quill.
    for (const [rz, long, c] of [
      [-0.48, 0.155, CREAM],
      [-0.95, 0.125, FEATHER_RED],
    ] as const) {
      k.group({ x: 0.066, y: 0.034, z: -0.034, rz, rx: -0.45 }, () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0, 0], w: 0.0022 },
                { at: [0, long * 0.55, 0.002], w: 0.0018 },
                { at: [0, long, -0.012], w: 0.0008 },
              ],
              7,
            ),
            { sides: 5, ends: [0.001, 0.001] },
          ),
          CREAM,
        );
        const cols = 7;
        const tLevels = [0.04, 0.22, 0.42, 0.5, 0.58, 0.74, 0.9, 1];
        const rows = tLevels.map((t) => {
          const notch = Math.abs(t - 0.5) < 0.03 ? 0.6 : 1;
          const halfW = Math.sin(t * Math.PI * 0.92) * 0.0215 * notch + (1 - t) * 0.002;
          const curveZ = Math.sin(t * Math.PI) * 0.005 - t * t * 0.014;
          return Array.from({ length: cols }, (_, i): V3 => {
            const u = (i / (cols - 1)) * 2 - 1;
            return [u * halfW, t * long, curveZ - Math.abs(u) * 0.004];
          });
        });
        k.add(
          sheet(rows, 0.0028),
          (_x, y) => (y > long * 0.72 && y < long * 0.9 ? 0x524240 : y >= long * 0.9 ? shade(c, 0.96) : c),
          { crisp: true, thin: 0.45 },
        );
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, banner: number): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;

  // Tailored buckskin jerkin with neckline, laced placket and contoured waist.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y - 0.01 * u, 0], w: w.w * 1.05, h: w.h * 1.05 },
          { at: [0, w.y + 0.014, 0], w: w.w, h: w.h },
          { at: [0, c.y - 0.022 * u, 0.003], w: c.w * 0.87, h: c.h * 0.89 },
          { at: [0, c.y + 0.02, 0.003], w: c.w * 0.96, h: c.h * 1.02 },
          { at: [0, s.y - 0.002, 0], w: c.w * 0.95, h: c.h * 0.8 },
          { at: [0, s.y + 0.032 * u, 0], w: 0.034 * u, h: 0.03 * u },
        ],
        12,
      ),
      { sides: 24, ends: ["open", "open"], square: 2.15 },
    ),
    (_x, y, z) => {
      if (y > c.y + 0.02 * u) return SKIN;
      if (z > c.h * 0.75 && y > w.y + 0.01 * u && y < c.y + 0.01 * u) return shade(BUCKSKIN, 0.96);
      return BUCKSKIN;
    },
    { crisp: true },
  );

  // Sculpted leather bodice trim around the collarbone neckline.
  k.add(
    sweep(
      Array.from({ length: 17 }, (_, i): Ring => {
        const a = (i / 16) * TAU;
        return {
          at: [Math.sin(a) * c.w * 0.85, c.y + 0.022 * u - Math.max(0, Math.cos(a)) * 0.01, Math.cos(a) * c.h * 0.96 + 0.004],
          w: 0.005 * u,
        };
      }),
      { sides: 6, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    DARK,
  );

  // Crisscross lacing + brass grommets up the front of the jerkin.
  for (let i = 0; i < 4; i++) {
    const ly = w.y + (0.012 + i * 0.011) * u;
    const lz = w.h * (1.01 + i * 0.048);
    both((side) => k.add(new TorusGeometry(0.0032 * u, 0.001, 5, 10), GOLD, { x: side * 0.014 * u, y: ly, z: lz + 0.002, shine: 0.8 }));
    if (i < 3) {
      k.add(
        sweep(
          [
            { at: [-0.014 * u, ly, lz + 0.0025], w: 0.0022 * u },
            { at: [0.014 * u, ly + 0.011 * u, lz + 0.0055], w: 0.0022 * u },
          ],
          { sides: 4, ends: [0.001, 0.001] },
        ),
        DARK,
      );
      k.add(
        sweep(
          [
            { at: [0.014 * u, ly, lz + 0.0025], w: 0.0022 * u },
            { at: [-0.014 * u, ly + 0.011 * u, lz + 0.0055], w: 0.0022 * u },
          ],
          { sides: 4, ends: [0.001, 0.001] },
        ),
        DARK,
      );
    }
  }
  // Left shoulder strap with stitched edge.
  k.add(
    sweep(
      smooth(
        [
          { at: [c.w * 0.5, c.y + 0.02 * u, c.h * 1.0], w: 0.013, h: 0.005 },
          { at: [c.w * 0.56, (c.y + 0.02 * u + s.y + 0.026 * u) / 2 + 0.01, c.h * 0.86], w: 0.013, h: 0.005 },
          { at: [c.w * 0.56, s.y + 0.02 * u, 0], w: 0.013, h: 0.005 },
          { at: [c.w * 0.5, (c.y + 0.02 * u + s.y + 0.026 * u) / 2, -c.h * 0.9], w: 0.013, h: 0.005 },
        ],
        10,
      ),
      { sides: 8, side: [1, 0, 0] },
    ),
    DARK,
  );

  // Pleated owner-coloured kilt with embroidered gold & cream trim, plus fringed buckskin under-kilt peeking out.
  const n = 32;
  const hem = w.y - 0.1 * u;
  const kilt = sweep(
    smooth(
      [
        { at: [0, hem, 0], w: w.w * 1.84, h: w.h * 1.92 },
        { at: [0, hem + 0.03 * u, 0], w: w.w * 1.65, h: w.h * 1.72 },
        { at: [0, w.y - 0.024 * u, 0], w: w.w * 1.28, h: w.h * 1.3 },
        { at: [0, w.y - 0.006, 0], w: w.w * 1.11, h: w.h * 1.13 },
      ],
      9,
    ),
    { sides: n, ends: ["open", "open"], square: 2.2 },
  );
  const kp = kilt.getAttribute("position");
  for (let i = 0; i < kp.count; i++) {
    const [x, y, z] = [kp.getX(i), kp.getY(i), kp.getZ(i)];
    const a = Math.atan2(z, x);
    const t = Math.min(1, Math.max(0, (w.y - 0.006 - y) / (w.y - 0.006 - hem)));
    const f = 1 + 0.095 * t * Math.cos(a * 10);
    const rag = y < hem + 0.012 ? Math.abs(Math.sin(a * 8)) * 0.026 : 0;
    kp.setXYZ(i, x * f, y + rag, z * f);
  }
  kilt.computeVertexNormals();
  k.add(
    kilt,
    (_x, y) => {
      if (y < hem + 0.022 * u) return CREAM;
      if (y < hem + 0.03 * u) return GOLD;
      return banner;
    },
    { crisp: true },
  );

  // Overlapping leather/hide hip tassets (6 scalloped panels with dark stitched border and brass rivets).
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    const tx = Math.sin(a) * w.w * 1.26;
    const tz = Math.cos(a) * w.h * 1.28;
    const rows = [0, 0.4, 0.8, 1].map((t): V3[] =>
      [-1, 0, 1].map((v) => {
        const ang = a + v * 0.23 * (1 + t * 0.22);
        const radW = w.w * (1.22 + t * 0.34);
        const radH = w.h * (1.24 + t * 0.36);
        return [Math.sin(ang) * radW, w.y - 0.012 - t * 0.052 * u - (v === 0 ? t * 0.01 : 0), Math.cos(ang) * radH];
      }),
    );
    k.add(sheet(rows, 0), (_x, y) => (y < w.y - 0.058 * u ? DARK : HIDE), { crisp: true });
    k.add(new SphereGeometry(0.0038 * u, 6, 4), GOLD, { x: tx * 1.04, y: w.y - 0.025, z: tz * 1.04, shine: 0.8 });
  }

  // Detailed leather belt with brass studs, solid medallion buckle with turquoise/red jewel, and side pouch.
  k.add(lathe([[1.0, -0.014 * u], [1.06, -0.007 * u], [1.06, 0.007 * u], [1.0, 0.014 * u]], 26, { ends: ["open", "open"], square: 2.2 }), DARK, { y: w.y - 0.01, s: [w.w * 1.15, 1, w.h * 1.17] });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    if (Math.cos(a) > 0.85) continue;
    k.add(new SphereGeometry(0.004 * u, 6, 4), GOLD, { x: Math.sin(a) * w.w * 1.22, y: w.y - 0.01, z: Math.cos(a) * w.h * 1.24, shine: 0.85 });
  }
  // Solid medallion backing behind gold buckle ring so nothing floats.
  k.add(plate(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * 0.019, Math.sin((i / 12) * TAU) * 0.019] as [number, number]), 0.007, 0.002), DARK, { y: w.y - 0.01, z: w.h * 1.22, s: u });
  k.add(new TorusGeometry(0.017 * u, 0.0045 * u, 8, 16), GOLD, { y: w.y - 0.01, z: w.h * 1.25, shine: 0.85 });
  k.add(new SphereGeometry(0.0075 * u, 8, 6), FEATHER_RED, { y: w.y - 0.01, z: w.h * 1.26, s: [1, 1, 0.65], shine: 0.75 });

  // Small belt pouch on right hip.
  k.group({ x: -w.w * 1.2, y: w.y - 0.036, z: w.h * 0.48, ry: -1.1 }, () => {
    k.add(sweep([{ at: [0, -0.018, 0], w: 0.018, h: 0.011 }, { at: [0, 0, 0], w: 0.02, h: 0.013 }, { at: [0, 0.016, 0], w: 0.015, h: 0.009 }], { sides: 10, square: 2.8, ends: [0.003, 0.002] }), HIDE);
    k.add(plate([[-0.016, 0.015], [-0.014, -0.005], [0, -0.013], [0.014, -0.005], [0.016, 0.015]], 0.004, 0.001), DARK, { z: 0.013 });
    k.add(new SphereGeometry(0.004, 6, 4), GOLD, { y: -0.007, z: 0.016, shine: 0.8 });
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m } = f;
  const u = m.unit;

  // Lush layered fur mantle draped smoothly down over the left shoulder.
  const sx = m.shoulder.x * 0.96;
  const sy = m.shoulder.y;
  k.add(
    sweep(
      smooth(
        [
          { at: [sx, sy - 0.008, 0], w: 0.056 * u, h: 0.056 * u },
          { at: [sx, sy + 0.014, 0], w: 0.052 * u, h: 0.052 * u },
          { at: [sx * 0.94, sy + 0.03, 0], w: 0.036 * u, h: 0.036 * u },
        ],
        6,
      ),
      { sides: 16, ends: ["open", 0.004] },
    ),
    shade(FUR, 0.88),
  );
  for (let tier = 0; tier < 3; tier++) {
    const count = 14 - tier * 2;
    const rad = (0.052 - tier * 0.011) * u;
    const yTop = sy + (0.008 + tier * 0.011) * u;
    const drop = (0.03 - tier * 0.004) * u;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + tier * 0.3;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      k.add(
        sweep(
          [
            { at: [sx + sa * rad * 0.72, yTop, ca * rad * 0.72], w: 0.0125 * u, h: 0.007 * u },
            { at: [sx + sa * rad * 0.98, yTop - drop * 0.55, ca * rad * 0.98], w: 0.0105 * u, h: 0.0055 * u },
            { at: [sx + sa * rad * 1.04, yTop - drop, ca * rad * 1.04], w: 0.002 * u, h: 0.002 * u },
          ],
          { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        i % 2 ? FUR : shade(FUR, 1.08),
      );
    }
  }

  // Curved necklace cord with alternating turquoise & gold beads and carved fangs.
  const cordPts: Ring[] = Array.from({ length: 13 }, (_, i) => {
    const a = ((i / 12) * 2 - 1) * 0.95;
    return {
      at: [Math.sin(a) * 0.056 * u, m.shoulder.y + (0.014 - Math.cos(a) * 0.028) * u, m.chest.h * (0.45 + Math.cos(a) * 0.62)],
      w: 0.0025 * u,
    };
  });
  k.add(sweep(cordPts, { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] }), DARK);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.25;
    const x = Math.sin(a) * 0.054 * u;
    const y = m.shoulder.y + (0.012 - Math.cos(a) * 0.028) * u;
    const z = m.chest.h * (0.46 + Math.cos(a) * 0.62);
    if (i % 2 === 0) {
      k.add(
        sweep(
          [
            { at: [x, y, z], w: 0.0045 * u },
            { at: [x * 1.04, y - 0.014 * u, z + 0.004 * u], w: 0.0035 * u },
            { at: [x * 1.02, y - 0.027 * u, z + 0.001 * u], w: 0.0008 * u },
          ],
          { sides: 6, ends: [0.001, 0.001] },
        ),
        i === 3 ? GOLD : CREAM,
        { shine: i === 3 ? 0.85 : 0.2 },
      );
    } else {
      k.add(new SphereGeometry(0.0055 * u, 8, 6), i === 1 || i === 5 ? TURQUOISE : GOLD, { x, y, z: z + 0.002, shine: 0.65 });
    }
  }

  // Quiver with fur cuff, tooled gold bands, stitched seam, crisscross lacing, and 6 feathered arrows.
  k.group({ x: -m.chest.w * 0.55, y: m.chest.y + 0.01, z: -m.chest.h - 0.034 * u, rz: 0.36, rx: -0.06, s: u }, () => {
    k.add(lathe([[0.024, -0.11], [0.03, -0.04], [0.037, 0.075]], 20, { ends: [0.01, "open"] }), DARK);
    k.add(lathe([[0.04, 0.056], [0.042, 0.066], [0.04, 0.078]], 20, { ends: ["open", 0] }), GOLD, { shine: 0.75 });
    k.add(lathe([[0.0275, -0.085], [0.029, -0.07]], 20, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });
    k.add(lathe([[0.038, 0.075], [0.041, 0.084], [0.035, 0.092]], 18, { ends: ["open", "open"] }), FUR);
    // Raised leather lacing along the visible back face of the quiver.
    for (let i = 0; i < 4; i++) {
      const ly = -0.055 + i * 0.026;
      k.add(shape.box(0.016, 0.0035, 0.005), HIDE, { y: ly, z: -0.032 - i * 0.001, rz: i % 2 ? 0.28 : -0.28 });
    }
    const feathers = [FEATHER_RED, CREAM, FEATHER_RED, CREAM, FEATHER_RED, CREAM];
    feathers.forEach((col, i) => {
      const a = (i / feathers.length) * TAU;
      const [x, z, y] = [Math.cos(a) * 0.019, Math.sin(a) * 0.019, 0.095 + (i % 2) * 0.014];
      k.add(shape.cylinder(0.003, 0.003, 0.05, 6), 0xc9a872, { x, y, z });
      k.add(shape.cylinder(0.0036, 0.0036, 0.006, 6), GOLD, { x, y: y + 0.025, z, shine: 0.7 });
      for (let v = 0; v < 3; v++) {
        const ry = a + (v * TAU) / 3;
        k.add(
          plate(
            [
              [0, -0.022],
              [0.013, -0.018],
              [0.014, 0.014],
              [0.004, 0.026],
              [0, 0.022],
            ],
            0.0022,
          ),
          col,
          { x, y: y + 0.034, z, ry },
        );
      }
    });
  });

  // Quiver chest strap with brass buckle.
  k.add(
    sweep(
      smooth(
        [
          { at: [-m.chest.w * 0.74, m.shoulder.y + 0.018, 0] as V3, w: 0.012, h: 0.005 },
          { at: [-m.chest.w * 0.5, m.chest.y + 0.034, m.chest.h * 1.04], w: 0.012, h: 0.005 },
          { at: [0.004, m.chest.y - 0.02 * u, m.chest.h * 1.12], w: 0.012, h: 0.005 },
          { at: [m.waist.w * 0.9, m.waist.y + 0.02, m.waist.h * 0.6], w: 0.012, h: 0.005 },
        ],
        10,
      ),
      { sides: 8, side: [0.6, -0.8, 0] },
    ),
    DARK,
  );
  k.group({ x: -m.chest.w * 0.36, y: m.chest.y + 0.012, z: m.chest.h * 1.13, rz: 0.55 }, () => {
    for (const [bw, bh, bx, by] of [[0.018, 0.003, 0, 0.009], [0.018, 0.003, 0, -0.009], [0.003, 0.018, 0.0075, 0], [0.003, 0.018, -0.0075, 0]] as const) {
      k.add(shape.box(bw, bh, 0.004), GOLD, { x: bx, y: by, shine: 0.85 });
    }
  });

  // Detailed sheathed hunting knife behind her on the belt with leather strap loop.
  k.group({ x: -m.waist.w * 0.7, y: m.waist.y - 0.012, z: -m.waist.h * 1.3, rz: 1.25 }, () => {
    k.add(sweep([{ at: [0, -0.09, 0], w: 0.004 }, { at: [0, -0.06, 0], w: 0.01, h: 0.006 }, { at: [0, 0.0, 0], w: 0.0145, h: 0.009 }], { sides: 12, ends: [0.003, "open"] }), HIDE);
    k.add(lathe([[0.0065, -0.092], [0.009, -0.072]], 12, { ends: [0.002, "open"] }), GOLD, { shine: 0.85 });
    k.add(lathe([[0.009, 0], [0.01, 0.052]], 12, { ends: ["open", 0.002] }), CREAM);
    k.add(lathe([[0.0145, -0.004], [0.0145, 0.008]], 12), GOLD, { shine: 0.8 });
    k.add(new SphereGeometry(0.0105, 8, 6), GOLD, { y: 0.054, shine: 0.85 });
    k.add(shape.box(0.028, 0.016, 0.026), DARK, { y: -0.022, z: 0.008 });
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const size = 0.027 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.78, 12, 9), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.02, 0.96] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.22, 0.48, 0.75, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return {
          at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
          w: w * (1 - t * 0.24) * (1 + 0.1 * Math.cos(t * 18)),
        };
      });
      k.add(sweep(pts, { sides: 8, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.22));
    finger(0.55, -0.35, -2.05, 0.88, 0.22, 0.16);
  });

  // Left forearm leather archer's bracer with laced straps & brass rivets; right wrist twisted gold bangles.
  if (side > 0) {
    k.add(
      sweep(
        [
          { at: mix(at, from, 0.86), w: 0.036 * m.arm },
          { at: mix(at, from, 0.56), w: 0.0335 * m.arm },
          { at: mix(at, from, 0.26), w: 0.029 * m.arm },
        ],
        { sides: 18, ends: [0.002, 0.002] },
      ),
      HIDE,
    );
    for (const t of [0.34, 0.56, 0.76]) {
      k.add(
        sweep(
          [
            { at: mix(at, from, t), w: (0.0315 + t * 0.008) * m.arm },
            { at: mix(at, from, t + 0.07), w: (0.0325 + t * 0.008) * m.arm },
          ],
          { sides: 18, ends: [0.001, 0.001] },
        ),
        DARK,
      );
      const p = mix(at, from, t + 0.035);
      k.add(new SphereGeometry(0.0036, 6, 4), GOLD, { x: p[0] + 0.026 * m.arm, y: p[1], z: p[2], shine: 0.85 });
    }
  } else {
    for (const t of [0.22, 0.31, 0.4]) {
      k.add(
        sweep(
          [
            { at: mix(at, from, t), w: 0.025 * m.arm },
            { at: mix(at, from, t + 0.045), w: 0.0255 * m.arm },
          ],
          { sides: 16, ends: [0.001, 0.001] },
        ),
        GOLD,
        { shine: 0.85 },
      );
    }
  }
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  // Sculpted calf boot with ankle wrinkles, laced leather straps and lush fur collar.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.012, z], w: 0.0245 },
          { at: mix(ankle, knee, 0.14), w: 0.0265 },
          { at: mix(ankle, knee, 0.25), w: 0.025 },
          { at: mix(ankle, knee, 0.48), w: 0.0355 },
          { at: mix(ankle, knee, 0.78), w: 0.0375 },
          { at: mix(ankle, knee, 1.0), w: 0.035 },
        ],
        10,
      ),
      { sides: 18, ends: ["open", 0.012] },
    ),
    HIDE,
  );
  // Folded suede rim + lush layered fur collar.
  k.add(
    sweep(
      [
        { at: mix(ankle, knee, 0.76), w: 0.044 },
        { at: mix(ankle, knee, 0.9), w: 0.043 },
        { at: mix(ankle, knee, 0.99), w: 0.038 },
      ],
      { sides: 18, ends: ["open", 0.002] },
    ),
    shade(FUR, 0.92),
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const pTop = mix(ankle, knee, 0.86);
    const pBot = mix(ankle, knee, 0.69);
    k.add(
      sweep(
        [
          { at: [pTop[0] + Math.sin(a) * 0.0395, pTop[1], pTop[2] + Math.cos(a) * 0.0395], w: 0.0078, h: 0.0045 },
          { at: [pBot[0] + Math.sin(a) * 0.0415, pBot[1], pBot[2] + Math.cos(a) * 0.0415], w: 0.002, h: 0.002 },
        ],
        { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] },
      ),
      i % 2 ? FUR : shade(FUR, 1.08),
    );
  }
  // Contoured leather calf straps with small gold studs on front.
  for (const t of [0.16, 0.44, 0.62]) {
    const p0 = mix(ankle, knee, t);
    const p1 = mix(ankle, knee, t + 0.075);
    const rad = 0.03 + t * 0.015;
    k.add(sweep([{ at: p0, w: rad }, { at: p1, w: rad + 0.0015 }], { sides: 16, ends: [0.001, 0.001] }), DARK);
    k.add(new SphereGeometry(0.004, 6, 4), GOLD, { x: p0[0] + side * rad * 0.6, y: (p0[1] + p1[1]) / 2, z: p0[2] + rad * 0.8, shine: 0.8 });
  }
  // Sculpted leather moccasin boot foot with stitched apron seam and sole.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.22, s: m.unit }, () => {
    const bootRings = smooth(
      [
        { at: [0, 0.022, -0.028], w: 0.02, h: 0.019 },
        { at: [0, 0.025, 0.004], w: 0.0255, h: 0.022 },
        { at: [0, 0.018, 0.036], w: 0.024, h: 0.016 },
        { at: [0, 0.013, 0.052], w: 0.019, h: 0.012 },
      ],
      7,
    );
    k.add(sweep(bootRings, { sides: 16, ends: [0.008, 0.012], square: 2.4 }), shade(HIDE, 0.9));
    // Moccasin front stitched ridge.
    k.add(
      sweep(
        [
          { at: [-0.012, 0.021, 0.012], w: 0.0022 },
          { at: [-0.01, 0.018, 0.036], w: 0.0022 },
          { at: [0, 0.016, 0.046], w: 0.0024 },
          { at: [0.01, 0.018, 0.036], w: 0.0022 },
          { at: [0.012, 0.021, 0.012], w: 0.0022 },
        ],
        { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      CREAM,
    );
    k.add(
      sweep(
        bootRings.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.04] as V3, w: w * 1.07, h: 0.004 })),
        { sides: 10, ends: [0.005, 0.01] },
      ),
      SOLE,
    );
  });
}

function buildBow(k: Kit, f: Fit): void {
  const tip = 0.275;
  const back = 0.12;
  const recurve = 0.03;
  const thick = 1.1;
  const nock: V3 = [-f.shaft[0], -f.shaft[1], -f.shaft[2]];
  const at = (t: number): V3 => {
    const a = Math.abs(t);
    return [0, t * tip, 0.012 - back * a * a + (a > 0.7 ? recurve * ((a - 0.7) / 0.3) ** 1.5 : 0)];
  };
  const steps = Array.from({ length: 21 }, (_, i) => -1 + (i / 20) * 2);
  k.add(
    sweep(
      steps.map((t) => ({
        at: at(t),
        w: (0.016 - Math.abs(t) * 0.0068) * thick,
        h: (0.014 - Math.abs(t) * 0.0052) * thick,
      })),
      { sides: 16, ends: [0.006, 0.006] },
    ),
    WOOD,
  );
  // Sinew wraps along the limbs + stitched leather bow grip with gold collars.
  k.add(lathe([[0.0205, -0.034], [0.0215, 0], [0.0205, 0.034]], 16), DARK, { z: 0.012 });
  both((s) => {
    k.add(lathe([[0.021, -0.006], [0.021, 0.006]], 16), GOLD, { y: s * 0.038, z: 0.011, shine: 0.8 });
    for (const tPos of [0.46, 0.72]) {
      k.add(
        sweep(
          [
            { at: at(s * (tPos - 0.03)), w: 0.0145 * thick },
            { at: at(s * (tPos + 0.03)), w: 0.0142 * thick },
          ],
          { sides: 12, ends: [0.001, 0.001] },
        ),
        DARK,
      );
    }
    k.add(
      sweep(
        [
          { at: at(s * 0.86), w: 0.014 * thick },
          { at: at(s * 0.94), w: 0.015 * thick },
          { at: at(s * 1.04), w: 0.009 * thick },
        ],
        { sides: 12, ends: [0, 0.005] },
      ),
      CREAM,
      { shine: 0.25 },
    );
  });
  const end = (s: number): V3 => at(s * 0.93);
  k.part("string", nock, () => {
    k.soft((_x, y) => 1 - Math.abs(y - nock[1]) / tip, () => both((s) => k.add(sweep([{ at: nock, w: 0.0034 }, { at: end(s), w: 0.0034 }], { sides: 5, ends: ["open", "open"] }), 0xf6f0e0)));
    k.part("arrow", nock, () => {
      const head: V3 = [nock[0] * 0.2 - 0.012, nock[1] * 0.2 + 0.006, 0.1];
      k.add(sweep([{ at: nock, w: 0.0058 }, { at: head, w: 0.0058 }], { sides: 8 }), CREAM);
      k.add(shape.cone(0.016, 0.052, 4), STEEL, { x: head[0], y: head[1], z: head[2] + 0.024, rx: Math.PI / 2, shine: 0.88 });
      k.add(shape.cylinder(0.007, 0.006, 0.014, 8), GOLD, { x: head[0], y: head[1], z: head[2] - 0.003, rx: Math.PI / 2, shine: 0.8 });
      for (let v = 0; v < 3; v++) {
        k.add(
          plate(
            [
              [0, -0.024],
              [0.016, -0.018],
              [0.017, 0.016],
              [0.005, 0.026],
              [0, 0.022],
            ],
            0.0024,
          ),
          FEATHER_RED,
          { x: nock[0] * 0.88, y: nock[1] * 0.88, z: nock[2] + 0.034, rx: Math.PI / 2, rz: (v * TAU) / 3 },
        );
      }
    });
  });
}

function buildKiri(k: Kit, banner: number): void {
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
    dress: { tunic: banner, sleeve: SKIN, cuff: SKIN, legs: SKIN, boots: HIDE, belt: DARK },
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
          { at: lerp(hip, mid, 0.4), w: 0.0385 * M.leg },
          { at: lerp(hip, mid, 0.78), w: 0.0335 * M.leg },
          { at: lerp(hip, mid, 1.05), w: 0.0305 * M.leg },
        ],
        9,
      );
      k.add(sweep(thighRings, { sides: 20, ends: ["open", 0.015 * M.leg] }), SKIN as Paint);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, M, end, mid));
    });
  });

  // Upper body: chest -> head, armR -> foreR, armL -> foreL -> string -> arrow.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M, banner)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (end: V3) => void): void => {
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
              const armRings = smooth(
                [up(-0.16, 0.029), up(0.22, 0.038), up(0.86, 0.0295), down(0.16, 0.03), down(0.45, 0.031), down(0.84, 0.023)],
                14,
              );
              k.add(sweep(armRings, { sides: 20, ends: [0.014 * M.arm, "open"] }), SKIN);
            });
            buildHand(k, M, end, mid, side);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {});
      buildArm(1, hands.L, hintL, (hand) => {
        k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: M.unit }, () => buildBow(k, fit));
      });
    });
  });
}

export const kiri: Finished = {
  gait: finished("kiri")!.gait,
  build: (k, banner) => buildKiri(k, banner),
};
