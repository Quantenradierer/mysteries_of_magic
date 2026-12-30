// The see-through look of finished models (`Finished.ghost`).
import { ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { finished, MADE } from "./figures";
import { isGhost, Kit, shape } from "./kit";
import { categoryLook, lookOf } from "./looks";
import { figureMaterials } from "./materials";
import { unitModel } from "./models";
import { PoseTable } from "./rig";

const BLUE = 0x3a6fd8;

describe("ghosts", () => {
  it("carry in each lit corner how solid it is, a shape's own value first", () => {
    const k = new Kit({ walk: "march", strike: "slash" }, (_x, y) => 0.5 + y);
    k.add(shape.box(0.2, 0.2, 0.2), 0xffffff, { y: 0.1 }).add(shape.box(0.1, 0.1, 0.1), 0xffffff, { x: 1, solid: 0.9 }).add(shape.box(0.1, 0.1, 0.1), 0xffffff, { y: 2 }).add(shape.gem(0.1), 0xffffff, { glow: true });
    const m = k.build();
    const [p, c] = [m.lit.getAttribute("position"), m.lit.getAttribute("color")];
    expect(isGhost(m)).toBe(true);
    for (let i = 0; i < c.count; i++) expect(c.getW(i)).toBeCloseTo(p.getX(i) > 0.5 ? 0.9 : Math.min(1, 0.5 + p.getY(i)));
    expect(m.glow!.getAttribute("color").itemSize).toBe(3);
  });

  it("are the models with the flag and no others, with and without their base", () => {
    const flagged = [...MADE].filter((name) => finished(name)!.ghost !== undefined);
    expect(flagged).toEqual(expect.arrayContaining(["phantom-warriors", "phantom-beast", "air-elemental", "djinn"]));
    for (const name of [...flagged, "dain", "human-swordsmen"])
      for (const base of [true, false]) expect(isGhost(unitModel(lookOf(`core:unit/${name}`)!, BLUE, base)), name).toBe(flagged.includes(name));
    expect(isGhost(unitModel(categoryLook("cavalry"), BLUE))).toBe(false);
    // The disc it stands on is solid; the phantom itself is not.
    const { lit } = unitModel(lookOf("core:unit/phantom-warriors")!, BLUE);
    const solid = Array.from({ length: lit.getAttribute("color").count }, (_, i) => lit.getAttribute("color").getW(i));
    expect(solid[0]).toBe(1);
    expect(Math.min(...solid)).toBeLessThan(0.4);
  });

  it("are drawn with the solid models: they write depth and need no sorting", () => {
    const { lit, depth } = figureMaterials(undefined, true);
    expect([lit.transparent, lit.depthWrite, lit.alphaToCoverage]).toEqual([false, true, true]);
    expect(depth).toBeDefined();
    const plain = figureMaterials();
    expect([plain.lit.transparent, plain.lit.alphaToCoverage, plain.depth]).toEqual([false, false, undefined]);
    expect(plain.lit.customProgramCacheKey()).not.toBe(lit.customProgramCacheKey());
  });

  it("change their own shaders only, and drop pixels where the canvas has no samples", () => {
    const poses = new PoseTable(1).uniform;
    const fragment = (ghost: boolean, kind: "lit" | "depth", samples: number): string => {
      const { vertexShader, fragmentShader } = ShaderLib[kind === "lit" ? "lambert" : "depth"];
      const s = { uniforms: {}, vertexShader, fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
      const gl = { getContext: () => ({ SAMPLES: 1, getParameter: () => samples }) } as unknown as WebGLRenderer;
      figureMaterials(poses, ghost)[kind]!.onBeforeCompile(s, gl);
      return s.fragmentShader;
    };
    expect(fragment(true, "lit", 4)).toContain("grain");
    expect(fragment(true, "lit", 4)).not.toContain("discard");
    expect(fragment(true, "lit", 1)).toContain("discard");
    expect(fragment(true, "depth", 4)).toContain("discard");
    for (const kind of ["lit", "depth"] as const) expect(fragment(false, kind, 1)).not.toMatch(/grain|discard/);
  });
});
