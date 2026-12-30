// Unit names by id (B-21): events name a unit by its number, which a player must never read. The page
// notes the units it sees, and a line about one shows its record's name, also after the unit is gone.
import { english } from "i18n";
import { nameOf } from "./content-names";

const records = new Map<number, string>();

/** Remembers the records of the units on show. */
export function rememberUnits(units: readonly { id: number; record?: string | null }[] | undefined): void {
  for (const unit of units ?? []) if (unit.record) records.set(unit.id, unit.record);
}

/** The unit's name, or "A unit" when the page never saw it. */
export function unitLabel(id: number): string {
  const record = records.get(id);
  return record ? nameOf(record) : english.t("ui/unit/unknown");
}

/** Forgets every unit (a new game, tests). */
export function forgetUnits(): void {
  records.clear();
}
