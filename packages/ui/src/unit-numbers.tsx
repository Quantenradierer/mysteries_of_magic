// The one unit card (UX-05): every number of a unit from the core's `UnitCard`, which a battle reads
// too. The sidebar, the armies list, the garrison, the build list, offers and the battle bar show the
// chips; the unit window shows the tiles, where a press opens how a number adds up. Nothing is computed
// here, so a unit has the same numbers wherever it stands.
import type { UnitCard as UnitCardView, CardUpkeep } from "client-sdk";
import { english, formatNumber, getLocale } from "i18n";
import { nameOf } from "./content-names";
import { helpAttr } from "./help";
import { Icon, type IconName } from "./icon";
import { SkinImage, resourceIconKeys, unitFigureKeys } from "./skin-image";
import css from "./unit-numbers-data.json";

/** The stats of `mysteries-rules-core` a unit's numbers come from. */
export const UNIT_STATS = { melee: 212, defence: 213, ranged: 214, resistance: 243 } as const;

/** A unit's figure, or a plain icon for a unit the skin has no picture of. */
export function UnitPicture({ record, size, className }: { record: string | null | undefined; size: number; className?: string }) {
  return (
    <SkinImage
      className={className}
      size={size}
      keys={unitFigureKeys(record ?? undefined)}
      fallback={
        <span className={className} aria-hidden="true">
          <Icon name={BASIC_ICON_TOKENS.figures} />
        </span>
      }
    />
  );
}

const HERO_RANKS = [
  "ui/rank/hero-0",
  "ui/rank/hero-1",
  "ui/rank/hero-2",
  "ui/rank/hero-3",
  "ui/rank/hero-4",
  "ui/rank/hero-5",
  "ui/rank/hero-6",
  "ui/rank/hero-7",
  "ui/rank/hero-8",
] as const;

/** A hero's rank by its level index (HER-05). */
export function heroRank(level: number): string {
  return english.t(HERO_RANKS[Math.max(0, Math.min(HERO_RANKS.length - 1, level))]!);
}

/** The unit's rank in words: Veteran, or Captain for a hero. */
export function rankOf(card: Pick<UnitCardView, "hero" | "level" | "level_label">): string {
  if (card.hero) return heroRank(card.level);
  return card.level_label ? nameOf(card.level_label) : english.t("ui/rank/recruit");
}

/** The number of the rank badge: heroes start at 1, a recruit has none. */
export function badgeLevel(card: Pick<UnitCardView, "hero" | "level">): number {
  return card.hero ? card.level + 1 : card.level;
}

/** The rank with the experience and the next step: "Veteran, 62/120 experience". */
export function rankLine(card: UnitCardView): string {
  const rank = rankOf(card);
  return card.next_xp === null
    ? english.t("ui/numbers/rank-top", { rank, xp: card.xp })
    : english.t("ui/numbers/rank-xp", { rank, xp: card.xp, next: card.next_xp });
}

/** Movement points from the core's half points: 3 is "1.5". */
export function movePoints(half: number): string {
  return formatNumber(half / 2, getLocale().id);
}

type NumberKey = "figures" | "health" | "moves" | "melee" | "ranged" | "defence" | "resistance";

interface UnitNumber {
  key: NumberKey;
  icon: IconName;
  label: string;
  value: string;
  note?: string;
  stat?: number;
}

const BASIC_ICON_TOKENS: Record<NumberKey, IconName> = { figures: "figures", health: "health", moves: "moves", melee: "melee", ranged: "ranged", defence: "defence", resistance: "resistance" };
const ARCANE_ICON_TOKENS = ["arcane"] as const;

function outOf(now: number | string, all: number | string): string {
  return english.t("ui/numbers/slash", { now, all });
}

/** The numbers of a card in their one order. A unit without shots has no ranged number. */
export function numbersOf(card: UnitCardView): UnitNumber[] {
  const full = movePoints(card.moves);
  const out: UnitNumber[] = [
    { key: "figures", icon: BASIC_ICON_TOKENS.figures, label: english.t("ui/numbers/figures"), value: outOf(card.figures, card.max_figures) },
    {
      key: "health",
      icon: BASIC_ICON_TOKENS.health,
      label: english.t("ui/numbers/health"),
      value: outOf(card.hp, card.max_hp),
      note: card.max_figures > 1 ? english.t("ui/numbers/per-figure", { hits: card.hits }) : undefined,
    },
    { key: "moves", icon: BASIC_ICON_TOKENS.moves, label: english.t("ui/numbers/moves"), value: card.moves_left === null || card.id === 0 ? full : outOf(movePoints(card.moves_left), full) },
    { key: "melee", icon: BASIC_ICON_TOKENS.melee, label: english.t("ui/numbers/melee"), value: String(card.melee), stat: UNIT_STATS.melee },
  ];
  if (card.max_ammo > 0) {
    out.push({
      key: "ranged",
      icon: card.magic_ranged ? ARCANE_ICON_TOKENS[0] : BASIC_ICON_TOKENS.ranged,
      label: english.t(card.magic_ranged ? "ui/numbers/magic" : "ui/numbers/ranged"),
      value: String(card.ranged),
      note:
        card.ammo < card.max_ammo
          ? english.t("ui/numbers/shots-left", { shots: card.ammo, all: card.max_ammo })
          : english.t("ui/numbers/shots", { shots: card.max_ammo }),
      stat: UNIT_STATS.ranged,
    });
  }
  out.push(
    { key: "defence", icon: BASIC_ICON_TOKENS.defence, label: english.t("ui/numbers/defence"), value: String(card.defence), stat: UNIT_STATS.defence },
    { key: "resistance", icon: BASIC_ICON_TOKENS.resistance, label: english.t("ui/numbers/resistance"), value: String(card.resistance), stat: UNIT_STATS.resistance },
  );
  return out;
}

const chipText = (n: UnitNumber): string => english.t("ui/numbers/chip", { label: n.label, value: n.note ? `${n.value} (${n.note})` : n.value });

/** The numbers as words, for the accessible name of something that shows them as chips. */
export function numberTexts(card: UnitCardView): string[] {
  return numbersOf(card).map(chipText);
}

/**
 * The small form: icon and number, each with its name for a pointer and for a screen reader.
 * `only` keeps some of them where the rest stands beside the chips already.
 */
export function UnitChips({ card, only }: { card: UnitCardView; only?: readonly NumberKey[] }) {
  const rows = only ? numbersOf(card).filter((n) => only.includes(n.key)) : numbersOf(card);
  return (
    <span className={css.chips}>
      {rows.map((n) => {
        const text = chipText(n);
        return (
          <span key={n.key} className={css.chip} data-number={n.key} title={text} role="img" aria-label={text}>
            <Icon name={n.icon} />
            {n.value}
            {n.key === "ranged" ? <small className={css.chipNote}>{`×${card.ammo}`}</small> : null}
          </span>
        );
      })}
    </span>
  );
}

/** The health bar; only a wounded unit has one, so a bar always means something. */
export function HealthBar({ hp, max }: { hp: number; max: number }) {
  if (max <= 0 || hp >= max) return null;
  const pct = Math.round((Math.max(0, hp) / max) * 100);
  return (
    <span className={css.health} role="img" data-health={pct < 40 ? css.low : undefined} aria-label={english.t("ui/numbers/health-label", { hp, max })}>
      <span className={css.healthFill} style={{ width: `${pct}%` }} />
    </span>
  );
}

const UPKEEP_ROWS = [
  { kind: "gold", key: "ui/numbers/upkeep-gold" },
  { kind: "food", key: "ui/numbers/upkeep-food" },
  { kind: "mana", key: "ui/numbers/upkeep-mana" },
] as const;

/** The upkeep in words: "1 gold, 1 food", or "none". */
export function upkeepText(upkeep: CardUpkeep): string {
  const parts = UPKEEP_ROWS.filter(({ kind }) => upkeep[kind] > 0).map(({ kind, key }) => english.t(key, { amount: upkeep[kind] }));
  return parts.length > 0 ? parts.join(", ") : english.t("ui/numbers/free");
}

/** The upkeep with its resource pictures. */
export function Upkeep({ upkeep }: { upkeep: CardUpkeep }) {
  const rows = UPKEEP_ROWS.filter(({ kind }) => upkeep[kind] > 0);
  return (
    <span className={css.upkeep}>
      {rows.length === 0
        ? english.t("ui/numbers/upkeep-none")
        : rows.map(({ kind, key }) => (
            <span key={kind} className={css.chip} data-upkeep={kind}>
              <SkinImage className={css.upkeepIcon} size={16} keys={resourceIconKeys(kind)} />
              {english.t(key, { amount: upkeep[kind] })}
            </span>
          ))}
    </span>
  );
}

/** The abilities with their values ("Thrown 3"); a right-click opens the help. Nothing when there are none. */
export function UnitAbilities({ card, id }: { card: UnitCardView; id?: string }) {
  if (card.abilities.length === 0) return null;
  return (
    <ul id={id} className={css.abilities}>
      {card.abilities.map((a) => (
        <li key={a.id} className={css.ability} data-help={helpAttr({ kind: "ability", id: a.id })}>
          {a.value === null ? nameOf(a.id) : english.t("ui/numbers/ability", { name: nameOf(a.id), value: a.value })}
        </li>
      ))}
    </ul>
  );
}

/**
 * The full form: a tile per number and one for the upkeep. With `onExplain`, a press on a number
 * opens how it adds up (`open` is the one that is open).
 */
export function UnitNumbers({ card, id, explained, open, onExplain }: { card: UnitCardView; id?: string; explained?: readonly number[]; open?: number; onExplain?(stat: number): void }) {
  return (
    <ul id={id} className={css.full}>
      {numbersOf(card).map((n) => {
        const inner = (
          <>
            <Icon name={n.icon} />
            <span className={css.tileLabel}>{n.label}</span>
            <strong className={css.tileValue}>{n.value}</strong>
            {n.note ? <small className={css.tileNote}>{n.note}</small> : null}
          </>
        );
        const canExplain = n.stat !== undefined && onExplain && (explained === undefined || explained.includes(n.stat));
        return (
          <li key={n.key} data-number={n.key}>
            {canExplain ? (
              <button type="button" className={css.tileButton} data-stat={n.stat} aria-expanded={open === n.stat} title={english.t("ui/numbers/explain", { label: n.label })} onClick={() => onExplain(n.stat!)}>
                {inner}
              </button>
            ) : (
              <span className={css.tile}>{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
