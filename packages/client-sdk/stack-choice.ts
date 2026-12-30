// Who of a stack goes along by default, on the live map and on the online map.
import type { SeatSummary } from "./generated/SeatSummary";

type UnitRow = SeatSummary["units"][number];

/** Told to stay or to do something else: a stack move does not call it off that by itself (TRN-02). "Wait" only means "ask me later". */
const settled = (row: UnitRow): boolean => Boolean(row.standing_order) || (Boolean(row.turn_order) && row.turn_order?.t !== "Wait");

/**
 * The units a fresh selection chooses: the whole stack, except units with an order of their own. A unit without moves is
 * chosen too: a group stays together and waits for it, rather than leaving it behind without a word.
 */
export function defaultChosen(stack: readonly number[], rows: readonly UnitRow[]): number[] {
  const row = new Map(rows.map((r) => [r.id, r]));
  const loose = stack.filter((id) => !row.has(id) || !settled(row.get(id)!));
  if (loose.length > 0) return loose;
  const today = stack.filter((id) => !row.get(id)?.standing_order);
  return today.length > 0 ? today : [...stack];
}
