// What the finished models of the battlefield share (docs/art/models-3d.md, H): a kit with reflections and baked shade but no
// joints, uneven stones, clumps of leaves, and small helpers. Pure and deterministic, like all models.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { Kit, type ModelGeometry, type Paint } from "../map3d/kit";
import type { V3 } from "../map3d/shapes";

/** Builds a model that never moves by itself: shine and baked shade as on the figures, no joints. */
export function scenic(build: (k: Kit) => void): ModelGeometry {
  const k = new Kit({ walk: "march", strike: "slash" });
  build(k);
  const { lit, glow } = k.build();
  return glow ? { lit, glow } : { lit, glow: undefined };
}

/** A number from 0 to 1 that is always the same for the same place in a model. */
export function chance(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A darker or lighter shade of a colour. */
export function tone(c: number, f: number): number {
  const part = (s: number): number => Math.min(255, Math.max(0, Math.round(((c >> s) & 255) * f))) << s;
  return part(16) | part(8) | part(0);
}

/** The colour between two. */
export function between(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
}

export interface Lump {
  at: V3;
  r: number;
  /** Its size along each axis. */
  s?: V3;
  detail?: number;
}

/** Uneven round lumps grown together, with flat faces; what lies inside another lump is left out. A rock, or leaves. */
export function lumps(all: readonly Lump[], rough = 0.16, seed = 1): BufferGeometry {
  const out: number[] = [];
  const corner = (l: Lump, p: Vector3, i: number): Vector3 => {
    // The same corner of two faces must move the same way.
    const [x, y, z] = [p.x, p.y, p.z].map((v) => Math.round(v * 50)) as [number, number, number];
    const k = l.r * (1 + (chance(x + y * 7 + seed * 13, z + i * 5) - 0.5) * 2 * rough);
    const [sx, sy, sz] = l.s ?? [1, 1, 1];
    return new Vector3(l.at[0] + p.x * k * sx, l.at[1] + p.y * k * sy, l.at[2] + p.z * k * sz);
  };
  const inside = (p: Vector3, l: Lump): boolean => {
    const [sx, sy, sz] = l.s ?? [1, 1, 1];
    return Math.hypot((p.x - l.at[0]) / sx, (p.y - l.at[1]) / sy, (p.z - l.at[2]) / sz) < l.r * (1 - rough);
  };
  all.forEach((l, i) => {
    const g = new IcosahedronGeometry(1, l.detail ?? 1);
    const position = g.getAttribute("position");
    for (let t = 0; t < position.count; t += 3) {
      const tri = [0, 1, 2].map((c) => corner(l, new Vector3().fromBufferAttribute(position, t + c), i)) as [Vector3, Vector3, Vector3];
      if (tri.every((p) => p.y < 0.001) || all.some((other) => other !== l && tri.every((p) => inside(p, other)))) continue;
      for (const p of tri) out.push(p.x, Math.max(0, p.y), p.z);
    }
    g.dispose();
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out), 3));
  g.computeVertexNormals();
  return g;
}

/** Lighter faces above, darker ones below, and no two quite alike. */
export const facets = (low: number, high: number, from: number, to: number): Paint => (x, y, z, n) => tone(between(low, high, (y - from) / (to - from) + (n.y - 0.3) * 0.35), 0.93 + chance(Math.round((n.x + n.y * 3) * 40), Math.round(n.z * 40)) * 0.14);

/** `paint` under a cover on everything that faces up: snow, sand or moss. */
export const topped = (paint: Paint, cover: number, from = 0.45): Paint => (x, y, z, n) => (n.y > from ? cover : typeof paint === "number" ? paint : paint(x, y, z, n));
