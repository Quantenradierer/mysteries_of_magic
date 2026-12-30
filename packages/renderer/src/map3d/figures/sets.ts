// Equipment sets (docs/art/models-3d.md, B). Each is made on a human's measures and fitted to any race through `Fit`: use the
// measures of the body, never fixed places. Weapons and shields are drawn round the hand that holds them.
import { type Kit, shape } from "../kit";
import { dome, lathe, oval, plate, sheet, sweep, type V3 } from "../shapes";
import { both, cap, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, MAIL, pauldron, pennon, shade, STEEL, WOOD } from "./soldier";

const HALF = Math.PI / 2;
/** Runs `build` in the space of a human head: its middle at 0, half width 0.07. */
export const onHead = (k: Kit, { m }: Fit, build: () => void): void => void k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, build);

/** A leaf-shaped spear head on a socket, its foot at `y`. */
export function spearHead(k: Kit, y: number, s = 1): void {
  k.group({ y, s }, () => {
    k.add(sweep([{ at: [0, 0.018, 0], w: 0.012, h: 0.01 }, { at: [0, 0.052, 0], w: 0.036, h: 0.012 }, { at: [0, 0.15, 0], w: 0.003, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), STEEL, { facet: true, shine: 0.9 });
    k.add(lathe([[0.017, 0], [0.014, 0.026]], 6, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.6 });
  });
}

/** A strap from the right shoulder to the left hip, lying on the trunk all the way. */
export function baldric(k: Kit, { m }: Fit, colour: number): void {
  const { chest, waist, shoulder, lean = 0 } = m;
  const band = (dy: number): V3[] => [
    [-chest.w * 0.74, shoulder.y + 0.02 + dy, 0],
    ...([-0.6, -0.3, 0, 0.3, 0.6, 0.86] as const).map((x, i): V3 => {
      const y = shoulder.y - 0.006 + ((waist.y + 0.006 - shoulder.y) * (i + 0.4)) / 5.4;
      const t = Math.min(1, (y - waist.y) / (chest.y - waist.y));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      return [x * w * 1.05, y + dy, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.12 + 0.002 + lean * (t - 1)];
    }),
  ];
  k.add(sheet([band(0.0125), band(-0.0125)], 0), colour);
}

/**
 * Straps a shield to the left forearm, `along` it from the hand (0) to the elbow (1): `build` draws it round its middle,
 * facing +z, its hollow back at 0. `out` turns it further to the figure's left.
 */
export function strapped(k: Kit, f: Fit, along: number, out: number, build: () => void): void {
  const [x, y, z] = f.foreL;
  const thick = (0.03 * f.m.arm) / f.m.unit;
  // It lies on the side of the arm that looks away from the body.
  const ry = Math.atan2(-z, x);
  const at = (t: number, off: number): { x: number; y: number; z: number; ry: number } => ({ x: x * t + Math.sin(ry) * off, y: y * t, z: z * t + Math.cos(ry) * off, ry });
  const long = Math.hypot(x, z) || 1;
  for (const t of [along - 0.24, along + 0.2]) k.group(at(t, 0), () => k.add(sweep([-1, -0.6, 0.6, 1].map((a) => ({ at: [0, a * thick * 1.15, Math.abs(a) === 1 ? thick * 1.2 : -thick * 1.12] as const, w: 0.009, h: 0.003 })), { sides: 4, ends: ["open", "open"] }), DARK_LEATHER, { rz: Math.atan2(y, long) }));
  k.group({ ...at(along, thick * 0.9), ry: ry + out }, build);
}

export const SPEARMEN: EquipmentSet = {
  gait: { walk: "march", strike: "thrust" },
  stance: { twist: -0.28, handR: [-0.34, -0.52, 0.5], handL: [-0.3, -0.5, 0.62], elbowR: [-0.7, -0.4, -0.7], elbowL: [1, -0.4, 0.1], feet: { left: 0.035, right: -0.03 } },
  dress: (banner) => ({ sleeve: shade(banner, 0.86) }),
  covers: "hair",
  head(k, f) {
    // A light kettle hat: a low crown and a broad brim, seen well from above.
    onHead(k, f, () => {
      k.add(lathe([[0.071, 0.016], [0.069, 0.046], [0.048, 0.082]], 10, { ends: ["open", 0.012] }), STEEL, { z: -0.004, shine: 0.75 });
      k.add(lathe([[0.066, 0.006], [0.1, 0.012], [0.099, 0.018], [0.07, 0.034]], 12, { ends: ["open", "open"] }), (_x, y) => (y < 0.01 ? DARK_LEATHER : shade(STEEL, 0.9)), { z: -0.002, shine: 0.7 });
      k.add(sweep([{ at: [0, -0.06, -0.026], w: 0.048, h: 0.034 }, { at: [0, 0.02, -0.014], w: 0.071, h: 0.056 }], { sides: 8, ends: [0.004, "open"] }), 0x7d4e2b);
    });
  },
  chest: (k, f) => baldric(k, f, LEATHER),
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0125 }, { at: [0, 0.54, 0], w: 0.0105 }], { sides: 6 }), WOOD);
    spearHead(k, 0.535, 1.1);
    // The owner's pennon.
    pennon(k, 0.522, 0.21, 0.105, f.banner);
  },
  left(k, f) {
    strapped(k, f, 0.42, -0.15, () => {
      // Quartered in the owner's colour and that of the race's cloth.
      k.add(dome(oval(0.104, 0.104, 12), 0.03, 0.012), (x, y, z) => (z < 0.004 && Math.hypot(x, y) < 0.05 ? LEATHER : x * y < 0 && Math.hypot(x, y) > 0.012 ? CREAM : f.banner), { crisp: true });
      k.add(sweep(oval(0.101, 0.101, 12).concat([[0.101, 0]]).map(([x, y]) => ({ at: [x, y, 0] as const, w: 0.009 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.7 });
      k.add(shape.ball(0.03, 8), STEEL, { z: 0.028, s: [1, 1, 0.75], shine: 0.9 });
    });
  },
};

/** A steel dome with a rim, a nose guard and a comb along the top. */
function nasalHelm(k: Kit, f: Fit, sides: number): void {
  onHead(k, f, () => {
    k.add(lathe([[0.073, 0.012], [0.075, 0.034], [0.062, 0.072], [0.03, 0.098]], sides, { ends: ["open", 0.01] }), STEEL, { z: -0.003, shine: 0.85 });
    k.add(lathe([[0.075, 0.004], [0.082, 0.014], [0.077, 0.027]], sides, { ends: ["open", "open"] }), GOLD, { z: -0.003, shine: 0.75 });
    k.add(shape.box(0.017, 0.062, 0.012), STEEL, { y: -0.008, z: 0.079, rx: 0.06, shine: 0.8 });
    // Mail over the neck and cheeks.
    k.add(sweep([{ at: [0, -0.1, -0.012], w: 0.074, h: 0.062 }, { at: [0, -0.05, -0.022], w: 0.066, h: 0.052 }, { at: [0, 0.012, -0.012], w: 0.073, h: 0.063 }], { sides, ends: ["open", "open"] }), MAIL, { shine: 0.4 });
  });
}

export const SWORDSMEN: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { twist: -0.32, handR: [-0.46, -0.28, 0.6], handL: [-0.36, -0.46, 0.62], elbowR: [-0.8, -0.6, -0.3], elbowL: [1, -0.4, 0.15], feet: { left: 0.045, right: -0.04 } },
  dress: () => ({ sleeve: MAIL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  head: (k, f) => nasalHelm(k, f, 10),
  chest(k, f) {
    const { m } = f;
    // Steel shoulder caps, and a gold lozenge on the coat.
    both((s) => k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008, rz: -s * 0.35 }, () => pauldron(k, 0.049, 0.05, STEEL, GOLD)));
    k.add(plate([[0, -0.03], [0.021, 0], [0, 0.03], [-0.021, 0]], 0.008), GOLD, { y: m.chest.y, z: m.chest.h * 1.05, shine: 0.6 });
  },
  weapon(k) {
    // Held up and a little forward.
    k.group({ rx: 0.3, rz: 0.1 }, () => {
      k.add(sweep([{ at: [0, 0.045, 0], w: 0.0235, h: 0.0085 }, { at: [0, 0.27, 0], w: 0.0195, h: 0.007 }, { at: [0, 0.335, 0], w: 0.002, h: 0.002 }], { sides: 4 }), 0xc6cfd8, { facet: true, shine: 0.95 });
      k.add(shape.box(0.1, 0.018, 0.022), GOLD, { y: 0.04, shine: 0.75 });
      k.add(lathe([[0.011, -0.038], [0.011, 0.034]], 6), DARK_LEATHER);
      k.add(shape.rock(0.018), GOLD, { y: -0.048, shine: 0.75 });
    });
  },
  left(k, f) {
    // A tall pointed shield with a gold border and cross.
    const outline: [number, number][] = [[0, -0.152], [0.05, -0.098], [0.083, -0.03], [0.092, 0.05], [0.092, 0.108], [0.046, 0.116], [0, 0.118], [-0.046, 0.116], [-0.092, 0.108], [-0.092, 0.05], [-0.083, -0.03], [-0.05, -0.098]];
    strapped(k, f, 0.42, -0.1, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.09, y * 1.08]), 0.034, 0.013, 1), GOLD, { shine: 0.65, z: -0.004 });
      k.add(dome(outline.map(([x, y]) => [x * 0.93, y * 0.93]), 0.034, 0.008), f.banner, { z: 0.005 });
      const bar = (a: readonly [number, number], b: readonly [number, number]): void => {
        const at = (x: number, y: number): [number, number, number] => [x, y, 0.0475 - (x * x + y * y) * 1.75];
        const [dx, dy] = a[0] === b[0] ? [0.009, 0] : [0, 0.009];
        const row = (s: number): [number, number, number][] => [0, 0.5, 1].map((t) => at(a[0] + (b[0] - a[0]) * t + dx * s, a[1] + (b[1] - a[1]) * t + dy * s));
        k.add(sheet(a[0] === b[0] ? [row(-1), row(1)] : [row(1), row(-1)]), GOLD, { shine: 0.65 });
      };
      bar([0, 0.105], [0, -0.13]);
      bar([-0.083, 0.03], [0.083, 0.03]);
    });
  },
};

export const BOWMEN: EquipmentSet = {
  gait: { walk: "march", strike: "sweep", shoot: "bow" },
  stance: { twist: -0.5, handR: [0.66, -0.02, 0.66], handL: [-0.3, 0.02, 0.94], elbowR: [-1, 0.05, 0.3], elbowL: [1, -0.7, 0], feet: { left: 0.05, right: -0.045 } },
  dress: (banner) => ({ sleeve: shade(banner, 0.86) }),
  covers: "hair",
  head(k, f) {
    // A pointed hood that lies on the shoulders.
    onHead(k, f, () => {
      const c = shade(f.banner, 0.84);
      // Its rolled edge round the face.
      k.add(sweep([-2.6, -1.9, -1.15, -0.4, 0.4, 1.15, 1.9, 2.6].map((a) => ({ at: [Math.sin(a) * 0.066, 0.008 + Math.cos(a) * 0.066, 0.05 - Math.sin(a) ** 2 * 0.02 + Math.cos(a) * 0.012] as const, w: 0.009 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), shade(f.banner, 1.12));
      k.add(sweep([{ at: [0, -0.06, -0.024], w: 0.074, h: 0.06 }, { at: [0, 0.03, -0.012], w: 0.079, h: 0.074 }, { at: [0, 0.074, -0.01], w: 0.06, h: 0.068 }, { at: [0, 0.106, -0.03], w: 0.032, h: 0.042 }, { at: [0, 0.112, -0.082], w: 0.01, h: 0.012 }], { sides: 10, ends: ["open", 0.01] }), c);
      k.add(sweep([{ at: [0, -0.122, -0.008], w: 0.112, h: 0.088 }, { at: [0, -0.088, -0.018], w: 0.074, h: 0.066 }, { at: [0, -0.02, -0.024], w: 0.0715, h: 0.0575 }], { sides: 10, ends: ["open", "open"] }), (_x, y) => (y < -0.1 ? shade(f.banner, 1.12) : c), { crisp: true });
    });
  },
  chest(k, f) {
    const { m } = f;
    baldric(k, f, LEATHER);
    // The quiver on the back, its feathers over the right shoulder.
    k.group({ x: -m.chest.w * 0.3, y: m.chest.y + 0.01, z: -m.chest.h - 0.03, rz: 0.42, rx: -0.08, s: m.unit }, () => {
      k.add(lathe([[0.026, -0.1], [0.036, 0.07]], 7), LEATHER);
      k.add(lathe([[0.039, 0.056], [0.039, 0.074]], 7, { ends: ["open", 0] }), DARK_LEATHER);
      for (const [x, z, h] of [[-0.016, 0.006, 0.006], [0.014, 0.012, 0], [0.004, -0.014, 0.012]] as const) {
        k.add(shape.box(0.005, 0.05, 0.005), WOOD, { x, y: 0.09 + h, z });
        k.add(plate([[-0.013, -0.026], [0.013, -0.026], [0.013, 0.018], [0, 0.028], [-0.013, 0.018]], 0.006), h > 0.01 ? 0xc8402f : CREAM, { x, y: 0.128 + h, z, ry: 0.5 });
      }
    });
  },
  left(k, f) {
    // The bow stands upright across the shot; the string bends where the hand pulls it.
    const [tip, back, nock] = [0.215, -0.075, -0.118];
    k.group({ rz: 0.14 }, () => {
      const limbAt = (t: number): [number, number, number] => [0, t * tip, 0.012 - 0.09 * t * t + (Math.abs(t) > 0.9 ? 0.012 : 0)];
      k.add(sweep([-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((t) => ({ at: limbAt(t), w: 0.0145 - Math.abs(t) * 0.006, h: 0.0125 - Math.abs(t) * 0.005 })), { sides: 5, ends: [0.012, 0.012] }), WOOD);
      k.add(lathe([[0.018, -0.03], [0.018, 0.03]], 6), DARK_LEATHER, { z: 0.012 });
      k.part("string", [0, 0, nock], () => {
        k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0035 }, { at: [0, s * tip, back], w: 0.0035 }], { sides: 3, ends: ["open", "open"] }), 0xf4eedd)));
        k.part("arrow", [0, 0, nock], () => {
          k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 4 }), CREAM);
          k.add(shape.cone(0.0155, 0.05, 4), STEEL, { y: 0.004, z: 0.112, rx: HALF, shine: 0.8 });
          k.add(shape.box(0.03, 0.005, 0.04), 0xc8402f, { z: nock + 0.03 }).add(shape.box(0.005, 0.03, 0.04), 0xc8402f, { z: nock + 0.03 });
        });
      });
    });
  },
};

export const CAVALRY: EquipmentSet = {
  gait: { walk: "ride", strike: "lance" },
  stance: { handR: [-0.42, -0.62, 0.3], handL: [-0.22, -0.62, 0.66], elbowR: [-0.7, -0.3, -0.7], elbowL: [1, -0.3, -0.5], feet: { left: 0, right: 0 } },
  dress: () => ({ sleeve: MAIL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,
  head: (k, f) => nasalHelm(k, f, 8),
  chest(k, f) {
    const { m } = f;
    both((s) => k.add(cap(0.048, 0.044, 6), STEEL, { x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.008, rz: -s * 0.35, shine: 0.85 }));
  },
  weapon(k, f) {
    k.group({ rx: 0.1 }, () => {
      k.add(sweep([{ at: [0, -0.2, 0], w: 0.0145 }, { at: [0, 0.52, 0], w: 0.0095 }], { sides: 6, ends: ["open", "open"] }), WOOD);
      k.add(lathe([[0.036, 0.028], [0.013, 0.07]], 7, { ends: [0, "open"] }), DARK_STEEL, { shine: 0.7 });
      spearHead(k, 0.512);
      pennon(k, 0.5, 0.23, 0.115, f.banner, 1);
    });
  },
};
