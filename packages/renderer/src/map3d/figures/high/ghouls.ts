// High-detail Ghouls (docs/art/high-detail.md): gaunt hunched corpse-eater with sculpted sunken cheeks,
// wrinkled snarling muzzle, bony brow scowl, cupped veined torn ears, curved upper/lower fangs, large
// glowing chartreuse eyes and 22 cascading lank hair locks; sculpted torso with sunken intercostal grooves,
// clavicles, protruding anatomical ribs, scapulae and 8 sculpted dorsal vertebrae; sinewy 18-sided limbs
// with swollen knuckle-jointed clawed hands and taloned hind paws; and pleated ragged banner hip wrap.
import { BufferAttribute, CatmullRomCurve3, SphereGeometry, Vector3 } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import type { Finished } from "../finished";
import { hide, muscle, tone } from "../pelt";
import { both, shade } from "../soldier";

const SKIN = 0xb2bda8;
const DARK = 0x84918f;
const PALE = 0xd6d2b6;
const BONE = 0xe2dfc4;
const TOOTH = 0xfff6da;
const GUM = 0x9c6a62;
const MOUTH = 0x4a2430;
const NAIL = 0xf0e4c0;
const HAND_SKIN = 0x97877c;
const EYE_SOCKET = 0x4e5a56;
const HAIR = 0x57525a;
const HAIR_TIP = 0x837f82;

const above = hide(DARK, SKIN, PALE);
const dead: Paint = (x, y, z, n) => tone(0x8a6c6c, above(x, y, z, n), (y - 0.03) * 8);

const on = (s: 1 | -1, [x, y, z]: V3): V3 => [s * x, y, z];
const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V3, ...more: readonly (readonly [V3, number])[]): V3 =>
  more.reduce<V3>((p, [v, f]) => [p[0] + v[0] * f, p[1] + v[1] * f, p[2] + v[2] * f], a);
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inside = (a: V3, b: V3, c: V3): V3 => unit(minus(mix(a, c, 0.5), b));

/** Lank greasy hair lock along a smooth Catmull-Rom curve. */
function hairLock(k: Kit, points: readonly V3[], w: number): void {
  const c = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const steps = 8;
  const pts = c.getPoints(steps);
  const rings: Ring[] = pts.map((p, i) => {
    const t = i / steps;
    const r = i === steps ? 0.0014 : w * (0.65 + Math.sin(t * Math.PI) * 0.35) * (1 - t * 0.5);
    return { at: [p.x, p.y, p.z], w: r * 0.65, h: r };
  });
  const root = pts[0]!;
  const len = root.distanceTo(pts[pts.length - 1]!) || 1;
  k.add(sweep(rings, { sides: 6, ends: [w * 0.25, "open"] }), (x, y, z) => {
    const d = Math.hypot(x - root.x, y - root.y, z - root.z) / len;
    return tone(HAIR, HAIR_TIP, Math.max(0, (d - 0.35) * 1.5));
  });
}

/** Curved sharp claw from `root` to `tip`. */
function curvedFang(k: Kit, root: V3, mid: V3, tip: V3, w: number): void {
  k.add(sweep(smooth([
    { at: root, w },
    { at: mid, w: w * 0.68 },
    { at: tip, w: 0.001 },
  ], 5), { sides: 6, ends: ["open", "open"] }), (_x, y) => (Math.abs(y - root[1]) < 0.004 ? shade(TOOTH, 0.85) : TOOTH));
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.415, 0.12], () => k.group({ y: 0.446, z: 0.168, s: 1.18 }, () => {
    // High-resolution gaunt skull with sunken temples, cheek hollows, and wrinkled brow.
    const cranium = sweep(smooth([
      { at: [0, -0.042, 0.02], w: 0.035, h: 0.035 },
      { at: [0, -0.014, 0.008], w: 0.058, h: 0.06 },
      { at: [0, 0.024, -0.006], w: 0.062, h: 0.068 },
      { at: [0, 0.056, -0.018], w: 0.042, h: 0.05 },
    ], 18), { sides: 26, ends: [0.004, 0.014] });
    const cp = cranium.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      if (z > 0.004 && y > -0.026 && y < 0.028 && Math.abs(x) > 0.034) {
        const hollow = Math.max(0, 1 - Math.abs(y + 0.002) / 0.026);
        x *= 1 - hollow * 0.16;
      }
      // Subtle sagittal & temporal bone ridge on crown.
      if (y > 0.04 && z < 0.02 && Math.abs(x) < 0.02) {
        y += 0.0025 * (1 - Math.abs(x) / 0.02);
      }
      cp.setXYZ(i, x, y, z);
    }
    cranium.computeVertexNormals();
    k.add(cranium, (_x, y, z, n) => (n.y > 0.1 && z < 0.045 ? tone(SKIN, DARK, (y + 0.02) * 16) : Math.abs(n.x) > 0.75 && y < 0 ? tone(SKIN, DARK, 0.55) : SKIN));

    // Snarling wrinkled upper muzzle, gumline, and dark mouth interior.
    const muzzle = sweep(smooth([
      { at: [0, -0.018, 0.03], w: 0.045, h: 0.03 },
      { at: [0, -0.02, 0.054], w: 0.039, h: 0.026 },
      { at: [0, -0.022, 0.074], w: 0.032, h: 0.021 },
    ], 10), { sides: 18, ends: ["open", 0.008], square: 2.5 });
    const mp = muzzle.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < mp.count; i++) {
      let [x, y, z] = [mp.getX(i), mp.getY(i), mp.getZ(i)];
      if (y > -0.018 && z > 0.04 && Math.abs(x) < 0.024) {
        y += Math.sin(z * 260) * 0.0018;
      }
      mp.setXYZ(i, x, y, z);
    }
    muzzle.computeVertexNormals();
    k.add(muzzle, (_x, y) => (y < -0.03 ? GUM : SKIN));
    k.add(sweep([{ at: [0, -0.046, 0.026], w: 0.04, h: 0.014 }, { at: [0, -0.044, 0.07], w: 0.029, h: 0.01 }], { sides: 10, ends: ["open", 0.002] }), MOUTH);

    // Curved upper canines & jagged incisors.
    for (const [x, z, w, len] of [
      [-0.029, 0.048, 0.004, 0.014],
      [0.029, 0.048, 0.004, 0.014],
      [-0.022, 0.065, 0.006, 0.029],
      [0.022, 0.065, 0.006, 0.029],
      [-0.013, 0.073, 0.0045, 0.019],
      [0.013, 0.073, 0.0045, 0.019],
      [-0.0045, 0.076, 0.0045, 0.02],
      [0.0045, 0.076, 0.0045, 0.02],
    ] as const) {
      curvedFang(k, [x, -0.041, z], [x * 0.96, -0.041 - len * 0.55, z + 0.002], [x * 0.92, -0.041 - len, z - 0.002], w);
    }

    // Articulated snarling lower jaw with curved fangs & incisors.
    k.part("jaw", [0, -0.04, 0.0], () => {
      k.add(sweep(smooth([
        { at: [0, -0.052, 0.004], w: 0.042, h: 0.018 },
        { at: [0, -0.06, 0.038], w: 0.036, h: 0.015 },
        { at: [0, -0.066, 0.066], w: 0.03, h: 0.012 },
      ], 10), { sides: 16, ends: [0.006, 0.008], square: 2.5 }), (_x, y) => (y > -0.055 ? GUM : shade(SKIN, 0.9)));
      for (const [x, z, w, len] of [
        [-0.026, 0.047, 0.0038, 0.013],
        [0.026, 0.047, 0.0038, 0.013],
        [-0.02, 0.062, 0.0056, 0.024],
        [0.02, 0.062, 0.0056, 0.024],
        [-0.011, 0.068, 0.0042, 0.018],
        [0.011, 0.068, 0.0042, 0.018],
        [0, 0.071, 0.0044, 0.019],
      ] as const) {
        curvedFang(k, [x, -0.053, z], [x * 0.96, -0.053 + len * 0.55, z + 0.002], [x * 0.92, -0.053 + len, z - 0.001], w);
      }
    });

    both((s) => {
      // Deep orbital socket + large glowing chartreuse undead eye with bright core.
      k.add(new SphereGeometry(0.0225, 12, 8), EYE_SOCKET, { x: s * 0.031, y: 0.013, z: 0.047, s: [1, 0.95, 0.6] });
      k.add(new SphereGeometry(0.0135, 10, 7), 0xe8ff5a, { x: s * 0.031, y: 0.012, z: 0.058, glow: true });
      k.add(shape.gem(0.006), 0xf8ffd0, { x: s * 0.031, y: 0.0125, z: 0.065, glow: true });

      // Bony scowling brow ridge & zygomatic cheekbone arch.
      k.add(sweep(smooth([
        { at: [s * 0.007, 0.022, 0.067], w: 0.0082, h: 0.007 },
        { at: [s * 0.032, 0.037, 0.06], w: 0.0095, h: 0.008 },
        { at: [s * 0.056, 0.034, 0.032], w: 0.0052, h: 0.005 },
      ], 9), { sides: 8, ends: [0.003, 0.003] }), DARK);
      k.add(sweep(smooth([
        { at: [s * 0.024, -0.005, 0.06], w: 0.0052 },
        { at: [s * 0.048, -0.002, 0.042], w: 0.0062 },
        { at: [s * 0.058, 0.004, 0.012], w: 0.0042 },
      ], 7), { sides: 7, ends: [0.002, 0.002] }), shade(SKIN, 0.92));

      // Nasal cartilage wing & dark slit nostril.
      k.add(shape.gem(0.006), 0x4a3a40, { x: s * 0.01, y: -0.008, z: 0.078 });

      // Sculpted 3D torn ghoul ears swept backward with ragged notch and full silhouette from above.
      const ear = sweep(smooth([
        { at: [s * 0.052, 0.006, -0.008], w: 0.022, h: 0.009 },
        { at: [s * 0.078, 0.022, -0.024], w: 0.02, h: 0.008 },
        { at: [s * 0.098, 0.036, -0.038], w: 0.013, h: 0.0065 },
        { at: [s * 0.118, 0.054, -0.056], w: 0.014, h: 0.006 },
        { at: [s * 0.138, 0.072, -0.074], w: 0.002, h: 0.002 },
      ], 9), { sides: 8, ends: ["open", "open"], side: [0, 1, 0] });
      k.add(ear, (_x, _y, z) => (z > -0.025 ? SKIN : tone(SKIN, 0x8a6c6c, 0.28)));
    });

    // 23 cascading, lank straggling hair locks draping from crown over the nape & sides.
    const hairStrands: readonly (readonly [x: number, y: number, z: number, drop: number, w: number])[] = [
      [0, 0.068, 0.004, 0.098, 0.011],
      [-0.014, 0.067, 0.002, 0.1, 0.01],
      [0.014, 0.067, 0.002, 0.1, 0.01],
      [0, 0.068, -0.008, 0.095, 0.011],
      [-0.016, 0.066, -0.012, 0.102, 0.01],
      [0.016, 0.066, -0.012, 0.102, 0.01],
      [-0.03, 0.058, -0.018, 0.106, 0.01],
      [0.03, 0.058, -0.018, 0.106, 0.01],
      [-0.044, 0.046, -0.026, 0.104, 0.0095],
      [0.044, 0.046, -0.026, 0.104, 0.0095],
      [-0.052, 0.032, -0.036, 0.094, 0.009],
      [0.052, 0.032, -0.036, 0.094, 0.009],
      [-0.01, 0.052, -0.044, 0.108, 0.01],
      [0.01, 0.052, -0.044, 0.108, 0.01],
      [-0.026, 0.046, -0.048, 0.106, 0.0095],
      [0.026, 0.046, -0.048, 0.106, 0.0095],
      [-0.04, 0.036, -0.048, 0.098, 0.009],
      [0.04, 0.036, -0.048, 0.098, 0.009],
      [0, 0.034, -0.058, 0.098, 0.01],
      [-0.02, 0.028, -0.056, 0.092, 0.009],
      [0.02, 0.028, -0.056, 0.092, 0.009],
      [-0.036, 0.02, -0.054, 0.086, 0.0085],
      [0.036, 0.02, -0.054, 0.086, 0.0085],
    ];
    for (const [x, y, z, drop, w] of hairStrands) {
      hairLock(k, [
        [x * 0.72, y, z + 0.01],
        [x * 1.15, y - drop * 0.3, z - 0.026],
        [x * 1.38, y - drop * 0.7, z - 0.054],
        [x * 1.5, y - drop, z - 0.072],
      ], w);
    }
  }));
}

/** Articulated clawed ghoul hand with gaunt metacarpal ridges, swollen knuckle joints and hooked talons. */
function buildClawHand(k: Kit, s: 1 | -1, at: V3, from: V3): void {
  const size = 0.034;
  const skin = HAND_SKIN;
  const d = unit(minus(at, from));
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));

  k.add(sweep(smooth([
    { at: plus(at, [d, -size * 0.25]), w: size * 0.42, h: size * 0.36 },
    { at: plus(at, [d, size * 0.3]), w: size * 0.68, h: size * 0.42 },
    { at: plus(at, [d, size * 0.8]), w: size * 0.6, h: size * 0.32 },
  ], 6), { sides: 10, ends: ["open", size * 0.12], side: a }), skin);

  const curl: V3 = [0, -0.7, 0.3];
  const finger = (root: V3, way: V3, l: number, w: number): void => {
    const k1 = plus(root, [way, l * 0.36]);
    const k2 = plus(k1, [way, l * 0.24], [curl, l * 0.14]);
    const nail = plus(k2, [way, l * 0.18], [curl, l * 0.16]);
    const tip = plus(nail, [way, l * 0.24], [curl, l * 0.45]);
    k.add(sweep(smooth([
      { at: root, w },
      { at: k1, w: w * 1.1 },
      { at: k2, w: w * 0.96 },
      { at: nail, w: w * 0.72 },
    ], 7), { sides: 8, ends: ["open", "open"] }), skin);
    k.add(sweep(smooth([
      { at: nail, w: w * 0.88 },
      { at: mix(nail, tip, 0.5), w: w * 0.52 },
      { at: tip, w: w * 0.05 },
    ], 5), { sides: 7, ends: [0, "open"] }), NAIL, { shine: 0.25 });
  };

  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    finger(
      plus(at, [d, size * 0.7], [a, t * size * 0.48]),
      unit(plus(d, [a, t * 0.44])),
      size * 1.7 * 1.35 * (1 - Math.abs(t) * 0.12),
      size * 0.21,
    );
  }
  finger(plus(at, [d, size * 0.2], [a, -s * size * 0.45]), unit(plus(d, [a, -s * 1.1])), size * 1.15 * Math.sqrt(1.35), size * 0.21);
}

/** Articulated ghoul hind paw with spread metatarsals, swollen toes and hooked talons. */
function buildPaw(k: Kit, s: 1 | -1, [x, y, z]: V3): void {
  const size = 0.042;
  k.group({ x, z, ry: s * 0.2 }, () => {
    k.add(sweep(smooth([
      { at: [0, y, -size * 0.35], w: size * 0.42, h: size * 0.4 },
      { at: [0, size * 0.42, size * 0.25], w: size * 0.62, h: size * 0.4 },
      { at: [0, size * 0.27, size * 0.95], w: size * 0.7, h: size * 0.26 },
    ], 6), { sides: 10, ends: [size * 0.2, size * 0.15], square: 2.5, turn: Math.PI / 10 }), HAND_SKIN);
    for (let i = 0; i < 3; i++) {
      const t = i - 1;
      k.add(sweep(smooth([
        { at: [t * size * 0.42, size * 0.24, size * 0.88], w: size * 0.18 },
        { at: [t * size * 0.5, size * 0.21, size * 1.25 - Math.abs(t) * size * 0.1], w: size * 0.16 },
        { at: [t * size * 0.58, size * 0.07, size * 1.68 - Math.abs(t) * size * 0.14], w: 0.0015 },
      ], 6), { sides: 8, ends: ["open", "open"] }), (_px, _py, pz) => (pz > size * 1.1 ? NAIL : HAND_SKIN), { shine: 0.22 });
    }
  });
}

function buildArm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [0.098, 0.38, 0.062];
  const elbowPt: V3 = [0.176, 0.262, -0.014];
  const wrist: V3 = [0.166, 0.148, 0.112];
  const w = [0.034, 0.036, 0.021, 0.029, 0.016] as const;

  const [a, b, c] = [on(s, shoulder), on(s, elbowPt), on(s, wrist)];
  const bend = inside(a, b, c);
  k.part(s > 0 ? "armL" : "armR", a, () => {
    k.add(sweep(smooth(muscle(a, b, w[0], w[1], w[2], bend, 0.42), 11), { sides: 18, ends: [w[0] * 0.6, w[2] * 0.55] }), dead);
    k.part(s > 0 ? "foreL" : "foreR", b, () => {
      k.add(sweep(smooth(muscle(b, c, w[2] * 0.98, w[3], w[4], plus([0, 0, 0], [bend, -1]), 0.3), 11), { sides: 18, ends: [w[2] * 0.4, "open"] }), dead);
      buildClawHand(k, s, c, b);
    });
  });
}

function buildLeg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [0.052, 0.2, -0.08];
  const knee: V3 = [0.1, 0.138, 0.022];
  const hock: V3 = [0.092, 0.072, -0.092];
  const ankle: V3 = [0.094, 0.03, -0.062];
  const w = [0.042, 0.047, 0.024, 0.028, 0.015] as const;

  const [a, b, d] = [on(s, hip), on(s, knee), on(s, ankle)];
  const bend = inside(a, b, on(s, hock));
  k.part(s > 0 ? "legL" : "legR", a, () => {
    const thighRings = smooth(muscle(a, b, w[0], w[1], w[2], plus([0, 0, 0], [bend, -1])).map((r) => ({ ...r, w: r.w * 0.92, h: r.w * 1.06 })), 11);
    k.add(sweep(thighRings, { sides: 18, ends: [w[0] * 0.5, w[2] * 0.5] }), dead);
    k.part(s > 0 ? "shinL" : "shinR", b, () => {
      const c = on(s, hock);
      const shinRings = smooth([...muscle(b, c, w[2] * 0.98, w[3], w[4] * 1.1, bend, 0.32).slice(0, 3), { at: c, w: w[4] * 1.12 }, { at: d, w: w[4] }], 12);
      k.add(sweep(shinRings, { sides: 18, ends: [w[2] * 0.4, "open"] }), dead);
      buildPaw(k, s, d);
    });
  });
}

function buildGhoul(k: Kit, banner: number): void {
  k.part("chest", [0, 0.215, -0.075], () => {
    const trunk: { at: V3; w: number; h: number }[] = [
      { at: [0, 0.185, -0.088], w: 0.062, h: 0.054 },
      { at: [0, 0.24, -0.086], w: 0.054, h: 0.05 },
      { at: [0, 0.305, -0.056], w: 0.072, h: 0.068 },
      { at: [0, 0.362, 0.004], w: 0.098, h: 0.079 },
      { at: [0, 0.398, 0.066], w: 0.09, h: 0.07 },
      { at: [0, 0.418, 0.128], w: 0.04, h: 0.044 },
    ];
    k.soft((_x, y) => (y - 0.2) / 0.06, () => {
      const body = sweep(smooth(trunk, 24), { sides: 28, ends: [0.02, "open"] });
      const bp = body.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < bp.count; i++) {
        let [x, y, z] = [bp.getX(i), bp.getY(i), bp.getZ(i)];
        // Sculpted protruding shoulder blades (scapulae) cleanly integrated into the upper back.
        const scap = Math.exp(-((Math.abs(x) - 0.056) ** 2) / 0.0005) * Math.exp(-((y - 0.422) ** 2) / 0.0009) * (z < 0.04 && z > -0.05 ? 1 : 0);
        if (y > 0.38) y += scap * 0.016;
        // Sunken abdominal hollow below the ribcage.
        if (y > 0.22 && y < 0.31 && z > -0.05 && Math.abs(x) < 0.05) {
          z -= 0.008 * Math.sin(((y - 0.22) / 0.09) * Math.PI);
        }
        bp.setXYZ(i, x, y, z);
      }
      body.computeVertexNormals();
      k.add(body, (_x, _y, _z, n) => {
        const up = n.y - n.z * 0.6;
        return up > 0 ? tone(SKIN, DARK, up * 1.5 - 0.2) : tone(SKIN, PALE, -up);
      });
    });

    // Protruding gaunt clavicles (collarbones) & sternum ridge.
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.012, 0.376, 0.11], w: 0.006, h: 0.005 },
        { at: [s * 0.054, 0.388, 0.09], w: 0.0055, h: 0.005 },
        { at: [s * 0.092, 0.386, 0.064], w: 0.007, h: 0.006 },
      ], 7), { sides: 7, ends: [0.002, 0.003] }), tone(SKIN, BONE, 0.45));
    });

    // Five pairs of sculpted gaunt protruding ribs tucked cleanly into the flesh at both ends.
    both((s) => {
      for (const [y, z, w] of [
        [0.268, -0.054, 0.066],
        [0.292, -0.032, 0.074],
        [0.316, -0.01, 0.084],
        [0.34, 0.014, 0.092],
        [0.364, 0.04, 0.096],
      ] as const) {
        k.add(sweep(smooth([
          { at: [s * w * 0.6, y + 0.044, z - 0.036], w: 0.005, h: 0.0045 },
          { at: [s * (w + 0.0025), y, z], w: 0.009, h: 0.0075 },
          { at: [s * w * 0.44, y - 0.03, z + 0.04], w: 0.0045, h: 0.004 },
        ], 9), { sides: 8, ends: ["open", "open"] }), (_x, _py, pz) => tone(DARK, BONE, Math.min(1, (pz - z + 0.04) * 14)));
      }
    });

    // Eight sculpted dorsal vertebrae bursting along the hunched spine.
    for (const [y, z, t, h] of [
      [0.242, -0.136, -1.45, 0.04],
      [0.278, -0.134, -1.3, 0.048],
      [0.314, -0.123, -1.12, 0.054],
      [0.35, -0.101, -0.95, 0.054],
      [0.386, -0.071, -0.78, 0.056],
      [0.418, -0.033, -0.6, 0.052],
      [0.445, 0.01, -0.4, 0.046],
      [0.464, 0.054, -0.22, 0.04],
    ] as const) {
      k.group({ y, z, rx: t }, () => {
        k.add(sweep(smooth([
          { at: [0, -h * 0.4, 0], w: 0.015, h: 0.018 },
          { at: [0, 0, -0.003], w: 0.011, h: 0.013 },
          { at: [0, h * 0.55, -0.008], w: 0.0025, h: 0.003 },
        ], 6), { sides: 8, ends: ["open", 0.002] }), (_x, py) => tone(DARK, BONE, Math.min(1, (py + h * 0.2) / (h * 0.7))));
      });
    }

    buildHead(k);
    both((s) => buildArm(k, s));
  });

  both((s) => buildLeg(k, s));

  // Wrapped ragged burial cloth around the hips with braided cord and pleated torn flaps in bright banner colour.
  k.add(sweep(smooth([
    { at: [0, 0.196, -0.085], w: 0.074, h: 0.065 },
    { at: [0, 0.214, -0.089], w: 0.07, h: 0.062 },
    { at: [0, 0.232, -0.092], w: 0.064, h: 0.058 },
  ], 8), { sides: 20, ends: ["open", "open"] }), (_x, y) => (y > 0.222 ? shade(banner, 0.65) : shade(banner, 0.88)));

  k.add(sweep(Array.from({ length: 21 }, (_, i): Ring => {
    const a = (i / 20) * Math.PI * 2;
    return { at: [Math.cos(a) * 0.067, 0.224 + Math.sin(a * 6) * 0.0015, -0.09 + Math.sin(a) * 0.06], w: 0.0045 };
  }), { sides: 6, ends: ["open", "open"] }), 0x6f5a44);

  const flap = (z: number, out: number, long: number): void => {
    const cols = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    const row = (t: number, rag: number): V3[] =>
      cols.map((a, i) => {
        const pleat = Math.sin(a * Math.PI * 3) * 0.005 * t;
        return [
          a * (0.056 + t * 0.014),
          0.22 - t * long - (i % 2 ? 0 : rag),
          z + out * (t * 0.5 + 0.1) - Math.abs(a) * out * 0.5 + pleat,
        ];
      });
    k.add(sheet([row(1, 0.034), row(0.75, 0.01), row(0.5, 0.002), row(0.25, 0), row(0, 0)], 0), (_x, y) => {
      const fray = Math.max(0, 0.14 - y) * 3.5;
      return tone(banner, shade(banner, 0.7), Math.min(0.55, fray));
    }, { thin: 0.2 });
  };
  flap(-0.028, 0.05, 0.11);
  flap(-0.142, -0.05, 0.12);
}

export const ghouls: Finished = {
  ...finished("ghouls")!,
  build: buildGhoul,
};
