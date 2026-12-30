// The plan behind marks, preview and click on the battlefield, and the opponent's turn told step by step.
import { describe, expect, it } from "vitest";
import type { BattleInfoView, BattleView, CombatantView, Command, SessionReply } from "client-sdk";
import { expectedLoss, isReady, marksFor, planFor, stagesOf, strikesBetween, Why, type Skills } from "../src/battle-plan";
import { startBattle, type BattleLink, type BattleSurface } from "../src/battle";

const W = 8;
const H = 6;
const stack = (unit: number, side: number, x: number, y: number, more: Partial<CombatantView> = {}): CombatantView => ({
  unit, side, at: { x, y }, moves: 4, waiting: false, done: false, figures: 4, wounds: 0, hits: 2, melee: 3, defence: 2, struck: false, ammo: 0, ...more,
});
const battle = (combatants: CombatantView[], walls: [number, number][] = [], active = 1): BattleView => {
  const grid = new Array<number>(W * H).fill(0);
  for (const [x, y] of walls) grid[y * W + x] = 1;
  return {
    battle: 1, x: 0, y: 0, turn: 1, active, combatants,
    field: { width: W, height: H, terrain: new Array<number>(W * H).fill(1), walls: grid, gates: new Array<number>(W * H).fill(0) },
    sides: [{ seat: 1, units: [] }, { seat: 0, units: [] }],
  } as unknown as BattleView;
};
const plain: Skills = { crosses: false, flies: false, breaks: false, shoots: false, stepCost: 2 };
const skills = (by: Record<number, Partial<Skills>> = {}) => (c: CombatantView): Skills => ({ ...plain, ...by[c.unit] });

describe("planFor", () => {
  const me = stack(1, 1, 1, 1);

  it("walks several steps in one go and says when a cell is too far", () => {
    const view = battle([me, stack(2, 0, 7, 5)]);
    const near = planFor(view, me, { x: 3, y: 1 }, skills());
    expect(near.kind === "move" && near.path).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }]);
    expect(planFor(view, me, { x: 5, y: 1 }, skills())).toEqual({ kind: "none", why: Why.Far, steps: 4 });
  });

  it("walks up to an enemy in reach and strikes, and names the distance of one out of reach", () => {
    const foe = stack(2, 0, 4, 1);
    const plan = planFor(battle([me, foe]), me, foe.at, skills());
    expect(plan).toEqual({ kind: "melee", target: 2, path: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }] });
    const far = stack(2, 0, 7, 1);
    expect(planFor(battle([me, far]), me, far.at, skills())).toEqual({ kind: "none", why: Why.Far, target: 2, steps: 5 });
  });

  it("strikes a neighbour without points, shoots from afar, and tells why a flyer or a second blow is refused", () => {
    const tired = { ...me, moves: 0 };
    const beside = stack(2, 0, 2, 2);
    expect(planFor(battle([tired, beside]), tired, beside.at, skills())).toEqual({ kind: "melee", target: 2 });
    const far = stack(2, 0, 7, 1);
    expect(planFor(battle([me, far]), me, far.at, skills({ 1: { shoots: true } }))).toEqual({ kind: "ranged", target: 2 });
    expect(planFor(battle([me, beside]), me, beside.at, skills({ 2: { flies: true } }))).toEqual({ kind: "none", why: Why.Flies, target: 2 });
    const struck = { ...me, struck: true };
    expect(planFor(battle([struck, beside]), struck, beside.at, skills())).toEqual({ kind: "none", why: Why.Struck, target: 2 });
  });

  it("offers a wall only to a stack that breaks walls", () => {
    const row: [number, number][] = Array.from({ length: H }, (_, y) => [3, y]);
    const view = battle([me, stack(2, 0, 6, 3)], row);
    expect(planFor(view, me, { x: 3, y: 1 }, skills())).toEqual({ kind: "none", why: Why.Wall });
    expect(planFor(view, me, { x: 3, y: 1 }, skills({ 1: { breaks: true } })).kind).toBe("breach");
    expect(marksFor(view, me, skills()).breachCells).toEqual([]);
    expect(planFor(view, me, { x: 5, y: 1 }, skills()).kind).toBe("none");
    expect(planFor(view, me, { x: 3, y: 1 }, skills({ 1: { crosses: true } })).kind).toBe("move");
  });

  it("asks for the right side when a spell waits for its target", () => {
    const foe = stack(2, 0, 4, 1);
    const view = battle([me, foe]);
    expect(planFor(view, me, foe.at, skills(), { friendly: false })).toEqual({ kind: "cast", target: 2 });
    expect(planFor(view, me, me.at, skills(), { friendly: false })).toEqual({ kind: "none", why: Why.Target, target: 1 });
  });

  it("marks exactly what a click would do", () => {
    const view = battle([me, stack(2, 0, 4, 1), stack(3, 0, 7, 5)]);
    const marks = marksFor(view, me, skills());
    expect(marks.targets).toEqual([2]);
    for (const cell of marks.reach) expect(planFor(view, me, cell, skills()).kind).toBe("move");
    for (let i = 0; i < W * H; i++) {
      const cell = { x: i % W, y: Math.floor(i / W) };
      if (planFor(view, me, cell, skills()).kind === "move") expect(marks.reach).toContainEqual(cell);
    }
  });

  it("counts a stack as ready only while it can do something", () => {
    const spent = { ...me, moves: 0 };
    expect(isReady(battle([spent, stack(2, 0, 7, 5)]), spent, skills())).toBe(false);
    expect(isReady(battle([spent, stack(2, 0, 2, 1)]), spent, skills())).toBe(true);
  });
});

describe("expectedLoss", () => {
  it("counts the armour, so a strong armour leaves hardly anything of a weak blow", () => {
    expect(expectedLoss(1, 1, 50, 0)).toBeCloseTo(0.5);
    expect(expectedLoss(1, 1, 50, 1)).toBeCloseTo(0.35);
    expect(expectedLoss(6, 3, 30, 8)).toBeLessThan(expectedLoss(6, 3, 30, 2));
  });
});

describe("the opponent's turn step by step", () => {
  const before = battle([stack(1, 1, 1, 1), stack(4, 1, 1, 3), stack(2, 0, 5, 1), stack(3, 0, 6, 4, { ammo: 3 })], [], 0);
  const after = battle([stack(1, 1, 1, 1, { figures: 2 }), stack(4, 1, 1, 3, { wounds: 1 }), stack(2, 0, 2, 1, { struck: true }), stack(3, 0, 6, 4, { ammo: 2, struck: true })]);

  it("finds who struck whom", () => {
    expect(strikesBetween(before, after, 0)).toEqual([
      { by: 2, target: 1, ranged: false },
      { by: 3, target: 1, ranged: true },
    ]);
  });

  it("walks first, then strikes, and ends as the core left it", () => {
    const stages = stagesOf(before, after, 0);
    expect(stages[0]!.strikes).toEqual([]);
    expect(stages[0]!.view.combatants.find((c) => c.unit === 2)!.at).toEqual({ x: 2, y: 1 });
    expect(stages[0]!.view.combatants.find((c) => c.unit === 1)!.figures).toBe(4);
    expect(stages.at(-1)!.view.combatants.find((c) => c.unit === 1)!.figures).toBe(2);
  });
});

describe("a battle against a rival wizard in a single-player game", () => {
  it("leaves the rival's units to the computer and gives the player only the player's own turn", async () => {
    // Side 0 is the rival's (seat 1) and acts first; the person plays seat 0, on side 1.
    let now = battle([stack(1, 1, 1, 1), stack(2, 0, 6, 4)], [], 0);
    const auto: [boolean, boolean] = [false, false];
    const sent: { seat: number; cmd: Command }[] = [];
    const link: BattleLink = {
      human: 0,
      send: (seat, cmd) => {
        sent.push({ seat, cmd });
        if (cmd.t === "BattleAct" && cmd.act.k === "Done") now = { ...now, active: 1 };
        else auto[0] = true;
        return Promise.resolve({ t: "Ok", events: [] } as unknown as SessionReply);
      },
      battleView: () => Promise.resolve(now),
      battleInfo: () => Promise.resolve({ auto: [...auto], combatants: [], spells: [], wizards: [1, 0], wizard_cast_used: [false, false], wizard_mana: [0, 0], wizard_skill: [0, 0], city_buildings: [], enchantments: [], wall_cells: 0, terrain: 0 } as unknown as BattleInfoView),
      battleAutoStep: () => Promise.resolve({ t: "BattleAct", battle: 1, act: { k: "Done", unit: 2 } } as unknown as Command),
    };
    const control = await startBattle(
      link,
      { field: document.createElement("div"), panel: document.createElement("div") },
      () => undefined,
      () => Promise.resolve({ update: () => undefined, onPick: () => undefined } as unknown as BattleSurface),
    );
    control.sync(now);
    // The rival's units are not the player's to select or to order.
    expect(control.debug.selected() ?? null).toBeNull();
    control.debug.pick(6, 4);
    expect(control.debug.selected() ?? null).toBeNull();
    for (let i = 0; i < 40 && now.active === 0; i++) await new Promise((resolve) => setTimeout(resolve, 10));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sent.every((s) => s.seat === 1)).toBe(true);
    expect(control.debug.selected()).toBe(1);
    const after = sent.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(sent.length).toBe(after);
  });
});
