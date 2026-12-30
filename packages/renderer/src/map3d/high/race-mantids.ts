// High-detail Mantids (docs/art/high-detail.md): sculpted chitinous head with faceted amber compound eyes,
// serrated pincer mandibles and segmented clubbed antennae; plated thorax vest with owner colour and pale-trimmed kilt;
// overlapping segmented abdomen; four articulated clawed/spined arms; and spurred insectoid legs with two-toed claws.
import { BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { elbow, lathe, type Ring, smooth, sweep, type V3 } from "../shapes";
import { MANTIDS } from "../figures/mantids";
import { BARE_HEAD, inHead } from "../figures/body";
import { tone } from "../figures/pelt";
import { apron } from "../figures/sets-arms";
import { both, type Dress, type EquipmentSet, type Measures, type Race, shade, soldier, spike } from "../figures/soldier";

export const limit = 6500;

const SHELL = 0xb0682e;
const DARK = 0x74421f;
const PALE = 0xe6b465;
const AMBER = 0xffc93c;
const TAU = Math.PI * 2;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const links = (colour: number, cell = 0.007, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Fluted vertical plate ridges along a skirt/kilt sweep. */
function plateFolds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n) - 0.35);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted chitinous head shield: broad crown tapering to dark mouthparts.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.08, 0.026], w: 0.02, h: 0.02 },
            { at: [0, -0.044, 0.015], w: 0.042, h: 0.045 },
            { at: [0, 0.008, 0.002], w: 0.066, h: 0.059 },
            { at: [0, 0.048, -0.007], w: 0.051, h: 0.05 },
          ],
          8,
        ),
        { sides: 16, ends: [0.006, 0.015] },
      ),
      (_x, y) => (y < -0.048 ? DARK : SHELL),
      { shine: 0.35 },
    );
    // Central cranial crest and segmented chitinous neck.
    k.add(
      sweep(
        [
          { at: [0, -0.032, 0.054], w: 0.006, h: 0.006 },
          { at: [0, 0.012, 0.061], w: 0.008, h: 0.008 },
          { at: [0, 0.052, 0.04], w: 0.007, h: 0.007 },
          { at: [0, 0.064, -0.004], w: 0.006, h: 0.006 },
        ],
        { sides: 6, ends: ["open", "open"] },
      ),
      DARK,
      { shine: 0.35 },
    );
    k.add(
      sweep(
        [
          { at: [0, -0.13, -0.02], w: 0.027 },
          { at: [0, -0.095, -0.017], w: 0.031 },
          { at: [0, -0.062, -0.015], w: 0.028 },
          { at: [0, -0.03, -0.012], w: 0.03 },
        ],
        { sides: 10, ends: ["open", "open"] },
      ),
      (_x, y) => (Math.floor((y + 0.14) / 0.022) % 2 ? shade(DARK, 0.85) : DARK),
      { crisp: true },
    );

    both((s) => {
      // Protective chitin eye-socket rim.
      k.add(
        sweep(
          [
            { at: [s * 0.032, 0.024, 0.036], w: 0.0075, h: 0.007 },
            { at: [s * 0.056, 0.026, 0.026], w: 0.0075, h: 0.007 },
            { at: [s * 0.066, 0.002, 0.016], w: 0.0065, h: 0.006 },
            { at: [s * 0.052, -0.028, 0.028], w: 0.0055, h: 0.005 },
          ],
          { sides: 6, ends: [0.002, 0.002] },
        ),
        DARK,
        { shine: 0.3 },
      );

      // Large glossy amber compound eye (smooth shading, no pixel noise) with dark focus spot and highlight.
      k.add(
        new SphereGeometry(0.031, 14, 10),
        (_x, y, z) => tone(shade(AMBER, 0.82), AMBER, Math.min(1, Math.max(0, (y + 0.025) * 14 + z * 8))),
        { x: s * 0.05, y: -0.002, z: 0.034, s: [0.75, 1.15, 0.95], rz: -s * 0.3, shine: 0.65 },
      );
      k.add(new SphereGeometry(0.0105, 9, 6), 0x2a1608, { x: s * 0.06, y: -0.004, z: 0.056, s: [0.85, 1.25, 0.58] });
      k.add(shape.gem(0.0034), 0xfff3b8, { x: s * 0.061, y: 0.004, z: 0.062 });

      // Serrated pincer mandibles with inner teeth + small maxillary palps.
      const jawPts: V3[] = [
        [s * 0.022, -0.064, 0.034],
        [s * 0.044, -0.082, 0.056],
        [s * 0.034, -0.098, 0.08],
        [s * 0.006, -0.109, 0.096],
      ];
      k.add(
        sweep(
          smooth(
            jawPts.map((at, i) => ({
              at,
              w: [0.013, 0.012, 0.0085, 0.002][i]!,
              h: [0.011, 0.01, 0.007, 0.002][i]!,
            })),
            8,
          ),
          { sides: 7, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z < 0.048 ? DARK : PALE),
      );
      // Inner serration teeth along the biting edge.
      for (const [tx, ty, tz, sz] of [
        [0.034, -0.088, 0.068, 0.006],
        [0.021, -0.099, 0.082, 0.0055],
      ] as const) {
        k.add(spike(sz, sz * 2.1, 4), shade(PALE, 1.08), { x: s * tx, y: ty, z: tz, rz: s * 1.4, rx: 0.35 });
      }
      // Small lower palps.
      k.add(
        sweep(
          [
            { at: [s * 0.014, -0.072, 0.036], w: 0.004 },
            { at: [s * 0.018, -0.088, 0.052], w: 0.003 },
            { at: [s * 0.009, -0.094, 0.062], w: 0.0015 },
          ],
          { sides: 5, ends: ["open", 0.001] },
        ),
        DARK,
      );

      // Segmented antennae with joint beads and clubbed amber tips.
      const feeler: readonly V3[] = [
        [s * 0.022, 0.044, 0.03],
        [s * 0.038, 0.092, 0.031],
        [s * 0.052, 0.134, 0.036],
        [s * 0.072, 0.158, 0.062],
        [s * 0.088, 0.17, 0.088],
        [s * 0.099, 0.17, 0.109],
      ];
      k.add(
        sweep(
          smooth(
            feeler.map((at, i) => ({
              at,
              w: [0.0075, 0.0062, 0.0065, 0.006, 0.007, 0.015][i]!,
            })),
            10,
          ),
          { sides: 7, ends: ["open", 0.011] },
        ),
        (_x, _y, z) => (z > 0.094 ? AMBER : DARK),
        { shine: 0.35 },
      );
      // Joint beads along the feeler shaft.
      for (const idx of [1, 2, 3]) {
        const pt = feeler[idx]!;
        k.add(new SphereGeometry(0.0082, 6, 4), SHELL, { x: pt[0], y: pt[1], z: pt[2], shine: 0.35 });
      }
    });
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit: u, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.04 : waist.y - 0.085 * u;
  const edge = 0.014 * u;

  // Thorax vest in owner's colour ending cleanly inside the collar at `shoulder.y - 0.004`.
  k.add(
    sweep(
      [
        ...(mounted ? [{ at: [0, hem, 0] as V3, w: waist.w * 2.02, h: waist.h * 2.05 }] : []),
        ...smooth(
          [
            { at: [0, waist.y - 0.01, 0], w: waist.w, h: waist.h },
            { at: [0, waist.y + 0.02, 0.004], w: waist.w * 1.06, h: waist.h * 1.06 },
            { at: [0, chest.y, lean + 0.004], w: chest.w, h: chest.h },
            { at: [0, shoulder.y - 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.9 },
          ],
          8,
        ),
      ],
      { sides: 22, ends: ["open", "open"], square: 2.3 },
    ),
    (_x, y) => (!mounted && y < hem + edge ? PALE : dress.tunic),
    { crisp: true },
  );

  // Smooth chitinous collar/carapace cap cleanly overlapping the top of the vest with no z-fighting.
  k.add(
    sweep(
      [
        { at: [0, shoulder.y - 0.01, lean + 0.001], w: chest.w * 1.03, h: chest.h * 0.995 },
        { at: [0, shoulder.y + 0.002 * u, lean * 1.04], w: chest.w * 1.015, h: chest.h * 0.965 },
        { at: [0, shoulder.y + 0.016 * u, lean * 1.15], w: chest.w * 0.84, h: chest.h * 0.8 },
        { at: [0, shoulder.y + 0.036 * u, lean * 1.4], w: 0.036, h: 0.034 },
      ],
      { sides: 22, ends: ["open", "open"], square: 2.3 },
    ),
    (_x, y) => (y < shoulder.y + 0.002 * u ? DARK : SHELL),
    { shine: 0.35, crisp: true },
  );
  // Smooth curved dorsal carapace ridge along the spine.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y + 0.024 * u, -waist.h * 0.98], w: 0.012 * u, h: 0.009 * u },
          { at: [0, chest.y, -chest.h * 0.98 + lean], w: 0.018 * u, h: 0.014 * u },
          { at: [0, shoulder.y - 0.004, -chest.h * 0.88 + lean], w: 0.014 * u, h: 0.011 * u },
        ],
        7,
      ),
      { sides: 8, ends: [0.004, 0.004] },
    ),
    (_x, y) => (y > chest.y + 0.02 * u ? DARK : SHELL),
    { shine: 0.35 },
  );
  // Sculpted pale-chitin sternum clasp on front chest.
  k.add(lathe([[0.015, -0.004], [0.017, 0.004]], 6), PALE, { y: chest.y + 0.012 * u, z: chest.h * 1.03 + lean, rx: Math.PI / 2, s: [u * 0.9, u, u * 1.15], shine: 0.5 });

  // Segmented wide kilt in owner's colour with crisp horizontal PALE rim and vertical plate flutes.
  if (!mounted) {
    const kilt = plateFolds(
      sweep(
        [
          { at: [0, hem - 0.004, 0], w: waist.w * 2.12, h: waist.h * 2.15 },
          { at: [0, hem + edge * 0.65, 0], w: waist.w * 2.06, h: waist.h * 2.09 },
          { at: [0, hem + edge, 0], w: waist.w * 2.02, h: waist.h * 2.05 },
          { at: [0, hem + edge * 2.4, 0], w: waist.w * 1.72, h: waist.h * 1.74 },
          { at: [0, waist.y - 0.01, 0], w: waist.w, h: waist.h },
        ],
        { sides: 28, ends: ["open", "open"], square: 2.3 },
      ),
      8,
      (y) => 0.055 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / (waist.y - hem))),
    );
    k.add(kilt, (_x, y) => (y < hem + edge ? PALE : dress.tunic), { crisp: true });
  }

  // Bevelled belt with chitin/brass studs and hexagonal pale-chitin clasp.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe([[1, -0.013 * u], [1.07, -0.01 * u], [1.07, 0.01 * u], [1, 0.013 * u]], 20, { square: 2.3, ends: ["open", "open"] }),
    dress.belt,
    { y: waist.y, s },
  );
  if (!mounted) {
    const front = waist.h * 1.12;
    k.add(lathe([[0.016, -0.004], [0.018, 0.004]], 6), PALE, { y: waist.y, z: front, rx: Math.PI / 2, s: [u, u, u], shine: 0.45 });
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      if (d > 0.72 && Math.abs(c) < 0.35) continue;
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      k.add(shape.gem(0.0045 * u), PALE, { x: c * f * s[0] * 1.07, y: waist.y, z: d * f * s[2] * 1.07, shine: 0.4 });
    }
  }
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    // Chitinous wrist cuff & palm.
    k.add(new SphereGeometry(0.78, 8, 6), DARK, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    // Three segmented chitin claws + opposable thumb claw.
    const claw = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.35, 0.72, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.42) * (t === 0.35 ? 1.15 : 1) };
          }),
          { sides: 5, ends: ["open", w * 0.25], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z < 0.05 && c < 0 ? PALE : DARK),
      );
    [-0.55, 0, 0.55].forEach((y, i) => claw(y, 0.7, 3.85 - Math.abs(i - 1) * 0.15, 0.88, 0.24));
    claw(0.55, -0.45, -2.0, 0.92, 0.25, 0.15);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  // Knee joint capsule bridging the thigh to the exoskeleton shin cleanly.
  k.add(new SphereGeometry(0.024, 9, 6), DARK, { x: knee[0], y: knee[1], z: knee[2] });
  // Segmented exoskeleton shin with flared knee cap and rear tibial spines.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.03 * u, z], w: 0.014 },
          { at: lerp(ankle, knee, 0.25), w: 0.018 },
          { at: lerp(ankle, knee, 0.6), w: 0.026 },
          { at: lerp(ankle, knee, 0.88), w: 0.024 },
          { at: [knee[0], knee[1] + 0.006, knee[2] + 0.002], w: 0.022 },
        ],
        7,
      ),
      { sides: 14, ends: ["open", 0.014] },
    ),
    (_px, py) => (py > knee[1] - 0.016 ? DARK : SHELL),
    { shine: 0.35 },
  );
  // Curved chitinous knee spur pointing up and forward.
  k.add(
    sweep(
      [
        { at: [knee[0], knee[1] - 0.004, knee[2] + 0.012], w: 0.012, h: 0.01 },
        { at: [knee[0], knee[1] + 0.022, knee[2] + 0.022], w: 0.007, h: 0.007 },
        { at: [knee[0], knee[1] + 0.044, knee[2] + 0.024], w: 0.002, h: 0.002 },
      ],
      { sides: 6, ends: ["open", 0.001], side: [1, 0, 0] },
    ),
    (_px, py) => (py > knee[1] + 0.028 ? PALE : DARK),
    { shine: 0.35 },
  );
  // Rear tibial spines along the back of the lower leg.
  for (const t of [0.35, 0.58]) {
    const p = lerp(ankle, knee, t);
    k.add(spike(0.0055, 0.024, 4), PALE, { x: p[0], y: p[1] - 0.004, z: p[2] - 0.02, rx: -Math.PI / 2 - 0.35 });
  }
  // Ankle joint bead.
  k.add(new SphereGeometry(0.016, 7, 5), DARK, { x, y: y - 0.012 * u, z });

  // Two long articulated insectoid toes + small rear heel spur resting on y = 0.
  for (const a of [-0.42, 0.42]) {
    k.add(
      sweep(
        smooth(
          [
            { at: [x, y - 0.012 * u, z - 0.012], w: 0.013, h: 0.013 },
            { at: [x + Math.sin(a) * 0.022, y - 0.018 * u, z + 0.014], w: 0.0135, h: 0.014 },
            { at: [x + Math.sin(a) * 0.046, y - 0.026 * u, z + 0.042], w: 0.0115, h: 0.012 },
            { at: [x + Math.sin(a) * 0.075, y - 0.038 * u, z + 0.074], w: 0.002, h: 0.003 },
          ],
          6,
        ),
        { sides: 8, ends: [0.012, 0.001] },
      ),
      (_px, _py, pz) => (pz > z + 0.052 ? PALE : DARK),
    );
    // Tarsal joint bead midway along each toe.
    k.add(new SphereGeometry(0.013, 6, 4), SHELL, { x: x + Math.sin(a) * 0.032, y: y - 0.02 * u, z: z + 0.028 });
  }
  // Small rear heel spur.
  k.add(spike(0.008, 0.024, 4), DARK, { x, y: y - 0.028 * u, z: z - 0.022, rx: -Math.PI / 2 + 0.25 });
}

function buildExtra(k: Kit, m: Measures, _dress: Dress, twist: number): void {
  const u = m.unit;

  // Segmented overlapping insect abdomen (gaster): 6 clean telescoping carapace segments with crisp edges (no zigzag).
  k.part("tail", [0, m.waist.y - 0.01, -0.03], () => {
    const segs: readonly [y0: number, z0: number, w0: number, y1: number, z1: number, w1: number, colour: number][] = [
      [0.262 * u, -0.026, 0.03, 0.265 * u, -0.068, 0.058, SHELL],
      [0.264 * u, -0.058, 0.053, 0.246 * u, -0.106, 0.067, shade(PALE, 0.86)],
      [0.249 * u, -0.096, 0.062, 0.218 * u, -0.148, 0.068, SHELL],
      [0.221 * u, -0.138, 0.063, 0.184 * u, -0.18, 0.054, shade(PALE, 0.86)],
      [0.188 * u, -0.172, 0.049, 0.148 * u, -0.204, 0.034, SHELL],
      [0.154 * u, -0.196, 0.03, 0.118 * u, -0.215, 0.01, DARK],
    ];
    segs.forEach(([y0, z0, w0, y1, z1, w1, col], i) => {
      const midW = Math.max(w0, w1) * (i < 5 ? 1.04 : 0.92);
      k.add(
        sweep(
          [
            { at: [0, y0, z0], w: w0 },
            { at: [0, (y0 + y1) * 0.5, (z0 + z1) * 0.5], w: midW },
            { at: [0, y1, z1], w: w1 },
          ],
          { sides: 16, ends: [i === 0 ? "open" : 0.004, i === 5 ? 0.007 : 0.004] },
        ),
        col,
        { shine: 0.38 },
      );
    });
  });

  // Lower pair of raptorial insectoid arms with shoulder sockets, elbow capsules, forearm spines, and curved pincers.
  k.group({ ry: twist * 0.6 }, () =>
    both((s) => {
      const from: V3 = [s * m.chest.w * 0.86, m.chest.y - 0.028, 0.02];
      const { mid, end } = elbow(from, [s * 0.062, m.waist.y + 0.012, 0.145], 0.085, 0.085, [s, -0.6, -0.1]);
      k.add(new SphereGeometry(0.022, 8, 6), DARK, { x: from[0], y: from[1], z: from[2] });
      // Upper segment.
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(from, mid, -0.1), w: 0.021 },
              { at: lerp(from, mid, 0.45), w: 0.022 },
              { at: lerp(from, mid, 1.02), w: 0.018 },
            ],
            5,
          ),
          { sides: 10, ends: ["open", 0.01] },
        ),
        SHELL,
        { shine: 0.25 },
      );
      k.add(new SphereGeometry(0.019, 8, 6), DARK, { x: mid[0], y: mid[1], z: mid[2] });
      // Forearm segment with raptorial spikes.
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(mid, end, -0.06), w: 0.019 },
              { at: lerp(mid, end, 0.48), w: 0.017 },
              { at: end, w: 0.014 },
            ],
            5,
          ),
          { sides: 10, ends: ["open", 0.008] },
        ),
        DARK,
      );
      for (const t of [0.38, 0.68]) {
        const sp = lerp(mid, end, t);
        k.add(spike(0.005, 0.022, 4), PALE, { x: sp[0], y: sp[1] - 0.014, z: sp[2] + 0.008, rx: Math.PI - 0.4 });
      }
      // Curved two-pronged pincer claw at end of lower arm.
      const upperTip: V3 = [end[0] - s * 0.036, end[1] + 0.008, end[2] + 0.05];
      const lowerTip: V3 = [end[0] - s * 0.031, end[1] - 0.011, end[2] + 0.044];
      k.add(
        sweep(
          smooth(
            [
              { at: end, w: 0.012 },
              { at: [end[0] - s * 0.014, end[1] + 0.008, end[2] + 0.026], w: 0.01 },
              { at: upperTip, w: 0.002 },
            ],
            5,
          ),
          { sides: 7, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z > end[2] + 0.03 ? PALE : DARK),
      );
      k.add(
        sweep(
          smooth(
            [
              { at: end, w: 0.009 },
              { at: [end[0] - s * 0.012, end[1] - 0.006, end[2] + 0.022], w: 0.007 },
              { at: lowerTip, w: 0.0018 },
            ],
            5,
          ),
          { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z > end[2] + 0.026 ? PALE : DARK),
      );
    }),
  );
}

export const race: Race = {
  ...MANTIDS,
  fine: { sides: 14, rings: 12, relief: 0.025, sleeve: (c) => links(c) },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  extra: buildExtra,
  own: { spearmen: BARE_HEAD, engineers: { leg: (k, f, side) => apron(k, f, side, 2.75) } },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, MANTIDS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
