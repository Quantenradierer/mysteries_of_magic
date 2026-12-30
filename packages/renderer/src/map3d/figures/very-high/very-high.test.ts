import { describe, expect, it } from "vitest";
import { finished } from "..";
import type { Finished } from "../finished";
import { HIGH } from "../high";
import { Kit, type ModelGeometry, triangles } from "../../kit";
import { groupOf, VERY_HIGH_LIMIT } from "./limits";

const BLUE = 0x3a6fd8;
/** With UNIT=name only that unit's own file is loaded, so that nobody waits for the others. */
const only = process.env.UNIT;
const camel = (name: string): string => name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());
const VERY_HIGH: Readonly<Record<string, Finished>> = only ? { [only]: ((await import(`./${only}.ts`)) as Record<string, Finished>)[camel(only)]! } : (await import("./index")).VERY_HIGH;
const built = Object.keys(VERY_HIGH);

function build(made: Finished, banner = BLUE): ModelGeometry {
  const k = new Kit(made.gait, made.ghost);
  made.build(k, banner);
  return k.build();
}
const box = (m: ModelGeometry): { min: number[]; max: number[] } => {
  m.lit.computeBoundingBox();
  const { min, max } = m.lit.boundingBox!;
  return { min: min.toArray(), max: max.toArray() };
};
const vertices = (m: ModelGeometry): number => (m.lit.getAttribute("position")?.count ?? 0) + (m.glow?.getAttribute("position")?.count ?? 0);

describe("very-high-detail models", () => {
  it("defines the very-high limit at 8x high", () => {
    expect(VERY_HIGH_LIMIT.troop).toBe(96000);
    expect(VERY_HIGH_LIMIT.four).toBe(128000);
    expect(VERY_HIGH_LIMIT.pair).toBe(160000);
    expect(VERY_HIGH_LIMIT.single).toBe(192000);
  });

  if (built.length > 0) {
    it.each(built)("%s has ~8x vertices and can replace its high-detail model", (name) => {
      const baseMade = HIGH[name] ?? finished(name)!;
      const [base, vh] = [build(baseMade), build(VERY_HIGH[name]!)];
      expect(triangles(vh)).toBeLessThanOrEqual(VERY_HIGH_LIMIT[groupOf(name)]);
      expect(vertices(vh)).toBeGreaterThanOrEqual(vertices(base) * 6);
      const joints = (m: ModelGeometry): string => JSON.stringify(m.rig!.joints.map((j) => [j.name, j.parent, j.pivot.map((v) => Math.round(v * 1000))]));
      expect(joints(vh)).toBe(joints(base));
      expect(VERY_HIGH[name]!.gait).toEqual(baseMade.gait);
      expect(VERY_HIGH[name]!.ghost).toEqual(baseMade.ghost);
      expect(vh.lit.getAttribute("color").itemSize).toBe(base.lit.getAttribute("color").itemSize);
      const [p, q] = [box(base), box(vh)];
      const give = Math.max(0.05, 0.06 * Math.max(...p.max.map((v, i) => v - p.min[i]!)));
      for (let i = 0; i < 3; i++) {
        expect(Math.abs(p.min[i]! - q.min[i]!), `${name} min ${i}`).toBeLessThan(give);
        expect(Math.abs(p.max[i]! - q.max[i]!), `${name} max ${i}`).toBeLessThan(give);
      }
      for (const geometry of [vh.lit, vh.glow]) for (const v of geometry?.getAttribute("position").array ?? []) if (!Number.isFinite(v)) throw new Error(`${name}: not a number`);
      if (baseMade.plain) return;
      const other = build(VERY_HIGH[name]!, 0xc23b3b).lit.getAttribute("color").array;
      expect(vh.lit.getAttribute("color").array.some((v, i) => v !== other[i]), `${name} wears the owner's colour`).toBe(true);
    });
  }
});
