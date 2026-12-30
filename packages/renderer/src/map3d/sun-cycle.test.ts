import { describe, expect, it } from "vitest";
import { CYCLE_TURNS, PLANE_DAY_TURNS, sunStateAt } from "./sun-cycle";

describe("sun-cycle", () => {
  it("gives Solarius 18 day turns and 6 night turns in a 24-turn cycle", () => {
    expect(PLANE_DAY_TURNS.solarius).toBe(18);
    for (let t = 1; t <= 18; t++) expect(sunStateAt("solarius", t).isDay).toBe(true);
    for (let t = 19; t <= 24; t++) expect(sunStateAt("solarius", t).isDay).toBe(false);
    expect(sunStateAt("solarius", 25)).toEqual(sunStateAt("solarius", 1));
  });

  it("gives Lunarius 6 day turns and 18 night turns in a 24-turn cycle", () => {
    expect(PLANE_DAY_TURNS.lunarius).toBe(6);
    for (let t = 1; t <= 6; t++) expect(sunStateAt("lunarius", t).isDay).toBe(true);
    for (let t = 7; t <= 24; t++) expect(sunStateAt("lunarius", t).isDay).toBe(false);
    expect(sunStateAt("lunarius", 25)).toEqual(sunStateAt("lunarius", 1));
  });

  it("moves the sun slowly from east to west and peaks around midday", () => {
    const xs = Array.from({ length: 18 }, (_, i) => sunStateAt("solarius", i + 1).position[0]);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);

    const morning = sunStateAt("solarius", 1);
    const noon = sunStateAt("solarius", 9);
    const evening = sunStateAt("solarius", 18);
    expect(noon.position[1]).toBeGreaterThan(morning.position[1]);
    expect(noon.position[1]).toBeGreaterThan(evening.position[1]);
    expect(noon.sunPower).toBeGreaterThan(evening.sunPower);
  });

  it("keeps nighttime readable and directional light within shadow camera bounds", () => {
    for (const plane of ["solarius", "lunarius"] as const) {
      for (let t = 1; t <= CYCLE_TURNS; t++) {
        const s = sunStateAt(plane, t);
        expect(s.ambient).toBeGreaterThanOrEqual(0.65);
        expect(s.sunPower).toBeGreaterThanOrEqual(0.65);
        const dist = Math.hypot(s.position[0], s.position[1], s.position[2]);
        expect(dist).toBeLessThan(40);
        expect(s.position[1]).toBeGreaterThan(10);
      }
    }
  });
});
