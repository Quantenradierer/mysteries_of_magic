// The battle on the page (T-045, T-113, T-113a, T-890): full-viewport battlefield, bottom bar,
// direct cell manipulation (move/melee/breach/ranged without mode buttons), hover action & hit-odds
// previews from the core's explain rules, Wait/Done/Flee/Info/Spell/Auto, city walls/structures and
// results with raze/occupy follow-up. Nothing here decides a rule: the core checks every act,
// supplies every explain, and drives Auto commands.
import type {
  BattleInfoView,
  BattleSpellRow,
  BattleView,
  CombatantView,
  Command,
  DecisionRow,
  Event,
  ItemRow,
  RangedPreviewView,
  SessionReply,
  TreasureRow,
  UnitView,
} from "client-sdk";
import { english } from "i18n";
import { combatantAt, type Battle3DRenderer, type BattleSelection, type Cell } from "renderer";
import { expectedLoss, healthOf, isReady, marksFor, mayStrike, planFor, stagesOf, strikesBetween, type Plan, type Skills, type Strike, Why } from "./battle-plan";
import tokens from "./battle-tokens.json";
import { createBattleCanvas } from "./map-canvas";
import {
  battleAuto,
  battleBreach,
  battleCast,
  battleConquestAnswer,
  battleDone,
  battleFlee,
  battleMelee,
  battleMove,
  battleRanged,
  battleWait,
  BattleMode,
  conquestPromptOf,
  ensureWizardName,
  hasWizardName,
  mountBattleScreen,
  nameOf,
  Playback,
  replyText,
  Speed,
  strikeLines,
  wizardBanner,
  wizardLabel,
  type BattleHoverPreview,
  type BattleLogLine,
  type BattleResults,
  type StrikeLine,
} from "ui";
import { CUE, emitSfx } from "./sfx-bus";
import { coverSpoils } from "./spoils";

/** The animation speed multiplier of each playback speed; Instant skips the tweens. */
const SPEED_FACTOR: readonly number[] = [0.6, 1, 2, 0];
/** Pause after animations and log playback finish before the next Auto step, by speed. */
const AUTO_STEP_DELAY_MS: readonly number[] = [700, 300, 100, 0];
const ANIM_POLL_MS = 40;

/**
 * The abilities whose units cross an intact wall instead of breaching it (CMB-12, T-816a), named
 * as the core names them: flying, teleporting, non-corporeal and merging. The battle views do not
 * expose a movement profile, so the page reads these from each stack's unit view once ().
 */
const FLYING_TOKEN = tokens.flying;
/** Only a unit with this ability may break a wall (CMB-12). */
const WALL_CRUSHER_TOKEN = tokens.wallCrusher;
const WALL_CROSSING_TOKENS = [
  FLYING_TOKEN,
  "core:ability/teleporting",
  "core:ability/non-corporeal",
  "core:ability/merging",
];

export interface BattleHost {
  /** The element the battlefield canvas goes in. */
  field: HTMLElement;
  /** The element the panel and the results dialog are mounted in. */
  panel: HTMLElement;
  /** Notifies the page whenever a battle opens or closes so the overland UI can hide/show (T-890). */
  onActive?(active: boolean): void;
  /** The Movement and Spell Animations toggles (SYS-02), read when a battle opens and on each redraw. */
  animations?(): { movement: boolean; spells: boolean };
  /** Online combat turn countdown length in seconds (60 s for MystServer); omitted locally (T-831a). */
  turnTimerSecs?: number;
}

/**
 * Where the screen's acts go and where its battle comes from. The local core
 * (`CoreClient`) answers an act at once; an online seat sends it to the server and gets no reply
 * here: the result arrives as a batch, or as a refusal, and the page passes it on.
 */
export interface BattleLink {
  /** The one seat the page plays. Left out, the page plays every side (the single-player demo). */
  seat?: number;
  /** The one seat a person plays while the page carries the acts of all: the computer chooses the other wizards' acts. */
  human?: number;
  /** Sends one act for `seat`. Resolves with the core's reply, or `undefined` when it comes later. */
  send(seat: number, cmd: Command): Promise<SessionReply | undefined>;
  /** The battle `seat` leads a side of, as its view holds it. */
  battleView(seat: number): Promise<BattleView | null>;
  /** Extra battle view (city walls/structures, Auto flags, ammo, spells, wizards), when available. */
  battleInfo?(seat: number): Promise<BattleInfoView | null>;
  /** Melee hit-chance preview with explanation from the core (T-890). */
  meleePreview?(seat: number, attacker: number, target: number): Promise<RangedPreviewView | null>;
  /** Ranged hit-chance preview with explanation from the core (T-113, T-890). */
  rangedPreview?(seat: number, attacker: number, target: number): Promise<RangedPreviewView | null>;
  /** Next deterministic legal command for an Auto-controlled side (T-113a). */
  battleAutoStep?(seat: number): Promise<Command | null>;
  /** Unit info view for the Info button and right-click (T-113). */
  unitView?(seat: number, unit: number): Promise<UnitView | null>;
  /** Open decisions for `seat`, used to show raze/occupy after a city capture (T-113a). */
  decisions?(seat: number): Promise<DecisionRow[] | null>;
  /** The treasure the seat won on the battle's tile, and the items it holds now, for the results window (UX-24). */
  spoils?(seat: number, x: number, y: number): Promise<{ rows: TreasureRow[]; items: ItemRow[] } | null>;
  /** The seat's items before the battle, to tell which one the win added. */
  vaultItems?(seat: number): Promise<ItemRow[] | null>;
  /** Opens the screen where the seat equips its items (UX-24); left out where there is none. */
  equip?(): void;
}

/** The battle controller the page holds: it follows the seat's battle and reports when it is closed. */
export interface BattleControl {
  /** Brings the battle up to date with the seat's view; `null` when the seat is in none. */
  sync(view: BattleView | null): void;
  /**
   * The battle after one accepted input and that input's events: the difference is played as log
   * lines, and a `BattleEnded` among the events brings up the results once they have played.
   */
  advance(view: BattleView | null, events: Event[]): void;
  /** Shows that the core refused the seat's last act. */
  refused(reason: string): void;
  /** Whether a battle is on the page, so the map and overland chrome are hidden. */
  active(): boolean;
  /** Sends one battle command for the side that acts, through the same path as a click. */
  command(cmd: Command): Promise<SessionReply | undefined>;
  /** What the browser tests read. */
  debug: BattleDebug;
}

/** The debug hook the browser tests read (test/demo.test.ts, e2e/online-battle.spec.ts). Not part of the game. */
export interface BattleDebug {
  ready: boolean;
  view(): BattleView | null;
  info(): BattleInfoView | null;
  command(cmd: Command): Promise<SessionReply | undefined>;
  finished(): boolean;
  /** The stack selected on the field, if any. */
  selected(): number | null;
  /** The refusal the panel shows, if any. */
  message(): string | null;
  /** Every log line the screen has queued to play, in order. */
  lines(): string[];
  /** Simulates a left-click on battlefield cell `(x, y)`. */
  pick(x: number, y: number): void;
  /** Simulates a tap with a finger: the first previews, the second on the same cell acts. */
  tap(x: number, y: number): void;
  /** Simulates hovering over battlefield cell `(x, y)` (T-890). */
  hover(x: number, y: number): void;
  /** Simulates pointer leaving the battlefield canvas (T-890). */
  leave(): void;
  /** Simulates a right-click on battlefield cell `(x, y)` to open unit Info. */
  help(x: number, y: number): void;
  /** The client point at the middle of cell `(x, y)`, when the canvas can tell and shows it. */
  point(x: number, y: number): { x: number; y: number } | null;
  /** Whether Auto combat is active for the currently acting side. */
  autoActive(): boolean;
}

/** One log line, in the page's language. The keys are literal so the string lint can check them. */
function lineText(line: StrikeLine, unitName: string, by: string | undefined): string {
  const result =
    line.key === "battle/log/fell"
      ? english.t("battle/log/fell", { unit: unitName })
      : line.key === "battle/log/wounded"
        ? english.t("battle/log/wounded", { unit: unitName, health: line.health })
        : line.key === "battle/log/unhurt"
          ? english.t("battle/log/unhurt", { unit: unitName })
          : english.t("battle/log/figures", { unit: unitName, figures: line.figures });
  return by ? english.t("battle/log/by", { by, result }) : result;
}

/** Event lines beyond figure deltas (fizzled / countered spells). */
function eventLines(events: Event[]): string[] {
  const out: string[] = [];
  for (const e of events) {
    if (e.kind.t === "SpellFizzled") {
      out.push(english.t("battle/log/fizzled", { spell: nameOf(e.kind.spell) }));
    } else if (e.kind.t === "SpellCountered") {
      const by = hasWizardName(e.kind.by) ? wizardLabel(e.kind.by) : english.t("battle/side/rival");
      out.push(english.t("battle/log/countered", { spell: nameOf(e.kind.spell), by }));
    }
  }
  return out;
}

/** A side no wizard leads (neutrals, guardians): its seat in the view, and the grey it wears. */
const NEUTRAL_SEAT = 0xffffffff;
const NEUTRAL_CLOTH = 0x8c8c86;

/** The banner colour of a side as a number: grey for a side without a wizard, undefined for a wizard whose banner is unknown. */
function bannerOf(seat: number | undefined, wizard: number | null | undefined): number | undefined {
  // Without its own colour such a side would wear the crest of its place, which can be the player's.
  if (seat === NEUTRAL_SEAT) return NEUTRAL_CLOTH;
  const colour = wizard == null ? undefined : wizardBanner(wizard)?.colour;
  return colour !== undefined && /^#[0-9a-f]{6}$/i.test(colour) ? parseInt(colour.slice(1), 16) : undefined;
}

/** The seat that acts in `view`: the seat of the side whose turn it is. */
const actingSeat = (view: BattleView): number => view.sides[view.active].seat;

/** What the battle needs of its canvas: `Battle3DRenderer`, or a stand-in in the Node tests. */
export type BattleSurface = Pick<Battle3DRenderer, "update" | "onPick"> &
  Partial<Pick<Battle3DRenderer, "onHelp" | "onHover" | "drawnFeatures" | "setAnimations" | "skipAnimations" | "busy">> & {
    /** The client point at the middle of a cell (3D only); the browser tests click there. */
    pointOf?(cell: Cell): { x: number; y: number } | undefined;
    /** Calls back with a clicked cell; `touch` is set for a finger, which cannot hover. */
    onPick(handler: (cell: Cell, touch?: boolean) => void): void;
    /** Resolves when nothing moves any more (3D only). Without it the page shows every step at once. */
    settled?(): Promise<void>;
  };

/** The log keeps this many lines for the battle info window. */
const LOG_KEEP = 200;
/** A click this soon after the selection moved on by itself was meant for the stack before. */
const SLIP_MS = 350;
/** How often the page looks whether an online move has come back, and how long it waits. */
const ARRIVE = { every: 50, tries: 80 };

export async function startBattle(
  link: BattleLink,
  host: BattleHost,
  onClose: () => void,
  surface: (field: HTMLElement) => Promise<BattleSurface> = (field) => createBattleCanvas(field),
): Promise<BattleControl> {
  host.field.hidden = true;
  host.panel.hidden = true;
  const renderer = await surface(host.field);
  let view: BattleView | undefined;
  let info: BattleInfoView | undefined;
  // The content ID and max figure count of each stack's unit, read from battle info or asked once per stack.
  const kinds = new Map<number, string>();
  const maxFigures = new Map<number, number>();
  const asked = new Set<number>();
  // The abilities of each stack, asked once: who crosses walls, who flies, who breaks a wall ().
  const abilities = new Map<number, readonly string[]>();
  const askedAbilities = new Set<number>();
  // What one step costs a stack, once a step of its own has shown it.
  const stepCosts = new Map<number, number>();
  const learnKinds = (current: BattleView): void => {
    for (const wizId of info?.wizards ?? []) {
      if (wizId != null && !hasWizardName(wizId)) ensureWizardName(wizId);
    }
    for (const c of info?.combatants ?? []) {
      if (c.record) kinds.set(c.unit, c.record);
      if (c.card?.max_figures) maxFigures.set(c.unit, c.card.max_figures);
    }
    if (!link.unitView) return;
    const mine = mySeat() ?? actingSeat(current);
    // What a seat may not see of the other side, that side's own seat tells: only names and kinds of movement are read.
    const ask = async (c: CombatantView): Promise<UnitView | null | undefined> =>
      (await link.unitView?.(mine, c.unit)) ?? (link.seat === undefined ? await link.unitView?.(current.sides[c.side].seat, c.unit) : null);
    for (const c of current.combatants) {
      if (kinds.has(c.unit) || asked.has(c.unit)) continue;
      asked.add(c.unit);
      void ask(c).then((unit) => {
        if (!unit) return;
        if (unit.record !== null) kinds.set(c.unit, unit.record);
        if (unit.card?.max_figures) maxFigures.set(c.unit, unit.card.max_figures);
        if (open && view) draw();
      }, () => asked.delete(c.unit));
    }
    for (const c of current.combatants) {
      if (abilities.has(c.unit) || askedAbilities.has(c.unit)) continue;
      askedAbilities.add(c.unit);
      void ask(c).then((unit) => {
        if (!unit) return;
        abilities.set(c.unit, unit.abilities);
        if (open && view) draw();
      }, () => askedAbilities.delete(c.unit));
    }
  };
  let open = false;
  let finished = false;
  let results: BattleResults | undefined;
  let resultsShown = false;
  let conquestSeat: number | undefined;
  let selected: number | undefined;
  let mode: BattleMode = BattleMode.Select;
  let speed: Speed = Speed.Normal;
  let line: string | undefined;
  let message: string | undefined;
  let hoverPreview: BattleHoverPreview | undefined;
  let hoverExplainOpen = false;
  let hoverToken = 0;
  // The strike the player's last act makes; empty for an act that is none, unset for a change from elsewhere.
  let sentStrikes: Strike[] | undefined;
  /** The way the player's last move takes. */
  let sentPath: Cell[] | undefined;
  /** Whether it told a unit that it is done: the last one of them passes the turn. */
  let sentDone = false;
  /** The cell a finger tapped once: a second tap on it does what the preview says. */
  let tapped: Cell | undefined;
  let hovered: Cell | undefined;
  /** A move that goes on to strike is under way. */
  let underway = false;
  /** The battle in which the rival's side was handed to the computer. */
  let rivalOnAuto: number | undefined;
  let slipUntil = 0;
  /** What the field shows while the opponent's turn is played back, instead of the battle as it stands. */
  let shown: BattleView | undefined;
  let playToken = 0;
  let extra: Pick<BattleSelection, "strikes" | "walk"> = { strikes: [] };
  const log: BattleLogLine[] = [];
  /** Lines of the log still held back: what they tell has not been played on the field yet. */
  let heldLines = 0;
  let priorCasualties: [string[], string[]] = [[], []];
  let pendingSpell: BattleSpellRow | undefined;
  let inspectedUnit: UnitView | undefined;
  let autoTimer: ReturnType<typeof setTimeout> | undefined;
  let autoRunning = false;
  let extrasToken = 0;
  let turnKey: string | undefined;
  let turnDeadline: number | undefined;
  let turnTick: ReturnType<typeof setInterval> | undefined;
  const played: string[] = [];

  const syncTurnTimer = (current: BattleView | undefined): void => {
    if (!host.turnTimerSecs || !current || finished) {
      if (turnTick !== undefined) {
        clearInterval(turnTick);
        turnTick = undefined;
      }
      turnKey = undefined;
      turnDeadline = undefined;
      return;
    }
    const nextKey = `${current.battle}:${current.turn}:${current.active}`;
    if (nextKey !== turnKey) {
      turnKey = nextKey;
      turnDeadline = Date.now() + host.turnTimerSecs * 1000;
    }
    if (turnTick === undefined) {
      turnTick = setInterval(() => draw(), 1000);
    }
  };

  const setOpen = (next: boolean): void => {
    if (open === next) return;
    open = next;
    host.field.hidden = !next;
    host.panel.hidden = !next;
    host.onActive?.(next);
  };

  const selectedStack = (): CombatantView | undefined =>
    view && selected !== undefined ? view.combatants.find((c) => c.unit === selected) : undefined;
  const unitExtra = (unitId: number) => info?.combatants.find((c) => c.unit === unitId);
  const canShoot = (unit: CombatantView): boolean => {
    const u = unitExtra(unit.unit);
    return !unit.struck && Boolean(u && u.ammo > 0 && u.ranged > 0);
  };
  const skillsOf = (unit: CombatantView): Skills => {
    const has = (token: string): boolean => (abilities.get(unit.unit) ?? []).includes(token);
    const crosses = WALL_CROSSING_TOKENS.some(has);
    return { crosses, flies: has(FLYING_TOKEN), breaks: unit.side === 1 && !crosses && has(WALL_CRUSHER_TOKEN), shoots: canShoot(unit), stepCost: stepCosts.get(unit.unit) };
  };
  const ready = (current: BattleView, unit: CombatantView): boolean =>
    isReady(current, unit, skillsOf) || (!unit.done && !unit.struck && Boolean(unitExtra(unit.unit)?.hero) && (unitExtra(unit.unit)?.hero_mana ?? 0) > 0);
  const readyUnits = (current: BattleView): CombatantView[] => current.combatants.filter((c) => c.side === current.active && ready(current, c));
  const combatantLabel = (unitId: number): string => {
    const rec = kinds.get(unitId) ?? unitExtra(unitId)?.record;
    return rec ? nameOf(rec) : english.t("battle/hud/card", { unit: unitId });
  };
  /** The seat whose side the player leads; none where the page plays every side. */
  const mySeat = (): number | undefined => link.seat ?? link.human;
  const ours = (current: BattleView): boolean => mySeat() === undefined || actingSeat(current) === mySeat();
  /** A rival wizard's turn in a single-player game: nobody else gives its orders, so the page asks the core for them. */
  const rivalTurn = (current: BattleView): boolean => link.seat === undefined && Boolean(link.battleAutoStep) && !ours(current);
  const controlSideOf = (current: BattleView): number => {
    if (mySeat() === undefined) return current.active;
    return current.sides[0].seat === mySeat() ? 0 : 1;
  };
  const canControl = (current: BattleView): boolean =>
    mySeat() === undefined || current.sides.some((s) => s.seat === mySeat());

  const clearHover = (): void => {
    hoverToken++;
    hoverPreview = undefined;
    hoverExplainOpen = false;
    tapped = undefined;
  };

  /** Selects one stack and forgets what was half begun with another. */
  const select = (unit: number | undefined): void => {
    selected = unit;
    mode = BattleMode.Select;
    clearHover();
    pendingSpell = undefined;
  };

  /** Shows why nothing happened. */
  const say = (text: string): void => {
    message = text;
    draw();
  };

  const cancelAuto = (): void => {
    if (autoTimer !== undefined) {
      clearTimeout(autoTimer);
      autoTimer = undefined;
    }
    autoRunning = false;
  };

  /**
   * UX-23: a battle starts with the first unit that can act selected, and moves on by itself once that unit has nothing
   * left to do: the next one in order, those told to wait last. A unit that can still walk stays selected (as in standard).
   */
  const autoSelect = (): void => {
    if (!view || finished || !ours(view) || info?.auto[view.active]) return;
    const current = selectedStack();
    if (current && !current.waiting && ready(view, current)) return;
    const next = following(1);
    if (next?.unit === selected) return;
    if (selected !== undefined) slipUntil = performance.now() + SLIP_MS;
    select(next?.unit);
  };

  /** The unit that can act after the selected one (or before it), units told to wait after the others. */
  const following = (way: 1 | -1): CombatantView | undefined => {
    if (!view) return undefined;
    const side = view.combatants.filter((c) => c.side === view!.active);
    const at = side.findIndex((c) => c.unit === selected);
    const round = way === 1 ? [...side.slice(at + 1), ...side.slice(0, at + 1)] : [...side.slice(0, Math.max(0, at)).reverse(), ...side.slice(Math.max(0, at)).reverse()];
    const able = round.filter((c) => ready(view!, c));
    return able.find((c) => !c.waiting && c.unit !== selected) ?? able.find((c) => c.unit !== selected) ?? able[0];
  };

  const draw = (): void => {
    if (!open || !view) return;
    const currentView = shown ?? view;
    learnKinds(currentView);
    const playing = shown !== undefined;
    const unit = playing ? undefined : selectedStack();
    const autoOn = Boolean(info?.auto[currentView.active]);
    const free = unit !== undefined && !autoOn && !finished;
    const casting = pendingSpell !== undefined && !playing;
    const marks = free && !casting ? marksFor(currentView, unit, skillsOf) : { reach: [], targets: [], rangedTargets: [], breachCells: [] };
    const targets = casting
      ? currentView.combatants.filter((c) => (c.side === currentView.active) === pendingSpell!.target_friendly).map((c) => c.unit)
      : marks.targets;
    const able = playing || autoOn || finished || !ours(currentView) || casting ? [] : readyUnits(currentView).map((c) => c.unit);
    const onCity = info?.enchantments?.filter((e) => e.side === 2) ?? [];
    const city =
      info?.is_city && info.city_block
        ? { block: info.city_block, buildings: info.city_buildings, fire: onCity.some((e) => e.record === "core:spell/wall-of-fire"), darkness: onCity.some((e) => e.record === "core:spell/wall-of-darkness") }
        : undefined;
    const toggles = host.animations?.();
    renderer.setAnimations?.({ movement: toggles?.movement ?? true, spells: toggles?.spells ?? true, speed: SPEED_FACTOR[speed] });
    renderer.update(currentView, {
      ...extra,
      unit: casting ? undefined : unit?.unit,
      ...marks,
      targets,
      cast: casting ? (pendingSpell!.target_friendly ? "friendly" : "enemy") : undefined,
      ready: able,
      path: casting ? undefined : hoverPreview?.path,
      mine: controlSideOf(view),
      city,
      kinds,
      maxFigures,
      banners: [bannerOf(currentView.sides[0]?.seat, info?.wizards?.[0]), bannerOf(currentView.sides[1]?.seat, info?.wizards?.[1])],
    });
    // A step is told once: the next drawing of the same view shows nobody walking or striking.
    extra = { strikes: [] };
    const turnSecondsLeft =
      host.turnTimerSecs && !finished && turnDeadline !== undefined
        ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000))
        : null;
    panel.update({
      view: currentView,
      selected: unit,
      ready: able,
      playing: playing || underway,
      log: playing ? log.slice(0, log.length - heldLines) : log,
      kinds,
      mode,
      speed,
      line,
      message,
      results: resultsShown && !playing ? results : undefined,
      info,
      hoverPreview,
      hoverExplainOpen,
      pendingSpell,
      inspectedUnit,
      canControl: canControl(view),
      controlSide: controlSideOf(view),
      turnSecondsLeft,
      finished,
    });
  };

  const scheduleAuto = (): void => {
    if (autoTimer !== undefined || autoRunning || !open || finished || !view || !info) return;
    if (!info.auto[view.active] || !(ours(view) || rivalTurn(view)) || !link.battleAutoStep) return;
    const delay = speed === Speed.Instant ? 0 : 25;
    autoTimer = setTimeout(() => {
      // The next act waits until the last one has been seen; Skip and the Instant speed cut that short.
      const timer = autoTimer;
      void allSeen().then(() => {
        if (timer === undefined || autoTimer !== timer) return;
        autoTimer = undefined;
        void runAutoStep();
      });
    }, delay);
  };

  const stopAutoOnError = (): void => {
    cancelAuto();
    if (!view) return;
    const side = controlSideOf(view);
    const battleId = view.battle;
    const seat = link.seat ?? view.sides[side].seat;
    if (info?.auto[side]) {
      const nextAuto: [boolean, boolean] = [info.auto[0], info.auto[1]];
      nextAuto[side] = false;
      info = { ...info, auto: nextAuto };
      void link.send(seat, battleAuto(battleId, side));
    }
    draw();
  };

  /** Resolves once the field is still; at once where it cannot tell. */
  const seen = (): Promise<void> => renderer.settled?.() ?? Promise.resolve();

  /** Resolves once the opponent's turn has been played back, too. */
  const allSeen = async (): Promise<void> => {
    await seen();
    while (shown) {
      await new Promise((resolve) => setTimeout(resolve, ARRIVE.every));
      await seen();
    }
  };

  /** Plays the opponent's turn on the field, step by step, before the player gets the next one. */
  const playBack = async (before: BattleView, after: BattleView, side: number): Promise<void> => {
    if (!renderer.settled || speed === Speed.Instant) return;
    const stages = stagesOf(before, after, side);
    if (stages.length === 0) return;
    const token = ++playToken;
    for (const stage of stages) {
      shown = stage.view;
      extra = { strikes: stage.strikes };
      draw();
      await seen();
      if (token !== playToken) return;
    }
    shown = undefined;
    draw();
  };

  /** Ends the playback: the field shows the battle as it stands. */
  const stopPlayback = (): void => {
    playToken++;
    shown = undefined;
  };

  /** Ends the turn of a rival who has nothing legal left to do, so that the battle cannot stand still. */
  const passRival = async (current: BattleView): Promise<void> => {
    for (const c of current.combatants.filter((u) => u.side === current.active && !u.done)) {
      if (!open || finished || !view || view.battle !== current.battle || view.active !== current.active) return;
      const reply = await act(battleDone(current.battle, c.unit));
      if (reply && reply.t !== "Ok") return;
    }
  };

  const runAutoStep = async (): Promise<void> => {
    if (autoRunning || !open || finished || !view || !info || !link.battleAutoStep) return;
    if (!info.auto[view.active] || !(ours(view) || rivalTurn(view))) return;
    autoRunning = true;
    let failed = false;
    // Set when the step loop ends without another command to send (): a `null` step or a
    // closed/finished battle must not reschedule, or the loop spins against an unchanged view.
    let done = false;
    try {
      const seat = link.seat ?? actingSeat(view);
      const cmd = await link.battleAutoStep(seat);
      if (!open || finished || !view || !info?.auto[view.active]) {
        done = true;
        return;
      }
      if (cmd) {
        const reply = await act(cmd);
        if (reply && reply.t !== "Ok") failed = true;
      } else {
        // The side has no legal step left: stop, do not reschedule (). A rival's turn must end all the same.
        done = true;
        if (rivalTurn(view)) await passRival(view);
      }
    } catch {
      failed = true;
    } finally {
      autoRunning = false;
      if (failed && view && rivalTurn(view)) void passRival(view);
      else if (failed) stopAutoOnError();
      else if (!done) scheduleAuto();
    }
  };

  const refreshExtras = async (current: BattleView): Promise<void> => {
    if (!link.battleInfo) return;
    const token = ++extrasToken;
    const seat = mySeat() ?? actingSeat(current);
    const nextInfo = (await link.battleInfo(seat)) ?? undefined;
    if (token !== extrasToken || !open || finished || view?.battle !== current.battle) return;
    info = nextInfo;
    draw();
    if (info && !info.auto[current.active] && rivalTurn(current)) {
      // The core suggests acts only for a side on Auto. The flag goes back and forth, so it is set once per battle.
      if (rivalOnAuto === current.battle) return void passRival(current);
      rivalOnAuto = current.battle;
      const seen = await link.send(actingSeat(current), battleAuto(current.battle, current.active));
      if (seen?.t === "Ok" && open && !finished && view?.battle === current.battle) await refreshExtras(view);
      else if (view) await passRival(view);
      return;
    }
    if (info?.auto[current.active]) scheduleAuto();
    else cancelAuto();
  };

  const checkConquest = async (current: BattleView): Promise<void> => {
    if (!link.decisions || !results) return;
    const mine = mySeat();
    const seats = mine !== undefined ? [mine] : [current.sides[1].seat, current.sides[0].seat];
    for (const s of seats) {
      const prompt = conquestPromptOf(await link.decisions(s));
      if (prompt) {
        if (!open || !finished || !results) return;
        conquestSeat = s;
        results = { ...results, conquest: prompt };
        draw();
        return;
      }
    }
  };

  // The item and treasure a win brings, for the results window (UX-24). The page does not raise
  // its own treasure dialog for the same tile.
  let itemsBefore = 0;
  const snapshotItems = async (seat: number): Promise<void> => {
    const items = await link.vaultItems?.(seat);
    itemsBefore = items ? items.reduce((m, i) => Math.max(m, i.id), 0) : 0;
  };
  const checkSpoils = async (current: BattleView): Promise<void> => {
    if (!link.spoils || !results || results.winner === null) return;
    const mine = mySeat();
    const seats = mine !== undefined ? [mine] : [current.sides[1].seat, current.sides[0].seat];
    const ended = results;
    coverSpoils(current.x, current.y);
    for (const s of seats) {
      const got = await link.spoils(s, current.x, current.y);
      if (!got || got.rows.length === 0) continue;
      if (!open || !finished || results !== ended) return;
      const item = got.rows.some((r) => r.kind === "item")
        ? got.items.filter((i) => i.id > itemsBefore).sort((a, b) => b.id - a.id)[0]
        : undefined;
      results = { ...results, treasure: got.rows, item };
      draw();
      return;
    }
  };

  const playback = new Playback<string>({
    show: (text) => {
      line = text;
      draw();
    },
    done: () => {
      resultsShown = finished;
      draw();
    },
  });

  const sync = (next: BattleView | null): void => {
    // A finished battle keeps showing its results, but a view for another battle (reconnect,
    // save-load, seat switch) replaces it and an explicit clear (leave, restart) closes it; the
    // queued log lines are dropped first so they cannot leak into the next battle ().
    if (finished && open && next !== null && next.battle === view?.battle) return;
    if (finished && open) playback.skip();
    if (!next) {
      cancelAuto();
      syncTurnTimer(undefined);
      if (open) {
        setOpen(false);
        playback.skip();
        finished = false;
        results = undefined;
        resultsShown = false;
        conquestSeat = undefined;
        info = undefined;
        select(undefined);
        stopPlayback();
        inspectedUnit = undefined;
        priorCasualties = [[], []];
        renderer.update(undefined);
        panel.update(undefined);
      }
      view = undefined;
      return;
    }
    if (!open || finished) {
      setOpen(true);
      finished = false;
      results = undefined;
      resultsShown = false;
      conquestSeat = undefined;
      select(undefined);
      stopPlayback();
      underway = false;
      message = undefined;
      info = undefined;
      inspectedUnit = undefined;
      log.length = 0;
      stepCosts.clear();
      priorCasualties = [[], []];
      void snapshotItems(mySeat() ?? actingSeat(next));
    }
    view = next;
    syncTurnTimer(next);
    if (selected !== undefined && (!selectedStack() || !ours(next))) {
      select(undefined);
    }
    autoSelect();
    draw();
    void refreshExtras(next);
  };

  const advance = (next: BattleView | null, events: Event[]): void => {
    const before = view;
    const [made, path, sentLast] = [sentStrikes, sentPath, sentDone];
    sentStrikes = sentPath = undefined;
    sentDone = false;
    if (!open || !before) return sync(next);
    if (finished) {
      // The battle is over and its results are showing: only a view for another battle replaces
      // them; a null view here is the ended battle's absence, not a reason to close ().
      if (next && next.battle !== before.battle) sync(next);
      return;
    }
    const endedEvent = events.find((e) => e.kind.t === "BattleEnded" && e.kind.battle === before.battle);
    const k = endedEvent?.kind.t === "BattleEnded" ? endedEvent.kind : undefined;
    if (k) {
      finished = true;
      cancelAuto();
      results = { winner: k.winner, losses: k.losses, experience: k.experience, fame: k.fame, gold: k.gold, casualties: k.casualties };
      void checkConquest(before);
      void checkSpoils(before);
    } else if (!next || next.battle !== before.battle) {
      return sync(next);
    }
    message = undefined;
    clearHover();
    pendingSpell = undefined;
    let after: BattleView;
    if (!finished) {
      after = next!;
      for (const c of before.combatants) {
        if (after.combatants.some((a) => a.unit === c.unit)) continue;
        const rec = kinds.get(c.unit) ?? unitExtra(c.unit)?.record;
        if (rec && (c.side === 0 || c.side === 1)) priorCasualties[c.side].push(rec);
      }
    } else if (next && next.battle === before.battle) {
      // The view core still holds the battle after it ended: its combatants are the truth ().
      after = next;
    } else {
      // BattleEnded without a following view: keep every survivor on the canvas and log only the
      // units that fell on this final step, subtracting casualties already recorded earlier in the
      // battle so surviving duplicates of the same unit type are not killed ().
      const remaining = new Map<number, string[]>([
        [0, [...(k?.casualties?.[0] ?? [])]],
        [1, [...(k?.casualties?.[1] ?? [])]],
      ]);
      for (const side of [0, 1] as const) {
        const pool = remaining.get(side)!;
        for (const rec of priorCasualties[side]) {
          const at = pool.indexOf(rec);
          if (at >= 0) pool.splice(at, 1);
        }
      }
      const fallen = new Set<number>();
      for (const c of before.combatants) {
        const pool = remaining.get(c.side);
        if (!pool) continue;
        const rec = kinds.get(c.unit) ?? unitExtra(c.unit)?.record;
        if (!rec) continue;
        const at = pool.indexOf(rec);
        if (at >= 0) {
          pool.splice(at, 1);
          fallen.add(c.unit);
        }
      }
      after = { ...before, combatants: before.combatants.filter((c) => !fallen.has(c.unit)) };
    }
    // Who acted in this step: the player's own act, and the whole turn of the opponent when the core played it in between.
    const mine = controlSideOf(before);
    const passed = !finished && (after.active !== before.active || after.turn !== before.turn);
    // The core played the opponent's whole turn inside the player's last act, or this is one act of a rival who sends his own.
    const wholeTurn = ours(before) && sentLast && (finished || (passed && after.active === before.active));
    const enemyActed = wholeTurn || !ours(before);
    const foes = enemyActed ? strikesBetween(before, after, 1 - mine, wholeTurn) : [];
    const strikes = [...(made ?? []), ...foes];
    if (path && after.combatants.some((c) => c.unit === selected)) learnStep(before, after, path);
    view = after;
    syncTurnTimer(finished ? undefined : after);
    if (passed || selectedStack() === undefined || !ours(after)) select(undefined);
    else if (mode === BattleMode.Cast) mode = BattleMode.Select;
    const changes = strikeLines(before, after, strikes.map((s) => s.target));
    const spells = eventLines(events);
    if (spells.length > 0) emitSfx(CUE.spell);
    else if (strikes.length > 0 || changes.length > 0) emitSfx(strikes[0]?.ranged ? CUE.ranged : CUE.melee);
    const byOf = (unit: number): string | undefined => {
      const names = [...new Set(strikes.filter((s) => s.target === unit).map((s) => combatantLabel(s.by)))];
      return names.length > 0 ? names.join(english.t("battle/results/list-sep")) : undefined;
    };
    const entries: BattleLogLine[] = [
      ...spells.map((text) => ({ turn: before.turn, text })),
      ...changes.map((l) => ({ turn: before.turn, text: lineText(l, combatantLabel(l.unit), byOf(l.unit)), mine: before.combatants.find((c) => c.unit === l.unit)?.side === mine })),
    ];
    log.push(...entries);
    log.splice(0, Math.max(0, log.length - LOG_KEEP));
    const lines = entries.map((e) => e.text);
    played.push(...lines);
    heldLines = wholeTurn ? entries.length : 0;
    stopPlayback();
    extra = { strikes, walk: path };
    // First the player's own blow, then the opponent's turn as it went.
    if (wholeTurn) void playBack(before, after, 1 - mine);
    if (lines.length > 0) playback.push(lines);
    else resultsShown = finished;
    autoSelect();
    draw();
    if (!finished && next) void refreshExtras(next);
  };

  const refused = (reason: string): void => {
    sentStrikes = sentPath = undefined;
    message = english.t("ui/status/refused", { reason });
    draw();
    // A refusal during Auto stops Auto (): retrying the same refused act would loop
    // forever. `stopAutoOnError` is idempotent, so a second call only redraws.
    if (view && !finished && (autoTimer !== undefined || autoRunning || info?.auto[view.active])) {
      stopAutoOnError();
    }
  };

  const act = async (cmd: Command, seatOverride?: number): Promise<SessionReply | undefined> => {
    if (!view || finished) throw new Error(english.t("battle/status/over"));
    sentStrikes = [];
    sentPath = undefined;
    if (cmd.t === "BattleAct") {
      const a = cmd.act;
      if (a.k === "Melee" || a.k === "Ranged") sentStrikes = [{ by: a.unit, target: a.target, ranged: a.k === "Ranged" }];
      if (a.k === "Move") sentPath = a.path;
      sentDone = a.k === "Done";
    }
    const seat = seatOverride ?? link.seat ?? actingSeat(view);
    const reply = await link.send(seat, cmd);
    if (!reply) return undefined;
    if (reply.t !== "Ok") {
      sentStrikes = sentPath = undefined;
      message = replyText(reply);
      draw();
      return reply;
    }
    advance(await link.battleView(mySeat() ?? seat), reply.events);
    return reply;
  };

  /** What a step costs, read from a walk that left points over; the marks of the next walk follow it. */
  const learnStep = (before: BattleView, after: BattleView, path: readonly Cell[]): void => {
    const was = before.combatants.find((c) => c.at.x === path[0]!.x && c.at.y === path[0]!.y);
    const now = after.combatants.find((c) => c.unit === was?.unit);
    if (was && now && now.moves > 0 && now.moves < was.moves) stepCosts.set(was.unit, Math.max(1, Math.round((was.moves - now.moves) / (path.length - 1))));
  };

  /** Walks `path` and tells whether the stack arrived; online the answer comes a little later. */
  const walkTo = async (unit: number, path: Cell[]): Promise<boolean> => {
    const battle = view!.battle;
    const goal = path[path.length - 1]!;
    const reply = await act(battleMove(battle, unit, path[0]!, goal, path));
    if (reply && reply.t !== "Ok") return false;
    for (let i = 0; i < ARRIVE.tries; i++) {
      if (!open || finished || view?.battle !== battle) return false;
      const now = view.combatants.find((c) => c.unit === unit);
      if (!now) return false;
      if (now.at.x === goal.x && now.at.y === goal.y) return true;
      if (reply) return false;
      await new Promise((resolve) => setTimeout(resolve, ARRIVE.every));
    }
    return false;
  };

  /** Does what the plan says, no more and no less. */
  const carryOut = async (plan: Plan): Promise<void> => {
    const unit = selectedStack();
    if (!view || finished || underway) return;
    if (plan.kind === "select") {
      select(plan.unit);
      message = undefined;
      draw();
      return;
    }
    if (plan.kind === "none") {
      const why = whyText(plan);
      if (why) say(why);
      return;
    }
    if (plan.kind === "cast") {
      const caster = casterFor(view);
      if (caster && pendingSpell) await act(battleCast(view.battle, caster.unit, pendingSpell.id, plan.target));
      return;
    }
    if (!unit) return;
    const battle = view.battle;
    if (plan.kind === "ranged") return void (await act(battleRanged(battle, unit.unit, plan.target)));
    if (plan.kind === "move") return void (await act(battleMove(battle, unit.unit, unit.at, plan.path[plan.path.length - 1]!, plan.path)));
    underway = true;
    try {
      if (plan.path && plan.path.length > 1) {
        if (!(await walkTo(unit.unit, plan.path))) return;
        await seen();
        if (!open || finished || view?.battle !== battle) return;
      }
      underway = false;
      if (plan.kind === "melee") {
        if (view.combatants.some((c) => c.unit === plan.target)) await act(battleMelee(battle, unit.unit, plan.target));
      } else await act(battleBreach(battle, unit.unit, plan.cell));
    } finally {
      underway = false;
      draw();
    }
  };

  /** The stack a spell goes through: a hero who casts from his own mana, else any stack of the side for its wizard. */
  const casterFor = (current: BattleView): CombatantView | undefined => {
    const unit = selectedStack();
    if (unit && unitExtra(unit.unit)?.hero) return unit;
    return unit ?? current.combatants.find((c) => c.side === current.active && !unitExtra(c.unit)?.hero) ?? current.combatants.find((c) => c.side === current.active);
  };

  const closeBattle = (): void => {
    cancelAuto();
    syncTurnTimer(undefined);
    setOpen(false);
    // Queued log lines die with the battle; they must not leak into the next one ().
    playback.skip();
    finished = false;
    view = undefined;
    info = undefined;
    results = undefined;
    resultsShown = false;
    conquestSeat = undefined;
    select(undefined);
    stopPlayback();
    inspectedUnit = undefined;
    priorCasualties = [[], []];
    renderer.update(undefined);
    panel.update(undefined);
    onClose();
  };

  const inspectUnit = async (unitId: number): Promise<void> => {
    if (!view || !link.unitView) return;
    const primary = link.seat ?? 0;
    const unit = (await link.unitView(primary, unitId)) ?? (await link.unitView(actingSeat(view), unitId));
    if (!open || !view) return;
    inspectedUnit = unit ?? undefined;
    draw();
  };

  const panel = mountBattleScreen(host.panel, {
    onMode: (next) => {
      mode = mode === next ? BattleMode.Select : next;
      clearHover();
      pendingSpell = undefined;
      draw();
    },
    onWait: () => {
      const unit = selectedStack();
      if (unit && view) void act(battleWait(view.battle, unit.unit));
    },
    onDone: () => {
      const unit = selectedStack();
      if (!unit || !view) return;
      void act(battleDone(view.battle, unit.unit)).then(() => {
        // A Done unit has nothing left to do: drop the selection, its highlights and any pending
        // prompt so no move/attack markers or buttons stay live on it ().
        if (view && selectedStack()?.done) {
          select(undefined);
          autoSelect();
          draw();
        }
      });
    },
    onNext: (way) => {
      const next = following(way ?? 1);
      if (!next || shown || underway) return;
      select(next.unit);
      message = undefined;
      draw();
      lookAgain();
    },
    onSelect: (unit) => {
      const there = view?.combatants.find((c) => c.unit === unit);
      if (!view || !there || shown || underway || !ours(view) || there.side !== view.active) return;
      select(unit);
      message = undefined;
      draw();
    },
    onEndTurn: () => {
      if (!view || finished || shown || underway || !ours(view) || info?.auto[view.active]) return;
      const battleId = view.battle;
      const activeSide = view.active;
      const remaining = view.combatants.filter((c) => c.side === activeSide && !c.done);
      if (remaining.length === 0) return;
      void (async () => {
        for (const unit of remaining) {
          if (!open || finished || !view || view.battle !== battleId || view.active !== activeSide) break;
          const current = view.combatants.find((c) => c.unit === unit.unit);
          if (!current || current.done) continue;
          const reply = await act(battleDone(battleId, unit.unit));
          if (reply && reply.t !== "Ok") break;
        }
        if (open && view && view.battle === battleId) {
          if (view.active !== activeSide || !selectedStack() || selectedStack()?.done) {
            select(undefined);
            autoSelect();
          }
          draw();
        }
      })();
    },
    onFlee: () => {
      if (!view) return;
      const unit = selectedStack() ?? view.combatants.find((c) => c.side === view!.active && !c.done);
      if (unit) void act(battleFlee(view.battle, unit.unit));
    },
    onInfo: () => {
      const unit = selectedStack();
      if (unit) void inspectUnit(unit.unit);
    },
    onCloseInfo: () => {
      inspectedUnit = undefined;
      draw();
    },
    onToggleHoverExplain: () => {
      if (!hoverPreview?.explanation) return;
      hoverExplainOpen = !hoverExplainOpen;
      draw();
    },
    onPickSpell: (spell) => {
      if (!view) return;
      const caster = casterFor(view);
      if (!caster) return;
      if (!spell.needs_target) {
        mode = BattleMode.Select;
        void act(battleCast(view.battle, caster.unit, spell.id, null));
      } else {
        // The list closes and the field asks for the target.
        clearHover();
        message = undefined;
        mode = BattleMode.Select;
        pendingSpell = spell;
        draw();
      }
    },
    onCancelSpell: () => {
      pendingSpell = undefined;
      mode = BattleMode.Select;
      clearHover();
      draw();
    },
    onAuto: () => {
      if (!view || finished) return;
      const side = controlSideOf(view);
      const seat = mySeat() ?? view.sides[side].seat;
      cancelAuto();
      void act(battleAuto(view.battle, side), seat);
    },
    onConquest: (decision, raze) => {
      const seat = conquestSeat ?? mySeat() ?? 0;
      void link.send(seat, battleConquestAnswer(decision, raze)).then((reply) => {
        if (reply && reply.t !== "Ok") {
          message = replyText(reply);
          draw();
          return;
        }
        closeBattle();
      });
    },
    onSpeed: (next) => {
      speed = next;
      playback.setSpeed(next);
      if (autoTimer !== undefined) {
        cancelAuto();
        scheduleAuto();
      }
      draw();
    },
    onSkip: () => {
      stopPlayback();
      playback.skip();
      renderer.skipAnimations?.();
      if (autoTimer !== undefined) {
        cancelAuto();
        scheduleAuto();
      }
      draw();
    },
    onClose: closeBattle,
    onEquip: link.equip
      ? () => {
          closeBattle();
          link.equip?.();
        }
      : undefined,
  });

  /** Why a click would do nothing, in words; nothing for a cell that asks for nothing. */
  const whyText = (plan: Plan): string | undefined => {
    if (plan.kind !== "none" || plan.why === undefined) return undefined;
    const steps = plan.steps ?? 0;
    switch (plan.why) {
      case Why.Far:
        return english.t("battle/why/far", { steps });
      case Why.Struck:
        return english.t("battle/why/struck");
      case Why.Flies:
        return english.t("battle/why/flies");
      case Why.Wall:
        return english.t("battle/why/wall");
      case Why.Moves:
        return english.t("battle/why/moves");
      case Why.Blocked:
        return english.t("battle/why/blocked");
      case Why.Acted:
        return english.t("battle/why/acted");
      case Why.Target:
        return pendingSpell?.target_friendly ? english.t("battle/why/target-own") : english.t("battle/why/target-enemy");
    }
  };

  const planAt = (current: BattleView, cell: Cell): Plan =>
    planFor(current, selectedStack(), cell, skillsOf, pendingSpell ? { friendly: pendingSpell.target_friendly } : undefined);

  /** What both sides may lose in the strike under the pointer: the core gives the chances, the page the average. */
  const addOdds = async (current: BattleView, unit: CombatantView, foe: CombatantView, melee: boolean, token: number): Promise<void> => {
    const seat = mySeat() ?? actingSeat(current);
    const ask = melee ? link.meleePreview : link.rangedPreview;
    const [hit, back] = await Promise.all([ask?.(seat, unit.unit, foe.unit), melee && foe.melee > 0 ? link.meleePreview?.(seat, foe.unit, unit.unit) : undefined]);
    if (token !== hoverToken || !hit || !hoverPreview) return;
    const defence = (c: CombatantView): number => unitExtra(c.unit)?.card?.defence ?? c.defence;
    const loss = Math.min(healthOf(foe), expectedLoss(unit.figures, hit.strength, hit.hit_chance, defence(foe)));
    hoverPreview = {
      ...hoverPreview,
      distance: hit.distance,
      strength: hit.strength,
      hitChance: hit.hit_chance,
      explanation: hit.explanation,
      deals: loss,
      takes: back ? Math.min(healthOf(unit), expectedLoss(foe.figures, back.strength, back.hit_chance, defence(unit))) : undefined,
    };
    draw();
  };

  /** Shows what a click on `cell` would do, and on whom. */
  const preview = (current: BattleView, cell: Cell, touch: boolean): void => {
    hoverExplainOpen = false;
    const plan = planAt(current, cell);
    const unit = selectedStack();
    const foe = combatantAt(current, cell);
    const at = renderer.pointOf?.(cell);
    const path = plan.kind === "move" || plan.kind === "melee" || plan.kind === "breach" ? plan.path : undefined;
    const why = whyText(plan);
    if (plan.kind === "none" && !foe && !unit && !pendingSpell) hoverPreview = undefined;
    else {
      hoverPreview = {
        kind: plan.kind,
        why,
        at,
        touch,
        path,
        steps: path ? path.length - 1 : undefined,
        target: foe?.unit,
        targetName: foe ? combatantLabel(foe.unit) : undefined,
        back: plan.kind === "melee" && foe !== undefined && foe.melee > 0,
      };
      if (unit && foe && (plan.kind === "melee" || plan.kind === "ranged")) void addOdds(current, unit, foe, plan.kind === "melee", hoverToken);
    }
    draw();
  };

  /** The pointer still rests on a cell while the unit has changed: say what a click there does now. */
  const lookAgain = (): void => {
    if (hovered && open && !finished && !shown && !underway) handleHover(hovered);
  };

  const handleHover = (cell: Cell | undefined): void => {
    hovered = cell;
    hoverToken++;
    tapped = undefined;
    hoverExplainOpen = false;
    const current = view;
    if (!cell || !current || finished || !open || shown || underway || !ours(current) || info?.auto[current.active]) {
      if (hoverPreview) {
        hoverPreview = undefined;
        draw();
      }
      return;
    }
    preview(current, cell, false);
  };

  const handlePick = (cell: Cell, touch = false): void => {
    const current = view;
    if (!current || finished || underway) return;
    // A click during the opponent's turn ends its playback, and only that.
    if (shown) {
      stopPlayback();
      renderer.skipAnimations?.();
      draw();
      return;
    }
    if (!touch && !pendingSpell) {
      // With a mouse (matching the overland map), left-click selects/looks and never moves or attacks:
      // own unit selects, enemy unit opens Unit Info, empty cell clears preview.
      const there = combatantAt(current, cell);
      if (there && there.side === current.active && ours(current) && !info?.auto[current.active]) {
        select(there.unit);
        draw();
        return;
      }
      if (there) {
        void inspectUnit(there.unit);
        return;
      }
      clearHover();
      draw();
      return;
    }
    if (!ours(current)) return say(english.t("battle/why/enemy-turn"));
    if (info?.auto[current.active]) return say(english.t("battle/why/auto"));
    const plan = planAt(current, cell);
    // A finger cannot hover: its first tap shows what will happen, the second one does it.
    if (touch && plan.kind !== "select" && !(tapped && tapped.x === cell.x && tapped.y === cell.y)) {
      hoverToken++;
      message = undefined;
      preview(current, cell, true);
      tapped = plan.kind === "none" ? undefined : cell;
      return;
    }
    clearHover();
    void carryOut(plan).then(() => {
      if (!touch) lookAgain();
    });
  };

  // Right-click (matching the overland map) gives move/attack/breach orders; on an own unit it does nothing.
  const handleHelp = (cell: Cell): void => {
    const current = view;
    if (!current || finished || underway || shown) return;
    if (!ours(current)) return say(english.t("battle/why/enemy-turn"));
    if (info?.auto[current.active]) return say(english.t("battle/why/auto"));
    const plan = planAt(current, cell);
    if (plan.kind === "select") return;
    clearHover();
    void carryOut(plan).then(() => lookAgain());
  };

  renderer.onPick((cell, touch) => {
    // The selection has just moved on by itself: this click was still meant for the unit before.
    if (performance.now() < slipUntil && !shown) return;
    handlePick(cell, touch);
  });
  renderer.onHelp?.(handleHelp);
  renderer.onHover?.(handleHover);

  return {
    sync,
    advance,
    refused,
    active: () => open,
    command: (cmd) => act(cmd),
    debug: {
      ready: true,
      view: () => view ?? null,
      info: () => info ?? null,
      command: (cmd) => act(cmd),
      finished: () => finished,
      selected: () => selectedStack()?.unit ?? null,
      message: () => message ?? null,
      lines: () => [...played],
      pick: (x, y) => handlePick({ x, y }),
      tap: (x, y) => handlePick({ x, y }, true),
      hover: (x, y) => handleHover({ x, y }),
      leave: () => handleHover(undefined),
      help: (x, y) => handleHelp({ x, y }),
      point: (x, y) => renderer.pointOf?.({ x, y }) ?? null,
      autoActive: () => Boolean(view && info?.auto[view.active]),
    },
  };
}
