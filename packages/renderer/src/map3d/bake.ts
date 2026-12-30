// Soft shade baked into the vertex colours of a finished model: where parts are close together, light reaches
// less. It is what makes a figure of plain colours look solid. Pure and deterministic: the model is sampled into a grid of
// small cells, and each vertex looks a short way out of the surface for filled ones.
import { type BufferGeometry, Vector3 } from "three";

const CELL = 0.014;
/** How far a vertex looks, in tiles; the shade of a near cell counts more. */
const STEPS = [0.026, 0.044, 0.066, 0.095];
const DARKEST = 0.46;
/** A standing thing is darker near the ground, up to this height, where the earth takes half of the sky away. */
const [FOOT, FOOT_SHADE] = [0.16, 0.86];

/**
 * How much of a colour is left in shade: light that gets into a corner has bounced off its walls and carries their colour,
 * so a bright channel loses less than a dark one and the shade of red cloth is deep red, not grey (after Jimenez et al.,
 * "Practical Realtime Strategies for Accurate Indirect Occlusion", 2016).
 */
export function shaded(albedo: number, light: number): number {
  const [a, b, c] = [2.0404 * albedo - 0.3324, -4.7951 * albedo + 0.6417, 2.7552 * albedo + 0.6903];
  return albedo * Math.min(1, Math.max(light, ((light * a + b) * light + c) * light));
}

/** Directions spread over a sphere. */
const RAYS = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 26) * 2;
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r);
});

export function bakeShade(g: BufferGeometry): void {
  const position = g.getAttribute("position");
  const normal = g.getAttribute("normal");
  const colour = g.getAttribute("color");
  g.computeBoundingBox();
  const { min } = g.boundingBox!;
  const size = g.boundingBox!.getSize(new Vector3());
  const [nx, ny, nz] = [size.x, size.y, size.z].map((s) => Math.ceil(s / CELL) + 1) as [number, number, number];
  const filled = new Uint8Array(nx * ny * nz);
  const cell = (x: number, y: number, z: number): number => {
    const [i, j, k] = [Math.floor((x - min.x) / CELL), Math.floor((y - min.y) / CELL), Math.floor((z - min.z) / CELL)];
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i;
  };
  const [a, b, c, p, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let t = 0; t < position.count; t += 3) {
    a.fromBufferAttribute(position, t);
    b.fromBufferAttribute(position, t + 1);
    c.fromBufferAttribute(position, t + 2);
    const steps = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (CELL * 0.8)));
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps - i; j++) {
        const [u, v] = [i / steps, j / steps];
        const at = cell(a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v);
        if (at >= 0) filled[at] = 1;
      }
  }
  const known = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    const key = [p.x, p.y, p.z, n.x * 0.1, n.y * 0.1, n.z * 0.1].map((v) => Math.round(v * 500)).join();
    let light = known.get(key);
    if (light === undefined) {
      let [shut, all] = [0, 0];
      for (const ray of RAYS) {
        const facing = ray.dot(n);
        if (facing < 0.15) continue;
        all += facing;
        for (let s = 0; s < STEPS.length; s++) {
          const d = STEPS[s]!;
          const at = cell(p.x + ray.x * d + n.x * CELL, p.y + ray.y * d + n.y * CELL, p.z + ray.z * d + n.z * CELL);
          if (at < 0 || filled[at] === 0) continue;
          shut += facing * (1 - s * 0.2);
          break;
        }
      }
      const foot = Math.min(1, Math.max(0, p.y / FOOT));
      light = (1 - (all > 0 ? shut / all : 0) * (1 - DARKEST)) * (FOOT_SHADE + (1 - FOOT_SHADE) * foot * (2 - foot));
      known.set(key, light);
    }
    colour.setXYZ(i, shaded(colour.getX(i), light), shaded(colour.getY(i), light), shaded(colour.getZ(i), light));
  }
}
