// Reading a decision row: its components as text or numbers, and the turns left to its deadline.
import type { DecisionRow } from "client-sdk";

/** The values of one component of a decision (empty when it has none). */
export function partOf(row: DecisionRow, key: string): string[] {
  return row.parts.find(([k]) => k === key)?.[1] ?? [];
}

/** The first value of a component as a whole number, or 0. */
export function numberOf(row: DecisionRow, key: string): number {
  const n = Number(partOf(row, key)[0]);
  return Number.isFinite(n) ? n : 0;
}

/** The turns left to a decision's deadline, or undefined when it has none (the countdown of T-111). */
export function turnsLeft(row: DecisionRow): number | undefined {
  return row.deadline > 0 ? Math.max(row.deadline - row.turn, 0) : undefined;
}
