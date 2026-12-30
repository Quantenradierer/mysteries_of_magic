// Unit-selection dialog for overland unit-targeted spells (): when a clicked tile has
// multiple eligible target units (or multiple units in a stack), lets the player pick the exact unit.
import { useEffect } from "react";
import type { UnitCard } from "client-sdk";
import { english } from "i18n";
import keys from "./screen-hotkeys.json";
import { SubDialog } from "./sub-dialog";
import { rankLine, rankOf } from "./unit-numbers";
import { nameOf } from "./unit-window";

const PICKER_KIND_TOKENS = ["spell-unit"] as const;

export interface SpellUnitCandidate {
  id: number;
  record: string | null;
  mine: boolean;
  card?: UnitCard;
  hits: number;
  figures: number;
  xp: number;
  level: number;
  levelLabel: string | null;
  enchantments: readonly string[];
  eligible: boolean;
}

export interface SpellUnitPickerState {
  decision: number;
  rule: string;
  spell?: string;
  units: readonly SpellUnitCandidate[];
}

/** True when a spell target rule picks a unit (`unit`, `own-unit`, or `enemy-unit`). */
export function isUnitTargetRule(rule: string): boolean {
  return rule.replace(/^(own|enemy)-/, "") === "unit";
}

/** Filters units on a clicked tile to those matching the spell's target rule reach. */
export function matchingTargetUnits<T extends { mine: boolean }>(rule: string, units: readonly T[]): T[] {
  if (!isUnitTargetRule(rule)) return [];
  if (rule.startsWith("own-")) return units.filter((u) => u.mine);
  if (rule.startsWith("enemy-")) return units.filter((u) => !u.mine);
  return [...units];
}

function unitRankText(u: SpellUnitCandidate): string {
  if (u.card) return rankLine(u.card);
  const rank = rankOf({ hero: false, level: u.level, level_label: u.levelLabel });
  return english.t("ui/numbers/rank-top", { rank, xp: u.xp });
}

function unitHpText(u: SpellUnitCandidate): string {
  if (u.card) return english.t("ui/cast/unit-picker/hp", { hp: u.card.hp, max: u.card.max_hp });
  return english.t("ui/cast/unit-picker/hits", { hits: u.hits * Math.max(1, u.figures) });
}

/** Modal unit-selection dialog for casting a unit-targeted spell on a stack. */
export function SpellUnitPickerDialog({
  picker,
  onPick,
  onClose,
}: {
  picker: SpellUnitPickerState;
  onPick(unitId: number): void;
  onClose(): void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== keys.esc) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const title = picker.spell
    ? english.t("ui/cast/unit-picker/title", { spell: nameOf(picker.spell) })
    : english.t("ui/cast/unit-picker/title-generic");

  return (
    <SubDialog kind={PICKER_KIND_TOKENS[0]} title={title} onClose={onClose}>
      <p className="sub-dialog-note">{english.t("ui/cast/unit-picker/prompt")}</p>
      <ul className="spell-unit-picker-list">
        {picker.units.map((u) => {
          const unitName = u.record ? nameOf(u.record) : english.t("ui/unit/unknown");
          const enchantmentsText = u.enchantments.length > 0 ? u.enchantments.map((e) => nameOf(e)).join(", ") : "";
          return (
            <li key={u.id} className="spell-unit-picker-item">
              <button
                type="button"
                className="spell-unit-picker-option"
                data-unit-target={u.id}
                disabled={!u.eligible}
                onClick={() => onPick(u.id)}
              >
                <span className="spell-unit-picker-head">
                  <span className="spell-unit-picker-name">{unitName}</span>
                  <span className="spell-unit-picker-hp">{unitHpText(u)}</span>
                </span>
                <span className="spell-unit-picker-meta">
                  <span className="spell-unit-picker-rank">{unitRankText(u)}</span>
                  {!u.eligible ? (
                    <span className="spell-unit-picker-status">{english.t("ui/cast/unit-picker/ineligible")}</span>
                  ) : null}
                </span>
                {enchantmentsText ? (
                  <span className="spell-unit-picker-ench">
                    {english.t("ui/cast/unit-picker/enchantments", { list: enchantmentsText })}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </SubDialog>
  );
}
