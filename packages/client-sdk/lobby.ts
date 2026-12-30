// The lobby's HTTP client (T-053a, the server's `lobby.rs`): accounts, open games, seat claims. It
// is plain HTTP with JSON bodies, not the game protocol, and it runs no rules: the server checks
// every request. `fetcher` is injectable so the client can be tested without a server.

import type { ModRef } from "./bundles";

export type LobbyKind = "human" | "ai";
export type BattlePolicy = "pause_involved" | "defender_choice" | "until_contact" | "between_turns";
export type LobbyTurn = "sequential" | { simultaneous: { timer_secs: number } };

/** One seat of an open game. A seat is claimed by a human account; AI seats are never claimed. */
export interface LobbySeat {
  seat: number;
  kind: LobbyKind;
  claimed: boolean;
}

/** One open game, as `GET /lobby/games` lists it. A started game is no longer listed. */
export interface OpenRow {
  game: number;
  host: string;
  wizards: number;
  width: number;
  height: number;
  turn: LobbyTurn;
  battle_policy: BattlePolicy;
  strategic_combat_only: boolean;
  seats: LobbySeat[];
}

/** An account: the display name and the token that proves it (no passwords in v1). */
export interface LobbyAccount {
  id: number;
  name: string;
  token: string;
}

/** What the create form sends: the wizards (2 to 14), their kinds and the game options. */
export interface OpenGameOptions {
  width: number;
  height: number;
  seed: number;
  seats: LobbyKind[];
  turn: LobbyTurn;
  battle_policy: BattlePolicy;
  strategic_combat_only: boolean;
  /** Core difficulty index (0 = Intro .. 4 = Impossible). Defaults to 2 (Normal). */
  difficulty?: number;
  /** Ocean terrain code for map setup; defaults to 3. */
  ocean?: number;
  /** Core node power percentage (50 = Weak, 100 = Normal, 150 = Powerful). Defaults to 100. */
  node_power?: number;
  /** Base ruleset ID. Unset means the server's default, `core-content`. */
  ruleset?: string;
  /** Core land share of the map in percent (10..90). Defaults to 30. */
  land_pct?: number;
  /** Mod bundles in load order. */
  mods?: ModRef[];
  /**
   * Whether the server makes every seat's wizard and capital at the start. Unset means yes for a
   * Core game, whose client has no online setup screens, and no for any other ruleset.
   */
  auto_setup?: boolean;
  /** A premade wizard preset per seat, in seat order (`"none"` for a bare wizard); needs `auto_setup`. */
  wizards?: string[];
}

/**
 * The lobby's protocol tokens. Screens take them from here: the UI string lint scans `ui`, not this
 * package, so the wire values are not literals in screen code.
 */
export const LobbyTokens = {
  kind: { human: "human", ai: "ai" } as const,
  battle: {
    pauseInvolved: "pause_involved",
    defenderChoice: "defender_choice",
    untilContact: "until_contact",
    betweenTurns: "between_turns",
  } as const,
  turn: { sequential: "sequential" } as const,
};

/** The turn mode the create form picked: in order, or at once with a timer. */
export function lobbyTurn(simultaneous: boolean, timerSecs: number): LobbyTurn {
  return simultaneous ? { simultaneous: { timer_secs: timerSecs } } : LobbyTokens.turn.sequential;
}

/** Whether the lobby server answers (T-892). `checking` is the state before the first answer. */
export type LobbyServerStatus = "checking" | "reachable" | "unreachable";

/** The lobby server the page starts with when nothing is stored yet (T-892). */
export const DEFAULT_LOBBY_URL = "http://127.0.0.1:8080";

/** A seat's invite: the link that opens the lobby with that seat's join pre-filled (T-892). */
export interface InviteLink {
  /** The seat index (0-based) the link joins. */
  seat: number;
  /** The full link, ready to copy or share. */
  url: string;
}

/** A parsed invite: the server, the game and the seat token to join with. */
export interface Invite {
  url: string;
  game: number;
  token: string;
}

/**
 * Builds the invite link for one seat (T-892): the page's origin with a `join` parameter holding the
 * server, the game and the seat's token. Opening it fills the join form.
 */
export function inviteLink(origin: string, serverUrl: string, game: number, token: string): string {
  const payload = JSON.stringify({ url: serverUrl, game, token });
  return `${origin.replace(/\/$/, "")}/?join=${encodeURIComponent(payload)}`;
}

/**
 * Parses a `join` parameter (T-892). Returns null when the value is missing or malformed, so a bad
 * link is ignored silently and the normal lobby shows.
 */
export function parseInvite(search: string): Invite | null {
  const raw = new URLSearchParams(search).get("join");
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { url, game, token } = parsed as Record<string, unknown>;
  if (typeof url !== "string" || url === "") return null;
  if (typeof game !== "number" || !Number.isInteger(game) || game < 1) return null;
  if (typeof token !== "string" || token === "") return null;
  return { url, game, token };
}

/** A failed lobby request: its HTTP status and the server's message. */
export class LobbyError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "LobbyError";
  }
}

/** The ruleset the server uses when a game names none. */
export const CORE_RULESET = "core-content";

/** Whether a game with this ruleset option is a Core game. */
const isCore = (ruleset: string | undefined): boolean => ruleset === undefined || ruleset === CORE_RULESET;

/**
 * The setup of a new game, as the server's `GameSetup` takes it. Unless the options name another
 * ruleset it is the real Core setup (land share, no test content IDs); a named other ruleset
 * gets the small test setup. The server sets the seat count for the test setup; Core needs it.
 */
export function lobbySetup(
  options: Pick<OpenGameOptions, "width" | "height" | "seed" | "difficulty" | "ocean"> &
    Partial<Pick<OpenGameOptions, "ruleset" | "land_pct" | "seats">>,
) {
  const { width, height, seed } = options;
  const core = isCore(options.ruleset);
  return {
    seed,
    width,
    height,
    debug: false,
    new_game: {
      seats: options.seats?.length ?? 2,
      ocean: options.ocean ?? 3,
      terrains: core ? [] : [0, 1, 2],
      min_distance: 10,
      map_params: core ? { landPct: options.land_pct ?? 30 } : { width, height },
      difficulty: options.difficulty ?? 2,
      capital: {
        population: 4,
        farmers: 3,
        fortress: true,
        buildings: core ? [] : ["test:building/barracks"],
        units: core ? [] : ["test:unit/spearman"],
      },
      unit_profiles: {},
      spawn_unit: "",
      unit_movement: {},
      unit_abilities: {},
      unit_ability_values: {},
    },
    online: false,
    turn: "sequential",
  };
}

export class LobbyClient {
  constructor(
    private readonly base: string,
    private readonly fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  /** A new account with this display name and password. Its token is what later requests present. */
  createAccount(name: string, password: string): Promise<LobbyAccount> {
    return this.request("POST", "/accounts", undefined, { name, password });
  }

  /** Signs in to an existing account. The server issues a new token and drops the old ones. */
  login(name: string, password: string): Promise<LobbyAccount> {
    return this.request("POST", "/accounts/login", undefined, { name, password });
  }

  /** The open games, in game order. */
  listGames(): Promise<OpenRow[]> {
    return this.request("GET", "/lobby/games");
  }

  /** Opens a game for the account. Its seats are claimed over the lobby; returns the game's ID. */
  async openGame(token: string, options: OpenGameOptions): Promise<number> {
    const body: Record<string, unknown> = {
      setup: lobbySetup(options),
      seats: options.seats,
      turn: options.turn,
      battle_policy: options.battle_policy,
      strategic_combat_only: options.strategic_combat_only,
      auto_setup: options.auto_setup ?? isCore(options.ruleset),
    };
    if (options.node_power !== undefined) body.node_power = options.node_power;
    if (options.ruleset !== undefined) body.ruleset = options.ruleset;
    if (options.mods !== undefined) body.mods = options.mods;
    if (options.wizards !== undefined) body.wizards = options.wizards;
    const opened: { game: number } = await this.request("POST", "/lobby/games", token, body);
    return opened.game;
  }

  /** Claims a human seat for the account; returns the seat token the game is joined with. */
  claimSeat(token: string, game: number, seat: number): Promise<{ seat: number; token: string }> {
    return this.request("POST", `/lobby/games/${game}/seats/${seat}/claim`, token);
  }

  /** Releases a claimed human seat on an open game (T-831a). */
  async unclaimSeat(token: string, game: number, seat: number): Promise<void> {
    await this.request<void>("POST", `/lobby/games/${game}/seats/${seat}/unclaim`, token);
  }

  private async request<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await this.fetcher(this.base.replace(/\/$/, "") + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new LobbyError(response.status, await response.text());
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
}
