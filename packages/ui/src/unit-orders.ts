// The unit panel's commands (UNT-07, T-044). Every button makes its command through the
// client-sdk builders; the core checks it, the panel only sends it.
import { builders, type Command, type Order, type TileRef } from "client-sdk";

/** The order a unit panel button gives: the `Order` tag itself. */
export type OrderTag = Order["t"];

/** The order for one unit or for the whole active stack (T-842), or undefined when it needs a path and there is none (Go To). */
export function unitOrder(tag: OrderTag, unit: number | number[], path?: TileRef[]): Command | undefined {
  const units = Array.isArray(unit) ? unit : [unit];
  if (units.length === 0) return undefined;
  if (tag === "GoTo") {
    return path ? builders.UnitOrder({ units, order: { t: "GoTo", path } }) : undefined;
  }
  return builders.UnitOrder({ units, order: { t: tag } });
}

/** Next turn: the seat is done with its turn. */
export function endTurn(): Command {
  return builders.EndTurn();
}
