// What the page works out of the seat's own rows for the sidebar (UX-01, UX-06, UX-11): which units can
// still move, which unit of a stack takes a special order, and how a square is called. Lookups only;
// the core decided every fact.
import type { Reject, SeatSummary, UnitAction } from "client-sdk";
import { english } from "i18n";
import { cityNameOf, type NewsPlace } from "ui";

type UnitRow = SeatSummary["units"][number];

/** Free to act: moves left and no order (TRN-02). */
export const isFree = (row: UnitRow): boolean => row.moves_left > 0 && !row.turn_order && !row.standing_order;
/** Told to wait: it comes up again once no other unit is free. */
export const isWaiting = (row: UnitRow): boolean => row.moves_left > 0 && row.turn_order?.t === "Wait" && !row.standing_order;

/** The units "Next unit" visits: the free ones, else those told to wait. */
export function idleUnits(rows: readonly UnitRow[]): number[] {
  const ready = rows.filter(isFree);
  return (ready.length > 0 ? ready : rows.filter(isWaiting)).map((r) => r.id).sort((a, b) => a - b);
}

export interface StackOrders {
  actions?: UnitAction[];
  actors?: Partial<Record<UnitAction["t"], number[]>>;
  buildBlocker?: Reject;
}

/**
 * The special orders of a stack: each one any of its units can carry out, with the units that would.
 * The chosen units go first; one that is not chosen helps out only when no chosen one can.
 */
export function stackOrders(stack: readonly number[], active: ReadonlySet<number>, rows: readonly UnitRow[]): StackOrders {
  const units = stack.flatMap((id) => rows.find((r) => r.id === id) ?? []);
  const actions: UnitAction[] = [];
  const actors: NonNullable<StackOrders["actors"]> = {};
  for (const action of units.flatMap((u) => u.actions ?? [])) {
    if (actors[action.t]) continue;
    const able = units.filter((u) => u.actions?.some((a) => a.t === action.t));
    const chosen = able.filter((u) => active.has(u.id));
    actions.push(action);
    actors[action.t] = (chosen.length > 0 ? chosen : able).map((u) => u.id);
  }
  return { actions, actors, buildBlocker: units.find((u) => u.build_blocker)?.build_blocker };
}

/** How far a city's name reaches, in squares. */
const NEAR = 6;
const PLANE_KEYS = ["ui/plane/0", "ui/plane/1"] as const;

/** A square in words: near a city the seat knows, else in the wilds of its plane. The map is a ring from west to east. */
export function placeName(at: NewsPlace, cities: readonly (NewsPlace & { id: number })[], width: number): string {
  const far = (c: NewsPlace): number => {
    const dx = Math.abs(c.x - at.x);
    return Math.max(Math.min(dx, Math.max(0, width - dx)), Math.abs(c.y - at.y));
  };
  const nearest = cities.filter((c) => c.plane === at.plane && far(c) <= NEAR).sort((a, b) => far(a) - far(b))[0];
  const name = nearest && cityNameOf(nearest.id);
  return name ? english.t("ui/place/near", { city: name }) : english.t("ui/place/wilds", { plane: english.t(PLANE_KEYS[at.plane === 1 ? 1 : 0]) });
}
