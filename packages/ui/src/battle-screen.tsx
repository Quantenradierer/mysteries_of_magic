// The battle panel, top strip, bottom bar, hover preview and results dialog (T-045, T-113, T-113a, T-890, architecture §11).
// The page owns the battle: it passes the view, extra battle info, selection and hover preview in,
// and the panel reports what the player chose. The panel computes no rule; the core checks each act
// and supplies every explain.
import { bindHotkeys } from "./hotkeys";
import { HOTKEYS } from "./battle-hotkeys";
import { useState, type ReactElement } from "react";
import { useLocale } from "./use-locale";
import { freshRoot } from "./fresh-root";
import type { BattleInfoView, BattleSpellRow, BattleView, CombatantView, Explanation, RangedPreviewView, UnitCard, UnitView, ItemRow, TreasureRow } from "client-sdk";
import { english } from "i18n";
import { Speed } from "./battle-playback";
import { ConfirmDialog } from "./confirm-dialog";
import { ExplainTable } from "./explain-table";
import { cityLabel } from "./city-names";
import { Panel } from "./panel-frame";
import decisionsData from "./decisions-data.json";
import { realmLabel, terrainLabel } from "./terrain-labels";
import { hasWizardName, wizardLabel } from "./wizard-names";
import { UnitChips, UnitPicture } from "./unit-numbers";
import { itemLabel, nameOf, UnitWindowView } from "./unit-window";
import { SkinImage, spellIconKeys } from "./skin-image";
import { realmSlug, spellDescription } from "./research-cards";

const TURN_TOKENS = ["own", "foe", "auto"] as const;
const BATTLE_UI_TOKENS = ["flee", "dialog", "s", "high", "mid", "low"] as const;

/** What a click or spell prompt targets on the field. */
export const BattleMode = { Select: 0, Move: 1, Melee: 2, Ranged: 3, Cast: 4 } as const;
export type BattleMode = (typeof BattleMode)[keyof typeof BattleMode];

/** What a click on the cell under the pointer does (T-890); `select` and `none` do nothing to the battle. */
export type BattleHoverKind = "move" | "melee" | "ranged" | "breach" | "cast" | "select" | "none";

/** Inferred action & hit-chance preview when hovering over a battlefield cell (T-890, LP-29). */
export interface BattleHoverPreview {
  kind: BattleHoverKind;
  target?: number;
  targetName?: string;
  distance?: number;
  strength?: number;
  hitChance?: number;
  explanation?: Explanation;
  /** The health the target loses on average, and what the attacker loses to its answer. */
  deals?: number;
  takes?: number;
  /** The target strikes back. */
  back?: boolean;
  /** Why the click would do nothing, in words. */
  why?: string;
  /** The way the stack walks first, and how many steps that is. */
  path?: readonly { x: number; y: number }[];
  steps?: number;
  /** The point of the page the preview stands over; without it, it stands at the top of the field. */
  at?: { x: number; y: number };
  /** Shown for a finger's first tap: the second tap acts. */
  touch?: boolean;
}

/** One line of the battle log. `mine` tells whose stack it is about, where it is about one. */
export interface BattleLogLine {
  turn: number;
  text: string;
  mine?: boolean;
}

/** The battle's end, as the results event reports it (CMB-05, design). */
export interface BattleResults {
  /** The winning wizard, or `null` when the guardians of an encounter site won. */
  winner: number | null;
  losses: [number, number];
  experience: [number, number][];
  fame: number;
  gold: number;
  /** The unit records each side lost, defender then attacker (T-858); a unit without a record is only in `losses`. */
  casualties?: [string[], string[]];
  mana?: number;
  /** Present when capturing a city opened a raze/occupy decision (CMB-05, T-113a). */
  conquest?: { decision: number; city: number };
  /** The treasure the win brought, told here so the battle ends in one window (UX-24). */
  treasure?: TreasureRow[];
  /** The item among that treasure, named. */
  item?: ItemRow;
}

export interface BattleScreenState {
  view: BattleView;
  selected?: CombatantView;
  mode: BattleMode;
  speed: Speed;
  /** The log line playing now, already translated. */
  line?: string;
  message?: string;
  /** Set once the battle is over and its log has played. */
  results?: BattleResults;
  /** Extra battle view from the core: city structures, Auto flags, ammo, spells, wizards. */
  info?: BattleInfoView;
  /** Ranged hit-chance previews from the core's explain rules. */
  rangedPreviews?: RangedPreviewView[];
  /** Enemy unit ID whose ranged hit-chance explanation is currently expanded. */
  rangedExplainUnit?: number;
  /** Hover preview for direct manipulation over a cell (T-890). */
  hoverPreview?: BattleHoverPreview;
  /** Whether the hover preview's Explain breakdown is currently expanded. */
  hoverExplainOpen?: boolean;
  /** Combat spell chosen from the spell list waiting for a target combatant. */
  pendingSpell?: BattleSpellRow;
  /** Stack inspected via Info button or right-click. */
  inspectedUnit?: UnitView;
  /** Whether the local player can control the acting side (Auto / Flee). */
  canControl?: boolean;
  /** Side index (0 or 1) the local player's Auto toggle applies to. */
  controlSide?: number;
  /** Remaining seconds for the active online combat turn countdown (T-831a). */
  turnSecondsLeft?: number | null;
  /** The stacks of the acting side that can still do something. */
  ready?: readonly number[];
  /** The opponent's turn is being played back, or a walk that ends in a blow is under way. */
  playing?: boolean;
  /** All that happened in this battle, oldest first. */
  log?: readonly BattleLogLine[];
  /** The unit record of every stack the page has learned. */
  kinds?: ReadonlyMap<number, string>;
  /** True once `BattleEnded` arrived so the Auto banner clears during log playback (T-933). */
  finished?: boolean;
}

export interface BattleHandlers {
  onMode(mode: BattleMode): void;
  onWait(): void;
  onDone(): void;
  /** Selects the next unit that can act (`-1`: the one before); it ends nobody's turn. */
  onNext?(way?: 1 | -1): void;
  /** Selects one of the player's stacks from the row of units. */
  onSelect?(unit: number): void;
  onEndTurn?(): void;
  onFlee?(): void;
  onInfo?(): void;
  onCloseInfo?(): void;
  onShoot?(target: number): void;
  onExplainRanged?(target: number | undefined): void;
  onToggleHoverExplain?(): void;
  onPickSpell?(spell: BattleSpellRow): void;
  onCancelSpell?(): void;
  onAuto?(): void;
  onConquest?(decision: number, raze: boolean): void;
  /** Opens the screen to equip the item a win brought (UX-24); absent where there is none. */
  onEquip?(): void;
  onSpeed(speed: Speed): void;
  onSkip(): void;
  onClose(): void;
}

const SPEEDS: [Speed, string][] = [
  [Speed.Slow, "battle/speed/slow"],
  [Speed.Normal, "battle/speed/normal"],
  [Speed.Fast, "battle/speed/fast"],
  [Speed.Instant, "battle/speed/instant"],
];

const HOVER_KEYS: Record<Exclude<BattleHoverKind, "none" | "select">, string> = {
  move: "battle/hover/move",
  melee: "battle/hover/melee",
  ranged: "battle/hover/ranged",
  breach: "battle/hover/breach",
  cast: "battle/hover/cast",
};

const ENCHANT_SIDE = ["battle/combat-info/side-defender", "battle/combat-info/side-attacker", "battle/combat-info/side-place"];

const CMD = { Spell: 0, Wait: 1, Done: 2, EndTurn: 3, Auto: 4, Flee: 5, Info: 6, Next: 7, Skip: 8, Move: 9, Attack: 10 } as const;
type CmdIcon = (typeof CMD)[keyof typeof CMD];

function CommandGlyph({ kind }: { kind: CmdIcon }): ReactElement {
  const stroke = { stroke: "currentColor", strokeWidth: 1.5, fill: "none" };
  switch (kind) {
    case CMD.Spell:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5l1.6 3.7 3.9.4-3 2.7.9 3.8L8 10.1 4.6 12.1l.9-3.8-3-2.7 3.9-.4z" {...stroke} />
        </svg>
      );
    case CMD.Wait:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4.5 2.5h7M4.5 13.5h7M5.5 2.5c0 3 2.5 3.5 2.5 5.5s-2.5 2.5-2.5 5.5M10.5 2.5c0 3-2.5 3.5-2.5 5.5s2.5 2.5 2.5 5.5" {...stroke} />
        </svg>
      );
    case CMD.Done:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8.5l3.2 3.2L13 4.5" {...stroke} />
        </svg>
      );
    case CMD.EndTurn:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.5 8h8M7.5 4.5L11 8l-3.5 3.5M13 3.5v9" {...stroke} />
        </svg>
      );
    case CMD.Auto:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8a5 5 0 019-3M13 8a5 5 0 01-9 3M11.5 2.5L12.5 5.2 9.8 5.2M4.5 13.5L3.5 10.8 6.2 10.8" {...stroke} />
        </svg>
      );
    case CMD.Flee:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 2.5v11M3.5 3h8l-2 2.5 2 2.5h-8" {...stroke} />
        </svg>
      );
    case CMD.Next:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 4l4.5 4L3 12M8.5 4L13 8l-4.5 4" {...stroke} />
        </svg>
      );
    case CMD.Skip:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3.5v9l6-4.5zM12 3.5v9" {...stroke} />
        </svg>
      );
    case CMD.Info:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6" {...stroke} />
          <path d="M8 7.5v4M8 5h.01" {...stroke} />
        </svg>
      );
    case CMD.Move:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" {...stroke} />
        </svg>
      );
    case CMD.Attack:
      return (
        <svg className="battle-cmd-icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M12.5 2.5l-6 6M4.5 7.5l4 4M3.5 12.5l2-2M12.5 2.5l-3 .5-3.5 3.5 3 3 3.5-3.5z" {...stroke} />
        </svg>
      );
  }
}

function battleUnitName(unitId: number, info?: BattleInfoView): string {
  const record = info?.combatants.find((u) => u.unit === unitId)?.record;
  return record ? nameOf(record) : english.t("ui/stack/slot", { id: unitId });
}

/** An average loss as a player reads it: a whole number, and "less than 1" instead of 0. */
function lossText(loss: number): string {
  return loss < 0.5 ? english.t("battle/tip/loss-none") : english.t("battle/tip/loss", { health: Math.round(loss) });
}

/** What a click on the hovered cell does, over the cell itself: on whom, the likely result, or why nothing happens. */
function HoverTip({ preview, view, info, explainOpen, onExplain }: { preview: BattleHoverPreview; view: BattleView; info?: BattleInfoView; explainOpen: boolean; onExplain?(): void }) {
  const target = view.combatants.find((c) => c.unit === preview.target);
  const extra = info?.combatants.find((c) => c.unit === preview.target);
  const verb = preview.kind === "none" || preview.kind === "select" ? undefined : english.t(HOVER_KEYS[preview.kind], { target: preview.targetName ?? "" });
  const place = preview.at ? { left: Math.round(preview.at.x), top: Math.round(preview.at.y) } : undefined;
  const low = preview.at !== undefined && preview.at.y < 260;
  return (
    <div id="battle-hover-preview" className="battle-tip" data-kind={preview.kind} data-placed={place !== undefined} data-below={low} data-touch={Boolean(preview.touch)} style={place} role="status">
      {verb ? (
        <p className="battle-tip-act">
          <strong>{verb}</strong>
          {preview.steps && preview.kind !== "move" ? <span className="battle-tip-walk">{english.t("battle/tip/walk", { steps: preview.steps })}</span> : null}
        </p>
      ) : preview.targetName ? (
        <p className="battle-tip-act">
          <strong>{preview.targetName}</strong>
        </p>
      ) : null}
      {preview.why ? <p className="battle-tip-why">{preview.why}</p> : null}
      {preview.deals !== undefined ? (
        <p className="battle-tip-odds">
          <span data-odds="deals">{english.t("battle/tip/deals", { loss: lossText(preview.deals), hp: healthLeft(target) })}</span>
          {preview.takes !== undefined ? (
            <span data-odds="takes">{english.t("battle/tip/takes", { loss: lossText(preview.takes) })}</span>
          ) : preview.back ? (
            <span data-odds="takes">{english.t("battle/hover/reply-melee")}</span>
          ) : null}
        </p>
      ) : null}
      {target && extra?.card ? (
        <div className="battle-tip-unit">
          <UnitChips card={inBattle(extra.card, target)} />
        </div>
      ) : null}
      {preview.explanation ? (
        <button type="button" className="battle-tip-explain" aria-keyshortcuts={HOTKEYS.explain} aria-expanded={explainOpen} onClick={() => onExplain?.()}>
          {english.t("battle/tip/explain")}
          <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.explain.toUpperCase()}</kbd>
        </button>
      ) : null}
      {explainOpen && preview.explanation ? <ExplainTable explanation={preview.explanation} /> : null}
      {preview.touch && preview.kind !== "none" ? <p className="battle-tip-again">{english.t("battle/tip/tap-again")}</p> : null}
    </div>
  );
}

const HASTE_ENCHANT = "core:spell/haste";

/** Whether a unit still has movement points left this turn. */
const unitCanMove = (c: CombatantView): boolean => !c.done && c.moves > 0;

/** Whether a unit can still attack this turn (has not struck, or has Haste with moves left). */
const unitCanAttack = (c: CombatantView): boolean =>
  !c.done && (!c.struck || (c.moves > 0 && (c.enchantments ?? []).includes(HASTE_ENCHANT)));

/** A unit's numbers with the movement it has left on this field, not on the map. */
const inBattle = (card: UnitCard, c: CombatantView): UnitCard => ({ ...card, moves_left: c.moves });

const healthLeft = (c: CombatantView | undefined): number => (c ? Math.max(0, c.figures * Math.max(1, c.hits) - c.wounds) : 0);

/** The player's stacks in one row: who can still move, who can still attack, health per unit, and a click to select one. */
function UnitRow({ view, side, selected, ready, info, kinds, onSelect }: { view: BattleView; side: number; selected?: number; ready: readonly number[]; info?: BattleInfoView; kinds?: ReadonlyMap<number, string>; onSelect?(unit: number): void }) {
  return (
    <div className="battle-row" role="group" aria-label={english.t("battle/row/label")}>
      {view.combatants
        .filter((c) => c.side === side)
        .map((c) => {
          const extra = info?.combatants.find((u) => u.unit === c.unit);
          const record = extra?.record ?? kinds?.get(c.unit);
          const name = record ? nameOf(record) : battleUnitName(c.unit, info);
          const hp = healthLeft(c);
          const max = extra?.card?.max_hp ?? c.figures * Math.max(1, c.hits);
          const share = max > 0 ? Math.min(100, Math.round((hp / max) * 100)) : 0;
          const canMove = unitCanMove(c);
          const canAttack = unitCanAttack(c);
          const stateKey = c.waiting && ready.includes(c.unit)
            ? "battle/row/waiting"
            : canMove && canAttack
              ? "battle/row/state/both"
              : canMove
                ? "battle/row/state/move"
                : canAttack
                  ? "battle/row/state/attack"
                  : ready.includes(c.unit)
                    ? "battle/row/ready"
                    : "battle/row/acted";
          const label = english.t("battle/row/unit", { unit: name, hp, max, state: english.t(stateKey) });
          return (
            <button
              key={c.unit}
              type="button"
              className="battle-row-unit"
              data-unit={c.unit}
              data-ready={ready.includes(c.unit)}
              data-can-move={canMove}
              data-can-attack={canAttack}
              data-waiting={c.waiting}
              aria-pressed={selected === c.unit}
              aria-label={label}
              title={label}
              onClick={() => onSelect?.(c.unit)}
            >
              <UnitPicture record={record} size={48} />
              <span className="battle-row-hp" aria-hidden="true">{hp}/{max}</span>
              <span className="battle-row-health" data-level={share > 60 ? BATTLE_UI_TOKENS[3] : share > 30 ? BATTLE_UI_TOKENS[4] : BATTLE_UI_TOKENS[5]}>
                <span style={{ width: `${share}%` }} />
              </span>
            </button>
          );
        })}
    </div>
  );
}

/** A rival whose name the player does not know is "Rival wizard", never a bare seat number. */
const knownName = (id: number): string => (hasWizardName(id) ? wizardLabel(id) : english.t("battle/side/rival"));

function sideWizardName(info: BattleInfoView | undefined, view: BattleView, side: 0 | 1): string {
  if (info?.wizards) {
    const id = info.wizards[side];
    if (id == null) return english.t("battle/side/guardians");
    return knownName(id);
  }
  return knownName(view.sides[side].seat);
}

/** The battle chrome: top wizard strip, floating hover preview, bottom unit card & core bar, overlays. */
export function BattleScreenView({
  view,
  selected,
  mode,
  speed,
  line,
  message,
  results,
  info,
  hoverPreview,
  hoverExplainOpen,
  pendingSpell,
  inspectedUnit,
  ready,
  playing = false,
  log = [],
  kinds,
  canControl = true,
  controlSide,
  turnSecondsLeft,
  finished = false,
  onMode,
  onWait,
  onDone,
  onNext,
  onSelect,
  onEndTurn,
  onFlee,
  onInfo,
  onCloseInfo,
  onToggleHoverExplain,
  onPickSpell,
  onCancelSpell,
  onAuto,
  onConquest,
  onEquip,
  onSpeed,
  onSkip,
  onClose,
}: BattleScreenState & BattleHandlers) {
  useLocale();
  const [combatInfo, setCombatInfo] = useState(false);
  const [confirmFlee, setConfirmFlee] = useState(false);
  const sideIndex = controlSide ?? view.active;
  const autoOn = !finished && Boolean(info?.auto[sideIndex]);
  // Commands work on the player's own turn only: on the opponent's they would name an enemy ().
  const myTurn = !finished && !playing && canControl && view.active === sideIndex;
  const able = ready ?? view.combatants.filter((c) => c.side === view.active && !c.done).map((c) => c.unit);
  const readyCount = able.length;
  const acting = myTurn && !autoOn && selected !== undefined && !selected.done;
  const unitInfo = selected ? info?.combatants.find((c) => c.unit === selected.unit) : undefined;
  const canEndTurn = myTurn && !autoOn;
  const allDone = canEndTurn && readyCount === 0;
  // Why a command cannot be used now; its button says so instead of only being grey.
  const notNow = finished
    ? english.t("battle/status/over")
    : autoOn
      ? english.t("battle/why/auto")
      : !myTurn
        ? english.t("battle/why/enemy-turn")
        : undefined;
  const unitWhy = notNow ?? (selected === undefined ? english.t("battle/why/no-unit") : selected.done ? english.t("battle/why/acted") : undefined);
  const heroCasts = Boolean(unitInfo?.hero) && acting;
  const castWhy =
    notNow ??
    (heroCasts
      ? selected!.struck
        ? english.t("battle/why/struck")
        : undefined
      : info?.wizard_cast_used[view.active]
        ? english.t("battle/cast/used")
        : undefined);
  const waitWhy = unitWhy ?? (selected?.waiting ? english.t("battle/why/waited") : undefined);
  const onlySelectedReady = readyCount === 1 && selected !== undefined && able.includes(selected.unit);
  const nextDisabled = !canEndTurn || readyCount < 1 || onlySelectedReady;
  const nextTitle = notNow ?? (readyCount < 1 ? english.t("battle/all-acted") : onlySelectedReady ? english.t("battle/why/only-unit") : english.t("battle/button/next-tip"));
  const readyLabel = canEndTurn && readyCount > 0 ? english.t("battle/button/end-turn-ready", { count: readyCount }) : allDone ? english.t("battle/all-acted") : null;

  const mana = info?.wizard_mana[sideIndex] ?? 0;
  const skill = info?.wizard_skill?.[sideIndex] ?? 0;
  const foeSide = (1 - sideIndex) as 0 | 1;
  const count = (side: number): number => view.combatants.filter((c) => c.side === side).length;
  const nameOfSide = (side: number): string => sideWizardName(info, view, side as 0 | 1);

  const nextSpeed = SPEEDS[(SPEEDS.findIndex(([s]) => s === speed) + 1) % SPEEDS.length]![0];
  const speedName = english.t(SPEEDS.find(([s]) => s === speed)?.[1] ?? SPEEDS[1]![1]);
  const roundText = english.t("battle/round", { turn: view.turn });
  const turnText = finished
    ? english.t("battle/status/over")
    : autoOn
      ? english.t("battle/auto/on")
      : view.active === sideIndex && !(playing && view.active !== sideIndex)
        ? english.t("battle/turn/yours")
        : english.t("battle/turn/theirs");
  const turnOwner = autoOn ? TURN_TOKENS[2] : view.active === sideIndex ? TURN_TOKENS[0] : TURN_TOKENS[1];
  const side = (which: 0 | 1, own: boolean) => (
    <div className={HOTKEYS.sides[which]} data-own={own} data-active={view.active === which}>
      <span className="battle-side-name" title={nameOfSide(which)}>{nameOfSide(which)}</span>
      <span className="battle-side-role">
        {english.t(which === 1 ? "battle/side/attacks" : "battle/side/defends", { units: count(which) })}
      </span>
    </div>
  );

  return (
    <section className="battle-hud">
      <h2 className="visually-hidden">{english.t("battle/heading")}</h2>
      <header className="battle-top">
        <div className="battle-top-own">
          {side(sideIndex as 0 | 1, true)}
          <div className="battle-pool" title={english.t("battle/hud/pool-tip")}>
            <span id="battle-mana-badge" className="battle-mana-badge">{english.t("battle/hud/mana-badge", { mana })}</span>
            <span className="battle-skill">{english.t("battle/hud/skill", { skill })}</span>
          </div>
        </div>
        <div className="battle-turn" data-owner={turnOwner} role="status" id={autoOn && !finished ? HOTKEYS.autoStatus : undefined}>
          <strong>{turnText}</strong>
          <span className="battle-turn-round">{roundText}</span>
          {turnSecondsLeft !== undefined && turnSecondsLeft !== null ? (
            <span className="battle-timer" role="timer" aria-label={english.t("battle/hud/timer")}>
              {english.t("battle/hud/timer-left", { seconds: turnSecondsLeft })}
            </span>
          ) : null}
        </div>
        <div className="battle-top-end">
          <div className="battle-top-foe">
            {side(foeSide, false)}
          </div>
          <div className="battle-utils">
            <button type="button" className="battle-skip" aria-keyshortcuts={HOTKEYS.skip} disabled={!playing && !line} title={english.t("battle/skip-tip")} aria-label={english.t("battle/skip")} onClick={onSkip}>
              <CommandGlyph kind={CMD.Skip} />
              <span>{english.t("battle/skip-short")}</span>
            </button>
            <button type="button" id="battle-speed" className="battle-speed" data-speed={speed} title={english.t("battle/speed-tip")} aria-label={english.t("battle/speed-now", { speed: speedName })} onClick={() => onSpeed(nextSpeed)}>
              <span className="battle-speed-label">{english.t("battle/speed-short")}</span>
              <span>{speedName}</span>
            </button>
            <button type="button" id="battle-combat-info-toggle" className="battle-combat-info-btn" aria-pressed={combatInfo} disabled={!info} title={english.t("battle/button/info")} aria-label={english.t("battle/button/info")} onClick={() => setCombatInfo((on) => !on)}>
              <CommandGlyph kind={CMD.Info} />
              <span>{english.t("battle/button/info")}</span>
            </button>
          </div>
        </div>
      </header>

      {pendingSpell ? (
        <div
          id="battle-cast-target"
          className="battle-aim"
          data-target={pendingSpell.target_friendly ? "friendly" : "enemy"}
          role="status"
        >
          <SkinImage className="spell-icon" size={32} keys={spellIconKeys(pendingSpell.id, realmSlug(pendingSpell.realm))} />
          <div className="battle-aim-body">
            <div className="battle-aim-title">
              <strong>{nameOf(pendingSpell.id)}</strong>
              <span className="battle-spell-scope" data-scope={pendingSpell.target_friendly ? "ally" : "enemy"}>
                {english.t(pendingSpell.target_friendly ? "battle/cast/scope-ally" : "battle/cast/scope-enemy")}
              </span>
            </div>
            <p className="battle-aim-hint">{english.t("battle/cast/aim-hint")}</p>
          </div>
          <button type="button" className="battle-aim-cancel" aria-keyshortcuts={confirmFlee ? undefined : HOTKEYS.esc} onClick={() => onCancelSpell?.()}>
            {english.t("battle/button/cancel")}
            <kbd className="battle-hotkey" aria-hidden="true">ESC</kbd>
          </button>
        </div>
      ) : null}
      {hoverPreview && !playing ? (
        <HoverTip preview={hoverPreview} view={view} info={info} explainOpen={Boolean(hoverExplainOpen)} onExplain={onToggleHoverExplain} />
      ) : null}

      <div className="battle-feed">
        <ol aria-hidden="true">
          {log.slice(-3).map((l, i) => (
            <li key={log.length - Math.min(3, log.length) + i} data-mine={l.mine}>
              {l.text}
            </li>
          ))}
        </ol>
        <p id="battle-log" className="visually-hidden" role="status">{line ?? ""}</p>
        {message ? <p id="battle-message" role="alert">{message}</p> : null}
      </div>

      <footer className="battle-bottom">
        <UnitRow view={view} side={sideIndex} selected={selected?.unit} ready={able} info={info} kinds={kinds} onSelect={onSelect} />

        <div role="group" className="battle-commands" aria-label={english.t("battle/commands/unit")}>
          <button type="button" aria-keyshortcuts={HOTKEYS.cast} disabled={castWhy !== undefined} title={castWhy ?? english.t("battle/button/spell-tip")} aria-pressed={mode === BattleMode.Cast} onClick={() => onMode(BattleMode.Cast)}>
            <CommandGlyph kind={CMD.Spell} />
            <span>{english.t("battle/button/spell")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.cast.toUpperCase()}</kbd>
          </button>
          <button type="button" aria-keyshortcuts={HOTKEYS.wait} disabled={waitWhy !== undefined} title={waitWhy ?? english.t("battle/button/wait-tip")} onClick={onWait}>
            <CommandGlyph kind={CMD.Wait} />
            <span>{english.t("ui/button/wait")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.wait.toUpperCase()}</kbd>
          </button>
          <button type="button" aria-keyshortcuts={HOTKEYS.done} disabled={unitWhy !== undefined} title={unitWhy ?? english.t("battle/button/unit-done-tip")} onClick={onDone}>
            <CommandGlyph kind={CMD.Done} />
            <span>{english.t("battle/button/unit-done")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.done.toUpperCase()}</kbd>
          </button>
          <button type="button" aria-keyshortcuts={HOTKEYS.next} disabled={nextDisabled} title={nextTitle} onClick={() => onNext?.(1)}>
            <CommandGlyph kind={CMD.Next} />
            <span>{english.t("battle/button/next")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.next.toUpperCase()}</kbd>
          </button>
        </div>

        <button type="button" className="battle-end-turn" data-all-done={allDone} aria-keyshortcuts={HOTKEYS.endTurn} disabled={!canEndTurn} title={notNow ?? english.t("battle/button/end-turn-tip")} onClick={() => onEndTurn?.()}>
          <span className="battle-end-turn-name">
            <CommandGlyph kind={CMD.EndTurn} />
            <span>{english.t("battle/button/end-turn")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.endTurn.toUpperCase()}</kbd>
          </span>
          {readyLabel ? <span className="battle-ready-count">{readyLabel}</span> : null}
        </button>

        <div role="group" className="battle-whole" aria-label={english.t("battle/commands/battle")}>
          <button type="button" aria-keyshortcuts={HOTKEYS.auto} disabled={!canControl || finished} aria-pressed={autoOn} title={english.t(autoOn ? "battle/button/auto-stop-tip" : "battle/button/auto-tip")} onClick={() => onAuto?.()}>
            <CommandGlyph kind={CMD.Auto} />
            <span>{english.t(autoOn ? "battle/button/auto-stop" : "battle/button/auto")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.auto.toUpperCase()}</kbd>
          </button>
          <button type="button" className="battle-flee" aria-keyshortcuts={confirmFlee ? undefined : HOTKEYS.flee} disabled={!canEndTurn} title={notNow ?? english.t("battle/button/flee-tip")} onClick={() => setConfirmFlee(true)}>
            <CommandGlyph kind={CMD.Flee} />
            <span>{english.t("battle/button/flee")}</span>
            <kbd className="battle-hotkey" aria-hidden="true">{HOTKEYS.flee.toUpperCase()}</kbd>
          </button>
        </div>
      </footer>

      {mode === BattleMode.Cast && !pendingSpell && !finished ? (
        <div className="battle-modal-overlay">
          <Panel
            role={BATTLE_UI_TOKENS[1]}
            ariaModal={true}
            id="battle-cast"
            className="battle-popover-panel"
            size={BATTLE_UI_TOKENS[2]}
            title={english.t("battle/cast/heading")}
            ariaLabel={english.t("battle/cast/heading")}
            onClose={() => onMode(BattleMode.Select)}
            closeKey={!confirmFlee}
            footer={
              <button
                type="button"
                // While the Flee confirmation is open it owns Escape; the hotkey must not fire
                // this Cancel instead ().
                aria-keyshortcuts={confirmFlee ? undefined : HOTKEYS.esc}
                onClick={() => onMode(BattleMode.Select)}
              >
                {english.t("battle/button/cancel")}
              </button>
            }
          >
            <div className="battle-cast-header">
              <div className="battle-cast-budget">
                <span className="battle-cast-mana">
                  {english.t("battle/cast/mana", {
                    mana: unitInfo?.hero ? unitInfo.hero_mana : (info?.wizard_mana[view.active] ?? 0),
                  })}
                </span>
                {!heroCasts && info ? (
                  <span className="battle-cast-skill">
                    {english.t("battle/hud/skill", { skill: info.wizard_skill[view.active] ?? 0 })}
                  </span>
                ) : null}
              </div>
              <p className="battle-cast-hint">{english.t(heroCasts ? "battle/cast/by-hero" : "battle/cast/by-wizard")}</p>
            </div>
            {!info || info.spells.length === 0 ? (
              <p className="empty-state">{english.t("battle/cast/none")}</p>
            ) : (
              <ul>
                {info.spells.map((s) => {
                  const cost = unitInfo?.hero ? s.base_cost : s.cost;
                  const canCast = unitInfo?.hero ? (unitInfo.hero_mana ?? 0) >= s.base_cost : s.affordable;
                  const scope = !s.needs_target ? "field" : s.target_friendly ? "ally" : "enemy";
                  const scopeKey = scope === "field" ? "battle/cast/scope-field" : scope === "ally" ? "battle/cast/scope-ally" : "battle/cast/scope-enemy";
                  return (
                    <li key={s.id} data-combat-spell={s.id} data-realm={realmSlug(s.realm)} data-scope={scope} data-affordable={canCast} className="battle-spell-row">
                      <SkinImage className="spell-icon" size={34} keys={spellIconKeys(s.id, realmSlug(s.realm))} />
                      <span className="battle-spell-text">
                        <span className="battle-spell-head">
                          <strong>{nameOf(s.id)}</strong>
                          {s.realm ? <span className="spell-badge spell-realm-badge">{nameOf(s.realm)}</span> : null}
                          <span className="battle-spell-scope" data-scope={scope}>{english.t(scopeKey)}</span>
                          <span className="battle-spell-cost">{english.t("battle/cast/cost", { cost })}</span>
                        </span>
                        <span className="battle-spell-desc">{spellDescription(s.id)}</span>
                      </span>
                      {/* A hero spends its own mana pool at the base cost; the wizard spends theirs (). */}
                      <button
                        type="button"
                        disabled={!canCast}
                        onClick={() => onPickSpell?.(s)}
                      >
                        {english.t("battle/button/cast")}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}

      {confirmFlee ? (
        <div className="battle-modal-overlay">
          <ConfirmDialog
            kind={BATTLE_UI_TOKENS[0]}
            prompt={english.t("battle/confirm-flee")}
            onConfirm={() => {
              setConfirmFlee(false);
              onFlee?.();
            }}
            onCancel={() => setConfirmFlee(false)}
          />
        </div>
      ) : null}
      {info && combatInfo ? (
        <CombatInfoPanel
          info={info}
          view={view}
          log={log}
          onClose={() => setCombatInfo(false)}
          onUnitDetails={
            selected
              ? () => {
                  setCombatInfo(false);
                  onInfo?.();
                }
              : undefined
          }
        />
      ) : null}
      {/* A unit window opened during the fight would lie over the results and take their clicks. */}
      {inspectedUnit && !results ? <BattleInfoDialog view={inspectedUnit} onClose={() => onCloseInfo?.()} /> : null}
      {results ? <Results results={results} info={info} onClose={onClose} onConquest={onConquest} onEquip={onEquip} /> : null}
    </section>
  );
}

/** Combat Info (UI-04, T-829, T-915): Panel-framed dialog showing field size, terrain, walls and battle enchantments. */
export function CombatInfoPanel({
  info,
  view,
  log = [],
  onClose,
  onUnitDetails,
}: {
  info: BattleInfoView;
  view?: BattleView;
  log?: readonly BattleLogLine[];
  onClose?(): void;
  onUnitDetails?(): void;
}) {
  return (
    <div className="battle-modal-overlay">
      <Panel
        role={BATTLE_UI_TOKENS[1]}
        ariaModal={true}
        id="battle-combat-info"
        className="battle-popover-panel"
        size={BATTLE_UI_TOKENS[2]}
        title={english.t("battle/combat-info/title")}
        ariaLabel={english.t("battle/combat-info/label")}
        onClose={onClose}
        closeKey={Boolean(onClose)}
        footer={
          onClose ? (
            <>
              {onUnitDetails ? (
                <button type="button" id="battle-unit-details" onClick={onUnitDetails}>
                  {english.t("battle/combat-info/unit-details")}
                </button>
              ) : null}
              <button type="button" onClick={onClose}>
                {english.t("ui/button/ok")}
              </button>
            </>
          ) : undefined
        }
      >
        {view ? (
          <div id="battle-sides" className="battle-sides">
            {([1, 0] as const).map((side) => {
              const stacks = view.combatants.filter((c) => c.side === side);
              return (
                <section key={side} data-side={side}>
                  <h4>
                    {english.t("battle/combat-info/side-line", {
                      side: english.t(ENCHANT_SIDE[side]),
                      name: sideWizardName(info, view, side),
                    })}
                  </h4>
                  {stacks.length === 0 ? (
                    <p className="empty-state">{english.t("battle/combat-info/none-fighting")}</p>
                  ) : (
                    <ul>
                      {stacks.map((c) => (
                        <li key={c.unit} data-side-unit={c.unit}>
                          {english.t(c.figures === 1 ? "battle/combat-info/stack-one" : "battle/combat-info/stack", { unit: battleUnitName(c.unit, info), figures: c.figures })}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ) : null}
        {log.length > 0 ? (
          <section className="battle-log-all">
            <h4>{english.t("battle/combat-info/log")}</h4>
            <ol>
              {[...log].reverse().map((l, i) => (
                <li key={log.length - i} data-mine={l.mine}>
                  <span className="battle-log-turn">{l.turn}</span> {l.text}
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <p id="battle-terrain">{english.t("battle/combat-info/terrain", { code: terrainLabel(info.terrain) })}</p>
        {info.node_type != null ? (
          <p id="battle-node-aura">{english.t("battle/combat-info/node", { node: nameOf(info.node_type), realm: realmLabel(Number(info.node_realm ?? 0)) })}</p>
        ) : null}
        <p id="battle-city-info">{info.wall_cells > 0 ? english.t("battle/combat-info/walls", { cells: info.wall_cells }) : english.t("battle/combat-info/no-walls")}</p>
        {info.enchantments.length === 0 ? (
          <p className="empty-state">{english.t("battle/combat-info/no-enchantments")}</p>
        ) : (
          <ul>
            {info.enchantments.map((e) => (
              <li key={e.id} data-enchantment={e.id}>
                {english.t("battle/combat-info/enchantment", {
                  name: nameOf(e.record),
                  side: english.t(ENCHANT_SIDE[e.side] ?? ENCHANT_SIDE[2]),
                  caster: knownName(e.caster),
                })}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function BattleInfoDialog({ view, onClose }: { view: UnitView; onClose(): void }) {
  const [explained, setExplained] = useState<number | undefined>(undefined);
  return (
    <div id="battle-info">
      <UnitWindowView
        view={view}
        open={explained}
        onExplain={(stat) => setExplained((cur) => (cur === stat ? undefined : stat))}
        onCancel={() => {}}
        onClose={onClose}
      />
    </div>
  );
}

function treasureLine(row: TreasureRow, item?: ItemRow): string {
  const keys: Record<string, string> = decisionsData.rewardKeys;
  if (item && row.kind === decisionsData.itemKind) return english.t("battle/results/treasure-item", { item: itemLabel(item) });
  return english.t(keys[row.kind] ?? decisionsData.rewardKeys.item, { amount: row.amount });
}

function Results({
  results,
  info,
  onClose,
  onConquest,
  onEquip,
}: {
  results: BattleResults;
  info?: BattleInfoView;
  onClose(): void;
  onConquest?(decision: number, raze: boolean): void;
  onEquip?(): void;
}) {
  const [defenders, attackers] = results.losses;
  return (
    <div className="battle-modal-overlay">
      <Panel
        role={BATTLE_UI_TOKENS[1]}
        ariaModal={true}
        id="battle-results"
        className="battle-results-panel"
        size={BATTLE_UI_TOKENS[2]}
        title={results.winner === null ? english.t("battle/results/guardians") : english.t("battle/results/victory", { wizard: knownName(results.winner) })}
        footer={
          results.conquest ? undefined : (
            <>
              {results.item && onEquip ? (
                <button type="button" id="battle-results-equip" onClick={onEquip}>
                  {english.t("battle/results/equip")}
                </button>
              ) : null}
              <button type="button" className="primary" aria-keyshortcuts={HOTKEYS.esc} onClick={onClose}>
                {english.t("battle/results/close")}
              </button>
            </>
          )
        }
      >
        <div className="battle-results-outcome" data-guardians={results.winner === null}>
          <p className="battle-results-losses-line">{english.t("battle/results/losses", { defenders, attackers })}</p>
        </div>
        <div className="battle-results-section">
          <h3 className="battle-results-subheading">{english.t("battle/results/section-losses")}</h3>
          <div className="battle-results-grid">
            <div className="battle-results-side" data-side={0}>
              <span className="battle-results-side-label">{english.t("battle/results/defender-label")}</span>
              {(results.casualties?.[0] ?? []).length > 0 ? (
                <p data-casualties={0}>
                  {english.t("battle/results/casualties-defender", { units: results.casualties![0].map(nameOf).join(", ") })}
                </p>
              ) : defenders > 0 ? (
                <p data-casualties={0}>{defenders === 1 ? english.t("ui/waiting/unit") : english.t("ui/waiting/units", { count: defenders })}</p>
              ) : (
                <p className="battle-results-empty">{english.t("battle/results/none-lost")}</p>
              )}
            </div>
            <div className="battle-results-side" data-side={1}>
              <span className="battle-results-side-label">{english.t("battle/results/attacker-label")}</span>
              {(results.casualties?.[1] ?? []).length > 0 ? (
                <p data-casualties={1}>
                  {english.t("battle/results/casualties-attacker", { units: results.casualties![1].map(nameOf).join(", ") })}
                </p>
              ) : attackers > 0 ? (
                <p data-casualties={1}>{attackers === 1 ? english.t("ui/waiting/unit") : english.t("ui/waiting/units", { count: attackers })}</p>
              ) : (
                <p className="battle-results-empty">{english.t("battle/results/none-lost")}</p>
              )}
            </div>
          </div>
        </div>
        <div className="battle-results-section battle-results-spoils">
          <h3 className="battle-results-subheading">{english.t("battle/results/section-spoils")}</h3>
          <p data-results-experience="">
            {results.experience.length === 0
              ? english.t("battle/results/none")
              : english.t("battle/results/experience-line", {
                  units: results.experience.map(([unit, xp]) => english.t("battle/results/experience-unit", { unit: battleUnitName(unit, info), xp })).join(english.t("battle/results/list-sep")),
                })}
          </p>
          <div className="battle-results-loot-row">
            <span className="battle-results-loot">{english.t("battle/results/fame", { fame: results.fame, gold: results.gold })}</span>
            {results.mana !== undefined && results.mana > 0 ? (
              <span className="battle-results-loot">{english.t("battle/results/mana", { mana: results.mana })}</span>
            ) : null}
          </div>
          {results.treasure && results.treasure.length > 0 ? (
            <ul id="battle-results-treasure" aria-label={english.t("battle/results/treasure")}>
              {results.treasure.map((row, i) => (
                <li key={i} data-reward={row.kind}>
                  {treasureLine(row, results.item)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {results.conquest ? (
          <div id="battle-results-conquest" className="battle-results-conquest">
            <p>{english.t("battle/results/conquest", { city: cityLabel(results.conquest.city) })}</p>
            <div className="battle-results-conquest-actions">
              <button type="button" className="primary" onClick={() => onConquest?.(results.conquest!.decision, false)}>
                {english.t("battle/results/occupy")}
              </button>
              <button type="button" className="danger" onClick={() => onConquest?.(results.conquest!.decision, true)}>
                {english.t("battle/results/raze")}
              </button>
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

export interface MountedBattle {
  /** Stops listening for the hotkeys (S, W, D, F, A). */
  dispose(): void;
  /** Shows the battle as it is now. `undefined` clears the panel. */
  update(state: BattleScreenState | undefined): void;
}

/** Mounts the panel in `host`. The page keeps the state and calls `update` after each change. */
export function mountBattleScreen(host: HTMLElement, handlers: BattleHandlers): MountedBattle {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  return {
    dispose: unbind,
    update(state) {
      if (!state) {
        root.render(null);
        return;
      }
      root.render(<BattleScreenView {...state} {...handlers} />);
    },
  };
}
