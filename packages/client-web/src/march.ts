// When a stack arrives. The costs are the core's own answers; this only counts turns for the preview, and the core
// decides every move.
import type { TileRef } from "client-sdk";

/**
 * In how many turns the stack stands on each tile of its path: 0 is this turn. A step is taken while any point is left,
 * as the core walks it. `costs` holds each step's price, `left` and `full` the points of the slowest unit now and each turn.
 */
export function turnsAlong(costs: readonly number[], left: number, full: number): number[] {
  const turns = [0];
  let turn = 0;
  let points = left;
  for (const cost of costs) {
    if (points <= 0) {
      turn++;
      points = Math.max(1, full);
    }
    points -= cost;
    turns.push(turn);
  }
  return turns;
}

/** The price of each step of a cheapest path: every part of it is a cheapest path too, so the core is asked for each part. */
export async function stepCosts(path: readonly TileRef[], total: number, costTo: (tile: TileRef) => Promise<number | undefined>): Promise<number[]> {
  const inner: (number | undefined)[] = [];
  // One after the other: a click in between is not kept waiting behind a long path's questions.
  for (const tile of path.slice(1, -1)) inner.push(await costTo(tile));
  const sums = [0];
  for (const sum of [...inner, total]) sums.push(Math.max(sums[sums.length - 1]!, sum ?? sums[sums.length - 1]!));
  return sums.slice(1, path.length).map((sum, i) => sum - sums[i]!);
}
