// The moving parts of finished models: their names, their joints, and the table of poses the shaders read. One
// row of the table is one figure, so a stack stays one instanced model while each of its figures moves on its own.
import { elbow, type V3 } from "./shapes";
import { DataTexture, Euler, FloatType, type IUniform, Matrix4, NearestFilter, Quaternion, RGBAFormat, Vector3 } from "three";

/** `L` is the figure's own left (+x, as it faces +z). A four-legged body has `legL`/`legR` in front and `legBL`/`legBR` behind. */
export const PARTS = [
  "body", "rider", "chest", "neck", "head", "jaw",
  "armL", "armR", "foreL", "foreR", "weapon", "string", "arrow",
  "legL", "legR", "shinL", "shinR", "legBL", "legBR", "shinBL", "shinBR",
  "wingL", "wingR", "tipL", "tipR", "tail", "tailEnd", "wheel", "arm",
  // The back axle, the light of a staff, and a draught animal before a wagon.
  "wheelB", "spark", "ox", "oxHead", "oxLegL", "oxLegR", "oxLegBL", "oxLegBR",
  // For what no other name fits (tentacles, more legs, heads, wheels or wings); only a model's own motions move them.
  "x1", "x2", "x3", "x4", "x5", "x6", "x7", "x8", "x9", "x10", "x11", "x12", "x13", "x14", "x15", "x16",
] as const;
export type PartName = (typeof PARTS)[number];

export interface Joint {
  name: PartName;
  /** The index of the part it hangs on; the body (index 0) hangs on itself. */
  parent: number;
  /** The point it turns about, in the standing model. */
  pivot: readonly [number, number, number];
}

/** A standing leg from the side: height and depth of its joints. */
export interface Leg {
  name: "legL" | "legR";
  hip: readonly [y: number, z: number];
  knee: readonly [y: number, z: number];
  ankle: readonly [y: number, z: number];
}

/** Which motions a model has; `motion.ts` holds them. */
export interface Gait {
  /** `hover` is a person with wings: upright, legs trailing. */
  walk: "march" | "ride" | "fly" | "haul" | "hover";
  strike: "thrust" | "slash" | "chop" | "lance" | "bite" | "sweep";
  /** How far a thrust tips the weapon forward: a quarter turn for a shaft held upright (the default), less for a blade that leans already. */
  level?: number;
  /** Its shots are drawn and loosed, or cast from a staff; without it a shot leaves at once. */
  shoot?: "bow" | "cast";
  /** What it does before the blow of its own attack, where the battlefield shows a breath or a throw (`strikeShotOf`). */
  before?: "breathe" | "throw";
  /** The parts its breath comes from: the tip of each. The jaw if left out. */
  mouths?: readonly PartName[];
  /** How far the legs swing against a free step: less in a long robe. */
  stride?: number;
  /** Both hands hold one weapon, noted by the kit (`Kit.grip`): the arms keep quieter in a walk. */
  twoHands?: boolean;
  /** Where its legs stand, noted by the kit (`Kit.stand`): a walk swings them evenly from there and keeps the soles on the ground. */
  legs?: readonly Leg[];
  /** Motions of this model alone, each in place of the common one. `shoot` and `before` count only if the gait has one too. */
  own?: OwnMotions;
}

/**
 * Each starts and ends in the standing pose and makes no jump. `p` runs from 0 to 1; a shot leaves at `LOOSE`, a blow lands
 * at about 0.55, a breath or a throw before the blow leaves at `RELEASE`. `offset` (0 to 1) is the figure's place in the stack, to keep step loosely; `walk` counts cells.
 */
export interface OwnMotions {
  walk?(at: number, cells: number, offset: number): Pose;
  strike?(p: number): Pose;
  shoot?(p: number): Pose;
  before?(p: number): Pose;
  hit?(p: number): Pose;
  idle?(p: number): Pose;
  /**
   * Of a model that is `whole` (`figures/finished.ts`): how the part goes that is figure number `figure` (from 0; the last one
   * is lost first). `p` = 0 is standing, 0.5 limp, 1 gone; it stays so. Without it the model stays as it is.
   */
  fall?(figure: number, p: number): Pose;
}

export interface Rig {
  joints: readonly Joint[];
  gait: Gait;
  /** Where the left hand holds the weapon in the standing model, for a weapon in both hands. */
  grip?: readonly [number, number, number];
}

/** How far a part is from its place: turns about the model's axes through its pivot, a push, and a size. */
export interface Turn {
  rx?: number;
  ry?: number;
  rz?: number;
  x?: number;
  y?: number;
  z?: number;
  s?: number;
}
export type Pose = Partial<Record<PartName, Turn>>;

/** The matrix of every joint of `rig` in `pose`; each part carries the parts that hang on it. */
export function poseMatrices(rig: Rig, pose: Pose): Matrix4[] {
  const out: Matrix4[] = [];
  rig.joints.forEach((joint, i) => {
    const t = pose[joint.name];
    const m = new Matrix4();
    if (t) {
      const s = Math.max(1e-4, t.s ?? 1);
      const [x, y, z] = joint.pivot;
      m.compose(new Vector3(x + (t.x ?? 0), y + (t.y ?? 0), z + (t.z ?? 0)), new Quaternion().setFromEuler(new Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, "YXZ")), new Vector3(s, s, s)).multiply(new Matrix4().makeTranslation(-x, -y, -z));
    }
    // Joints are listed after the one they hang on.
    out.push(i === 0 ? m : m.premultiply(out[joint.parent]!));
  });
  if (rig.grip) holdOn(rig, rig.grip, out);
  return out;
}

/** Turns the left arm so that its hand stays where it holds the weapon, however the right arm swings it. */
function holdOn(rig: Rig, grip: V3, out: Matrix4[]): void {
  const [arm, fore, weapon] = (["armL", "foreL", "weapon"] as const).map((name) => rig.joints.findIndex((j) => j.name === name)) as [number, number, number];
  if (arm < 0 || fore < 0 || weapon < 0) return;
  const [s0, e0, h0] = [rig.joints[arm]!.pivot, rig.joints[fore]!.pivot, grip].map((p) => new Vector3(...p)) as [Vector3, Vector3, Vector3];
  const carried = out[rig.joints[arm]!.parent]!;
  const shoulder = s0.clone().applyMatrix4(carried);
  const hand = h0.clone().applyMatrix4(out[weapon]!);
  const [upper, lower] = [e0.clone().sub(s0), h0.clone().sub(e0)];
  // Out of its reach the hand slides along the shaft, towards the other hand.
  const other = new Vector3(...rig.joints[weapon]!.pivot).applyMatrix4(out[weapon]!);
  const reach = (upper.length() + lower.length()) * 0.995;
  const from = hand.clone().sub(shoulder);
  const way = other.sub(hand);
  if (from.length() > reach && way.lengthSq() > 1e-9) {
    // Where the shaft comes within reach, or its nearest point.
    const [a, b, c] = [way.lengthSq(), from.dot(way), from.lengthSq() - reach * reach];
    hand.addScaledVector(way, Math.min(0.8, Math.max(0, (-b - Math.sqrt(Math.max(0, b * b - a * c))) / a)));
  }
  // The elbow keeps to the side it bends to at rest; the direction of the upper arm alone would turn over as the arm goes straight.
  const line = h0.clone().sub(s0).normalize();
  const side = upper.clone().addScaledVector(line, -upper.dot(line));
  const { mid, end } = elbow(shoulder.toArray(), hand.toArray(), upper.length(), lower.length(), side.transformDirection(carried).toArray());
  // Each half goes from its old line to its new one; both keep the side the elbow bends to.
  const frame = (along: Vector3, side: Vector3): Matrix4 => {
    const x = along.clone().normalize();
    const z = side.clone().normalize();
    return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z);
  };
  const place = (from: Vector3, was: Matrix4, to: Vector3, now: Matrix4): Matrix4 => new Matrix4().makeTranslation(to).multiply(now).multiply(was.invert()).multiply(new Matrix4().makeTranslation(-from.x, -from.y, -from.z));
  const joint = new Vector3(...mid);
  const [newUpper, newLower] = [joint.clone().sub(shoulder), new Vector3(...end).sub(joint)];
  const [was, now] = [new Vector3().crossVectors(upper, lower), new Vector3().crossVectors(newUpper, newLower)];
  if (was.lengthSq() < 1e-12 || now.lengthSq() < 1e-12) return;
  out[arm] = place(s0, frame(upper, was), shoulder, frame(newUpper, now));
  out[fore] = place(e0, frame(lower, was), joint, frame(newLower, now));
}

const WIDTH = PARTS.length * 3;

/** A texture with a row per figure: three texels, the rows of a 3 × 4 matrix, for each of its parts. */
export class PoseTable {
  readonly uniform: IUniform<DataTexture>;
  private readonly free: number[] = [];
  private used = 0;

  constructor(private rows = 256) {
    this.uniform = { value: PoseTable.texture(new Float32Array(WIDTH * rows * 4), rows) };
  }

  private static texture(data: Float32Array<ArrayBuffer>, rows: number): DataTexture {
    const t = new DataTexture(data, WIDTH, rows, RGBAFormat, FloatType, undefined, undefined, undefined, NearestFilter, NearestFilter);
    t.needsUpdate = true;
    return t;
  }

  /** A row for one more figure, standing still. */
  take(rig: Rig): number {
    const row = this.free.pop() ?? this.used++;
    if (row >= this.rows) {
      const old = this.uniform.value;
      const data = new Float32Array(WIDTH * this.rows * 2 * 4);
      data.set(old.image.data as unknown as Float32Array);
      this.rows *= 2;
      this.uniform.value = PoseTable.texture(data, this.rows);
      old.dispose();
    }
    this.write(row, rig, {});
    return row;
  }

  give(row: number): void {
    this.free.push(row);
  }

  write(row: number, rig: Rig, pose: Pose): void {
    const data = this.uniform.value.image.data as unknown as Float32Array;
    poseMatrices(rig, pose).forEach(({ elements: e }, i) => {
      for (let r = 0; r < 3; r++) data.set([e[r]!, e[r + 4]!, e[r + 8]!, e[r + 12]!], (row * WIDTH + i * 3 + r) * 4);
    });
    this.uniform.value.needsUpdate = true;
  }

  dispose(): void {
    this.uniform.value.dispose();
  }
}
