// The Armies screen (UI-02, UI-06, ITM-05, HER-04; T-110, T-887, UX-19). Units: the roster by stack with
// each unit's numbers and its orders (go to, patrol or wake, disband), sorted and filtered. Heroes &
// items: heroes, vault, Anvil and the item designer (heroes-items.tsx).
import { useEffect, useState } from "react";
import { builders, type ArmiesView, type ArmyUnit, type Command, type DesignerView, type ItemDesign, type QuoteView, type SessionReply } from "client-sdk";
import { english, formatNumber, getLocale } from "i18n";
import { useLocale } from "./use-locale";
import data from "./armies-data.json";
import { ConfirmDialog } from "./confirm-dialog";
import { nameOf } from "./content-names";
import { HeroesItems, ItemLine, itemName } from "./heroes-items";
import { ItemDesignerView } from "./item-designer";
import { Panel } from "./panel-frame";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import screenKeys from "./screen-hotkeys.json";
import { typingTarget } from "./keymap";
import { SkinImage, levelBadgeKeys } from "./skin-image";
import { SubLayer } from "./sub-dialog";
import { HealthBar, UnitChips, Upkeep, badgeLevel, rankOf, UnitPicture } from "./unit-numbers";
import { unitOrder } from "./unit-orders";

/** What the screen shows: the armies view and, when the core has a forge for the wizard, the designer's. */
export interface ArmiesData {
  armies: ArmiesView;
  designer: DesignerView | null;
}

export const ARMIES_TAB_TOKENS = ["units", "gear"] as const;
export type ArmiesTab = (typeof ARMIES_TAB_TOKENS)[number];

export const ARMIES_SORT_TOKENS = ["location", "name", "moves", "hp", "upkeep", "level"] as const;
export type ArmiesSort = (typeof ARMIES_SORT_TOKENS)[number];

const [TAB_UNITS, TAB_GEAR] = ARMIES_TAB_TOKENS;
const [SORT_LOCATION] = ARMIES_SORT_TOKENS;

const ARMY_STATUS_TOKENS = ["idle", "wait", "done", "sentry", "patrol", "explore", "goto", "build_road", "auto_road", "purify", "spent"] as const;
const LEVEL_BADGE_CLASS_TOKENS = ["unit-level-badge"] as const;
/** The standing orders Wake ends. */
const STANDING_TOKENS: readonly string[] = ["sentry", "patrol", "explore", "goto", "build_road", "auto_road", "purify"];
const ORDER_TOKENS = { wake: "Clear", patrol: "Patrol", sentry: "Sentry" } as const;
/** How far a stack may stand from a garrisoned city to be "near" it, in tiles. */
const NEAR_TILES = 8;

const PLANE_LABEL_KEYS = ["ui/plane/0", "ui/plane/1"] as const;
const PLANE_IDS = [0, 1] as const;

const SORT_LABEL_KEYS: Record<ArmiesSort, string> = {
  location: "ui/armies/sort-location",
  name: "ui/armies/sort-name",
  moves: "ui/armies/sort-moves",
  hp: "ui/armies/sort-hp",
  upkeep: "ui/armies/sort-upkeep",
  level: "ui/armies/sort-level",
};

const STATUS_LABEL_KEYS: Record<(typeof ARMY_STATUS_TOKENS)[number], string> = {
  idle: "ui/armies/status/idle",
  wait: "ui/armies/status/wait",
  done: "ui/armies/status/done",
  sentry: "ui/armies/status/sentry",
  patrol: "ui/armies/status/patrol",
  explore: "ui/armies/status/explore",
  goto: "ui/armies/status/goto",
  build_road: "ui/armies/status/build-road",
  auto_road: "ui/armies/status/auto-road",
  purify: "ui/armies/status/purify",
  spent: "ui/armies/status/spent",
};

const TYPING_TAG_TOKENS = ["INPUT", "SELECT", "TEXTAREA"] as const;
const ARMIES_UI_TOKENS = ["disband"] as const;

/** Whether a unit is currently idle (ready for orders with moves remaining). */
export function isUnitIdle(unit: Pick<ArmyUnit, "status" | "moves_left">): boolean {
  return unit.status === ARMY_STATUS_TOKENS[0] || (unit.status === ARMY_STATUS_TOKENS[1] && unit.moves_left > 0);
}

/** Whether a unit is currently on a standing order (sentry, patrol, explore, goto, build_road, auto_road, purify). */
export function isUnitStanding(unit: Pick<ArmyUnit, "status">): boolean {
  return STANDING_TOKENS.includes(unit.status);
}

/** Whether a unit is currently below its maximum HP. */
export function isUnitDamaged(unit: Pick<ArmyUnit, "hp" | "max_hp" | "card">): boolean {
  const hp = unit.card?.hp ?? unit.hp;
  const maxHp = unit.card?.max_hp ?? unit.max_hp;
  return maxHp > 0 && hp < maxHp;
}

/** Formats half movement points cleanly (e.g. `4` -> `"2"`, `3` -> `"1.5"`). */
export function formatMoves(halfPoints: number): string {
  return formatNumber(halfPoints / 2, getLocale().id);
}

/** Computes stable human-readable names ("Spearman 1", "Spearman 2", or "Spearman" if alone). */
export function buildUnitNames(units: readonly Pick<ArmyUnit, "id" | "record">[]): Map<number, string> {
  const kindCount = new Map<string, number>();
  for (const u of units) if (u.record) kindCount.set(u.record, (kindCount.get(u.record) ?? 0) + 1);
  const seenKind = new Map<string, number>();
  const names = new Map<number, string>();
  for (const u of units) {
    if (!u.record) {
      names.set(u.id, english.t("ui/unit/unknown"));
      continue;
    }
    const base = nameOf(u.record);
    if ((kindCount.get(u.record) ?? 0) < 2) {
      names.set(u.id, base);
      continue;
    }
    const n = (seenKind.get(u.record) ?? 0) + 1;
    seenKind.set(u.record, n);
    names.set(u.id, `${base} ${n}`);
  }
  return names;
}

export interface ArmiesFilterOptions {
  idleOnly?: boolean;
  standingOnly?: boolean;
  heroesOnly?: boolean;
  damagedOnly?: boolean;
  plane?: number | null;
  query?: string;
  unitNames?: ReadonlyMap<number, string>;
}

/** Filters unit rows by idle status, standing orders, hero status, damaged status, plane, and optional search query. */
export function filterUnits(units: readonly ArmyUnit[], opts: ArmiesFilterOptions): ArmyUnit[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  return units.filter((u) => {
    if (opts.idleOnly && !isUnitIdle(u)) return false;
    if (opts.standingOnly && !isUnitStanding(u)) return false;
    if (opts.heroesOnly && !u.hero) return false;
    if (opts.damagedOnly && !isUnitDamaged(u)) return false;
    if (opts.plane != null && u.plane !== opts.plane) return false;
    if (!q) return true;
    const name = (opts.unitNames?.get(u.id) ?? (u.record ? nameOf(u.record) : "")).toLowerCase();
    const record = (u.record ?? "").toLowerCase();
    const city = (u.city ?? "").toLowerCase();
    const status = statusText(u.status).toLowerCase();
    return name.includes(q) || record.includes(q) || city.includes(q) || status.includes(q);
  });
}

function totalUpkeepScore(u: Pick<ArmyUnit, "upkeep" | "food_upkeep" | "mana_upkeep">): number {
  return u.upkeep + u.food_upkeep + u.mana_upkeep;
}

/** Sorts unit rows by the chosen column, with unit ID as tie-breaker. */
export function sortUnits(units: readonly ArmyUnit[], sort: ArmiesSort, names: ReadonlyMap<number, string>): ArmyUnit[] {
  const nameOfUnit = (id: number): string => names.get(id) ?? "";
  return [...units].sort((a, b) => {
    let diff = 0;
    switch (sort) {
      case "location":
        diff = a.plane - b.plane || a.y - b.y || a.x - b.x;
        break;
      case "name":
        diff = nameOfUnit(a.id).localeCompare(nameOfUnit(b.id));
        break;
      case "moves":
        diff = b.moves_left - a.moves_left;
        break;
      case "hp":
        diff = b.hp - a.hp || b.max_hp - a.max_hp;
        break;
      case "upkeep":
        diff = totalUpkeepScore(b) - totalUpkeepScore(a);
        break;
      case "level":
        diff = b.xp - a.xp;
        break;
    }
    return diff !== 0 ? diff : a.id - b.id;
  });
}

export interface StackGroup {
  key: string;
  plane: number;
  x: number;
  y: number;
  city: string | null;
  units: ArmyUnit[];
}

/** Groups units by their `(plane, x, y)` tile in the order of first appearance. */
export function groupByStack(units: readonly ArmyUnit[]): StackGroup[] {
  const groups: StackGroup[] = [];
  const byKey = new Map<string, StackGroup>();
  for (const u of units) {
    const key = `${u.plane}:${u.x}:${u.y}`;
    let group = byKey.get(key);
    if (!group) {
      group = { key, plane: u.plane, x: u.x, y: u.y, city: u.city, units: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.units.push(u);
  }
  return groups;
}

function planeText(plane: number): string {
  return english.t(PLANE_LABEL_KEYS[plane] ?? PLANE_LABEL_KEYS[0]);
}

function statusText(status: string): string {
  const key = (STATUS_LABEL_KEYS as Record<string, string>)[status];
  return key ? english.t(key) : english.t("ui/armies/status/spent");
}

/** Where a stack stands, in words: its city, the garrisoned city near it, or on the march. */
export function stackPlace(stack: StackGroup, all: readonly StackGroup[]): string {
  const plane = planeText(stack.plane);
  if (stack.city) return english.t("ui/armies/stack-city", { city: stack.city, plane });
  const away = (o: StackGroup): number => Math.max(Math.abs(o.x - stack.x), Math.abs(o.y - stack.y));
  const near = all.filter((o) => o.city && o.plane === stack.plane && away(o) <= NEAR_TILES).sort((a, b) => away(a) - away(b))[0];
  return near ? english.t("ui/armies/stack-near", { city: near.city!, plane }) : english.t("ui/armies/stack-land", { plane });
}

/** The dialog's text for one answer of the full-vault decision. */
function overflowLabel(option: string, view: ArmiesView): string {
  if (option === data.discard) return english.t("ui/armies/overflow-discard");
  if (option.startsWith(data.equip)) {
    const hero = view.heroes.find((h) => `${h.id}` === option.slice(data.equip.length));
    return english.t("ui/armies/overflow-equip", { hero: hero?.record ? nameOf(hero.record) : english.t("ui/unit/unknown-hero") });
  }
  const item = view.items.find((i) => `${i.id}` === option.slice(data.drop.length));
  return english.t("ui/armies/overflow-drop", { item: item ? itemName(item) : english.t("ui/armies/slot-empty") });
}

/** One unit of the roster: who, how strong, what it does, and its orders. */
function ArmyRow({
  unit,
  name,
  active,
  ctx,
  onGoTo,
  onOpenUnit,
  onDisband,
}: {
  unit: ArmyUnit;
  name: string;
  active: boolean;
  ctx: PanelContext;
  onGoTo?(unit: number): void;
  onOpenUnit?(unit: number): void;
  onDisband(): void;
}) {
  const card = unit.card;
  const badge = card ? badgeLevel(card) : unit.level;
  return (
    <li className="army-unit-row" data-unit={unit.id} data-active={active ? "" : undefined}>
      <button type="button" className="army-unit-main" disabled={!onOpenUnit} title={english.t("ui/stack/info", { name })} onClick={() => onOpenUnit?.(unit.id)}>
        <UnitPicture className="army-unit-icon" size={44} record={unit.record} />
        <span className="army-unit-text">
          <span className="army-unit-head">
            <strong className="army-unit-name">{name}</strong>
            <span className="army-level-badge">
              {badge >= 1 ? <SkinImage className={LEVEL_BADGE_CLASS_TOKENS[0]} size={14} keys={levelBadgeKeys(badge)} /> : null}
              {card ? rankOf(card) : unit.level_label ? nameOf(unit.level_label) : english.t("ui/armies/level-recruit")}
            </span>
            <span className="army-status-badge" data-status={unit.status}>
              {statusText(unit.status)}
            </span>
          </span>
          {card ? <HealthBar hp={card.hp} max={card.max_hp} /> : null}
          <span className="army-unit-stats">
            {card ? <UnitChips card={card} /> : null}
            <Upkeep upkeep={{ gold: unit.upkeep, food: unit.food_upkeep, mana: unit.mana_upkeep }} />
          </span>
        </span>
      </button>
      <div className="army-unit-actions">
        <button type="button" className="army-goto-btn" onClick={() => onGoTo?.(unit.id)}>
          {english.t("ui/armies/go-to")}
        </button>
        {STANDING_TOKENS.includes(unit.status) ? (
          <button type="button" data-order="wake" onClick={() => void ctx.run(unitOrder(ORDER_TOKENS.wake, unit.id))}>
            {english.t("ui/armies/wake")}
          </button>
        ) : (
          <>
            <button type="button" data-order="sentry" onClick={() => void ctx.run(unitOrder(ORDER_TOKENS.sentry, unit.id))}>
              {english.t("ui/armies/sentry")}
            </button>
            <button type="button" data-order="patrol" onClick={() => void ctx.run(unitOrder(ORDER_TOKENS.patrol, unit.id))}>
              {english.t("ui/armies/patrol")}
            </button>
          </>
        )}
        <button type="button" data-order="disband" className="army-disband-btn" onClick={onDisband}>
          {english.t("ui/armies/disband")}
        </button>
      </div>
    </li>
  );
}

export interface ArmiesProps {
  data: ArmiesData;
  ctx: PanelContext;
  quote(design: ItemDesign): Promise<QuoteView | null>;
  onClose?(): void;
  onGoTo?(unitId: number): void;
  onOpenUnit?(unitId: number): void;
  initialTab?: ArmiesTab;
  /** Opens with the item designer (the spellbook's way in, B-19). */
  forge?: boolean;
}

export function ArmiesScreenView({
  data: { armies: view, designer },
  ctx,
  quote,
  onClose,
  onGoTo,
  onOpenUnit,
  initialTab = TAB_UNITS,
  forge = false,
}: ArmiesProps) {
  useLocale();
  const [tab, setTab] = useState<ArmiesTab>(forge ? TAB_GEAR : initialTab);
  const [designing, setDesigning] = useState(forge);
  const [disbanding, setDisbanding] = useState<ArmyUnit | undefined>();
  const [gearBusy, setGearBusy] = useState(false);
  const [scrollIndex, setScrollIndex] = useState(0);
  const [sort, setSort] = useState<ArmiesSort>(SORT_LOCATION);
  const [idleOnly, setIdleOnly] = useState(false);
  const [standingOnly, setStandingOnly] = useState(false);
  const [heroesOnly, setHeroesOnly] = useState(false);
  const [damagedOnly, setDamagedOnly] = useState(false);
  const [planeFilter, setPlaneFilter] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const vault = view.items.filter((i) => i.holder === null);
  const totalFood = view.units.reduce((sum, u) => sum + u.food_upkeep, 0);
  const totalMana = view.units.reduce((sum, u) => sum + u.mana_upkeep, 0);
  const canForge = Boolean(designer?.open);
  const unitNames = buildUnitNames(view.units);
  const nameOfUnit = (id: number): string => unitNames.get(id) ?? english.t("ui/unit/unknown");
  const filtered = filterUnits(view.units, { idleOnly, standingOnly, heroesOnly, damagedOnly, plane: planeFilter, query, unitNames });
  const hasUnitFilters = idleOnly || standingOnly || heroesOnly || damagedOnly || planeFilter !== null || query.trim() !== "";
  const sorted = sortUnits(filtered, sort, unitNames);
  const stacks = groupByStack(sorted);
  const allStacks = groupByStack(view.units);
  const clampedScroll = sorted.length === 0 ? 0 : Math.min(scrollIndex, sorted.length - 1);
  const activeUnitId = sorted[clampedScroll]?.id;
  const armiesKeysActive = !designing && !disbanding && !gearBusy && !view.overflow;

  useEffect(() => {
    if (!armiesKeysActive || tab !== TAB_UNITS) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (typingTarget(event.target as { tagName?: string; isContentEditable?: boolean } | null)) return;
      const key = event.key.toLowerCase();
      if (key === screenKeys.armies.up || event.key === "ArrowUp") {
        event.preventDefault();
        setScrollIndex((i) => Math.max(0, i - 1));
      } else if (key === screenKeys.armies.down || event.key === "ArrowDown") {
        event.preventDefault();
        setScrollIndex((i) => Math.min(Math.max(0, sorted.length - 1), i + 1));
      } else if (event.key === "Enter" && activeUnitId !== undefined && onGoTo) {
        event.preventDefault();
        onGoTo(activeUnitId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [armiesKeysActive, tab, sorted.length, activeUnitId, onGoTo]);

  return (
    <Panel
      role="region"
      id="armies-screen"
      className="armies-screen"
      size="l"
      title={english.t("ui/armies/title")}
      onClose={onClose}
      closeKey={armiesKeysActive}
      footer={
        <>
          {onClose ? (
            <button
              type="button"
              aria-keyshortcuts={armiesKeysActive ? (tab === TAB_GEAR ? screenKeys.items.ok : screenKeys.armies.ok) : undefined}
              onClick={onClose}
            >
              {english.t("ui/button/ok")}
            </button>
          ) : null}
          {ctx.message ? <p id="armies-message">{ctx.message}</p> : null}
        </>
      }
    >
      <div className="armies-top-bar">
        <p id="armies-upkeep">{english.t("ui/armies/upkeep-summary", { gold: view.upkeep, food: totalFood, mana: totalMana })}</p>
      </div>

      <div className="armies-tabs" role="tablist" aria-label={english.t("ui/armies/tabs-label")}>
        <button type="button" role="tab" data-tab={TAB_UNITS} aria-selected={tab === TAB_UNITS} onClick={() => setTab(TAB_UNITS)}>
          {english.t("ui/armies/tab-units", { count: view.units.length })}
        </button>
        <button
          type="button"
          role="tab"
          data-tab={TAB_GEAR}
          aria-selected={tab === TAB_GEAR}
          aria-keyshortcuts={armiesKeysActive ? screenKeys.armies.items : undefined}
          onClick={() => setTab(TAB_GEAR)}
        >
          {english.t("ui/armies/tab-gear", { count: view.heroes.length + vault.length })}
        </button>
      </div>

      {tab === TAB_UNITS ? (
        <section id="armies-units-section" className="armies-units-section">
          <div className="armies-toolbar">
            <div className="armies-filters">
              <label className="armies-check">
                <input
                  id="armies-filter-idle"
                  type="checkbox"
                  checked={idleOnly}
                  onChange={(e) => {
                    setIdleOnly(e.currentTarget.checked);
                    setScrollIndex(0);
                  }}
                />
                {english.t("ui/armies/filter-idle")}
              </label>
              <label className="armies-check">
                <input
                  id="armies-filter-standing"
                  type="checkbox"
                  checked={standingOnly}
                  onChange={(e) => {
                    setStandingOnly(e.currentTarget.checked);
                    setScrollIndex(0);
                  }}
                />
                {english.t("ui/armies/filter-standing")}
              </label>
              <label className="armies-check">
                <input
                  id="armies-filter-heroes"
                  type="checkbox"
                  checked={heroesOnly}
                  onChange={(e) => {
                    setHeroesOnly(e.currentTarget.checked);
                    setScrollIndex(0);
                  }}
                />
                {english.t("ui/armies/filter-heroes")}
              </label>
              <label className="armies-check">
                <input
                  id="armies-filter-damaged"
                  type="checkbox"
                  checked={damagedOnly}
                  onChange={(e) => {
                    setDamagedOnly(e.currentTarget.checked);
                    setScrollIndex(0);
                  }}
                />
                {english.t("ui/armies/filter-damaged")}
              </label>
              <select
                id="armies-filter-plane"
                aria-label={english.t("ui/armies/filter-plane")}
                value={planeFilter === null ? "" : String(planeFilter)}
                onChange={(e) => {
                  setPlaneFilter(e.currentTarget.value === "" ? null : Number(e.currentTarget.value));
                  setScrollIndex(0);
                }}
              >
                <option value="">{english.t("ui/armies/filter-plane-all")}</option>
                {PLANE_IDS.map((p) => (
                  <option key={p} value={String(p)}>
                    {planeText(p)}
                  </option>
                ))}
              </select>
              <input
                id="armies-search"
                type="search"
                value={query}
                aria-label={english.t("ui/armies/search-label")}
                placeholder={english.t("ui/armies/search-placeholder")}
                onChange={(e) => {
                  setQuery(e.currentTarget.value);
                  setScrollIndex(0);
                }}
              />
              {hasUnitFilters ? (
                <>
                  <span id="armies-count" className="filter-showing-count">
                    {english.t("ui/armies/showing-count", { shown: filtered.length, total: view.units.length })}
                  </span>
                  <button
                    type="button"
                    id="armies-clear-filters"
                    className="filter-clear-btn"
                    onClick={() => {
                      setIdleOnly(false);
                      setStandingOnly(false);
                      setHeroesOnly(false);
                      setDamagedOnly(false);
                      setPlaneFilter(null);
                      setQuery("");
                      setScrollIndex(0);
                    }}
                  >
                    {english.t("ui/armies/clear-filters")}
                  </button>
                </>
              ) : null}
            </div>
            <div className="armies-sort">
              <span className="armies-sort-label">{english.t("ui/armies/sort-label")}</span>
              <div className="armies-sort-buttons" role="group" aria-label={english.t("ui/armies/sort-label")}>
                {ARMIES_SORT_TOKENS.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    data-sort={mode}
                    aria-pressed={sort === mode}
                    onClick={() => {
                      setSort(mode);
                      setScrollIndex(0);
                    }}
                  >
                    {english.t(SORT_LABEL_KEYS[mode])}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {view.units.length === 0 ? (
            <p className="empty-state">{english.t("ui/armies/no-units")}</p>
          ) : sorted.length === 0 ? (
            <p id="armies-no-matches" className="empty-state">{english.t("ui/armies/no-matches")}</p>
          ) : (
            <div id="armies-units" className="armies-roster" data-scroll-index={clampedScroll}>
              {stacks.map((stack) => (
                <section key={stack.key} className="army-stack" data-stack={stack.key}>
                  <header className="army-stack-head">
                    <strong className="army-stack-location">
                      {stackPlace(stack, allStacks)}
                    </strong>
                    <span className="army-stack-count">
                      {stack.units.length === 1
                        ? english.t("ui/armies/stack-count-one")
                        : english.t("ui/armies/stack-count", { count: stack.units.length })}
                    </span>
                  </header>
                  <ul className="army-unit-list">
                    {stack.units.map((u) => (
                      <ArmyRow
                        key={u.id}
                        unit={u}
                        name={nameOfUnit(u.id)}
                        active={u.id === activeUnitId}
                        ctx={ctx}
                        onGoTo={onGoTo}
                        onOpenUnit={onOpenUnit}
                        onDisband={() => setDisbanding(u)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {tab === TAB_GEAR && !(canForge && designing) ? (
        <HeroesItems
          view={view}
          designer={designer}
          ctx={ctx}
          onDesign={() => setDesigning(true)}
          onOpenUnit={onOpenUnit}
          onBusy={setGearBusy}
          keysActive={armiesKeysActive}
        />
      ) : null}
      {tab === TAB_GEAR && canForge && designing && designer ? (
        <SubLayer>
          <ItemDesignerView view={designer} ctx={ctx} quote={quote} onClose={() => setDesigning(false)} />
        </SubLayer>
      ) : null}

      {disbanding ? (
        <SubLayer>
          <ConfirmDialog
            kind={ARMIES_UI_TOKENS[0]}
            prompt={english.t("ui/confirm/disband", { name: nameOfUnit(disbanding.id) })}
            onConfirm={() => {
              const unit = disbanding.id;
              setDisbanding(undefined);
              void ctx.run(builders.UnitDisband({ units: [unit] }));
            }}
            onCancel={() => setDisbanding(undefined)}
          />
        </SubLayer>
      ) : null}
      {view.overflow ? (
        <SubLayer>
          <section role="dialog" aria-modal={true} aria-label={english.t("ui/armies/overflow-label")} id="vault-overflow" className="sub-dialog">
            <header className="sub-dialog-head">
              <h3>{english.t("ui/armies/overflow-label")}</h3>
            </header>
            <div className="sub-dialog-body">
              <ItemLine item={view.overflow} />
              <p>{english.t("ui/armies/overflow", { item: itemName(view.overflow) })}</p>
            </div>
            <div className="sub-dialog-choices">
              {view.overflow.options.map((option) => (
                <button key={option} type="button" data-option={option} onClick={() => void ctx.run(builders.Decide({ decision: view.overflow!.decision, option }))}>
                  {overflowLabel(option, view)}
                </button>
              ))}
            </div>
          </section>
        </SubLayer>
      ) : null}
    </Panel>
  );
}

export interface MountedArmies extends MountedPanel<ArmiesData> {
  /** The next `show` opens the item designer (B-19). */
  openForge(): void;
}

/** Mounts the Armies screen in `host`; `quote` asks the core to price a design for the designer. */
export function mountArmiesScreen(
  host: HTMLElement,
  send: (cmd: Command) => Promise<SessionReply>,
  quote: (design: ItemDesign) => Promise<QuoteView | null>,
  onClose?: () => void,
  onGoTo?: (unitId: number) => void,
  onOpenUnit?: (unitId: number) => void,
): MountedArmies {
  let forge = 0;
  const panel = mountPanel<ArmiesData>(host, send, (data, ctx) => (
    <ArmiesScreenView key={forge} forge={forge > 0} data={data} ctx={ctx} quote={quote} onClose={onClose} onGoTo={onGoTo} onOpenUnit={onOpenUnit} />
  ));
  return {
    ...panel,
    show(view) {
      // Closing forgets the request, so the screen opens on its first tab the next time.
      if (!view) forge = 0;
      panel.show(view);
    },
    openForge() {
      forge += 1;
    },
  };
}
