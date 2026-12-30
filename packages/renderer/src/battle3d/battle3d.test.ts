import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogue, LIMIT } from "../map3d/catalogue";
import { type ModelGeometry, triangles } from "../map3d/kit";
import { finished } from "../map3d/figures";
import { categoryLook, lookOf } from "../map3d/looks";
import { unitModel } from "../map3d/models";
import { poseOf, RELEASE } from "../map3d/motion";
import { PLANE_LOOKS } from "../map3d/plane-look";
import { TERRAIN_IDS } from "../terrain-art";
import { propKeyFor } from "../battle-props";
import { badgeSize, pickSeat, seats } from "./badge3d";
import { brokenModel, coverFor, propModel, PROPS, townKind, wallModel, wallTop } from "./battle-models";
import { battleGround, figuresDrawn, firstFacing, formation3d, partsOf, shotOf, straightWall, strikeShotOf, wallMask } from "./field3d";
import { mouthsAt, mouthsOf } from "./mouths";

const field = (terrain: string, walls: [number, number][] = []) => {
  const [width, height] = [8, 6];
  const flags = Array<number>(width * height).fill(0);
  for (const [x, y] of walls) flags[y * width + x] = 1;
  return { width, height, terrain: Array<number>(width * height).fill(TERRAIN_IDS.indexOf(terrain as (typeof TERRAIN_IDS)[number])), walls: flags };
};

describe("the 3D battlefield", () => {
  it("is almost flat where stacks stand and rises only outside the field", () => {
    for (const terrain of TERRAIN_IDS) {
      const f = field(terrain);
      for (let y = 0.5; y < 6; y++)
        for (let x = 0.5; x < 8; x++) {
          const g = battleGround(f, x, y);
          expect(Math.abs(g.height)).toBeLessThan(0.04);
          for (const c of g.colour) expect(c >= 0 && c <= 1).toBe(true);
        }
    }
    expect(battleGround(field("mountains"), 4, -14).height).toBeGreaterThan(0.8);
    expect(battleGround(field("ocean"), 4, -14).height).toBe(0);
  });

  it("has the ground of the plane it is fought on, with the same shape", () => {
    for (const terrain of TERRAIN_IDS) {
      const [a, m] = [battleGround(field(terrain), 4, -9), battleGround(field(terrain), 4, -9, "lunarius")];
      expect(m.height).toBe(a.height);
      expect(m.colour).not.toEqual(a.colour);
    }
  });

  it("puts up to nine figures into their cell, none on another", () => {
    for (let n = 0; n <= 9; n++) {
      const { spots } = formation3d(n);
      expect(spots).toHaveLength(n);
      for (const s of spots) expect(Math.hypot(s.x, s.z)).toBeLessThan(0.45);
      expect(new Set(spots.map((s) => `${s.x},${s.z}`)).size).toBe(n);
    }
    expect(formation3d(20).spots).toHaveLength(9);
  });

  it("keeps surviving figures at their original spots and scale when a stack loses figures", () => {
    const two = formation3d(2);
    const oneOfTwo = formation3d(1, 2);
    expect(oneOfTwo.scale).toBe(two.scale);
    expect(oneOfTwo.spots).toEqual(two.spots.slice(0, 1));
    expect(oneOfTwo.spots[0]).not.toEqual({ x: 0, z: 0 });

    const four = formation3d(4);
    const twoOfFour = formation3d(2, 4);
    expect(twoOfFour.scale).toBe(four.scale);
    expect(twoOfFour.spots).toEqual(four.spots.slice(0, 2));
  });

  it("draws the hydra once: its figures are its heads", () => {
    expect(partsOf("core:unit/hydra")).toBe(9);
    for (const other of ["core:unit/skeletons", "core:unit/elder-wyrm", "core:unit/no-such-unit", undefined]) expect(partsOf(other)).toBe(0);
    expect(figuresDrawn("core:unit/hydra", 9)).toBe(1);
    expect(figuresDrawn("core:unit/hydra", 0)).toBe(0);
    expect(figuresDrawn("core:unit/skeletons", 6)).toBe(6);
    expect(figuresDrawn(undefined, 3)).toBe(3);
  });

  it("joins walls to their neighbours", () => {
    const f = field("grassland", [[1, 1], [2, 1], [3, 1], [1, 2]]);
    expect(wallMask(f, { x: 2, y: 1 })).toBe(2 | 8);
    expect(straightWall(wallMask(f, { x: 2, y: 1 }))).toBe(true);
    expect(wallMask(f, { x: 1, y: 1 })).toBe(2 | 4);
    expect(straightWall(wallMask(f, { x: 1, y: 1 }))).toBe(false);
  });

  it("turns the sides to each other and picks shots by the body", () => {
    const view = { combatants: [{ side: 0, at: { x: 3, y: 1 } }, { side: 1, at: { x: 3, y: 5 } }] } as unknown as Parameters<typeof firstFacing>[0];
    expect(firstFacing(view, view.combatants[0]!)).toBeCloseTo(0);
    expect(Math.abs(firstFacing(view, view.combatants[1]!))).toBeCloseTo(Math.PI);
    expect(shotOf(lookOf("core:unit/catapult")!)).toBe("boulder");
    expect(shotOf(lookOf("core:unit/human-bowmen")!)).toBe("arrow");
    expect(shotOf(lookOf("core:unit/human-magicians")!)).toBe("bolt");
  });

  it("has a model for every battle prop of the skin and a kind for every building", () => {
    const drawn = readdirSync(new URL("../../../skins/placeholder/battle/props/", import.meta.url)).map((f) => f.replace(".svg", ""));
    expect(Object.keys(PROPS).sort()).toEqual(drawn.sort());
    expect(townKind("core:building/temple")).toBe("temple");
    expect(townKind("core:building/granary")).toBe("house");
  });

  it("builds a figure without the map's base disc", () => {
    const count = (base: boolean): number => unitModel(categoryLook(undefined), 0xff0000, base).lit.getAttribute("position").count;
    expect(count(false)).toBeLessThan(count(true));
  });

  const done = catalogue([]).filter((e) => e.group === "Battlefield");
  const box = (m: ModelGeometry) => {
    m.lit.computeBoundingBox();
    const whole = m.lit.boundingBox!.clone();
    m.glow?.computeBoundingBox();
    if (m.glow) whole.union(m.glow.boundingBox!);
    return whole;
  };

  it("has the 30 finished models of the list within their limit, inside their cell and on the ground", () => {
    // The temple, the keep, the violet bolt and the spear are not in the list of 30.
    expect(done.filter((e) => e.finished && e.name !== "shot hex" && e.name !== "shot spear" && e.name !== "temple" && e.name !== "keep")).toHaveLength(30);
    expect(new Set(done.map((e) => e.name)).size).toBe(done.length);
    for (const e of done) {
      const m = e.build(0x3a6fd8);
      expect(triangles(m), e.name).toBeLessThanOrEqual(LIMIT.scenery);
      for (const v of m.lit.getAttribute("position").array) if (!Number.isFinite(v)) throw new Error(`${e.name}: not a number`);
      if (e.name.startsWith("shot ")) continue;
      const { min, max } = box(m);
      expect(min.y, e.name).toBeGreaterThan(-0.06);
      expect(max.y, e.name).toBeLessThan(1.02);
      expect(Math.max(-min.x, max.x, -min.z, max.z), e.name).toBeLessThan(0.56);
    }
  });

  it("ends every wall at the edge of its cell in the same shape, so that they join", () => {
    // The outline of a piece where it meets the cell to the south.
    const end = (m: ModelGeometry): string => {
      const p = m.lit.getAttribute("position");
      const found: [number, number][] = [];
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - 0.5) < 1e-4) found.push([p.getX(i), p.getY(i)]);
      const wide = (low: number, high: number): string => Math.max(...found.filter(([, y]) => y >= low && y < high).map(([x]) => Math.abs(x))).toFixed(3);
      return [wide(0, 0.04), wide(0.3, 0.34), Math.max(...found.map(([, y]) => y)).toFixed(3)].join();
    };
    const straight = end(wallModel(5, false));
    for (const mask of [4, 6, 12, 7, 15]) expect(end(wallModel(mask, false)), String(mask)).toBe(straight);
    expect(end(wallModel(6, false, false))).toBe(straight);
    for (let mask = 0; mask < 16; mask++) for (const gate of [false, true]) expect(triangles(wallModel(mask, gate)), `${mask} ${gate}`).toBeLessThan(900);
    // A breach leaves its middle free to walk through.
    for (const gate of [false, true]) {
      const p = brokenModel(5, gate).lit.getAttribute("position");
      for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.2) expect(p.getY(i)).toBeLessThan(0.16);
    }
    expect(wallTop(true)).toBeGreaterThan(wallTop(false));
  });

  it("puts scenery on every land and none on the sea, covered as its ground is", () => {
    for (const terrain of TERRAIN_IDS) {
      const names = new Set<string>();
      for (let i = 0; i < 3000; i++) names.add(propKeyFor(terrain, i % 60, Math.floor(i / 60))?.slice("battle/prop/".length) ?? "");
      names.delete("");
      expect(names.size > 0, terrain).toBe(terrain !== "ocean");
      for (const name of names) expect(propModel(name, coverFor(name, terrain)).lit.getAttribute("position").count, `${terrain} ${name}`).toBeGreaterThan(0);
    }
    expect(coverFor("pine", "tundra")).toBe("snow");
    expect(coverFor("rock", "desert")).toBe("sand");
    expect(coverFor("tree", "tundra")).toBe("plain");
  });

  it("does not dye the snow on plants with the leaf colour of Lunarius", () => {
    const [r, g, b] = PLANE_LOOKS.lunarius.snowed;
    expect(Math.max(r, g, b) / Math.min(r, g, b)).toBeLessThan(1.6);
    expect(PLANE_LOOKS.solarius.snowed).toEqual([1, 1, 1]);
  });

  interface Shooter {
    ranged?: { kind: string; ammo?: number };
    abilityValues?: Record<string, number>;
  }
  const shooters = (): Map<string, Shooter> => {
    const content = new URL("../../../../data/core-content/content/", import.meta.url);
    const units = new Map<string, Shooter>();
    const search = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(search);
      else if (v && typeof v === "object") {
        const o = v as { id?: unknown } & Shooter;
        if (typeof o.id === "string" && o.id.startsWith("core:unit/") && (o.ranged || o.abilityValues)) units.set(o.id, o);
        Object.values(o).forEach(search);
      }
    };
    for (const f of readdirSync(content)) if (f.endsWith(".json")) search(JSON.parse(readFileSync(new URL(f, content), "utf8")));
    return units;
  };

  it("gives every shooting unit of the content the shot of its kind, and a motion to shoot it", () => {
    const units = new Map([...shooters()].flatMap(([id, { ranged }]) => (ranged ? [[id, ranged] as const] : [])));
    expect(units.size).toBeGreaterThan(70);
    const shots: Record<string, string[]> = { missile: ["arrow", "stone"], magic: ["bolt", "hex", "lightning"], boulder: ["boulder"] };
    for (const [id, { kind, ammo }] of units)
      if ((ammo ?? 0) > 0) {
        expect(shots[kind], id).toContain(shotOf(lookOf(id)!, id));
        expect(strikeShotOf(id), id).toBeUndefined();
        expect(finished(id.replace("core:unit/", ""))?.gait.shoot, id).toBeDefined();
      } else expect(strikeShotOf(id), id).toBe(kind === "thrown" ? "axe" : kind === "breath" ? "breath" : undefined);
  });

  it("shows the throw of every unit whose record gives it a strength", () => {
    const throwers = [...shooters()].filter(([, { abilityValues = {} }]) => (abilityValues["core:ability/thrown"] ?? 0) > 0).map(([id]) => id);
    expect(throwers).toHaveLength(7);
    for (const id of throwers) expect(strikeShotOf(id), id).toBe(id === "core:unit/astrid" ? "spear" : "axe");
  });

  it("gives the dark elves violet magic", () => {
    for (const name of ["dark-elves-spearmen", "dark-elves-priests", "warlocks"]) expect(shotOf(lookOf(`core:unit/${name}`)!, `core:unit/${name}`)).toBe("hex");
    expect(shotOf(lookOf("core:unit/orcs-magicians")!, "core:unit/orcs-magicians")).toBe("bolt");
  });

  it("shows the breath of every unit whose record gives it a strength, out of its mouths", () => {
    const breath = { "core:ability/fire-breath-lightning-breath": "breath", "core:ability/lightning-breath": "lightning" };
    const found: string[] = [];
    for (const [id, { abilityValues = {} }] of shooters())
      for (const [ability, kind] of Object.entries(breath))
        if ((abilityValues[ability] ?? 0) > 0) {
          found.push(id);
          expect(strikeShotOf(id), id).toBe(kind);
          // The Ember Wyverns breathe within their blow.
          if (id !== "core:unit/ember-wyverns") expect(finished(id.replace("core:unit/", ""))?.gait.before, id).toBe("breathe");
        }
    expect(found).toHaveLength(13);
    for (const [name, count] of [["elder-wyrm", 1], ["storm-drake", 1], ["chimeras", 1], ["hell-hounds", 1], ["iron-beetle", 1], ["sea-leviathan", 1], ["ember-wyverns", 1], ["drakes-spearmen", 1], ["claw", 1], ["hydra", 9]] as const) {
      const m = unitModel(lookOf(`core:unit/${name}`)!, 0x3a6fd8, false);
      const mouths = mouthsOf(m);
      expect(mouths, name).toHaveLength(count);
      // In the front half of the body, and moving with the head.
      const { gait } = m.rig!;
      const at = (p: number) => mouthsAt(m.rig!, mouths, poseOf(gait, gait.before ? { before: p } : { strike: p }))[0]!;
      expect(at(0).z, name).toBeGreaterThan(0.05);
      expect(at(RELEASE + 0.1).distanceTo(at(RELEASE * 0.85)), name).toBeGreaterThan(0.01);
    }
    // A fallen head breathes no more.
    const hydra = unitModel(lookOf("core:unit/hydra")!, 0x3a6fd8, false);
    const left = mouthsAt(hydra.rig!, mouthsOf(hydra), poseOf(hydra.rig!.gait, { before: 0.5, fallen: [0, 0, 0, 0, 0, 0, 0, 1, 1] }));
    expect(left.filter((m) => m !== undefined)).toHaveLength(7);
    expect(mouthsOf(unitModel(lookOf("core:unit/orcs-swordsmen")!, 0x3a6fd8, false))).toEqual([]);
  });

  it("puts a badge on the front of the ring, and elsewhere when a neighbour stands there", () => {
    const size = badgeSize(100);
    const places = seats(100, 0.7, 60, size);
    const at = { x: 200, y: 200 };
    expect(pickSeat(at, places, size, [{ x: 200, y: 190 }], [])).toBe(0);
    const head = Array.from({ length: 9 }, (_, i) => ({ x: 196 + (i % 3) * 4, y: 234 + Math.floor(i / 3) * 4 }));
    const moved = pickSeat(at, places, size, head, []);
    expect(moved).not.toBe(0);
    expect(pickSeat(at, places, size, [], [{ x: at.x + places[0]!.x, y: at.y + places[0]!.y }])).not.toBe(0);
    // Over the head it is clear of the stack.
    expect(places.at(-1)!.y).toBeLessThan(-60 - size / 2);
    expect(badgeSize(20)).toBe(20);
    expect(badgeSize(400)).toBe(30);
  });
});
