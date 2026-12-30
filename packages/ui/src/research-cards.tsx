// Shared research spell-card picker and current-research helpers (T-885; MAG-04, MAG-08, UI-06).
// Pure markup and view sorting: all costs, turns, realms and descriptions come from the core view
// and catalogue; nothing here computes game rules.
import { useState } from "react";
import { builders, type ResearchRow } from "client-sdk";
import { english } from "i18n";
import { helpSpell, topicText } from "./help";
import type { PanelContext } from "./panel";
import { nameOf } from "./unit-window";
import { SkinImage, spellIconKeys } from "./skin-image";

/** Sort orders offered in the research comparison toolbar. */
export const RESEARCH_SORT_TOKENS = ["turns", "realm"] as const;
export type ResearchSort = (typeof RESEARCH_SORT_TOKENS)[number];

const CATEGORY_PREFIX_TOKENS = [
  "city",
  "unit",
  "combat",
  "overland",
  "global",
  "summoning",
  "item",
  "node",
  "special",
] as const;

export const CATEGORY_KEY_TOKENS = [...CATEGORY_PREFIX_TOKENS, "spell"] as const;
export type SpellCategoryKey = (typeof CATEGORY_KEY_TOKENS)[number];
const [, , COMBAT_CAT_TOKEN, OVERLAND_CAT_TOKEN, , , , , , SPELL_CAT_TOKEN] = CATEGORY_KEY_TOKENS;

const CATEGORY_LABEL_KEYS: Record<SpellCategoryKey, string> = {
  city: "ui/research/category-city",
  unit: "ui/research/category-unit",
  combat: "ui/research/category-combat",
  overland: "ui/research/category-overland",
  global: "ui/research/category-global",
  summoning: "ui/research/category-summoning",
  item: "ui/research/category-item",
  node: "ui/research/category-node",
  special: "ui/research/category-special",
  spell: "ui/research/category-spell",
};

const SORT_LABEL_KEYS: Record<ResearchSort, string> = {
  turns: "ui/research/sort-turns",
  realm: "ui/research/sort-realm",
};

/** Trailing realm token of a realm record ID (e.g. `core:realm/life` -> `life`). */
export function realmSlug(realm: string): string {
  const slash = realm.lastIndexOf("/");
  if (slash >= 0) return realm.slice(slash + 1);
  const colon = realm.lastIndexOf(":");
  return colon >= 0 ? realm.slice(colon + 1) : realm;
}

/** Canonical category token for either a `ResearchRow` or a `SpellRow`. */
export function categoryKey(row: {
  category: string;
  combat_cost?: number | null;
  overland_cost?: number | null;
  cost?: number | null;
}): SpellCategoryKey {
  const normalized = row.category.trim().toLowerCase();
  for (const prefix of CATEGORY_PREFIX_TOKENS) {
    if (normalized.startsWith(prefix)) return prefix;
  }
  const hasOverland = (row.overland_cost !== undefined ? row.overland_cost : row.cost) != null;
  if (!hasOverland && (row.combat_cost != null || (row.overland_cost === undefined && row.cost === null))) return COMBAT_CAT_TOKEN;
  if (hasOverland) return OVERLAND_CAT_TOKEN;
  return SPELL_CAT_TOKEN;
}

/** Human-readable category badge for a research offer or spell row. */
export function categoryLabel(row: {
  category: string;
  combat_cost?: number | null;
  overland_cost?: number | null;
  cost?: number | null;
}): string {
  return english.t(CATEGORY_LABEL_KEYS[categoryKey(row)]);
}

/** Casting cost summary for an offered spell (combat, overland, both, or none). */
export function castingCostText(row: Pick<ResearchRow, "combat_cost" | "overland_cost">): string {
  if (row.combat_cost != null && row.overland_cost != null) {
    return english.t("ui/research/cast-both", { combat: row.combat_cost, overland: row.overland_cost });
  }
  if (row.combat_cost != null) return english.t("ui/research/cast-combat", { cost: row.combat_cost });
  if (row.overland_cost != null) return english.t("ui/research/cast-overland", { cost: row.overland_cost });
  return english.t("ui/research/cast-none");
}

/** Catalogue description paragraph for a spell ID (falls back to "No description."). */
export function spellDescription(id: string): string {
  return topicText({ kind: "spell", id });
}

function compareByTurns(a: ResearchRow, b: ResearchRow): number {
  const ta = a.turns ?? Number.POSITIVE_INFINITY;
  const tb = b.turns ?? Number.POSITIVE_INFINITY;
  if (ta !== tb) return ta - tb;
  if (a.cost !== b.cost) return a.cost - b.cost;
  return nameOf(a.id).localeCompare(nameOf(b.id)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Sorts offered spells by turns to research (unreachable last) or by realm then turns. */
export function sortResearchOffers(offers: readonly ResearchRow[], mode: ResearchSort): ResearchRow[] {
  const copy = [...offers];
  if (mode === "turns") return copy.sort(compareByTurns);
  return copy.sort((a, b) => {
    const realmCmp = nameOf(a.realm).localeCompare(nameOf(b.realm));
    if (realmCmp !== 0) return realmCmp;
    return compareByTurns(a, b);
  });
}

/** Comparison cards for researchable spells, shared between ResearchDialog and SpellsScreenView. */
export function ResearchCards({
  id,
  offers,
  wizard,
  ctx,
  rarity,
  researchIncome,
}: {
  id?: string;
  offers: readonly ResearchRow[];
  wizard: number;
  ctx: PanelContext;
  rarity(n: number): string;
  researchIncome?: number;
}) {
  const [sort, setSort] = useState<ResearchSort>(RESEARCH_SORT_TOKENS[0]);
  const sorted = sortResearchOffers(offers, sort);
  return (
    <div className="research-picker">
      <div className="research-toolbar">
        <div className="research-sort-controls">
          <span className="research-sort-label">{english.t("ui/research/sort-label")}</span>
          <div className="research-sort-buttons" role="group" aria-label={english.t("ui/research/sort-label")}>
            {RESEARCH_SORT_TOKENS.map((mode) => (
              <button
                key={mode}
                type="button"
                data-sort={mode}
                aria-pressed={sort === mode}
                onClick={() => setSort(mode)}
              >
                {english.t(SORT_LABEL_KEYS[mode])}
              </button>
            ))}
          </div>
        </div>
        {researchIncome !== undefined ? (
          <div className="research-rate-context">
            <strong className="research-rate-value">{english.t("ui/research/rate", { rate: researchIncome })}</strong>
            <span className="research-rate-hint">{english.t("ui/research/rate-hint")}</span>
          </div>
        ) : null}
      </div>
      <ul id={id} className="research-list">
        {sorted.map((o) => {
          const turnsText =
            o.turns === null
              ? english.t("ui/spells/never")
              : o.turns === 1
                ? english.t("ui/research/turn", { turns: o.turns })
                : english.t("ui/research/turns", { turns: o.turns });
          return (
            <li key={o.id} data-spell={o.id} data-realm={realmSlug(o.realm)} data-help={helpSpell(o.id)} className="research-option">
              <div className="research-card-head">
                <strong className="research-spell-name">
                  <SkinImage
                    className="spell-icon"
                    size={24}
                    keys={spellIconKeys(o.id, o.realm)}
                  />
                  {nameOf(o.id)}
                </strong>
                <span className="research-badges">
                  <span className="research-badge research-realm">{nameOf(o.realm)}</span>
                  <span className="research-badge">{rarity(o.rarity)}</span>
                  <span className="research-badge">{categoryLabel(o)}</span>
                </span>
              </div>
              <p className="research-meta">
                <span>{castingCostText(o)}</span>
                {" · "}
                <span>{english.t("ui/research/cost", { cost: o.cost })}</span>
                {" · "}
                <span>{turnsText}</span>
              </p>
              <p className="research-desc">{spellDescription(o.id)}</p>
              <div className="research-actions">
                <button type="button" onClick={() => void ctx.run(builders.ResearchPick({ wizard, spell: o.id }))}>
                  {english.t("ui/spells/pick")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
