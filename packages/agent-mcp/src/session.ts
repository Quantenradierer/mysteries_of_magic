// Headless mysteries-server session manager for agent-mcp (T-899): manages either an attached
// external mysteries-server URL or a spawned mysteries-server process (port 0, own process group), HTTP lobby
// calls, per-seat OnlineSocket + Node WASM ViewClient replicas, turn waiting, and play scripts.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { decode } from "@msgpack/msgpack";
import {
  LobbyClient,
  OnlineSocket,
  builders,
  lobbySetup,
  parseInvite,
  type BattleInfoView,
  type BattlePolicy,
  type Command,
  type CityView,
  type LobbyAccount,
  type LobbyKind,
  type LobbyTurn,
  type OpenRow,
  type SeatBatch,
  type SeatQuery,
  type SeatSnapshot,
  type ServerMsg,
  type TurnStateView,
  type TurnStatus,
} from "client-sdk";
import { explainRefusal } from "./refusals";
import { readScript, SCRIPT_FORMAT, SCRIPT_VERSION, type AgentScript, type ScriptEntry, type ScriptInputKind } from "./script";
import { REPO_ROOT, ViewClient } from "./view-wasm";

export const PRESET_NAMES = ["core-sp", "core-duel", "core-ai-vs-ai", "slice-duel"] as const;
export type PresetName = (typeof PRESET_NAMES)[number];

export interface CapturedError {
  n: number;
  seat: number;
  kind: "rejected" | "bad_input" | "connection";
  text: string;
}

export interface Outcome {
  seat: number;
  accepted: boolean;
  batches: number;
  refused: unknown | null;
  reason?: string;
  badInput: string | null;
  events: string[];
  eventCount: number;
  battleEnded: unknown[];
  cityCaptured?: unknown[];
  gameEnded?: { wizard: number | null; victory: boolean }[];
  matchEnded?: boolean;
}

interface SeatConn {
  seat: number;
  game: number;
  socket: OnlineSocket | null;
  debugScope?: "seat" | "all";
  view: ViewClient;
  terrain: Map<number, number>;
  visible: Set<number>;
  width: number;
  height: number;
  planes: number;
  wrapX: boolean;
  wrapY: boolean;
  turn: number;
  seq: string;
  hash: string;
  batches: number;
  events: { seq: string; t: string; raw: unknown }[];
  totalEvents: number;
  /** Names of the cities and types of the units the seat has seen, kept after they are gone. */
  names: SeenNames;
  refused: number;
  lastRefusal: unknown | null;
  turnStatus: TurnStatus | null;
  defenderChoice: { battle: number; defender: number; secs: number } | null;
  closing: boolean;
  waiters: Set<(msg: ServerMsg) => void>;
}

interface GameMeta {
  createPayload: Record<string, unknown> | null;
  knownTokens: Map<number, string>;
  aiSeats: Set<number>;
  script: ScriptEntry[];
}

interface Running {
  serverUrl: string;
  started: boolean;
  serverProc: ChildProcess | null;
  lobby: LobbyClient;
  account: LobbyAccount | null;
  gameId: number | null;
  createPayload: Record<string, unknown> | null;
  knownTokens: Map<number, string>;
  aiSeats: Set<number>;
  seats: Map<number, SeatConn>;
  script: ScriptEntry[];
  games: Map<number, GameMeta>;
  errors: CapturedError[];
  nextErrorN: number;
}

function saveCurrentGameMeta(cur: Running): void {
  if (cur.gameId === null) return;
  cur.games.set(cur.gameId, {
    createPayload: cur.createPayload,
    knownTokens: new Map(cur.knownTokens),
    aiSeats: new Set(cur.aiSeats),
    script: [...cur.script],
  });
}

function switchActiveGame(cur: Running, nextGameId: number): void {
  if (cur.gameId === nextGameId) return;
  saveCurrentGameMeta(cur);
  closeOpenSeats(cur);
  cur.gameId = nextGameId;
  const saved = cur.games.get(nextGameId);
  if (saved) {
    cur.createPayload = saved.createPayload;
    cur.knownTokens = new Map(saved.knownTokens);
    cur.aiSeats = new Set(saved.aiSeats);
    cur.script = [...saved.script];
  } else {
    cur.createPayload = null;
    cur.knownTokens = new Map();
    cur.aiSeats = new Set();
    cur.script = [];
  }
}

const MAX_EVENTS = 500;
const MAX_ERRORS = 500;

let state: Running | null = null;

export function gameSeatCount(gameId?: number): number {
  const cur = state;
  if (!cur) return 0;
  const payload =
    gameId !== undefined && gameId !== cur.gameId
      ? cur.games.get(gameId)?.createPayload
      : cur.createPayload;
  const specSeats = (payload as { seats?: unknown[] } | null | undefined)?.seats;
  if (Array.isArray(specSeats) && specSeats.length > 0) return specSeats.length;
  const tokens =
    gameId !== undefined && gameId !== cur.gameId
      ? cur.games.get(gameId)?.knownTokens
      : cur.knownTokens;
  return tokens ? tokens.size : 0;
}

function pushError(seat: number, kind: CapturedError["kind"], text: string): void {
  if (!state) return;
  state.errors.push({ n: state.nextErrorN++, seat, kind, text });
  if (state.errors.length > MAX_ERRORS) state.errors.shift();
}

export function cleanupSync(): void {
  const cur = state;
  state = null;
  if (!cur) return;
  for (const conn of cur.seats.values()) {
    try {
      conn.closing = true;
      conn.socket?.close();
    } catch {
      /* ignore close errors at exit */
    }
    try {
      conn.view.free();
    } catch {
      /* ignore free errors at exit */
    }
  }
  if (cur.serverProc?.pid) {
    try {
      process.kill(-cur.serverProc.pid, "SIGKILL");
    } catch {
      try {
        cur.serverProc.kill("SIGKILL");
      } catch {
        /* already dead */
      }
    }
  }
}

async function waitHealthy(baseUrl: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const url = `${baseUrl.replace(/\/$/, "")}/health`;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await delay(100);
  }
  throw new Error(`mysteries-server at ${baseUrl} did not become healthy within ${timeoutMs} ms`);
}

function newestMtimeMs(dir: string): number {
  let max = 0;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    if (e.name === "target" || e.name === "node_modules" || e.name === "tests" || e.name.startsWith(".")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      const sub = newestMtimeMs(full);
      if (sub > max) max = sub;
    } else if (e.name.endsWith(".rs") || e.name === "Cargo.toml" || e.name === "Cargo.lock") {
      try {
        const m = statSync(full).mtimeMs;
        if (m > max) max = m;
      } catch {
        /* ignore */
      }
    }
  }
  return max;
}

async function ensureFreshServerBinary(bin: string): Promise<void> {
  let needsBuild = !existsSync(bin);
  if (!needsBuild) {
    try {
      const binMtime = statSync(bin).mtimeMs;
      const srcMtime = Math.max(
        newestMtimeMs(join(REPO_ROOT, "crates")),
        statSync(join(REPO_ROOT, "Cargo.toml")).mtimeMs,
      );
      if (srcMtime > binMtime) needsBuild = true;
    } catch {
      needsBuild = true;
    }
  }
  if (!needsBuild) return;
  console.error("agent-mcp: building mysteries-server (missing or older than sources)...");
  await new Promise<void>((resolve, reject) => {
    const build = spawn("cargo", ["build", "-q", "-p", "mysteries-server"], {
      cwd: REPO_ROOT,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let errTail = "";
    build.stderr?.on("data", (d: Buffer) => {
      errTail = (errTail + d.toString("utf8")).slice(-2000);
    });
    build.on("error", reject);
    build.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`cargo build -p mysteries-server failed (${code}):\n${errTail}`));
    });
  });
}

async function spawnServer(): Promise<{ url: string; proc: ChildProcess }> {
  const bin = `${REPO_ROOT}target/debug/mysteries-server`;
  await ensureFreshServerBinary(bin);
  const cmd = bin;
  const args: string[] = [];
  const proc = spawn(cmd, args, {
    cwd: REPO_ROOT,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      MYSTERIES_SERVER_ADDR: "127.0.0.1:0",
      MYSTERIES_SERVER_CORE: "data/core-content",
    },
  });

  const tail: string[] = [];
  let addr: string | null = null;
  const makeCapture = () => {
    let partial = "";
    return (chunk: Buffer) => {
      partial += chunk.toString("utf8");
      const lines = partial.split(/\r?\n/);
      partial = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        tail.push(line);
        if (tail.length > 60) tail.shift();
        const match = /mysteries-server\b.*\blistening on (\S+:\d+)/.exec(line);
        if (match) addr = match[1];
      }
    };
  };
  proc.stdout?.on("data", makeCapture());
  proc.stderr?.on("data", makeCapture());

  const deadline = Date.now() + 180_000;
  while (addr === null) {
    if (proc.exitCode !== null || proc.signalCode !== null) {
      throw new Error(`mysteries-server exited (${proc.exitCode ?? proc.signalCode}):\n${tail.join("\n")}`);
    }
    if (Date.now() > deadline) {
      try {
        if (proc.pid) process.kill(-proc.pid, "SIGKILL");
      } catch {
        /* ignore */
      }
      throw new Error(`mysteries-server timed out waiting to listen:\n${tail.join("\n")}`);
    }
    await delay(100);
  }
  const url = `http://${addr}`;
  await waitHealthy(url);
  console.error(`agent-mcp: started mysteries-server at ${url}`);
  return { url, proc };
}

async function ensureStarted(): Promise<Running> {
  if (state) return state;
  const envUrl = process.env.MYSTERIES_SERVER_URL;
  return start(envUrl ? { serverUrl: envUrl } : undefined).then(() => state!);
}

export async function start(opts?: { serverUrl?: string }): Promise<Record<string, unknown>> {
  if (state) {
    return {
      alreadyRunning: true,
      serverUrl: state.serverUrl,
      attached: !state.started,
      gameId: state.gameId,
      joinedSeats: [...state.seats.keys()].sort((a, b) => a - b),
    };
  }
  if (opts?.serverUrl) {
    await waitHealthy(opts.serverUrl);
    state = {
      serverUrl: opts.serverUrl.replace(/\/$/, ""),
      started: false,
      serverProc: null,
      lobby: new LobbyClient(opts.serverUrl),
      account: null,
      gameId: null,
      createPayload: null,
      knownTokens: new Map(),
      aiSeats: new Set(),
      seats: new Map(),
      script: [],
      games: new Map(),
      errors: [],
      nextErrorN: 0,
    };
  } else {
    const { url, proc } = await spawnServer();
    state = {
      serverUrl: url,
      started: true,
      serverProc: proc,
      lobby: new LobbyClient(url),
      account: null,
      gameId: null,
      createPayload: null,
      knownTokens: new Map(),
      aiSeats: new Set(),
      seats: new Map(),
      script: [],
      games: new Map(),
      errors: [],
      nextErrorN: 0,
    };
  }
  return { serverUrl: state.serverUrl, attached: !state.started };
}

export async function stop(): Promise<{ stopped: boolean }> {
  if (!state) return { stopped: false };
  cleanupSync();
  return { stopped: true };
}

export function seatConn(seat: number): SeatConn {
  if (!state) throw new Error("session not started: call start (or set MYSTERIES_SERVER_URL) first");
  const conn = state.seats.get(seat);
  if (!conn) throw new Error(`seat ${seat} is not connected: call join_seat first`);
  return conn;
}

export function currentSession(): Running {
  if (!state) throw new Error("session not started");
  return state;
}

export async function lobbyAuth(opts: {
  mode: "register" | "login";
  name: string;
  password: string;
}): Promise<LobbyAccount> {
  const cur = await ensureStarted();
  const account =
    opts.mode === "register"
      ? await cur.lobby.createAccount(opts.name, opts.password)
      : await cur.lobby.login(opts.name, opts.password);
  cur.account = account;
  return account;
}

export async function lobbyListGames(): Promise<OpenRow[]> {
  const cur = await ensureStarted();
  return cur.lobby.listGames();
}

export interface CoreSpecialEffects {
  gold?: number;
  food?: number;
  foodTenths?: number;
  maxSize?: number;
  weaponGrade?: number;
  outpostGrowth?: number;
  power?: number;
  unitCostPct?: number;
  dispelsCursesWith?: string[];
}

interface CoreSpecialRecord extends CoreSpecialEffects {
  id: string;
}

let cachedCoreTerrains: { id: string; sailable?: boolean }[] | undefined;
let cachedCoreSpecials: CoreSpecialRecord[] | undefined;

function loadCoreRecordsByKind<T extends { id: string }>(kind: string): T[] {
  const dir = join(REPO_ROOT, "data", "core-content", "content");
  const rowsOut: T[] = [];
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    const raw = JSON.parse(readFileSync(join(dir, file), "utf8")) as unknown;
    const rows = Array.isArray(raw) ? raw : [];
    for (const row of rows) {
      if (
        typeof row === "object" &&
        row !== null &&
        "kind" in row &&
        row.kind === kind &&
        "id" in row &&
        typeof row.id === "string"
      ) {
        rowsOut.push(row as T);
      }
    }
  }
  rowsOut.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return rowsOut;
}

function shortRecordId(id: string): string {
  const slash = id.lastIndexOf("/");
  return slash >= 0 ? id.slice(slash + 1) : id;
}

function loadCoreTerrains(): { id: string; sailable?: boolean }[] {
  if (cachedCoreTerrains !== undefined) return cachedCoreTerrains;
  cachedCoreTerrains = loadCoreRecordsByKind<{ id: string; sailable?: boolean }>("terrain");
  return cachedCoreTerrains;
}

function loadCoreSpecials(): CoreSpecialRecord[] {
  if (cachedCoreSpecials !== undefined) return cachedCoreSpecials;
  cachedCoreSpecials = loadCoreRecordsByKind<CoreSpecialRecord>("special");
  return cachedCoreSpecials;
}

let cachedCoreOcean: number | undefined;

export function coreOceanCode(): number {
  if (cachedCoreOcean !== undefined) return cachedCoreOcean;
  const code = loadCoreTerrains().findIndex((t) => t.sailable === true);
  if (code < 0) throw new Error("core-content has no sailable terrain for ocean code");
  cachedCoreOcean = code;
  return code;
}

export function coreTerrainName(code: number): string | null {
  const row = loadCoreTerrains()[code];
  return row ? shortRecordId(row.id) : null;
}

export function coreSpecialName(code: number): string | null {
  if (code <= 0) return null;
  const row = loadCoreSpecials()[code - 1];
  return row ? shortRecordId(row.id) : null;
}

export function extractSpecialEffects(row: CoreSpecialEffects): CoreSpecialEffects | null {
  const effects: CoreSpecialEffects = {};
  if (typeof row.gold === "number" && row.gold !== 0) effects.gold = row.gold;
  if (typeof row.food === "number" && row.food !== 0) effects.food = row.food;
  if (typeof row.foodTenths === "number" && row.foodTenths !== 0) effects.foodTenths = row.foodTenths;
  if (typeof row.maxSize === "number" && row.maxSize !== 0) effects.maxSize = row.maxSize;
  if (typeof row.weaponGrade === "number" && row.weaponGrade !== 0) effects.weaponGrade = row.weaponGrade;
  if (typeof row.outpostGrowth === "number" && row.outpostGrowth !== 0) effects.outpostGrowth = row.outpostGrowth;
  if (typeof row.power === "number" && row.power !== 0) effects.power = row.power;
  if (typeof row.unitCostPct === "number" && row.unitCostPct !== 0) effects.unitCostPct = row.unitCostPct;
  if (Array.isArray(row.dispelsCursesWith) && row.dispelsCursesWith.length > 0) {
    effects.dispelsCursesWith = row.dispelsCursesWith;
  }
  return Object.keys(effects).length > 0 ? effects : null;
}

export function coreSpecialEffects(code: number): CoreSpecialEffects | null {
  if (code <= 0) return null;
  const row = loadCoreSpecials()[code - 1];
  if (!row) return null;
  return extractSpecialEffects(row);
}

export function coreTerrainNames(): Record<number, string> {
  const out: Record<number, string> = {};
  const list = loadCoreTerrains();
  for (let i = 0; i < list.length; i += 1) {
    out[i] = shortRecordId(list[i]!.id);
  }
  return out;
}

let cachedCoreRealms: { id: string }[] | undefined;

function loadCoreRealms(): { id: string }[] {
  if (cachedCoreRealms !== undefined) return cachedCoreRealms;
  cachedCoreRealms = loadCoreRecordsByKind<{ id: string }>("realm");
  return cachedCoreRealms;
}

export function coreRealmNames(): Record<number, string> {
  const out: Record<number, string> = {};
  const list = loadCoreRealms();
  for (let i = 0; i < list.length; i += 1) {
    out[i] = shortRecordId(list[i]!.id);
  }
  return out;
}

let cachedSailingUnits: Set<string> | undefined;

export function coreSailingUnits(): Set<string> {
  if (cachedSailingUnits !== undefined) return cachedSailingUnits;
  const dir = join(REPO_ROOT, "data", "core-content", "content");
  const sailing = new Set<string>();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    const raw = JSON.parse(readFileSync(join(dir, file), "utf8")) as unknown;
    const rows = Array.isArray(raw) ? raw : [];
    for (const row of rows) {
      if (
        typeof row === "object" &&
        row !== null &&
        "kind" in row &&
        row.kind === "unit" &&
        "id" in row &&
        typeof row.id === "string" &&
        "movement" in row &&
        row.movement === "sailing"
      ) {
        sailing.add(row.id);
      }
    }
  }
  cachedSailingUnits = sailing;
  return sailing;
}

export function isCoreRuleset(ruleset: string): boolean {
  return ruleset === "core-content";
}

function serverRuleset(ruleset: string): string {
  return ruleset;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds an uncompressed (store-mode) ZIP archive from all files under `dir`. */
export function buildModZip(dir: string): Buffer {
  const entries: { name: string; data: Buffer }[] = [];
  const walk = (cur: string, prefix: string): void => {
    for (const name of readdirSync(cur).sort()) {
      const full = join(cur, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      if (statSync(full).isDirectory()) {
        walk(full, rel);
      } else {
        entries.push({ name: rel, data: readFileSync(full) });
      }
    }
  };
  walk(dir, "");

  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    locals.push(local, entry.data);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10); // store
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(size, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);

    offset += local.length + size;
  }

  const centralSize = centrals.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, ...centrals, eocd]);
}

async function uploadModDir(serverUrl: string, dir: string): Promise<{ id: string; version: string; content_hash: string }> {
  const zip = buildModZip(dir);
  const res = await fetch(`${serverUrl}/bundles`, {
    method: "PUT",
    headers: { "Content-Type": "application/zip" },
    body: new Uint8Array(zip),
  });
  if (!res.ok) throw new Error(`PUT /bundles failed (${res.status}): ${await res.text()}`);
  return (await res.json()) as { id: string; version: string; content_hash: string };
}

function buildGameSetup(opts: {
  width: number;
  height: number;
  seed: number;
  difficulty: number;
  ocean: number;
  landPct: number;
  seatCount: number;
  ruleset: string;
}): Record<string, unknown> {
  const baseRuleset = serverRuleset(opts.ruleset);
  const base = lobbySetup({
    width: opts.width,
    height: opts.height,
    seed: opts.seed,
    difficulty: opts.difficulty,
    ocean: opts.ocean,
    ruleset: baseRuleset,
  });
  if (baseRuleset === "core-content") {
    return {
      ...base,
      new_game: {
        ...base.new_game,
        seats: opts.seatCount,
        ocean: opts.ocean,
        terrains: [],
        map_params: { landPct: opts.landPct },
        capital: { ...base.new_game.capital, buildings: [], units: [] },
      },
    };
  }
  return {
    ...base,
    new_game: {
      ...base.new_game,
      seats: opts.seatCount,
    },
  };
}

export type LobbySeatInput = "human" | "ai" | "remote" | { seat?: number; kind: "human" | "ai" | "remote" };
export type NewGameSeatKind = "remote" | "ai" | "local" | "passive" | "empty";
export type NewGameSeatInput =
  | "human"
  | NewGameSeatKind
  | { seat: number; kind: "human" | NewGameSeatKind };

export function normalizeLobbySeats(seats?: LobbySeatInput[]): LobbyKind[] {
  if (!seats) return ["human", "ai"];
  const mapped = seats.map((entry, idx) => {
    const raw = typeof entry === "string" ? { seat: idx, kind: entry } : { seat: entry.seat ?? idx, kind: entry.kind };
    const kind: LobbyKind = raw.kind === "remote" ? "human" : raw.kind;
    return { seat: raw.seat, kind };
  });
  mapped.sort((a, b) => a.seat - b.seat);
  return mapped.map((s) => s.kind);
}

export function normalizeNewGameSeats(
  seats: NewGameSeatInput[] | undefined,
  defaultSeats: { seat: number; kind: NewGameSeatKind }[],
): { seat: number; kind: NewGameSeatKind }[] {
  if (!seats) return defaultSeats;
  return seats.map((entry, idx) => {
    const seatNum = typeof entry === "string" ? idx : entry.seat;
    const rawKind = typeof entry === "string" ? entry : entry.kind;
    const kind: NewGameSeatKind = rawKind === "human" ? "remote" : rawKind;
    return { seat: seatNum, kind };
  });
}

export async function lobbyOpenGame(opts: {
  width?: number;
  height?: number;
  seed?: number;
  seats?: LobbySeatInput[];
  simultaneous?: boolean;
  timerSecs?: number;
  battlePolicy?: BattlePolicy;
  strategicCombatOnly?: boolean;
  difficulty?: number;
  ocean?: number;
  landPct?: number;
  nodePower?: number;
  ruleset?: string;
  autoSetup?: boolean;
  wizards?: string[];
}): Promise<{ game: number }> {
  const cur = await ensureStarted();
  if (!cur.account) throw new Error("lobby account required: call lobby_auth first");
  validateRuleset(opts.ruleset);
  const turn: LobbyTurn = opts.simultaneous ? { simultaneous: { timer_secs: opts.timerSecs ?? 60 } } : "sequential";
  const seats: LobbyKind[] = normalizeLobbySeats(opts.seats);
  const ruleset = opts.ruleset ?? "core-content";
  const baseRuleset = serverRuleset(ruleset);
  const setup = buildGameSetup({
    width: opts.width ?? 60,
    height: opts.height ?? 40,
    seed: opts.seed ?? 7,
    difficulty: opts.difficulty ?? 2,
    ocean: opts.ocean ?? (isCoreRuleset(ruleset) ? coreOceanCode() : 3),
    landPct: opts.landPct ?? 30,
    seatCount: seats.length,
    ruleset,
  });
  const battlePolicy = opts.battlePolicy ?? "pause_involved";
  const strategicCombatOnly = opts.strategicCombatOnly ?? false;
  const autoSetup = opts.autoSetup ?? isCoreRuleset(ruleset);
  const body: Record<string, unknown> = {
    setup,
    seats,
    turn,
    battle_policy: battlePolicy,
    strategic_combat_only: strategicCombatOnly,
    ruleset: baseRuleset,
    auto_setup: autoSetup,
  };
  if (opts.nodePower !== undefined) body.node_power = opts.nodePower;
  if (opts.wizards !== undefined) body.wizards = opts.wizards;
  const res = await fetch(`${cur.serverUrl}/lobby/games`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cur.account.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`lobby open failed (${res.status}): ${await res.text()}`);
  const opened = (await res.json()) as { game: number };
  switchActiveGame(cur, opened.game);
  cur.aiSeats = new Set(seats.flatMap((k, i) => (k === "ai" ? [i] : [])));
  const createPayload: Record<string, unknown> = {
    ...body,
    seats: seats.map((kind, seat) => ({ seat, kind: kind === "human" ? "remote" : kind })),
  };
  cur.createPayload = createPayload;
  return opened;
}

export async function lobbyClaimSeat(opts: {
  game: number;
  seat: number;
}): Promise<{ game: number; seat: number; token: string }> {
  const cur = await ensureStarted();
  if (!cur.account) throw new Error("lobby account required: call lobby_auth first");
  const claimed = await cur.lobby.claimSeat(cur.account.token, opts.game, opts.seat);
  switchActiveGame(cur, opts.game);
  cur.knownTokens.set(claimed.seat, claimed.token);
  return { game: opts.game, seat: claimed.seat, token: claimed.token };
}

export async function lobbyUnclaimSeat(opts: { game: number; seat: number }): Promise<{ ok: true }> {
  const cur = await ensureStarted();
  if (!cur.account) throw new Error("lobby account required: call lobby_auth first");
  await cur.lobby.unclaimSeat(cur.account.token, opts.game, opts.seat);
  cur.knownTokens.delete(opts.seat);
  return { ok: true };
}

function closeOpenSeats(cur: Running): void {
  for (const conn of cur.seats.values()) {
    conn.closing = true;
    conn.socket?.close();
    conn.view.free();
  }
  cur.seats.clear();
  cur.knownTokens.clear();
  cur.script = [];
}

function validateRuleset(ruleset: string | undefined): void {
  if (ruleset === undefined || ruleset === "core-content" || ruleset === "") return;
  const hint = (PRESET_NAMES as readonly string[]).includes(ruleset)
    ? ` ("${ruleset}" is a preset name — pass preset: "${ruleset}" instead)`
    : "";
  throw new Error(
    `unknown ruleset "${ruleset}"; valid rulesets: "core-content" (Core) or "" (toy/test)${hint}`,
  );
}

export const CORE_RACES = [
  "clansfolk",
  "beastborn",
  "dark-elves",
  "drakes",
  "dwarves",
  "gnashers",
  "halflings",
  "high-elves",
  "human",
  "mantids",
  "reptilians",
  "steppefolk",
  "orcs",
  "trolls",
] as const;

export function normalizeCoreRace(raw: string): string {
  const norm = raw
    .trim()
    .replace(/['’]/g, "")
    .replace(/[\s_]+/g, "-")
    .toLowerCase();
  const slug = norm.startsWith("core:race/") ? norm.slice("core:race/".length) : norm;
  if (!(CORE_RACES as readonly string[]).includes(slug)) {
    throw new Error(`unknown race "${raw}"; valid races: ${CORE_RACES.join(", ")}`);
  }
  return `core:race/${slug}`;
}

export function buildCreatePayload(opts: {
  preset?: PresetName;
  seed?: number;
  width?: number;
  height?: number;
  seats?: NewGameSeatInput[];
  difficulty?: number;
  landPct?: number;
  nodePower?: number;
  ruleset?: string;
  battlePolicy?: BattlePolicy;
  strategicCombatOnly?: boolean;
  simultaneous?: boolean;
  timerSecs?: number;
  autoSetup?: boolean;
  wizards?: (
    | string
    | {
        preset?: string;
        books?: Record<string, number>;
        wizardTraits?: string[];
        startingSpells?: string[];
      }
  )[];
  races?: string[];
  setup?: Record<string, unknown>;
}): Record<string, unknown> {
  validateRuleset(opts.ruleset);
  const preset = opts.preset ?? "core-sp";
  const width = opts.width ?? 60;
  const height = opts.height ?? 40;
  const seed = opts.seed ?? 7;
  const defaultSeats: { seat: number; kind: NewGameSeatKind }[] =
    preset === "core-sp"
      ? [
          { seat: 0, kind: "remote" },
          { seat: 1, kind: "ai" },
        ]
      : preset === "core-ai-vs-ai"
        ? [
            { seat: 0, kind: "ai" },
            { seat: 1, kind: "ai" },
          ]
        : [
            { seat: 0, kind: "remote" },
            { seat: 1, kind: "remote" },
          ];
  const seats = normalizeNewGameSeats(opts.seats, defaultSeats);
  const ruleset = opts.ruleset ?? (preset === "slice-duel" ? "" : "core-content");
  const baseRuleset = serverRuleset(ruleset);
  const baseSetup =
    opts.setup ??
    buildGameSetup({
      width,
      height,
      seed,
      difficulty: opts.difficulty ?? 2,
      ocean: isCoreRuleset(ruleset) ? coreOceanCode() : 3,
      landPct: opts.landPct ?? 30,
      seatCount: seats.length,
      ruleset,
    });
  if (
    opts.setup &&
    typeof baseSetup === "object" &&
    baseSetup !== null &&
    "new_game" in baseSetup &&
    typeof baseSetup.new_game === "object" &&
    baseSetup.new_game !== null
  ) {
    (baseSetup.new_game as { seats: number }).seats = seats.length;
  }
  if (opts.races !== undefined) {
    const normalizedRaces = opts.races.map((r) =>
      isCoreRuleset(ruleset) ? normalizeCoreRace(r) : r,
    );
    if (
      typeof baseSetup === "object" &&
      baseSetup !== null &&
      "new_game" in baseSetup &&
      typeof baseSetup.new_game === "object" &&
      baseSetup.new_game !== null
    ) {
      (baseSetup.new_game as { capital_races?: string[] }).capital_races = normalizedRaces;
    }
  }
  const turn = opts.simultaneous ? { simultaneous: { timer_secs: opts.timerSecs ?? 60 } } : "sequential";
  const payload: Record<string, unknown> = {
    setup: baseSetup,
    seats,
    turn,
    ruleset: baseRuleset,
    battle_policy: opts.battlePolicy ?? "pause_involved",
    strategic_combat_only: opts.strategicCombatOnly ?? false,
    auto_setup: opts.autoSetup ?? (isCoreRuleset(ruleset) || preset !== "slice-duel"),
  };
  if (opts.nodePower !== undefined) payload.node_power = opts.nodePower;
  if (opts.wizards !== undefined) {
    const hasCustom = opts.wizards.some((w) => typeof w !== "string");
    if (!hasCustom) {
      payload.wizards = opts.wizards;
    } else {
      payload.wizards = opts.wizards.map((w) => (typeof w === "string" ? w : (w.preset ?? "none")));
      payload.custom_wizards = opts.wizards.map((w) =>
        typeof w === "string"
          ? null
          : {
              ...(w.preset !== undefined ? { preset: w.preset } : {}),
              books: w.books ?? {},
              wizardTraits: w.wizardTraits ?? [],
              starting_spells: w.startingSpells ?? [],
            },
      );
    }
  }
  return payload;
}

export async function newGame(opts: {
  preset?: PresetName;
  seed?: number;
  width?: number;
  height?: number;
  seats?: NewGameSeatInput[];
  difficulty?: number;
  landPct?: number;
  nodePower?: number;
  ruleset?: string;
  battlePolicy?: BattlePolicy;
  strategicCombatOnly?: boolean;
  simultaneous?: boolean;
  timerSecs?: number;
  autoSetup?: boolean;
  wizards?: (
    | string
    | {
        preset?: string;
        books?: Record<string, number>;
        wizardTraits?: string[];
        startingSpells?: string[];
      }
  )[];
  races?: string[];
  setup?: Record<string, unknown>;
  createRaw?: Record<string, unknown>;
}): Promise<{ game: number; seats: { seat: number; token: string }[] }> {
  const cur = await ensureStarted();
  saveCurrentGameMeta(cur);
  closeOpenSeats(cur);

  const payload = opts.createRaw ?? buildCreatePayload(opts);
  const res = await fetch(`${cur.serverUrl}/games`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`POST /games failed (${res.status}): ${await res.text()}`);
  const created = (await res.json()) as { game: number; tokens: { seat: number; token: string }[] };
  cur.gameId = created.game;
  cur.createPayload = payload;
  cur.script = [];
  cur.knownTokens = new Map();
  cur.errors = [];
  cur.nextErrorN = 0;
  const specSeats = (payload.seats as { seat: number; kind: string }[] | undefined) ?? [];
  cur.aiSeats = new Set(specSeats.filter((s) => s.kind === "ai").map((s) => s.seat));
  for (const t of created.tokens) cur.knownTokens.set(t.seat, t.token);
  saveCurrentGameMeta(cur);
  return { game: created.game, seats: created.tokens };
}

function applyBatchToSeat(conn: SeatConn, batch: SeatBatch, rawBytes: Uint8Array): void {
  rememberNames(conn);
  conn.view.apply(rawBytes);
  rememberNames(conn);
  conn.seq = batch.seq;
  conn.hash = batch.hash;
  conn.batches += 1;
  conn.visible = new Set(batch.visible);
  for (const op of batch.patch.ops) {
    if ("Tile" in op) {
      if (op.Tile.value === null) conn.terrain.delete(op.Tile.index);
      else conn.terrain.set(op.Tile.index, op.Tile.value);
    }
  }
  for (const ev of batch.events) {
    const t = ev.kind.t;
    conn.events.push({ seq: batch.seq, t, raw: ev.kind });
    conn.totalEvents += 1;
    if (conn.events.length > MAX_EVENTS) conn.events.shift();
    if (t === "TurnStarted") {
      const turnNum = (ev.kind as { turn?: number }).turn;
      if (typeof turnNum === "number") conn.turn = turnNum;
    }
  }
  conn.turn = conn.view.seatSummary().turn;
}

/**
 * a lobby game only starts once every human seat is claimed, so joining too early fails
 * with "the socket did not open". `lobbyWaitingMessage` explains what is really going on from the
 * lobby's open-game rows; `null` means the game is not waiting (started or fully claimed).
 */
export function lobbyWaitingMessage(rows: OpenRow[], game: number): string | null {
  const row = rows.find((g) => g.game === game);
  if (!row) return null; // started game: joining is fine
  const unclaimed = row.seats.filter((s) => s.kind === "human" && !s.claimed).map((s) => s.seat);
  if (unclaimed.length === 0) return null;
  return (
    `game ${game} is a lobby game still waiting for players (unclaimed human seat(s): ${unclaimed.join(", ")}). ` +
    `Claim every seat or wait for the game to start, or use new_game instead.`
  );
}

/**
 * Lobby pre-check before opening a game socket: only a confirmed waiting game throws.
 * Lobby hiccups never block a join.
 */
async function warnIfLobbyWaiting(cur: Running, baseUrl: string, game: number): Promise<void> {
  let rows: OpenRow[];
  try {
    const lobby = baseUrl === cur.serverUrl ? cur.lobby : new LobbyClient(baseUrl);
    rows = await lobby.listGames();
  } catch {
    return; // lobby unreachable or the game left the lobby: let the join proceed
  }
  const message = lobbyWaitingMessage(rows, game);
  if (message !== null) throw new Error(message);
}

export async function joinSeat(opts: {
  game?: number;
  seat?: number;
  token?: string;
  invite?: string;
}): Promise<{ game: number; seat: number; turn: number; seq: string; width: number; height: number; planes: number }> {
  let serverOverride: string | undefined;
  let game = opts.game;
  let token = opts.token;
  if (opts.invite) {
    const parsed = parseInvite(opts.invite.includes("?") ? opts.invite.slice(opts.invite.indexOf("?")) : `?join=${encodeURIComponent(opts.invite)}`);
    if (!parsed) throw new Error("invalid invite link");
    serverOverride = parsed.url;
    game = parsed.game;
    token = parsed.token;
  }
  if (serverOverride && !state) await start({ serverUrl: serverOverride });
  const cur = await ensureStarted();

  const resolvedGame = game ?? cur.gameId;
  if (resolvedGame === null) throw new Error("no game ID: call new_game, lobby_claim_seat, or pass game/invite");
  switchActiveGame(cur, resolvedGame);
  if (!token) {
    if (opts.seat === undefined) throw new Error("provide seat, token, or invite");
    token = cur.knownTokens.get(opts.seat);
    if (!token) throw new Error(`no stored token for seat ${opts.seat}: claim seat or pass token`);
  }
  if (opts.seat !== undefined) cur.knownTokens.set(opts.seat, token);
  await warnIfLobbyWaiting(cur, serverOverride ?? cur.serverUrl, resolvedGame);

  if (opts.seat !== undefined && cur.seats.has(opts.seat)) {
    const existing = cur.seats.get(opts.seat)!;
    existing.closing = true;
    existing.socket?.close();
    existing.view.free();
    cur.seats.delete(opts.seat);
  }

  let settled = false;
  let resolveSnap!: (conn: SeatConn) => void;
  let rejectSnap!: (err: Error) => void;
  const snapPromise = new Promise<SeatConn>((resolve, reject) => {
    resolveSnap = resolve;
    rejectSnap = reject;
  });

  let conn: SeatConn | undefined;
  let socket!: OnlineSocket;
  const pendingBeforeConn: { msg: ServerMsg; bytes: Uint8Array }[] = [];

  const handleMsg = (msg: ServerMsg, bytes: Uint8Array) => {
    if (!settled) {
      if (msg.t === "Snapshot") {
        settled = true;
        const snap: SeatSnapshot = msg;
        ViewClient.fromSnapshot(snap.seat, bytes)
          .then((view) => {
            const c: SeatConn = {
              seat: snap.seat,
              game: resolvedGame,
              socket,
              view,
              terrain: new Map(snap.terrain),
              visible: new Set(snap.visible),
              width: snap.width,
              height: snap.height,
              planes: snap.planes,
              wrapX: snap.wrap_x,
              wrapY: snap.wrap_y,
              turn: snap.turn,
              seq: snap.seq,
              hash: snap.hash,
              batches: 0,
              events: [],
              totalEvents: 0,
              names: { cities: new Map(), units: new Map() },
              refused: 0,
              lastRefusal: null,
              turnStatus: null,
              defenderChoice: null,
              closing: false,
              waiters: new Set(),
            };
            conn = c;
            for (const queued of pendingBeforeConn.splice(0)) processConnMsg(c, queued.msg, queued.bytes);
            resolveSnap(c);
          })
          .catch((e) => rejectSnap(e instanceof Error ? e : new Error(String(e))));
        return;
      }
      pendingBeforeConn.push({ msg, bytes });
      return;
    }
    if (!conn) {
      pendingBeforeConn.push({ msg, bytes });
      return;
    }
    processConnMsg(conn, msg, bytes);
  };

  function processConnMsg(c: SeatConn, msg: ServerMsg, bytes: Uint8Array): void {
    switch (msg.t) {
      case "Batch":
        try {
          applyBatchToSeat(c, msg, bytes);
        } catch (err) {
          pushError(c.seat, "connection", err instanceof Error ? err.message : String(err));
        }
        break;
      case "Turn":
        c.turnStatus = msg;
        break;
      case "DefenderChoice":
        c.defenderChoice = { battle: msg.battle, defender: msg.defender, secs: msg.secs };
        break;
      case "Rejected":
        c.refused += 1;
        c.lastRefusal = msg.error;
        pushError(c.seat, "rejected", JSON.stringify(msg.error));
        break;
      case "BadInput":
        pushError(c.seat, "bad_input", msg.message);
        break;
      default:
        break;
    }
    for (const w of [...c.waiters]) w(msg);
  }

  const baseUrl = serverOverride ?? cur.serverUrl;
  try {
    socket = await OnlineSocket.open(baseUrl, resolvedGame, token, handleMsg, {
      maxAttempts: 0,
      onState: (s) => {
        if (s === "disconnected" && settled && conn && !conn.closing) {
          pushError(conn.seat, "connection", "WebSocket disconnected");
        }
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("socket did not open")) {
      throw new Error(
        `could not open a game socket for seat ${opts.seat ?? "?"} of game ${resolvedGame} (${msg}): ` +
          `the token may be wrong, or game ${resolvedGame} is not live — check the lobby with lobby_open_games`,
      );
    }
    throw err;
  }

  const c = await snapPromise;
  cur.seats.set(c.seat, c);
  return {
    game: resolvedGame,
    seat: c.seat,
    turn: c.turn,
    seq: c.seq,
    width: c.width,
    height: c.height,
    planes: c.planes,
  };
}

export function leaveSeat(seat: number): { left: boolean; seat: number } {
  const cur = currentSession();
  const conn = cur.seats.get(seat);
  if (!conn) return { left: false, seat };
  conn.closing = true;
  conn.socket?.close();
  conn.view.free();
  cur.seats.delete(seat);
  return { left: true, seat };
}

function normalizeWireValue(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value)) return value.map(normalizeWireValue);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = normalizeWireValue(v);
    return out;
  }
  return value;
}

function sendSettled(
  conn: SeatConn,
  input: ScriptInputKind,
  timeoutMs = 15_000,
): Promise<{ outcome: Outcome; eventsFull: string[]; rawEvents: unknown[] }> {
  if (!conn.socket) {
    return Promise.reject(new Error(`seat ${conn.seat} is open in read-only debug mode; connect via join_seat to send commands`));
  }
  const socket = conn.socket;
  return new Promise((resolve, reject) => {
    let settled = false;
    const batches: Extract<ServerMsg, { t: "Batch" }>[] = [];
    let rejectedMsg: Extract<ServerMsg, { t: "Rejected" }> | null = null;
    let badInputMsg: Extract<ServerMsg, { t: "BadInput" }> | null = null;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const timer = setTimeout(() => {
      finish(() => reject(new Error(`seat ${conn.seat} input timed out after ${timeoutMs} ms`)));
    }, timeoutMs);

    const onMsg = (msg: ServerMsg) => {
      if (msg.t === "Batch") {
        batches.push(msg);
      } else if (msg.t === "Rejected") {
        rejectedMsg = msg;
      } else if (msg.t === "BadInput") {
        badInputMsg = msg;
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      conn.waiters.delete(onMsg);
    };
    conn.waiters.add(onMsg);
    if (input.k === "command") {
      socket.command(conn.seat, normalizeWireValue(input.command) as Command, conn.turn);
    } else {
      socket.ready();
    }
    const settleOutcome = () => {
      if (rejectedMsg) {
        const err = rejectedMsg.error;
        finish(() =>
          resolve({
            outcome: {
              seat: conn.seat,
              accepted: false,
              batches: 0,
              refused: err,
              reason: explainRefusal(err),
              badInput: null,
              events: [],
              eventCount: 0,
              battleEnded: [],
            },
            eventsFull: [],
            rawEvents: [],
          }),
        );
        return true;
      }
      if (badInputMsg) {
        const message = badInputMsg.message;
        finish(() =>
          resolve({
            outcome: {
              seat: conn.seat,
              accepted: false,
              batches: 0,
              refused: null,
              badInput: message,
              events: [],
              eventCount: 0,
              battleEnded: [],
            },
            eventsFull: [],
            rawEvents: [],
          }),
        );
        return true;
      }
      return false;
    };

    socket.query({ q: "TurnState" }).then(
      () => {
        if (settleOutcome()) return;
        if (batches.length === 0) {
          finish(() => reject(new Error(`seat ${conn.seat} input produced no server response`)));
          return;
        }
        // Accumulate events across all Batch messages received before the TurnState barrier resolves
        // (e.g. a battle-ending act followed immediately by an AI occupy/raze Batch).
        const allEvents = batches.flatMap((b) => b.events);
        const batchEvents = allEvents.map((e) => e.kind.t);
        const ended = allEvents
          .filter((e) => e.kind.t === "BattleEnded")
          .map((e) => {
            const k = e.kind as { winner?: number | null; losses?: [number, number] };
            if (k.winner === null) {
              return { ...k, winnerSide: "defender_or_neutral" };
            }
            return e.kind;
          });
        const captured = allEvents
          .filter((e) => e.kind.t === "CityCaptured")
          .map((e) => e.kind);
        const gameEnded = allEvents
          .filter((e) => e.kind.t === "GameEnded")
          .map((e) => {
            const k = e.kind as { wizard?: number; victory?: boolean };
            return {
              wizard: typeof k.wizard === "number" ? k.wizard : null,
              victory: Boolean(k.victory),
            };
          });
        const matchEnded = gameEnded.some((g) => g.victory);
        finish(() =>
          resolve({
            outcome: {
              seat: conn.seat,
              accepted: true,
              batches: batches.length,
              refused: null,
              badInput: null,
              events: batchEvents.slice(0, 50),
              eventCount: batchEvents.length,
              battleEnded: ended,
              ...(captured.length > 0 ? { cityCaptured: captured } : {}),
              ...(gameEnded.length > 0 ? { gameEnded, matchEnded } : {}),
            },
            eventsFull: batchEvents,
            rawEvents: allEvents,
          }),
        );
      },
      (err) => {
        if (settleOutcome()) return;
        finish(() => reject(err instanceof Error ? err : new Error(String(err))));
      },
    );
  });
}

export async function sendCommandDetailed(
  seat: number,
  command: Command,
): Promise<{ outcome: Outcome; eventsFull: string[]; rawEvents: unknown[] }> {
  const cur = currentSession();
  const conn = seatConn(seat);
  const wireCmd = normalizeWireValue(command) as Command;
  const { outcome, eventsFull, rawEvents } = await sendSettled(conn, { k: "command", command: wireCmd });
  if (outcome.accepted) {
    cur.script.push({
      seat,
      input: { k: "command", command: wireCmd },
      batches: outcome.batches,
      events: eventsFull,
    });
  }
  return { outcome, eventsFull, rawEvents };
}

export async function sendCommand(seat: number, command: Command): Promise<Outcome> {
  const { outcome } = await sendCommandDetailed(seat, command);
  return outcome;
}

export async function waitForBattleSync(seat: number, battleId: number, timeoutMs = 2_000): Promise<void> {
  const conn = seatConn(seat);
  if (conn.view.battleView()?.battle === battleId) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);
    const onMsg = (msg: ServerMsg) => {
      if (msg.t === "Batch" && conn.view.battleView()?.battle === battleId) {
        cleanup();
        resolve();
      }
    };
    const cleanup = () => {
      clearTimeout(timer);
      conn.waiters.delete(onMsg);
    };
    conn.waiters.add(onMsg);
  });
}

export async function driveBattleAuto(
  triggerSeat: number,
  battleId: number,
  initial: Outcome,
  toggledSide?: number,
): Promise<Outcome & { autoSteps: number; autoEnabled?: boolean; stoppedReason?: string; note?: string }> {
  const cur = currentSession();
  let observerSeat = triggerSeat;
  let lastOutcome = initial;
  let autoSteps = 0;
  let idleWaits = 0;
  const maxSteps = 500;
  const collectedEnded: unknown[] = [...initial.battleEnded];
  let stoppedReason: string | undefined;

  for (let i = 0; i < maxSteps; i += 1) {
    if (collectedEnded.length > 0) break;
    const view = seatConn(observerSeat).view.battleView();
    if (!view || view.battle !== battleId) {
      for (const conn of cur.seats.values()) {
        for (const ev of conn.events) {
          if (
            ev.t === "BattleEnded" &&
            typeof ev.raw === "object" &&
            ev.raw !== null &&
            "battle" in ev.raw &&
            (ev.raw as { battle: number }).battle === battleId
          ) {
            collectedEnded.push(ev.raw);
          }
        }
        if (collectedEnded.length > 0) break;
      }
      break;
    }

    const activeSide = view.active;
    const activeSeat = view.sides[activeSide]?.seat;
    const activeConn = activeSeat !== undefined ? cur.seats.get(activeSeat) : undefined;
    const activeSocketConn = activeConn?.socket ? activeConn : undefined;
    if (!activeSocketConn || (activeSeat !== undefined && cur.aiSeats.has(activeSeat))) {
      stoppedReason =
        activeSeat !== undefined && cur.aiSeats.has(activeSeat) ? "ai_pending" : "side_not_controlled";
      if (activeSeat !== undefined && cur.aiSeats.has(activeSeat) && idleWaits < 20) {
        idleWaits += 1;
        await delay(50);
        continue;
      }
      break;
    }

    const info = await seatQuery<BattleInfoView | null>(activeSocketConn.seat, { q: "BattleInfo" });
    if (!info || info.battle !== battleId) {
      if (idleWaits < 5) {
        idleWaits += 1;
        await delay(20);
        continue;
      }
      break;
    }
    if (!info.auto[activeSide]) {
      stoppedReason = `side_${activeSide}_not_auto`;
      if (toggledSide !== undefined && !info.auto[toggledSide]) {
        return {
          ...lastOutcome,
          seat: triggerSeat,
          autoSteps,
          autoEnabled: false,
          stoppedReason,
          note: `auto-combat toggled off for side ${toggledSide}`,
          battleEnded: collectedEnded,
        };
      }
      break;
    }

    const step = await seatQuery<Command | null>(activeSocketConn.seat, { q: "BattleAutoStep" });
    if (!step) {
      if (idleWaits < 10) {
        idleWaits += 1;
        await delay(25);
        continue;
      }
      stoppedReason = "no_auto_step";
      break;
    }
    idleWaits = 0;
    const stepOutcome = await sendCommand(activeSeat, step);
    observerSeat = activeSeat;
    autoSteps += 1;
    lastOutcome = stepOutcome;
    if (stepOutcome.battleEnded.length > 0) {
      collectedEnded.push(...stepOutcome.battleEnded);
      break;
    }
    if (!stepOutcome.accepted) {
      stoppedReason = "step_refused";
      break;
    }
  }

  return {
    ...lastOutcome,
    seat: triggerSeat,
    battleEnded: collectedEnded,
    autoSteps,
    ...(stoppedReason ? { stoppedReason } : {}),
  };
}

/**
 * Names of events after an `endTurn`, scoped to the ending seat (). City lifecycle events
 * (`CityGrew`, `CityShrank`, `CityDestroyed`, `OutpostLost`) are global (`Visibility::All`), so
 * another seat's city churn would leak into the summary; keep those only for the seat's own
 * cities. Global events (`TurnStarted`, ... ) pass through unchanged.
 */
export function scopeSeatEvents(
  ...args: Parameters<typeof scopeEvents>
): string[] {
  return scopeEvents(...args).map((e) => e.t);
}

/** The events `scopeSeatEvents` names, with their payloads. */
export function scopeEvents(
  events: readonly { seq?: number | string; t: string; raw: unknown }[],
  ownCities: readonly { id: number }[],
  ownWizard?: number | null,
  ownSeat?: number | null,
  contextEvents?: readonly { seq?: number | string; t: string; raw: unknown }[],
  allowCityLossHooks?: boolean,
): { seq?: number | string; t: string; raw: unknown }[] {
  const own = new Set(ownCities.map((c) => Number(c.id)));
  const hasWizard = ownWizard !== undefined && ownWizard !== null;
  const hasSeat = ownSeat !== undefined && ownSeat !== null;
  const decisionSeats = new Map<number, number>();
  const battleSeqs = new Set<number | string>();
  for (const ev of contextEvents ?? events) {
    if (ev.t === "DecisionRequired" && ev.raw !== null && typeof ev.raw === "object") {
      const r = ev.raw as { decision?: unknown; seat?: unknown };
      const d = Number(r.decision);
      const s = Number(r.seat);
      if (Number.isFinite(d) && Number.isFinite(s)) decisionSeats.set(d, s);
    }
    if ((ev.t === "BattleStarted" || ev.t === "BattleEnded") && ev.seq !== undefined) {
      battleSeqs.add(ev.seq);
    }
  }
  return events
    .filter((e) => {
      switch (e.t) {
        case "CityGrew":
        case "CityShrank":
        case "CityDestroyed":
        case "OutpostLost":
        case "BuildCompleted":
        case "BuildSet":
        case "BuildingSold":
        case "CityBought":
        case "CityRenamed":
        case "FarmersSet":
        case "OutpostFounded":
        case "OutpostChanged": {
          const raw = e.raw as { city?: unknown } | null;
          if (raw === null || typeof raw !== "object") return false;
          const city = Number(raw.city);
          return Number.isFinite(city) && own.has(city);
        }
        case "SpellCastDone":
        case "SpellCastStarted":
        case "SpellCastCancelled":
        case "SpellCountered":
        case "EnchantmentRemoved":
        case "DispelFailed":
        case "AlchemyConverted":
        case "MagicSplitSet":
        case "ResearchPickRequired":
        case "ResearchSet":
        case "UnitDisbanded":
        case "ItemCreated":
        case "NodeMelded":
        case "OptionSet": {
          if (!hasWizard) return true;
          const raw = e.raw as { wizard?: unknown } | null;
          if (raw === null || typeof raw !== "object") return false;
          const wizard = Number(raw.wizard);
          return Number.isFinite(wizard) && wizard === ownWizard;
        }
        case "DecisionRequired": {
          if (!hasSeat) return true;
          const raw = e.raw as { seat?: unknown } | null;
          if (raw === null || typeof raw !== "object") return false;
          const s = Number(raw.seat);
          return Number.isFinite(s) && s === ownSeat;
        }
        case "DecisionResolved": {
          if (!hasSeat) return true;
          const raw = e.raw as { decision?: unknown } | null;
          if (raw === null || typeof raw !== "object") return false;
          const d = Number(raw.decision);
          const ownerSeat = Number.isFinite(d) ? decisionSeats.get(d) : undefined;
          return ownerSeat === undefined || ownerSeat === ownSeat;
        }
        case "HookRaised": {
          if (!hasSeat && !hasWizard) return true;
          if (e.seq !== undefined && battleSeqs.has(e.seq)) return true;
          if (allowCityLossHooks && e.raw !== null && typeof e.raw === "object") {
            const hook = (e.raw as { hook?: unknown }).hook;
            return hook === "city.neutralCapture" || hook === "wizard.cityLost" || hook === "city.fortressLost";
          }
          return false;
        }
        case "CityLost": {
          if (!hasWizard) return true;
          return Number((e.raw as { wizard?: unknown } | null)?.wizard) === ownWizard;
        }
        default:
          return true;
      }
    });
}

export interface SeenNames {
  cities: Map<number, string>;
  units: Map<number, string>;
}

/** Records the names and unit types in the seat's view now. */
export function rememberNames(conn: { view: ViewClient; names: SeenNames }): void {
  const pieces = conn.view.mapPieces();
  for (const c of pieces.cities) if (c.name) conn.names.cities.set(c.id, c.name);
  for (const u of pieces.units) if (u.record) conn.names.units.set(u.id, u.record);
}

/** The events worth telling one by one: they name a city, a unit, a wizard or a random event. */
const DETAILED_EVENTS = new Set([
  "BuildCompleted", "CityCaptured", "CityDestroyed", "CityGrew", "CityLost", "CityShrank", "DiplomacyProposal",
  "EnchantmentRemoved", "EventChosen", "EventPlace", "GlobalCast", "HeroLevelUp", "OutpostFounded", "OutpostLost",
  "SiteLooted", "SpellCastDone", "UnitDisbanded", "WarDeclared",
]);

/** The payloads of `events` that say which town or unit, with `cityName` and `unitType` where seen. */
export function detailEvents(
  events: readonly { t: string; raw: unknown }[],
  names: SeenNames,
): Record<string, unknown>[] {
  return events
    .filter((e) => DETAILED_EVENTS.has(e.t))
    .map((e) => {
      const { t: _, ...raw } = (e.raw ?? {}) as { t?: string; city?: unknown; unit?: unknown };
      const cityName = typeof raw.city === "number" ? names.cities.get(raw.city) : undefined;
      const unitType = typeof raw.unit === "number" ? names.units.get(raw.unit) : undefined;
      return { t: e.t, ...raw, ...(cityName ? { cityName } : {}), ...(unitType ? { unitType } : {}) };
    })
    .slice(-50);
}

/** One disbanded unit entry surfaced when `UnitDisbanded` events occur. */
export interface DisbandedUnitInfo {
  unit: number | null;
  wizard: number | null;
  reason: string;
}

/**
 * Extract `UnitDisbanded` details for the given wizard from a raw event slice so
 * `end_turn` and `get_state` expose unit IDs alongside collapsed `events`.
 */
export function collectDisbandedUnits(
  events: readonly { t: string; raw: unknown }[],
  wizard: number | null | undefined,
): DisbandedUnitInfo[] {
  return events
    .filter((e) => {
      if (e.t !== "UnitDisbanded") return false;
      if (wizard === null || wizard === undefined) return true;
      const raw = (e.raw ?? {}) as { wizard?: number };
      return raw.wizard === wizard;
    })
    .map((e) => {
      const raw = (e.raw ?? {}) as { unit?: number; wizard?: number; shortfall?: boolean };
      return {
        unit: raw.unit ?? null,
        wizard: raw.wizard ?? null,
        reason: raw.shortfall === false ? "disbanded by owner" : "insufficient gold or mana for upkeep",
      };
    });
}

/** One collapsed run of consecutive equal event names (). */
export interface EventRun {
  t: string;
  count: number;
}

/**
 * Collapse a flat list of event names into consecutive runs so `PhaseRaised x22` noise stops
 * hiding the one event that matters (). Non-adjacent repeats stay separate runs.
 */
export function collapseEvents(names: readonly string[]): EventRun[] {
  const runs: EventRun[] = [];
  for (const name of names) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.t === name) last.count += 1;
    else runs.push({ t: name, count: 1 });
  }
  return runs;
}

/** One piece of required player input, with the tool that answers it (). */
export interface PendingItem {
  kind: string;
  detail: string;
  tool: string;
}

export interface PendingInput {
  /** Seat-scoped event names in the window to inspect (e.g. new events after end_turn). */
  events: readonly string[];
  /** Decision rows currently open for this seat. */
  decisions: readonly { id?: number; kind: string }[];
  /** Own cities with their current build and net food per turn (from CityView), `build: null` = unset. */
  cities: readonly {
    id: number;
    build: string | null;
    food?: number;
    outpost?: boolean;
    farmers?: number;
    population?: number;
    rebels?: number;
  }[];
  /** Own units with remaining movement. */
  units: readonly {
    id: number;
    moves_left: number;
    status?: string | null;
    turn_order?: { t: string } | null;
    standing_order?: { t: string } | null;
  }[];
  /** True while a battle view is active for this seat. */
  battleActive: boolean;
  /** True when the wizard already has an active research target set. */
  hasResearchTarget?: boolean;
  /** Treasury and net gold per turn for deficit warning. */
  gold?: { treasury: number; net: number };
  /** True when the game has ended or this seat's wizard has been defeated. */
  gameEnded?: boolean;
}

/**
 * List required player input with the MCP tool that answers it (): open decisions, a
 * research pick (`ResearchPickRequired` is an event-only prompt with no Decision row), a city whose
 * production build is unset, and idle units with movement left. Pure and deterministic.
 */
export function collectPending(input: PendingInput): PendingItem[] {
  if (input.gameEnded) {
    return [];
  }
  const pending: PendingItem[] = [];
  if (input.battleActive) {
    pending.push({
      kind: "battle_active",
      detail: "a tactical battle is open and must be resolved before ending the turn",
      tool: "battle_act",
    });
  }
  const openDecisions = input.decisions.filter((d) => !d.kind.includes("research"));
  if (openDecisions.length > 0) {
    pending.push({
      kind: "decision",
      detail: `${openDecisions.length} open decision(s) (${openDecisions
        .map((d) => (d.id !== undefined ? `#${d.id} ` : "") + d.kind)
        .join(", ")})`,
      tool: "decide",
    });
  }
  const needsResearchPick =
    input.hasResearchTarget === false ||
    (!input.hasResearchTarget &&
      (input.events.includes("ResearchPickRequired") ||
        input.decisions.some((d) => d.kind.includes("research"))));
  if (needsResearchPick) {
    pending.push({
      kind: "research_pick",
      detail:
        "a research target must be picked this turn (no active research target; pick one with magic_action)",
      tool: "magic_action",
    });
  }
  for (const city of input.cities) {
    if (!city.outpost && city.build === null) {
      pending.push({
        kind: "city_production",
        detail: `city ${city.id} has no build set; the rules default (trade goods) applies at next upkeep unless you set one`,
        tool: "city_action",
      });
    }
  }
  const starving = input.cities.filter((c) => typeof c.food === "number" && c.food < 0);
  if (starving.length > 0) {
    const allCapped = starving.every(
      (c) =>
        typeof c.farmers === "number" &&
        typeof c.population === "number" &&
        typeof c.rebels === "number" &&
        c.farmers >= c.population - c.rebels,
    );
    pending.push({
      kind: "starving_city",
      detail: allCapped
        ? `cities starving (${starving.map((c) => `${c.id}: food ${c.food}`).join(", ")}); farmers are already at the rebel cap — lower the tax rate (magic_action set_tax)`
        : `cities starving (${starving.map((c) => `${c.id}: food ${c.food}`).join(", ")}); assign more farmers`,
      tool: allCapped ? "magic_action" : "city_action",
    });
  }
  if (input.gold !== undefined && input.gold.net < 0 && input.gold.treasury + input.gold.net < 0) {
    pending.push({
      kind: "gold_deficit",
      detail: `treasury (${input.gold.treasury}) will run out next turn (net ${input.gold.net} gold/turn); units may be disbanded`,
      tool: "city_action",
    });
  }
  if (!input.battleActive) {
    const idle = input.units.filter(
      (u) =>
        u.moves_left > 0 &&
        u.status !== "sentry" &&
        u.status !== "patrol" &&
        u.status !== "explore" &&
        u.status !== "done" &&
        u.status !== "goto" &&
        u.status !== "build_road" &&
        u.status !== "auto_road" &&
        u.status !== "purify" &&
        u.turn_order?.t !== "Done" &&
        !u.standing_order,
    );
    if (idle.length > 0) {
      pending.push({
        kind: "idle_units",
        detail: `${idle.length} unit(s) have movement left: ${idle.map((u) => u.id).join(", ")}`,
        tool: "move_units",
      });
    }
  }
  return pending;
}

/**
 * Fetch own CityView rows for the pending check (). Cities are few; cap defensively.
 */
export async function ownCityBuilds(
  conn: SeatConn,
): Promise<
  {
    id: number;
    build: string | null;
    food: number;
    outpost: boolean;
    farmers?: number;
    population?: number;
    rebels?: number;
  }[]
> {
  const cities = conn.view.seatSummary().cities.slice(0, 40);
  const rows = await Promise.all(
    cities.map(async (c) => {
      try {
        const view = await seatQuery<CityView>(conn.seat, { q: "CityView", city: c.id });
        return {
          id: c.id,
          build: view?.build ?? null,
          food: view?.food ?? 0,
          outpost: Boolean(view?.outpost),
          farmers: view?.farmers,
          population: view?.population,
          rebels: view?.rebels,
        };
      } catch {
        return { id: c.id, build: null as string | null, food: 0, outpost: false };
      }
    }),
  );
  return rows;
}

export function findGameEndedEvent(conn: SeatConn, myWizard: number | null) {
  const gameEndedEvents = [...conn.events].reverse().filter((e) => e.t === "GameEnded");
  return (
    (myWizard !== null
      ? gameEndedEvents.find((e) => (e.raw as { wizard?: number } | undefined)?.wizard === myWizard)
      : undefined) ??
    gameEndedEvents.find((e) => (e.raw as { victory?: boolean } | undefined)?.victory === true)
  );
}

export async function endTurn(
  seat: number,
  opts?: { waitForAi?: boolean; timeoutMs?: number },
): Promise<
  Omit<Outcome, "events"> & {
    events: EventRun[];
    disbandedUnits?: DisbandedUnitInfo[];
    pending: PendingItem[];
    turn: number;
    roundClosed: boolean;
    turnState: TurnStateView | null;
    battle?: { id: number; active: number } | null;
  }
> {
  const cur = currentSession();
  const conn = seatConn(seat);
  const activeBattle = conn.view.battleView();
  let initialTurnState: TurnStateView | null = null;
  if (activeBattle !== null) {
    initialTurnState = await seatQuery<TurnStateView>(seat, { q: "TurnState" }).catch(() => null);
    if (initialTurnState?.battle_policy !== "between_turns") {
      const [decisions, cityBuilds] = await Promise.all([
        seatQuery<{ id?: number; kind: string }[]>(seat, { q: "Decisions" }).catch(() => []),
        ownCityBuilds(conn),
      ]);
      const foundSide = activeBattle.sides.findIndex((s) => s.seat === seat);
      const mySide = foundSide >= 0 ? foundSide : activeBattle.active;
      const summary = conn.view.seatSummary();
      const recentEvents = scopeSeatEvents(conn.events.slice(-50), summary.cities, summary.wizard, seat, conn.events);
      const pending = collectPending({
        events: recentEvents,
        decisions: decisions ?? [],
        cities: cityBuilds,
        units: summary.units,
        battleActive: true,
        gameEnded: Boolean(findGameEndedEvent(conn, summary.wizard ?? null)),
      });
      return {
        seat,
        accepted: false,
        batches: 0,
        refused: { core: "Engaged" },
        reason: `cannot end_turn while a tactical battle is open; resolve it with battle_act (your side is ${mySide}; note: { k: 'Auto', side: ${mySide} } is a toggle — send once to enable, send again only to disable)`,
        badInput: null,
        events: [],
        eventCount: 0,
        battleEnded: [],
        pending,
        turn: conn.turn,
        roundClosed: false,
        turnState: initialTurnState,
        battle: { id: activeBattle.battle, active: activeBattle.active },
      };
    }
  }
  const preDecisions = await seatQuery<{ id?: number; kind: string }[]>(seat, { q: "Decisions" }).catch(() => []);
  const preOpenDecisions = (preDecisions ?? []).filter((d) => !d.kind.includes("research"));
  if (preOpenDecisions.length > 0) {
    const [cityBuilds, turnState] = await Promise.all([
      ownCityBuilds(conn),
      seatQuery<TurnStateView>(seat, { q: "TurnState" }).catch(() => null),
    ]);
    const summary = conn.view.seatSummary();
    const recentEvents = scopeSeatEvents(conn.events.slice(-50), summary.cities, summary.wizard, seat, conn.events);
    const pending = collectPending({
      events: recentEvents,
      decisions: preDecisions ?? [],
      cities: cityBuilds,
      units: summary.units,
      battleActive: false,
      gameEnded: Boolean(findGameEndedEvent(conn, summary.wizard ?? null)),
    });
    const list = preOpenDecisions.map((d) => (d.id !== undefined ? `#${d.id} ${d.kind}` : d.kind)).join(", ");
    return {
      seat,
      accepted: false,
      batches: 0,
      refused: { session: "open_decisions", count: preOpenDecisions.length },
      reason: `cannot end_turn with open decision(s) (${list}); answer via decide first`,
      badInput: null,
      events: [],
      eventCount: 0,
      battleEnded: [],
      pending,
      turn: conn.turn,
      roundClosed: false,
      turnState,
      battle: null,
    };
  }
  const startTurn = conn.turn;
  const startTotalEvents = conn.totalEvents;
  const preTurnCities = conn.view.seatSummary().cities;
  const { outcome, eventsFull } = await sendSettled(conn, { k: "ready" }, opts?.timeoutMs ?? 30_000);
  if (outcome.accepted) {
    cur.script.push({
      seat,
      input: { k: "ready" },
      batches: outcome.batches,
      events: eventsFull,
    });
  }

  let turnState = await seatQuery<TurnStateView>(seat, { q: "TurnState" });
  const isBetweenTurns =
    (turnState?.battle_policy ?? initialTurnState?.battle_policy) === "between_turns";
  const waitForAi = opts?.waitForAi ?? true;
  if (outcome.accepted && waitForAi && cur.aiSeats.size > 0) {
    const deadline = Date.now() + (opts?.timeoutMs ?? 30_000);
    while (Date.now() < deadline) {
      const battle = isBetweenTurns ? null : conn.view.battleView();
      if (battle) break;
      if (conn.turn > startTurn && turnState && turnState.active !== null && !cur.aiSeats.has(turnState.active)) {
        break;
      }
      if (turnState && turnState.mode === "concurrent" && conn.turn > startTurn) break;
      if (turnState && turnState.active !== null && !cur.aiSeats.has(turnState.active) && conn.turn === startTurn) {
        // Sequential wait on another non-AI seat.
        break;
      }
      await delay(50);
      turnState = await seatQuery<TurnStateView>(seat, { q: "TurnState" });
    }
  }

  const addedEvents = Math.max(0, conn.totalEvents - startTotalEvents);
  const sliceStart = Math.max(0, conn.events.length - addedEvents);
  const newRawEvents = conn.events.slice(sliceStart);
  const sum = conn.view.seatSummary();
  const newScoped = scopeEvents(
    newRawEvents,
    [...preTurnCities, ...sum.cities],
    sum.wizard,
    seat,
    conn.events,
    sum.cities.length < preTurnCities.length,
  );
  const allNew = newScoped.map((e) => e.t);
  const eventDetails = detailEvents(newScoped, conn.names);
  const disbandedUnits = collectDisbandedUnits(newRawEvents, sum.wizard);
  const chosenEvents = newRawEvents
    .filter((e) => e.t === "EventChosen")
    .map((e) => {
      const raw = (e.raw ?? {}) as { turn?: number; event?: string; victim?: number | null };
      return { turn: raw.turn ?? null, event: raw.event ?? null, victim: raw.victim ?? null };
    });
  const cityCaptured = newRawEvents
    .filter((e) => e.t === "CityCaptured")
    .map((e) => e.raw);
  const outpostLost = newRawEvents
    .filter((e) => e.t === "OutpostLost")
    .map((e) => e.raw);
  const [decisions, cityBuilds, magic, tax, armies] = await Promise.all([
    seatQuery<{ id?: number; kind: string }[]>(seat, { q: "Decisions" }).catch(() => []),
    ownCityBuilds(conn),
    seatQuery<{ researching?: string | null; banished?: boolean; defeated?: boolean }>(seat, { q: "Magic" }).catch(() => null),
    seatQuery<{ gold?: number; upkeep?: number }>(seat, { q: "Tax" }).catch(() => null),
    seatQuery<{ units?: { id: number; status?: string }[] }>(seat, { q: "Armies" }).catch(() => null),
  ]);
  const statusById = new Map<number, string>();
  for (const u of armies?.units ?? []) {
    if (typeof u.status === "string") statusById.set(u.id, u.status);
  }
  const unitsWithStatus = sum.units.map((u) => ({
    ...u,
    status: statusById.get(u.id),
  }));
  const goldNet = tax && typeof tax.gold === "number" && typeof tax.upkeep === "number"
    ? { treasury: sum.gold, net: tax.gold - tax.upkeep }
    : undefined;
  const pending = collectPending({
    events: allNew,
    decisions: decisions ?? [],
    cities: cityBuilds,
    units: unitsWithStatus,
    battleActive: !isBetweenTurns && conn.view.battleView() !== null,
    hasResearchTarget: magic ? Boolean(magic.researching) : undefined,
    gold: goldNet,
    gameEnded: Boolean(findGameEndedEvent(conn, sum.wizard ?? null)) || Boolean(magic?.defeated),
  });
  return {
    ...outcome,
    events: collapseEvents(allNew).slice(0, 50),
    ...(eventDetails.length > 0 ? { eventDetails } : {}),
    eventCount: allNew.length,
    ...(disbandedUnits.length > 0 ? { disbandedUnits } : {}),
    ...(chosenEvents.length > 0 ? { chosenEvents } : {}),
    ...(cityCaptured.length > 0 ? { cityCaptured } : {}),
    ...(outpostLost.length > 0 ? { outpostLost } : {}),
    ...(magic?.banished ? { banished: true } : {}),
    ...(magic?.defeated ? { defeated: true } : {}),
    pending,
    turn: conn.turn,
    roundClosed: conn.turn > startTurn,
    turnState,
  };
}

export async function waitForTurn(
  seat: number,
  timeoutMs = 30_000,
): Promise<{
  ready: boolean;
  seat: number;
  turn: number;
  turnState: TurnStateView | null;
  battle: boolean;
  decisions: number;
  gameOver?: { ended: true; event: unknown };
}> {
  const conn = seatConn(seat);
  const findGameEnded = () => {
    const myWizard = conn.view.seatSummary().wizard ?? null;
    const ended = [...conn.events].reverse().filter((e) => e.t === "GameEnded");
    return (
      (myWizard !== null
        ? ended.find((e) => (e.raw as { wizard?: number } | undefined)?.wizard === myWizard)
        : undefined) ??
      ended.find((e) => (e.raw as { victory?: boolean } | undefined)?.victory === true)
    );
  };
  const check = async () => {
    const [turnState, decisions] = await Promise.all([
      seatQuery<TurnStateView>(seat, { q: "TurnState" }),
      seatQuery<unknown[]>(seat, { q: "Decisions" }),
    ]);
    const bv = conn.view.battleView();
    const isBetweenTurns = turnState?.battle_policy === "between_turns";
    const battle = !isBetweenTurns && bv !== null;
    const battleAwaitsSeat = battle && bv !== null && bv.sides[bv.active]?.seat === seat;
    const decCount = Array.isArray(decisions) ? decisions.length : 0;
    const activeTurn =
      turnState?.mode === "sequential"
        ? turnState.active === seat
        : (turnState?.awaiting.includes(seat) ?? false);
    const ready = battle ? (battleAwaitsSeat || decCount > 0) : (activeTurn || decCount > 0);
    const gameEnded = findGameEnded();
    return { ready, turnState, battle, decCount, gameEnded };
  };

  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const status = await check();
    if (status.ready || status.gameEnded || Date.now() >= deadline) {
      return {
        ready: status.ready,
        seat,
        turn: conn.turn,
        turnState: status.turnState,
        battle: status.battle,
        decisions: status.decCount,
        ...(status.gameEnded ? { gameOver: { ended: true, event: status.gameEnded } } : {}),
      };
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        conn.waiters.delete(wake);
        resolve();
      }, Math.min(250, Math.max(20, deadline - Date.now())));
      const wake = (msg: ServerMsg) => {
        if (msg.t === "Batch" || msg.t === "Turn" || msg.t === "DefenderChoice") {
          clearTimeout(timer);
          conn.waiters.delete(wake);
          resolve();
        }
      };
      conn.waiters.add(wake);
    });
  }
}

export function buildScript(): AgentScript {
  const cur = currentSession();
  if (!cur.createPayload) throw new Error("cannot save script: no game created via new_game in this session");
  return {
    format: SCRIPT_FORMAT,
    version: SCRIPT_VERSION,
    create: cur.createPayload as AgentScript["create"],
    inputs: cur.script,
  };
}

async function waitForScriptStep(
  entry: ScriptEntry,
  minTurn: number,
  timeoutMs = 30_000,
): Promise<void> {
  const conn = seatConn(entry.seat);
  const input = entry.input;
  const isAutoOrQuickBattle =
    input.k === "command" &&
    input.command.t === "BattleAct" &&
    (input.command.act.k === "Auto" || input.command.act.k === "Quick");
  const isBattle =
    input.k === "command" &&
    (input.command.t === "BattleAct" || input.command.t === "BattleCast");
  const isDecide = input.k === "command" && input.command.t === "Decide";

  const check = async (): Promise<boolean> => {
    const [turnState, decisions] = await Promise.all([
      seatQuery<TurnStateView>(entry.seat, { q: "TurnState" }),
      seatQuery<unknown[]>(entry.seat, { q: "Decisions" }),
    ]);
    const bv = conn.view.battleView();
    const decCount = Array.isArray(decisions) ? decisions.length : 0;
    if (isAutoOrQuickBattle) return bv !== null;
    if (isBattle) return bv !== null && bv.sides[bv.active]?.seat === entry.seat;
    if (isDecide) return decCount > 0;
    const isBetweenTurns = turnState?.battle_policy === "between_turns";
    const needsBattleEnded = input.k === "ready" && !isBetweenTurns;
    if (needsBattleEnded && bv !== null) return false;
    if (conn.turn < minTurn) return false;
    return turnState?.mode === "sequential"
      ? turnState.active === entry.seat
      : (turnState?.awaiting.includes(entry.seat) ?? false);
  };

  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return;
    if (Date.now() >= deadline) {
      throw new Error(`timed out waiting for seat ${entry.seat} to be ready for ${input.k} (turn ${conn.turn}, minTurn ${minTurn})`);
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        conn.waiters.delete(wake);
        resolve();
      }, Math.min(250, Math.max(20, deadline - Date.now())));
      const wake = (msg: ServerMsg) => {
        if (msg.t === "Batch" || msg.t === "Turn" || msg.t === "DefenderChoice") {
          clearTimeout(timer);
          conn.waiters.delete(wake);
          resolve();
        }
      };
      conn.waiters.add(wake);
    });
  }
}

export async function loadScript(path: string): Promise<{ game: number; replayed: number; turn: number }> {
  const fullPath = path.startsWith("/") ? path : `${REPO_ROOT}${path}`;
  const script = readScript(fullPath);
  const restore = rememberSession(currentSession());
  try {
    return await replayScript(script);
  } catch (err) {
    await restore();
    throw err;
  }
}

/** Notes the active game and its joined seats; the returned function goes back to them. */
function rememberSession(cur: Running): () => Promise<void> {
  saveCurrentGameMeta(cur);
  const gameId = cur.gameId;
  const createPayload = cur.createPayload;
  const aiSeats = new Set(cur.aiSeats);
  const knownTokens = new Map(cur.knownTokens);
  const script = [...cur.script];
  const joined = [...cur.seats.values()].filter((c) => c.socket).map((c) => c.seat);
  const gameIds = new Set(cur.games.keys());
  const errors = [...cur.errors];
  const nextErrorN = cur.nextErrorN;
  return async () => {
    closeOpenSeats(cur);
    for (const id of cur.games.keys()) {
      if (!gameIds.has(id)) cur.games.delete(id);
    }
    Object.assign(cur, { gameId, createPayload, aiSeats, knownTokens: new Map(knownTokens), script });
    if (gameId !== null) {
      for (const seat of joined) {
        await joinSeat({ game: gameId, seat, token: knownTokens.get(seat) });
      }
    }
    cur.errors = errors;
    cur.nextErrorN = nextErrorN;
  };
}

async function replayScript(script: AgentScript): Promise<{ game: number; replayed: number; turn: number }> {
  const created = await newGame({ createRaw: script.create as Record<string, unknown> });
  for (const t of created.seats) {
    await joinSeat({ game: created.game, seat: t.seat, token: t.token });
  }
  const minTurnBySeat = new Map<number, number>();
  for (let i = 0; i < script.inputs.length; i += 1) {
    const entry = script.inputs[i];
    const conn = seatConn(entry.seat);
    await waitForScriptStep(entry, minTurnBySeat.get(entry.seat) ?? 1, 30_000);
    const turnBefore = conn.turn;
    const { outcome, eventsFull } = await sendSettled(conn, entry.input);
    if (!outcome.accepted) {
      throw new Error(`script step ${i} refused for seat ${entry.seat}: ${JSON.stringify(outcome.refused ?? outcome.badInput)}`);
    }
    // Pre-Round-13 recordings always wrote `batches: 1` regardless of actual batches.
    if (entry.batches !== 1 && outcome.batches !== entry.batches) {
      throw new Error(`script step ${i} batch count mismatch: got ${outcome.batches}, want ${entry.batches}`);
    }
    if (eventsFull.join(",") !== entry.events.join(",")) {
      throw new Error(`script step ${i} events mismatch: got [${eventsFull.join(", ")}], want [${entry.events.join(", ")}]`);
    }
    if (entry.input.k === "ready") {
      minTurnBySeat.set(entry.seat, turnBefore + 1);
    }
  }
  currentSession().script.push(...script.inputs);
  const firstSeat = created.seats[0]?.seat;
  if (firstSeat !== undefined) {
    // Allow any trailing end-of-turn broadcast batches from the final replayed Ready to settle.
    await seatQuery(firstSeat, { q: "TurnState" });
  }
  const turn = firstSeat !== undefined ? seatConn(firstSeat).turn : 1;
  return { game: created.game, replayed: script.inputs.length, turn };
}

export async function seatQuery<T>(seat: number, query: SeatQuery): Promise<T | null> {
  const conn = seatConn(seat);
  if (conn.socket) return conn.socket.query<T>(query);
  const cur = currentSession();
  const res = await fetch(`${cur.serverUrl}/games/${conn.game}/debug/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seat: conn.seat,
      ...(conn.debugScope === "all" ? { scope: "all" } : {}),
      query,
    }),
  });
  if (!res.ok) throw new Error(`POST /games/${conn.game}/debug/query failed (${res.status}): ${await res.text()}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  return decode(bytes) as T | null;
}

function resolveDebugGame(cur: Running, game?: number): number {
  const resolved = game ?? cur.gameId;
  if (resolved === null) throw new Error("no active game: call new_game or pass game");
  return resolved;
}

function assertNoLiveSocketForDebugSeat(conn: SeatConn | undefined, seatNum: number, scope: "seat" | "all"): void {
  if (!conn?.socket) return;
  throw new Error(
    scope === "all"
      ? `seat ${seatNum} already has an active join_seat WebSocket connection; call leave_seat({ seat: ${seatNum} }) first before calling debug_inspect_seat with seat: "all" (which binds to seat ${seatNum})`
      : `seat ${seatNum} already has an active join_seat WebSocket connection; call leave_seat({ seat: ${seatNum} }) first or inspect seat ${seatNum} directly`,
  );
}

async function hydrateDebugSeat(cur: Running, gameId: number, scope: "seat" | "all", seatNum: number): Promise<{
  game: number;
  seat: number;
  scope: "seat" | "all";
  turn: number;
  width: number;
  height: number;
  planes: number;
}> {
  assertNoLiveSocketForDebugSeat(cur.seats.get(seatNum), seatNum, scope);
  const q = scope === "all" ? "all" : String(seatNum);
  const res = await fetch(`${cur.serverUrl}/games/${gameId}/debug/snapshot?seat=${q}`);
  if (!res.ok) throw new Error(`GET /games/${gameId}/debug/snapshot failed (${res.status}): ${await res.text()}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const msg = decode(bytes) as ServerMsg;
  if (msg.t !== "Snapshot") throw new Error(`unexpected debug snapshot message: ${msg.t}`);
  const snap: SeatSnapshot = msg;
  const existing = cur.seats.get(snap.seat);
  assertNoLiveSocketForDebugSeat(existing, snap.seat, scope);
  if (existing) {
    existing.closing = true;
    existing.view.free();
    cur.seats.delete(snap.seat);
  }
  const view = await ViewClient.fromSnapshot(snap.seat, bytes);
  cur.seats.set(snap.seat, {
    seat: snap.seat,
    game: gameId,
    socket: null,
    debugScope: scope,
    view,
    terrain: new Map(snap.terrain),
    visible: new Set(snap.visible),
    width: snap.width,
    height: snap.height,
    planes: snap.planes,
    wrapX: snap.wrap_x,
    wrapY: snap.wrap_y,
    turn: snap.turn,
    seq: snap.seq,
    hash: snap.hash,
    batches: 0,
    events: [],
    names: { cities: new Map(), units: new Map() },
    totalEvents: 0,
    refused: 0,
    lastRefusal: null,
    turnStatus: null,
    defenderChoice: null,
    closing: false,
    waiters: new Set(),
  });
  return {
    game: gameId,
    seat: snap.seat,
    scope,
    turn: snap.turn,
    width: snap.width,
    height: snap.height,
    planes: snap.planes,
  };
}

export async function debugInspectSeat(opts: { game?: number; seat?: number | "all" }) {
  const cur = await ensureStarted();
  const gameId = resolveDebugGame(cur, opts.game);
  const scope = opts.seat === undefined || opts.seat === "all" ? "all" : "seat";
  const seatNum = scope === "all" ? 0 : (opts.seat as number);
  return hydrateDebugSeat(cur, gameId, scope, seatNum);
}

export async function debugStepAi(opts: { game?: number; turns?: number }) {
  const cur = await ensureStarted();
  const gameId = resolveDebugGame(cur, opts.game);
  const res = await fetch(`${cur.serverUrl}/games/${gameId}/debug/step`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turns: opts.turns ?? 1 }),
  });
  if (!res.ok) throw new Error(`POST /games/${gameId}/debug/step failed (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as {
    turn: number;
    ended: boolean;
    entries: { seq: number; seat: number; input: unknown; hash: string }[];
    refusals: { turn: number; seat: number; cmd: unknown; error: string }[];
  };
  for (const conn of [...cur.seats.values()]) {
    if (conn.game === gameId && !conn.socket) {
      await hydrateDebugSeat(cur, gameId, conn.debugScope ?? "seat", conn.seat);
    }
  }
  return { game: gameId, ...data };
}

export async function debugAiLog(opts: { game?: number; since?: number; seat?: number; limit?: number }) {
  const cur = await ensureStarted();
  const gameId = resolveDebugGame(cur, opts.game);
  const params = new URLSearchParams();
  if (opts.since !== undefined) params.set("since", String(opts.since));
  if (opts.seat !== undefined) params.set("seat", String(opts.seat));
  if (opts.limit !== undefined) params.set("limit", String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${cur.serverUrl}/games/${gameId}/debug/log${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(`GET /games/${gameId}/debug/log failed (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as Record<string, unknown>;
  return { game: gameId, ...data };
}

export async function debugGameOverview(opts: { game?: number }) {
  const cur = await ensureStarted();
  const gameId = resolveDebugGame(cur, opts.game);
  const res = await fetch(`${cur.serverUrl}/games/${gameId}/debug/state`);
  if (!res.ok) throw new Error(`GET /games/${gameId}/debug/state failed (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as Record<string, unknown>;
  return { game: gameId, ...data };
}

export function readErrors(opts: { seat?: number; since?: number }): { total: number; next: number; items: CapturedError[] } {
  const cur = currentSession();
  const since = opts.since ?? 0;
  const filtered = cur.errors.filter(
    (e) => e.n >= since && (opts.seat === undefined || e.seat === opts.seat),
  );
  return {
    total: filtered.length,
    next: cur.nextErrorN,
    items: filtered.slice(-50),
  };
}
