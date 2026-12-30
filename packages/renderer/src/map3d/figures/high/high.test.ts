import { describe, expect, it } from "vitest";
import { finished } from "..";
import type { Finished } from "../finished";
import { Kit, type ModelGeometry, triangles } from "../../kit";
import { groupOf, HIGH_LIMIT } from "./limits";

const BLUE = 0x3a6fd8;
/** With UNIT=name only that unit's own file is loaded, so that nobody waits for the others. */
const only = process.env.UNIT;
const camel = (name: string): string => name.replace(/-(.)/g, (_, c: string) => c.toUpperCase());
const HIGH: Readonly<Record<string, Finished>> = only ? { [only]: ((await import(`./${only}.ts`)) as Record<string, Finished>)[camel(only)]! } : (await import("./index")).HIGH;
/** The rest still show the ordinary model. */
const built = Object.keys(HIGH).filter((name) => only || HIGH[name] !== finished(name));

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

describe("high-detail models", () => {
  it.each(built)("%s can take the place of its ordinary model", (name) => {
    const [a, b] = [build(finished(name)!), build(HIGH[name]!)];
    expect(triangles(b)).toBeLessThanOrEqual(HIGH_LIMIT[groupOf(name)]);
    expect(triangles(b)).toBeGreaterThan(triangles(a) * 2);
    // The same joints in the same places, so that every motion fits both.
    const joints = (m: ModelGeometry): string => JSON.stringify(m.rig!.joints.map((j) => [j.name, j.parent, j.pivot.map((v) => Math.round(v * 1000))]));
    expect(joints(b)).toBe(joints(a));
    expect(HIGH[name]!.gait).toEqual(finished(name)!.gait);
    expect(HIGH[name]!.ghost).toEqual(finished(name)!.ghost);
    expect(b.lit.getAttribute("color").itemSize).toBe(a.lit.getAttribute("color").itemSize);
    // About the same outline: nobody sees a unit grow or shrink when the models change.
    const [p, q] = [box(a), box(b)];
    const give = Math.max(0.05, 0.06 * Math.max(...p.max.map((v, i) => v - p.min[i]!)));
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(p.min[i]! - q.min[i]!), `${name} min ${i}`).toBeLessThan(give);
      expect(Math.abs(p.max[i]! - q.max[i]!), `${name} max ${i}`).toBeLessThan(give);
    }
    for (const geometry of [b.lit, b.glow]) for (const v of geometry?.getAttribute("position").array ?? []) if (!Number.isFinite(v)) throw new Error(`${name}: not a number`);
    if (finished(name)!.plain) return;
    const other = build(HIGH[name]!, 0xc23b3b).lit.getAttribute("color").array;
    expect(b.lit.getAttribute("color").array.some((v, i) => v !== other[i]), `${name} wears the owner's colour`).toBe(true);
  });
});
