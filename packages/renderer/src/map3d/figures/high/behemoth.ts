// High-detail Behemoth (docs/art/high-detail.md): massive horned beast with fluted overlapping carapace arches,
// pale rimmed lames and socketed dorsal horn spikes, dense layered mane/chest/flank/haunch fur, segmented horn brow
// shield with bony tubercles and ribbed horns, glowing eyes, multi-ridged knee shields, and a flanged spiked tail club.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { between, blend } from "../nature";
import { flesh, pelt, tone } from "../pelt";
import { both, shade } from "../soldier";

const HIDE = 0xb8956a;
const DARK = 0x8f7050;
const DARKER = 0x6b5138;
const PLATE = 0x8f959c;
const PLATE_DARK = 0x676d74;
const EDGE = 0xc9c3b0;
const TUSK = 0xf6ead0;
const TUSK_DARK = 0xc5b28c;
const EYE = 0xffa53a;
const FUR = 0x84603e;
const FUR_DARK = 0x5c4027;

const hidePaint: Paint = (_x, y, _z, n) =>
  blend(blend(blend(HIDE, 0xcfab7c, n.y * 0.9), DARK, (0.36 - y) * 3), 0xd8bd92, -n.y * 0.9 - 0.2);

const TRUNK: Ring[] = [
  { at: [0, 0.5, -0.5], w: 0.13, h: 0.13 },
  { at: [0, 0.52, -0.42], w: 0.25, h: 0.235 },
  { at: [0, 0.54, -0.26], w: 0.31, h: 0.285 },
  { at: [0, 0.58, -0.06], w: 0.33, h: 0.32 },
  { at: [0, 0.63, 0.12], w: 0.32, h: 0.33 },
  { at: [0, 0.62, 0.25], w: 0.25, h: 0.27 },
  { at: [0, 0.6, 0.33], w: 0.18, h: 0.19 },
];

/** Sculpted overlapping horn carapace arch with fluted ribs, pale rim bosses, socketed spikes, and flank lames. */
function arch(k: Kit, line: readonly Ring[], t: number, long: number, spread: number, spikes: number): void {
  const at = (u: number): Ring => {
    const f = Math.min(0.9999, Math.max(0, u)) * (line.length - 1);
    const j = Math.floor(f);
    const [a, b] = [line[j]!, line[j + 1]!];
    return {
      at: between(a.at, b.at, f - j),
      w: a.w + (b.w - a.w) * (f - j),
      h: a.h! + (b.h! - a.h!) * (f - j),
    };
  };
  const n = 28;
  const row = (u: number, out: number, wide: number): V3[] => {
    const r = at(u);
    return Array.from({ length: n + 1 }, (_, i): V3 => {
      const a = (i / n - 0.5) * 2 * wide;
      const keel = Math.exp(-(a * a) * 14) * 0.018;
      const rib = Math.sin(a * 18) * 0.0045;
      return [Math.sin(a) * (r.w + out + rib), r.at[1] + Math.cos(a) * (r.h! + out + keel), r.at[2]];
    });
  };
  const rows = [
    row(t + long, 0.004, spread * 0.94),
    row(t + long * 0.72, 0.025, spread * 0.98),
    row(t + long * 0.44, 0.044, spread),
    row(t + long * 0.2, 0.058, spread),
    row(t, 0.06, spread),
    row(t - 0.015, 0.028, spread * 0.98),
  ];
  const rimZ = at(t).at[2] + 0.003;
  const frontZ = at(t + long * 0.85).at[2];
  k.add(
    sheet(rows, 0),
    (x, _y, z) => {
      if (z < rimZ) return EDGE;
      if (z > frontZ) return PLATE_DARK;
      return Math.abs(x) < 0.04 ? shade(PLATE, 1.08) : tone(PLATE, PLATE_DARK, Math.sin(x * 48) * 0.22 + 0.22);
    },
    { shine: 0.38, crisp: true },
  );

  // Fluted pale osteoderm bosses along the raised rim between the spikes.
  const midR = at(t + long * 0.08);
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6 - 0.5) * 2 * spread * 0.82;
    k.add(shape.rock(0.014, 0), EDGE, {
      x: Math.sin(a) * (midR.w + 0.054),
      y: midR.at[1] + Math.cos(a) * (midR.h! + 0.054),
      z: midR.at[2],
      s: [0.9, 0.75, 1.2],
      facet: true,
      shine: 0.3,
    });
  }

  // Curved multi-ring horn spikes set in flared bone sockets.
  for (let i = 0; i < spikes; i++) {
    const a = spikes === 1 ? 0 : (i / (spikes - 1) - 0.5) * 2 * spread * 0.62;
    const r = at(t + long * 0.35);
    const up = 0.08 * (1.35 - Math.abs(a) * 0.4);
    k.group(
      {
        x: Math.sin(a) * (r.w + 0.032),
        y: r.at[1] + Math.cos(a) * (r.h! + 0.032),
        z: r.at[2] - 0.016,
        rz: -a,
        rx: -0.45 * Math.cos(a),
      },
      () => {
        // Flared socket collar at spike root.
        k.add(
          sweep(
            [
              { at: [0, -0.01, 0], w: 0.05 },
              { at: [0, 0.016, 0], w: 0.044 },
            ],
            { sides: 9, ends: ["open", 0.004] },
          ),
          PLATE_DARK,
          { shine: 0.3 },
        );
        k.add(
          sweep(
            [
              { at: [0, 0, 0], w: 0.041 },
              { at: [0, up * 0.5, -up * 0.08], w: 0.031 },
              { at: [0, up * 1.15, -up * 0.24], w: 0.016 },
              { at: [0, up * 1.88, -up * 0.48], w: 0.002 },
            ],
            { sides: 9, ends: ["open", "open"] },
          ),
          (_x, py) => tone(EDGE, TUSK, py / (up * 1.6)),
          { shine: 0.32, facet: true },
        );
      },
    );
  }
}

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.31;
  const step = s * (front ? 0.03 : -0.03);
  const [top, knee, foot]: [V3, V3, V3] = [
    [s * 0.2, front ? 0.5 : 0.46, z],
    [s * 0.225, 0.23, z + 0.01 + step * 0.5],
    [s * 0.23, 0.05, z + step],
  ];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    const thighRings = [
      { at: [s * 0.17, top[1] + 0.09, z] as V3, w: 0.08, h: 0.12 },
      { at: [s * 0.215, top[1] - 0.02, z + (front ? 0.01 : -0.005)] as V3, w: 0.13, h: front ? 0.16 : 0.18 },
      { at: between(top, knee, 0.6), w: 0.114, h: front ? 0.122 : 0.132 },
      { at: [knee[0], knee[1] + 0.02, knee[2]] as V3, w: 0.092, h: 0.096 },
    ];
    k.add(flesh(thighRings, 14, { sides: 20, ends: ["open", 0.03] }), hidePaint);

    k.part(names[1], knee, () => {
      const shinRings = smooth(
        [
          { at: [knee[0], knee[1] + 0.03, knee[2]], w: 0.091, h: 0.097 },
          { at: [knee[0], knee[1] - 0.01, knee[2] + 0.004], w: 0.107, h: 0.114 },
          { at: between(knee, foot, 0.32), w: 0.093, h: 0.097 },
          { at: between(knee, foot, 0.44), w: 0.102, h: 0.106 },
          { at: between(knee, foot, 0.64), w: 0.092, h: 0.096 },
          { at: [foot[0], 0.07, foot[2] + 0.01], w: 0.114, h: 0.12 },
          { at: [foot[0], 0.004, foot[2] + 0.012], w: 0.132, h: 0.136 },
        ],
        15,
      );
      k.add(sweep(shinRings, { sides: 20, ends: [0.02, 0] }), (_x, y) => blend(DARK, DARKER, Math.max(0, Math.sin(y * 78)) * 0.85));

      // Multi-ridged horned knee shield with pale beveled edge and knee boss.
      k.add(
        sweep(
          [
            { at: [knee[0] + s * 0.02, knee[1] + 0.058, knee[2] + 0.095], w: 0.052, h: 0.02 },
            { at: [knee[0] + s * 0.02, knee[1] + 0.01, knee[2] + 0.114], w: 0.066, h: 0.025 },
            { at: [knee[0] + s * 0.02, knee[1] - 0.052, knee[2] + 0.108], w: 0.058, h: 0.02 },
          ],
          { sides: 12, ends: [0.01, 0.012] },
        ),
        (x, y) => (y < knee[1] - 0.028 ? EDGE : Math.abs(x - knee[0] - s * 0.02) < 0.015 ? shade(PLATE, 1.1) : PLATE),
        { shine: 0.4 },
      );
      k.add(shape.cone(0.018, 0.042, 6), EDGE, { x: knee[0] + s * 0.02, y: knee[1] + 0.01, z: knee[2] + 0.132, rx: 1.35, shine: 0.3 });
      // Leather knee strap.
      k.add(
        sweep(
          [
            { at: [knee[0] - s * 0.09, knee[1] + 0.01, knee[2]], w: 0.012, h: 0.012 },
            { at: [knee[0], knee[1] + 0.01, knee[2] - 0.095], w: 0.012, h: 0.012 },
            { at: [knee[0] + s * 0.09, knee[1] + 0.01, knee[2]], w: 0.012, h: 0.012 },
          ],
          { sides: 6, ends: ["open", "open"] },
        ),
        FUR_DARK,
      );

      // Three sculpted ivory toenail hooves per foot + rear heel spur.
      for (const a of [-0.7, 0, 0.7]) {
        k.add(
          sweep(
            [
              { at: [foot[0] + Math.sin(a) * 0.1, 0.048, foot[2] + 0.012 + Math.cos(a) * 0.1], w: 0.036, h: 0.036 },
              { at: [foot[0] + Math.sin(a) * 0.135, 0.034, foot[2] + 0.012 + Math.cos(a) * 0.135], w: 0.032, h: 0.028 },
              { at: [foot[0] + Math.sin(a) * 0.162, 0.018, foot[2] + 0.012 + Math.cos(a) * 0.162], w: 0.025, h: 0.016 },
            ],
            { sides: 10, ends: ["open", 0.005] },
          ),
          (_x, y) => tone(TUSK_DARK, TUSK, (0.048 - y) * 28),
          { shine: 0.25 },
        );
      }
      k.add(shape.cone(0.018, 0.044, 6), TUSK_DARK, { x: foot[0], y: 0.03, z: foot[2] - 0.115, rx: -1.8 });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.56, 0.33], () =>
    k.group({ y: 0.5, z: 0.375, rx: 0.12 }, () => {
      // Sculpted massive skull.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.02, -0.08], w: 0.15, h: 0.16 },
              { at: [0, 0.02, 0.0], w: 0.188, h: 0.172 },
              { at: [0, -0.01, 0.08], w: 0.168, h: 0.132 },
              { at: [0, -0.035, 0.15], w: 0.136, h: 0.094 },
              { at: [0, -0.045, 0.192], w: 0.116, h: 0.076 },
            ],
            14,
          ),
          { sides: 22, ends: [0.02, 0.018], square: 2.5 },
        ),
        hidePaint,
      );

      // Segmented horn brow & nasal armor shield with central ridge keel, pale rim, and osteoderm bosses.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.168, -0.092], w: 0.176, h: 0.048 },
              { at: [0, 0.168, 0.0], w: 0.17, h: 0.048 },
              { at: [0, 0.104, 0.09], w: 0.11, h: 0.047 },
              { at: [0, 0.046, 0.172], w: 0.074, h: 0.033 },
            ],
            11,
          ),
          { sides: 16, ends: [0.03, 0.012] },
        ),
        (x, _y, z) => {
          if (z < -0.068) return EDGE;
          if (Math.abs(x) < 0.028) return shade(PLATE, 1.12);
          return tone(PLATE, PLATE_DARK, Math.sin(z * 65) * 0.22 + 0.18);
        },
        { shine: 0.4 },
      );
      // Raised central crest boss & bony tubercles on brow shield.
      for (const [bx, by, bz, r] of [
        [0, 0.195, -0.02, 0.02],
        [0, 0.16, 0.065, 0.016],
        [-0.085, 0.182, -0.04, 0.015],
        [0.085, 0.182, -0.04, 0.015],
      ] as const) {
        k.add(shape.rock(r, 1), EDGE, { x: bx, y: by, z: bz, s: [0.85, 0.7, 1.3], shine: 0.35 });
      }

      // Ribbed curved nasal horn.
      const nasalHorn = smooth(
        [
          { at: [0, 0.046, 0.156], w: 0.049 },
          { at: [0, 0.11, 0.178], w: 0.028 },
          { at: [0, 0.188, 0.188], w: 0.003 },
        ],
        11,
      ).map((g, idx) => ({ ...g, w: g.w * (idx > 0 && idx < 10 ? 1 + (idx % 2 ? 0.06 : -0.05) : 1) }));
      k.add(sweep(nasalHorn, { sides: 14, ends: ["open", 0.002] }), (_x, y) => (y < 0.07 ? TUSK_DARK : TUSK), { shine: 0.35 });

      both((s) => {
        // Glowing fiery amber eyes + dark slit pupils + heavy wrinkled brow.
        k.add(new SphereGeometry(0.029, 11, 8), EYE, { x: s * 0.146, y: 0.065, z: 0.085, s: [0.7, 0.88, 1.05], glow: true });
        k.add(new SphereGeometry(0.0165, 8, 5), 0xffe080, { x: s * 0.154, y: 0.065, z: 0.087, s: [0.55, 0.8, 0.9], glow: true });
        k.add(shape.gem(0.0125), 0x2a1a10, { x: s * 0.166, y: 0.065, z: 0.094, s: [0.6, 1.45, 1] });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.1, 0.105, 0.125], w: 0.019 },
                { at: [s * 0.156, 0.11, 0.08], w: 0.027 },
                { at: [s * 0.182, 0.09, 0.02], w: 0.019 },
              ],
              7,
            ),
            { sides: 10, ends: [0.01, 0.01], side: [0, 1, 0] },
          ),
          DARK,
        );
        // Sculpted flared nostrils.
        k.add(new SphereGeometry(0.019, 8, 6), 0x3a2a1e, { x: s * 0.05, y: -0.01, z: 0.198, s: [1.2, 0.8, 0.65] });

        // Ribbed great brow horns curving out and up.
        const browHorn = smooth(
          [
            { at: [s * 0.12, 0.16, -0.05], w: 0.06 },
            { at: [s * 0.21, 0.235, -0.06], w: 0.051 },
            { at: [s * 0.25, 0.35, -0.02], w: 0.035 },
            { at: [s * 0.215, 0.478, 0.052], w: 0.004 },
          ],
          17,
        ).map((g, idx) => ({ ...g, w: g.w * (idx > 0 && idx < 16 ? 1 + (idx % 2 ? 0.06 : -0.05) : 1) }));
        k.add(sweep(browHorn, { sides: 16, ends: ["open", 0.002] }), (_x, y) => (y < 0.2 ? shade(EDGE, 0.72) : tone(TUSK_DARK, TUSK, (y - 0.2) * 4)), { shine: 0.35 });

        // Ribbed massive lower tusks curving forward and upward.
        const tuskLine = smooth(
          [
            { at: [s * 0.12, -0.08, 0.1], w: 0.047 },
            { at: [s * 0.17, -0.15, 0.16], w: 0.049 },
            { at: [s * 0.185, -0.12, 0.235], w: 0.039 },
            { at: [s * 0.15, 0.0, 0.265], w: 0.027 },
            { at: [s * 0.11, 0.105, 0.235], w: 0.003 },
          ],
          17,
        ).map((g, idx) => ({ ...g, w: g.w * (idx > 0 && idx < 16 ? 1 + (idx % 2 ? 0.04 : -0.03) : 1) }));
        k.add(sweep(tuskLine, { sides: 16, ends: ["open", 0.002] }), (_x, y, z) => (z < 0.125 && y > -0.11 ? shade(TUSK, 0.75) : TUSK), { shine: 0.38 });

        // Upper cheek teeth.
        for (const z of [0.09, 0.135]) {
          k.add(shape.cone(0.011, 0.032, 6), TUSK, { x: s * 0.105, y: -0.068, z, rx: Math.PI });
        }

        // Cupped beast ears behind the shield.
        k.add(
          sweep(
            [
              { at: [s * 0.16, 0.07, -0.07], w: 0.038, h: 0.018 },
              { at: [s * 0.245, 0.06, -0.11], w: 0.04, h: 0.016 },
              { at: [s * 0.288, 0.03, -0.13], w: 0.004 },
            ],
            { sides: 9, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          DARK,
        );
      });

      k.part("jaw", [0, -0.07, 0.02], () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.11, 0.0], w: 0.132, h: 0.056 },
                { at: [0, -0.125, 0.09], w: 0.117, h: 0.046 },
                { at: [0, -0.12, 0.168], w: 0.087, h: 0.034 },
              ],
              9,
            ),
            { sides: 16, ends: [0.01, 0.016], square: 2.5 },
          ),
          DARK,
        );
        k.add(sweep([{ at: [0, -0.08, 0.03], w: 0.056, h: 0.016 }, { at: [0, -0.086, 0.14], w: 0.03, h: 0.01 }], { sides: 9 }), 0x8f453c);
        for (const x of [-0.056, -0.028, 0, 0.028, 0.056]) {
          k.add(shape.cone(0.014, 0.046 - Math.abs(x) * 0.1, 6), TUSK, { x, y: -0.084, z: 0.166 - Math.abs(x) * 0.35, shine: 0.25 });
        }
      });
    }),
  );
}

function buildBehemoth(k: Kit): void {
  const line = smooth(TRUNK, 21);
  k.add(sweep(line, { sides: 26, ends: [0.02, 0.02] }), hidePaint);

  // Five massive ribbed carapace arches across the back, overlapping smoothly.
  for (const [t, spikes] of [[0.13, 2], [0.29, 3], [0.45, 4], [0.61, 5]] as const) arch(k, line, t, 0.2, 1.42, spikes);
  arch(k, line, 0.77, 0.16, 1.3, 4);

  // Dense layered mane between the last plate and the horns, hugging the neck smoothly without poking onto the brow shield.
  pelt(
    k,
    line,
    [
      { t: 0.84, from: 0.16, to: Math.PI - 0.16, n: 22 },
      { t: 0.89, from: 0.2, to: Math.PI - 0.2, n: 20 },
      { t: 0.94, from: 0.24, to: Math.PI - 0.24, n: 18 },
    ],
    (_t, turn, i) => ({
      long: 0.115,
      w: 0.021,
      flow: [Math.cos(turn) * 0.75, -0.6, 0.55],
      lift: 0.085,
      colour: i % 2 ? FUR : shade(FUR, 1.16),
      tip: shade(FUR, 1.36),
      ridge: 0.3,
      flat: true,
    }),
  );

  // Dense multi-row flank fur curtains hanging cleanly below the carapace plates + rump haunch fur.
  both((s) => {
    pelt(
      k,
      line,
      [0.09, 0.15, 0.21, 0.27, 0.33, 0.39, 0.45, 0.51, 0.57, 0.63, 0.69, 0.75, 0.81].map((t) => ({
        t,
        from: s > 0 ? 0.25 : Math.PI - 0.25,
        to: s > 0 ? -0.14 : Math.PI + 0.14,
        n: 6,
      })),
      (_t, _turn, i) => ({
        long: 0.125 + (i % 3) * 0.015,
        w: 0.023,
        flow: [0, -1, -0.3],
        lift: 0.075,
        colour: i % 2 ? FUR : shade(FUR, 1.16),
        tip: shade(FUR, 1.35),
        ridge: 0.26,
        flat: true,
      }),
    );
    // Haunch / rear flank fur locks behind the last carapace plate.
    pelt(
      k,
      line,
      [
        { t: 0.06, from: s > 0 ? 0.1 : Math.PI - 0.6, to: s > 0 ? 0.6 : Math.PI - 0.1, n: 6 },
        { t: 0.11, from: s > 0 ? 0.1 : Math.PI - 0.55, to: s > 0 ? 0.55 : Math.PI - 0.1, n: 6 },
      ],
      (_t, _turn, i) => ({
        long: 0.115,
        w: 0.022,
        flow: [0, -1, -0.25],
        lift: 0.075,
        colour: i % 2 ? FUR_DARK : FUR,
        tip: shade(FUR, 1.25),
        ridge: 0.26,
        flat: true,
      }),
    );
  });

  k.part("neck", [0, 0.6, 0.26], () => {
    k.soft((_x, _y, z) => (z - 0.2) / 0.12, () => {
      const neckRings = smooth(
        [
          { at: [0, 0.6, 0.2], w: 0.222, h: 0.242 },
          { at: [0, 0.56, 0.3], w: 0.187, h: 0.202 },
          { at: [0, 0.53, 0.36], w: 0.152, h: 0.162 },
        ],
        8,
      );
      k.add(sweep(neckRings, { sides: 20, ends: ["open", 0.01] }), hidePaint);
      // Shaggy throat & shoulder beard locks hanging between forelegs.
      pelt(
        k,
        neckRings,
        [{ t: 0.35, from: -Math.PI + 0.5, to: -0.5, n: 10 }],
        (_t, _turn, i) => ({
          long: 0.11,
          w: 0.022,
          flow: [0, -1, 0.2],
          lift: 0.085,
          colour: i % 2 ? FUR : FUR_DARK,
          tip: shade(FUR, 1.28),
          ridge: 0.28,
          flat: true,
        }),
      );
    });
    head(k);
  });

  k.part("tail", [0, 0.52, -0.48], () =>
    k.soft((_x, _y, z) => (-0.45 - z) / 0.06, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.53, -0.46], w: 0.087 },
              { at: [0, 0.46, -0.55], w: 0.062 },
              { at: [0, 0.32, -0.6], w: 0.042 },
              { at: [0, 0.22, -0.61], w: 0.036 },
            ],
            10,
          ),
          { sides: 16, ends: ["open", 0.01] },
        ),
        hidePaint,
      );
      // Overlapping dorsal horn tail scutes.
      for (const [y0, z0, y1, z1, w] of [
        [0.5, -0.5, 0.45, -0.56, 0.048],
        [0.44, -0.56, 0.37, -0.59, 0.038],
        [0.36, -0.59, 0.29, -0.61, 0.032],
      ] as const) {
        k.add(
          sweep(
            [
              { at: [0, y0, z0 - 0.012], w, h: w * 0.55 },
              { at: [0, y1, z1 - 0.018], w: w * 0.85, h: w * 0.45 },
            ],
            { sides: 7, ends: [0.004, "open"] },
          ),
          PLATE,
          { shine: 0.32 },
        );
      }
      // Sculpted armored spiked tail club.
      k.add(shape.rock(0.08, 2), PLATE, { y: 0.17, z: -0.605, s: [1.1, 1, 0.85], facet: true, shine: 0.35 });
      for (const [x, y, z, rz, rx] of [
        [-0.095, 0.17, -0.605, 1.57, 0],
        [0.095, 0.17, -0.605, -1.57, 0],
        [0, 0.085, -0.605, 3.14, 0],
        [0, 0.17, -0.695, 0, -1.57],
        [-0.065, 0.12, -0.665, 2.2, -0.7],
        [0.065, 0.12, -0.665, -2.2, -0.7],
      ] as const) {
        k.add(shape.cone(0.028, 0.086, 8), EDGE, { x, y, z, rz, rx, facet: true, shine: 0.28 });
      }
    }),
  );

  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
}

const BASE = finished("behemoth")!;

export const behemoth: Finished = {
  gait: BASE.gait,
  plain: BASE.plain,
  wide: BASE.wide,
  build: buildBehemoth,
};
