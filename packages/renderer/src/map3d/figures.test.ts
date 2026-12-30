import { readdirSync, readFileSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { catalogue, LIMIT } from "./catalogue";
import { EQUIPMENT, finished, MADE, MOUNTS, RACE_BODIES, troopOf } from "./figures";
import { NONE } from "./figures/body";
import { HUMAN } from "./figures/human";
import { horse, SADDLE } from "./figures/horse";
import { CAVALRY } from "./figures/sets";
import { settlers, WALKER } from "./figures/settlers";
import { TEST_BODIES } from "./figures/test-bodies";
import { GOLD, outfit, type Race, shade, soldier, STEEL } from "./figures/soldier";
import { Kit, shape, triangles } from "./kit";
import { categoryLook, lift, lookOf } from "./looks";
import { unitModel } from "./models";
import { curve, fallenAt, fallenOf, LOOSE, type Motion, poseOf } from "./motion";
import { type Gait, PARTS, poseMatrices, PoseTable, type Rig } from "./rig";
import { elbow } from "./shapes";

const BLUE = 0x3a6fd8;
const GAITS: Gait[] = [
  { walk: "march", strike: "thrust" },
  { walk: "march", strike: "slash", shoot: "bow" },
  { walk: "march", strike: "chop" },
  { walk: "ride", strike: "lance" },
  { walk: "fly", strike: "bite" },
  { walk: "haul", strike: "slash" },
  { walk: "march", strike: "chop", shoot: "cast", stride: 0.5 },
  { walk: "hover", strike: "slash", shoot: "bow" },
  { walk: "march", strike: "thrust", before: "throw" },
  { walk: "ride", strike: "lance", before: "throw" },
  { walk: "hover", strike: "slash", before: "breathe" },
  { walk: "fly", strike: "bite", before: "breathe" },
];

/** The gaits of the models that bring motions of their own. */
const OWN: Gait[] = [...MADE, ...["spearmen", "swordsmen", "halberdiers", "cavalry"].map((set) => `dark-elves-${set}`)].map((name) => finished(name)!.gait).filter((gait) => gait.own);

describe("moving parts", () => {
  const arm = (): Rig => {
    const k = new Kit({ walk: "march", strike: "slash" });
    k.group({ y: 1 }, () => k.part("armR", [0, 0, 0], () => k.add(shape.box(0.1, 0.1, 0.1), 0xffffff).part("weapon", [0, 0.5, 0], () => k.add(shape.box(0.1, 0.1, 0.1), 0xffffff, { y: 0.5 }))));
    return k.build().rig!;
  };

  it("records each pivot in the model's space, and what a part hangs on", () => {
    expect(arm().joints).toEqual([
      { name: "body", parent: 0, pivot: [0, 0, 0] },
      { name: "armR", parent: 0, pivot: [0, 1, 0] },
      { name: "weapon", parent: 1, pivot: [0, 1.5, 0] },
    ]);
  });

  it("turns a part about its pivot and carries the parts on it", () => {
    const [body, upper, weapon] = poseMatrices(arm(), { armR: { rx: Math.PI / 2 } });
    expect(new Vector3(0, 1, 0).applyMatrix4(upper!).distanceTo(new Vector3(0, 1, 0))).toBeCloseTo(0);
    expect(new Vector3(0, 1.5, 0).applyMatrix4(weapon!).distanceTo(new Vector3(0, 1, 0.5))).toBeCloseTo(0);
    expect(new Vector3(1, 2, 3).applyMatrix4(body!).distanceTo(new Vector3(1, 2, 3))).toBeCloseTo(0);
  });

  it("marks every vertex with its part, and lets a soft joint fade", () => {
    const k = new Kit({ walk: "fly", strike: "bite" });
    k.add(shape.box(1, 1, 1), 0xffffff).part("tail", [0, 0, 0], () => k.soft((_x, y) => y + 0.25, () => k.add(shape.box(1, 1, 1), 0xffffff, { shine: 0.5 })));
    const rig = k.build().lit.getAttribute("aRig");
    const of = (i: number): number[] => [rig.getX(i), rig.getY(i), rig.getZ(i), rig.getW(i)];
    expect(of(0)).toEqual([0, 0, 1, 0]);
    const soft = Array.from({ length: 36 }, (_, i) => of(36 + i));
    expect(soft.every(([part, parent, , shine]) => part === 1 && parent === 0 && shine === 0.5)).toBe(true);
    expect(new Set(soft.map((v) => v[2]))).toEqual(new Set([0, 0.75]));
  });

  it("marks a thin surface with a shine below 0", () => {
    const k = new Kit({ walk: "fly", strike: "bite" });
    k.add(shape.box(1, 1, 1), 0xffffff, { thin: 0.5 }).add(shape.box(1, 1, 1), 0xffffff, { shine: 0.25 });
    const rig = k.build().lit.getAttribute("aRig");
    expect([rig.getW(0), rig.getW(36)]).toEqual([-0.5, 0.25]);
  });

  it("refuses a part twice, and ignores parts in a stand-in", () => {
    const twice = new Kit({ walk: "march", strike: "slash" });
    twice.part("head", [0, 0, 0], () => {});
    expect(() => twice.part("head", [0, 0, 0], () => {})).toThrow("twice");
    const plain = new Kit().part("head", [0, 0, 0], () => {}).add(shape.box(1, 1, 1), 0).build();
    expect(plain.rig).toBeUndefined();
    expect(plain.lit.getAttribute("aRig")).toBeUndefined();
  });

  it("keeps the poses of standing figures when the table grows, and uses a free row again", () => {
    const rig = arm();
    const table = new PoseTable(1);
    const a = table.take(rig);
    table.write(a, rig, { body: { x: 7 } });
    const b = table.take(rig);
    expect(table.uniform.value.image.height).toBe(2);
    expect((table.uniform.value.image.data as unknown as Float32Array)[3]).toBe(7);
    table.give(b);
    expect(table.take(rig)).toBe(b);
  });

  it("bends a limb so that both halves keep their length", () => {
    const { mid, end } = elbow([0, 0, 0], [0, -0.12, 0.05], 0.08, 0.09, [0, 0, -1]);
    expect(Math.hypot(...mid)).toBeCloseTo(0.08);
    expect(Math.hypot(end[0] - mid[0], end[1] - mid[1], end[2] - mid[2])).toBeCloseTo(0.09);
    expect(end[1]).toBeCloseTo(-0.12);
    expect(mid[2]).toBeLessThan(0.02);
  });
});

describe("motions", () => {
  const all = (p: number): Motion[] => [{ walk: { at: p * 2, cells: 2 } }, { strike: p }, { shoot: p }, { hit: p }, { idle: p }, { before: p }];
  const size = (gait: Gait, m: Motion, offset: number): number =>
    Math.max(0, ...Object.values(poseOf(gait, m, offset)).flatMap(({ s = 1, ...turns }) => [Math.abs(s - 1), ...Object.values(turns).map(Math.abs)]));

  it("begin and end standing, for every gait and every place in the stack", () => {
    for (const gait of [...GAITS, ...OWN])
      for (const offset of [0, 0.4, 0.875])
        for (const p of [0, 1]) for (const m of all(p)) expect(size(gait, m, offset), JSON.stringify([gait, m, offset])).toBeLessThan(1e-9);
  });

  /** The size of a step; a wheel that has turned right round stands where it stood. */
  const step = (axis: string, by: number): number => Math.abs(axis.startsWith("r") ? by - Math.round(by / (Math.PI * 2)) * Math.PI * 2 : by);

  // One test for each motion, in the order of `all`, so that each has its own time.
  it.each(["walk", "strike", "shoot", "hit", "idle", "before"].map((name, kind) => ({ name, kind })))("run without a jump: $name", ({ kind }) => {
    for (const gait of [...GAITS, ...OWN])
        for (let i = 0; i < 200; i++) {
          const [a, b] = [i / 200, (i + 1) / 200].map((p) => poseOf(gait, all(p)[kind]!)) as [ReturnType<typeof poseOf>, ReturnType<typeof poseOf>];
          let [most, where] = [0, ""];
          for (const part of new Set([...Object.keys(a), ...Object.keys(b)] as (typeof PARTS)[number][])) for (const axis of ["rx", "ry", "rz", "x", "y", "z"] as const) {
            const by = step(axis, (a[part]?.[axis] ?? 0) - (b[part]?.[axis] ?? 0));
            if (!(by <= most)) [most, where] = [by, `${part} ${axis}`];
          }
          expect(most, `${gait.walk} ${gait.strike} ${kind} ${where} ${i}`).toBeLessThan(0.16);
        }
  });

  it("move what they should: legs in step, wings together, an arrow that leaves", () => {
    const march = poseOf(GAITS[0]!, { walk: { at: 0.5, cells: 1 } });
    expect(march.legL!.rx).toBeCloseTo(-march.legR!.rx!);
    const fly = poseOf(GAITS[4]!, { walk: { at: 0.4, cells: 1 } });
    expect(fly.wingL!.rz).toBeCloseTo(-fly.wingR!.rz!);
    expect(poseOf(GAITS[1]!, { shoot: 0.2 }).arrow!.s).toBe(1);
    expect(poseOf(GAITS[1]!, { shoot: 0.6 }).arrow!.s).toBe(0);
    expect(poseOf(GAITS[0]!, { shoot: 0.6 }).arrow).toBeUndefined();
    expect(curve(0.5, [[0, 0], [1, 2]])).toBeCloseTo(1);
  });

  it("roll the wheels all the way, move the walker and not the wagon, and light the staff before the shot leaves", () => {
    const wheels = [0.2, 0.7, 1.1, 1.6].map((at) => poseOf(GAITS[5]!, { walk: { at, cells: 2 } }));
    expect(new Set(wheels.map((p) => p.wheel!.rx!.toFixed(3))).size).toBe(4);
    for (const p of [...wheels, poseOf(GAITS[5]!, { strike: 0.5 }), poseOf(GAITS[5]!, { hit: 0.3 })]) {
      expect(p.body).toBeUndefined();
      expect(p.rider).toBeDefined();
    }
    expect(poseOf(GAITS[6]!, { shoot: 0.36 }).spark!.s).toBeGreaterThan(1.5);
    expect(poseOf(GAITS[6]!, { shoot: 0.5 }).spark!.s).toBeLessThan(0.5);
    const [free, robed] = [undefined, 0.5].map((stride) => poseOf({ walk: "march", strike: "chop", ...(stride ? { stride } : {}) }, { walk: { at: 0.6, cells: 2 } }));
    expect(robed!.legL!.rx).toBeCloseTo(free!.legL!.rx! / 2);
  });

  it("keep one sole on the ground in a march, and the elbow of a second hand steady", () => {
    let marching = 0;
    const troops = Object.keys(RACE_BODIES).flatMap((race) => ["swordsmen", "halberdiers", "priests"].map((set) => `${race}-${set}`));
    for (const id of [...MADE, ...troops]) {
      const model = finished(id)!;
      if (model.gait.walk !== "march") continue;
      const k = new Kit(model.gait);
      model.build(k, BLUE);
      const rig = k.build().rig!;
      const joint = (name: string): number => rig.joints.findIndex((j) => j.name === name);
      if (rig.gait.walk === "march" && rig.gait.legs && !rig.gait.own?.walk) {
        marching++;
        for (let at = 1; at < 2; at += 0.05) {
          const m = poseMatrices(rig, { ...poseOf(rig.gait, { walk: { at, cells: 3 } }), body: { y: poseOf(rig.gait, { walk: { at, cells: 3 } }).body!.y! } });
          const soles = rig.gait.legs.flatMap(({ name, ankle: [y, z] }) => [-0.7, 1.7].map((toe) => new Vector3(0, 0, z + toe * y).applyMatrix4(m[joint(name === "legL" ? "shinL" : "shinR")]!).y));
          expect(Math.abs(Math.min(...soles)), `${id} at ${at}`).toBeLessThan(0.004);
        }
      }
      if (!rig.grip) continue;
      const at = (p: number): Vector3 => new Vector3(...rig.joints[joint("foreL")]!.pivot).applyMatrix4(poseMatrices(rig, poseOf(rig.gait, { strike: p }))[joint("foreL")]!);
      for (let i = 1; i <= 400; i++) expect(at(i / 400).distanceTo(at((i - 1) / 400)), `${id} at ${i / 400}`).toBeLessThan(0.03);
    }
    expect(marching).toBeGreaterThan(60);
  }, 20_000);

  it("keep the second hand on the shaft while the first one swings it", () => {
    const k = new Kit(EQUIPMENT.halberdiers!.gait);
    soldier(k, HUMAN, EQUIPMENT.halberdiers!, BLUE);
    const rig = k.build().rig!;
    const [fore, weapon] = ["foreL", "weapon"].map((n) => rig.joints.findIndex((j) => j.name === n)) as [number, number];
    const hand = (m: ReturnType<typeof poseMatrices>, part: number): Vector3 => new Vector3(...rig.grip!).applyMatrix4(m[part]!);
    const still = poseMatrices(rig, {});
    expect(hand(still, fore).distanceTo(new Vector3(...rig.grip!))).toBeLessThan(1e-6);
    // From the line of the shaft to the middle of the hand: less than half a fist, so it still closes round the wood. Out of
    // reach it slides along the shaft.
    for (let kind = 0; kind < 5; kind++)
      for (const p of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const at = poseMatrices(rig, poseOf(rig.gait, all(p)[kind]!));
        const right = new Vector3(...rig.joints[weapon]!.pivot).applyMatrix4(at[weapon]!);
        const along = hand(at, weapon).sub(right).normalize();
        const off = hand(at, fore).sub(right);
        expect(off.addScaledVector(along, -off.dot(along)).length(), `${kind} ${p}`).toBeLessThan(0.0255);
      }
  });
});

describe("finished models", () => {
  const content = new URL("../../../../data/core-content/content/", import.meta.url);
  const units = readdirSync(content)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => [...readFileSync(new URL(f, content), "utf8").matchAll(/"id":\s*"(core:unit\/[^"/]+)"[\s\S]*?"figures":\s*(\d+)/g)].map((m) => ({ id: m[1]!, figures: Number(m[2]) })));
  // The battlefield has its own tests (battle3d.test.ts).
  const entries = catalogue(units).filter((e) => e.group !== "Battlefield");

  it("belong to the units they were made for, all others keep a stand-in", () => {
    const made = units.filter((u) => lookOf(u.id)?.made).map((u) => u.id.replace("core:unit/", ""));
    const troops = units.map((u) => u.id.replace("core:unit/", "")).filter((name) => RACE_BODIES[troopOf(name)?.race ?? ""]);
    expect(troops).toHaveLength(88);
    expect(made.sort()).toEqual([...new Set([...MADE, ...troops])].sort());
    for (const name of [...MADE, ...troops]) expect(finished(name), name).toBeDefined();
    for (const name of MADE) expect(units.some((u) => u.id === `core:unit/${name}`), name).toBe(true);
    expect(finished("no-such-unit")).toBeUndefined();
    expect(unitModel(categoryLook("cavalry"), BLUE).rig).toBeUndefined();
  });

  it("are all in the list, with the limit for their size", () => {
    const done = entries.filter((e) => e.finished && e.group !== "Map");
    const made = units.filter((u) => lookOf(u.id)?.made).length;
    expect(done).toHaveLength(made + Object.keys(RACE_BODIES).length + Object.keys(MOUNTS).length);
    expect(entries.find((e) => e.name === "human-cavalry")!.limit).toBe(LIMIT.troop);
    expect(entries.find((e) => e.name === "dain")!.limit).toBe(LIMIT.single);
  });

  // Every model is built several times over, so each twenty of them are a test of their own with its own time.
  const done = entries.filter((e) => e.finished && e.group !== "Map");
  const sets = Array.from({ length: Math.ceil(done.length / 20) }, (_, i) => done.slice(i * 20, i * 20 + 20)).map((models) => ({ models, from: models[0]!.name, to: models.at(-1)!.name }));

  it.each(sets)("stay within their triangle limits: $from to $to", ({ models }) => {
    for (const e of models) expect(triangles(e.build(BLUE)), e.name).toBeLessThanOrEqual(e.limit!);
  });

  it.each(sets)("stand on the ground within their tile, with sound joints and in the owner's colour: $from to $to", ({ models }) => {
    for (const e of models) {
      const m = e.build(BLUE);
      m.lit.computeBoundingBox();
      const { min, max } = m.lit.boundingBox!;
      expect(min.y, e.name).toBeGreaterThan(-0.02);
      expect(min.y, e.name).toBeLessThan(0.08);
      expect(max.y, e.name).toBeLessThan(1.4);
      if (!finished(e.name)?.wide) expect(Math.max(-min.x, max.x, -min.z, max.z), e.name).toBeLessThan(0.6);
      const rig = m.lit.getAttribute("aRig");
      for (let i = 0; i < rig.count; i++) if (rig.getX(i) >= m.rig!.joints.length || rig.getY(i) > rig.getX(i)) throw new Error(`${e.name}: vertex ${i}`);
      m.rig!.joints.forEach((j, i) => expect(j.parent, `${e.name} ${j.name}`).toBeLessThanOrEqual(Math.max(0, i - 1)));
      for (const v of m.lit.getAttribute("position").array) if (!Number.isFinite(v)) throw new Error(`${e.name}: not a number`);
      if (finished(e.name)?.plain) continue;
      const other = e.build(0xc23b3b).lit.getAttribute("color").array;
      expect(m.lit.getAttribute("color").array.some((v, i) => v !== other[i]), e.name).toBe(true);
    }
  });

  it("lose one part for each figure that falls, where the stack is one model", () => {
    const whole = [...MADE].filter((name) => finished(name)!.whole);
    expect(whole).toContain("hydra");
    for (const name of whole) {
      const { whole: all, gait } = finished(name)!;
      const entry = entries.find((e) => e.name === name)!;
      expect(all, name).toBe(units.find((u) => u.id === `core:unit/${name}`)!.figures);
      expect(entry.limit, name).toBe(LIMIT.single);
      const { rig, lit } = entry.build(BLUE);
      const at = (motion: Motion): ReturnType<typeof poseMatrices> => poseMatrices(rig!, poseOf(rig!.gait, motion));
      /** The joints with something on them that are gone. */
      const gone = (motion: Motion): string[] => rig!.joints.filter((_, i) => at(motion)[i]!.getMaxScaleOnAxis() < 0.01).map((j) => j.name);
      const drawn = lit.getAttribute("aRig");
      let before: string[] = [];
      expect(gone({ fallen: fallenOf(all!, all!) })).toEqual([]);
      for (let standing = all! - 1; standing > 0; standing--) {
        const now = gone({ fallen: fallenOf(all!, standing) });
        const lost = now.filter((part) => !before.includes(part));
        expect(lost.length, `${name} ${standing}`).toBeGreaterThan(0);
        expect(before.every((part) => now.includes(part)), `${name} ${standing}`).toBe(true);
        // It is a piece of the model, not an empty joint.
        const joints = lost.map((part) => rig!.joints.findIndex((j) => j.name === part));
        expect(Array.from({ length: drawn.count }, (_, i) => drawn.getX(i)).some((j) => joints.includes(j)), `${name} ${standing}`).toBe(true);
        // What is gone stays gone whatever the others do.
        expect(gone({ fallen: fallenOf(all!, standing), strike: 0.5, hit: 0.3, idle: 0.4, walk: { at: 0.5, cells: 1 } })).toEqual(now);
        before = now;
      }
      for (let figure = 0; figure < all!; figure++) {
        for (const turn of Object.values(gait.own!.fall!(figure, 0))) for (const [axis, v] of Object.entries(turn)) expect(v, `${name} ${figure} ${axis}`).toBeCloseTo(axis === "s" ? 1 : 0);
        for (let i = 0; i < 100; i++) {
          const [a, b] = [gait.own!.fall!(figure, i / 100), gait.own!.fall!(figure, (i + 1) / 100)] as [Record<string, Record<string, number>>, Record<string, Record<string, number>>];
          for (const part of Object.keys(a)) for (const axis of Object.keys(a[part]!)) expect(Math.abs(a[part]![axis]! - b[part]![axis]!), `${name} ${figure} ${part} ${axis} ${i}`).toBeLessThan(0.16);
        }
      }
    }
  });

  it("let lost figures fall and healed ones rise from where they are", () => {
    expect(fallenOf(4, 2)).toEqual([0, 0, 1, 1]);
    expect(fallenAt([0, 0, 0, 1], 2, 0)).toEqual([0, 0, 0, 1]);
    expect(fallenAt([0, 0, 0, 1], 2, 0.5)).toEqual([0, 0, 0.5, 1]);
    expect(fallenAt([0, 0, 0.7, 1], 1, 0.2)).toEqual([0, 0.2, 0.7, 1]);
    expect(fallenAt([0, 0, 1, 1], 4, 0.25)).toEqual([0, 0, 0.75, 0.75]);
    expect(fallenAt([0, 0, 1, 1], 3, 1)).toEqual(fallenOf(4, 3));
  });

  it("let the dark elves' troops cast with their weapons, and no other race's", () => {
    for (const set of ["spearmen", "swordsmen", "halberdiers", "cavalry"]) {
      const name = `dark-elves-${set}`;
      const { rig } = entries.find((e) => e.name === name)!.build(BLUE);
      const spark = rig!.joints.findIndex((j) => j.name === "spark");
      expect(rig!.joints[rig!.joints[spark]!.parent]!.name, name).toBe("weapon");
      const at = (p: number) => poseMatrices(rig!, poseOf(rig!.gait, { shoot: p }))[spark]!;
      const light = (p: number): Vector3 => new Vector3(...rig!.joints[spark]!.pivot).applyMatrix4(at(p));
      // The stone goes up and flares; as the bolt leaves it is thrown forward and dark.
      expect(light(LOOSE * 0.8).y, name).toBeGreaterThan(light(0).y + 0.03);
      expect(light(LOOSE + 0.06).z, name).toBeGreaterThan(light(LOOSE * 0.8).z + 0.2);
      expect(at(LOOSE * 0.84).getMaxScaleOnAxis(), name).toBeGreaterThan(4);
      expect(at(LOOSE + 0.06).getMaxScaleOnAxis(), name).toBeLessThan(0.5);
      for (const race of Object.keys(RACE_BODIES)) if (race !== "dark-elves") expect(finished(`${race}-${set}`)?.gait.shoot, `${race}-${set}`).toBeUndefined();
    }
    expect(finished("dark-elves-priests")!.gait).toEqual(EQUIPMENT.priests!.gait);
  });

  it("find race and equipment in the name of every ordinary troop", () => {
    const races = "clansfolk beastborn dark-elves drakes dwarves gnashers halflings high-elves human mantids reptilians steppefolk orcs trolls".split(" ");
    const troops = units.map((u) => u.id.replace("core:unit/", "")).filter((name) => races.some((r) => name.startsWith(`${r}-`)));
    expect(troops).toHaveLength(88);
    for (const name of troops) {
      const { race, set } = troopOf(name)!;
      expect(races, name).toContain(race);
      if (set === "cavalry") expect(MOUNTS[race], name).toBeDefined();
      else if (set !== "settlers") expect(EQUIPMENT[set], name).toBeDefined();
    }
  });

  it("fit bodies from halfling to troll, on foot, mounted and beside the wagon", () => {
    for (const [name, body] of Object.entries(TEST_BODIES)) {
      const all: [string, Kit][] = Object.entries(EQUIPMENT).map(([set, e]) => { const k = new Kit(e.gait); soldier(k, body, e, BLUE); return [set, k]; });
      for (const [race, mount] of Object.entries(MOUNTS)) { const k = new Kit(CAVALRY.gait); horse(k, mount(BLUE)); soldier(k, body, CAVALRY, BLUE, SADDLE); all.push([`cavalry on ${race}`, k]); }
      const k = new Kit(WALKER.gait);
      settlers(k, body, BLUE);
      all.push(["settlers", k]);
      for (const [set, kit] of all) {
        const m = kit.build();
        expect(triangles(m), `${set} ${name}`).toBeLessThanOrEqual(set === "settlers" ? LIMIT.single : LIMIT.troop);
        m.lit.computeBoundingBox();
        const { min, max } = m.lit.boundingBox!;
        expect(min.y, `${set} ${name}`).toBeGreaterThan(-0.02);
        expect(min.y, `${set} ${name}`).toBeLessThan(0.05);
        expect(Math.max(-min.x, max.x, -min.z, max.z), `${set} ${name}`).toBeLessThan(0.6);
      }
    }
  });

  it("let every equipment set fit a body of other measures", () => {
    const { m } = HUMAN;
    const troll: Race = { ...HUMAN, m: { ...m, unit: 1.4, hip: { x: 0.07, y: 0.24 }, thigh: 0.1, shin: 0.1, shoulder: { x: 0.15, y: 0.5 }, upper: 0.15, fore: 0.15, head: { y: 0.6, z: 0.05, r: 0.08 }, chest: { y: 0.42, w: 0.14, h: 0.1 }, waist: { y: 0.3, w: 0.11, h: 0.08 } } };
    for (const [name, set] of Object.entries(EQUIPMENT)) {
      const k = new Kit(set.gait);
      soldier(k, troll, set, BLUE);
      const { rig, lit } = k.build();
      const elbowAt = rig!.joints.find((j) => j.name === "foreR")!.pivot;
      const shoulder = rig!.joints.find((j) => j.name === "armR")!.pivot;
      expect(Math.hypot(elbowAt[0] - shoulder[0], elbowAt[1] - shoulder[1], elbowAt[2] - shoulder[2]), name).toBeCloseTo(0.15);
      lit.computeBoundingBox();
      expect(lit.boundingBox!.min.y, name).toBeGreaterThan(-0.05);
    }
  });

  it("make a race's kit of its own materials, whatever the shade, and leave the banner alone", () => {
    const seen = (race: Race): Set<string> => {
      const k = new Kit({ walk: "march", strike: "slash" });
      const set = { ...EQUIPMENT.swordsmen!, head: NONE, chest: NONE, left: NONE, weapon: (kit: Kit) => void kit.add(shape.box(0.1, 0.1, 0.1), shade(STEEL, 0.8), { x: 5, shine: 0.8 }).add(shape.box(0.1, 0.1, 0.1), shade(BLUE, 0.9), { x: 7 }).add(shape.box(0.1, 0.1, 0.1), GOLD, { x: 9 }) };
      soldier(k, race, set, BLUE);
      const { lit } = k.build();
      const [p, c, rig] = [lit.getAttribute("position"), lit.getAttribute("color"), lit.getAttribute("aRig")];
      const out = new Set<string>();
      // The three boxes stand far apart, so no shade is baked on their outer sides: the brightest corner is the colour.
      for (const at of [5, 7, 9]) {
        const best = [0, 0, 0, 0];
        for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - at) < 1) [c.getX(i), c.getY(i), c.getZ(i), rig.getW(i)].forEach((v, j) => (best[j] = Math.max(best[j]!, v)));
        out.add(best.map((v) => v.toFixed(2)).join());
      }
      return out;
    };
    const plain: Race = { ...HUMAN };
    const other: Race = { ...HUMAN, gear: { steel: 0x802010, shine: 0.5 } };
    const [a, b] = [[...seen(plain)], [...seen(other)]];
    expect(b[0]).not.toBe(a[0]);
    expect(b[0]!.split(",")[3]).toBe("0.40");
    expect(b.slice(1)).toEqual(a.slice(1));
  });

  it("give a race its own pieces and gait, and otherwise the common set", () => {
    const sword = EQUIPMENT.swordsmen!;
    expect(outfit(RACE_BODIES["human"]!, "swordsmen", sword)).toEqual(sword);
    expect(outfit(RACE_BODIES.steppefolk!, "swordsmen", sword).weapon).not.toBe(sword.weapon);
    expect(outfit(RACE_BODIES.drakes!, "swordsmen", sword).gait).toEqual({ ...sword.gait, walk: "hover", before: "breathe", mouths: ["head"] });
    expect(lift(lookOf("core:unit/drakes-bowmen")!)).toBeGreaterThan(0);
    expect(lift(lookOf("core:unit/orcs-bowmen")!)).toBe(0);
  });
});
