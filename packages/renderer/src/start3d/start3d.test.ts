import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { stormDrake } from "../map3d/figures/storm-drake";
import { triangles } from "../map3d/kit";
import type { Gait } from "../map3d/rig";
import { breathArcsMaterial, breathPlumeGeometry, breathPlumeMaterial, breathSparksMaterial, flutter, motes, noiseTexture, staffMotesMaterial } from "./air";
import { lettering, letteringPath, type Point } from "./letters";
import { isSoftware } from "./probe";
import { dragonFire, flyerFlight } from "./flight";
import { poseMatrices } from "../map3d/rig";
import { TITLE_MODELS, type TitleModel } from "./title-models";
import { titleGeometry } from "./title3d";
import { SOLARIUS_ROCK, SOLARIUS_TOWER, crag, greatTower, LUNARIUS_ROCK, LUNARIUS_TOWER, places, range } from "./world";

const area = (p: readonly Point[]): number => p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; return sum + x * v - u * y; }, 0) / 2;

describe("the lettering of the title", () => {
  it("sets the game's name in two lines, one unit wide", () => {
    const l = lettering("Mysteries of Magic")!;
    const xs = l.shapes.flatMap((s) => s.outline.map(([x]) => x));
    const ys = l.shapes.flatMap((s) => s.outline.map(([, y]) => y));
    expect(Math.min(...xs)).toBeGreaterThan(-0.03);
    expect(Math.max(...xs)).toBeLessThan(1.03);
    expect(Math.min(...ys)).toBeGreaterThan(-0.03);
    expect(Math.max(...ys)).toBeLessThan(l.height + 0.03);
    expect(l.height).toBeGreaterThan(0.3);
    expect(l.height).toBeLessThan(0.5);
  });

  it("turns outlines one way and holes the other, so both the picture and the solid letters fill right", () => {
    for (const s of lettering("Mysteries of Magic")!.shapes) {
      expect(area(s.outline)).toBeGreaterThan(0);
      for (const h of s.holes) expect(area(h)).toBeLessThan(0);
    }
  });

  it("gives up on a letter it has no shape for: the page then keeps the plain heading", () => {
    expect(lettering("Mystères")).toBeUndefined();
    expect(lettering("")).toBeUndefined();
  });

  it("is a small path for the first load", () => {
    const path = letteringPath(lettering("Mysteries of Magic")!);
    expect(path).not.toContain("NaN");
    expect(path.length).toBeLessThan(20_000);
  });

  it("becomes solid letters round their own middle, behind z = 0", () => {
    const g = titleGeometry(lettering("Mysteries of Magic")!);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(max.z).toBeCloseTo(0, 5);
    expect(min.z).toBeLessThan(-0.04);
    expect(Math.abs(min.x + max.x)).toBeLessThan(0.02);
    expect(g.getAttribute("position").count / 3).toBeLessThan(25_000);
  });
});

describe("the solid things of the start screen", () => {
  it("builds the towers one unit high with light in their windows", () => {
    for (const look of [SOLARIUS_TOWER, LUNARIUS_TOWER]) {
      const m = greatTower(look);
      m.lit.computeBoundingBox();
      expect(m.lit.boundingBox!.max.y).toBeGreaterThan(0.97);
      expect(m.lit.boundingBox!.max.y).toBeLessThan(1.02);
      expect(m.glow).toBeDefined();
      expect(triangles(m)).toBeLessThan(12_000);
    }
  });

  it("builds rock without holes in its numbers, the same every time", () => {
    for (const make of [() => crag(2.5, 9, SOLARIUS_ROCK, 3), () => range(230, 34, 130, LUNARIUS_ROCK, 0xffffff, 17)]) {
      const [a, b] = [make(), make()].map((g) => g.getAttribute("position").array);
      expect(a!.every(Number.isFinite)).toBe(true);
      expect(a).toEqual(b);
    }
  });

  it("plants nothing before the door of the tower", () => {
    const all = places(30, 1.25, 2.35, 11);
    expect(all).toHaveLength(30);
    for (const { x, z } of all) expect(Math.abs(Math.atan2(z, x) - Math.PI / 2)).toBeGreaterThanOrEqual(0.5);
  });
});

describe("the two sets of models of the start screen", () => {
  const names = Object.keys(TITLE_MODELS) as TitleModel[];
  it.each(names)("%s has a fine form: four times the triangles, towers and castle at least seven", (name) => {
    const [plain, fine] = [TITLE_MODELS[name](false), TITLE_MODELS[name](true)];
    const times = triangles(fine) / triangles(plain);
    expect(times).toBeGreaterThan(/^(castle|\w+Tower)$/.test(name) ? 7 : 3.7);
    expect(times).toBeLessThan(/^(castle|\w+Tower)$/.test(name) ? 11 : 5.1);
    for (const g of [fine.lit, fine.glow]) expect(g?.getAttribute("position").array.every(Number.isFinite) ?? true).toBe(true);
  });

  it("gives the mill sails that turn, in both sets", () => {
    for (const fine of [false, true]) {
      const { lit, rig } = TITLE_MODELS.village(fine);
      const wheel = rig!.joints.findIndex((j) => j.name === "wheel");
      const parts = lit.getAttribute("aRig");
      expect(wheel).toBeGreaterThan(0);
      expect(Array.from({ length: parts.count }, (_, i) => parts.getX(i)).filter((p) => p === wheel).length).toBeGreaterThan(100);
    }
  });

  it("bends the dragons without tearing them: corners that touch at rest stay together in flight", () => {
    for (const [name, side, gait] of [["red", -1, { walk: "fly", strike: "bite" } as Gait], ["blue", 1, stormDrake.gait]] as const) {
      const { lit, rig } = TITLE_MODELS[name](true);
      const names = rig!.joints.map((j) => j.name);
      expect(new Set(names).size).toBe(names.length);
      rig!.joints.forEach((j, i) => expect(j.parent).toBeLessThanOrEqual(Math.max(0, i - 1)));
      const [position, parts] = [lit.getAttribute("position"), lit.getAttribute("aRig")];
      for (const t of [14.4, 17.5, 21, 30.2]) {
        const at = poseMatrices(rig!, flyerFlight(side, 0.6, t, gait).pose);
        const moved = (i: number): Vector3 => {
          const p = new Vector3().fromBufferAttribute(position, i);
          const w = parts.getZ(i);
          return p.clone().applyMatrix4(at[parts.getX(i)]!).multiplyScalar(w).addScaledVector(p.applyMatrix4(at[parts.getY(i)]!), 1 - w);
        };
        // The longest edge of a triangle must not grow out of hand: that is what a torn wing or neck looks like.
        let worst = 0;
        for (let i = 0; i < position.count; i += 3) {
          const [a, b] = [moved(i), moved(i + 1)];
          worst = Math.max(worst, a.distanceTo(b) - new Vector3().fromBufferAttribute(position, i).distanceTo(new Vector3().fromBufferAttribute(position, i + 1)));
        }
        expect(worst).toBeLessThan(0.08);
      }
    }
  });
});

describe("which WebGL is worth a scene", () => {
  it("knows renderers that draw on the processor", () => {
    for (const name of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)", "llvmpipe (LLVM 19)", "ANGLE (Microsoft, Microsoft Basic Render Driver)"]) expect(isSoftware(name)).toBe(true);
    for (const name of ["ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti)", "Mesa Intel(R) UHD Graphics 620", "Apple GPU", ""]) expect(isSoftware(name)).toBe(false);
  });
});

describe("the circling dragons of the start screen", () => {
  it("articulate head, neck, tail, and body with wing beats and flight turns", () => {
    const cases = [
      { side: -1 as const, phase: 0.6, gait: { walk: "fly", strike: "bite" } as Gait },
      { side: 1 as const, phase: 3.5, gait: stormDrake.gait },
    ];
    for (const { side, phase, gait } of cases) {
      const samples = Array.from({ length: 24 }, (_, i) => flyerFlight(side, phase, 14.4 + i * 0.5, gait));
      const headRx = samples.map((s) => s.pose.head?.rx ?? 0);
      const headRy = samples.map((s) => s.pose.head?.ry ?? 0);
      const neckRx = samples.map((s) => s.pose.neck?.rx ?? 0);
      const tailRy = samples.map((s) => s.pose.tail?.ry ?? 0);
      const pitch = samples.map((s) => s.rotation[0]);

      const span = (xs: number[]): number => Math.max(...xs) - Math.min(...xs);
      expect(span(headRx)).toBeGreaterThan(0.1);
      expect(span(headRy)).toBeGreaterThan(0.2);
      expect(span(neckRx)).toBeGreaterThan(0.1);
      expect(span(tailRy)).toBeGreaterThan(0.15);
      expect(span(pitch)).toBeGreaterThan(0.2);
      // Mean yaw looks into the turn toward the tower.
      expect(headRy.reduce((a, b) => a + b, 0) / headRy.length).toBeLessThan(-0.05);
    }
  });
});

describe("flowing flags and staff magic", () => {
  it("marks flag cloth vertices with aFlag while leaving windows and banners still", () => {
    for (const name of ["castle", "village"] as const) {
      for (const fine of [false, true]) {
        const g = TITLE_MODELS[name](fine).glow!;
        const flagAttr = g.getAttribute("aFlag");
        expect(flagAttr).toBeDefined();
        let waving = 0;
        let still = 0;
        for (let i = 0; i < flagAttr.count; i++) {
          if (flagAttr.getX(i) > 0) waving++;
          else still++;
        }
        expect(waving).toBeGreaterThan(0);
        expect(still).toBeGreaterThan(0);
      }
    }
  });

  it("builds staff motes and flutter material cleanly", () => {
    const air = { uTime: { value: 0 }, uNoise: { value: noiseTexture(16) }, uPower: { value: 1 } };
    const mat = staffMotesMaterial(air, { value: 400 });
    const pts = motes(36);
    expect(pts.getAttribute("aSeed").count).toBe(36);
    const wrapped = flutter(mat, air);
    expect(wrapped.customProgramCacheKey()).toContain("flutter");
    mat.dispose();
    pts.dispose();
    air.uNoise.value.dispose();
  });

  it("fires the dragons sometimes and randomly without tearing their jaws", () => {
    expect(dragonFire(-1, 14.4, 0).amount).toBe(0);
    expect(dragonFire(1, 14.4, 0).amount).toBe(0);

    for (const side of [-1, 1] as const) {
      const samples = Array.from({ length: 600 }, (_, i) => dragonFire(side, 15 + i * 0.25, 42));
      const active = samples.filter((s) => s.amount > 0.1).length;
      expect(active).toBeGreaterThan(5);
      expect(active).toBeLessThan(samples.length / 2);
      for (const s of samples) {
        expect(s.amount).toBeGreaterThanOrEqual(0);
        expect(s.amount).toBeLessThanOrEqual(1);
        expect(s.open).toBeGreaterThanOrEqual(0);
        expect(s.open).toBeLessThanOrEqual(1);
      }
    }

    // Different seeds produce different firing moments.
    const a = Array.from({ length: 200 }, (_, i) => dragonFire(-1, 15 + i * 0.5, 1).amount > 0.2);
    const b = Array.from({ length: 200 }, (_, i) => dragonFire(-1, 15 + i * 0.5, 99).amount > 0.2);
    expect(a).not.toEqual(b);

    // Firing opens the jaw wider without tearing the mesh.
    const closed = flyerFlight(-1, 0.6, 17.5, { walk: "fly", strike: "bite" }, 0);
    const firing = flyerFlight(-1, 0.6, 17.5, { walk: "fly", strike: "bite" }, 1);
    expect(firing.pose.jaw!.rx!).toBeGreaterThan(closed.pose.jaw!.rx! + 0.4);

    const air = { uTime: { value: 0 }, uNoise: { value: noiseTexture(16) }, uPower: { value: 1 } };
    const geo = breathPlumeGeometry(72);
    const plume = breathPlumeMaterial(air, false, { value: 1 }, { value: 0.5 }, 1.75);
    const sparks = breathSparksMaterial(air, { value: 400 }, true, { value: 1 }, { value: 0.5 });
    const arcs = breathArcsMaterial(air, { value: 1 }, { value: 0.5 });
    expect(geo.getAttribute("position").count).toBe(72 * 4);
    expect(plume.uniforms.uFire.value).toBe(1);
    expect(sparks.uniforms.uFire.value).toBe(1);
    expect(arcs.uniforms.uFire.value).toBe(1);
    geo.dispose();
    plume.dispose();
    sparks.dispose();
    arcs.dispose();
    air.uNoise.value.dispose();
  });
});
