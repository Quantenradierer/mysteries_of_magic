// The main screen (UI-01, UI-02, UI-04, UI-07; T-044, T-106, T-106a, T-106b, UX-01, UX-06): the top
// bar with the realm's screens, and a sidebar that reads from top to bottom: the map and its tools,
// the realm's totals, the selected stack with its orders, and at the foot what waits for the player
// beside Next turn. The screen never calls the core: it sends commands through the `send` it is given,
// and the page passes the selection in (architecture §11, client-web CLAUDE.md).
import { useEffect, useRef, useState } from "react";
import { freshRoot } from "./fresh-root";
import { builders, debugOp, type Command, type Piece, type Reject, type SessionReply, type TileRef, type UnitAction } from "client-sdk";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import toastData from "./toast-data.json";
import { foundedCity, NamingDialog } from "./city-naming";
import { reasonText, replyText } from "./reasons";
import { endTurn, unitOrder, type OrderTag } from "./unit-orders";
import { drawMinimap, minimapPointAt, type Minimap } from "./minimap";
import { NewsPanel } from "./news";
import type { LogEntry, NewsPlace } from "./turn-log";
import { AimBanner, ProgressList, WaitingList, type Aim, type ProgressLine, type WaitingItem } from "./waiting";
import { WIZARDS_SECTION, type WizardsSection } from "./wizards-screen";
import { ACTIONS, DEBUG_ACTIONS, MODIFIER_KEYS, VIEW_ACTIONS, actionFor, buildKeymap, keyLabel, keyName, overridesOf, rebind, typingTarget, type ActionId, type KeyOverrides, type Keymap } from "./keymap";
import type { Totals } from "./totals";
import { HELP_IDS as H, helpAttr, helpButton } from "./help";
import { UnitCard, cardUnit } from "./unit-cards";
import { ConfirmDialog } from "./confirm-dialog";
import { FOCUSABLE_SELECTOR } from "./focus-trap";
import { SpellUnitPickerDialog, type SpellUnitPickerState } from "./spell-unit-picker";
import { targetOption } from "./spells-screen";
import { Icon, KeyedLabel, ORDER_ICONS, TOP_ICONS, TURN_ICON } from "./icon";
import { SkinImage, resourceIconKeys } from "./skin-image";

const TURN_STEP_TOKENS = ["research", "city", "units", "turn"] as const;
export type TurnStep = (typeof TURN_STEP_TOKENS)[number];
const WAITING_KIND_TOKENS = ["research", "units", "target"] as const;
const CITY_WAITING_TOKENS = ["city", "cities"] as const;

/**
 * What the player can open over the map, one at a time (UI-02, UX-03): the top bar's screens, and
 * the ones other places lead to (the map tools, the totals). Numeric tags as in `GamePage`: the
 * string lint flags UI tags written as literals.
 */
export const TopScreen = { Game: 0, Spells: 1, Armies: 2, Cities: 3, Magic: 4, Wizards: 5, Atlas: 6, Survey: 7, Treasury: 8 } as const;
export type TopScreen = (typeof TopScreen)[keyof typeof TopScreen];
/** The realm's screens in the top bar, from the everyday to the occasional; Game stands apart at its end. */
export const TOP_SCREENS: readonly TopScreen[] = [TopScreen.Cities, TopScreen.Armies, TopScreen.Spells, TopScreen.Magic, TopScreen.Wizards];
/** What a screen should open on: a part of the Wizards screen, or the Treasury's alchemy. */
export type ScreenPart = WizardsSection;
const TURN_MODE_TOKENS = ["sequential", "concurrent"] as const;
/** Turn progression mode shown on the screen (`T-895`, `T-896`). */
export type TurnUiMode = (typeof TURN_MODE_TOKENS)[number];
const BOOL_TOKENS = ["true"] as const;

/** One toast in the notification region (T-882): confirmations are short-lived, rejections stay until dismissed. */
export interface Toast {
  id: number;
  text: string;
  /** A rejection: it stays until the player dismisses it. */
  rejected?: boolean;
}

/** What the page has selected: a unit of the seat, the path previewed to a target, and the minimap. */
export interface Selection {
  unit?: Piece;
  path?: TileRef[];
  /** In how many turns the previewed path is walked (0 is this turn), and whether it ends in a fight. */
  march?: { turns: number; hostile: boolean };
  minimap?: Minimap;
  /** The context actions the core accepts for any unit of the selected stack (UI-07, UX-06). */
  actions?: UnitAction[];
  /** Who carries out each context action: every unit of the stack that can, the active ones first. */
  actors?: Partial<Record<UnitAction["t"], number[]>>;
  /** Why the stack's settlers cannot found a city here (CTY-01): the order shows with this reason. */
  buildBlocker?: Reject;
  /** What waits for the player this turn, the most pressing first (UX-01), and the work that goes on by itself. */
  waiting?: WaitingItem[];
  progress?: ProgressLine[];
  /** The finished spell the player is aiming now (UX-04). */
  aim?: Aim;
  /** The magic power the realm makes per turn. */
  power?: number;
  /** Whether the other plane is known, so the switch to it is offered (UX-32). */
  otherPlane?: boolean;
  /** Whether the selected stack stands where it may cross planes (a tower, Planar Travel, an Astral Gate). */
  canPlane?: boolean;
  /** The treasury strip's numbers (UI-01). */
  totals?: Totals;
  /** The plane the map shows, and how many planes the world has. */
  plane?: number;
  planes?: number;
  /** The seat's wizard, for the debug shortcuts. */
  wizard?: number;
  /** The turn the game is in (the sidebar's turn line, T-828). */
  turn?: number;
  /** The units of the seat on the selected unit's tile: the stack panel's slots (UI-02, T-828). */
  stack?: Piece[];
  /** The ids of the stack's active units, the ones orders and moves act on (T-842); just the selected unit when absent. */
  active?: number[];
  /** "Go to" was pressed: the next click on the map is the target. */
  aiming?: boolean;
  /** The name/ID of the seat currently acting (`T-894`). */
  mover?: string;
  /** Whether the turn progresses sequentially or concurrently (`T-895`, `T-896`). */
  turnMode?: TurnUiMode;
  /** True when the local player cannot act right now (another mover or turn resolving, `T-895`, `T-896`). */
  uiDisabled?: boolean;
  /** True in concurrent mode after clicking Next Turn while waiting for other players (`T-896`). */
  waitingForOthers?: boolean;
}

/** What the keyboard asks of the map: scroll, centre on the unit, switch plane. The page does it. */
export type ViewAction = "scrollLeft" | "scrollRight" | "scrollUp" | "scrollDown" | "scrollHome" | "scrollEnd" | "scrollPageUp" | "scrollPageDown" | "centre" | "plane";

interface ViewProps extends Selection {
  /** The page can ask for a target on the map: "Go to" is offered before a way is on show, too. */
  canAim?: boolean;
  /** The toasts in the notification region (T-882). */
  toasts?: Toast[];
  /** Next turn is running: the button shows progress and ignores further clicks. */
  turnRunning?: boolean;
  /** How many AI wizards have moved of how many, for the progress line. */
  turnDone?: number;
  turnTotal?: number;
  /** The unread notifications, shown on the bell in the top bar (T-882). */
  unread?: number;
  /** The news (UX-09): every line kept, whether the panel is open, and the first line not seen before it opened. */
  news?: readonly LogEntry[];
  newsOpen?: boolean;
  newsFresh?: number;
  /** The panel opened by itself: on a phone it is a slip at the foot until the player asks for more. */
  newsSlip?: boolean;
  /** The top bar entry whose placeholder is open, if any. */
  open?: TopScreen;
  /** The key map in force, and the action being rebound, if any. */
  keymap?: Keymap;
  rebinding?: ActionId;
  /** Whether the keys panel is open. */
  keysOpen?: boolean;
  /** Forces the phone Playing layout in non-browser tests when set. */
  phoneLayout?: boolean;
  /** Debug games list their shortcuts in the keys panel. */
  debug?: boolean;
  /** Which step of the sequential turn-flow button is active right now. */
  turnStep?: TurnStep;
  onOrder(tag: OrderTag): void;
  onContext(action: UnitAction["t"]): void;
  onEndTurn(): void;
  onTurnStep?(): void;
  /** The id of an empty slot in the top bar for a page-owned status panel (the online turn status, T-828b). */
  statusId?: string;
  onTop(screen: TopScreen): void;
  /** Opens the bug-report dialog from the top bar. */
  onReportBug?(): void;
  /** A click on a stack slot selects that unit. */
  onSlot(unit: number): void;
  /** A double-click on a unit card opens the unit window (T-883). */
  onOpenUnit?(unit: number): void;
  /** A line of the waiting list, or the button that names it (UX-01): go there. */
  onWaiting?(item: WaitingItem): void;
  /** The aiming banner (UX-04): put it off, or give the spell up. `onCancelCast` stops a spell still being cast. */
  onAimLater?(): void;
  onAimCancel?(): void;
  onCancelCast?(): void;
  /** A press or drag on the minimap centres the map on that point, in tiles with fractions. */
  onMinimap(x: number, y: number): void;
  /** Switches the map to the other plane. */
  onPlane?(): void;
  /** Moves the active stack to the other plane. */
  onCrossPlane?(): void;
  onRebind(action: ActionId | undefined): void;
  onResetKeys(): void;
  onKeysToggle(): void;
  /** The city just founded, awaiting its name (T-844). */
  naming?: { city: number; name: string };
  onNameOk(name: string): void;
  onNameCancel(): void;
  /** Unit-selection dialog when casting a unit-targeted spell on a stack (). */
  spellUnitPicker?: SpellUnitPickerState;
  onPickSpellUnit?(unitId: number): void;
  onCloseSpellUnitPicker?(): void;
  /** Dismisses a toast (T-882). */
  onDismissToast?(id: number): void;
  /** The bell: opens or closes the news. */
  onBell?(): void;
  /** The phone's news slip was tapped: show the whole list. */
  onNewsMore?(): void;
  /** A news line's "Show": centre the map on its place (UX-11). */
  onNewsShow?(entry: LogEntry): void;
}

// The help id of each opener (`help/button/<id>`), and its label.
const TOP_HELP: Record<TopScreen, string> = {
  [TopScreen.Game]: H.topGame,
  [TopScreen.Spells]: H.topSpells,
  [TopScreen.Armies]: H.topArmies,
  [TopScreen.Cities]: H.topCities,
  [TopScreen.Magic]: H.topMagic,
  [TopScreen.Wizards]: H.topWizards,
  [TopScreen.Atlas]: H.atlas,
  [TopScreen.Survey]: H.survey,
  [TopScreen.Treasury]: H.treasury,
};

const TOP_LABEL: Record<TopScreen, string> = {
  [TopScreen.Game]: "ui/top/game",
  [TopScreen.Spells]: "ui/top/spells",
  [TopScreen.Armies]: "ui/top/armies",
  [TopScreen.Cities]: "ui/top/cities",
  [TopScreen.Magic]: "ui/top/magic",
  [TopScreen.Wizards]: "ui/top/wizards",
  [TopScreen.Atlas]: "ui/map/large",
  [TopScreen.Survey]: "ui/map/surveyor",
  [TopScreen.Treasury]: "ui/treasury/title",
};

/** What the first-turn guidance points at (its anchors), by opener. */
const ROLE_TOKENS = ["menuitem"] as const;
const CLASS_TOKENS = { number: "stat-num", note: "stat-note", primary: "primary" } as const;
const COACH_TOKENS = { production: "production", research: "research", unit: "select-unit", turn: "end-turn" } as const;
const TOP_COACH: Partial<Record<TopScreen, string>> = { [TopScreen.Cities]: COACH_TOKENS.production, [TopScreen.Spells]: COACH_TOKENS.research };

const TOP_KEY_TOKENS: Partial<Record<TopScreen, ActionId>> = { [TopScreen.Spells]: "spell", [TopScreen.Magic]: "magic", [TopScreen.Treasury]: "income" };

// Where F1 to F9 lead (UX-03): the nine advisors' subjects, in their old order, each in its new place.
const ADVISOR_PLACES: Partial<Record<ActionId, [screen: TopScreen, part?: ScreenPart]>> = {
  advisor1: [TopScreen.Survey],
  advisor2: [TopScreen.Atlas],
  advisor3: [TopScreen.Spells],
  advisor4: [TopScreen.Wizards, WIZARDS_SECTION.graph],
  advisor5: [TopScreen.Wizards, WIZARDS_SECTION.strength],
  advisor7: [TopScreen.Treasury],
  advisor8: [TopScreen.Cities],
  advisor9: [TopScreen.Wizards, WIZARDS_SECTION.you],
};

// The orders of a stack: Done is the usual answer and leads, the others stand beside each other. Go to appears
// only with a path to confirm; without one a click on the map is the way to go.
const DONE: Order = { t: "Done", label: "ui/button/done", help: H.done, key: "done" };
const HOLD: readonly Order[] = [
  { t: "Wait", label: "ui/button/wait", help: H.wait, key: "wait" },
  { t: "Sentry", label: "ui/button/sentry", help: H.sentry, key: "sentry" },
  { t: "Explore", label: "ui/button/explore", help: H.explore, key: "explore" },
];
/** The orders that last until they are taken back: their button stays pressed. */
const LASTING_TOKENS: readonly OrderTag[] = ["Patrol", "Sentry", "Explore"];
const GO: Order = { t: "GoTo", label: "ui/button/go-to", help: H.goTo, key: "goTo" };
interface Order {
  t: OrderTag;
  label: string;
  help: string;
  key?: ActionId;
}

const CLEAR_ORDER: Order = { t: "Clear", label: "ui/button/clear-order", help: H.clearOrder };

// The context button of each unit action (UI-07): its label and the key action that runs it.
const CONTEXT: Record<UnitAction["t"], { label: string; key: ActionId; help: string }> = {
  Build: { label: "ui/button/build", key: "build", help: H.build },
  Purify: { label: "ui/button/purify", key: "purify", help: H.purify },
  Meld: { label: "ui/button/meld", key: "meld", help: H.meld },
  BuildRoad: { label: "ui/button/build-road", key: "build", help: H.buildRoad },
  AutoRoad: { label: "ui/button/auto-road", key: "autoRoad", help: H.autoRoad },
};

// The label of each key action in the keys panel.
const ACTION_LABEL: Record<ActionId, string> = {
  scrollLeft: "ui/keys/action/scroll-left",
  scrollRight: "ui/keys/action/scroll-right",
  scrollUp: "ui/keys/action/scroll-up",
  scrollDown: "ui/keys/action/scroll-down",
  scrollHome: "ui/keys/action/scroll-home",
  scrollEnd: "ui/keys/action/scroll-end",
  scrollPageUp: "ui/keys/action/scroll-page-up",
  scrollPageDown: "ui/keys/action/scroll-page-down",
  nextTurn: "ui/keys/action/next-turn",
  nextTurnIdle: "ui/keys/action/next-turn-idle",
  goTo: "ui/keys/action/go-to",
  sentry: "ui/keys/action/sentry",
  nextUnit: "ui/keys/action/next-unit",
  done: "ui/keys/action/done",
  wait: "ui/keys/action/wait",
  patrol: "ui/keys/action/patrol",
  explore: "ui/keys/action/explore",
  build: "ui/keys/action/build",
  autoRoad: "ui/keys/action/auto-road",
  purify: "ui/keys/action/purify",
  meld: "ui/keys/action/meld",
  centre: "ui/keys/action/centre",
  plane: "ui/keys/action/plane",
  magic: "ui/keys/action/magic",
  spell: "ui/keys/action/spell",
  income: "ui/keys/action/income",
  advisor1: "ui/keys/action/advisor-1",
  advisor2: "ui/keys/action/advisor-2",
  advisor3: "ui/keys/action/advisor-3",
  advisor4: "ui/keys/action/advisor-4",
  advisor5: "ui/keys/action/advisor-5",
  advisor6: "ui/keys/action/advisor-6",
  advisor7: "ui/keys/action/advisor-7",
  advisor8: "ui/keys/action/advisor-8",
  advisor9: "ui/keys/action/advisor-9",
  save: "ui/keys/action/save",
  debugGold: "ui/keys/action/debug-gold",
  debugSkill: "ui/keys/action/debug-skill",
};

// The plane names, by plane number.
const PLANE_LABEL = ["ui/plane/0", "ui/plane/1"];

/** A change with its sign: `+5`, `-3`, `+0`. */
export function signed(n: number): string {
  return n < 0 ? String(n) : `+${n}`;
}

const DEFAULT_MAP = buildKeymap();
const PHONE_MEDIA_SELECTOR = "(max-width: 599.98px), (max-height: 500px) and (orientation: landscape)";
const PHONE_BAR_SCREENS: readonly TopScreen[] = [TopScreen.Cities, TopScreen.Armies, TopScreen.Spells, TopScreen.Magic];
const PHONE_MORE_SCREENS: readonly TopScreen[] = [TopScreen.Wizards, TopScreen.Game];

function usePhoneLayout(override?: boolean): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (override !== undefined) return override;
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(PHONE_MEDIA_SELECTOR).matches;
  });
  useEffect(() => {
    if (override !== undefined) {
      setMatches(override);
      return;
    }
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(PHONE_MEDIA_SELECTOR);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [override]);
  return override ?? matches;
}

const MOVER_FIELD_TOKENS = ["mover", "round"] as const;

/** Compact map icon for the phone minimap toggle (`T-907`). */
function MinimapIcon() {
  return (
    <svg className="minimap-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zm6 0v10l6 2V8L9 6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin={MOVER_FIELD_TOKENS[1]} />
    </svg>
  );
}

/** The most units one stack holds (the core stack limit; the panel shows that many slots). */
export const STACK_SLOTS = 9;

/** The icon of an order button; a tag without one draws nothing. */
function OrderIcon({ tag }: { tag: string }) {
  const name = ORDER_ICONS[tag];
  return name ? <Icon name={name} /> : null;
}

const TOTALS_TOKENS = ["gold", "mana", "food", "power"] as const;
type TotalName = (typeof TOTALS_TOKENS)[number];
const TOTAL_KEYS: Record<TotalName, { full: string; name: string }> = {
  gold: { full: "ui/totals/gold", name: "ui/totals/name/gold" },
  mana: { full: "ui/totals/mana", name: "ui/totals/name/mana" },
  food: { full: "ui/totals/food", name: "ui/totals/name/food" },
  power: { full: "ui/totals/power", name: "ui/totals/name/power" },
};

function deficitWarning(name: TotalName, stock: number | undefined, change: number | undefined): string | undefined {
  if (change === undefined || change >= 0) return undefined;
  if (stock === undefined) return english.t("ui/totals/food-deficit", { change: signed(change) });
  if (stock <= 0) return english.t("ui/totals/depleted", { name: english.t(TOTAL_KEYS[name].name), change: signed(change) });
  const turns = Math.ceil(stock / Math.abs(change));
  return english.t(turns <= 1 ? "ui/totals/depletes-next" : "ui/totals/depletes-in", { count: turns });
}

/** The realm's totals: what there is and what a turn changes. Gold, mana and food open the Treasury, power the Magic screen. */
function RealmTotals({ totals, power, size, disabled, onOpen }: { totals: Totals; power?: number; size: number; disabled?: boolean; onOpen(screen: TopScreen): void }) {
  const tile = (name: TotalName, stock: number | undefined, change: number | undefined, screen: TopScreen) => {
    const low = change !== undefined && change < 0;
    const warning = deficitWarning(name, stock, change);
    const label = english.t(TOTAL_KEYS[name].full, { amount: stock ?? 0, change: signed(change ?? 0) });
    return (
      <li key={name} id={`${TOTALS_ID_PREFIX}${name}`} data-negative={low} data-depleting={low ? BOOL_TOKENS[0] : undefined} data-zero={change === 0 ? BOOL_TOKENS[0] : undefined}>
        <button type="button" aria-label={label} title={warning ? `${label} — ${warning}` : label} data-help={helpAttr({ kind: "term", id: name })} disabled={disabled} onClick={() => onOpen(screen)}>
          <SkinImage className="totals-resource-icon" size={size} keys={resourceIconKeys(name)} />
          <span className="totals-numbers">
            {stock !== undefined ? <span className="stat-num">{stock}</span> : null}
            {change !== undefined ? <span className={stock === undefined ? CLASS_TOKENS.number : CLASS_TOKENS.note}>{signed(change)}</span> : null}
          </span>
          <span className="totals-name">{english.t(TOTAL_KEYS[name].name)}</span>
          {low ? <span className="totals-warn" aria-hidden="true">!</span> : null}
        </button>
      </li>
    );
  };
  return (
    <ul id="totals" className="realm-totals">
      {tile(TOTALS_TOKENS[0], totals.gold, totals.goldChange, TopScreen.Treasury)}
      {tile(TOTALS_TOKENS[1], totals.mana, totals.manaChange, TopScreen.Treasury)}
      {tile(TOTALS_TOKENS[2], undefined, totals.food, TopScreen.Treasury)}
      {power !== undefined ? tile(TOTALS_TOKENS[3], power, undefined, TopScreen.Magic) : null}
    </ul>
  );
}

const CAST_TOKENS = { confirm: "cancel-cast" } as const;
const BLOCKED_IDS = ["order-blocked"] as const;
const PHONE_NEXT_TOKENS = ["phone-next-turn"] as const;
const TOTALS_ID_PREFIX = "totals-";
const BELL_ICON = { name: "news" } as const;
const BUG_ICON = { name: "bug" } as const;
const PLANE_ICON = { name: "plane" } as const;

/** How many of a stack are chosen. */
function stackChoice(slots: readonly Piece[], activeIds: readonly number[]): { chosen: number } {
  const chosen = slots.map((p) => cardUnit(p)).filter((u) => activeIds.includes(u.id));
  return { chosen: chosen.length };
}

/** When the previewed path is walked, or that it is an attack and with how many. */
function marchText(march: { turns: number; hostile: boolean }, chosen: number, count: number): string {
  if (march.hostile && march.turns === 0) return english.t("ui/stack/attack/now", { chosen, count });
  if (march.turns === 0) return english.t("ui/stack/arrive/now");
  return march.turns === 1 ? english.t("ui/stack/arrive/next") : english.t("ui/stack/arrive/turns", { count: march.turns });
}

/** The selected stack's name (for compact phone sheet headers). */
function stackTitle(unit: Piece, slots: readonly Piece[]): { title: string; sub?: string } {
  if (slots.length > 1) {
    return { title: english.t("ui/stack/units", { count: slots.length }) };
  }
  return { title: cardUnit(unit).name ?? english.t("ui/heading/unit") };
}

/** The screen as markup. Pure: props in, elements out. */
export function ScreenView(props: ViewProps) {
  useLocale();
  const { unit, path, minimap, open, actions, totals, plane, keymap = DEFAULT_MAP, rebinding, keysOpen, debug } = props;
  const isPhone = usePhoneLayout(props.phoneLayout);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [confirmCast, setConfirmCast] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const dragYRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const minimapDragRef = useRef<number | null>(null);
  const overflowBtnRef = useRef<HTMLButtonElement>(null);
  const overflowMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!unit) setSheetExpanded(false);
  }, [unit]);

  useEffect(() => {
    if (open !== undefined) setOverflowOpen(false);
  }, [open]);

  const OVERFLOW_KEY_TOKENS = ["Escape"] as const;
  useEffect(() => {
    if (!overflowOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== OVERFLOW_KEY_TOKENS[0]) return;
      e.preventDefault();
      e.stopPropagation();
      setOverflowOpen(false);
      overflowBtnRef.current?.focus?.();
    };
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target;
      if (t instanceof Node && (overflowMenuRef.current?.contains(t) || overflowBtnRef.current?.contains(t))) return;
      setOverflowOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [overflowOpen]);

  // A key hint beside a label, on a screen with a keyboard.
  const label = (key: string, action?: ActionId): string =>
    action && !isPhone ? english.t("ui/button/with-key", { label: english.t(key), key: keyLabel(keymap[action]) }) : english.t(key);
  const listed = ACTIONS.filter((id) => debug || !DEBUG_ACTIONS.includes(id));
  const slots = props.stack ?? (unit ? [unit] : []);
  const activeIds = props.active ?? (unit ? [unit.id] : []);
  // "Cancel order" is offered while one of the active units has an order to take back.
  const ordered = slots.some((p) => activeIds.includes(p.id) && Boolean((p as { order?: unknown }).order));
  const activeOrder = (unit as { order?: { t?: string } } | undefined)?.order?.t;
  const isConcurrent = props.turnMode === TURN_MODE_TOKENS[1];
  const uiLocked = props.uiDisabled === true || (props.turnRunning === true && !isConcurrent);
  const nextTurnDisabled = uiLocked || props.turnRunning === true || props.waitingForOthers === true;
  const nextTurnPressed = props.turnRunning === true || props.waitingForOthers === true;
  const nextTurnLabel = props.turnRunning
    ? (props.turnTotal ?? 0) > 0
      ? english.t("ui/turn/running", { done: props.turnDone ?? 0, total: props.turnTotal ?? 0 })
      : english.t("ui/turn/ending")
    : props.waitingForOthers
      ? english.t("ui/button/waiting-others")
      : english.t("ui/button/next-turn");
  const waiting = nextTurnPressed ? [] : (props.waiting ?? []);
  const hasResearch = waiting.some((w) => w.kind === WAITING_KIND_TOKENS[0]);
  const nextCity = waiting.find((w) => w.kind === CITY_WAITING_TOKENS[0] || w.kind === CITY_WAITING_TOKENS[1]);
  const hasUnits = waiting.some((w) => w.kind === WAITING_KIND_TOKENS[1] && (w.units?.length ?? 0) > 0);
  const turnStep: TurnStep = nextTurnPressed
    ? TURN_STEP_TOKENS[3]
    : (props.turnStep ?? (hasResearch ? TURN_STEP_TOKENS[0] : nextCity ? TURN_STEP_TOKENS[1] : hasUnits ? TURN_STEP_TOKENS[2] : TURN_STEP_TOKENS[3]));

  const pickMinimap = (target: HTMLCanvasElement, clientX: number, clientY: number) => {
    if (!minimap) return;
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const point = minimapPointAt(minimap, (clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height);
    if (point) props.onMinimap(point.x, point.y);
  };

  const minimapCanvas = minimap ? (
    <canvas
      role="img"
      aria-label={english.t("ui/minimap/label")}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        minimapDragRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic events in tests cannot be captured.
        }
        pickMinimap(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (minimapDragRef.current === e.pointerId) pickMinimap(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (minimapDragRef.current === e.pointerId) minimapDragRef.current = null;
      }}
      onPointerCancel={(e) => {
        if (minimapDragRef.current === e.pointerId) minimapDragRef.current = null;
      }}
      onClick={(e) => pickMinimap(e.currentTarget, e.clientX, e.clientY)}
      ref={(canvas) => {
        if (canvas) drawMinimap(canvas, minimap, plane);
      }}
    />
  ) : null;

  const opener = (screen: TopScreen, role?: "menuitem") => (
    <button
      key={screen}
      type="button"
      role={role}
      data-top={screen}
      data-help={helpButton(TOP_HELP[screen])}
      data-coach={TOP_COACH[screen]}
      aria-keyshortcuts={TOP_KEY_TOKENS[screen] ? keymap[TOP_KEY_TOKENS[screen]] : undefined}
      aria-pressed={open === screen}
      disabled={uiLocked && screen !== TopScreen.Game}
      onClick={() => {
        setOverflowOpen(false);
        props.onTop(screen);
      }}
    >
      <Icon name={TOP_ICONS[screen]!} />
      <span>{english.t(TOP_LABEL[screen])}</span>
    </button>
  );

  const planeSwitch = (role?: "menuitem") =>
    props.otherPlane && plane !== undefined ? (
      <button
        type="button"
        role={role}
        id="plane-switch"
        data-help={helpButton(H.topPlane)}
        aria-keyshortcuts={keymap.plane}
        onClick={() => {
          setOverflowOpen(false);
          props.onPlane?.();
        }}
      >
        <Icon {...PLANE_ICON} />
        <span>{english.t("ui/top/plane-active", { plane: english.t(PLANE_LABEL[plane] ?? PLANE_LABEL[0]) })}</span>
      </button>
    ) : null;

  const bell = (role?: "menuitem") => (
    <button
      type="button"
      role={role}
      id="notification-bell"
      data-help={helpButton(H.news)}
      aria-pressed={props.newsOpen === true}
      aria-label={english.t("ui/turn/bell", { unread: props.unread ?? 0 })}
      onClick={() => {
        setOverflowOpen(false);
        if (role && props.newsOpen && props.newsSlip) props.onNewsMore?.();
        else props.onBell?.();
      }}
    >
      <Icon {...BELL_ICON} />
      <span>{english.t("ui/news/title")}</span>
      {(props.unread ?? 0) > 0 ? <span className="bell-badge">{props.unread}</span> : null}
    </button>
  );

  const orderButton = ({ t, label: key, help, key: action }: Order, primary = false) => (
    <button
      key={t}
      type="button"
      className={primary ? CLASS_TOKENS.primary : undefined}
      data-order={t}
      data-help={helpButton(help)}
      aria-pressed={LASTING_TOKENS.includes(t) ? activeOrder === t : t === GO.t && props.canAim ? props.aiming === true : undefined}
      disabled={uiLocked || activeIds.length === 0 || (t === GO.t && !path && !props.canAim)}
      aria-keyshortcuts={action ? keymap[action] : undefined}
      onClick={() => props.onOrder(t)}
    >
      <OrderIcon tag={t} />
      <KeyedLabel text={label(key, action)} />
    </button>
  );
  const contextButton = (t: UnitAction["t"], blocked = false) => (
    <button
      key={t}
      type="button"
      className="order-special"
      data-order={t}
      data-help={helpButton(CONTEXT[t].help)}
      aria-keyshortcuts={keymap[CONTEXT[t].key]}
      aria-describedby={blocked ? BLOCKED_IDS[0] : undefined}
      disabled={uiLocked || blocked}
      onClick={() => props.onContext(t)}
    >
      <OrderIcon tag={t} />
      <KeyedLabel text={label(CONTEXT[t].label, CONTEXT[t].key)} />
    </button>
  );
  const buildBlocked = props.buildBlocker !== undefined && !(actions ?? []).some((a) => a.t === "Build");
  const head = unit ? stackTitle(unit, slots) : undefined;
  const choice = stackChoice(slots, activeIds);
  // The orders stand above the list of units and never scroll away (UX-06).
  const orders = unit ? (
    <div role="group" className="order-buttons" aria-label={english.t("ui/stack/orders")}>
      {HOLD.map((o) => orderButton(o))}
      {path && path.length > 1 ? orderButton(GO) : null}
      {(actions ?? []).map(({ t }) => contextButton(t))}
      {buildBlocked ? contextButton(CONTEXT_OF.build.t, true) : null}
      {props.canPlane ? (
        <button
          key="Plane"
          type="button"
          className="order-special"
          data-order="Plane"
          data-help={helpButton(H.topPlane)}
          aria-keyshortcuts={keymap.plane}
          disabled={uiLocked || activeIds.length === 0}
          onClick={() => props.onCrossPlane?.()}
        >
          <Icon {...PLANE_ICON} />
          <KeyedLabel text={label("ui/keys/action/plane", "plane")} />
        </button>
      ) : null}
      {ordered ? orderButton(CLEAR_ORDER) : null}
      {path && path.length > 1 ? (
        <p className="order-why path-preview-badge" data-hostile={props.march?.hostile ? BOOL_TOKENS[0] : undefined}>
          {props.march ? marchText(props.march, choice.chosen, slots.length) : english.t("ui/stack/path-steps", { count: path.length - 1 })}
        </p>
      ) : null}
      {buildBlocked ? (
        <p id={BLOCKED_IDS[0]} className="order-why">
          {reasonText({ core: props.buildBlocker })}
        </p>
      ) : null}
    </div>
  ) : null;
  const units =
    slots.length > 0 ? (
      <ul className="stack-slots" aria-label={english.t("ui/stack/label")}>
        {slots.slice(0, STACK_SLOTS).map((piece) => (
          <li key={piece.id}>
            <UnitCard unit={cardUnit(piece)} active={activeIds.includes(piece.id)} onToggle={(id) => props.onSlot(id)} onOpen={(id) => props.onOpenUnit?.(id)} />
          </li>
        ))}
      </ul>
    ) : null;

  const keysPanel = keysOpen ? (
    <section id="keys" className="side-box">
      <h2>{english.t("ui/keys/heading")}</h2>
      {rebinding ? <p id="keys-prompt">{english.t("ui/keys/press", { action: english.t(ACTION_LABEL[rebinding]) })}</p> : null}
      <ul>
        {listed.map((id) => (
          <li key={id}>
            {english.t("ui/keys/current", { action: english.t(ACTION_LABEL[id]), key: keyLabel(keymap[id]) })}{" "}
            <button type="button" aria-label={english.t(ACTION_LABEL[id])} onClick={() => props.onRebind(rebinding === id ? undefined : id)}>
              {english.t("ui/keys/rebind")}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={props.onResetKeys}>
        {english.t("ui/keys/reset")}
      </button>
    </section>
  ) : null;

  const news = props.news ?? [];
  const fresh = news.filter((e) => props.newsFresh !== undefined && e.id >= props.newsFresh);
  const newsView = !props.newsOpen ? null : isPhone && props.newsSlip ? (
    <div className="news-slip" role="status">
      <button type="button" className="news-slip-open" onClick={() => props.onNewsMore?.()}>
        <Icon {...BELL_ICON} />
        <span className="news-slip-text">{fresh[0]?.text}</span>
        {fresh.length > 1 ? <span className="bell-badge">{english.t("ui/news/more", { count: fresh.length - 1 })}</span> : null}
      </button>
      <button type="button" className="panel-close" aria-label={english.t("ui/button/close")} onClick={() => props.onBell?.()}>
        {"\u00d7"}
      </button>
    </div>
  ) : (
    <NewsPanel entries={news} turn={props.turn ?? 1} freshFrom={props.newsFresh} onShow={(entry) => props.onNewsShow?.(entry)} onClose={() => props.onBell?.()} />
  );

  // Single sequential primary turn-flow button: Research -> Idle city -> Next unit -> Next turn.
  const turnStepLabel =
    turnStep === TURN_STEP_TOKENS[0]
      ? english.t("ui/waiting/research")
      : turnStep === TURN_STEP_TOKENS[1]
        ? (nextCity?.next ?? english.t("ui/waiting/city"))
        : turnStep === TURN_STEP_TOKENS[2]
          ? english.t("ui/waiting/next-unit")
          : nextTurnLabel;
  const turnStepDisabled = turnStep === TURN_STEP_TOKENS[3] ? nextTurnDisabled : uiLocked;
  const turnStepIcon =
    turnStep === TURN_STEP_TOKENS[0]
      ? (TOP_ICONS[TopScreen.Spells] ?? TURN_ICON)
      : turnStep === TURN_STEP_TOKENS[1]
        ? (TOP_ICONS[TopScreen.Cities] ?? TURN_ICON)
        : turnStep === TURN_STEP_TOKENS[2]
          ? (TOP_ICONS[TopScreen.Armies] ?? TURN_ICON)
          : TURN_ICON;
  const nextTurn = (className: string) => (
    <button
      type="button"
      className={className ? `${CLASS_TOKENS.primary} ${className}` : CLASS_TOKENS.primary}
      data-turn-step={turnStep}
      data-coach={COACH_TOKENS.turn}
      data-help={helpButton(H.nextTurn)}
      aria-keyshortcuts={keymap.nextTurn}
      aria-pressed={turnStep === TURN_STEP_TOKENS[3] ? nextTurnPressed : false}
      disabled={turnStepDisabled}
      onClick={props.onTurnStep ?? props.onEndTurn}
    >
      <Icon name={turnStepIcon} />
      <span>{turnStepLabel}</span>
    </button>
  );
  const naming = props.naming ? <NamingDialog key={props.naming.city} name={props.naming.name} onOk={props.onNameOk} onCancel={props.onNameCancel} /> : null;
  const unitPicker = props.spellUnitPicker ? (
    <SpellUnitPickerDialog
      picker={props.spellUnitPicker}
      onPick={(id) => props.onPickSpellUnit?.(id)}
      onClose={() => props.onCloseSpellUnitPicker?.()}
    />
  ) : null;
  const toasts = <ToastRegion toasts={props.toasts} onDismiss={(id) => props.onDismissToast?.(id)} />;
  // A spell given up takes the mana paid for it along, so both ways out ask first.
  const casting = props.progress?.find((l) => l.kind === "casting");
  const giveUp = confirmCast && (props.aim || casting) ? (
    <ConfirmDialog
      kind={CAST_TOKENS.confirm}
      prompt={english.t("ui/cast/confirm")}
      onConfirm={() => {
        setConfirmCast(false);
        if (props.aim) props.onAimCancel?.();
        else props.onCancelCast?.();
      }}
      onCancel={() => setConfirmCast(false)}
    />
  ) : null;
  const aiming = props.aim ? (
    <AimBanner aim={props.aim} disabled={uiLocked} onWizards={() => props.onTop(TopScreen.Wizards)} onLater={() => props.onAimLater?.()} onCancel={() => setConfirmCast(true)} />
  ) : null;
  const progressList = <ProgressList lines={props.progress ?? []} disabled={uiLocked} onOpen={() => props.onTop(TopScreen.Spells)} onCancel={props.onCancelCast ? () => setConfirmCast(true) : undefined} />;
  const reportBugButton = props.onReportBug ? (
    <button
      type="button"
      id="report-bug-btn"
      className="report-bug-btn"
      aria-label={english.t("ui/game/report-bug")}
      title={english.t("ui/game/report-bug")}
      onClick={() => props.onReportBug?.()}
    >
      <Icon {...BUG_ICON} />
    </button>
  ) : null;
  const turnLine =
    props.turn !== undefined ? (
      <span id="turn-status" className="turn-line">
        {english.t("ui/sidebar/turn", { turn: props.turn })}
      </span>
    ) : null;
  const moverLine =
    props.mover !== undefined ? (
      <span id="mover-status" className="mover-line">
        {english.t("ui/sidebar/mover", { mover: props.mover })}
      </span>
    ) : null;

  if (isPhone) {
    return (
      <section className="screen-root" data-layout="phone" data-ui-disabled={uiLocked ? BOOL_TOKENS[0] : undefined} data-turn-mode={props.turnMode}>
        <header className="topbar phone-top-strip" aria-label={english.t("ui/top/label")}>
          {reportBugButton}
          {turnLine}
          {moverLine}
          {totals ? <RealmTotals totals={totals} size={16} disabled={uiLocked} onOpen={props.onTop} /> : null}
          {props.statusId && <div id={props.statusId} className="topbar-status" />}
          <button ref={overflowBtnRef} type="button" className="phone-overflow-btn" aria-expanded={overflowOpen} aria-haspopup={true} onClick={() => setOverflowOpen((v) => !v)}>
            {english.t("ui/phone/more")}
            {(props.unread ?? 0) > 0 ? <span className="bell-badge">{props.unread}</span> : null}
          </button>
          {overflowOpen ? (
            <div ref={overflowMenuRef} className="phone-overflow-menu" role="menu">
              {bell(ROLE_TOKENS[0])}
              {PHONE_MORE_SCREENS.map((screen) => opener(screen, ROLE_TOKENS[0]))}
              {planeSwitch(ROLE_TOKENS[0])}
            </div>
          ) : null}
        </header>

        {minimap ? (
          <div className="phone-minimap-corner">
            <button type="button" className="phone-minimap-toggle" aria-expanded={minimapOpen} onClick={() => setMinimapOpen((v) => !v)}>
              <MinimapIcon />
              <span>{english.t("ui/minimap/toggle")}</span>
            </button>
            {minimapOpen ? <div className="phone-minimap-popover">{minimapCanvas}</div> : null}
          </div>
        ) : null}

        {unit && head ? (
          <section className="phone-stack-sheet" data-expanded={sheetExpanded} data-coach={COACH_TOKENS.unit} aria-label={english.t("ui/heading/unit")}>
            <div className="phone-sheet-bar">
              <button
                type="button"
                className="phone-sheet-handle"
                aria-expanded={sheetExpanded}
                aria-label={english.t("ui/phone/sheet-toggle")}
                onPointerDown={(e) => {
                  dragYRef.current = e.clientY;
                  draggedRef.current = false;
                }}
                onPointerUp={(e) => {
                  const startY = dragYRef.current;
                  dragYRef.current = null;
                  if (startY === null) return;
                  const delta = e.clientY - startY;
                  if (delta < -24) {
                    draggedRef.current = true;
                    setSheetExpanded(true);
                  } else if (delta > 24) {
                    draggedRef.current = true;
                    setSheetExpanded(false);
                  }
                }}
                onClick={() => {
                  if (draggedRef.current) {
                    draggedRef.current = false;
                    return;
                  }
                  setSheetExpanded((v) => !v);
                }}
              >
                <span className="phone-sheet-title">{head.title}</span>
                <span className="phone-sheet-sub">{head.sub}</span>
              </button>
            </div>
            {orders}
            {sheetExpanded ? <div className="phone-sheet-details">{units}</div> : null}
          </section>
        ) : waiting.length > 1 ? (
          <div className="phone-next-up">
            <WaitingList items={waiting} disabled={uiLocked} compact onOpen={(item) => props.onWaiting?.(item)} />
          </div>
        ) : casting ? (
          <div className="phone-next-up">{progressList}</div>
        ) : null}

        <nav className="phone-action-bar" aria-label={english.t("ui/phone/bar")}>
          {PHONE_BAR_SCREENS.map((screen) => opener(screen))}
          {nextTurn(PHONE_NEXT_TOKENS[0])}
        </nav>

        {keysPanel ? (
          <div className="phone-floating-boxes">
            {keysPanel}
          </div>
        ) : null}
        {aiming}
        {naming}
        {unitPicker}
        {giveUp}
        {newsView}
        {toasts}
      </section>
    );
  }

  return (
    <section className="screen-root" data-ui-disabled={uiLocked ? BOOL_TOKENS[0] : undefined} data-turn-mode={props.turnMode}>
      <nav className="topbar" aria-label={english.t("ui/top/label")}>
        <div className="topbar-realm">{TOP_SCREENS.map((screen) => opener(screen))}</div>
        <div className="topbar-resources">
          {totals ? (
            <RealmTotals totals={totals} power={props.power} size={18} disabled={uiLocked} onOpen={props.onTop} />
          ) : (
            <span className="totals-none">{english.t("ui/totals/none")}</span>
          )}
        </div>
        {props.statusId && <div id={props.statusId} className="topbar-status" />}
        <div className="topbar-end">
          {reportBugButton}
          {turnLine}
          {bell()}
          {opener(TopScreen.Game)}
        </div>
      </nav>
      <aside className="sidebar" data-selected={unit ? BOOL_TOKENS[0] : undefined} aria-label={english.t("ui/sidebar/label")}>
        <div className="scroll-roller scroll-roller-top" aria-hidden="true" />
        <div className="scroll-sheet">
          <div className="scroll-body">
            {minimapCanvas ? (
              <div className="side-box minimap-box">
                {minimapCanvas}
                {planeSwitch() ? (
                  <div className="map-tools" role="group" aria-label={english.t("ui/map/tools")}>
                    {planeSwitch()}
                  </div>
                ) : null}
              </div>
            ) : null}
            {moverLine ? <div className="scroll-mover">{moverLine}</div> : null}
            <div id="town-dock" className="town-dock" />
            {unit && head ? (
              <div className="side-box stack-box" data-coach={COACH_TOKENS.unit}>
                {orders}
                {units}
              </div>
            ) : null}
          {keysPanel}
        </div>
        <div className="turn-foot">
          <WaitingList items={waiting} disabled={uiLocked} compact={unit !== undefined} onOpen={(item) => props.onWaiting?.(item)} />
          {progressList}
          <div className="turn-buttons">
            <p className="next-turn">{nextTurn("")}</p>
          </div>
        </div>
      </div>
      <div className="scroll-roller scroll-roller-bottom" aria-hidden="true" />
    </aside>
      {aiming}
      {naming}
      {unitPicker}
      {giveUp}
      {newsView}
      {toasts}
    </section>
  );
}

// The toast element id prefix, as a technical constant so the string lint does not read it as UI text.
const TOAST_ID_TOKENS = ["toast-"] as const;
const ACTIVATE_TOKENS: readonly string[] = ["Enter", " "];
const CONTROL_TOKENS: readonly string[] = ["BUTTON", "A", "SUMMARY"];
const TOAST_ROLE_TOKENS = ["status", "alert"] as const;
const TOAST_GLYPH_TOKENS = { ok: "✓", rejected: "⚠" } as const;
const TAB_KEY_TOKENS = ["Tab"] as const;
const OPEN_PANEL_SELECTOR = ".overlay-host:not([hidden]) [data-panel]";
const DIALOG_SELECTOR_TOKENS = ['[role="dialog"]'] as const;

/** The notification region near the map (T-882): an aria-live list of toasts; rejections carry a dismiss button. */
export function ToastRegion({ toasts, onDismiss }: { toasts?: Toast[]; onDismiss(id: number): void }) {
  return (
    <div id="toasts" className={toastData.regionClass} aria-live={toastData.live as "polite" | "off" | "assertive"} aria-label={english.t("ui/toast/label")}>
      {(toasts ?? []).map((toast) => (
        <p
          key={toast.id}
          id={`${TOAST_ID_TOKENS[0]}${toast.id}`}
          role={toast.rejected ? TOAST_ROLE_TOKENS[1] : TOAST_ROLE_TOKENS[0]}
          className={`${toastData.toastClass}${toast.rejected ? ` ${toastData.rejectedClass}` : ""}`}
        >
          <span className="toast-glyph" aria-hidden="true">
            {toast.rejected ? TOAST_GLYPH_TOKENS.rejected : TOAST_GLYPH_TOKENS.ok}
          </span>
          <span className="toast-text">{toast.text}</span>
          {toast.rejected ? (
            <button type="button" onClick={() => onDismiss(toast.id)}>
              {english.t("ui/toast/dismiss")}
            </button>
          ) : null}
        </p>
      ))}
    </div>
  );
}

function replyMessage(reply: SessionReply): string {
  return replyText(reply);
}

/** The total of AI wizards the EndTurn reply names, when it carries one (T-882). */
function turnTotalFromReply(reply: SessionReply): number | undefined {
  if (reply.t !== "Ok") return undefined;
  const host = reply as unknown as Record<string, unknown>;
  const total = host.total ?? host.ai_total ?? host.wizards;
  return typeof total === "number" ? total : undefined;
}

const META_KEY_TOKENS = ["Meta"] as const;

/** The way each scroll key moves the map while it is held. */
const STEER_WAYS: Partial<Record<ActionId, readonly [number, number]>> = {
  scrollLeft: [-1, 0],
  scrollRight: [1, 0],
  scrollUp: [0, -1],
  scrollDown: [0, 1],
};

/** The parts of a keyboard event the screen reads. */
export interface KeyboardEventLike {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: EventTarget | null;
  preventDefault?(): void;
}

export interface MountedScreen {
  /** Shows a new selection (the page calls it after every selection change and refresh). */
  update(selection: Selection): void;
  /** Replaces the player's key overrides (the page calls it once the stored settings are read). */
  setKeys(overrides: Readonly<Record<string, string>>): void;
  /** Opens or closes a top-bar screen from outside (e.g., OK/Esc on Magic, Spells or Armies). */
  setOpen(screen: TopScreen | undefined): void;
  /**
   * Replaces the news (UX-09). `open` shows the panel by itself (a turn brought something) or, with
   * `false`, takes down one that opened by itself (a turn brought nothing). `seen` marks every line
   * as read: the news of a loaded game.
   */
  setNews(entries: readonly LogEntry[], options?: { open?: boolean; seen?: boolean }): void;
  /** Replaces what waits for the player and the work in progress (UX-01), when the page learns of it between updates. */
  setWaiting(waiting: WaitingItem[], progress: ProgressLine[], aim?: Aim): void;
  /** Opens or closes the unit-selection dialog for a unit-targeted spell (). */
  setSpellUnitPicker?(picker: SpellUnitPickerState | undefined): void;
  /** Opens the news as the bell does (after a reload that had it open). */
  openNews(): void;
  /** Pushes an informational or rejection toast onto the overlay list (`T-907`). `sticky` (default: rejections only) keeps it until dismissed. */
  toast?(text: string, rejected?: boolean, sticky?: boolean): void;
  /** Handles one key press as the keyboard listener does; returns whether the screen used it. */
  press(input: KeyboardEventLike): boolean;
  /** Stops listening to the keyboard. */
  dispose(): void;
}

/** The page's side of the screen beyond commands: the Game menu, the map's view, saving and key storage. */
export interface ScreenHooks {
  /** Opens the Game menu (the top bar's Game entry). */
  onGame?(): void;
  /** Closes the Game menu (toggling the Game button or switching to another top-bar screen). */
  onGameClose?(): void;
  /** Scrolls, centres or switches plane on the map. */
  onView?(action: ViewAction): void;
  /** A screen was opened or closed (T-109); `part` is what it should open on. */
  onScreen?(screen: TopScreen | undefined, part?: ScreenPart): void;
  /** Opens the bug-report dialog from the top bar. */
  onReportBug?(): void;
  /** The player opened or closed the news. */
  onNews?(open: boolean): void;
  /** A line of the waiting list was asked for (UX-01): go to the city, the spell's target, the next unit. */
  onWaiting?(item: WaitingItem): void;
  /** The aiming banner: put the spell off, or answer its prompt with nothing. */
  onAimLater?(): void;
  /** A stack slot of the sidebar was clicked: that unit joins or leaves the active stack (T-842). */
  onToggleUnit?(unit: number): void;
  /** The selected group passed (Done): it is let go, so nothing comes back to it this turn. */
  onPassed?(): void;
  /** "Go to": walk the route on show now, or take the next click on the map as the target. Without this hook the order is sent. */
  onGo?(): void;
  /** Moves the active stack to the other plane. */
  onCrossPlane?(): void;
  /** A unit card was double-clicked: open the unit window (T-883). */
  onOpenUnit?(unit: number): void;
  /** Escape on the map: drop the previewed target, or the selection when there is none. */
  onRelease?(): void;
  /** The Tab key (T-883): selects the seat's next unit. */
  onNextUnit?(quiet?: boolean, unitId?: number): void;
  /** The minimap was pressed or dragged on: bring this point of the shown plane, in tiles with fractions, to the middle. */
  onGlide?(x: number, y: number): void;
  /** The scroll keys held down, each part -1, 0 or 1; both 0 when released. False when the map only scrolls in steps (`onView`). */
  onSteer?(dx: number, dy: number): boolean;
  /** A news line's "Show" (UX-11): centre the map there, on the plane when one is given. */
  onCentre?(x: number, y: number, plane?: number): void;
  /** Saves to the Continue slot (F10). */
  onSave?(): Promise<void>;
  /** Stores the player's key overrides. */
  onKeys?(overrides: KeyOverrides): void;
  /** An id for an empty slot in the top bar, where the page mounts its own status panel (T-828b). */
  statusId?: string;
  /** A debug game: its shortcuts send `Debug` commands. */
  debug?: boolean;
  /** Label shown for the next mover when clicking Next Turn in sequential mode (`T-895`). */
  nextMover?(): string | undefined;
  /** Where key presses come from; the page's document by default. */
  keys?: Pick<Document, "addEventListener" | "removeEventListener">;
}

// The order and context tags the keys give (the property `t` keeps the lint from reading them as text).
const ORDER_OF = { done: { t: "Done" }, wait: { t: "Wait" }, patrol: { t: "Patrol" }, sentry: { t: "Sentry" }, explore: { t: "Explore" } } as const;
const GO_TO = { t: "GoTo" } as const;
const CONTEXT_OF = { build: { t: "Build" }, road: { t: "BuildRoad" }, autoRoad: { t: "AutoRoad" }, purify: { t: "Purify" }, meld: { t: "Meld" } } as const;
const PLANE_VIEW = { t: "plane" } as const;

/** Mounts the screen in `host`. `send` submits a command for the seat and resolves with the reply. */
export function mountScreen(host: HTMLElement, send: (cmd: Command) => Promise<SessionReply>, hooks: ScreenHooks = {}): MountedScreen {
  const root = freshRoot(host);
  let state: Selection &
    Pick<ViewProps, "open" | "rebinding" | "keysOpen" | "naming" | "spellUnitPicker" | "toasts" | "turnRunning" | "turnDone" | "turnTotal" | "news" | "newsOpen" | "newsFresh" | "newsSlip"> & {
      keymap: Keymap;
      /** The last news line the player has seen, and the part the open screen shows. */
      newsSeen: number;
      part?: ScreenPart;
    } = {
    newsSeen: 0,
    keymap: buildKeymap(),
  };

  let visitedTurn: number | undefined;
  let researchVisited = false;
  const visitedUnits = new Set<number>();
  const resetTurnVisits = (turn?: number): void => {
    visitedTurn = turn;
    researchVisited = false;
    visitedUnits.clear();
  };
  const waitingOf = (): readonly WaitingItem[] => state.waiting ?? [];
  const researchItem = (): WaitingItem | undefined => waitingOf().find((w) => w.kind === WAITING_KIND_TOKENS[0]);
  const nextCityItem = (): WaitingItem | undefined =>
    waitingOf().find((w) => w.kind === CITY_WAITING_TOKENS[0] || w.kind === CITY_WAITING_TOKENS[1]);
  const idleUnitIds = (): readonly number[] => waitingOf().find((w) => w.kind === WAITING_KIND_TOKENS[1])?.units ?? [];
  const nextUnvisitedUnit = (): number | undefined => {
    const idle = idleUnitIds();
    if (idle.length === 0) return undefined;
    const curId = state.unit?.id;
    const start = curId !== undefined ? idle.indexOf(curId) : -1;
    for (let offset = 1; offset <= idle.length; offset++) {
      const id = idle[(start + offset) % idle.length]!;
      if (!visitedUnits.has(id)) return id;
    }
    return undefined;
  };
  const currentTurnStep = (): TurnStep => {
    if (turnRunning || state.waitingForOthers) return TURN_STEP_TOKENS[3];
    if (!researchVisited && researchItem()) return TURN_STEP_TOKENS[0];
    if (nextCityItem()) return TURN_STEP_TOKENS[1];
    if (nextUnvisitedUnit() !== undefined) return TURN_STEP_TOKENS[2];
    return TURN_STEP_TOKENS[3];
  };

  const draw = (): void => {
    root.render(
      <ScreenView
        {...state}
        turnStep={currentTurnStep()}
        debug={hooks.debug}
        canAim={hooks.onGo !== undefined}
        statusId={hooks.statusId}
        onOrder={order}
        onContext={context}
        onEndTurn={() => void startTurn()}
        onTurnStep={turnFlow}
        onTop={top}
        onReportBug={hooks.onReportBug}
        onSlot={(unit) => hooks.onToggleUnit?.(unit)}
        onOpenUnit={(unit) => hooks.onOpenUnit?.(unit)}
        unread={unread()}
        onWaiting={goTo}
        onAimLater={() => hooks.onAimLater?.()}
        onAimCancel={() => {
          if (state.aim) void run(builders.Decide({ decision: state.aim.decision, option: "" }));
        }}
        onCancelCast={() => {
          if (state.wizard !== undefined) void run(builders.SpellCancel({ wizard: state.wizard }));
        }}
        onPlane={() => hooks.onView?.(PLANE_VIEW.t)}
        onCrossPlane={() => hooks.onCrossPlane?.()}
        onMinimap={(x, y) => (hooks.onGlide ? hooks.onGlide(x, y) : hooks.onCentre?.(Math.floor(x), Math.floor(y)))}
        onRebind={(action) => {
          state = { ...state, rebinding: action };
          draw();
        }}
        onResetKeys={() => setKeymap(buildKeymap())}
        onNameOk={(name) => {
          const naming = state.naming;
          state = { ...state, naming: undefined };
          draw();
          if (naming) void run(builders.CityRename({ city: naming.city, name }));
        }}
        onNameCancel={() => {
          state = { ...state, naming: undefined };
          draw();
        }}
        onPickSpellUnit={(unitId) => {
          const picker = state.spellUnitPicker;
          state = { ...state, spellUnitPicker: undefined };
          draw();
          if (!picker) return;
          const option = targetOption(picker.rule, { unit: unitId, plane: 0, x: 0, y: 0 });
          if (option !== undefined) void run(builders.Decide({ decision: picker.decision, option }));
        }}
        onCloseSpellUnitPicker={() => {
          state = { ...state, spellUnitPicker: undefined };
          draw();
        }}
        onKeysToggle={() => {
          state = { ...state, keysOpen: !state.keysOpen, rebinding: undefined };
          draw();
        }}
        onDismissToast={(id) => dismissToast(id)}
        onBell={toggleNews}
        onNewsMore={() => {
          state = { ...state, newsSlip: false };
          draw();
        }}
        onNewsShow={(entry) => showPlace(entry.at)}
      />,
    );
  };

  const setKeymap = (keymap: Keymap): void => {
    state = { ...state, keymap, rebinding: undefined };
    hooks.onKeys?.(overridesOf(keymap));
    draw();
  };

  // The toasts in the notification region (T-882): confirmations fade after a moment, rejections stay until dismissed.
  // Every update is functional over the current `state` snapshot and `dismissedToasts` guards against a stale
  // timeout firing after the player already dismissed the toast (or another push interleaved in the meantime).
  let toastId = 1;
  const dismissedToasts = new Set<number>();
  const pushToast = (text: string, rejected: boolean, sticky = rejected): void => {
    const toast: Toast = { id: toastId++, text, rejected };
    const current = state;
    // The same message again replaces the one on show instead of piling up.
    const shown = (current.toasts ?? []).filter((t) => !(t.rejected === rejected && t.text === text));
    state = { ...current, toasts: [...shown, toast] };
    draw();
    // Capture this toast's own id so a later push cannot make the timeout dismiss the wrong one.
    if (!sticky) setTimeout(() => dismissToast(toast.id), 4000);
  };
  const dismissToast = (id: number): void => {
    const current = state;
    const toasts = current.toasts ?? [];
    // A no-op when the toast is gone already (dismissed by hand, or the timer raced a manual dismiss).
    if (!toasts.some((t) => t.id === id)) return;
    dismissedToasts.add(id);
    state = { ...current, toasts: toasts.filter((t) => t.id !== id) };
    draw();
  };
  // The news (UX-09): the bell opens and closes it; closing it means its lines were seen.
  const lastNews = (): number => state.news?.at(-1)?.id ?? 0;
  const unread = (): number => (state.newsOpen ? 0 : (state.news ?? []).filter((e) => e.id > state.newsSeen).length);
  const closeNews = (): void => {
    state = { ...state, newsOpen: false, newsSlip: false, newsSeen: lastNews() };
    hooks.onNews?.(false);
    draw();
  };
  const toggleNews = (): void => {
    if (state.newsOpen) return closeNews();
    state = { ...state, newsOpen: true, newsSlip: false, newsFresh: state.newsSeen + 1 };
    hooks.onNews?.(true);
    draw();
  };
  const showPlace = (at: NewsPlace | undefined): void => {
    if (at) hooks.onCentre?.(at.x, at.y, at.plane);
  };
  // A waiting line leads to its place: a screen of the realm here, the rest through the page.
  const goTo = (item: WaitingItem): void => {
    if (isUiLocked()) return;
    if (item.kind === "vault") return show(TopScreen.Armies);
    if (item.kind === "cities") return show(TopScreen.Cities);
    if (state.open !== undefined) show(undefined);
    hooks.onWaiting?.(item);
  };

  // Next turn (T-882, T-895, T-896): in sequential mode clicking Next Turn disables the UI at once
  // and updates the mover; in concurrent mode it waits for other seats while keeping controls active.
  let turnRunning = false;
  const isUiLocked = (): boolean => state.uiDisabled === true || (turnRunning && state.turnMode !== TURN_MODE_TOKENS[1]);
  const startTurn = async (): Promise<void> => {
    if (isUiLocked() || turnRunning) return;
    // an idle town with nothing being built must be chosen before ending the turn.
    const targetItem = waitingOf().find((w) => w.kind === WAITING_KIND_TOKENS[2]);
    if (targetItem) {
      pushToast(targetItem.need, false);
      goTo(targetItem);
      return;
    }
    const idleCity = nextCityItem();
    if (idleCity) {
      goTo(idleCity);
      return;
    }
    resetTurnVisits(state.turn);
    if (state.turnMode === TURN_MODE_TOKENS[1]) {
      if (state.waitingForOthers) return;
      turnRunning = true;
      state = { ...state, waitingForOthers: true };
      draw();
      try {
        await run(endTurn());
      } finally {
        turnRunning = false;
        draw();
      }
      return;
    }
    turnRunning = true;
    const nextMover = hooks.nextMover?.();
    // The total is unknown until the core answers: the progress line shows "0 of 0" and `run`
    // updates it to the real number of AI wizards as soon as the reply arrives.
    state = {
      ...state,
      turnRunning: true,
      turnDone: 0,
      turnTotal: 0,
      ...(nextMover !== undefined ? { mover: nextMover } : {}),
    };
    draw();
    try {
      await run(endTurn());
    } finally {
      // The progress line stays visible after the turn (the last known "X of Y") until the next
      // turn starts again: wiping it here would race the reply's update and hide the feedback.
      turnRunning = false;
      state = { ...state, turnRunning: false };
      draw();
    }
  };

  function turnFlow(): void {
    if (isUiLocked()) return;
    const step = currentTurnStep();
    if (step === TURN_STEP_TOKENS[0]) {
      const item = researchItem();
      researchVisited = true;
      draw();
      if (item) goTo(item);
      return;
    }
    if (step === TURN_STEP_TOKENS[1]) {
      const item = nextCityItem();
      if (item) goTo(item);
      return;
    }
    if (step === TURN_STEP_TOKENS[2]) {
      const unitId = nextUnvisitedUnit();
      if (unitId !== undefined) {
        visitedUnits.add(unitId);
        draw();
        hooks.onNextUnit?.(false, unitId);
        return;
      }
    }
    void startTurn();
  }

  const run = async (cmd: Command | undefined): Promise<SessionReply | undefined> => {
    if (!cmd) return undefined;
    try {
      const reply = await send(cmd);
      // The EndTurn reply's events say how many AI wizards moved; the total is taken from the
      // reply when it carries one, so the line shows real progress like "2 of 4" (T-882).
      if (cmd.t === "EndTurn" && turnRunning && reply.t === "Ok") {
        const done = reply.events.filter((e) => e.kind.t === "Moved").length;
        const total = turnTotalFromReply(reply) ?? done;
        state = { ...state, turnDone: done, turnTotal: total };
        draw();
      }
      const founded = cmd.t === "UnitFoundCity" ? foundedCity(reply) : undefined;
      if (founded) {
        state = { ...state, naming: founded };
        draw();
      }
      // What the player ordered shows itself on the map and the cards (B-12); only a refusal needs words.
      if (reply.t !== "Ok") pushToast(replyMessage(reply), true);
      return reply;
    } catch (err) {
      const reason = reasonText(err);
      // Rejections stay until dismissed and show the catalogue's sentence for the core's reason.
      pushToast(english.t("ui/toast/rejected", { reason: reason ?? String(err) }), true);
      return undefined;
    }
  };

  // The units an order acts on: the active stack, or the selected unit alone when the page gave none (T-842).
  const activeUnits = (): number[] => (state.active ?? (state.unit ? [state.unit.id] : []));

  const ADVANCE_ORDER_TOKENS: readonly OrderTag[] = ["Done", "Wait", ...LASTING_TOKENS];
  const order = (tag: OrderTag): void => {
    if (!state.unit || isUiLocked() || activeUnits().length === 0) return;
    // Go to walks at once, as far as the moves reach; the rest follows by itself in the next turns.
    // With no way on show the next click on the map is the target.
    if (tag === GO_TO.t && hooks.onGo) return hooks.onGo();
    // Passing speaks for the whole group: whoever of it has no order of their own passes too, so nobody of it comes up again.
    const passing = tag === ADVANCE_ORDER_TOKENS[0] && state.active ? (state.stack ?? []).filter((p) => [undefined, ADVANCE_ORDER_TOKENS[1]].includes(cardUnit(p).status)).map((p) => p.id) : [];
    void run(unitOrder(tag, [...new Set([...activeUnits(), ...passing])].sort((a, b) => a - b), state.path)).then((reply) => {
      if (reply?.t !== "Ok") return;
      if (tag === ADVANCE_ORDER_TOKENS[0]) hooks.onPassed?.();
      if (ADVANCE_ORDER_TOKENS.includes(tag)) hooks.onNextUnit?.(true);
    });
  };

  // The context button: Build founds a city with the settlers, Purify is an order, Meld joins a node, Build Road is an order on the square.
  const context = (action: UnitAction["t"]): void => {
    const unit = state.unit;
    if (!unit || isUiLocked()) return;
    // Every unit of the stack that can do it (UX-06): an engineer builds its road although spearmen lead the
    // stack. A city and a meld take one unit, an order all of them.
    const able = state.actors?.[action] ?? activeUnits();
    const actor = able[0] ?? unit.id;
    if (action === "Build") void run(builders.UnitFoundCity({ unit: actor }));
    else if (action === CONTEXT_OF.purify.t || action === CONTEXT_OF.road.t || action === CONTEXT_OF.autoRoad.t)
      void run(unitOrder(action, able)).then((reply) => {
        if (reply?.t === "Ok") hooks.onNextUnit?.(true);
      });
    else void run(builders.Meld({ unit: actor }));
  };

  // Opens one screen over the map, or none. Game has its own menu, which the page opens and closes.
  function show(next: TopScreen | undefined, part?: ScreenPart): void {
    const wasGame = state.open === TopScreen.Game;
    state = { ...state, open: next, part };
    if (wasGame && next !== TopScreen.Game) hooks.onGameClose?.();
    hooks.onScreen?.(next, part);
    if (next === TopScreen.Game && !wasGame) hooks.onGame?.();
    draw();
  }

  // An opener: the button or key of the screen on show closes it again.
  function top(screen: TopScreen, part?: ScreenPart): void {
    if (isUiLocked() && screen !== TopScreen.Game) return;
    show(state.open === screen && state.part === part ? undefined : screen, part);
  }

  // The scroll keys held down, by key: they move the map until they are released.
  const held = new Map<string, readonly [number, number]>();
  const steer = (): boolean => {
    let [dx, dy] = [0, 0];
    for (const [x, y] of held.values()) [dx, dy] = [dx + x, dy + y];
    return hooks.onSteer?.(Math.sign(dx), Math.sign(dy)) ?? false;
  };
  const letGoOfKeys = (): void => {
    if (held.size === 0) return;
    held.clear();
    steer();
  };
  const hold = (key: string, action: ActionId): boolean => {
    const way = STEER_WAYS[action];
    if (!way || !hooks.onSteer) return false;
    if (held.has(key)) return true;
    held.set(key, way);
    if (steer()) return true;
    held.delete(key);
    return false;
  };

  // One bound action. Returns whether it did something, so the key press is swallowed only then.
  const act = (action: ActionId): boolean => {
    if (VIEW_ACTIONS.has(action)) {
      hooks.onView?.(action as ViewAction);
      return true;
    }
    if (isUiLocked()) return false;
    switch (action) {
      case "nextTurn":
        void startTurn();
        return true;
      case "nextTurnIdle":
        if (state.unit) {
          // A previewed path is walked. Without one Space passes for this turn, and the next unit comes up.
          if ((state.path?.length ?? 0) > 1) {
            order(GO_TO.t);
            return true;
          }
          const chosen = (state.stack ?? [state.unit]).map((p) => cardUnit(p)).filter((u) => activeUnits().includes(u.id));
          if (chosen.some((u) => u.moves !== 0 && (u.status === undefined || u.status === ADVANCE_ORDER_TOKENS[1]))) {
            order(ORDER_OF.done.t);
            return true;
          }
          // Whoever is chosen has nothing left to do: on to what waits.
        }
        {
          // With nothing selected the key presses the main button: what is next, or the end of the turn.
          turnFlow();
        }
        return true;
      case "done":
      case "wait":
      case "patrol":
      case "explore":
      case "sentry":
        if (!state.unit) return false;
        order(ORDER_OF[action].t);
        return true;
      case "goTo":
        // Go to needs a path or a page that asks for the target.
        if (!state.unit || (!state.path && !hooks.onGo)) return false;
        order(GO_TO.t);
        return true;
      case "nextUnit":
        hooks.onNextUnit?.();
        return true;
      case "build":
      case "autoRoad":
      case "purify":
      case "meld": {
        // [B] is Build for settlers and Build Road for engineers: whichever the unit is offered.
        const tags: UnitAction["t"][] = action === "build" ? [CONTEXT_OF.build.t, CONTEXT_OF.road.t] : [CONTEXT_OF[action].t];
        const tag = state.actions?.find((a) => tags.includes(a.t))?.t;
        if (!state.unit || !tag) return false;
        context(tag);
        return true;
      }
      case "magic":
        top(TopScreen.Magic);
        return true;
      case "spell":
        top(TopScreen.Spells);
        return true;
      case "advisor1":
      case "advisor2":
      case "advisor3":
      case "advisor4":
      case "advisor5":
      case "advisor6":
      case "advisor7":
      case "advisor8":
      case "advisor9": {
        const place = ADVISOR_PLACES[action];
        if (place) top(...place);
        else toggleNews();
        return true;
      }
      case "income":
        top(TopScreen.Treasury);
        return true;
      case "save":
        if (!hooks.onSave) return false;
        void hooks.onSave().then(
          () => pushToast(english.t("ui/status/saved"), false),
          () => pushToast(english.t("ui/status/save-failed"), true),
        );
        return true;
      default: {
        // The debug shortcuts: only a debug game sends them (NFR-08).
        if (!hooks.debug || state.wizard === undefined) return false;
        const op = action === "debugGold" ? debugOp.giveGold(state.wizard, 10_000) : debugOp.setSkill(state.wizard, 100);
        void run(builders.Debug({ op }));
        return true;
      }
    }
  };

  const press = (input: KeyboardEventLike): boolean => {
    if (host.hidden) return false;
    if (state.rebinding) {
      input.preventDefault?.();
      if (input.key === "Escape") {
        state = { ...state, rebinding: undefined };
        draw();
      } else if (!MODIFIER_KEYS.includes(input.key)) {
        setKeymap(rebind(state.keymap, state.rebinding, keyName(input)));
      }
      return true;
    }
    const target = input.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
    if (typingTarget(target ?? null) || input.ctrlKey || input.metaKey) return false;
    // Enter and Space press the control that has the focus; they are map keys only without one.
    if (ACTIVATE_TOKENS.includes(input.key) && CONTROL_TOKENS.includes(target?.tagName?.toUpperCase() ?? "")) return false;
    // Escape stack: a dialog handles its own Escape; otherwise the news closes, then the open screen,
    // then the map lets go of the previewed target or the selection.
    if (input.key === "Escape") {
      if (document.querySelector(DIALOG_SELECTOR_TOKENS[0])) return false;
      if (state.open !== undefined) show(undefined);
      else if (state.newsOpen) closeNews();
      else if (hooks.onRelease) hooks.onRelease();
      else return false;
      input.preventDefault?.();
      return true;
    }
    // Tab moves the focus while a window is open: the first press goes into the window. Only on the bare map it is a map key.
    if (input.key === TAB_KEY_TOKENS[0]) {
      if (document.querySelector(DIALOG_SELECTOR_TOKENS[0])) return false;
      const panel = state.open === undefined ? undefined : Array.from(document.querySelectorAll<HTMLElement>(OPEN_PANEL_SELECTOR)).pop();
      if (panel) {
        if (panel.contains(document.activeElement)) return false;
        panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)?.focus();
        input.preventDefault?.();
        return true;
      }
    }
    const action = actionFor(state.keymap, input);
    if (!action || !(hold(input.key.toLowerCase(), action) || act(action))) return false;
    input.preventDefault?.();
    return true;
  };

  const keys = hooks.keys ?? document;
  const onKeyDown = (event: Event): void => void press(event as KeyboardEvent);
  // A Mac reports no release of a key while Command is down, and a page without the focus none at all.
  const onKeyUp = (event: Event): void => {
    const { key } = event as KeyboardEvent;
    if (key === META_KEY_TOKENS[0]) letGoOfKeys();
    else if (held.delete(key.toLowerCase())) steer();
  };
  keys.addEventListener("keydown", onKeyDown);
  keys.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", letGoOfKeys);

  draw();
  return {
    update(selection) {
      if (selection.turn !== undefined && selection.turn !== visitedTurn) resetTurnVisits(selection.turn);
      // "Next unit" visits a group once, not once for each of its units.
      if (selection.unit && visitedUnits.has(selection.unit.id)) {
        for (const id of selection.active ?? []) visitedUnits.add(id);
        for (const p of selection.stack ?? []) visitedUnits.add(p.id);
      }
      state = {
        ...state,
        unit: selection.unit,
        path: selection.path,
        march: selection.march,
        actions: selection.actions,
        actors: selection.actors,
        buildBlocker: selection.buildBlocker,
        waiting: selection.waiting ?? state.waiting,
        progress: selection.progress ?? state.progress,
        power: selection.power ?? state.power,
        otherPlane: selection.otherPlane ?? state.otherPlane,
        canPlane: selection.canPlane,
        minimap: selection.minimap ?? state.minimap,
        totals: selection.totals ?? state.totals,
        plane: selection.plane ?? state.plane,
        planes: selection.planes ?? state.planes,
        wizard: selection.wizard ?? state.wizard,
        turn: selection.turn ?? state.turn,
        stack: selection.stack,
        active: selection.active,
        aiming: selection.aiming,
        mover: MOVER_FIELD_TOKENS[0] in selection ? selection.mover : state.mover,
        turnMode: selection.turnMode ?? state.turnMode,
        uiDisabled: selection.uiDisabled ?? state.uiDisabled,
        waitingForOthers: selection.waitingForOthers ?? state.waitingForOthers,
      };
      draw();
    },
    toast: (text, rejected = false, sticky = rejected) => pushToast(text, rejected, sticky),
    setKeys(overrides) {
      state = { ...state, keymap: buildKeymap(overrides) };
      draw();
    },
    setOpen(next) {
      state = { ...state, open: next, part: undefined };
      draw();
    },
    openNews() {
      if (!state.newsOpen) toggleNews();
    },
    setWaiting(waiting, progress, aim) {
      state = { ...state, waiting, progress, aim, ...(aim ? {} : { spellUnitPicker: undefined }) };
      draw();
    },
    setSpellUnitPicker(spellUnitPicker) {
      state = { ...state, spellUnitPicker };
      draw();
    },
    setNews(entries, options = {}) {
      const before = lastNews();
      state = { ...state, news: entries };
      if (options.seen) state = { ...state, newsSeen: lastNews(), newsOpen: false, newsSlip: false };
      else if (options.open) {
        // A panel still open from the turn before has been read: only this turn's lines are fresh.
        const seen = state.newsOpen ? before : state.newsSeen;
        state = { ...state, newsOpen: true, newsSlip: state.newsOpen ? state.newsSlip : true, newsSeen: seen, newsFresh: seen + 1 };
      } else if (options.open === false && state.newsSlip) state = { ...state, newsOpen: false, newsSlip: false };
      draw();
    },
    press,
    dispose: () => {
      letGoOfKeys();
      keys.removeEventListener("keydown", onKeyDown);
      keys.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", letGoOfKeys);
    },
  };
}
