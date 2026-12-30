// What a click on the battlefield would do (feat/battle-ux): one plan for the marks, the preview and the act itself, so
// that the player never gets another act than the one shown. Pure functions over the battle view; the core still checks
// every act, and a refused act is shown with its reason and never replaced by a smaller one.
import type { BattleView, CombatantView } from "client-sdk";
import { combatantAt, neighbours, type Cell } from "renderer";
import stepCosts from "./battle-step-costs.json";
import tokens from "./battle-tokens.json";

/** Why a click would do nothing. Each has its own sentence in the catalogue (`battle/why/…`). */
export const Why = { Far: 0, Struck: 1, Flies: 2, Wall: 3, Moves: 4, Blocked: 5, Target: 6, Acted: 7 } as const;
export type WhyNot = (typeof Why)[keyof typeof Why];

export type Plan =
  | { kind: "select"; unit: number }
  | { kind: "move"; path: Cell[] }
  | { kind: "melee"; target: number; path?: Cell[] }
  | { kind: "ranged"; target: number }
  | { kind: "breach"; cell: Cell; path?: Cell[] }
  | { kind: "cast"; target: number }
  | { kind: "none"; why?: WhyNot; target?: number; steps?: number };

/** What the page knows of a stack beside the view. */
export interface Skills {
  /** Crosses intact walls. */
  crosses: boolean;
  /** Only flyers and shots reach it. */
  flies: boolean;
  /** May break a wall. */
  breaks: boolean;
  /** Has a shot left that it may fire now. */
  shoots: boolean;
  /** Half movement points for one step, when an earlier step showed it. */
  stepCost?: number;
}

export type SkillsOf = (unit: CombatantView) => Skills;

const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;
export const isAdjacent = (a: Cell, b: Cell): boolean => !same(a, b) && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
const gap = (a: Cell, b: Cell): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const wallAt = (view: BattleView, c: Cell): boolean => (view.field.walls?.[c.y * view.field.width + c.x] ?? 0) !== 0;

/** How many cells a stack may still walk: every step but the last must leave points over. */
export function stepsLeft(view: BattleView, unit: CombatantView, skills: Skills): number {
  const code = view.field.terrain[unit.at.y * view.field.width + unit.at.x];
  const cost = skills.stepCost ?? (skills.crosses ? stepCosts.open : (stepCosts.costs[code ?? -1] ?? stepCosts.open));
  return Math.ceil(unit.moves / Math.max(1, cost));
}

/** The distance in steps from a stack to every cell it could walk to, whatever its points; row-major, -1 where it cannot. */
export function walkField(view: BattleView, unit: CombatantView, skills: Skills): number[] {
  const { width, height } = view.field;
  const at = (c: Cell): number => c.y * width + c.x;
  const steps = new Array<number>(width * height).fill(-1);
  steps[at(unit.at)] = 0;
  let edge: Cell[] = [unit.at];
  while (edge.length > 0) {
    const next: Cell[] = [];
    for (const from of edge) {
      for (const to of neighbours(from, width, height)) {
        if (steps[at(to)] !== -1 || combatantAt(view, to)) continue;
        if (wallAt(view, to) && unit.side !== 0 && !skills.crosses) continue;
        steps[at(to)] = steps[at(from)]! + 1;
        next.push(to);
      }
    }
    edge = next;
  }
  return steps;
}

/** The shortest way to `to`, both ends included, as straight as the field allows; undefined when there is none. */
export function pathOn(view: BattleView, field: readonly number[], from: Cell, to: Cell): Cell[] | undefined {
  const { width, height } = view.field;
  const of = (c: Cell): number => field[c.y * width + c.x] ?? -1;
  if (of(to) < 0) return undefined;
  const off = (c: Cell): number => Math.abs((c.x - from.x) * (to.y - from.y) - (c.y - from.y) * (to.x - from.x));
  const path = [to];
  while (!same(path[0]!, from)) {
    const here = path[0]!;
    const back = neighbours(here, width, height).filter((c) => of(c) === of(here) - 1);
    path.unshift(back.sort((a, b) => off(a) - off(b))[0]!);
  }
  return path;
}

/** The way to the nearest free cell beside `goal`; of equally near ones the one straight ahead. */
function wayBeside(view: BattleView, field: readonly number[], from: Cell, goal: Cell): Cell[] | undefined {
  const { width, height } = view.field;
  const straight = (c: Cell): number => Math.hypot(c.x - goal.x, c.y - goal.y) * 4 + Math.hypot(c.x - from.x, c.y - from.y);
  const best = neighbours(goal, width, height)
    .filter((c) => (field[c.y * width + c.x] ?? -1) >= 0)
    .sort((a, b) => field[a.y * width + a.x]! - field[b.y * width + b.x]! || straight(a) - straight(b))[0];
  return best && pathOn(view, field, from, best);
}

/** Whether a stack may still strike: once a turn, and again with Haste while it has points. */
export const mayStrike = (unit: CombatantView): boolean =>
  !unit.struck || (unit.moves > 0 && (unit.enchantments ?? []).includes(tokens.haste));

/** What a click on `cell` does for the selected stack. `spell` is set while a spell waits for its target. */
export function planFor(
  view: BattleView,
  unit: CombatantView | undefined,
  cell: Cell,
  skillsOf: SkillsOf,
  spell?: { friendly: boolean },
): Plan {
  const there = combatantAt(view, cell);
  if (spell) {
    if (!there) return { kind: "none", why: Why.Target };
    const friend = there.side === view.active;
    return friend === spell.friendly ? { kind: "cast", target: there.unit } : { kind: "none", why: Why.Target, target: there.unit };
  }
  if (there && there.side === view.active) return { kind: "select", unit: there.unit };
  if (!unit) return { kind: "none", target: there?.unit };
  if (unit.done) return { kind: "none", why: Why.Acted, target: there?.unit };
  const skills = skillsOf(unit);
  const field = walkField(view, unit, skills);
  const steps = stepsLeft(view, unit, skills);
  if (there) {
    const target = there.unit;
    if (!mayStrike(unit)) return { kind: "none", why: Why.Struck, target };
    const reaches = skills.flies || !skillsOf(there).flies;
    if (reaches && isAdjacent(unit.at, there.at)) return { kind: "melee", target };
    if (skills.shoots) return { kind: "ranged", target };
    if (!reaches) return { kind: "none", why: Why.Flies, target };
    const path = wayBeside(view, field, unit.at, there.at);
    if (!path) return { kind: "none", why: Why.Blocked, target };
    if (path.length - 1 > steps) return { kind: "none", why: Why.Far, target, steps: path.length - 1 };
    return { kind: "melee", target, path };
  }
  const way = pathOn(view, field, unit.at, cell);
  if (!way) {
    if (!wallAt(view, cell) || skills.crosses) return { kind: "none", why: Why.Blocked };
    if (!skills.breaks) return { kind: "none", why: Why.Wall };
    if (unit.struck) return { kind: "none", why: Why.Struck };
    if (isAdjacent(unit.at, cell)) return { kind: "breach", cell };
    const path = wayBeside(view, field, unit.at, cell);
    if (!path) return { kind: "none", why: Why.Blocked };
    return path.length - 1 > steps ? { kind: "none", why: Why.Far, steps: path.length - 1 } : { kind: "breach", cell, path };
  }
  if (unit.moves <= 0) return { kind: "none", why: Why.Moves };
  return way.length - 1 > steps ? { kind: "none", why: Why.Far, steps: way.length - 1 } : { kind: "move", path: way };
}

export interface Marks {
  reach: Cell[];
  targets: number[];
  rangedTargets: number[];
  breachCells: Cell[];
}

/** Everything the selected stack can do now, by the same plan a click follows. */
export function marksFor(view: BattleView, unit: CombatantView, skillsOf: SkillsOf): Marks {
  const { width, height, walls } = view.field;
  const marks: Marks = { reach: [], targets: [], rangedTargets: [], breachCells: [] };
  if (unit.done) return marks;
  const skills = skillsOf(unit);
  const field = walkField(view, unit, skills);
  const steps = stepsLeft(view, unit, skills);
  field.forEach((n, i) => {
    if (n > 0 && n <= steps) marks.reach.push({ x: i % width, y: Math.floor(i / width) });
  });
  for (const foe of view.combatants) {
    if (foe.side === unit.side) continue;
    const plan = planFor(view, unit, foe.at, skillsOf);
    if (plan.kind === "melee") marks.targets.push(foe.unit);
    else if (plan.kind === "ranged") marks.rangedTargets.push(foe.unit);
  }
  if (skills.breaks && !unit.struck) {
    for (let i = 0; i < width * height; i++) {
      const cell = { x: i % width, y: Math.floor(i / width) };
      if ((walls?.[i] ?? 0) !== 0 && planFor(view, unit, cell, skillsOf).kind === "breach") marks.breachCells.push(cell);
    }
  }
  return marks;
}

/** Whether a stack has something left to do on the field this turn. */
export function isReady(view: BattleView, unit: CombatantView, skillsOf: SkillsOf): boolean {
  if (unit.done) return false;
  if (unit.moves > 0) return true;
  if (!mayStrike(unit)) return false;
  const m = marksFor(view, unit, skillsOf);
  return m.targets.length + m.rangedTargets.length + m.breachCells.length > 0;
}

/** The health of a whole stack. */
export const healthOf = (c: CombatantView | undefined): number => (c ? Math.max(0, c.figures * Math.max(1, c.hits) - c.wounds) : 0);

/** A figure's chance to block one hit, in percent, before anything that changes it (CMB-07). */
const BLOCK = 30;

/** The health a strike takes on average: every figure rolls its hits, and the target's armour blocks some of each roll. */
export function expectedLoss(figures: number, strength: number, chance: number, defence: number): number {
  const spread = (n: number, percent: number): number[] => {
    let row = [1];
    for (let i = 0; i < n; i++) {
      const next = new Array<number>(row.length + 1).fill(0);
      row.forEach((p, k) => {
        next[k]! += p * (1 - percent / 100);
        next[k + 1]! += (p * percent) / 100;
      });
      row = next;
    }
    return row;
  };
  const hits = spread(Math.max(0, strength), Math.min(100, Math.max(0, chance)));
  const blocks = spread(Math.max(0, defence), BLOCK);
  let mean = 0;
  hits.forEach((p, h) => blocks.forEach((q, b) => (mean += p * q * Math.max(0, h - b))));
  return mean * figures;
}

/** Who struck whom in one step of the battle; several stacks may strike the same one. */
export interface Strike {
  by: number;
  target: number;
  ranged: boolean;
}

/**
 * Who of side `side` struck whom between two views. The core reports the opponent's whole turn as one step, so the page
 * reads it from what changed: a stack that struck this turn, a shot less, and which enemy beside it (or in the open) was hurt.
 * `wholeTurn` is false for one act of a rival: only a stack that had not struck before it can have done so in it.
 */
export function strikesBetween(before: BattleView, after: BattleView, side: number, wholeTurn = true): Strike[] {
  const out: Strike[] = [];
  const mine = before.combatants.filter((c) => c.side !== side);
  const now = new Map(after.combatants.map((c) => [c.unit, c]));
  const hurt = (c: CombatantView): boolean => healthOf(now.get(c.unit)) < healthOf(c);
  for (const was of before.combatants) {
    const foe = now.get(was.unit);
    if (was.side !== side || !foe?.struck || (!wholeTurn && was.struck)) continue;
    const pick = (list: CombatantView[], from: Cell): CombatantView | undefined =>
      [...list].sort((a, b) => Number(hurt(b)) - Number(hurt(a)) || gap(from, a.at) - gap(from, b.at) || a.unit - b.unit)[0];
    const beside = foe.ammo < was.ammo ? [] : mine.filter((c) => isAdjacent(foe.at, now.get(c.unit)?.at ?? c.at));
    const target = pick(beside, foe.at) ?? pick(mine.filter(hurt), foe.at);
    if (target) out.push({ by: foe.unit, target: target.unit, ranged: beside.length === 0 });
  }
  return out;
}

export interface Stage {
  view: BattleView;
  strikes: Strike[];
}

/** The opponent's turn as steps the eye can follow: first everybody walks, then blow after blow, one target at a time. */
export function stagesOf(before: BattleView, after: BattleView, side: number): Stage[] {
  const strikes = strikesBetween(before, after, side);
  const now = new Map(after.combatants.map((c) => [c.unit, c]));
  const walked = before.combatants.map((c) => (c.side === side ? { ...c, at: now.get(c.unit)?.at ?? c.at } : c));
  const acting = (combatants: CombatantView[]): BattleView => ({ ...before, active: side, combatants });
  const out: Stage[] = [];
  if (walked.some((c, i) => !same(c.at, before.combatants[i]!.at))) out.push({ view: acting(walked), strikes: [] });
  let shown = walked;
  for (const target of [...new Set(strikes.map((s) => s.target))]) {
    const blow = strikes.filter((s) => s.target === target);
    const touched = new Set([target, ...blow.map((s) => s.by)]);
    shown = shown.flatMap((c) => (touched.has(c.unit) ? (now.has(c.unit) ? [now.get(c.unit)!] : []) : [c]));
    out.push({ view: acting(shown), strikes: blow });
  }
  return out;
}
