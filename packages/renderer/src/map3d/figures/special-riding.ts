// What the mounted special troops share (docs/art/models-3d.md, D): motions of rider and beast together, spears and tack.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, poseOf, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { both, DARK_LEATHER, GOLD, LEATHER, type Measures, pennon, STEEL } from "./soldier";

const HALF = Math.PI / 2;
const RIDE: Gait = { walk: "ride", strike: "lance", shoot: "bow" };
const FLY: Gait = { walk: "fly", strike: "bite", shoot: "bow" };

/** The rider levels the spear and leans into the thrust. `level` is how far the point comes down, `body` what the beast tips. */
export function spearDown(p: number, level: number, body = 0): Pose {
  const arm = curve(p, [[0, 0], [0.34, 0.5], [0.55, -0.35], [0.72, -0.3], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.3, -0.05], [0.55, 0.24], [0.72, 0.2], [1, 0]]);
  const down = curve(p, [[0, 0], [0.34, level * 0.97], [0.72, level], [1, 0]]);
  return { rider: { rx: lean }, armR: { rx: arm }, weapon: { rx: down - arm - lean - body, z: curve(p, [[0, 0], [0.34, -0.03], [0.55, 0.06], [1, 0]]) } };
}

/** A mounted archer in a melee: the horse goes up and strikes with its hooves. */
export function hooves(p: number): Pose {
  const up = curve(p, [[0, 0], [0.36, 1], [0.58, -0.12], [0.7, -0.08], [1, 0]]);
  const kick = curve(p, [[0, 0], [0.32, 0.3], [0.5, 1], [0.66, 0], [1, 0]]);
  return {
    body: { rx: -up * 0.55, y: Math.max(0, up) * 0.075 },
    rider: { rx: up * 0.38 },
    neck: { rx: up * 0.25 },
    legL: { rx: -up * 0.5 - kick * 0.5 },
    legR: { rx: -up * 0.8 - kick * 0.1 },
    shinL: { rx: up * 1.2 - kick * 0.9 },
    shinR: { rx: up * 1.3 },
    legBL: { rx: up * 0.5 },
    legBR: { rx: up * 0.5 },
    tail: { rx: up * 0.4 },
  };
}

/** A horse on wings: the wings beat and the legs gallop on the air. */
export function airGallop(at: number, cells: number, offset: number): Pose {
  const wings = poseOf(FLY, { walk: { at, cells } }, offset);
  const { legL, legR, shinL, shinR, legBL, legBR, shinBL, shinBR, tail } = poseOf(RIDE, { walk: { at, cells } }, offset);
  return { ...wings, legL: legL!, legR: legR!, shinL: shinL!, shinR: shinR!, legBL: legBL!, legBR: legBR!, shinBL: shinBL!, shinBR: shinBR!, tail: tail! };
}

const wings = (up: number): Pose => ({ wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 } });
export const airHooves = (p: number): Pose => add(hooves(p), wings(curve(p, [[0, 0], [0.34, 0.35], [0.58, -0.6], [1, 0]])));
/** A shot from the air: the wings hold still while the string is drawn, then beat. */
export const airShot = (p: number): Pose => add(poseOf(FLY, { shoot: p }), wings(-Math.sin(p * TAU) * envelope(p, 1, 0.3) * 0.22));

/** A beast on the wing falls on its foe, beak or jaws and claws first, and the rider thrusts. */
export function swoop(p: number): Pose {
  const bite = poseOf(FLY, { strike: p });
  const claws = curve(p, [[0, 0], [0.34, 0.25], [0.55, -0.75], [0.68, -0.65], [1, 0]]);
  return add({ ...bite, legL: { rx: claws }, legR: { rx: claws * 0.8 }, legBL: { rx: claws * 0.5 }, legBR: { rx: claws * 0.4 } }, spearDown(p, 1.75, bite.body?.rx));
}

/** Places a rider's things on the horse's neck: `horse` lets only its head be dressed, and a soft part of no weight follows the neck. */
export function onNeck(k: Kit, build: () => void): void {
  k.soft(() => 0, () => k.group({ rx: -0.72 }, () => k.group({ y: -0.655, z: -0.29 }, build)));
}

/** A plain saddle with a high front and back, its seat at height `y`. */
export function saddle(k: Kit, y: number, z: number, hide = LEATHER, w = 1): void {
  k.add(sweep([{ at: [0, y + 0.012, z - 0.08], w: 0.064 * w, h: 0.024 }, { at: [0, y - 0.004, z - 0.01], w: 0.068 * w, h: 0.02 }, { at: [0, y + 0.014, z + 0.06], w: 0.05 * w, h: 0.024 }], { sides: 6, ends: [0.012, 0.012] }), hide);
}

/** A cloth over a back: `half` wide and `high` over its lower edge at the sides (`y`), hanging down by `drop`. */
export function blanket(k: Kit, { y, z, half, high, drop, long, colour, trim, points = false }: { y: number; z: number; half: number; high: number; drop: number; long: number; colour: number; trim: number; points?: boolean }): void {
  const across = [1, 0.93, 0.74, 0.37, 0, -0.37, -0.74, -0.93, -1];
  const rows = [-1, -0.5, 0, 0.5, 1].map((e, i) =>
    across.map((a, c): V3 => {
      const t = Math.abs(a);
      const cut = points && (c < 2 || c > 6) && i % 2 === 0 ? 0.03 : 0;
      if (t > 0.74) return [Math.sign(a) * half * 1.02, y - ((t - 0.74) / 0.26) * drop + cut, z + (e * long) / 2];
      const turn = (a / 0.74) * HALF;
      return [Math.sin(turn) * half, y + Math.cos(turn) * high, z + (e * long) / 2];
    }),
  );
  k.add(sheet(rows, 0), (_x, py) => (py < y - drop + 0.034 ? trim : colour), { crisp: true });
}

/** A rider's spear with a leaf blade and the owner's pennon; held in the middle. */
export function riderSpear(k: Kit, m: Measures, { wood, long = 0.5, flag, blade = 1 }: { wood: number; long?: number; flag: number; blade?: number }): void {
  k.group({ rx: 0.12, rz: 0.06 }, () => {
    k.add(sweep([{ at: [0, -0.22 / m.unit, 0], w: 0.0145 }, { at: [0, long, 0], w: 0.0115 }], { sides: 6, ends: [0, "open"] }), wood);
    k.add(lathe([[0.019, long - 0.02], [0.016, long + 0.012]], 6, { ends: ["open", "open"] }), DARK_LEATHER);
    k.add(sweep([{ at: [0, long, 0], w: 0.013 * blade, h: 0.01 }, { at: [0, long + 0.045 * blade, 0], w: 0.038 * blade, h: 0.013 }, { at: [0, long + 0.15 * blade, 0], w: 0.003, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), STEEL, { facet: true, shine: 0.9 });
    pennon(k, long - 0.03, 0.23, 0.115, flag);
  });
}

/** Three toes with hooked claws before a heel, standing at height `y`. */
export function talons(k: Kit, [x, y, z]: V3, s: number, colour: number, claw: number, size: number, ry = 0): void {
  k.group({ x, y, z, s: size, ry }, () => {
    for (const a of [-0.55, 0, 0.55]) {
      const [sx, cz] = [Math.sin(a + s * 0.1), Math.cos(a)];
      k.add(sweep([{ at: [0, 0.03, 0], w: 0.018 }, { at: [sx * 0.05, 0.022, cz * 0.05], w: 0.016 }, { at: [sx * 0.085, 0.01, cz * 0.085], w: 0.012 }], { sides: 5, ends: ["open", 0.004] }), colour);
      k.add(shape.cone(0.0115, 0.045, 4), claw, { x: sx * 0.1, y: 0.006, z: cz * 0.1, rx: HALF + 0.55, ry: a, shine: 0.3 });
    }
    k.add(sweep([{ at: [0, 0.028, 0], w: 0.014 }, { at: [0, 0.01, -0.045], w: 0.01 }, { at: [0, -0.004, -0.062], w: 0.002 }], { sides: 4, ends: ["open", "open"] }), claw);
  });
}

/** Reins from the bit to the rider's left hand would swing free; a strap with studs round the chest shows the harness instead. */
export function chestStrap(k: Kit, { y, z, w, h, colour, stud = GOLD }: { y: number; z: number; w: number; h: number; colour: number; stud?: number }): void {
  const turns = [-1.6, -0.8, 0, 0.8, 1.6];
  const at = (a: number, dy: number): V3 => [Math.sin(a) * w, y + dy + Math.abs(a) * 0.02, z + Math.cos(a) * h];
  k.add(sheet([-0.014, 0.014].map((dy) => turns.map((a) => at(a, dy))), 0), colour);
  k.add(shape.rock(0.018), stud, { y, z: z + h + 0.004, s: [1, 1, 0.6], shine: 0.7 });
  both((s) => k.add(shape.gem(0.014), stud, { x: at(0.8, 0)[0] * s * 1.03, y: at(0.8, 0)[1], z: at(0.8, 0)[2] + 0.004, shine: 0.7 }));
}
