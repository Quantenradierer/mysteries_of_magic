// The lobby (T-053a, T-892): the open games with their free human seats, the create form with its
// seats as rows, the invite links of a game this page created, and the waiting room. `LobbyView` is
// markup driven by props (the create form keeps its own inputs); `mountLobby` owns the React root.
// The screen never calls the server: it reports what the page asked for through `handlers`, and the
// page's controller makes the HTTP calls, keeps the stored name and seat token, and owns the
// manual join form of the page's markup.
import lobbyTabIds from "./lobby-tabs.json";
import { useEffect, useState } from "react";
import { useLocale } from "./use-locale";
import { freshRoot } from "./fresh-root";
import { english } from "i18n";
import { LobbyTokens, lobbyTurn, type BattlePolicy, type InviteLink, type LobbyKind, type LobbyTurn, type ModRef, type OpenGameOptions, type OpenRow } from "client-sdk";

/** The seat this page holds in an open game. `row` is null once the game has started (not open). */
export interface LobbyWaiting {
  game: number;
  seat: number;
  row: OpenRow | null;
}

/** Whether the lobby server answers (T-892). `checking` is the state before the first answer. */
export type LobbyServerStatus = "checking" | "reachable" | "unreachable";

// The status tokens (T-892): protocol values, not user-facing strings.
const STATUS_CHECKING_TOKENS: LobbyServerStatus[] = ["checking"];
const STATUS_REACHABLE_TOKENS: LobbyServerStatus[] = ["reachable"];
const STATUS_UNREACHABLE_TOKENS: LobbyServerStatus[] = ["unreachable"];
const STATUS_CHECKING: LobbyServerStatus = STATUS_CHECKING_TOKENS[0];
const STATUS_REACHABLE: LobbyServerStatus = STATUS_REACHABLE_TOKENS[0];
const STATUS_UNREACHABLE: LobbyServerStatus = STATUS_UNREACHABLE_TOKENS[0];

// The per-seat element id prefixes (T-892): DOM tokens, not user-facing strings.
const INVITE_ID_TOKENS = ["lobby_invite_", "lobby_copy_", "lobby_share_"];
const [INVITE_ID, COPY_ID, SHARE_ID] = INVITE_ID_TOKENS;
const LOBBY_CLASS_TOKENS = ["lobby-create-offline"] as const;

export interface LobbyState {
  /** The stored display name; the form starts with it. */
  name: string;
  /** Whether the server answered the last check (T-892). */
  serverStatus: LobbyServerStatus;
  /** Open games, in game order. */
  rows: OpenRow[];
  /** The seat this page holds, while it waits for the game to start. */
  waiting: LobbyWaiting | null;
  /** One invite link per human seat of the game this page created (T-892); null before a create. */
  invites: InviteLink[] | null;
  /** Uploaded mod bundles available to include when creating a game (T-831a). */
  availableMods?: ModRef[];
  /** A status line the controller wrote (already translated); null shows nothing. */
  message: string | null;
}

export interface LobbyHandlers {
  /** Sign in or create an account with display name and password (T-834a). */
  onSaveName(name: string, password: string): void;
  /** Checks the server again (T-892's retry). */
  onRetry(): void;
  onRefresh(): void;
  onCreate(options: Omit<OpenGameOptions, "seed">): void;
  onClaim(game: number, seat: number): void;
  /** Copies a seat's invite link (T-892). */
  onCopyInvite(url: string): void;
  /** Shares a seat's invite link with the device's share sheet; only wired where `navigator.share` exists. */
  onShareInvite?(url: string): void;
  /** Unclaims the held seat so the player leaves the waiting room (T-831a). */
  onLeaveWaiting?(): void;
  /** The manual join under "Advanced" (T-892): the server comes from the one server field. */
  onManualJoin(game: number, token: string): void;
  /** Returns from the lobby screen to the previous menu. */
  onBack?(): void;
}

const WIZARDS_MIN = 2;
const WIZARDS_MAX = 14;
const DEFAULT_TIMER_SECS = 120;
const BATTLE_POLICIES: BattlePolicy[] = [
  LobbyTokens.battle.pauseInvolved,
  LobbyTokens.battle.defenderChoice,
  LobbyTokens.battle.untilContact,
  LobbyTokens.battle.betweenTurns,
];
const BATTLE_KEYS: Record<BattlePolicy, string> = {
  [LobbyTokens.battle.pauseInvolved]: "ui/lobby/battle/pause-involved",
  [LobbyTokens.battle.defenderChoice]: "ui/lobby/battle/defender-choice",
  [LobbyTokens.battle.untilContact]: "ui/lobby/battle/until-contact",
  [LobbyTokens.battle.betweenTurns]: "ui/lobby/battle/between-turns",
};
const battleLabel = (policy: BattlePolicy): string => english.t(BATTLE_KEYS[policy] ?? BATTLE_KEYS[LobbyTokens.battle.pauseInvolved]);

const DIFFICULTY_OPTIONS: { value: number; key: string }[] = [
  { value: 0, key: "core/difficulty/intro" },
  { value: 1, key: "core/difficulty/easy" },
  { value: 2, key: "core/difficulty/normal" },
  { value: 3, key: "core/difficulty/hard" },
  { value: 4, key: "core/difficulty/impossible" },
];
const LAND_TOKENS = ["small", "medium", "large"] as const;
type LandSize = (typeof LAND_TOKENS)[number];
const [LAND_SMALL, LAND_MEDIUM, LAND_LARGE] = LAND_TOKENS;
const LAND_PRESETS: Record<LandSize, { width: number; height: number; ocean: number; land_pct: number; key: string }> = {
  [LAND_SMALL]: { width: 40, height: 30, ocean: 4, land_pct: 20, key: "ui/new-game/land/small" },
  [LAND_MEDIUM]: { width: 60, height: 40, ocean: 3, land_pct: 30, key: "ui/new-game/land/medium" },
  [LAND_LARGE]: { width: 80, height: 50, ocean: 2, land_pct: 40, key: "ui/new-game/land/large" },
};
const MAGIC_OPTIONS: { value: number; key: string }[] = [
  { value: 50, key: "ui/new-game/magic/weak" },
  { value: 100, key: "ui/new-game/magic/normal" },
  { value: 150, key: "ui/new-game/magic/powerful" },
];

/** The seat kinds: the first two human, the rest AI. */
const seatRows = (count: number, previous: LobbyKind[]): LobbyKind[] =>
  Array.from({ length: count }, (_, i) => previous[i] ?? (i < 2 ? LobbyTokens.kind.human : LobbyTokens.kind.ai));

function CreateForm({
  onCreate,
  disabled,
  reason,
  availableMods = [],
}: {
  onCreate: LobbyHandlers["onCreate"];
  disabled: boolean;
  reason: string;
  availableMods?: ModRef[];
}) {
  const [wizards, setWizards] = useState(3);
  const [seats, setSeats] = useState<LobbyKind[]>(() => seatRows(3, []));
  const [difficulty, setDifficulty] = useState(2);
  const [land, setLand] = useState<LandSize>(LAND_MEDIUM);
  const [magic, setMagic] = useState(100);
  const [width, setWidth] = useState(LAND_PRESETS[LAND_MEDIUM].width);
  const [height, setHeight] = useState(LAND_PRESETS[LAND_MEDIUM].height);
  const [ocean, setOcean] = useState(LAND_PRESETS[LAND_MEDIUM].ocean);
  const [simultaneous, setSimultaneous] = useState(false);
  const [timer, setTimer] = useState(DEFAULT_TIMER_SECS);
  const [battle, setBattle] = useState<BattlePolicy>(LobbyTokens.battle.pauseInvolved);
  const [sco, setSco] = useState(false);
  const [pickedMods, setPickedMods] = useState<string[]>([]);

  const applyWizardCount = (raw: number): void => {
    const count = Math.min(WIZARDS_MAX, Math.max(WIZARDS_MIN, Math.round(raw) || WIZARDS_MIN));
    setWizards(count);
    setSeats((previous) => seatRows(count, previous));
  };

  const turn: LobbyTurn = lobbyTurn(simultaneous, timer);
  const selectedMods = availableMods.filter((mod) => pickedMods.includes(`${mod.id}:${mod.content_hash}`));
  return (
    <form
      id="lobby-create"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        onCreate({
          width,
          height,
          seats,
          turn,
          battle_policy: battle,
          strategic_combat_only: sco,
          difficulty,
          ocean,
          land_pct: LAND_PRESETS[land].land_pct,
          node_power: magic,
          ...(selectedMods.length > 0 ? { mods: selectedMods } : {}),
        });
      }}
    >
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-wizards">
          {english.t("ui/lobby/create/wizards")}
        </label>
        <div className="lobby-stepper">
          <button
            type="button"
            id="lobby-wizards-dec"
            aria-label={english.t("ui/lobby/create/wizards-less")}
            disabled={wizards <= WIZARDS_MIN}
            onClick={() => applyWizardCount(wizards - 1)}
          >
            {"\u2212"}
          </button>
          <input
            id="lobby-wizards"
            type="number"
            min={WIZARDS_MIN}
            max={WIZARDS_MAX}
            value={wizards}
            onChange={(event) => applyWizardCount(Number(event.target.value))}
          />
          <button
            type="button"
            id="lobby-wizards-inc"
            aria-label={english.t("ui/lobby/create/wizards-more")}
            disabled={wizards >= WIZARDS_MAX}
            onClick={() => applyWizardCount(wizards + 1)}
          >
            +
          </button>
        </div>
      </div>

      {/* T-917: honest seat rows — seat label and human/AI controller selector only. */}
      <fieldset id="lobby-seats">
        <legend>{english.t("ui/lobby/create/seats")}</legend>
        <ul className="lobby-seats-list">
          {seats.map((kind, i) => (
            <li key={i} className="lobby-seat-row" data-seat-row={i}>
              <span className="lobby-seat-label">{english.t("ui/lobby/create/seat", { seat: i + 1 })}</span>
              <label className="form-control-label lobby-seat-kind">
                <span className="visually-hidden">{english.t("ui/lobby/create/seat/kind")}</span>
                <select
                  data-seat={i}
                  aria-label={english.t("ui/lobby/create/seat", { seat: i + 1 })}
                  value={kind}
                  onChange={(event) => {
                    const nextKind = event.target.value as LobbyKind;
                    setSeats((previous) => previous.map((row, j) => (j === i ? nextKind : row)));
                  }}
                >
                  <option value={LobbyTokens.kind.human}>{english.t("ui/lobby/kind/human")}</option>
                  <option value={LobbyTokens.kind.ai}>{english.t("ui/lobby/kind/ai")}</option>
                </select>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      {/* T-892: the turn mode is a choice with a one-line explanation, not a bare checkbox. */}
      <fieldset id="lobby-turn-mode">
        <legend>{english.t("ui/lobby/turn/heading")}</legend>
        <div className="form-group" role="radiogroup" aria-label={english.t("ui/lobby/turn/heading")}>
          <label>
            <input type="radio" name="lobby-turn" checked={!simultaneous} onChange={() => setSimultaneous(false)} />{" "}
            {english.t("ui/lobby/turn/sequential/label")}
          </label>{" "}
          <label>
            <input type="radio" name="lobby-turn" checked={simultaneous} onChange={() => setSimultaneous(true)} />{" "}
            {english.t("ui/lobby/turn/simultaneous/label")}
          </label>
        </div>
        <p id="lobby-turn-explain">{english.t(simultaneous ? "ui/lobby/turn/explain/simultaneous" : "ui/lobby/turn/explain/sequential")}</p>
        <div className="form-group">
          <label className="form-control-label" htmlFor="lobby-timer">
            {english.t("ui/lobby/create/timer")}
          </label>
          <input
            id="lobby-timer"
            type="number"
            min={1}
            value={timer}
            disabled={!simultaneous}
            onChange={(e) => setTimer(Number(e.target.value))}
          />
        </div>
      </fieldset>

      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-difficulty">
          {english.t("ui/lobby/create/difficulty")}
        </label>
        <select id="lobby-difficulty" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
          {DIFFICULTY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {english.t(opt.key)}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-land-size">
          {english.t("ui/lobby/create/land")}
        </label>
        <select
          id="lobby-land-size"
          value={land}
          onChange={(e) => {
            const next = e.target.value as LandSize;
            const preset = LAND_PRESETS[next];
            setLand(next);
            if (preset) {
              setWidth(preset.width);
              setHeight(preset.height);
              setOcean(preset.ocean);
            }
          }}
        >
          {LAND_TOKENS.map((token) => (
            <option key={token} value={token}>
              {english.t(LAND_PRESETS[token].key)}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-magic">
          {english.t("ui/lobby/create/magic")}
        </label>
        <select id="lobby-magic" value={magic} onChange={(e) => setMagic(Number(e.target.value))}>
          {MAGIC_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {english.t(opt.key)}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-width">
          {english.t("ui/lobby/create/width")}
        </label>
        <input id="lobby-width" type="number" min={1} value={width} onChange={(e) => setWidth(Number(e.target.value))} />
      </div>
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-height">
          {english.t("ui/lobby/create/height")}
        </label>
        <input id="lobby-height" type="number" min={1} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
      </div>
      <div className="form-group">
        <label className="form-control-label" htmlFor="lobby-battle">
          {english.t("ui/lobby/create/battle")}
        </label>
        <select id="lobby-battle" value={battle} onChange={(e) => setBattle(e.target.value as BattlePolicy)}>
          {BATTLE_POLICIES.map((policy) => (
            <option key={policy} value={policy}>
              {battleLabel(policy)}
            </option>
          ))}
        </select>
      </div>
      <p>
        <label>
          <input id="lobby-sco" type="checkbox" checked={sco} onChange={(e) => setSco(e.target.checked)} />{" "}
          {english.t("ui/lobby/create/sco")}
        </label>
      </p>
      {/* Only a server that has bundles asks for them; the client itself makes none. */}
      {availableMods.length > 0 ? (
        <fieldset id="lobby-mods">
          <legend>{english.t("ui/lobby/create/mods")}</legend>
          <ul>
            {availableMods.map((mod) => {
              const key = `${mod.id}:${mod.content_hash}`;
              const checked = pickedMods.includes(key);
              return (
                <li key={key}>
                  <label>
                    <input
                      type="checkbox"
                      value={mod.id}
                      checked={checked}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setPickedMods((prev) => (on ? [...prev, key] : prev.filter((item) => item !== key)));
                      }}
                    />{" "}
                    {mod.id}
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : null}
      {/* T-892: an unreachable server disables create, and says why next to the button. */}
      <button id="lobby-create-submit" className="primary" type="submit" disabled={disabled} title={disabled ? reason : undefined}>
        {english.t("ui/lobby/create/submit")}
      </button>
      {disabled ? (
        <p id="lobby-create-reason" className="lobby-server-reason">
          {reason}
        </p>
      ) : null}
    </form>
  );
}

function turnText(turn: LobbyTurn): string {
  return typeof turn === "string"
    ? english.t("ui/lobby/turn/sequential")
    : english.t("ui/lobby/turn/simultaneous", { seconds: turn.simultaneous.timer_secs });
}

function SeatList({ row, onClaim, disabled, reason }: { row: OpenRow; onClaim?: LobbyHandlers["onClaim"]; disabled: boolean; reason: string }) {
  return (
    <ul className="lobby-seat-list">
      {row.seats.map((seat) => (
        <li key={seat.seat} data-seat={seat.seat} data-claimed={String(seat.claimed)}>
          {english.t("ui/lobby/seat/label", {
            seat: seat.seat + 1,
            kind: english.t(seat.kind === LobbyTokens.kind.ai ? "ui/lobby/kind/ai" : "ui/lobby/kind/human"),
          })}{" "}
          <strong>
            {seat.kind === LobbyTokens.kind.ai
              ? english.t("ui/lobby/seat/ai")
              : seat.claimed
                ? english.t("ui/lobby/seat/taken")
                : english.t("ui/lobby/seat/open")}
          </strong>
          {onClaim && seat.kind === LobbyTokens.kind.human && !seat.claimed ? (
            <>
              {" "}
              <button
                type="button"
                data-claim={seat.seat}
                disabled={disabled}
                title={disabled ? reason : undefined}
                onClick={() => onClaim(row.game, seat.seat)}
              >
                {english.t("ui/lobby/claim", { seat: seat.seat + 1 })}
              </button>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The hosting server's connection status dot, pill and retry (T-892, T-917, ). */
function ServerField({ state, handlers }: { state: LobbyState; handlers: LobbyHandlers }) {
  const status = state.serverStatus;
  const line =
    status === STATUS_REACHABLE
      ? english.t("ui/lobby/server/reachable")
      : status === STATUS_UNREACHABLE
        ? english.t("ui/lobby/server/unreachable")
        : english.t("ui/lobby/server/checking");
  const pill =
    status === STATUS_REACHABLE
      ? english.t("ui/lobby/server/pill-reachable")
      : status === STATUS_UNREACHABLE
        ? english.t("ui/lobby/server/pill-unreachable")
        : english.t("ui/lobby/server/pill-checking");
  return (
    <div id="lobby-server-field">
      <div className="lobby-server-controls">
        <span className="lobby-server-pill" data-status={status}>
          <span id="lobby-server-dot" data-status={status} aria-hidden="true" />
          <span className="lobby-server-pill-text">{pill}</span>
        </span>
        {status === STATUS_UNREACHABLE ? (
          <button type="button" id="lobby-server-retry" onClick={handlers.onRetry}>
            {english.t("ui/lobby/server/retry")}
          </button>
        ) : null}
      </div>
      <span id="lobby-server-line" className="option-effect">
        {line}
      </span>
    </div>
  );
}

/** The invite links of the game this page created: one per human seat, with copy and share (T-892). */
function InviteLinks({ invites, handlers }: { invites: InviteLink[]; handlers: LobbyHandlers }) {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <section id="lobby-invites">
      <h3>{english.t("ui/lobby/invite/heading")}</h3>
      <ul className="lobby-invite-list">
        {invites.map((invite) => (
          <li key={invite.seat} data-invite-seat={invite.seat}>
            <span>{english.t("ui/lobby/invite/seat", { seat: invite.seat + 1 })}</span>
            <input id={INVITE_ID + invite.seat} type="text" readOnly value={invite.url} />
            <button type="button" id={COPY_ID + invite.seat} onClick={() => handlers.onCopyInvite(invite.url)}>
              {english.t("ui/lobby/invite/copy")}
            </button>
            {canShare && handlers.onShareInvite ? (
              <button type="button" id={SHARE_ID + invite.seat} onClick={() => handlers.onShareInvite?.(invite.url)}>
                {english.t("ui/lobby/invite/share")}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The three parts of the lobby (UX-30): who you are, the games to join, and making a game. */
export enum LobbyTab {
  SignIn,
  Games,
  Create,
}

const LOBBY_TAB_IDS = lobbyTabIds.tabs;
const LOBBY_PANEL_IDS = lobbyTabIds.panels;
const LOBBY_TABS: ReadonlyArray<{ tab: LobbyTab; id: string; panel: string; label: string }> = [
  { tab: LobbyTab.SignIn, id: LOBBY_TAB_IDS[0], panel: LOBBY_PANEL_IDS[0], label: "ui/lobby/tab/signin" },
  { tab: LobbyTab.Games, id: LOBBY_TAB_IDS[1], panel: LOBBY_PANEL_IDS[1], label: "ui/lobby/tab/games" },
  { tab: LobbyTab.Create, id: LOBBY_TAB_IDS[2], panel: LOBBY_PANEL_IDS[2], label: "ui/lobby/tab/create" },
];

export function LobbyView({ state, handlers }: { state: LobbyState; handlers: LobbyHandlers }) {
  useLocale();
  const [name, setName] = useState(state.name);
  const [password, setPassword] = useState("");
  const down = state.serverStatus !== "reachable";
  const reason = english.t("ui/lobby/server/down");
  const signedIn = state.name !== "";
  const [tab, setTab] = useState<LobbyTab>(signedIn ? LobbyTab.Games : LobbyTab.SignIn);
  // Signing in moves on to the games; signing out is not offered, so there is no way back to force.
  useEffect(() => {
    if (signedIn) setTab((now) => (now === LobbyTab.SignIn ? LobbyTab.Games : now));
  }, [signedIn]);
  // A game this page just made or joined shows its waiting room and invite links with the games.
  const holdsSeat = state.waiting !== null;
  useEffect(() => {
    if (holdsSeat) setTab(LobbyTab.Games);
  }, [holdsSeat]);
  return (
    <section id="lobby-screen">
      <header className="lobby-header">
        <h2>{english.t("ui/lobby/heading")}</h2>
        {handlers.onBack ? (
          <button id="lobby-back" type="button" onClick={handlers.onBack}>
            {english.t("ui/game/back")}
          </button>
        ) : null}
      </header>
      <ServerField state={state} handlers={handlers} />
      <div className="lobby-tabs" role="tablist" aria-label={english.t("ui/lobby/heading")}>
        {LOBBY_TABS.map((t) => (
          <button
            key={t.tab}
            type="button"
            role="tab"
            id={t.id}
            aria-selected={tab === t.tab}
            aria-controls={t.panel}
            tabIndex={tab === t.tab ? 0 : -1}
            className="lobby-tab"
            onClick={() => setTab(t.tab)}
            onKeyDown={(e) => {
              const step = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
              if (step !== 0) {
                const next = (tab + step + LOBBY_TABS.length) % LOBBY_TABS.length;
                setTab(next);
                document.getElementById(LOBBY_TABS[next].id)?.focus();
              }
            }}
          >
            {english.t(t.label)}
          </button>
        ))}
      </div>
      <div id={LOBBY_PANEL_IDS[0]} role="tabpanel" aria-labelledby={LOBBY_TAB_IDS[0]} hidden={tab !== LobbyTab.SignIn}>
      <form
        id="lobby-name-form"
        onSubmit={(event) => {
          event.preventDefault();
          handlers.onSaveName(name.trim(), password);
        }}
      >
        <div className="form-group" id="lobby-name-field">
          <label className="form-control-label" htmlFor="lobby-name">
            {english.t("ui/lobby/name")}
          </label>
          <input id="lobby-name" type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="form-group" id="lobby-password-field">
          <label className="form-control-label" htmlFor="lobby-password">
            {english.t("ui/lobby/password")}
          </label>
          <input id="lobby-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button type="submit" id="lobby-save-name" className="primary">
          {english.t("ui/lobby/sign-in")}
        </button>
      </form>
      {state.name ? <p id="lobby-account">{english.t("ui/lobby/signed-in", { name: state.name })}</p> : null}
      </div>
      {state.message ? <p id="lobby-message">{state.message}</p> : null}

      {state.invites && state.invites.length > 0 ? <InviteLinks invites={state.invites} handlers={handlers} /> : null}

      {state.waiting ? (
        <section id="lobby-waiting">
          <h3>{english.t("ui/lobby/waiting/heading")}</h3>
          <p>{english.t("ui/lobby/waiting/seat", { seat: state.waiting.seat + 1, game: state.waiting.game })}</p>
          {state.waiting.row ? (
            <>
              <p>{english.t("ui/lobby/waiting/wait")}</p>
              <SeatList row={state.waiting.row} disabled={down} reason={reason} />
              <p>
                <button
                  type="button"
                  id="lobby-leave-waiting"
                  disabled={down}
                  title={down ? reason : undefined}
                  onClick={() => handlers.onLeaveWaiting?.()}
                >
                  {english.t("ui/lobby/waiting/leave")}
                </button>
              </p>
            </>
          ) : (
            <p id="lobby-started">{english.t("ui/lobby/waiting/started")}</p>
          )}
        </section>
      ) : null}

      <div id={LOBBY_PANEL_IDS[1]} role="tabpanel" aria-labelledby={LOBBY_TAB_IDS[1]} hidden={tab !== LobbyTab.Games}>
      <section id="lobby-list">
        <h3>{english.t("ui/lobby/list/heading")}</h3>
        <button type="button" id="lobby-refresh" onClick={handlers.onRefresh}>
          {english.t("ui/lobby/refresh")}
        </button>
        {state.rows.length === 0 ? (
          <p className="empty-state">{english.t("ui/lobby/list/empty")}</p>
        ) : (
          <ul>
            {state.rows.map((row) => (
              <li key={row.game} data-game={row.game}>
                <p>
                  {english.t("ui/lobby/list/row", {
                    game: row.game,
                    host: row.host,
                    wizards: row.wizards,
                    width: row.width,
                    height: row.height,
                  })}{" "}
                  {turnText(row.turn)}
                </p>
                <SeatList row={row} onClaim={handlers.onClaim} disabled={down} reason={reason} />
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>

      <div id={LOBBY_PANEL_IDS[2]} role="tabpanel" aria-labelledby={LOBBY_TAB_IDS[2]} hidden={tab !== LobbyTab.Create}>
      <details id="lobby-create-drawer" open={!down} className={down ? LOBBY_CLASS_TOKENS[0] : undefined}>
        <summary>{english.t("ui/lobby/create/heading")}</summary>
        <CreateForm onCreate={handlers.onCreate} disabled={down} reason={reason} availableMods={state.availableMods} />
      </details>
      </div>
    </section>
  );
}

export interface MountedLobby {
  /** Shows the lobby as the controller last built it. */
  update(state: LobbyState): void;
}

export function mountLobby(host: HTMLElement, handlers: LobbyHandlers): MountedLobby {
  const root = freshRoot(host);
  return {
    update(state) {
      root.render(<LobbyView state={state} handlers={handlers} />);
    },
  };
}
