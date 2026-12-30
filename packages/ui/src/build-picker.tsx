// The build list of a city and its queue (UX-08), for the Cities table (UX-16).
// Each row says what the item does, what it costs and how long it takes; a press builds it now, the +
// beside it lines it up. The core says what may be built and what may follow (`CityBuildInfo`).
import { useState } from "react";
import type { BuildOption, CityBuildInfo, CityView, QueueRow } from "client-sdk";
import { english } from "i18n";
import { isUnitBuild, reasonLine, turnsText } from "./build-reasons";
import { nameOf } from "./content-names";
import { helpBuilding, helpUnit } from "./help";
import { SkinImage, buildingIconKeys, resourceIconKeys, unitFigureKeys } from "./skin-image";
import { UnitChips } from "./unit-numbers";

const BUILD_FILTER_TOKENS = ["all", "buildings", "units", "special"] as const;
type BuildFilter = (typeof BUILD_FILTER_TOKENS)[number];
const FILTER_LABEL: Record<BuildFilter, string> = {
  all: "ui/city/filter-all",
  buildings: "ui/city/filter-buildings",
  units: "ui/city/filter-units",
  special: "ui/city/filter-ongoing",
};
const PICKER_CLASS_TOKENS = ["city-build-icon", "city-build-gold", "city-queue-promote"] as const;
const GOLD_TOKENS = ["production"] as const;
const PLUS = "+";

/** One row: a build option with the reasons, when they are there. */
interface PickRow extends BuildOption {
  now: boolean;
  queue: boolean;
  info?: CityBuildInfo;
}

/** The rows of the list: what may be built now, then what may only follow the queue. */
function pickRows(city: Pick<CityView, "builds">, infos: readonly CityBuildInfo[] | undefined): PickRow[] {
  const byId = new Map((infos ?? []).map((i) => [i.id, i]));
  const now = city.builds.map((b): PickRow => {
    const info = byId.get(b.id);
    return { ...b, now: true, queue: info?.queue ?? false, info };
  });
  const listed = new Set(now.map((r) => r.id));
  const later = (infos ?? [])
    .filter((i) => i.queue && !i.now && !i.built && !listed.has(i.id))
    .map((i): PickRow => ({ id: i.id, cost: i.cost, turns: i.turns, ongoing: i.ongoing, unit: i.unit !== null, now: false, queue: true, info: i }));
  return [...now, ...later];
}

function categoryOf(row: PickRow): Exclude<BuildFilter, "all"> {
  if (row.ongoing) return BUILD_FILTER_TOKENS[3];
  return row.unit ? BUILD_FILTER_TOKENS[2] : BUILD_FILTER_TOKENS[1];
}

/** The icon of a building or unit in a list. */
export function BuildIcon({ id, unit, size = 36 }: { id: string; unit: boolean; size?: number }) {
  return <SkinImage className={PICKER_CLASS_TOKENS[0]} size={size} keys={unit ? unitFigureKeys(id) : buildingIconKeys(id)} />;
}

export interface BuildPickerProps {
  city: CityView;
  /** The reasons, once the core has answered; until then the rows show name, cost and turns. */
  infos?: readonly CityBuildInfo[];
  onBuild(item: string): void;
  /** Lines an item up behind the build; without it the list has no +. */
  onQueue?(item: string): void;
}

/** The filters and the list. */
export function BuildPicker({ city, infos, onBuild, onQueue }: BuildPickerProps) {
  const [filter, setFilter] = useState<BuildFilter>(BUILD_FILTER_TOKENS[0]);
  const rows = pickRows(city, infos);
  const shown = filter === BUILD_FILTER_TOKENS[0] ? rows : rows.filter((r) => categoryOf(r) === filter);
  const queue = city.queue ?? [];
  const queuedCounts = new Map<string, number>();
  for (const q of queue) queuedCounts.set(q.id, (queuedCounts.get(q.id) ?? 0) + 1);
  const closed = queue.some((q) => q.ongoing);
  const whyNot = (row: PickRow): string => {
    if (closed) return english.t("ui/city/queue-closed");
    return english.t("ui/city/queue-not", { item: nameOf(row.id) });
  };
  if (rows.length === 0) return null;
  return (
    <div className="city-builds-wrap">
      <div className="city-build-filters" role="group" aria-label={english.t("ui/city/filter-label")}>
        {BUILD_FILTER_TOKENS.map((f) => (
          <button key={f} type="button" data-build-filter={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {english.t(FILTER_LABEL[f])}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="empty-state">{english.t("ui/city/build-empty")}</p>
      ) : (
        <ul className="city-builds-list" aria-label={english.t("ui/city/build-list")}>
          {shown.map((row) => {
            const active = city.build === row.id;
            const queuedCount = queuedCounts.get(row.id) ?? 0;
            const reasons = row.info ? reasonLine(row.info) : "";
            const optionTitle = row.now
              ? active
                ? english.t("ui/city/build-active")
                : english.t("ui/city/queue-promote", { item: nameOf(row.id) })
              : row.queue
                ? english.t("ui/city/queue-add", { item: nameOf(row.id) })
                : whyNot(row);
            return (
              <li key={row.id} className="city-build-row" data-help={row.unit ? helpUnit(row.id) : helpBuilding(row.id)}>
                <button
                  type="button"
                  className="city-build-option"
                  data-build={row.id}
                  data-later={row.now ? undefined : ""}
                  aria-pressed={active}
                  disabled={!row.now && !row.queue}
                  title={optionTitle}
                  onClick={() => (row.now ? onBuild(row.id) : onQueue?.(row.id))}
                >
                  <BuildIcon id={row.id} unit={row.unit} />
                  <span className="city-build-text">
                    <span className="city-build-head">
                      <strong className="city-build-name">{nameOf(row.id)}</strong>
                      {active ? <span className="city-build-active">{english.t("ui/city/build-active")}</span> : null}
                      {row.now ? null : <span className="city-build-active">{english.t("ui/city/queue-after")}</span>}
                      {queuedCount > 0 ? (
                        <span className="city-build-queued">
                          {queuedCount === 1 ? english.t("ui/city/build-queued") : english.t("ui/city/build-queued-count", { count: queuedCount })}
                        </span>
                      ) : null}
                      <span className="city-build-turns">{turnsText(row)}</span>
                      {row.ongoing ? null : (
                        <span className={PICKER_CLASS_TOKENS[1]} title={english.t("ui/city/cost-label", { cost: row.cost })}>
                          <SkinImage size={16} keys={resourceIconKeys(GOLD_TOKENS[0])} />
                          {row.cost}
                        </span>
                      )}
                    </span>
                    {row.info?.unit ? <UnitChips card={row.info.unit} /> : null}
                    {reasons ? <span className="city-build-why">{reasons}</span> : null}
                  </span>
                </button>
                {onQueue ? (
                  <button
                    type="button"
                    className="city-queue-add"
                    data-queue-add={row.id}
                    data-blocked={!row.queue ? "" : undefined}
                    disabled={!row.queue}
                    aria-label={english.t("ui/city/queue-add", { item: nameOf(row.id) })}
                    title={row.queue ? english.t("ui/city/queue-add", { item: nameOf(row.id) }) : whyNot(row)}
                    onClick={() => onQueue(row.id)}
                  >
                    {PLUS}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const QUEUE_GLYPHS = { up: "↑", down: "↓", swap: "⇅", remove: "×" } as const;

function inTurns(row: QueueRow): string {
  if (row.ongoing) return english.t("ui/city/queue-then");
  if (row.turns === null) return english.t("ui/city/turn-never");
  return row.turns === 1 ? english.t("ui/city/queue-in-one") : english.t("ui/city/queue-in", { count: row.turns });
}

/** Controls on the current production item: swap with the first queued item or cancel it (). */
function CurrentBuildTools({ city, onSwap, onCancel }: { city: CityView; onSwap?(): void; onCancel?(): void }) {
  if (!city.build || (!onSwap && !onCancel)) return null;
  const next = (city.queue ?? [])[0];
  const canSwap = next !== undefined && city.builds.some((b) => b.id === next.id);
  const currentName = nameOf(city.build);
  const nextName = next ? nameOf(next.id) : "";
  const swapLabel = next ? english.t("ui/city/build-swap", { current: currentName, next: nextName }) : "";
  const swapTitle = next && !canSwap ? english.t("ui/city/build-swap-blocked", { item: nextName }) : swapLabel;
  return (
    <span className="city-queue-tools">
      {onSwap && next ? (
        <button
          type="button"
          className="city-build-swap"
          disabled={!canSwap}
          data-blocked={!canSwap ? "" : undefined}
          aria-label={swapLabel}
          title={swapTitle}
          onClick={onSwap}
        >
          {QUEUE_GLYPHS.swap}
        </button>
      ) : null}
      {onCancel ? (
        <button
          type="button"
          className="city-build-cancel"
          aria-label={english.t("ui/city/build-cancel", { item: currentName })}
          title={english.t("ui/city/build-cancel", { item: currentName })}
          onClick={onCancel}
        >
          {QUEUE_GLYPHS.remove}
        </button>
      ) : null}
    </span>
  );
}

/** Current production summary card with icon, progress bar, turns left, and swap/cancel tools. */
export function CurrentProduction({
  city,
  onSwap,
  onCancel,
}: {
  city: CityView;
  onSwap?(): void;
  onCancel?(): void;
}) {
  const prodPct = city.build_cost > 0 ? Math.max(0, Math.min(100, Math.round((city.reserve / city.build_cost) * 100))) : 0;
  const paid = city.build !== null && !city.ongoing && city.build_cost > 0 && city.reserve >= city.build_cost;
  const buildLine = !city.build
    ? english.t("ui/city/idle-choose")
    : city.ongoing
      ? english.t("ui/city/now-ongoing", { item: nameOf(city.build) })
      : english.t("ui/city/progress", { item: nameOf(city.build), reserve: city.reserve, cost: city.build_cost });
  const currentUnit = city.build ? (city.builds.find((b) => b.id === city.build)?.unit ?? isUnitBuild(city.build)) : false;
  return (
    <div className="city-current-build" data-idle={city.build ? undefined : ""}>
      <div className="city-production-row">
        {city.build ? <BuildIcon id={city.build} unit={currentUnit} size={36} /> : null}
        <p className="city-production-item">{buildLine}</p>
        <CurrentBuildTools city={city} onSwap={onSwap} onCancel={onCancel} />
      </div>
      {city.build && !city.ongoing ? (
        <div className="city-prod-progress" role="progressbar" aria-label={english.t("ui/city/production-heading")} aria-valuenow={prodPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="city-progress-fill" style={{ width: `${prodPct}%` }} />
        </div>
      ) : null}
      {city.build && !city.ongoing ? (
        <p className="city-production-meta">
          <span>
            {paid ? english.t("ui/city/now-ready") : city.turns === null ? english.t("ui/city/turns-none") : english.t("ui/city/turns", { count: city.turns })}
          </span>
          {paid ? null : <span>{english.t("ui/city/production-each", { amount: city.production })}</span>}
        </p>
      ) : null}
    </div>
  );
}

/** What waits behind the build, in order. Every change sends the whole new list. */
export function BuildQueue({ city, onQueue, onSwap }: { city: CityView; onQueue(items: string[]): void; onSwap?(): void }) {
  const queue = city.queue ?? [];
  const ids = queue.map((q) => q.id);
  const moved = (from: number, to: number): string[] => {
    const next = [...ids];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    return next;
  };
  const units = new Map(city.builds.map((b) => [b.id, b.unit]));
  return (
    <section id="city-queue" className="city-queue" aria-label={english.t("ui/city/queue")}>
      <h4>
        {english.t("ui/city/queue")} {queue.length > 0 ? <small className="city-queue-count">{queue.length}</small> : null}
        {queue.length > 1 ? (
          <button type="button" className="city-queue-clear" aria-label={english.t("ui/city/queue-clear-label")} onClick={() => onQueue([])}>
            {english.t("ui/city/queue-clear")}
          </button>
        ) : null}
      </h4>
      {queue.length === 0 ? (
        <p className="city-queue-empty">{english.t("ui/city/queue-empty")}</p>
      ) : (
        <ol>
          {queue.map((row, i) => {
            const item = nameOf(row.id);
            const isPromote = i === 0 && city.build !== null && onSwap !== undefined;
            const canSwapFirst = isPromote && city.builds.some((b) => b.id === row.id);
            const upDisabled = i === 0 && !canSwapFirst;
            const upLabel = isPromote ? english.t("ui/city/queue-promote", { item }) : english.t("ui/city/queue-up", { item });
            const upTitle = isPromote && !canSwapFirst ? english.t("ui/city/build-swap-blocked", { item }) : upLabel;
            const blockedFirst = isPromote && !canSwapFirst;
            return (
              <li key={`${row.id}#${i}`} data-queued={row.id} data-queue-slot={i + 1} data-blocked={blockedFirst ? "" : undefined}>
                <span className="city-queue-slot" aria-hidden="true">
                  {i + 1}
                </span>
                <BuildIcon id={row.id} unit={units.get(row.id) ?? isUnitBuild(row.id)} size={28} />
                <span className="city-queue-info">
                  <span className="city-queue-name">{item}</span>
                  <span className="city-queue-meta">
                    <span className="city-queue-turns">{inTurns(row)}</span>
                    {!row.ongoing && row.cost > 0 ? (
                      <span className="city-queue-cost" title={english.t("ui/city/cost-label", { cost: row.cost })}>
                        <SkinImage size={14} keys={resourceIconKeys(GOLD_TOKENS[0])} />
                        {row.cost}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="city-queue-tools">
                  <button
                    type="button"
                    className={isPromote ? PICKER_CLASS_TOKENS[2] : undefined}
                    disabled={upDisabled}
                    data-blocked={blockedFirst ? "" : undefined}
                    aria-label={upLabel}
                    title={upTitle}
                    onClick={() => (i === 0 ? onSwap?.() : onQueue(moved(i, i - 1)))}
                  >
                    {QUEUE_GLYPHS.up}
                  </button>
                  <button
                    type="button"
                    disabled={i === queue.length - 1}
                    aria-label={english.t("ui/city/queue-down", { item })}
                    title={english.t("ui/city/queue-down", { item })}
                    onClick={() => onQueue(moved(i, i + 1))}
                  >
                    {QUEUE_GLYPHS.down}
                  </button>
                  <button
                    type="button"
                    aria-label={english.t("ui/city/queue-remove", { item })}
                    title={english.t("ui/city/queue-remove", { item })}
                    onClick={() => onQueue(ids.filter((_, at) => at !== i))}
                  >
                    {QUEUE_GLYPHS.remove}
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
