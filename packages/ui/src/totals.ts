// The totals strip's numbers (UI-01, T-106b, T-871): gold and mana in the treasury, each with its
// projected per-turn change, and the food the cities make per turn. The core reads the stocks and
// the cities' surplus; the change is the projected income per turn from the core's views.

/** What the strip shows. */
export interface Totals {
  gold: number;
  /** Projected gold per turn (income minus upkeep). */
  goldChange: number;
  mana: number;
  /** Projected mana per turn (power at current shares). */
  manaChange: number;
  /** Food surplus per turn, summed over the seat's cities. */
  food: number;
}

/** The stocks at the start of the turn the strip last saw, to take the next turn's change from. */
export interface TotalsMemory {
  turn: number;
  gold: number;
  mana: number;
}

/** The facts one refresh reads from the core. */
export interface TotalsReading {
  turn: number;
  gold: number;
  mana: number;
  food: number;
  /** Projected gold per turn from the core (Tax Collector net income). */
  goldPerTurn: number;
  /** Projected mana per turn from the core (Magic screen power at current shares). */
  manaPerTurn: number;
}

/**
 * The totals for a reading, and the memory for the next. The memory holds the stocks as the
 * latest turn began. The per-turn changes are the projections from the core, not the historical
 * difference between turn starts.
 */
export function nextTotals(memory: TotalsMemory | undefined, read: TotalsReading): { totals: Totals; memory: TotalsMemory } {
  const next: TotalsMemory = { turn: read.turn, gold: read.gold, mana: read.mana };
  return {
    totals: { gold: read.gold, goldChange: read.goldPerTurn, mana: read.mana, manaChange: read.manaPerTurn, food: read.food },
    memory: next,
  };
}
