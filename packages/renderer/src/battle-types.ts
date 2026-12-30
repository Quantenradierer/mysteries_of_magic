// Pure battle types, cursor table, and step-change planning shared with the 3D battle renderer and client-web.
import type { BattleView, CombatantView } from "client-sdk";
import type { SkinManifest } from "skins-placeholder";
import { wallCells, type Cell } from "./battle-geometry";
import { unitIdKeyOf } from "./sprites";

const BATTLE_CATEGORY_FALLBACKS: ReadonlyArray<readonly [RegExp, string]> = [
  [/archer|bow|slinger|mage|magician|priest|shaman|warlock|wizard/, "unit/archer/figure"],
  [/cavalry|knight|horse|paladin|centaur|rider|unicorn|nightmare/, "unit/cavalry/figure"],
  [/flyer|drake|dragon|griffin|angel|spirit|pegas|bat|gargoyle|djinn|manticore|cockatrice|wyvern|phoenix|sprite|wraith|efreet/, "unit/flyer/figure"],
  [/ship|galley|trireme|warship|transport/, "unit/ship/figure"],
  [/hero|champion|assassin|commander|ranger|bard|thief|sage|healer|witch|necromancer|paladin|gabriel|lilith/, "unit/hero/figure"],
  [/fantastic|golem|colossus|hydra|behemoth|troll|giant|demon|elemental|basilisk|gorgon/, "unit/fantastic/figure"],
  [/settler|engineer/, "unit/settler/figure"],
];
const DEFAULT_BATTLE_FIGURE = "unit/spearman/figure";
const INFANTRY_BATTLE_FIGURE = "unit/infantry/figure";

/** Resolves candidate sprite keys for a battle combatant: per-unit SVG -> category -> `unit/spearman/figure` (`T-941`). */
export function battleFigureKeys(kind?: string): string[] {
  const keys: string[] = [];
  const own = unitIdKeyOf(kind);
  if (own) keys.push(own);
  if (kind) {
    const tail = kind.replace(/^.*[:/]/, "").toLowerCase();
    const matched = BATTLE_CATEGORY_FALLBACKS.find(([re]) => re.test(tail))?.[1];
    keys.push(matched ?? INFANTRY_BATTLE_FIGURE);
  } else {
    keys.push(INFANTRY_BATTLE_FIGURE);
  }
  keys.push(DEFAULT_BATTLE_FIGURE);
  return [...new Set(keys)];
}

/** City structures overlay on a city battlefield (T-113). */
export interface BattleCityOverlay {
  block?: readonly [number, number, number];
  buildings?: readonly string[];
  /** A Wall of Fire or a Wall of Darkness is on the city. The 3D field draws them round the block. */
  fire?: boolean;
  darkness?: boolean;
}

/** An explicit attack action that produced the step, used when no unit was selected (AI, Auto). */
export interface BattleActionHint {
  kind: "melee" | "ranged";
  unit: number;
  target: number;
}

/** What the page marks on the field beside the view: the selected stack, cells it may step to, stacks it may strike or shoot, and city structures. */
export interface BattleSelection {
  unit?: number;
  reach?: readonly Cell[];
  targets?: readonly number[];
  /** Enemy stacks reachable for a ranged shot by the selected unit (direct manipulation, T-890). */
  rangedTargets?: readonly number[];
  /** Adjacent standing city wall cells the selected stack can breach directly (T-890). */
  breachCells?: readonly Cell[];
  /** True while the page is in Ranged mode: a hovered target shows the bow marker. */
  ranged?: boolean;
  /** Set while aiming a combat spell on the field, so friendly and hostile targets wear distinct rings. */
  cast?: "friendly" | "enemy";
  /** Explicit attack that caused this update, so AI and Auto attacks animate even without selection. */
  action?: BattleActionHint;
  city?: BattleCityOverlay;
  /** The way the hovered act would walk, both ends included. */
  path?: readonly Cell[];
  /** The way the walking stack took to reach this view, both ends included; a walk without one goes straight. */
  walk?: readonly Cell[];
  /** The stacks of the acting side that can still do something. Left out, the whole acting side is marked. */
  ready?: readonly number[];
  /** The side the player leads: its rings and badges are blue and the other side's red. Left out, defenders are blue. */
  mine?: number;
  /** Who struck whom to reach this view; an empty list says that nobody did. Left out, it is guessed from the last targets. */
  strikes?: readonly { by: number; target: number; ranged: boolean }[];
  /** The content ID of each stack's unit (`core:unit/human-spearmen`), by unit instance; picks its own figure. */
  kinds?: ReadonlyMap<number, string>;
  /** Each stack's full figure count (`max_figures`), by unit instance; keeps surviving figures in their original spots and size. */
  maxFigures?: ReadonlyMap<number, number>;
  /** The banner colour of each side's wizard, the defenders first: its figures wear it, as on the map. A side without one wears the side's colour. */
  banners?: readonly [number | undefined, number | undefined];
}

/** Where the battle art comes from: the skin and where its files are served. Without it the field is drawn in flat shapes. */
export interface BattleSkin {
  skin: SkinManifest;
  urls: Readonly<Record<string, string>>;
}

/** The battle keys a skin may supply: ground, props, town, walls and markers, and the units' own figures. */
export function battleKeys(skinKeys: Iterable<string>): string[] {
  return [...skinKeys].filter((k) => k.startsWith("battle/") || k.startsWith("ui/battle/") || /^unit\/[a-z0-9-]+\/figure$/.test(k));
}

/** The placeholder colour of a side's stacks: the defenders (side 0) and the attackers (side 1). */
export function sideColour(side: number): number {
  return side === 0 ? 0x6fa8ff : 0xff7b6b;
}

/** The number over a struck stack: the health it lost, or 0 for a blow that did nothing. */
export const damageText = (health: number): string => (health > 0 ? `-${health}` : "0");

/** The side whose colours a side wears: the player's own side is blue like the defenders, the other one red. */
export const toneOf = (side: number, mine: number | undefined): number => (mine === undefined ? side : side === mine ? 0 : 1);

const healthOf = (c: CombatantView): number => c.figures * Math.max(1, c.hits) - c.wounds;

/** The mouse pointer of each `Hover` kind. */
export const CURSORS = ["default", "move", "crosshair", "crosshair", "not-allowed", "crosshair", "crosshair"] as const;

/** One tween a step from `before` to `view` asks for, planned without a canvas so the tests read it (). */
export interface ChangeEffect {
  kind: "walk" | "melee" | "ranged" | "damage" | "breach";
  /** The walking or struck stack (walk, melee, ranged, damage). */
  unit?: number;
  /** The striking stack's unit ID (melee). */
  by?: number;
  /** The striking stack's cell before the step (melee, ranged). */
  attacker?: Cell;
  /** The walk's start cell (walk). */
  from?: Cell;
  /** The struck stack's cell: its new cell, or its last cell when it fell (melee, ranged, damage). */
  to?: Cell;
  /** Figures lost, wounds gained, or total health lost by the struck stack (damage). */
  lost?: number;
  wounds?: number;
  health?: number;
}

function inferAttacker(before: BattleView, view: BattleView): { unit: CombatantView; ranged: boolean } | undefined {
  for (const now of view.combatants) {
    if (now.side !== before.active) continue;
    const was = before.combatants.find((c) => c.unit === now.unit);
    if (!was) continue;
    if (now.ammo < was.ammo) return { unit: was, ranged: true };
    if (!was.struck && now.struck) return { unit: was, ranged: false };
  }
  for (const was of before.combatants) {
    if (was.side !== before.active || was.struck) continue;
    if (!view.combatants.some((c) => c.unit === was.unit)) return { unit: was, ranged: false };
  }
  return undefined;
}

/**
 * Plans the tweens that explain the step from `before` to `view`: walks, melee and ranged strikes,
 * damage floats and wall breaches. Ranged targets are read from `beforeSel.rangedTargets` as well
 * as `targets`, so shots animate too; an explicit `action` or an inferred active-side strike
 * animates AI, Auto, and remote attacks even without a selection; a lethal strike whose target is
 * already absent from `view.combatants` still plays at its last cell with the damage float ().
 */
export function planChanges(before: BattleView, beforeSel: BattleSelection, view: BattleView, actionOrStrikes?: BattleActionHint | BattleSelection["strikes"]): ChangeEffect[] {
  const effects: ChangeEffect[] = [];
  if (Array.isArray(actionOrStrikes)) {
    for (const { by, target, ranged } of actionOrStrikes) {
      const from = view.combatants.find((c) => c.unit === by) ?? before.combatants.find((c) => c.unit === by);
      const to = view.combatants.find((c) => c.unit === target) ?? before.combatants.find((c) => c.unit === target);
      if (from && to) effects.push({ kind: ranged ? "ranged" : "melee", unit: target, by, attacker: from.at, to: to.at });
    }
    for (const was of before.combatants) {
      const now = view.combatants.find((c) => c.unit === was.unit);
      if (now && (was.at.x !== now.at.x || was.at.y !== now.at.y)) effects.unshift({ kind: "walk", unit: was.unit, from: was.at, to: now.at });
      const health = healthOf(was) - (now ? Math.max(0, healthOf(now)) : 0);
      const lost = was.figures - (now?.figures ?? 0);
      const missed = health <= 0 && actionOrStrikes.some((s) => s.target === was.unit);
      if (health > 0 || missed) effects.push({ kind: "damage", unit: was.unit, to: now?.at ?? was.at, health: Math.max(0, health), ...(lost > 0 ? { lost } : {}) });
    }
    if (wallCells(view.field).length < wallCells(before.field).length) effects.push({ kind: "breach" });
    return effects;
  }
  const action = actionOrStrikes as BattleActionHint | undefined;
  const struck = (target: number): boolean =>
    (beforeSel.targets?.includes(target) ?? false) || (beforeSel.rangedTargets?.includes(target) ?? false);
  const emittedAttackFor = new Set<number>();
  const explicitAttacker = action ? before.combatants.find((c) => c.unit === action.unit) : undefined;
  if (action && explicitAttacker) {
    const targetCell =
      view.combatants.find((c) => c.unit === action.target)?.at ??
      before.combatants.find((c) => c.unit === action.target)?.at;
    if (targetCell) {
      effects.push({ kind: action.kind, unit: action.target, by: explicitAttacker.unit, attacker: explicitAttacker.at, to: targetCell });
      emittedAttackFor.add(action.target);
    }
  }
  const selAttacker = beforeSel.unit === undefined ? undefined : before.combatants.find((c) => c.unit === beforeSel.unit);
  const inferred = !action && !selAttacker ? inferAttacker(before, view) : undefined;

  for (const now of view.combatants) {
    const was = before.combatants.find((c) => c.unit === now.unit);
    if (!was) continue;
    if (was.at.x !== now.at.x || was.at.y !== now.at.y) {
      effects.push({ kind: "walk", unit: now.unit, from: was.at, to: now.at });
    }
    const lost = was.figures - now.figures;
    if (lost > 0 || now.wounds > was.wounds) {
      if (!emittedAttackFor.has(now.unit)) {
        if (selAttacker && selAttacker.unit !== now.unit && struck(now.unit)) {
          const adjacent = Math.abs(selAttacker.at.x - now.at.x) <= 1 && Math.abs(selAttacker.at.y - now.at.y) <= 1;
          effects.push({ kind: adjacent ? "melee" : "ranged", unit: now.unit, by: selAttacker.unit, attacker: selAttacker.at, to: now.at });
        } else if (inferred && inferred.unit.unit !== now.unit && inferred.unit.side !== now.side) {
          const adjacent = Math.abs(inferred.unit.at.x - now.at.x) <= 1 && Math.abs(inferred.unit.at.y - now.at.y) <= 1;
          const kind = inferred.ranged || (!adjacent && inferred.unit.ammo > 0) ? "ranged" : "melee";
          effects.push({ kind, unit: now.unit, by: inferred.unit.unit, attacker: inferred.unit.at, to: now.at });
        }
      }
      effects.push({ kind: "damage", unit: now.unit, to: now.at, lost: lost > 0 ? lost : undefined, wounds: now.wounds - was.wounds });
    }
  }
  for (const target of before.combatants) {
    if (view.combatants.some((c) => c.unit === target.unit)) continue;
    if (emittedAttackFor.has(target.unit)) {
      effects.push({ kind: "damage", unit: target.unit, to: target.at, lost: target.figures });
      continue;
    }
    if (selAttacker && target.unit !== selAttacker.unit && struck(target.unit)) {
      const adjacent = Math.abs(selAttacker.at.x - target.at.x) <= 1 && Math.abs(selAttacker.at.y - target.at.y) <= 1;
      effects.push({ kind: adjacent ? "melee" : "ranged", unit: target.unit, by: selAttacker.unit, attacker: selAttacker.at, to: target.at });
      effects.push({ kind: "damage", unit: target.unit, to: target.at, lost: target.figures });
    } else if (inferred && target.unit !== inferred.unit.unit && target.side !== inferred.unit.side) {
      const adjacent = Math.abs(inferred.unit.at.x - target.at.x) <= 1 && Math.abs(inferred.unit.at.y - target.at.y) <= 1;
      const kind = inferred.ranged || (!adjacent && inferred.unit.ammo > 0) ? "ranged" : "melee";
      effects.push({ kind, unit: target.unit, by: inferred.unit.unit, attacker: inferred.unit.at, to: target.at });
      effects.push({ kind: "damage", unit: target.unit, to: target.at, lost: target.figures });
    }
  }
  if (wallCells(view.field).length < wallCells(before.field).length) effects.push({ kind: "breach" });
  return effects;
}
