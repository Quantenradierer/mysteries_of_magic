// The battle panel's commands: one `BattleAct` or `BattleCast` per button (T-045, T-113, T-113a, design).
// The panel names the cells, stacks and spells; the core decides whether the act is legal.
import { acts, builders, type Command, type DecisionRow } from "client-sdk";
import decisionsData from "./decisions-data.json";
import { numberOf } from "./decisions";

/** A battlefield cell as the battle view names it. */
interface At {
  x: number;
  y: number;
}

/** A walk of a stack from `from` to `to`: one step, or along `path` (both ends included). */
export function battleMove(battle: number, unit: number, from: At, to: At, path: readonly At[] = [from, to]): Command {
  return builders.BattleAct({ battle, act: { ...acts.move(unit, from, to), path: path.map(({ x, y }) => ({ x, y })) } as ReturnType<typeof acts.move> });
}

/** The stack strikes the enemy stack `target`. */
export function battleMelee(battle: number, unit: number, target: number): Command {
  return builders.BattleAct({ battle, act: acts.melee(unit, target) });
}

/** The stack attacks the standing wall on `target`. */
export function battleBreach(battle: number, unit: number, target: At): Command {
  return builders.BattleAct({ battle, act: acts.breach(unit, target) });
}

/** The stack fires a ranged shot at the enemy stack `target`. */
export function battleRanged(battle: number, unit: number, target: number): Command {
  return builders.BattleAct({ battle, act: acts.ranged(unit, target) });
}

/** The stack uses Creature Summoning to summon a creature into battle. */
export function battleSummon(battle: number, unit: number): Command {
  return builders.BattleAct({ battle, act: acts.summon(unit) });
}

/** The stack waits for the rest of its side. */
export function battleWait(battle: number, unit: number): Command {
  return builders.BattleAct({ battle, act: acts.wait(unit) });
}

/** The stack is done for this phase. */
export function battleDone(battle: number, unit: number): Command {
  return builders.BattleAct({ battle, act: acts.done(unit) });
}

/** The acting side flees the battle (CMB-04). */
export function battleFlee(battle: number, unit: number): Command {
  return builders.BattleAct({ battle, act: acts.flee(unit) });
}

/** Toggles combat AI control for `side` (CMB-02). */
export function battleAuto(battle: number, side: number): Command {
  return builders.BattleAct({ battle, act: acts.auto(side) });
}

/** Resolves an unstarted battle strategically (defender choice). */
export function battleQuick(battle: number, side: number): Command {
  return builders.BattleAct({ battle, act: acts.quick(side) });
}

/** Casts combat spell `spell` through `unit`, targeting `target` when needed (CMB-15). */
export function battleCast(battle: number, unit: number, spell: string, target: number | null, extraMana = 0): Command {
  return builders.BattleCast({ battle, unit, spell, target, extra_mana: extraMana });
}

/** Finds an open raze/occupy decision for a captured city after battle (CMB-05, T-113a). */
export function conquestPromptOf(rows: readonly DecisionRow[] | null | undefined): { decision: number; city: number } | undefined {
  const row = rows?.find((d) => d.kind === decisionsData.kinds.conquest);
  if (!row) return undefined;
  return { decision: row.id, city: numberOf(row, decisionsData.city) };
}

/** Builds the `Decide` command answering a captured city's raze/occupy prompt. */
export function battleConquestAnswer(decision: number, raze: boolean): Command {
  return builders.Decide({ decision, option: raze ? decisionsData.answers.raze : decisionsData.answers.occupy });
}
