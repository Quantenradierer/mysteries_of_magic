// Very-high-detail Gorgons: winged bull clad in dense 26x38 imbricated steel and bronze armor scales
// with bevelled central ridges, 22-plate bronze dorsal scute crest, high-subdivision riveted brow plate and
// nose ring, ringed curved horns, blazing golden eyes, 5-column cambered metallic-bladed wings with dense
// primary/secondary/covert tiers, contoured knee-cops, and cloven bronze hooves.
import { SphereGeometry, TorusGeometry, Vector3 } from "three";
import { type Kit, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { GORGONS as ordinary } from "../gorgons";
import { between } from "../nature";
import { tone } from "../pelt";
import { both, shade } from "../soldier";

const STEEL = 0x7fa39a;
const DEEP = 0x567a74;
const BRONZE = 0xd99a3c;
const HORN = 0xf0d9a0;
const MUZZLE = 0x3f5450;

/** High-subdivision imbricated shield-shaped bevelled metal scale plate with central ridge. */
function metalScale(
  k: Kit,
  at: V3,
  out: V3,
  back: V3,
  w: number,
  long: number,
  lift: number,
  colour: number,
  shine = 0.72,
): void {
  const n = new Vector3(...out).normalize();
  const d = new Vector3(...back).addScaledVector(n, -n.dot(new Vector3(...back))).normalize();
  const side = new Vector3().crossVectors(d, n).normalize();
  const root = new Vector3(...at).addScaledVector(n, -0.004);
  const profile = [
    [0.0, 0.86, 0.0, 0.08],
    [0.32, 1.0, 0.38, 0.22],
    [0.62, 0.88, 0.72, 0.2],
    [0.84, 0.54, 0.88, 0.12],
    [1.0, 0.08, 1.0, 0.02],
  ] as const;
  const rows = profile.map(([u, wide, liftK, ridge]) => {
    const p = root.clone().addScaledVector(d, long * u).addScaledVector(n, long * lift * liftK);
    const hw = w * wide;
    return [
      p.clone().addScaledVector(side, -hw).toArray() as V3,
      p.clone().addScaledVector(side, -hw * 0.45).addScaledVector(n, w * ridge * 0.55).toArray() as V3,
      p.clone().addScaledVector(n, w * ridge).toArray() as V3,
      p.clone().addScaledVector(side, hw * 0.45).addScaledVector(n, w * ridge * 0.55).toArray() as V3,
      p.clone().addScaledVector(side, hw).toArray() as V3,
    ];
  });
  k.add(sheet(rows, 0.0035), () => colour, { shine });
}

/** Staggered rows of tightly overlapping imbricated metal scale plates wrapped along `rings`. */
function scaleArmor(
  k: Kit,
  rings: readonly Ring[],
  {
    rows,
    perRow,
    w,
    long,
    lift,
    shine = 0.72,
    colour,
  }: {
    rows: number;
    perRow: number;
    w: number;
    long: number;
    lift: number;
    shine?: number;
    colour: (row: number, col: number, up: number) => number;
  },
): void {
  const line = smooth(rings, rows + 2);
  for (let r = 0; r < rows; r++) {
    const a = line[r]!;
    const b = line[r + 1]!;
    const way = new Vector3(...b.at).sub(new Vector3(...a.at)).normalize();
    const sideV = new Vector3(1, 0, 0).addScaledVector(way, -way.x).normalize();
    const upV = new Vector3().crossVectors(way, sideV).normalize();
    const offset = (r % 2) * 0.5;
    for (let c = 0; c < perRow; c++) {
      const ang = ((c + offset) / perRow) * Math.PI * 2;
      const [cs, sn] = [Math.cos(ang), Math.sin(ang)];
      const [rx, ry] = [a.w * 0.96, (a.h ?? a.w) * 0.96];
      const pos = new Vector3(...a.at).addScaledVector(sideV, cs * rx).addScaledVector(upV, sn * ry);
      const out = new Vector3().addScaledVector(sideV, cs / rx).addScaledVector(upV, sn / ry).normalize();
      metalScale(k, pos.toArray() as V3, out.toArray() as V3, way.toArray() as V3, w, long, lift, colour(r, c, sn), shine);
    }
  }
}

/** High-subdivision cambered metallic feather-blade lying in the wing plane, with central ridge and bronze tip. */
function metalFeather(k: Kit, from: V3, to: V3, w: number, baseCol: number, tipCol: number, arch = 0.005): void {
  const t: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const long = Math.hypot(...t) || 1;
  const d = new Vector3(...t).divideScalar(long);
  const side = new Vector3(t[1] * 0.92 - t[2] * 0.25, -t[0] * 0.92, t[0] * 0.25).normalize();
  const up = new Vector3().crossVectors(side, d).normalize();
  const rows = (
    [
      [0, 0.56],
      [0.18, 0.84],
      [0.36, 1.0],
      [0.56, 0.98],
      [0.74, 0.9],
      [0.88, 0.58],
      [0.96, 0.28],
      [1, 0.1],
    ] as const
  ).map(([u, wide]) => {
    const p = new Vector3(...from).addScaledVector(d, long * u).addScaledVector(up, -0.012 * u * u);
    const r = Math.sin(u * Math.PI) * arch;
    const hw = w * wide;
    return [
      p.clone().addScaledVector(side, -hw).toArray() as V3,
      p.clone().addScaledVector(side, -hw * 0.5).addScaledVector(up, r * 0.65).toArray() as V3,
      p.clone().addScaledVector(up, r).toArray() as V3,
      p.clone().addScaledVector(side, hw * 0.5).addScaledVector(up, r * 0.65).toArray() as V3,
      p.clone().addScaledVector(side, hw).toArray() as V3,
    ];
  });
  k.add(
    sheet(rows, 0.006),
    (x, y, z) => {
      const u = Math.hypot(x - to[0], y - to[1], z - to[2]) / long;
      if (u < 0.24) return tipCol;
      return tone(tipCol, baseCol, Math.min(1, (u - 0.24) * 4));
    },
    { shine: 0.68, crisp: true },
  );
}

function buildWing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [root, elbow, wrist] = [at(0.09, 0.6, 0.08), at(0.22, 0.76, -0.02), at(0.32, 0.95, 0.03)];

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Sculpted armored wing arm with bronze leading-edge plates.
    k.add(
      sweep(
        smooth(
          [
            { at: at(0.05, 0.53, 0.07), w: 0.064, h: 0.048 },
            { at: between(root, elbow, 0.45), w: 0.052, h: 0.038 },
            { at: elbow, w: 0.034, h: 0.032 },
            { at: between(elbow, wrist, 0.45), w: 0.039, h: 0.031 },
            { at: wrist, w: 0.027, h: 0.026 },
          ],
          26,
        ),
        { sides: 26, ends: ["open", 0.012], side: [0, 0, 1] },
      ),
      DEEP,
      { shine: 0.55 },
    );

    // Contoured bronze couter (elbow guard) and wrist plate.
    k.add(
      sweep(
        smooth(
          [
            { at: between(root, elbow, 0.78), w: 0.04, h: 0.038 },
            { at: elbow, w: 0.043, h: 0.04 },
            { at: between(elbow, wrist, 0.2), w: 0.039, h: 0.036 },
          ],
          10,
        ),
        { sides: 22, ends: ["open", "open"], side: [0, 0, 1] },
      ),
      BRONZE,
      { shine: 0.78 },
    );

    // 13 broad overlapping secondary metallic blades + two covert tiers.
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const from = between(root, elbow, 0.18 + t * 0.78);
      const to = at(0.175 + t * 0.2, 0.42 + t * 0.14, -0.18 - t * 0.05);
      metalFeather(k, from, to, 0.046, i % 2 ? STEEL : DEEP, BRONZE, 0.0045);
    }
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const from = between(root, elbow, 0.14 + t * 0.8);
      const to = at(0.15 + t * 0.17, 0.5 + t * 0.15, -0.02 - t * 0.03);
      metalFeather(k, from, to, 0.042, i % 2 ? shade(STEEL, 1.12) : STEEL, shade(STEEL, 1.15), 0.004);
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const from = between(elbow, wrist, 0.1 + t * 0.74);
      const to = at(0.23 + t * 0.12, 0.58 + t * 0.14, 0.0 - t * 0.02);
      metalFeather(k, from, to, 0.038, BRONZE, shade(BRONZE, 0.85), 0.003);
    }

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Swept bronze wrist cuff & backward wing spur.
      k.add(
        sweep(
          smooth(
            [
              { at: between(elbow, wrist, 0.82), w: 0.033, h: 0.031 },
              { at: wrist, w: 0.031, h: 0.03 },
            ],
            8,
          ),
          { sides: 22, ends: ["open", 0.006], side: [0, 0, 1] },
        ),
        BRONZE,
        { shine: 0.78 },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [wrist[0], wrist[1] + 0.014, wrist[2] + 0.01], w: 0.011 },
              { at: [wrist[0] + s * 0.018, wrist[1] + 0.042, wrist[2] + 0.004], w: 0.002 },
            ],
            8,
          ),
          { sides: 14, ends: ["open", "open"], side: [0, 0, 1] },
        ),
        HORN,
        { shine: 0.45 },
      );

      // 15 broad overlapping primary metallic flight blades sweeping round the wing tip.
      const tips: readonly [number, number][] = [
        [0.44, 1.12],
        [0.47, 1.11],
        [0.5, 1.08],
        [0.53, 1.03],
        [0.552, 0.98],
        [0.566, 0.92],
        [0.57, 0.86],
        [0.56, 0.8],
        [0.542, 0.74],
        [0.516, 0.685],
        [0.486, 0.635],
        [0.454, 0.595],
        [0.422, 0.565],
        [0.395, 0.545],
        [0.375, 0.535],
      ];
      tips.forEach(([x, y], i) => {
        const from = between(wrist, elbow, Math.min(0.9, i * 0.064));
        metalFeather(k, from, at(x, y, -0.055 - i * 0.014), 0.044, i % 2 ? STEEL : DEEP, BRONZE, 0.005);
      });
      // Overlapping covert tier on the outer wing.
      const coverts: readonly [number, number][] = [
        [0.4, 1.02],
        [0.42, 0.98],
        [0.438, 0.94],
        [0.45, 0.89],
        [0.446, 0.84],
        [0.432, 0.79],
        [0.41, 0.74],
        [0.382, 0.695],
        [0.354, 0.66],
        [0.33, 0.63],
      ];
      coverts.forEach(([x, y], i) => {
        const from = between(wrist, elbow, Math.min(0.88, i * 0.095));
        metalFeather(k, from, at(x, y, 0.018 - i * 0.011), 0.04, i % 2 ? shade(STEEL, 1.14) : STEEL, BRONZE, 0.004);
      });
    });
  });
}

function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.16 : -0.2;
  const top: V3 = [s * 0.1, front ? 0.37 : 0.4, z];
  const knee: V3 = [s * 0.115, front ? 0.225 : 0.24, z + (front ? 0.075 : 0.02) + (front ? s * 0.02 : 0)];
  const foot: V3 = [s * 0.115, 0.075, z + (front ? 0.02 + s * 0.02 : -0.075 - s * 0.015)];
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const upperRings = smooth(
      [
        { at: [s * 0.07, top[1] + 0.07, z - (front ? 0 : 0.01)], w: 0.052, h: 0.092 },
        { at: [s * 0.098, top[1] + 0.005, z + (front ? 0.012 : -0.002)], w: 0.07, h: front ? 0.088 : 0.11 },
        { at: between(top, knee, 0.5), w: 0.053, h: front ? 0.064 : 0.076 },
        { at: between(top, knee, 0.86), w: 0.035, h: 0.039 },
        { at: knee, w: 0.038, h: 0.042 },
      ],
      24,
    );
    k.add(sweep(upperRings, { sides: 34, ends: ["open", 0.012] }), (_x, y) => tone(DEEP, STEEL, (y - knee[1]) * 9), { shine: 0.52 });

    // Low-lying overlapping armor scales hugging the outer upper leg.
    for (let r = 0; r < 5; r++) {
      const py = top[1] + 0.022 - r * 0.028;
      const pz = z + (front ? 0.014 + r * 0.008 : -0.002 + r * 0.003);
      for (const aOff of [-0.45, -0.15, 0.15, 0.45]) {
        metalScale(
          k,
          [s * (0.132 - r * 0.005), py, pz + aOff * 0.044],
          [s * 0.94, 0.1, aOff * 0.45],
          [0, -1, 0],
          0.022,
          0.036,
          0.06,
          r === 0 ? BRONZE : r % 2 ? STEEL : shade(STEEL, 0.88),
          0.72,
        );
      }
    }

    // Contoured bronze poleyn/knee-cop plate.
    const kf = front ? 1 : -1;
    k.add(
      sweep(
        smooth(
          [
            { at: [knee[0], knee[1] + 0.024, knee[2] + kf * 0.022], w: 0.034, h: 0.018 },
            { at: [knee[0], knee[1], knee[2] + kf * 0.028], w: 0.037, h: 0.02 },
            { at: [knee[0], knee[1] - 0.022, knee[2] + kf * 0.018], w: 0.031, h: 0.015 },
          ],
          10,
        ),
        { sides: 20, ends: [0.004, 0.004] },
      ),
      BRONZE,
      { shine: 0.78 },
    );

    k.part(names[1], knee, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: knee, w: 0.036, h: 0.04 },
              { at: between(knee, foot, 0.35), w: 0.028, h: 0.033 },
              { at: between(knee, foot, 0.75), w: 0.024, h: 0.027 },
              { at: foot, w: 0.035, h: 0.035 },
            ],
            20,
          ),
          { sides: 30, ends: [0.006, "open"] },
        ),
        DEEP,
        { shine: 0.5 },
      );
      // Contoured shin greave plate down the front.
      k.add(
        sweep(
          smooth(
            [
              { at: [between(knee, foot, 0.16)[0], between(knee, foot, 0.16)[1], between(knee, foot, 0.16)[2] + 0.015], w: 0.023, h: 0.014 },
              { at: [between(knee, foot, 0.45)[0], between(knee, foot, 0.45)[1], between(knee, foot, 0.45)[2] + 0.016], w: 0.021, h: 0.013 },
              { at: [between(knee, foot, 0.74)[0], between(knee, foot, 0.74)[1], between(knee, foot, 0.74)[2] + 0.014], w: 0.02, h: 0.012 },
            ],
            12,
          ),
          { sides: 20, ends: [0.004, 0.004] },
        ),
        STEEL,
        { shine: 0.72 },
      );
      // Cloven bronze hooves with coronet collar and distinct split toes.
      k.add(
        sweep(
          [
            { at: [foot[0], foot[1] + 0.014, foot[2]], w: 0.038, h: 0.038 },
            { at: [foot[0], foot[1] - 0.002, foot[2] + 0.003], w: 0.041, h: 0.042 },
          ],
          { sides: 24, ends: ["open", "open"] },
        ),
        shade(BRONZE, 0.85),
        { shine: 0.72 },
      );
      both((c) => {
        k.add(
          sweep(
            smooth(
              [
                { at: [foot[0] + c * 0.018, foot[1] - 0.002, foot[2] + 0.004], w: 0.019, h: 0.028 },
                { at: [foot[0] + c * 0.022, foot[1] - 0.045, foot[2] + 0.016], w: 0.023, h: 0.032 },
              ],
              8,
            ),
            { sides: 20, ends: ["open", 0] },
          ),
          BRONZE,
          { shine: 0.78 },
        );
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.56, 0.27], () =>
    k.group({ y: 0.55, z: 0.31, rx: 0.42, s: 1.3 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.01, -0.05], w: 0.06, h: 0.066 },
              { at: [0, 0.012, 0.0], w: 0.075, h: 0.072 },
              { at: [0, 0.0, 0.055], w: 0.056, h: 0.055 },
              { at: [0, -0.008, 0.1], w: 0.046, h: 0.043 },
              { at: [0, -0.008, 0.132], w: 0.051, h: 0.044 },
            ],
            28,
          ),
          { sides: 44, ends: [0.01, 0.014], square: 2.4 },
        ),
        (_x, _y, z) => (z > 0.112 ? MUZZLE : STEEL),
        { shine: 0.55 },
      );

      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.036, 0.02], w: 0.044, h: 0.022 },
              { at: [0, -0.042, 0.08], w: 0.034, h: 0.018 },
              { at: [0, -0.038, 0.12], w: 0.03, h: 0.016 },
            ],
            16,
          ),
          { sides: 24, ends: [0.006, 0.008] },
        ),
        DEEP,
        { shine: 0.45 },
      );

      // Bevelled bronze brow/nasal armor plate with central crest & brass rivets.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.082, -0.03], w: 0.048, h: 0.015 },
              { at: [0, 0.072, 0.025], w: 0.036, h: 0.015 },
              { at: [0, 0.044, 0.092], w: 0.014, h: 0.011 },
            ],
            18,
          ),
          { sides: 20, ends: [0.006, 0.006] },
        ),
        (_x, y) => (y > 0.076 ? shade(BRONZE, 1.12) : BRONZE),
        { shine: 0.78 },
      );
      for (const [rx, ry, rz] of [
        [0, 0.092, 0.01],
        [-0.026, 0.088, -0.01],
        [0.026, 0.088, -0.01],
        [0, 0.072, 0.058],
      ] as const) {
        k.add(new SphereGeometry(0.0055, 16, 12), HORN, { x: rx, y: ry, z: rz, shine: 0.8 });
      }

      k.add(new TorusGeometry(0.024, 0.0065, 18, 44), BRONZE, { y: -0.044, z: 0.141, rx: -0.3, shine: 0.82 });
      k.add(new SphereGeometry(0.0075, 16, 12), shade(BRONZE, 0.82), { y: -0.022, z: 0.147, shine: 0.7 });

      both((s) => {
        k.add(new SphereGeometry(0.009, 16, 12), 0x1e2826, { x: s * 0.026, y: -0.002, z: 0.138, s: [0.8, 0.7, 0.9] });
        // Large blazing golden eyes.
        k.add(new SphereGeometry(0.0195, 24, 18), 0x202a28, { x: s * 0.056, y: 0.03, z: 0.036, s: [0.75, 0.98, 1.25] });
        k.add(new SphereGeometry(0.018, 28, 20), 0xffe04a, { x: s * 0.059, y: 0.03, z: 0.037, glow: true, s: [0.82, 0.98, 1.25] });
        // Ringed sweeping bull horns.
        const hornRings = smooth(
          [
            { at: [s * 0.045, 0.045, -0.02], w: 0.028 },
            { at: [s * 0.105, 0.054, -0.018], w: 0.027 },
            { at: [s * 0.155, 0.084, 0.002], w: 0.022 },
            { at: [s * 0.18, 0.136, 0.032], w: 0.0145 },
            { at: [s * 0.165, 0.198, 0.062], w: 0.002 },
          ],
          36,
        );
        const ridged = hornRings.map((r, i) => ({
          ...r,
          w: r.w * (i > 0 && i < hornRings.length - 1 ? (i % 2 ? 1.06 : 0.95) : 1),
        }));
        k.add(
          sweep(ridged, { sides: 32, ends: ["open", 0.002], side: [0, 0, 1] }),
          (x) => {
            const ax = Math.abs(x);
            if (ax < 0.095) return BRONZE;
            return tone(BRONZE, HORN, Math.min(1, (ax - 0.095) * 14));
          },
          { shine: 0.55 },
        );
        k.add(
          sweep(
            [
              { at: [s * 0.045, 0.045, -0.02], w: 0.034 },
              { at: [s * 0.072, 0.049, -0.019], w: 0.032 },
            ],
            { sides: 26, ends: ["open", 0.003], side: [0, 0, 1] },
          ),
          shade(BRONZE, 0.88),
          { shine: 0.78 },
        );

        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.024, 0.052, 0.07], w: 0.011, h: 0.008 },
                { at: [s * 0.062, 0.054, 0.036], w: 0.016, h: 0.01 },
                { at: [s * 0.078, 0.044, -0.005], w: 0.011, h: 0.008 },
              ],
              16,
            ),
            { sides: 18, ends: [0.005, 0.006], side: [0, 1, 0] },
          ),
          DEEP,
          { shine: 0.5 },
        );

        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.06, 0.012, -0.03], w: 0.019, h: 0.011 },
                { at: [s * 0.115, -0.006, -0.045], w: 0.019, h: 0.009 },
                { at: [s * 0.142, -0.022, -0.05], w: 0.002, h: 0.002 },
              ],
              16,
            ),
            { sides: 18, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          DEEP,
          { shine: 0.45 },
        );
      });
    }),
  );
}

function buildGorgon(k: Kit): void {
  const line: readonly Ring[] = [
    { at: [0, 0.47, 0.245], w: 0.08, h: 0.095 },
    { at: [0, 0.465, 0.16], w: 0.148, h: 0.158 },
    { at: [0, 0.465, 0.04], w: 0.162, h: 0.16 },
    { at: [0, 0.445, -0.1], w: 0.138, h: 0.13 },
    { at: [0, 0.45, -0.22], w: 0.138, h: 0.128 },
    { at: [0, 0.45, -0.31], w: 0.08, h: 0.08 },
  ];

  // Smooth dark-steel muscular core under the imbricated armor.
  k.add(
    sweep(
      smooth(line, 32).map((r) => ({ ...r, w: r.w * 0.94, h: r.h! * 0.94 })),
      { sides: 48, ends: [0.02, 0.02] },
    ),
    (_x, _y, z) => (z < -0.24 ? STEEL : shade(DEEP, 0.78)),
    { shine: 0.48 },
  );

  // Seamless low-lying overlapping shield-shaped steel armor scales across the bull barrel and rump.
  scaleArmor(k, line, {
    rows: 22,
    perRow: 32,
    w: 0.032,
    long: 0.046,
    lift: 0.06,
    shine: 0.74,
    colour: (r, _c, up) => {
      if (up < -0.55) return shade(DEEP, 0.85);
      return r % 2 ? STEEL : shade(STEEL, 0.87);
    },
  });

  // Continuous overlapping bronze dorsal spine scute crest down the back.
  for (let i = 0; i < 20; i++) {
    const t = 0.12 + i * 0.04;
    const pz = 0.22 - t * 0.52;
    const py = 0.618 - Math.abs(t - 0.36) * 0.042;
    metalScale(k, [0, py, pz], [0, 1, 0], [0, 0, -1], 0.024, 0.044, 0.16, i % 2 ? BRONZE : shade(BRONZE, 0.88), 0.78);
  }

  // Armored bull neck with tight overlapping bronze armor scales.
  k.part("neck", [0, 0.5, 0.18], () => {
    k.soft(
      (_x, _y, z) => (z - 0.12) / 0.1,
      () => {
        const neckRings: readonly Ring[] = [
          { at: [0, 0.575, 0.31], w: 0.085, h: 0.092 },
          { at: [0, 0.555, 0.23], w: 0.128, h: 0.14 },
          { at: [0, 0.525, 0.13], w: 0.16, h: 0.178 },
        ];
        k.add(
          sweep(
            smooth(neckRings, 20).map((r) => ({ ...r, w: r.w * 0.94, h: r.h! * 0.94 })),
            { sides: 44, ends: [0.01, 0.01] },
          ),
          shade(BRONZE, 0.8),
          { shine: 0.6 },
        );
        scaleArmor(k, neckRings, {
          rows: 10,
          perRow: 26,
          w: 0.032,
          long: 0.046,
          lift: 0.072,
          shine: 0.76,
          colour: (r) => (r % 2 ? BRONZE : shade(BRONZE, 0.88)),
        });
      },
    );
    buildHead(k);
  });

  // Segmented armored tail ending in a flanged bronze spade tuft.
  k.part("tail", [0, 0.48, -0.29], () =>
    k.soft(
      (_x, _y, z) => (-0.27 - z) / 0.06,
      () => {
        const tailCurve = smooth(
          [
            { at: [0, 0.48, -0.28], w: 0.024 },
            { at: [0, 0.44, -0.37], w: 0.017 },
            { at: [0, 0.32, -0.41], w: 0.014 },
          ],
          24,
        );
        k.add(
          sweep(
            tailCurve.map((r, i) => ({ ...r, w: r.w * (i % 2 ? 1.16 : 0.92) })),
            { sides: 24, ends: ["open", 0.004] },
          ),
          (_x, y, z) => (y > 0.42 || z < -0.39 ? STEEL : DEEP),
          { shine: 0.6, crisp: true },
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.33, -0.41], w: 0.015 },
                { at: [0, 0.275, -0.42], w: 0.036 },
                { at: [0, 0.198, -0.42], w: 0.002 },
              ],
              10,
            ),
            { sides: 20, ends: ["open", "open"] },
          ),
          BRONZE,
          { shine: 0.7, facet: true },
        );
      },
    ),
  );

  both((s) => {
    buildLeg(k, s, true);
    buildLeg(k, s, false);
    buildWing(k, s);
  });
}

export const gorgons: Finished = {
  gait: ordinary.gait,
  plain: ordinary.plain,
  lift: ordinary.lift,
  build: buildGorgon,
};
