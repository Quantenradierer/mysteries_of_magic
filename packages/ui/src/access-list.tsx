import { createRoot } from "react-dom/client";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import { nameOf } from "./unit-window";
import { cityLabel, rememberCityName } from "./city-names";

/** One city or unit as the list names it. */
export interface AccessPiece {
  id: number;
  x: number;
  y: number;
  plane: number;
  mine: boolean;
  /** The city's name, when it has one (T-844). */
  name?: string;
  /** The city's race name (T-870). */
  race?: string;
  /** The unit's content record ID (`core:unit/...`) so its catalogue name resolves instead of a raw ID (T-933). */
  record?: string;
}

export interface AccessListProps {
  cities: AccessPiece[];
  units: AccessPiece[];
  /** Shows a piece on the map. */
  onFocus(target: { city?: number; unit?: number }): void;
}

const ACCESS_CITY_KEYS = ["ui/access/city", "ui/access/city-no-race"] as const;

function Group(props: { heading: string; pieces: AccessPiece[]; entry: string; focus(piece: AccessPiece): void }) {
  for (const p of props.pieces) if (props.entry === ACCESS_CITY_KEYS[0]) rememberCityName(p.id, p.name);
  return (
    <section aria-label={props.heading}>
      <h3>{props.heading}</h3>
      <ul>
        {props.pieces.map((p) => {
          const resolvedRace = p.race ? nameOf(p.race).trim() : "";
          const key = props.entry === ACCESS_CITY_KEYS[0] && !resolvedRace ? ACCESS_CITY_KEYS[1] : props.entry;
          return (
            <li key={p.id}>
              <button type="button" onClick={() => props.focus(p)}>
                {english.t(key, { id: p.id, name: p.name ?? english.t("ui/access/unnamed"), city: cityLabel(p.id), race: resolvedRace, x: p.x, y: p.y, plane: p.plane, owner: english.t(p.mine ? "ui/access/own" : "ui/access/other") })}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The list as markup. Pure: props in, elements out. */
export function AccessListView(props: AccessListProps) {
  useLocale();
  return (
    <section className="access-list" role="region" aria-label={english.t("ui/access/title")}>
      <h2>{english.t("ui/access/title")}</h2>
      <Group heading={english.t("ui/access/cities")} pieces={props.cities} entry="ui/access/city" focus={(p) => props.onFocus({ city: p.id })} />
      <Group
        heading={english.t("ui/access/units")}
        pieces={props.units.map((u) => ({ ...u, name: u.name ?? (u.record ? nameOf(u.record) : undefined) ?? english.t("ui/access/unnamed") }))}
        entry="ui/access/unit"
        focus={(p) => props.onFocus({ unit: p.id })}
      />
    </section>
  );
}

export interface MountedAccessList {
  /** Shows these pieces (the page calls it after every map refresh). */
  update(pieces: { cities: AccessPiece[]; units: AccessPiece[] }): void;
}

/** Mounts the list in `host`. */
export function mountAccessList(host: HTMLElement, onFocus: AccessListProps["onFocus"]): MountedAccessList {
  const root = createRoot(host);
  return { update: (pieces) => root.render(<AccessListView {...pieces} onFocus={onFocus} />) };
}
