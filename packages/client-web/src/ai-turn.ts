// How the page presents an AI turn (T-864, SYS-02). The core runs every seat's turn inside one command
// batch, so the reply to the human's end of turn already holds the moves the seat sees (`Moved` events
// of units it does not own). The page replays those tile by tile when Enemy Moves is on, and holds the
// round at the end until a key press when End of Turn Wait is on. Neither setting changes the game.
import type { Event } from "client-sdk";
import type { Toggles } from "ui";

export interface AiMove {
  unit: number;
  x: number;
  y: number;
}

export interface AiTurnPlan {
  /** The moves to replay, in order; empty when Enemy Moves is off. */
  moves: AiMove[];
  /** Whether to hold after the turn until a key press. */
  wait: boolean;
}

/** The moves of units the seat does not own, out of a reply's events. */
export function aiMovesOf(events: readonly Event[], owns: (unit: number) => boolean): AiMove[] {
  const out: AiMove[] = [];
  for (const e of events) if (e.kind.t === "Moved" && !owns(e.kind.unit)) out.push({ unit: e.kind.unit, x: e.kind.x, y: e.kind.y });
  return out;
}

/** What to show for one reply: nothing at all when no AI unit moved; both settings default to on. */
export function aiTurnPlan(events: readonly Event[], toggles: Toggles | undefined, owns: (unit: number) => boolean): AiTurnPlan {
  const seen = aiMovesOf(events, owns);
  if (seen.length === 0) return { moves: [], wait: false };
  return { moves: toggles?.enemy_moves === false ? [] : seen, wait: toggles?.end_of_turn_wait !== false };
}

export interface AiTurnStage {
  /** Shows one move (centres the map on the tile). */
  show(move: AiMove): Promise<void>;
  /** Resolves on the next key press. */
  keyPress(): Promise<void>;
}

/** Plays a plan on a stage: each move in turn, then the wait. */
export async function playAiTurn(plan: AiTurnPlan, stage: AiTurnStage): Promise<void> {
  for (const move of plan.moves) await stage.show(move);
  if (plan.wait) await stage.keyPress();
}
