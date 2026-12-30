// The spellbook and research screen (MAG-04, MAG-08, MAG-09, LP-18; T-109a, T-886).
// Two tabs: Spellbook (search, realm/category/castable filters, pinned favourites, active cast
// progress, responsive cards with disabled-Cast reasons) and Research (T-885 picker + current progress).
import { aimText } from "./waiting";
import { useEffect, useState } from "react";
import { builders, type Command, type SessionReply, type SpellRow, type SpellsView } from "client-sdk";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import data from "./magic-data.json";
import keys from "./screen-hotkeys.json";
import { helpSpell } from "./help";
import { rangeFill } from "./range-fill";
import { Panel } from "./panel-frame";
import { SubDialog } from "./sub-dialog";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import {
  CATEGORY_KEY_TOKENS,
  ResearchCards,
  categoryKey,
  categoryLabel,
  realmSlug,
  spellDescription,
  type SpellCategoryKey,
} from "./research-cards";
import { nameOf } from "./unit-window";
import { SkinImage, spellIconKeys } from "./skin-image";

const PLUS_SPELLS: ReadonlySet<string> = new Set(data.plusSpells);
const SPELL_TAB_TOKENS = ["spellbook", "research"] as const;
export type SpellsTab = (typeof SPELL_TAB_TOKENS)[number];

const TAB_LABEL_KEYS: Record<SpellsTab, string> = {
  spellbook: "ui/spells/tab-spellbook",
  research: "ui/spells/tab-research",
};

const LEFT_PAGE_SELECTOR = "spell-page";
const SVG_CAP_TOKENS = ["round"] as const;
const FAV_KEY_PREFIX = "fav-";
const BOOL_TOKENS = ["true"] as const;
const MANA_ADDER_TOKENS = ["mana-adder"] as const;

/** Whether a spell accepts extra mana via the Mana adder (UI-06, T-115d). */
export function isPlusCostSpell(id: string): boolean {
  return PLUS_SPELLS.has(id);
}

/** Mana adder dialog (UI-06, T-115d): slider for extra mana on spells with `+` cost, OK to cast. */
export function ManaAdderView({
  spell,
  mana,
  maxExtra,
  onConfirm,
  onCancel,
}: {
  spell: SpellRow;
  mana: number;
  maxExtra?: number;
  onConfirm(extra: number): void;
  onCancel(): void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== keys.esc) return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  const base = spell.cost ?? 0;
  const limit = maxExtra ?? Math.max(0, mana - base);
  const [extra, setExtra] = useState(0);
  const clamped = Math.min(extra, limit);
  return (
    <SubDialog
      kind={MANA_ADDER_TOKENS[0]}
      title={english.t("ui/spells/mana-adder-title", { spell: nameOf(spell.id) })}
      picture={<SpellIcon id={spell.id} realm={spell.realm} />}
      actions={
        <button type="button" className="primary" onClick={() => onConfirm(clamped)}>
          {english.t("ui/button/ok")}
        </button>
      }
      onClose={onCancel}
    >
      <p>
        <label className="slider-row">
          {english.t("ui/spells/extra-mana-slider")}{" "}
          <input
            type="range"
            min={0}
            max={limit}
            value={clamped}
            style={rangeFill(clamped, 0, limit)}
            aria-label={english.t("ui/spells/extra-mana-slider")}
            onChange={(e) => setExtra(Number(e.target.value))}
          />
        </label>
      </p>
      <p id="mana-adder-total">{english.t("ui/spells/extra-mana", { extra: clamped, total: base + clamped })}</p>
    </SubDialog>
  );
}

/** The spell's own icon, else its realm's; nothing when the skin has neither. */
function SpellIcon({ id, realm }: { id: string; realm: string }) {
  return <SkinImage className="spell-icon" size={34} keys={spellIconKeys(id, realm)} />;
}

/** The categories of the known spells: the realms, in sorted order. */
export function categories(known: SpellRow[] | undefined): string[] {
  return [...new Set((known ?? []).map((s) => s.realm))].sort();
}

/** The known spells of a page in the order the Spell Book Ordering setting asks: view order (Core) or by name (SYS-02). */
export function orderedRows(rows: SpellRow[], coreOrder: boolean): SpellRow[] {
  return coreOrder ? rows : [...rows].sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export interface Castability {
  ok: boolean;
  reason?: string;
}

/** Whether `spell` can be started overland right now, else the concrete reason for the disabled Cast button. */
export function castabilityOf(spell: SpellRow, view: Pick<SpellsView, "mana" | "casting">): Castability {
  if (spell.cost === null) return { ok: false, reason: english.t("ui/spells/reason-combat-only") };
  if (view.casting !== null) return { ok: false, reason: english.t("ui/spells/reason-already-casting", { spell: nameOf(view.casting) }) };
  if (spell.turns === null) return { ok: false, reason: english.t("ui/spells/reason-no-skill") };
  if (view.mana < spell.cost) return { ok: false, reason: english.t("ui/spells/reason-no-mana", { need: spell.cost, have: view.mana }) };
  const targetOk = spell.target_available ?? spell.has_target;
  if (targetOk === false) return { ok: false, reason: english.t("ui/spells/reason-no-target") };
  return { ok: true };
}

export interface SpellFilterOptions {
  query?: string;
  realm?: string;
  category?: SpellCategoryKey | "";
  castableOnly?: boolean;
}

/** Filters known spells by search query (name or ID), realm, category, and castable-now status. */
export function filterSpells(
  known: readonly SpellRow[],
  view: Pick<SpellsView, "mana" | "casting">,
  opts: SpellFilterOptions,
): SpellRow[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  const realm = opts.realm ?? "";
  const category = opts.category ?? "";
  const castableOnly = opts.castableOnly ?? false;
  return known.filter((s) => {
    if (realm && s.realm !== realm) return false;
    if (category && categoryKey(s) !== category) return false;
    if (castableOnly && !castabilityOf(s, view).ok) return false;
    if (q && !nameOf(s.id).toLowerCase().includes(q) && !s.id.toLowerCase().includes(q)) return false;
    return true;
  });
}

function CategoryIcon({ kind }: { kind: SpellCategoryKey }) {
  const glyphs = (): React.ReactElement => {
    switch (kind) {
      case "combat":
        return <path d="M4 12L12 4M9 4h3v3M4 6l2-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap={SVG_CAP_TOKENS[0]} fill="none" />;
      case "city":
        return <path d="M3 13V7l3-2 3 2v6M9 13V5l2-1.5L13 5v8" stroke="currentColor" strokeWidth="1.4" fill="none" />;
      case "unit":
        return <path d="M8 3.5a2 2 0 110 4 2 2 0 010-4zm-4 9c0-2 2-3.5 4-3.5s4 1.5 4 3.5" stroke="currentColor" strokeWidth="1.4" fill="none" />;
      case "global":
        return <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.4" fill="none" />;
      case "summoning":
        return <polygon points="8,2.5 13,13 3,13" stroke="currentColor" strokeWidth="1.4" fill="none" />;
      case "item":
        return <rect x="4" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" fill="none" />;
      default:
        return <path d="M8 2.5l1.6 3.7 3.9.4-3 2.7.9 3.8L8 11.1 4.6 13.1l.9-3.8-3-2.7 3.9-.4z" stroke="currentColor" strokeWidth="1.2" fill="none" />;
    }
  };
  return (
    <svg className="spell-category-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {glyphs()}
    </svg>
  );
}

function SpellCard({
  spell,
  view,
  rarity,
  pinned,
  onCast,
  onToggleFavourite,
  onForge,
}: {
  spell: SpellRow;
  view: Pick<SpellsView, "mana" | "casting">;
  rarity(n: number): string;
  pinned: boolean;
  onCast(s: SpellRow): void;
  onToggleFavourite?(spellId: string): void;
  /** Opens the item designer; a spell that makes items is used there, never cast (B-19). */
  onForge?(): void;
}) {
  const cat = categoryKey(spell);
  const forge = cat === "item";
  const check = castabilityOf(spell, view);
  const spellTitle = nameOf(spell.id);
  const costText =
    spell.cost === null
      ? spell.combat_cost != null
        ? english.t("ui/research/cast-combat", { cost: spell.combat_cost })
        : english.t("ui/spells/combat-only")
      : isPlusCostSpell(spell.id)
        ? english.t("ui/spells/plus-cost", { cost: spell.cost })
        : `${spell.cost}`;
  const turnsText =
    spell.cost === null
      ? english.t("ui/spells/in-battle")
      : spell.turns === null
        ? english.t("ui/spells/never")
        : spell.turns === 1
          ? english.t("ui/research/turn", { turns: spell.turns })
          : english.t("ui/research/turns", { turns: spell.turns });
  return (
    <li className="spell-card" data-spell={spell.id} data-realm={realmSlug(spell.realm)} data-castable={check.ok} data-help={helpSpell(spell.id)}>
      <div className="spell-card-head">
        <span className="spell-card-title">
          <SpellIcon id={spell.id} realm={spell.realm} />
          <CategoryIcon kind={cat} />
          <strong>{spellTitle}</strong>
        </span>
        <span className="spell-card-badges">
          <span className="spell-badge spell-realm-badge">{nameOf(spell.realm)}</span>
          <span className="spell-badge">{rarity(spell.rarity)}</span>
          <span className="spell-badge">{categoryLabel(spell)}</span>
          {onToggleFavourite ? (
            <button
              type="button"
              className="spell-fav-btn"
              aria-pressed={pinned}
              aria-label={english.t(pinned ? "ui/spells/unpin" : "ui/spells/pin", { spell: spellTitle })}
              title={english.t(pinned ? "ui/spells/unpin-tooltip" : "ui/spells/pin-tooltip")}
              onClick={() => onToggleFavourite(spell.id)}
            >
              {pinned ? "\u2605" : "\u2606"}
            </button>
          ) : null}
        </span>
      </div>
      <p className="spell-card-meta">
        {forge ? (
          <span className="spell-cost">{english.t("ui/spells/forge-label")}</span>
        ) : spell.cost === null ? (
          <span className="spell-cost">
            {spell.combat_cost != null
              ? english.t("ui/spells/combat-cost-only", { cost: spell.combat_cost })
              : english.t("ui/spells/combat-only-label")}
          </span>
        ) : (
          <>
            <span>
              {english.t("ui/spells/col-cost")}: <span className="spell-cost">{costText}</span>
            </span>
            {" · "}
            <span>
              {english.t("ui/spells/col-turns")}: <span className="spell-turns">{turnsText}</span>
            </span>
          </>
        )}
      </p>
      <p className="spell-card-desc">{spellDescription(spell.id)}</p>
      <div className="spell-card-actions">
        {forge ? (
          <>
            {onForge ? (
              <button type="button" className="spell-cast-btn" data-forge={spell.id} onClick={onForge}>
                {english.t("ui/spells/forge-open")}
              </button>
            ) : null}
            <span className="spell-cast-reason">{english.t("ui/spells/forge-hint")}</span>
          </>
        ) : (
          <>
            <button type="button" className="spell-cast-btn" disabled={!check.ok} title={check.reason} onClick={() => onCast(spell)}>
              {english.t("ui/spells/cast")}
            </button>
            {check.reason ? <span className="spell-cast-reason">{check.reason}</span> : null}
          </>
        )}
      </div>
    </li>
  );
}

export function SpellsScreenView({
  view,
  ctx,
  onClose,
  onExtraMana,
  coreOrder = true,
  initialTab = SPELL_TAB_TOKENS[0],
  favourites = [],
  onToggleFavourite,
  onForge,
}: {
  view: SpellsView;
  ctx: PanelContext;
  onClose?(): void;
  onExtraMana?(spell: string, extra: number): void;
  /** The Spell Book Ordering toggle: true lists a page in the view's (Core) order, false by name. */
  coreOrder?: boolean;
  /** Active section tab on initial mount (`spellbook` or `research`). */
  initialTab?: SpellsTab;
  /** Pinned favourite spell IDs shown at the top of the spellbook. */
  favourites?: readonly string[];
  onToggleFavourite?(spellId: string): void;
  /** Opens the item designer (B-19). */
  onForge?(): void;
}) {
  useLocale();
  const [tab, setTab] = useState<SpellsTab>(initialTab);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [realmFilter, setRealmFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<SpellCategoryKey | "">("");
  const [castableOnly, setCastableOnly] = useState(false);
  const [adder, setAdder] = useState<SpellRow | undefined>(undefined);

  const known = view.known ?? [];
  const allRealms = categories(known);
  const categoryOptions = CATEGORY_KEY_TOKENS.filter((key) => known.some((s) => categoryKey(s) === key));
  const filtered = filterSpells(known, view, { query, realm: realmFilter, category: categoryFilter, castableOnly });
  const hasSpellFilters = query.trim() !== "" || realmFilter !== "" || categoryFilter !== "" || castableOnly;
  const pages = categories(filtered);
  const favSet = new Set(favourites);
  const pinnedSpells = orderedRows(
    filtered.filter((s) => favSet.has(s.id)),
    coreOrder,
  );
  const left = Math.min(Math.floor(page / 2) * 2, Math.max(Math.floor((pages.length - 1) / 2) * 2, 0));
  const rowsOf = (r: string | undefined): SpellRow[] =>
    orderedRows(
      filtered.filter((s) => s.realm === r),
      coreOrder,
    );
  const rarity = (n: number): string => english.t(data.rarity[n] ?? data.rarity[0]!);
  const cast = (s: SpellRow): void => {
    if (isPlusCostSpell(s.id)) {
      setAdder(s);
      return;
    }
    void ctx.run(builders.SpellCast({ wizard: view.wizard, spell: s.id, extra_mana: 0 }));
  };

  const castCost = view.cast_cost ?? 0;
  const castPct = castCost > 0 ? Math.max(0, Math.min(100, Math.round((view.cast_spent / castCost) * 100))) : 0;
  const researchPct =
    view.research_cost > 0 ? Math.max(0, Math.min(100, Math.round((view.research_spent / view.research_cost) * 100))) : 0;
  const offers = view.offered ?? [];

  return (
    <Panel
      role="region"
      id="spells-screen"
      className="tome"
      size="l"
      title={english.t("ui/spells/book")}
      onClose={onClose}
      closeKey={!adder}
      footer={
        <>
          {onClose ? (
            <button type="button" aria-keyshortcuts={adder ? undefined : keys.esc} onClick={onClose}>
              {english.t("ui/button/ok")}
            </button>
          ) : null}
          {ctx.message ? <p id="spells-message">{ctx.message}</p> : null}
        </>
      }
    >
      <div className="spells-mode-tabs" role="tablist" aria-label={english.t("ui/spells/tabs-label")}>
        {SPELL_TAB_TOKENS.map((t) => (
          <button key={t} type="button" role="tab" data-tab={t} aria-selected={tab === t} onClick={() => setTab(t)}>
            {english.t(TAB_LABEL_KEYS[t])}
          </button>
        ))}
      </div>

      {tab === "research" ? (
        <section id="research-section" className="research-section">
          <h3>{english.t("ui/spells/research")}</h3>
          {view.researching ? (
            <div className="research-current-card" data-spell={view.researching}>
              <p id="research-current">
                {english.t("ui/spells/researching", { spell: nameOf(view.researching), spent: view.research_spent, cost: view.research_cost })}
              </p>
              <div
                className="research-progress"
                role="progressbar"
                aria-label={english.t("ui/spells/research-progress")}
                aria-valuenow={researchPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="research-progress-fill" style={{ width: `${researchPct}%` }} />
              </div>
              <p className="research-meta">
                {view.research_turns == null
                  ? english.t("ui/spells/research-turns-never")
                  : view.research_turns === 1
                    ? english.t("ui/spells/research-turn", { turns: view.research_turns })
                    : english.t("ui/spells/research-turns", { turns: view.research_turns })}
              </p>
              <p className="research-desc">{spellDescription(view.researching)}</p>
              <div className="research-change-row">
                <button type="button" disabled title={english.t("ui/spells/research-change-locked")}>
                  {english.t("ui/spells/research-change")}
                </button>
                <span className="research-change-hint">{english.t("ui/spells/research-change-locked")}</span>
              </div>
            </div>
          ) : (
            <p id="research-current" className="empty-state">{english.t("ui/spells/not-researching")}</p>
          )}
          {offers.length === 0 ? (
            <p id="research-empty">
              {english.t(!view.researching && (view.turn ?? 0) <= 1 ? "ui/spells/turn-one-offers" : "ui/spells/no-offers")}
            </p>
          ) : (
            <ResearchCards
              id="research-offers"
              offers={offers}
              wizard={view.wizard}
              ctx={ctx}
              rarity={rarity}
              researchIncome={view.research_income}
            />
          )}
        </section>
      ) : (
        <section id="spellbook-section" className="spellbook-section">
          {view.casting ? (
            <div id="spells-casting" className="spells-casting-card">
              <div className="spells-casting-head">
                <span className="spells-casting-title-wrap">
                  <span className="spells-casting-badge">{english.t("ui/spells/casting-badge")}</span>
                  <span>
                    {castCost > 0
                      ? english.t("ui/spells/cast-progress-detail", { spell: nameOf(view.casting), spent: view.cast_spent, cost: castCost })
                      : english.t("ui/spells/casting", { spell: nameOf(view.casting), spent: view.cast_spent })}
                  </span>
                  {castCost > 0 ? <span className="spells-casting-pct">{english.t("ui/spells/cast-pct", { pct: castPct })}</span> : null}
                </span>
                <button type="button" onClick={() => void ctx.run(builders.SpellCancel({ wizard: view.wizard }))}>
                  {english.t("ui/spells/cancel-cast")}
                </button>
              </div>
              {castCost > 0 ? (
                <>
                  <div
                    className="research-progress"
                    role="progressbar"
                    aria-label={english.t("ui/spells/cast-progress")}
                    aria-valuenow={castPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="research-progress-fill" style={{ width: `${castPct}%` }} />
                  </div>
                  {view.cast_turns != null ? (
                    <p className="spell-cast-turns">
                      {view.cast_turns === 1
                        ? english.t("ui/spells/cast-turn-left", { turns: view.cast_turns })
                        : english.t("ui/spells/cast-turns-left", { turns: view.cast_turns })}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
          {view.target ? (
            <div id="spells-target" className="spells-target-banner" role="alert">
              <span className="spells-target-badge">{english.t("ui/spells/target-badge")}</span>
              <span className="spells-target-text">
                {english.t("ui/spells/target", { spell: nameOf(view.target.spell), aim: aimText(view.target.rule) })}
              </span>
              <button type="button" onClick={() => void ctx.run(builders.Decide({ decision: view.target!.decision, option: "" }))}>
                {english.t("ui/spells/target-cancel")}
              </button>
            </div>
          ) : null}
          <div className="spells-status-bar">
            <p id="spells-skill">{english.t("ui/spells/skill", { skill: view.skill })}</p>
            <div className="mana-gauge-wrap">
              <span
                id="spells-mana-gauge"
                className="mana-gauge"
                role="img"
                aria-label={english.t("ui/spells/mana-gauge", { mana: view.mana })}
                data-mana={view.mana}
              >
                <span className="mana-fill" style={{ width: `${Math.min(100, Math.max(0, view.mana / 10))}%` }} />
                <span className="mana-ticks" aria-hidden="true">
                  <span className="mana-tick" />
                  <span className="mana-tick" />
                  <span className="mana-tick" />
                </span>
              </span>
              <span className="mana-gauge-value">{english.t("ui/spells/mana-value", { mana: view.mana })}</span>
            </div>
          </div>

          <div className="spells-controls">
            <input
              id="spells-search"
              type="search"
              value={query}
              aria-label={english.t("ui/spells/search-label")}
              placeholder={english.t("ui/spells/search-placeholder")}
              onChange={(e) => {
                setQuery(e.currentTarget.value);
                setPage(0);
              }}
            />
            <select
              id="spells-filter-realm"
              aria-label={english.t("ui/spells/filter-realm")}
              value={realmFilter}
              onChange={(e) => {
                setRealmFilter(e.currentTarget.value);
                setPage(0);
              }}
            >
              <option value="">{english.t("ui/spells/filter-realm-all")}</option>
              {allRealms.map((r) => (
                <option key={r} value={r}>
                  {nameOf(r)}
                </option>
              ))}
            </select>
            <select
              id="spells-filter-category"
              aria-label={english.t("ui/spells/filter-category")}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.currentTarget.value as SpellCategoryKey | "");
                setPage(0);
              }}
            >
              <option value="">{english.t("ui/spells/filter-category-all")}</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {categoryLabel({ category: cat })}
                </option>
              ))}
            </select>
            <label className="spells-castable-check">
              <input
                id="spells-filter-castable"
                type="checkbox"
                checked={castableOnly}
                onChange={(e) => {
                  setCastableOnly(e.currentTarget.checked);
                  setPage(0);
                }}
              />
              {english.t("ui/spells/filter-castable")}
            </label>
            {hasSpellFilters ? (
              <>
                <span id="spells-count" className="filter-showing-count">
                  {english.t("ui/spells/showing-count", { shown: filtered.length, total: known.length })}
                </span>
                <button
                  type="button"
                  id="spells-clear-filters"
                  className="filter-clear-btn"
                  onClick={() => {
                    setQuery("");
                    setRealmFilter("");
                    setCategoryFilter("");
                    setCastableOnly(false);
                    setPage(0);
                  }}
                >
                  {english.t("ui/spells/clear-filters")}
                </button>
              </>
            ) : null}
          </div>

          {pinnedSpells.length > 0 ? (
            <section className="spells-favourites" aria-label={english.t("ui/spells/favourites-heading")}>
              <h3>{english.t("ui/spells/favourites-heading")}</h3>
              <ul className="spell-card-list">
                {pinnedSpells.map((s) => (
                  <SpellCard
                    key={`${FAV_KEY_PREFIX}${s.id}`}
                    spell={s}
                    view={view}
                    rarity={rarity}
                    pinned={true}
                    onCast={cast}
                    onToggleFavourite={onToggleFavourite}
                    onForge={onForge}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          <nav id="spell-pages" className="tome-tabs">
            {pages.map((p, i) => (
              <button
                key={p}
                type="button"
                className="tome-tab"
                data-realm={p}
                aria-pressed={i === left || i === left + 1}
                title={english.t("ui/spells/tab", { realm: nameOf(p) })}
                onClick={() => setPage(i)}
              >
                {nameOf(p)}
              </button>
            ))}
            <button
              type="button"
              className="tome-flip tome-prev"
              aria-label={english.t("ui/spells/page-prev")}
              disabled={left <= 0}
              onClick={() => setPage(Math.max(0, left - 2))}
            />
            <button
              type="button"
              className="tome-flip tome-next"
              aria-label={english.t("ui/spells/page-next")}
              disabled={left + 2 >= pages.length}
              onClick={() => setPage(left + 2)}
            />
          </nav>

          {filtered.length === 0 && known.length > 0 ? (
            <p id="spells-no-matches" className="empty-state">{english.t("ui/spells/no-matches")}</p>
          ) : (
            <div id="tome-spread" className="tome-spread">
              {(() => {
                const singleRealm = pages[left + 1] === undefined ? pages[left] : undefined;
                const singleRows = singleRealm !== undefined ? rowsOf(singleRealm) : [];
                const splitSingle = singleRealm !== undefined && singleRows.length > 1;
                const mid = splitSingle ? Math.ceil(singleRows.length / 2) : singleRows.length;
                return [0, 1].map((side) => {
                  const r = splitSingle ? singleRealm : pages[left + side];
                  const rows = splitSingle
                    ? (side === 0 ? singleRows.slice(0, mid) : singleRows.slice(mid))
                    : rowsOf(r);
                  const continuation = splitSingle && side === 1;
                  return (
                    <section
                      key={side}
                      className="tome-page"
                      data-side={side}
                      data-realm={r}
                      data-continuation={continuation ? BOOL_TOKENS[0] : undefined}
                      data-blank={r === undefined ? BOOL_TOKENS[0] : undefined}
                    >
                      {r === undefined ? null : (
                        <>
                          {!continuation ? <h3>{nameOf(r)}</h3> : null}
                          {rows.length === 0 ? (
                            <p className="empty-state">{english.t("ui/spells/none")}</p>
                          ) : (
                            <ul id={side === 0 ? LEFT_PAGE_SELECTOR : undefined} className="spell-card-list">
                              {rows.map((s) => (
                                <SpellCard
                                  key={s.id}
                                  spell={s}
                                  view={view}
                                  rarity={rarity}
                                  pinned={favSet.has(s.id)}
                                  onCast={cast}
                                  onToggleFavourite={onToggleFavourite}
                    onForge={onForge}
                                />
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </section>
                  );
                });
              })()}
            </div>
          )}
        </section>
      )}
      {adder ? (
        <ManaAdderView
          spell={adder}
          mana={view.mana}
          onConfirm={(extra) => {
            onExtraMana?.(adder.id, extra);
            void ctx.run(builders.SpellCast({ wizard: view.wizard, spell: adder.id, extra_mana: extra }));
            setAdder(undefined);
          }}
          onCancel={() => setAdder(undefined)}
        />
      ) : null}
    </Panel>
  );
}

export type MountedSpells = MountedPanel<SpellsView>;

export function mountSpellsScreen(
  host: HTMLElement,
  send: (cmd: Command) => Promise<SessionReply>,
  onClose?: () => void,
  /** Reads the Spell Book Ordering toggle at each draw; default: Core order. */
  coreOrder?: () => boolean,
  hooks?: { favourites?(): string[]; onToggleFavourite?(spellId: string): void; onForge?(): void },
): MountedSpells {
  let localFavourites: string[] = [];
  let mounted!: MountedSpells;
  const toggleFavourite = (spellId: string): void => {
    if (hooks?.onToggleFavourite) {
      hooks.onToggleFavourite(spellId);
    } else {
      localFavourites = localFavourites.includes(spellId)
        ? localFavourites.filter((id) => id !== spellId)
        : [...localFavourites, spellId];
    }
    const cur = mounted.current();
    if (cur) mounted.show(cur);
  };
  mounted = mountPanel<SpellsView>(host, send, (view, ctx) => (
    <SpellsScreenView
      view={view}
      ctx={ctx}
      onClose={onClose}
      coreOrder={coreOrder ? coreOrder() : true}
      favourites={hooks?.favourites ? hooks.favourites() : localFavourites}
      onToggleFavourite={toggleFavourite}
      onForge={hooks?.onForge}
    />
  ));
  return mounted;
}

/** The answer to a target prompt for a click on a map tile: the unit, city or tile as the rule's kind names it. */
export function targetOption(rule: string, hit: { unit?: number; city?: number; wizard?: number; plane: number; x: number; y: number }): string | undefined {
  const kind = rule.replace(/^(own|enemy)-/, "");
  if (kind === "unit") return hit.unit === undefined ? undefined : `${kind}:${hit.unit}`;
  if (kind === "city") return hit.city === undefined ? undefined : `${kind}:${hit.city}`;
  if (kind === "wizard") return hit.wizard === undefined ? undefined : `${kind}:${hit.wizard}`;
  if (kind === "tile") return `${kind}:${hit.plane},${hit.x},${hit.y}`;
  return undefined;
}
