// City names (CTY-01, T-844): the core stores a name per city and the views carry it as an optional `name`.
// This registry keeps the latest name seen for each city id, so any screen (report lines, access list,
// Cities, Tax) can label a city by id. A city without a name reads "City N".
import { english } from "i18n";

const names = new Map<number, string>();

/** Remembers a city's name from a view; a view without a name leaves what is known. */
export function rememberCityName(id: number, name: string | undefined): void {
  if (name) names.set(id, name);
}

/** A city's name, or undefined before one is known. */
export function cityNameOf(id: number): string | undefined {
  return names.get(id);
}

/** The name shown for a city: its name, or "City N" before one is known. */
export function cityLabel(id: number): string {
  return names.get(id) ?? english.t("ui/city/title", { id });
}

/** Forgets every name (tests). */
export function forgetCityNames(): void {
  names.clear();
}
