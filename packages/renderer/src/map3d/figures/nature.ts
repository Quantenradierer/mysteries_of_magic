// Pieces that the creatures of Nature share (docs/art/models-3d.md, E): rough stone, smooth bodies, scales, wings, and the
// motions of big walkers.
import { BufferAttribute, type BufferGeometry, Vector3 } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Pose, Turn } from "../rig";
import { plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { nearBone } from "./pelt";
import { shade } from "./soldier";

/** A colour between `a` and `b`. */
export const blend = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
export const between = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A number from 0 to 1 that depends on the place alone, so that corners in one place stay together. */
export function grain(x: number, y: number, z: number, seed = 0): number {
  const s = Math.sin(Math.round(x * 800) * 12.9898 + Math.round(y * 800) * 78.233 + Math.round(z * 800) * 37.719 + seed * 4.581) * 43758.5453;
  return s - Math.floor(s);
}

/** Moves every corner a little: hewn or weathered. Add it with `facet`. */
export function rough(g: BufferGeometry, by: number, seed = 0): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, x + (grain(x, y, z, seed) - 0.5) * by, y + (grain(x, y, z, seed + 1) - 0.5) * by, z + (grain(x, y, z, seed + 2) - 0.5) * by);
  }
  g.computeVertexNormals();
  return g;
}

/** A colour that differs a little from face to face. Add it with `crisp`. */
export const mottled = (c: number, by = 0.16, seed = 0): Paint => (x, y, z) => shade(c, 1 + (grain(x, y, z, seed) - 0.5) * by);

/** A rough boulder. */
export function boulder(k: Kit, at: V3, size: number | V3, colour: number, seed = 0, detail = 1, turn = 0): void {
  k.add(rough(shape.rock(1, detail), 0.3, seed), mottled(colour, 0.18, seed), { x: at[0], y: at[1], z: at[2], s: size, ry: turn, facet: true, crisp: true });
}

/** A block with cut edges. */
export const block = (w: number, h: number, d: number, bevel = 0.008): BufferGeometry => plate([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, bevel);

export { smooth };

/** Rows of pointed scales round a body, from the head backwards: each row laps over the next. `rings` runs head to tail. */
export function scales(k: Kit, rings: readonly Ring[], { rows, sides = 12, tip = 0.03, stand = 1.07, colour, shine = 0.4, turn = 0 }: { rows: number; sides?: number; tip?: number; stand?: number; colour: (row: number) => Paint; shine?: number; turn?: number }): void {
  const line = smooth(rings, rows + 1);
  for (let i = 0; i < rows; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const way = new Vector3(...b.at).sub(new Vector3(...a.at)).normalize();
    const g = sweep([{ ...a, w: a.w * 0.99, h: a.h! * 0.99 }, { at: b.at, w: b.w * stand, h: b.h! * stand }], { sides, ends: ["open", "open"], turn: turn + (i % 2 ? Math.PI / sides : 0) });
    const p = g.getAttribute("position") as BufferAttribute;
    for (let c = sides; c < sides * 2; c++) {
      const by = (c % 2 ? 1 : -0.35) * tip;
      p.setXYZ(c, p.getX(c) + way.x * by, p.getY(c) + way.y * by, p.getZ(c) + way.z * by);
    }
    g.computeVertexNormals();
    k.add(g, colour(i), { shine });
  }
}

export interface WingLook {
  /** Places on the left wing; the right one is its mirror. `foot` is where the skin meets the body. */
  root: V3;
  elbow: V3;
  wrist: V3;
  tips: readonly V3[];
  foot: V3;
  bone: number;
  skin: number;
  edge: number;
  thick?: number;
}
/** A dragon's wing: an arm, fingers and skin between them, its hem cut in arcs. */
export function skinWing(k: Kit, s: 1 | -1, w: WingLook): void {
  const flip = ([x, y, z]: V3): V3 => [s * x, y, z];
  const [root, elbow, wrist, foot] = [w.root, w.elbow, w.wrist, w.foot].map(flip) as [V3, V3, V3, V3];
  const tips = w.tips.map(flip);
  const thick = w.thick ?? 0.02;
  const order = (rows: V3[][]): V3[][] => (s < 0 ? rows.map((r) => [...r].reverse()) : rows);
  const far = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  // Dark beside the bones, paler towards the hem.
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], far * 0.16);
  const paint: Paint = (x, y, z) => blend(blend(w.skin, w.edge, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / far - 0.25) * 1.2), w.bone, near(x, y, z) * 0.8);
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: root, w: thick * 1.7 }, { at: between(root, elbow, 0.45), w: thick * 1.5 }, { at: elbow, w: thick * 0.95 }, { at: between(elbow, wrist, 0.35), w: thick * 1.15 }, { at: wrist, w: thick * 0.85 }], { sides: 6, ends: ["open", 0.006], side: [0, 0, 1] }), w.bone);
    const last = tips[tips.length - 1]!;
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // The skin between arm and body follows the last finger on one side and the arm on the other, so that no gap opens when the wing bends.
      const top = [wrist, between(wrist, elbow, 0.5), elbow, between(elbow, root, 0.5), root];
      const hem = [last, between(last, foot, 0.25), between(last, foot, 0.5), between(last, foot, 0.75), foot];
      const rows = [0, 0.5, 1].map((t) => top.map((p, i) => between(p, hem[i]!, t * [1, 0.88, 0.8, 0.86, 1][i]!)));
      const share = rows.flatMap((row, j) => row.map((p, i) => ({ p, by: i === 0 ? 1 : (1 - i / 4) * (j / 2) })));
      const reach = (x: number, y: number, z: number, p: V3): number => Math.hypot(x - p[0], y - p[1], z - p[2]);
      k.soft((x, y, z) => share.reduce((a, b) => (reach(x, y, z, b.p) < reach(x, y, z, a.p) ? b : a)).by, () => k.add(sheet(order(rows), 0.004), paint));
      for (let i = 1; i < tips.length; i++) {
        const [a, b] = [tips[i - 1]!, tips[i]!];
        const hem = [0, 0.25, 0.5, 0.75, 1].map((u) => between(wrist, between(a, b, u), 1 - 0.24 * Math.sin(u * Math.PI)));
        k.add(sheet(order([0, 0.5, 1].map((t) => hem.map((p) => between(wrist, p, t))).map((r, j) => (j === 0 ? hem.map((p) => between(wrist, p, 0.02)) : r))), 0.004), paint);
      }
      for (const tip of tips) k.add(sweep([{ at: wrist, w: thick * 0.7 }, { at: between(wrist, tip, 0.5), w: thick * 0.5 }, { at: tip, w: 0.003 }], { sides: 4, ends: ["open", 0.008], side: [0, 0, 1] }), w.bone);
      k.add(shape.cone(thick * 0.75, 0.055, 4), 0xf0e4c4, { x: wrist[0], y: wrist[1] + 0.028, z: wrist[2] + 0.006 });
    });
  });
}

// ---- Motions ----

/** Turns the whole body by `rx` about a place other than the ground under it: the hips when it rears. */
export const about = (rx: number, y: number, z: number): Turn => ({ rx, y: y - (y * Math.cos(rx) - z * Math.sin(rx)), z: z - (y * Math.sin(rx) + z * Math.cos(rx)) });

/** The walk of a heavy four-legged beast: one foot after the other, the head nodding. `rate` is strides for each cell. */
export const prowl = ({ rate = 1.2, swing = 0.42, fold = 0.7, roll = 0.04, bob = 0.012 } = {}) => (at: number, cells: number, offset: number): Pose => {
  const a = (at * rate + offset * 0.3) * TAU;
  const k = envelope(at, cells, 0.25);
  const leg = (phase: number): Turn => ({ rx: -Math.sin(a + phase * TAU) * swing * k });
  const shin = (phase: number, by: number): Turn => ({ rx: Math.max(0, Math.cos(a + phase * TAU)) * fold * by * k });
  return {
    body: { y: Math.abs(Math.sin(a * 2)) * -bob * k, rz: Math.sin(a) * roll * k, ry: Math.cos(a) * roll * k },
    legBL: leg(0), shinBL: shin(0, 1), legL: leg(0.75), shinL: shin(0.75, 1.1),
    legBR: leg(0.5), shinBR: shin(0.5, 1), legR: leg(0.25), shinR: shin(0.25, 1.1),
    neck: { rx: (0.06 + Math.sin(a * 2) * 0.05) * k, ry: -Math.sin(a) * roll * 1.6 * k },
    head: { rx: Math.sin(a * 2 - 0.6) * 0.05 * k },
    tail: { ry: Math.sin(a) * 0.22 * k },
  };
};

/** The heavy step of a giant: the body leans over the foot that stands. */
export const stomp = ({ rate = 0.95, swing = 0.5, roll = 0.07, arms = 0.3 } = {}) => (at: number, cells: number, offset: number): Pose => {
  const a = (at * rate + offset * 0.3) * TAU;
  const k = envelope(at, cells, 0.3);
  const s = Math.sin(a) * k;
  const c = Math.cos(a) * k;
  return {
    body: { y: Math.abs(c) * 0.02, x: -c * 0.025, rx: 0.06 * k, rz: c * roll },
    legL: { rx: -s * swing, rz: -c * roll }, legR: { rx: s * swing, rz: -c * roll },
    shinL: { rx: Math.max(0, c) * 0.75 }, shinR: { rx: Math.max(0, -c) * 0.75 },
    chest: { ry: s * 0.14, rz: -c * roll * 0.8 },
    armL: { rx: s * arms }, armR: { rx: -s * arms * 0.5 },
    head: { ry: -s * 0.1 },
  };
};

/** A blow with both arms from above. `up` and `down` are how far the right arm turns back and forward. */
export const smash = (up: number, down: number, left = 1) => (p: number): Pose => {
  const swing = (by: number, to: number): number => curve(p, [[0, 0], [0.36, by], [0.56, to], [0.7, to], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.36, -0.14], [0.56, 0.3], [0.7, 0.28], [1, 0]]);
  return {
    body: { rx: lean, y: curve(p, [[0, 0], [0.36, 0.02], [0.56, -0.02], [1, 0]]) },
    chest: { rx: lean * 0.7, ry: curve(p, [[0, 0], [0.36, -0.25], [0.56, 0.2], [0.7, 0.2], [1, 0]]) },
    head: { rx: -lean * 0.8 },
    armR: { rx: swing(up, down) }, armL: { rx: swing(-2.3, -0.7) * left },
    foreL: { rx: swing(-0.5, -0.1) * left },
    legL: { rx: -lean * 1.7 }, legR: { rx: -lean * 0.4 }, shinL: { rx: Math.max(0, lean) * 0.7 },
  };
};

/** Throws the stone it holds (the part `weapon`), then takes up another from the ground. `arm` moves the arm over the time. */
export const hurl = (arm: { back: number; loose: number; low: number }) => (p: number): Pose => {
  const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.22], [LOOSE + 0.04, 0.24], [0.56, 0.2], [0.72, 0.3], [0.78, 0.3], [1, 0]]);
  const turn = curve(p, [[0, 0], [LOOSE * 0.75, -0.5], [LOOSE + 0.04, 0.45], [0.56, 0.4], [0.74, 0], [1, 0]]);
  return {
    body: { rx: lean, y: curve(p, [[0, 0], [0.56, 0], [0.75, -0.03], [1, 0]]) },
    chest: { ry: turn, rx: curve(p, [[0, 0], [0.56, 0], [0.75, 0.28], [1, 0]]) },
    head: { ry: -turn * 0.8, rx: -Math.max(0, lean) * 0.7 },
    armR: { rx: curve(p, [[0, 0], [LOOSE * 0.75, arm.back], [LOOSE + 0.02, arm.loose], [0.54, arm.loose], [0.74, arm.low], [0.79, arm.low], [1, 0]]) },
    armL: { rx: curve(p, [[0, 0], [LOOSE * 0.75, -1], [LOOSE + 0.04, 0.4], [0.75, -0.3], [1, 0]]) },
    // The stone flies as a shot of its own; the next one comes up out of the earth.
    weapon: { s: p <= LOOSE ? 1 : curve(p, [[LOOSE, 0], [0.7, 0], [0.8, 1]]) },
    legL: { rx: -lean * 1.5 }, legR: { rx: -lean * 0.5 }, shinL: { rx: Math.max(0, lean) * 0.7 }, shinR: { rx: Math.max(0, lean) * 0.5 },
  };
};

/** Struck: a big body gives way only a little. */
export const shaken = (p: number): Pose => {
  const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
  return { body: { rx: -k * 0.09, z: -k * 0.02 }, chest: { rx: -k * 0.12, ry: k * 0.12 }, head: { rx: k * 0.16 }, armL: { rx: -k * 0.3 } };
};
