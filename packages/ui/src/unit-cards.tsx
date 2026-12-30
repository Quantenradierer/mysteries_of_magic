// The selected stack's unit cards (T-883, T-907, UI-05): up to nine cards, each with a unit
// sprite from the skin, the unit's name and rank, all its numbers (UX-05), an HP bar when it is
// wounded, a status icon and a direct Unit Info button. A click toggles stack membership; double-click or info button opens unit window.
import { english } from "i18n";
import type { Piece, UnitCard as UnitCardView } from "client-sdk";
import { Icon, ORDER_ICONS } from "./icon";
import { SkinImage, levelBadgeKeys, unitFigureKeys } from "./skin-image";
import { nameOf } from "./content-names";
import { HealthBar, UnitChips, badgeLevel, numberTexts, rankOf } from "./unit-numbers";
import cardData from "./unit-card-data.json";

// The standing-order tags a card shows a status icon for (T-883); they are the protocol's own order
// tags, so the card reads them straight off the piece (protocol tokens, not player-facing text).
const STATUS_TOKENS = { sentry: "Sentry", patrol: "Patrol", explore: "Explore", done: "Done", goTo: "GoTo", wait: "Wait", road: "BuildRoad", autoRoad: "AutoRoad", purify: "Purify" } as const;
const LEVEL_BADGE_CLASS_TOKENS = ["unit-level-badge"] as const;
// Only movement and health show on the compact sidebar card; full combat stats live in the unit info window.
const CARD_NUMBER_TOKENS = ["moves", "health"] as const;
const BOOL_TOKENS = ["true"] as const;

/** The standing order a card can show a status icon for (T-883). */
export type CardStatus = (typeof STATUS_TOKENS)[keyof typeof STATUS_TOKENS];

/** What one card shows; the page maps a `Piece` onto it. */
export interface CardUnit {
  id: number;
  x: number;
  y: number;
  /** The unit's record ID, for looking up its sprite figure (`T-907`). */
  record?: string;
  /** The unit's name; the card falls back to the slot label when the skin has none. */
  name?: string;
  /** The unit's level, for the badge. */
  level?: number;
  /** Health points and the maximum, for the bar. */
  hp?: number;
  maxHp?: number;
  /** Moves left and the maximum. */
  moves?: number;
  maxMoves?: number;
  /** The unit's standing order, for the status icon. */
  status?: CardStatus;
  /** All numbers of the unit from the core (UX-05); without them the card shows the name and the moves. */
  card?: UnitCardView;
}

const STATUS_LABEL: Partial<Record<CardStatus, string>> = {
  [STATUS_TOKENS.sentry]: "ui/stack/status/sentry",
  [STATUS_TOKENS.patrol]: "ui/stack/status/patrol",
  [STATUS_TOKENS.explore]: "ui/stack/status/explore",
  [STATUS_TOKENS.done]: "ui/stack/status/done",
};

/** The status of a piece, read from its standing order; undefined when it has none. */
function statusOf(piece: Piece): CardStatus | undefined {
  const order = (piece as { order?: { t?: string } }).order;
  return Object.values(STATUS_TOKENS).find((t) => t === order?.t);
}

/** Maps a `Piece` onto what a card shows, reading the optional fields the skin may not carry. */
export function cardUnit(piece: Piece): CardUnit {
  const p = piece as Piece & {
    name?: string;
    level?: number;
    hp?: number;
    maxHp?: number;
    moves?: number;
    maxMoves?: number;
    card?: UnitCardView;
  };
  return {
    id: piece.id,
    x: piece.x,
    y: piece.y,
    record: piece.record,
    name: p.name ?? (piece.record ? nameOf(piece.record) : undefined),
    level: p.card ? badgeLevel(p.card) : p.level,
    hp: p.card?.hp ?? p.hp,
    maxHp: p.card?.max_hp ?? p.maxHp,
    moves: p.moves,
    maxMoves: p.maxMoves,
    status: statusOf(piece),
    card: p.card,
  };
}

/** Minimal shield-and-spear fallback glyph when a unit skin figure is unavailable. */
function UnitFallbackGlyph() {
  return (
    <svg className={cardData.spriteClass} width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 3 L26 8 V16 C26 22 21 26.5 16 29 C11 26.5 6 22 6 16 V8 Z" fill="#5d4213" stroke="#c89b3c" strokeWidth="1.8" />
      <line x1="16" y1="6" x2="16" y2="24" stroke="#f2e6cf" strokeWidth="2" />
      <line x1="11" y1="14" x2="21" y2="14" stroke="#f2e6cf" strokeWidth="2" />
    </svg>
  );
}

/** One unit card: sprite, name, level badge, HP bar, moves left, status icon, and direct info button. */
export function UnitCard({
  unit,
  active,
  onToggle,
  onOpen,
}: {
  unit: CardUnit;
  active: boolean;
  onToggle(id: number): void;
  onOpen?(id: number): void;
}) {
  const name = unit.name ?? english.t("ui/unit/unknown");
  const moves = unit.moves ?? 0;
  // Only known values mark a card: a piece without them is neither spent nor hurt.
  const exhausted = unit.moves !== undefined && moves <= 0;
  const damaged = unit.hp !== undefined && unit.maxHp !== undefined && unit.hp < unit.maxHp;
  return (
    <div className={cardData.wrapClass}>
      <button
        type="button"
        className={`${cardData.cardClass}${active ? ` ${cardData.activeClass}` : ""}`}
        aria-pressed={active}
        title={name}
        aria-label={unit.card ? [name, rankOf(unit.card), ...numberTexts(unit.card)].join(", ") : name}
        data-exhausted={exhausted ? BOOL_TOKENS[0] : undefined}
        data-damaged={damaged ? BOOL_TOKENS[0] : undefined}
        onClick={() => onToggle(unit.id)}
        onDoubleClick={() => onOpen?.(unit.id)}
      >
        <span className={cardData.portraitClass}>
          <SkinImage className={cardData.spriteClass} size={32} keys={unitFigureKeys(unit.record)} fallback={<UnitFallbackGlyph />} />
          {unit.level !== undefined && unit.level >= 1 ? (
            <span className={cardData.levelClass}>
              <SkinImage className={LEVEL_BADGE_CLASS_TOKENS[0]} size={14} keys={levelBadgeKeys(unit.level)} />
            </span>
          ) : null}
        </span>
        <span className={cardData.metaClass}>
          <span className={cardData.nameClass}>{name}</span>
          {unit.hp !== undefined && unit.maxHp !== undefined ? <HealthBar hp={unit.hp} max={unit.maxHp} /> : null}
          {unit.card ? <UnitChips card={unit.card} only={CARD_NUMBER_TOKENS} /> : <span className={cardData.movesClass}>{english.t("ui/stack/moves", { moves })}</span>}
        </span>
        {unit.status && STATUS_LABEL[unit.status] && ORDER_ICONS[unit.status] ? (
          <span className={cardData.statusClass} role="img" aria-label={english.t(STATUS_LABEL[unit.status]!)}>
            <Icon name={ORDER_ICONS[unit.status]!} />
          </span>
        ) : null}
      </button>
      <button
        type="button"
        className={cardData.infoClass}
        aria-label={english.t("ui/stack/info", { name })}
        onClick={() => onOpen?.(unit.id)}
      />
    </div>
  );
}