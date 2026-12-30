// The Cities overview (UI-02, T-829, UX-16): one row per city of the seat, idle ones first, sortable by
// column. A click on a row opens that city's screen; a click on what it produces changes it right here,
// with the same list as the city's own window. The ledger is the core's view (`CitiesOverviewView`).
import { useEffect, useState } from "react";
import { builders, type CitiesOverviewView, type CityBuildInfo, type CityLedgerRow, type CityView, type Command, type SessionReply, type TaxView } from "client-sdk";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import { BuildIcon, BuildPicker, BuildQueue, CurrentProduction } from "./build-picker";
import { isUnitBuild, turnsText } from "./build-reasons";
import { cityLabel, rememberCityName } from "./city-names";
import { cityBuild, cityCancelBuild, cityQueue, citySwapBuild } from "./city-orders";
import { nameOf } from "./content-names";
import { Panel } from "./panel-frame";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import { SubDialog } from "./sub-dialog";
import { TaxRates, halfGold } from "./treasury-screen";
import { wizardRace } from "./wizard-names";

export type CityColumn = "id" | "race" | "population" | "garrison" | "unrest" | "food" | "production" | "gold" | "build";
export type CitiesScreenViewModel = CitiesOverviewView & { tax?: TaxView | null };

const COLUMN_LABELS: Record<CityColumn, string> = {
  id: "ui/cities/col-id",
  race: "ui/cities/col-race",
  population: "ui/cities/col-population",
  garrison: "ui/cities/col-garrison",
  unrest: "ui/cities/col-unrest",
  food: "ui/cities/col-food",
  production: "ui/cities/col-production",
  gold: "ui/cities/col-gold",
  build: "ui/cities/col-build",
};
const columnLabel = (col: CityColumn): string => english.t(COLUMN_LABELS[col]);

const SORT_TOKENS = { none: "none", asc: "ascending", desc: "descending" } as const;

function ariaSort(active: boolean, desc: boolean): "ascending" | "descending" | "none" {
  if (!active) return SORT_TOKENS.none;
  return desc ? SORT_TOKENS.desc : SORT_TOKENS.asc;
}

export const CITY_COLUMN_TOKENS: CityColumn[] = ["id", "race", "population", "garrison", "unrest", "food", "production", "gold", "build"];

/** A city that builds nothing and could. */
export function isIdleCity(row: CityLedgerRow): boolean {
  return row.mine && !row.outpost && !row.build;
}

/** What needs the player first: idle cities, then endless projects, then builds by the turns they take. */
function urgency(row: CityLedgerRow): number | null {
  if (row.outpost) return null;
  if (isIdleCity(row)) return -2;
  if (row.ongoing) return -1;
  return row.turns;
}

function cell(row: CityLedgerRow, col: CityColumn): number | string | null {
  switch (col) {
    case "id":
      return row.name ?? row.id;
    case "race":
      return row.race ?? (row.owner !== null ? (wizardRace(row.owner) ?? null) : null);
    case "population":
      return row.population;
    case "garrison":
      return row.garrison ?? null;
    case "unrest":
      return row.outpost ? null : (row.rebels ?? null);
    case "food":
      return row.outpost ? null : row.food;
    case "production":
      return row.outpost ? null : row.production;
    case "gold":
      return row.outpost ? null : row.gold;
    case "build":
      return urgency(row);
  }
}

/** The order the table opens in: what needs a decision first, the rest as they were founded. */
export function citiesByNeed(rows: CityLedgerRow[]): CityLedgerRow[] {
  const need = (row: CityLedgerRow): number => (isIdleCity(row) ? 0 : row.ongoing ? 1 : 2);
  return [...rows].sort((a, b) => need(a) - need(b) || a.id - b.id);
}

/** The rows ordered by a column (empty cells last), ties by city id; the order flips for `desc`. */
export function sortCities(rows: CityLedgerRow[], col: CityColumn, desc: boolean): CityLedgerRow[] {
  return [...rows].sort((a, b) => {
    const x = cell(a, col);
    const y = cell(b, col);
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
      return a.id - b.id;
    }
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return c !== 0 ? (desc ? -c : c) : a.id - b.id;
  });
}

const SORT_ARROW_TOKENS = { asc: " \u25b2", desc: " \u25bc" } as const;
const ROW_OPEN_GLYPH = "\u203a";
export const CITY_FILTER_TOKENS = ["all", "idle", "attention", "solarius", "lunarius"] as const;
export type CityFilter = (typeof CITY_FILTER_TOKENS)[number];
const [FILTER_ALL, FILTER_IDLE, FILTER_ATTENTION, FILTER_SOLARIUS, FILTER_LUNARIUS] = CITY_FILTER_TOKENS;
const CITY_UI_TOKENS = ["search", "group"] as const;

const FILTER_LABEL_KEYS: Record<CityFilter, string> = {
  all: "ui/cities/filter-all",
  idle: "ui/cities/filter-idle",
  attention: "ui/cities/filter-attention",
  solarius: "ui/plane/0",
  lunarius: "ui/plane/1",
};

/** A city that needs player attention: idle production, starvation, or unrest. */
export function isAttentionCity(row: CityLedgerRow): boolean {
  return isIdleCity(row) || (!row.outpost && (row.food < 0 || (row.rebels ?? 0) > 0));
}

export interface CityFilterOptions {
  filter?: CityFilter;
  query?: string;
}

/** Filters city ledger rows by idle/attention/plane chip and search query (name, race, or build). */
export function filterCities(rows: readonly CityLedgerRow[], opts: CityFilterOptions): CityLedgerRow[] {
  const filter = opts.filter ?? FILTER_ALL;
  const q = (opts.query ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    if (filter === FILTER_IDLE && !isIdleCity(row)) return false;
    if (filter === FILTER_ATTENTION && !isAttentionCity(row)) return false;
    if (filter === FILTER_SOLARIUS && row.plane !== 0) return false;
    if (filter === FILTER_LUNARIUS && row.plane !== 1) return false;
    if (!q) return true;
    const cityName = (row.name ?? cityLabel(row.id)).toLowerCase();
    const race = row.race ? nameOf(row.race).toLowerCase() : "";
    const build = row.build ? nameOf(row.build).toLowerCase() : "";
    return cityName.includes(q) || race.includes(q) || build.includes(q);
  });
}

export interface CitiesSummary {
  cities: number;
  population: number;
  food: number;
  production: number;
  gold: number;
  idle: number;
}

/** Summarizes population, food, production, gold, and idle count across the player's cities in `rows`. */
export function summarizeCities(rows: readonly CityLedgerRow[]): CitiesSummary {
  let cities = 0;
  let population = 0;
  let food = 0;
  let production = 0;
  let gold = 0;
  let idle = 0;
  for (const row of rows) {
    if (!row.mine) continue;
    cities += 1;
    population += row.population;
    food += row.food;
    production += row.production;
    gold += row.gold;
    if (isIdleCity(row)) idle += 1;
  }
  return { cities, population, food, production, gold, idle };
}

function cityNameOf(row: CityLedgerRow): string {
  rememberCityName(row.id, row.name);
  return row.name ?? cityLabel(row.id);
}

function show(row: CityLedgerRow, col: CityColumn): string {
  if (col === "id") return cityNameOf(row);
  const v = cell(row, col);
  if (v === null) return english.t("ui/cities/none");
  if (col === "race") return nameOf(String(v));
  if (col === "population" && row.max_pop !== undefined) return english.t("ui/cities/pop", { now: row.population, max: row.max_pop });
  if (col === "garrison" && row.garrison_limit !== undefined) return english.t("ui/cities/pop", { now: v, max: row.garrison_limit });
  return String(v);
}

/** What a city produces, as the button that changes it. */
function Producing({ row, onChange }: { row: CityLedgerRow; onChange?(): void }) {
  if (row.outpost) return <>{english.t("ui/cities/none")}</>;
  const idle = isIdleCity(row);
  const text = row.build ? english.t("ui/cities/producing", { item: nameOf(row.build), turns: turnsText({ turns: row.turns, ongoing: row.ongoing }) }) : "";
  const inner = (
    <>
      {row.build ? <BuildIcon id={row.build} unit={isUnitBuild(row.build)} size={26} /> : null}
      {idle ? <span className="cities-idle-badge">{english.t("ui/cities/idle-badge")}</span> : <span>{text}</span>}
      {row.queued ? <small className="cities-queued">{english.t("ui/cities/queued", { count: row.queued })}</small> : null}
      {idle && onChange ? <span className="cities-choose">{english.t("ui/cities/choose")}</span> : null}
    </>
  );
  if (!onChange) return <span className="cities-producing">{inner}</span>;
  return (
    <button
      type="button"
      className="cities-producing"
      data-produce={row.id}
      title={english.t("ui/cities/set-production", { city: cityNameOf(row) })}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {inner}
    </button>
  );
}

/** How the table reads and changes one city's production. */
export interface CityProduction {
  city(id: number): Promise<CityView | null>;
  builds(id: number): Promise<CityBuildInfo[] | null>;
  /** Sends one order; the table's own view follows. */
  run(cmd: Command): Promise<void>;
}

const PICKER_KIND_TOKENS = ["production"] as const;

/** The build list of one city over the table: the city's own list and queue. */
function ProductionDialog({ row, production, onClose }: { row: CityLedgerRow; production: CityProduction; onClose(): void }) {
  const [city, setCity] = useState<CityView | undefined>(undefined);
  const [infos, setInfos] = useState<CityBuildInfo[] | undefined>(undefined);
  // The row is new after every order, so the list is read again with it.
  useEffect(() => {
    let live = true;
    void Promise.all([production.city(row.id), production.builds(row.id)]).then(
      ([view, builds]) => {
        if (!live) return;
        setCity(view ?? undefined);
        setInfos(builds ?? undefined);
      },
      () => undefined,
    );
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row]);
  const queue = (items: string[]): void => void production.run(cityQueue(row.id, items));
  return (
    <SubDialog kind={PICKER_KIND_TOKENS[0]} title={english.t("ui/cities/picker-title", { city: cityNameOf(row) })} onClose={onClose}>
      {city ? (
        <>
          <CurrentProduction
            city={city}
            onSwap={() => void production.run(citySwapBuild(row.id))}
            onCancel={() => void production.run(cityCancelBuild(row.id))}
          />
          <BuildQueue city={city} onQueue={queue} onSwap={() => void production.run(citySwapBuild(row.id))} />
          <BuildPicker
            city={city}
            infos={infos}
            onBuild={(item) => void production.run(cityBuild(row.id, item)).then(onClose)}
            onQueue={(item) => queue([...(city.queue ?? []).map((q) => q.id), item])}
          />
        </>
      ) : (
        <p>{english.t("ui/cities/loading")}</p>
      )}
    </SubDialog>
  );
}

export function CitiesScreenView(props: {
  view: CitiesScreenViewModel;
  /** The reply to the last order. */
  message?: string;
  onOpen?(city: number): void;
  onLocate?(city: number): void;
  onClose?(): void;
  onToggleVizier?(on: boolean): void;
  production?: CityProduction;
  /** Sends a new tax rate; without it the rate is only shown. */
  onTax?: PanelContext["run"];
}) {
  useLocale();
  const [sort, setSort] = useState<{ col: CityColumn; desc: boolean } | undefined>(undefined);
  const [picking, setPicking] = useState<number | undefined>(undefined);
  const [filter, setFilter] = useState<CityFilter>(FILTER_ALL);
  const [query, setQuery] = useState("");
  const mine = props.view.cities.filter((row) => row.mine);
  const filtered = filterCities(mine, { filter, query });
  const rows = sort ? sortCities(filtered, sort.col, sort.desc) : citiesByNeed(filtered);
  const picked = mine.find((row) => row.id === picking);
  const summary = summarizeCities(filtered);
  const hasFilters = filter !== FILTER_ALL || query.trim() !== "";
  const tax = props.view.tax;
  return (
    <Panel
      role="region"
      id="cities-screen"
      className="cities-screen"
      size="l"
      title={english.t("ui/cities/title")}
      onClose={props.onClose}
      closeKey={!picked}
      footer={
        <>
          <button type="button" id="cities-close" onClick={props.onClose}>
            {english.t("ui/cities/close")}
          </button>
          {props.message ? <p id="cities-message">{props.message}</p> : null}
        </>
      }
    >
      {tax ? (
        <div className="cities-overview-bar">
          {props.onToggleVizier ? (
            <label className="cities-vizier-toggle">
              <input
                id="cities-vizier-toggle"
                type="checkbox"
                checked={tax.auto_production}
                onChange={(e) => props.onToggleVizier?.(e.currentTarget.checked)}
              />
              <span>
                {english.t("ui/cities/grand-vizier")} <small className="cities-vizier-hint">{english.t("ui/cities/vizier-hint")}</small>
              </span>
            </label>
          ) : null}
          {props.onTax ? (
            <details className="cities-tax">
              <summary id="cities-tax-pill" className="cities-tax-pill">
                {english.t("ui/cities/tax-pill", { gold: halfGold(tax.rate) })}
              </summary>
              <TaxRates tax={tax} ctx={{ run: props.onTax }} />
            </details>
          ) : (
            <span id="cities-tax-pill" className="cities-tax-pill">
              {english.t("ui/cities/tax-pill", { gold: halfGold(tax.rate) })}
            </span>
          )}
        </div>
      ) : null}
      {mine.length > 0 ? (
        <div className="cities-toolbar">
          <div className="cities-filter-chips segmented-control" role={CITY_UI_TOKENS[1]} aria-label={english.t("ui/cities/label")}>
            {CITY_FILTER_TOKENS.map((f) => (
              <button
                key={f}
                type="button"
                className="cities-filter-btn"
                data-filter={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {english.t(FILTER_LABEL_KEYS[f])}
              </button>
            ))}
          </div>
          <div className="cities-search-wrap">
            <input
              id="cities-search"
              type={CITY_UI_TOKENS[0]}
              value={query}
              aria-label={english.t("ui/cities/search-label")}
              placeholder={english.t("ui/cities/search-placeholder")}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
            {hasFilters ? (
              <button
                type="button"
                id="cities-clear-filters"
                className="filter-clear-btn"
                onClick={() => {
                  setFilter(FILTER_ALL);
                  setQuery("");
                }}
              >
                {english.t("ui/cities/clear-filters")}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {summary.cities > 1 ? (
        <div id="cities-summary" className="cities-summary-bar">
          <span>
            {english.t("ui/cities/summary", {
              cities: summary.cities,
              pop: summary.population,
              food: summary.food,
              prod: summary.production,
              gold: summary.gold,
            })}
          </span>
          {summary.idle > 0 ? (
            <button
              type="button"
              className="cities-idle-badge cities-idle-filter-pill"
              onClick={() => setFilter((cur) => (cur === FILTER_IDLE ? FILTER_ALL : FILTER_IDLE))}
            >
              {english.t("ui/cities/summary-idle", { count: summary.idle })}
            </button>
          ) : null}
        </div>
      ) : null}
      {mine.length === 0 ? (
        <p id="cities-empty" className="empty-state">{english.t("ui/cities/empty")}</p>
      ) : rows.length === 0 ? (
        <p id="cities-no-matches" className="empty-state">{english.t("ui/cities/no-matches")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              {CITY_COLUMN_TOKENS.map((col) => {
                const active = sort?.col === col;
                const desc = active && sort.desc;
                return (
                  <th key={col} data-col={col} aria-sort={ariaSort(active, desc)}>
                    <button type="button" className="cities-sort-btn" data-sort={col} onClick={() => setSort({ col, desc: active ? !desc : false })}>
                      {columnLabel(col)}
                      {active ? <span className="cities-sort-arrow" aria-hidden="true">{desc ? SORT_ARROW_TOKENS.desc : SORT_ARROW_TOKENS.asc}</span> : null}
                    </button>
                  </th>
                );
              })}
              <th className="cities-open-col" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                data-city={row.id}
                data-mine={row.mine}
                data-idle={isIdleCity(row) ? "" : undefined}
                tabIndex={0}
                onClick={() => props.onOpen?.(row.id)}
                onKeyDown={(e) => e.key === "Enter" && props.onOpen?.(row.id)}
              >
                {CITY_COLUMN_TOKENS.map((col) => (
                  <td
                    key={col}
                    data-col={col}
                    data-label={columnLabel(col)}
                    data-alert={(col === "unrest" && (row.rebels ?? 0) > 0) || (col === "food" && !row.outpost && row.food < 0) ? "" : undefined}
                  >
                    {col === "build" ? <Producing row={row} onChange={props.production ? () => setPicking(row.id) : undefined} /> : show(row, col)}
                    {col === "id" && (row.plane === 0 || row.plane === 1) ? (
                      <span className="cities-plane-badge" data-plane={row.plane}>
                        {english.t(row.plane === 1 ? "ui/plane/1" : "ui/plane/0")}
                      </span>
                    ) : null}
                  </td>
                ))}
                <td className="cities-row-open">
                  {props.onLocate ? (
                    <button
                      type="button"
                      className="cities-locate-btn"
                      aria-label={english.t("ui/cities/locate-label", { city: cityNameOf(row) })}
                      onClick={(e) => {
                        e.stopPropagation();
                        props.onLocate?.(row.id);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {english.t("ui/cities/locate")}
                    </button>
                  ) : null}
                  <span aria-hidden="true">{`${english.t("ui/cities/open-row")} ${ROW_OPEN_GLYPH}`}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {picked && props.production ? <ProductionDialog row={picked} production={props.production} onClose={() => setPicking(undefined)} /> : null}
    </Panel>
  );
}

export type MountedCities = MountedPanel<CitiesScreenViewModel>;

/** Mounts the Cities screen in `host`; `onOpen` shows a city and `hooks` optionally wires the Grand Vizier, the tax rate and
 * the production of a row. */
export function mountCitiesScreen(
  host: HTMLElement,
  onOpen: (city: number) => void,
  onClose?: () => void,
  hooks?: { send?(cmd: Command): Promise<SessionReply> } & Partial<Pick<CityProduction, "city" | "builds">> & { onLocate?(city: number): void },
): MountedCities {
  const send = hooks?.send ?? ((_cmd: Command): Promise<SessionReply> => Promise.reject(new Error("the Cities screen sends no commands")));
  return mountPanel<CitiesScreenViewModel>(host, send, (view, ctx) => (
    <CitiesScreenView
      view={view}
      message={ctx.message}
      production={hooks?.send && hooks.city && hooks.builds ? { city: hooks.city, builds: hooks.builds, run: ctx.run } : undefined}
      onOpen={onOpen}
      onLocate={hooks?.onLocate}
      onClose={onClose}
      onToggleVizier={
        view.tax && hooks?.send
          ? (on) => void ctx.run(builders.WizardSetAutoProduction({ wizard: view.tax!.wizard, on }))
          : undefined
      }
      onTax={hooks?.send ? ctx.run : undefined}
    />
  ));
}
