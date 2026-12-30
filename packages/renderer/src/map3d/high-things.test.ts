// High-detail models of everything but units (docs/art/high-detail.md). THING=name looks at one file only.
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type ModelGeometry, triangles } from "./kit";

interface Thing { limit: number; low(banner: number): ModelGeometry; high(banner: number): ModelGeometry }
const names = process.env.THING ? [process.env.THING] : readdirSync(new URL("./high/", import.meta.url)).map((f) => f.replace(/\.ts$/, "")).filter((f) => /^(race|set|horse|city|site|lode|tree|field|shot)-/.test(f));
const box = (m: ModelGeometry): { min: number[]; max: number[] } => {
  m.lit.computeBoundingBox();
  const { min, max } = m.lit.boundingBox!;
  return { min: min.toArray(), max: max.toArray() };
};
const joints = (m: ModelGeometry): string => JSON.stringify(m.rig?.joints.map((j) => [j.name, j.parent, j.pivot.map((v) => Math.round(v * 1000))]));

describe("high-detail things", () => {
  it.each(names)("%s can take the place of its ordinary model", async (name) => {
    const { limit, low, high } = (await import(`./high/${name}.ts`)) as Thing;
    const [a, b] = [low(0x3a6fd8), high(0x3a6fd8)];
    expect(triangles(b)).toBeLessThanOrEqual(limit);
    expect(triangles(b)).toBeGreaterThan(triangles(a) * 1.3);
    expect(joints(b)).toBe(joints(a));
    expect(b.rig?.gait.walk).toBe(a.rig?.gait.walk);
    expect(b.lit.getAttribute("color").itemSize).toBe(a.lit.getAttribute("color").itemSize);
    const [p, q] = [box(a), box(b)];
    const give = Math.max(0.03, 0.08 * Math.max(...p.max.map((v, i) => v - p.min[i]!)));
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(p.min[i]! - q.min[i]!), `${name} min ${i}`).toBeLessThan(give);
      expect(Math.abs(p.max[i]! - q.max[i]!), `${name} max ${i}`).toBeLessThan(give);
    }
    for (const geometry of [b.lit, b.glow]) for (const v of geometry?.getAttribute("position").array ?? []) if (!Number.isFinite(v)) throw new Error(`${name}: not a number`);
    const dyed = (build: Thing["low"]): boolean => { const [x, y] = [build(0x3a6fd8), build(0xc23b3b)].map((m) => [...m.lit.getAttribute("color").array, ...(m.glow?.getAttribute("color").array ?? [])]); return x!.some((v, i) => v !== y![i]); };
    expect(dyed(high), `${name} wears the owner's colour as the ordinary one does`).toBe(dyed(low));
  });
});
