// Dragons that bend (docs/ui-visual-guide.md §2). The game's dragons have few joints, enough for a figure on the map; seen from
// close by their necks and tails are stiff. Here the same geometry gets more of them: chains along neck and tail, a chest that
// moves against the hips, and wing tips that give way to the air. Works with both sets of models; pure, so the tests can bend it.
import { Euler, Quaternion, Vector3 } from "three";
import type { ModelGeometry } from "../map3d/kit";
import type { Joint, PartName, Turn } from "../map3d/rig";
import type { V3 } from "../map3d/shapes";

/** The joints of each chain, from the body outwards. The first names are those of the common motions. */
export const NECK_CHAIN = ["neck", "x1", "x2", "x3"] as const satisfies readonly PartName[];
export const TAIL_CHAIN = ["tail", "tailEnd", "x4", "x5", "x6", "x7"] as const satisfies readonly PartName[];
/** What hangs on the wrist of each wing: the outer half of its fingers, then their ends. */
export const WING_CHAINS = { L: ["x8", "x9"], R: ["x10", "x11"] } as const satisfies Record<string, readonly PartName[]>;

/** The middle line of neck and tail, as (height, depth) from the body outwards. */
export interface Build {
  neck: readonly (readonly [y: number, z: number])[];
  tail: readonly (readonly [y: number, z: number])[];
}
export const GREAT_BUILD: Build = {
  neck: [[0.71, 0.195], [0.775, 0.24], [0.85, 0.262], [0.92, 0.268], [0.985, 0.28], [1.035, 0.315]],
  tail: [[0.47, -0.17], [0.415, -0.27], [0.345, -0.37], [0.285, -0.475], [0.25, -0.585], [0.245, -0.695], [0.275, -0.795], [0.33, -0.875]],
};
export const SKY_BUILD: Build = {
  neck: [[0.64, 0.22], [0.71, 0.3], [0.81, 0.34], [0.915, 0.325], [1.0, 0.335], [1.05, 0.385]],
  tail: [[0.505, -0.22], [0.49, -0.34], [0.42, -0.47], [0.335, -0.6], [0.29, -0.75], [0.32, -0.9], [0.42, -1.02], [0.52, -1.1]],
};

const ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** A line that tells how far along it a point is, 0 to 1, and where it is at such a place. */
function measure(line: Build["neck"]): { along(y: number, z: number): number; at(t: number): V3 } {
  const steps = line.slice(1).map(([y, z], i) => Math.hypot(y - line[i]![0], z - line[i]![1]));
  const whole = steps.reduce((a, b) => a + b, 0);
  return {
    along: (y, z) => {
      let [best, out, gone] = [Infinity, 0, 0];
      steps.forEach((long, i) => {
        const [[y0, z0], [y1, z1]] = [line[i]!, line[i + 1]!];
        const f = Math.min(1, Math.max(0, ((y - y0) * (y1 - y0) + (z - z0) * (z1 - z0)) / (long * long)));
        const d = Math.hypot(y - y0 - (y1 - y0) * f, z - z0 - (z1 - z0) * f);
        if (d < best) [best, out] = [d, gone + long * f];
        gone += long;
      });
      return out / whole;
    },
    at: (t) => {
      let left = t * whole;
      let i = 0;
      while (i < steps.length - 1 && left > steps[i]!) left -= steps[i++]!;
      const f = left / steps[i]!;
      return [0, line[i]![0] + (line[i + 1]![0] - line[i]![0]) * f, line[i]![1] + (line[i + 1]![1] - line[i]![1]) * f];
    },
  };
}

/** Where the chest starts to move against the hips, and where it moves fully (depth). */
const WAIST = [-0.16, 0.1] as const;

/** Gives `model` the chains above: new joints, and for each corner the two of them it follows. Changes the model it gets. */
export function supple(model: ModelGeometry, build: Build): ModelGeometry {
  const old = model.rig!.joints;
  const was = (name: PartName): number => old.findIndex((j) => j.name === name);
  const joints: Joint[] = [];
  const index = new Map<PartName, number>();
  const put = (name: PartName, parent: PartName, pivot: V3): void => {
    index.set(name, joints.length);
    joints.push({ name, parent: index.get(parent) ?? 0, pivot });
  };
  put("body", "body", [0, 0, 0]);
  put("chest", "body", [0, 0.55, (WAIST[0] + WAIST[1]) / 2]);
  const [neck, tail] = [measure(build.neck), measure(build.tail)];
  NECK_CHAIN.forEach((name, i) => put(name, i ? NECK_CHAIN[i - 1]! : "chest", neck.at((i + 0.5) / NECK_CHAIN.length)));
  TAIL_CHAIN.forEach((name, i) => put(name, i ? TAIL_CHAIN[i - 1]! : "body", tail.at((i + 0.5) / TAIL_CHAIN.length)));
  // Everything that belonged to the tail, whatever its joints were called.
  const tailOld = new Set<number>([was("tail")]);
  old.forEach((j, i) => { if (tailOld.has(j.parent)) tailOld.add(i); });
  const front = (name: PartName): boolean => /^(wing[LR]|leg[LR])$/.test(name);
  old.forEach((j, i) => {
    if (i === 0 || j.name === "neck" || tailOld.has(i)) return;
    const on = old[j.parent]!.name;
    put(j.name, on === "neck" ? NECK_CHAIN.at(-1)! : j.parent === 0 && front(j.name) ? "chest" : on, j.pivot);
  });

  // How far the wings reach over their wrists.
  const reach = { L: 0, R: 0 };
  const tips = { L: was("tipL"), R: was("tipR") };
  const lit = model.lit;
  for (let i = 0; i < lit.getAttribute("position").count; i++)
    for (const s of ["L", "R"] as const) if (lit.getAttribute("aRig").getX(i) === tips[s]) reach[s] = Math.max(reach[s], Math.abs(lit.getAttribute("position").getX(i)));
  const from = (s: "L" | "R"): number => Math.abs(old[tips[s]]!.pivot[0]) + 0.05;
  for (const s of ["L", "R"] as const)
    WING_CHAINS[s].forEach((name, i, all) => {
      const [, y, z] = old[tips[s]]!.pivot;
      const x = from(s) + ((reach[s] - from(s)) * (i + 0.5)) / all.length;
      put(name, i ? all[i - 1]! : `tip${s}`, [s === "L" ? x : -x, y - 0.03, z - 0.1]);
    });

  for (const g of [model.lit, model.glow]) {
    if (!g) continue;
    const [position, rig] = [g.getAttribute("position"), g.getAttribute("aRig")];
    /** Place `t` (0 to 1) on a chain that hangs on `root`. */
    const chain = (i: number, names: readonly PartName[], root: PartName, t: number): void => {
      const u = Math.min(names.length - 1e-6, Math.max(0, t * names.length));
      const j = Math.floor(u);
      rig.setXYZ(i, index.get(names[j]!)!, index.get(j ? names[j - 1]! : root)!, ease(u - j));
    };
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const [part, on, w] = [rig.getX(i), rig.getY(i), rig.getZ(i)];
      const name = old[part]!.name;
      if (part === 0) rig.setXYZ(i, index.get("chest")!, 0, ease((z - WAIST[0]) / (WAIST[1] - WAIST[0])));
      else if (name === "neck") chain(i, NECK_CHAIN, "chest", neck.along(y, z));
      else if (tailOld.has(part)) chain(i, TAIL_CHAIN, "body", tail.along(y, z));
      else {
        const s = name === "tipL" ? "L" : name === "tipR" ? "R" : undefined;
        // The skin between hand and flank keeps to the hand; what is beyond the wrist bends on.
        if (s && w > 0.999 && Math.abs(x) > from(s)) chain(i, WING_CHAINS[s], name, (Math.abs(x) - from(s)) / (reach[s] - from(s)));
        else rig.setXYZ(i, index.get(name)!, on === 0 && front(name) ? index.get("chest")! : index.get(old[on]!.name)!, w);
      }
    }
  }
  textureDragon(model);
  return { ...model, rig: { ...model.rig!, joints } };
}

/** Adds scale/ridge mottling and leathery wing grain to a start-screen dragon in its rest pose. */
function textureDragon(model: ModelGeometry): void {
  const { lit } = model;
  const [position, color, rig] = [lit.getAttribute("position"), lit.getAttribute("color"), lit.getAttribute("aRig")];
  if (!color) return;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const wing = Math.abs(x) > 0.24;
    // Overlapping diamond scale pattern on body/neck/tail; ribbed membrane grain across wings.
    const scales = wing
      ? Math.sin(x * 26 + Math.sin(z * 14) * 0.9) * 0.5 + Math.sin(z * 34 + x * 12) * 0.5
      : Math.sin(z * 42 + Math.sin(y * 36 + x * 24) * 1.1) * Math.cos(y * 38 - Math.abs(x) * 26);
    const patch = Math.sin(x * 9.5 + z * 7.3) * Math.cos(y * 11.2 - z * 6.1);
    const shade = 1 + scales * (wing ? 0.08 : 0.12) + patch * 0.07;
    color.setXYZ(i, Math.min(1, color.getX(i) * shade), Math.min(1, color.getY(i) * shade), Math.min(1, color.getZ(i) * shade));
    const shine = rig.getW(i);
    rig.setW(i, Math.min(1, Math.max(0, shine + (wing ? 0.06 : 0.12) + scales * 0.09)));
  }
}

const [turn, axis, angles] = [new Quaternion(), new Vector3(), new Euler()];
/** A turn by `angle` about any axis, as the pose of a part. */
export function about(x: number, y: number, z: number, angle: number): Turn {
  angles.setFromQuaternion(turn.setFromAxisAngle(axis.set(x, y, z).normalize(), angle), "YXZ");
  return { rx: angles.x, ry: angles.y, rz: angles.z };
}
