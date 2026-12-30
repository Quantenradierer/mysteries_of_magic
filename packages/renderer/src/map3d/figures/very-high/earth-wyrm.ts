// Very-high-detail Earth Wyrm: armored primeval earth-wyrm erupting through shattered turf and bedrock;
// dense overlapping diamond scales (up to 48x64), high-subdivision ventral belly scutes, curved serrated dorsal
// spines, flanking osteoderm plates, plated draconic skull with ribbed bull horns, forked tongue, curved fangs,
// and sculpted upturned sod slabs, roots, and high-subdivision rubble boulders.
import { BufferAttribute, type BufferGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { EARTH_WYRM as ordinary } from "../earth-wyrm";
import { blend, boulder, grain, mottled, rough, scales } from "../nature";
import { both, shade } from "../soldier";

const HIDE = 0x5cc47a;
const DEEP = 0x35946a;
const DEEPEST = 0x226652;
const BELLY = 0xdce8a0;
const BELLY_DARK = 0xb4c67c;
const SPIKE = 0x24594f;
const HORN = 0xf0e2bc;
const HORN_DARK = 0xb8aa88;
const SOIL = 0x94683f;
const SOIL_DARK = 0x6b4a2b;
const TURF = 0x76a840;
const TURF_DARK = 0x557d2c;
const STONE = 0x9d968c;
const EYE = 0xffd83a;

const NECK: Ring[] = [
  { at: [0, 1.06, 0.13], w: 0.105, h: 0.1 },
  { at: [0, 1.0, 0.0], w: 0.125, h: 0.12 },
  { at: [0, 0.86, -0.1], w: 0.15, h: 0.145 },
  { at: [0, 0.68, -0.14], w: 0.17, h: 0.165 },
  { at: [0, 0.5, -0.12], w: 0.185, h: 0.18 },
];
const TRUNK: Ring[] = [
  { at: [0, 0.54, -0.125], w: 0.182, h: 0.177 },
  { at: [0, 0.36, -0.07], w: 0.2, h: 0.195 },
  { at: [0, 0.18, 0.0], w: 0.21, h: 0.205 },
  { at: [0, 0.07, 0.03], w: 0.215, h: 0.21 },
];
const ARCH: Ring[] = [
  { at: [0.4, 0.055, -0.115], w: 0.115, h: 0.115 },
  { at: [0.41, 0.17, -0.19], w: 0.112, h: 0.112 },
  { at: [0.36, 0.265, -0.34], w: 0.105, h: 0.105 },
  { at: [0.25, 0.2, -0.49], w: 0.098, h: 0.098 },
  { at: [0.165, 0.055, -0.54], w: 0.09, h: 0.09 },
];
const TIP: Ring[] = [
  { at: [-0.365, 0.03, -0.3], w: 0.078, h: 0.078 },
  { at: [-0.41, 0.17, -0.32], w: 0.064, h: 0.064 },
  { at: [-0.4, 0.33, -0.27], w: 0.046, h: 0.046 },
  { at: [-0.33, 0.44, -0.2], w: 0.026, h: 0.026 },
  { at: [-0.26, 0.47, -0.15], w: 0.008, h: 0.008 },
];

const skin =
  (row: number): Paint =>
  (_x, _y, _z, n) =>
    n.z > 0.62 && n.y > -0.75
      ? row % 2
        ? BELLY
        : BELLY_DARK
      : blend(row % 2 ? HIDE : shade(HIDE, 0.85), DEEP, (-n.z - 0.3) * 1.25);

const archSkin =
  (row: number): Paint =>
  (_x, _y, _z, n) =>
    n.y < -0.35 ? (row % 2 ? BELLY : BELLY_DARK) : blend(row % 2 ? HIDE : shade(HIDE, 0.85), DEEP, (n.y - 0.1) * 1.3);

/** Curved serrated dorsal spines along the spine/arch, leaning smoothly toward the tail. */
function curvedSpines(k: Kit, line: readonly Ring[], count: number, size: number, out: (t: number) => V3, sides = 14): void {
  const rings = smooth(line, count * 2 + 1);
  for (let i = 0; i < count; i++) {
    const r = rings[i * 2 + 1]!;
    const prev = rings[i * 2]!;
    const next = rings[Math.min(rings.length - 1, i * 2 + 2)]!;
    const way = [next.at[0] - prev.at[0], next.at[1] - prev.at[1], next.at[2] - prev.at[2]];
    const wLen = Math.hypot(way[0], way[1], way[2]) || 1;
    const o = out((i + 0.5) / count);
    const oLen = Math.hypot(...o) || 1;
    const [ox, oy, oz] = [o[0] / oLen, o[1] / oLen, o[2] / oLen];
    const [tx, ty, tz] = [way[0] / wLen, way[1] / wLen, way[2] / wLen];
    const base: V3 = [r.at[0] + ox * r.w * 0.84, r.at[1] + oy * (r.h ?? r.w) * 0.84, r.at[2] + oz * r.w * 0.84];
    const mid: V3 = [
      base[0] + ox * size * 0.52 + tx * size * 0.16,
      base[1] + oy * size * 0.52 + ty * size * 0.16,
      base[2] + oz * size * 0.52 + tz * size * 0.16,
    ];
    const tip: V3 = [
      base[0] + ox * size * 0.96 + tx * size * 0.42,
      base[1] + oy * size * 0.96 + ty * size * 0.42,
      base[2] + oz * size * 0.96 + tz * size * 0.42,
    ];
    k.add(
      sweep(
        smooth(
          [
            { at: base, w: size * 0.22, h: size * 0.44 },
            { at: mid, w: size * 0.14, h: size * 0.28 },
            { at: tip, w: 0.002, h: 0.002 },
          ],
          8,
        ),
        { sides, ends: ["open", 0.002], side: Math.abs(ox) > 0.7 ? [0, 0, 1] : [1, 0, 0] },
      ),
      (_x, y) => (y > base[1] + size * 0.5 ? shade(SPIKE, 1.35) : SPIKE),
      { shine: 0.25 },
    );
  }
}

/** Flanking osteoderm armor ridges tucked beside the dorsal spine on neck and trunk. */
function flankPlates(k: Kit, line: readonly Ring[], count: number, size: number): void {
  const rings = smooth(line, count * 2 + 1);
  for (let i = 0; i < count; i++) {
    const r = rings[i * 2 + 1]!;
    both((s) => {
      const root: V3 = [s * r.w * 0.62, r.at[1], r.at[2] - r.w * 0.7];
      const tip: V3 = [root[0] + s * size * 0.24, root[1] - size * 0.34, root[2] - size * 0.36];
      k.add(
        sweep(
          smooth(
            [
              { at: root, w: size * 0.24, h: size * 0.11 },
              { at: [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2, (root[2] + tip[2]) / 2], w: size * 0.26, h: size * 0.12 },
              { at: tip, w: 0.002, h: 0.002 },
            ],
            7,
          ),
          { sides: 10, ends: ["open", 0.002], side: [0, 1, 0] },
        ),
        DEEPEST,
        { shine: 0.25 },
      );
    });
  }
}

/** Segmented ventral belly scute plates standing cleanly proud of the scale band on the front (+z) side. */
function bellyScutes(k: Kit, line: readonly Ring[], count: number): void {
  const rings = smooth(line, count * 2 + 1);
  const angles = [-0.66, -0.55, -0.44, -0.33, -0.22, -0.11, 0, 0.11, 0.22, 0.33, 0.44, 0.55, 0.66];
  for (let i = 0; i < count; i++) {
    const a = rings[i * 2]!;
    const m = rings[i * 2 + 1]!;
    const b = rings[i * 2 + 2]!;
    const pt = (r: Ring, ang: number, out: number): V3 => {
      const edgeTaper = 1 - (Math.abs(ang) / 0.72) ** 2 * 0.04;
      return [Math.sin(ang) * r.w * 0.9, r.at[1], r.at[2] + Math.cos(ang) * (r.h ?? r.w) * (out * edgeTaper)];
    };
    const rows = [
      angles.map((ang) => pt(a, ang, 1.03)),
      angles.map((ang) => pt(m, ang, 1.09)),
      angles.map((ang) => pt(b, ang, 1.115)),
      angles.map((ang) => pt(b, ang, 1.055)),
    ];
    k.add(
      sheet(rows, 0),
      (_x, y) => {
        const t = (y - b.at[1]) / (a.at[1] - b.at[1] || 1);
        return t < 0.22 ? BELLY_DARK : BELLY;
      },
      { shine: 0.16 },
    );
  }
}

function head(k: Kit): void {
  k.part("head", [0, 1.05, 0.12], () =>
    k.group({ y: 1.075, z: 0.185, rx: 0.22, s: 1.12 }, () => {
      // Sculpted armored skull & broad snout.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.005, -0.09], w: 0.095, h: 0.085 },
              { at: [0, 0.02, -0.02], w: 0.13, h: 0.1 },
              { at: [0, 0.016, 0.05], w: 0.116, h: 0.082 },
              { at: [0, 0.008, 0.13], w: 0.086, h: 0.058 },
              { at: [0, 0.008, 0.2], w: 0.077, h: 0.052 },
              { at: [0, 0.0, 0.24], w: 0.052, h: 0.035 },
            ],
            36,
          ),
          { sides: 56, ends: [0.02, 0.012], square: 2.4 },
        ),
        (_x, _y, _z, n) => blend(HIDE, DEEP, (n.y - 0.25) * 1.15),
        { shine: 0.2 },
      );

      // Layered armor scute plates along the forehead and nasal bridge + subtle snout boss.
      for (const [z0, z1, y0, y1, w] of [
        [-0.04, 0.03, 0.105, 0.095, 0.058],
        [0.02, 0.09, 0.092, 0.074, 0.048],
        [0.08, 0.15, 0.071, 0.058, 0.04],
        [0.14, 0.205, 0.056, 0.046, 0.033],
      ] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, y0, z0], w, h: 0.012 },
                { at: [0, (y0 + y1) / 2 + 0.007, (z0 + z1) / 2], w: w * 0.92, h: 0.013 },
                { at: [0, y1, z1], w: w * 0.72, h: 0.009 },
              ],
              10,
            ),
            { sides: 14, ends: [0.004, 0.004], square: 2.5 },
          ),
          DEEPEST,
          { shine: 0.25 },
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.044, 0.205], w: 0.018 },
              { at: [0, 0.068, 0.215], w: 0.003 },
            ],
            6,
          ),
          { sides: 12, ends: ["open", 0.002] },
        ),
        SPIKE,
        { shine: 0.25 },
      );

      both((s) => {
        // Dark eye orbital rim + large glowing golden-amber eye + vertical slit pupil.
        k.add(shape.ball(0.034, 24), DEEPEST, { x: s * 0.091, y: 0.052, z: 0.055, s: [0.68, 0.92, 1.25] });
        k.add(shape.ball(0.0305, 26), EYE, { x: s * 0.096, y: 0.052, z: 0.058, s: [0.65, 0.85, 1.2], glow: true });
        k.add(shape.ball(0.0155, 16), 0x1c1a10, { x: s * 0.115, y: 0.052, z: 0.066, s: [0.6, 1.7, 0.7] });

        // Heavy armored supraorbital brow ridge.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.048, 0.072, 0.125], w: 0.014 },
                { at: [s * 0.096, 0.095, 0.06], w: 0.025 },
                { at: [s * 0.122, 0.088, -0.02], w: 0.016 },
              ],
              18,
            ),
            { sides: 18, ends: [0.01, 0.02], side: [0, 1, 0] },
          ),
          DEEP,
          { shine: 0.22 },
        );

        // Nostril ridge & recessed dark nostril pit.
        k.add(shape.ball(0.016, 18), DEEP, { x: s * 0.036, y: 0.043, z: 0.222, s: [1.1, 0.9, 1.1] });
        k.add(shape.ball(0.011, 16), 0x14281b, { x: s * 0.039, y: 0.044, z: 0.228 });

        // Ribbed bull horns curving forward and upward.
        const hornRings = smooth(
          [
            { at: [s * 0.075, 0.075, -0.05], w: 0.046 },
            { at: [s * 0.14, 0.135, -0.08], w: 0.039 },
            { at: [s * 0.165, 0.2, -0.06], w: 0.027 },
            { at: [s * 0.145, 0.265, -0.01], w: 0.003 },
          ],
          40,
        ).map((r, i, all) => ({
          ...r,
          w: i === 0 || i === all.length - 1 ? r.w : r.w * (1 + (i % 2 ? 0.09 : -0.07)),
        }));
        k.add(sweep(hornRings, { sides: 32, ends: ["open", 0.002] }), (_x, y) => (y < 0.11 ? HORN_DARK : HORN), { shine: 0.35 });

        // Sculpted cheek & jaw-corner horns (3 curved spikes per side).
        for (const [y, z, l, r] of [
          [0.012, -0.055, 0.13, 0.026],
          [-0.025, -0.048, 0.11, 0.022],
          [-0.058, -0.035, 0.09, 0.018],
        ] as const) {
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.1, y, z], w: r, h: r * 0.78 },
                  { at: [s * (0.105 + l * 0.42), y - 0.004, z - l * 0.4], w: r * 0.65, h: r * 0.5 },
                  { at: [s * (0.11 + l * 0.78), y - 0.012, z - l * 0.78], w: 0.002, h: 0.002 },
                ],
                10,
              ),
              { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            SPIKE,
            { shine: 0.25 },
          );
        }

        // Upper curved fangs & teeth (6 per side).
        for (const [z, h, r] of [
          [0.055, 0.03, 0.01],
          [0.082, 0.036, 0.012],
          [0.112, 0.042, 0.013],
          [0.142, 0.036, 0.012],
          [0.168, 0.04, 0.0125],
          [0.196, 0.058, 0.0145],
        ] as const) {
          const x = s * (0.092 - (z - 0.055) * 0.26);
          k.add(
            sweep(
              smooth(
                [
                  { at: [x, -0.028, z], w: r },
                  { at: [x * 0.96, -0.028 - h * 0.55, z - 0.003], w: r * 0.58 },
                  { at: [x * 0.9, -0.028 - h, z - 0.008], w: 0.0015 },
                ],
                8,
              ),
              { sides: 14, ends: ["open", 0.001] },
            ),
            0xfbf3dc,
            { shine: 0.3 },
          );
        }
      });

      // Upper palate with ridges.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.03, 0.0], w: 0.07, h: 0.024 },
              { at: [0, -0.034, 0.14], w: 0.05, h: 0.012 },
            ],
            10,
          ),
          { sides: 18, ends: [0, 0.01] },
        ),
        0x9a2f38,
      );

      k.part("jaw", [0, -0.03, -0.02], () =>
        k.group({ rx: 0.4, y: -0.025 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.03, -0.04], w: 0.096, h: 0.046 },
                  { at: [0, -0.034, 0.05], w: 0.091, h: 0.037 },
                  { at: [0, -0.028, 0.14], w: 0.069, h: 0.029 },
                  { at: [0, -0.02, 0.2], w: 0.046, h: 0.021 },
                ],
                28,
              ),
              { sides: 36, ends: [0.012, 0.014], square: 2.4 },
            ),
            (_x, _y, _z, n) => (n.y < -0.1 ? BELLY : HIDE),
            { shine: 0.18 },
          );
          // Forked serpent tongue.
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.004, 0.02], w: 0.044, h: 0.014 },
                  { at: [0, 0.002, 0.09], w: 0.036, h: 0.012 },
                  { at: [0, 0.01, 0.155], w: 0.014, h: 0.007 },
                ],
                18,
              ),
              { sides: 18, ends: [0, 0.004] },
            ),
            0xd86a64,
          );
          both((s) => {
            k.add(
              sweep(
                smooth(
                  [
                    { at: [s * 0.006, 0.01, 0.152], w: 0.007 },
                    { at: [s * 0.024, 0.018, 0.195], w: 0.0015 },
                  ],
                  8,
                ),
                { sides: 12, ends: ["open", 0.001] },
              ),
              0xd86a64,
            );
            for (const [z, h, r] of [
              [0.068, 0.028, 0.0095],
              [0.096, 0.035, 0.011],
              [0.125, 0.034, 0.011],
              [0.154, 0.035, 0.0115],
              [0.185, 0.048, 0.013],
            ] as const) {
              const x = s * (0.08 - (z - 0.068) * 0.34);
              k.add(
                sweep(
                  smooth(
                    [
                      { at: [x, 0.0, z], w: r },
                      { at: [x * 0.94, h * 0.6, z - 0.002], w: r * 0.55 },
                      { at: [x * 0.88, h, z - 0.006], w: 0.0015 },
                    ],
                    8,
                  ),
                  { sides: 14, ends: ["open", 0.001] },
                ),
                0xfbf3dc,
                { shine: 0.3 },
              );
            }
          });
          // Curved armored chin horn.
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.042, 0.14], w: 0.024 },
                  { at: [0, -0.068, 0.165], w: 0.014 },
                  { at: [0, -0.096, 0.18], w: 0.002 },
                ],
                10,
              ),
              { sides: 14, ends: ["open", 0.001] },
            ),
            SPIKE,
            { shine: 0.25 },
          );
        }),
      );
    }),
  );
}

/** Subdivides a slab so `rough()` produces faceted rocky turf clods instead of flat cubes. */
function sculptedSlab(w: number, h: number, d: number, seed: number, big: number): BufferGeometry {
  const g = sweep(
    smooth(
      [
        { at: [0, -h * 0.5, 0], w: w * 0.52, h: d * 0.5 },
        { at: [0, 0, 0], w: w * 0.56, h: d * 0.54 },
        { at: [0, h * 0.48, 0], w: w * 0.44, h: d * 0.46 },
      ],
      8,
    ),
    { sides: 24, ends: [0.008 * big, 0.01 * big], square: 3.2 },
  );
  rough(g, 0.03 * big, seed);
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < -h * 0.35) p.setY(i, -h * 0.45);
  }
  g.computeVertexNormals();
  return g;
}

/** Shattered earth mounds, upturned mossy sod slabs, torn roots, and scattered rubble stones. */
function broken(k: Kit, at: readonly [number, number], r: number, slabs: number, seed: number, big: number, roots = false): void {
  k.add(
    rough(
      sweep(
        smooth(
          [
            { at: [at[0], 0.0, at[1]], w: r * 1.5, h: r * 1.5 },
            { at: [at[0], 0.028 * big, at[1]], w: r * 1.34, h: r * 1.34 },
            { at: [at[0], 0.056 * big, at[1]], w: r * 1.15, h: r * 1.15 },
            { at: [at[0], 0.078 * big, at[1]], w: r * 0.92, h: r * 0.92 },
          ],
          8,
        ),
        { sides: slabs * 6, ends: ["open", "open"] },
      ),
      0.032,
      seed,
    ),
    mottled(SOIL, 0.28, seed),
    { y: 0.008, facet: true, crisp: true },
  );

  for (let i = 0; i < slabs; i++) {
    const a = (i / slabs) * TAU + grain(i, seed, 1) * 0.38;
    const w = ((TAU * r) / slabs) * (0.44 + grain(i, seed, 2) * 0.18);
    const h = (0.078 + grain(i, seed, 3) * 0.06) * big;
    k.group({ x: at[0] + Math.sin(a) * r * 1.12, y: 0.048 * big, z: at[1] + Math.cos(a) * r * 1.12, ry: a }, () =>
      k.group({ rx: 0.48 + grain(i, seed, 4) * 0.35 }, () =>
        k.add(
          sculptedSlab(w * 2, h * 2, 0.058 * big, seed + i, big),
          (_x, y, z) => (z > 0.004 * big ? shade(y > h * 0.45 ? TURF : TURF_DARK, 0.92 + grain(i, 1, seed) * 0.22) : z < -0.01 * big ? SOIL_DARK : SOIL),
          { y: h * 0.72, facet: true, crisp: true },
        ),
      ),
    );

    const b = a + Math.PI / slabs;
    boulder(
      k,
      [at[0] + Math.sin(b) * r * 1.4, 0.036 * big, at[1] + Math.cos(b) * r * 1.4],
      (0.032 + grain(i, seed, 5) * 0.024) * big,
      i % 3 === 0 ? STONE : i % 3 === 1 ? SOIL : SOIL_DARK,
      seed + i,
      2,
      a,
    );
    if (i % 2 === 0) {
      boulder(
        k,
        [at[0] + Math.sin(b + 0.15) * r * 1.62, 0.018 * big, at[1] + Math.cos(b + 0.15) * r * 1.62],
        (0.018 + grain(i, seed, 8) * 0.012) * big,
        i % 4 ? SOIL : STONE,
        seed + i + 17,
        1,
        b,
      );
    }
    // Torn gnarled earth roots emerging from the crater rim.
    if (roots && i % 2 === 0) {
      const ra = a + 0.22;
      const [rx, rz] = [Math.sin(ra), Math.cos(ra)];
      k.add(
        sweep(
          smooth(
            [
              { at: [at[0] + rx * r * 1.02, 0.065 * big, at[1] + rz * r * 1.02], w: 0.016 * big },
              { at: [at[0] + rx * r * 1.24, 0.105 * big, at[1] + rz * r * 1.24], w: 0.01 * big },
              { at: [at[0] + rx * r * 1.42, 0.075 * big, at[1] + rz * r * 1.42], w: 0.003 * big },
            ],
            10,
          ),
          { sides: 14, ends: ["open", 0.002] },
        ),
        SOIL_DARK,
      );
    }
  }
}

function wyrm(k: Kit): void {
  k.part("x1", [0, 0.0, 0.0], () => {
    k.add(
      sweep(
        smooth(TRUNK, 36).map((r) => ({ ...r, w: r.w * 0.9, h: r.h! * 0.9 })),
        { sides: 56, ends: ["open", "open"] },
      ),
      DEEP,
    );
    scales(k, TRUNK, { rows: 46, sides: 76, tip: 0.016, stand: 1.07, shine: 0.28, colour: skin });
    bellyScutes(k, TRUNK, 16);
    flankPlates(k, TRUNK, 10, 0.082);
    curvedSpines(k, TRUNK, 10, 0.125, () => [0, 0.2, -1]);

    k.part("neck", [0, 0.54, -0.12], () => {
      k.soft(
        (_x, y) => (y - 0.5) / 0.2,
        () => {
          k.add(
            sweep(
              smooth(NECK, 44).map((r) => ({ ...r, w: r.w * 0.94, h: r.h! * 0.94 })),
              { sides: 56, ends: ["open", "open"] },
            ),
            DEEP,
          );
          scales(k, NECK, { rows: 52, sides: 72, tip: 0.015, stand: 1.07, shine: 0.28, colour: (i) => skin(i + 1) });
          bellyScutes(k, NECK, 20);
          flankPlates(k, NECK, 14, 0.07);
          curvedSpines(k, NECK, 14, 0.118, (t) => [0, 1.1 - t * 1.1, -0.35 - t]);
        },
      );
      head(k);
    });
  });

  k.part("x2", [0.3, 0, -0.33], () => {
    k.add(
      sweep(
        smooth(ARCH, 44).map((r) => ({ ...r, w: r.w * 0.92, h: r.h! * 0.92 })),
        { sides: 48, ends: ["open", "open"] },
      ),
      DEEP,
    );
    scales(k, ARCH, { rows: 52, sides: 64, tip: 0.014, stand: 1.07, shine: 0.28, colour: archSkin });
    curvedSpines(k, ARCH, 15, 0.105, (t) => [Math.cos(t * 2.2) * 0.8, Math.sin(t * Math.PI) * 1.4 + 0.2, Math.cos(t * Math.PI) * 0.5]);
  });

  k.part("x3", [-0.36, 0, -0.3], () => {
    k.add(
      sweep(
        smooth(TIP, 36).map((r) => ({ ...r, w: r.w * 0.92, h: r.h! * 0.92 })),
        { sides: 40, ends: ["open", 0.01] },
      ),
      DEEP,
    );
    scales(k, TIP, { rows: 42, sides: 48, tip: 0.012, stand: 1.075, shine: 0.28, colour: (i) => (i % 2 ? HIDE : shade(HIDE, 0.85)) });
    curvedSpines(k, TIP, 10, 0.075, () => [-0.4, 0.5, 0.5]);
    for (const [a, l, w] of [
      [0.9, 0.115, 0.028],
      [-0.4, 0.11, 0.026],
      [2.1, 0.085, 0.02],
    ] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0, 0], w },
              { at: [Math.sin(a) * l * 0.35, l * 0.55, 0], w: w * 0.58 },
              { at: [Math.sin(a) * l * 0.55, l, 0], w: 0.002 },
            ],
            8,
          ),
          { sides: 14, ends: ["open", 0.001] },
        ),
        (_x, y) => (y > l * 0.65 ? HORN : SPIKE),
        { x: -0.27 - Math.sin(a) * 0.02, y: 0.475, z: -0.16, rz: -a * 0.65, shine: 0.3 },
      );
    }
  });

  k.part("x4", [0, 0, 0], () => {
    broken(k, [0, 0.03], 0.29, 13, 1, 1.15, true);
    broken(k, [0.4, -0.1], 0.14, 7, 2, 0.8);
    broken(k, [0.16, -0.56], 0.12, 7, 3, 0.75);
    broken(k, [-0.36, -0.3], 0.105, 6, 4, 0.75);
  });
}

export const earthWyrm: Finished = {
  gait: ordinary.gait,
  plain: ordinary.plain,
  wide: ordinary.wide,
  lift: ordinary.lift,
  whole: ordinary.whole,
  ghost: ordinary.ghost,
  build: wyrm,
};
