// Richer shapes for finished models: bodies and limbs swept along a line, surfaces, and outlines with an edge.
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Shape, Vector2, Vector3 } from "three";

export type V3 = readonly [number, number, number];

/** A cross-section of a sweep: its middle and its half width (sideways) and half height. */
export interface Ring {
  at: V3;
  w: number;
  h?: number;
}

function indexed(points: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export interface SweepOptions {
  sides?: number;
  /** How far the closed ends bulge out; 0 is flat, "open" leaves the end open. */
  ends?: readonly [number | "open", number | "open"];
  /** 2 is an ellipse; more is boxier. */
  square?: number;
  /** What "sideways" is; the x axis unless the sweep runs along it. */
  side?: V3;
  /** Turns the corners of the cross-section, in radians. */
  turn?: number;
}

/** `rings` as a soft curve through `n` cross-sections: give it to `sweep` where a tentacle, a neck or a tail must not have a kink. */
export function smooth(rings: readonly Ring[], n: number): Ring[] {
  const at = (i: number): Ring => rings[Math.min(rings.length - 1, Math.max(0, i))]!;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (rings.length - 1);
    const j = Math.min(rings.length - 2, Math.floor(t));
    const f = t - j;
    const [a, b, c, d] = [at(j - 1), at(j), at(j + 1), at(j + 2)];
    const mid = (of: (r: Ring) => number): number => {
      const [p, q, r, s] = [of(a), of(b), of(c), of(d)];
      return 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f * f * f);
    };
    return { at: [mid((r) => r.at[0]), mid((r) => r.at[1]), mid((r) => r.at[2])], w: Math.max(0.001, mid((r) => r.w)), h: Math.max(0.001, mid((r) => r.h ?? r.w)) };
  });
}

/** A smooth body through `rings`: a limb, a trunk, a neck, a blade. */
export function sweep(rings: readonly Ring[], { sides = 8, ends = [0, 0], square = 2, side = [1, 0, 0], turn = 0 }: SweepOptions = {}): BufferGeometry {
  const points: number[] = [];
  const index: number[] = [];
  const at = rings.map((r) => new Vector3(...r.at));
  const along = at.map((p, i) => new Vector3().subVectors(at[Math.min(at.length - 1, i + 1)]!, at[Math.max(0, i - 1)]!).normalize());
  rings.forEach(({ w, h = w }, j) => {
    const t = along[j]!;
    const s = new Vector3(...side).addScaledVector(t, -t.dot(new Vector3(...side))).normalize();
    const u = new Vector3().crossVectors(t, s);
    for (let i = 0; i < sides; i++) {
      const a = turn + (i / sides) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const k = square === 2 ? 1 : (Math.abs(c) ** square + Math.abs(d) ** square) ** (-1 / square);
      const p = at[j]!.clone().addScaledVector(s, c * w * k).addScaledVector(u, d * h * k);
      points.push(p.x, p.y, p.z);
    }
    if (j === 0) return;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(j - 1) * sides + i, (j - 1) * sides + ((i + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  });
  ends.forEach((bulge, e) => {
    if (bulge === "open") return;
    const j = e === 0 ? 0 : rings.length - 1;
    const p = at[j]!.clone().addScaledVector(along[j]!, e === 0 ? -bulge : bulge);
    // A flat end gets its own corners, so its edge stays sharp.
    let first = j * sides;
    if (bulge === 0) {
      const copy = points.slice(first * 3, (first + sides) * 3);
      first = points.length / 3;
      points.push(...copy);
    }
    const middle = points.length / 3;
    points.push(p.x, p.y, p.z);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [first + i, first + ((i + 1) % sides)];
      if (e === 0) index.push(b, a, middle);
      else index.push(a, b, middle);
    }
  });
  return indexed(points, index);
}

/** A round shape about the y axis from (radius, height) pairs, bottom first. */
export const lathe = (profile: readonly (readonly [number, number])[], sides = 10, options: Omit<SweepOptions, "sides"> = {}): BufferGeometry =>
  sweep(profile.map(([r, y]) => ({ at: [0, y, 0], w: r })), { sides, ...options });

/** A thin surface through rows of points, seen from both sides: cloth, wing skin, hair. With `thick` 0 only its front is made. */
export function sheet(rows: readonly (readonly V3[])[], thick = 0.003): BufferGeometry {
  const cols = rows[0]!.length;
  const points = rows.flat(2) as number[];
  const index: number[] = [];
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < cols; i++) {
      const [a, b, c, d] = [(j - 1) * cols + i - 1, (j - 1) * cols + i, j * cols + i - 1, j * cols + i];
      index.push(a, b, c, b, d, c);
    }
  const front = indexed(points, index);
  if (thick === 0) return front;
  // The back is the same surface a little behind, facing the other way.
  const n = front.getAttribute("normal");
  const count = points.length / 3;
  const back = points.map((v, i) => v - n.array[i]! * thick);
  const whole = indexed([...points, ...back], [...index, ...index.map((_, i) => index[i - (i % 3) + (2 - (i % 3))]! + count)]);
  front.dispose();
  return whole;
}

/** A flat outline (x, y; counter-clockwise) with thickness along z and a cut edge: an axe head, a plate. */
export function plate(outline: readonly (readonly [number, number])[], thick: number, bevel = 0): BufferGeometry {
  const g = new ExtrudeGeometry(new Shape(outline.map(([x, y]) => new Vector2(x, y))), { depth: Math.max(1e-4, thick - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1, curveSegments: 1 });
  return g.translate(0, 0, -(thick - bevel * 2) / 2);
}

/** A curved plate over an outline that is seen from its middle, bulging towards +z by `bulge`: a shield, a shoulder piece. */
export function dome(outline: readonly (readonly [number, number])[], bulge: number, thick: number, rings = 2): BufferGeometry {
  const n = outline.length;
  const far = Math.max(...outline.map(([x, y]) => Math.hypot(x, y)));
  const points: number[] = [];
  const index: number[] = [];
  const height = (x: number, y: number): number => bulge * (1 - ((x * x + y * y) / (far * far)));
  for (const back of [0, 1]) {
    const start = points.length / 3;
    points.push(0, 0, bulge - back * thick);
    for (let r = 1; r <= (back ? 1 : rings); r++) for (const [x, y] of outline) {
      const k = r / (back ? 1 : rings);
      points.push(x * k, y * k, height(x * k, y * k) - back * thick);
    }
    const last = start + 1 + ((back ? 1 : rings) - 1) * n;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const tri = (a: number, b: number, c: number): void => void (back ? index.push(a, c, b) : index.push(a, b, c));
      tri(start, start + 1 + i, start + 1 + j);
      for (let r = 1; r < (back ? 1 : rings); r++) {
        const [a, b] = [start + 1 + (r - 1) * n, start + 1 + r * n];
        tri(a + i, b + i, b + j);
        tri(a + i, b + j, a + j);
      }
      if (!back) continue;
      // The rim, with its own corners.
      const front = 1 + (rings - 1) * n;
      const k = points.length / 3;
      for (const p of [front + i, front + j, last + i, last + j]) points.push(points[p * 3]!, points[p * 3 + 1]!, points[p * 3 + 2]!);
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  return indexed(points, index);
}

/** Points round an ellipse, counter-clockwise. */
export const oval = (w: number, h: number, sides: number): [number, number][] => Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * Math.PI * 2) * w, Math.sin((i / sides) * Math.PI * 2) * h]);

/** Where the middle joint of a two-part limb is, so that the limb runs from `a` to `b` and bends towards `hint`. */
export function elbow(a: V3, b: V3, upper: number, lower: number, hint: V3): { mid: V3; end: V3 } {
  const from = new Vector3(...a);
  const way = new Vector3(...b).sub(from);
  const d = Math.min(way.length(), (upper + lower) * 0.999);
  way.normalize();
  const out = new Vector3(...hint).addScaledVector(way, -way.dot(new Vector3(...hint))).normalize();
  const k = (upper * upper - lower * lower + d * d) / (2 * d);
  const mid = from.clone().addScaledVector(way, k).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - k * k)));
  const end = from.addScaledVector(way, d);
  return { mid: [mid.x, mid.y, mid.z], end: [end.x, end.y, end.z] };
}
