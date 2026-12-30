// The online wire (T-046): a WebSocket to `mysteries-server` for one seat of one game. The server is the
// only authority; this file only encodes what the seat sends and decodes what it receives.
// Byte shapes come from the generated `ClientMsg` and `ServerMsg` (`pnpm types`).
import { decode, encode } from "@msgpack/msgpack";
import type { ClientMsg } from "./generated/ClientMsg";
import type { Command } from "./generated/Command";
import type { SeatQuery } from "./generated/SeatQuery";
import type { ServerMsg } from "./generated/ServerMsg";
import type { SeatSnapshot } from "./generated/SeatSnapshot";
import type { ViewOp } from "./generated/ViewOp";
import type { TableKey } from "./generated/TableKey";

/** A command envelope as the seat sends it. The server sets the seq; it takes the seat from the socket. */
export const encodeCommand = (seat: number, cmd: Command, turn: number): Uint8Array =>
  encode({ t: "Command", seq: "0", seat, turn, client_ref: null, cmd } satisfies ClientMsg);

/** The seat's end of its turn. */
export const encodeReady = (): Uint8Array => encode({ t: "Ready" } satisfies ClientMsg);

/** Acknowledges receipt of a broadcast batch seq so reconnects replay only later batches (LP-12). */
export const encodeAck = (seq: string): Uint8Array => encode({ t: "Ack", seq } satisfies ClientMsg);

/** A read-only question about the seat's own game (T-828b); the server answers with the same `id`. */
export const encodeQuery = (id: number, query: SeatQuery): Uint8Array =>
  encode({ t: "Query", id, query } satisfies ClientMsg);

export const decodeServerMsg = (bytes: ArrayBuffer | Uint8Array): ServerMsg => decode(bytes) as ServerMsg;

/** A postcard `u32` (an ID newtype's key): LEB128, seven bits a byte, low bits first. */
export function varint(bytes: number[]): number {
  let value = 0;
  let scale = 1;
  for (const b of bytes) {
    value += (b & 0x7f) * scale;
    if ((b & 0x80) === 0) break;
    scale *= 128;
  }
  return value;
}

/** The IDs a snapshot holds for one table, in the order the server sent them. */
export function idsIn(snapshot: SeatSnapshot, table: TableKey): number[] {
  return snapshot.entities.filter(([t]) => t === table).map(([, key]) => varint(key));
}

/**
 * The IDs one table holds in a seat's view, kept current: the snapshot's rows, then each batch's
 * `Put` and `Remove` ops. Rows stay bytes; only the keys are read here.
 */
export class SeatIds {
  private readonly ids = new Set<number>();

  constructor(private readonly table: TableKey) {}

  addSnapshot(snapshot: SeatSnapshot): void {
    this.ids.clear();
    for (const id of idsIn(snapshot, this.table)) this.ids.add(id);
  }

  apply(ops: ViewOp[]): void {
    for (const op of ops) {
      if ("Put" in op && op.Put.table === this.table) this.ids.add(varint(op.Put.key));
      else if ("Remove" in op && op.Remove.table === this.table) this.ids.delete(varint(op.Remove.key));
    }
  }

  list(): number[] {
    return [...this.ids].sort((a, b) => a - b);
  }
}

/** The units the seat can see. */
export const seatUnits = (): SeatIds => new SeatIds("Units");

/** The cities the seat can see. */
export const seatCities = (): SeatIds => new SeatIds("Cities");

/** Connection lifecycle emitted by `OnlineSocket` across initial connect and automatic reconnects. */
export type ConnectionState = "connected" | "reconnecting" | "disconnected";

/** Optional configuration for `OnlineSocket.open` (backwards-compatible with a bare `lock` string). */
export interface OnlineSocketOptions {
  /** The hash of the game's lock, once the client holds its bundles; the server refuses a mismatch (T-122). */
  lock?: string;
  /** Called on connection state transitions (`connected` / `reconnecting` / `disconnected`). */
  onState?: (state: ConnectionState) => void;
  /** Initial reconnect delay in ms (doubled each attempt, capped by `maxDelayMs`). Defaults to 500 ms. */
  initialDelayMs?: number;
  /** Maximum reconnect delay in ms. Defaults to 10_000 ms. */
  maxDelayMs?: number;
  /** Maximum reconnect attempts after an unexpected drop. Defaults to `Infinity`. */
  maxAttempts?: number;
  /** Custom WebSocket factory for tests. */
  webSocket?: (url: string) => WebSocket;
  /** Per-query timeout in ms; an unanswered query settles with `null` after this (). Defaults to 10_000; `0` disables. */
  queryTimeoutMs?: number;
}

const DEFAULT_INITIAL_DELAY_MS = 500;
const DEFAULT_MAX_DELAY_MS = 10_000;
const DEFAULT_QUERY_TIMEOUT_MS = 10_000;

/** A `query` the server never answered within `queryTimeoutMs` (). */
export class QueryTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`the server did not answer the query within ${timeoutMs} ms`);
    this.name = "QueryTimeoutError";
  }
}

/**
 * One connection to a seat of an online game. `open` resolves once the initial socket is open;
 * every message the server sends goes to `onMessage`, the snapshot first. Unexpected drops trigger
 * capped exponential backoff reconnects and settle any in-flight `query` calls with `null`.
 */
export class OnlineSocket {
  private nextQuery = 1;
  private readonly asked = new Map<number, { resolve: (view: unknown) => void; reject: (err: Error) => void }>();
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private closed = false;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  private constructor(
    private ws: WebSocket,
    private readonly url: string,
    private readonly onMessage: (msg: ServerMsg, bytes: Uint8Array) => void,
    private readonly options: OnlineSocketOptions,
  ) {}

  /**
   * Ask the server a question about the seat's game (T-828b). Resolves with the decoded view, or
   * `null` when there is none or the socket disconnects before answering. An unanswered query after
   * `queryTimeoutMs` () rejects with a `QueryTimeoutError`, and a `BadInput` for an
   * undecodable query rejects it straight away, instead of hanging forever.
   * `Answer` frames never reach `onMessage`.
   */
  query<T>(query: SeatQuery): Promise<T | null> {
    if (this.closed) return Promise.resolve(null);
    // Not connected (an unexpected drop is reconnecting): settle with `null` instead of hanging on
    // a send that goes nowhere (). `WebSocket.OPEN` is 1; tests may lack the global.
    if (this.ws.readyState !== 1) return Promise.resolve(null);
    const id = this.nextQuery++;
    return new Promise<T | null>((resolve, reject) => {
      this.asked.set(id, { resolve: resolve as (view: unknown) => void, reject });
      const timeoutMs = this.options.queryTimeoutMs ?? DEFAULT_QUERY_TIMEOUT_MS;
      if (timeoutMs > 0) {
        this.timers.set(
          id,
          setTimeout(() => this.settleQuery(id, null, new QueryTimeoutError(timeoutMs)), timeoutMs),
        );
      }
      try {
        this.ws.send(encodeQuery(id, query));
      } catch (err) {
        this.settleQuery(id, null, err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  /** Settle one pending query (with a view or an error) and clear its timer. */
  private settleQuery(id: number, view: unknown | null, err?: Error): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const done = this.asked.get(id);
    this.asked.delete(id);
    if (err !== undefined) done?.reject(err);
    else done?.resolve(view ?? null);
  }

  /** `onMessage` gets each decoded message and its bytes (the view core takes the bytes, T-046c). */
  static open(
    serverUrl: string,
    game: number,
    token: string,
    onMessage: (msg: ServerMsg, bytes: Uint8Array) => void,
    /** Either a lock hash string (legacy signature) or `OnlineSocketOptions` (T-831a). */
    lockOrOptions?: string | OnlineSocketOptions,
  ): Promise<OnlineSocket> {
    const options: OnlineSocketOptions =
      typeof lockOrOptions === "string" || lockOrOptions === undefined
        ? { lock: lockOrOptions }
        : lockOrOptions;
    const url = new URL(`/games/${game}/ws`, serverUrl);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("token", token);
    if (options.lock !== undefined) url.searchParams.set("lock", options.lock);
    const wsUrl = url.toString();
    const createWs = options.webSocket ?? ((u: string) => new WebSocket(u));

    return new Promise((resolve, reject) => {
      let openedOnce = false;
      let initialSettled = false;
      let socket: OnlineSocket | undefined;

      const failInitial = (err: Error) => {
        if (initialSettled) return;
        initialSettled = true;
        options.onState?.("disconnected");
        reject(err);
      };

      const attach = (ws: WebSocket) => {
        ws.binaryType = "arraybuffer";
        let socketDown = false;

        const handleUnexpectedDrop = (code?: number) => {
          if (socketDown) return;
          socketDown = true;
          if (!openedOnce) {
            failInitial(new Error(code === undefined ? "the socket did not open" : `the socket closed (${code})`));
            return;
          }
          if (!socket || socket.closed) return;
          socket.clearPendingQueries();
          socket.scheduleReconnect(attach, createWs);
        };

        ws.onopen = () => {
          if (socket?.closed) {
            ws.close();
            return;
          }
          if (!openedOnce) {
            openedOnce = true;
            initialSettled = true;
            socket = new OnlineSocket(ws, wsUrl, onMessage, options);
            options.onState?.("connected");
            resolve(socket);
          } else if (socket) {
            socket.ws = ws;
            socket.attempt = 0;
            options.onState?.("connected");
          }
        };

        ws.onerror = () => {
          if (!openedOnce) handleUnexpectedDrop();
        };

        ws.onclose = (e) => {
          handleUnexpectedDrop(e.code);
        };

        ws.onmessage = (e: MessageEvent<ArrayBuffer>) => {
          const raw = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data);
          const msg = decodeServerMsg(raw);
          if (msg.t === "Answer") {
            socket?.settleQuery(msg.id, decode(Uint8Array.from(msg.body)));
            return;
          }
          if (msg.t === "BadInput" && socket && !socket.closed) {
            // The server could not decode our last input (an invalid SeatQuery decodes to
            // a BadInput, never an Answer), so fail any in-flight query instead of hanging.
            socket.failPendingQueries(`the server rejected the query: ${msg.message}`);
          }
          onMessage(msg, raw);
          if (msg.t === "Batch" && socket && !socket.closed) {
            socket.ack(msg.seq);
          }
        };
      };

      attach(createWs(wsUrl));
    });
  }

  /** Reject every pending query with the same reason and clear their timers (). */
  private failPendingQueries(message: string): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const done of this.asked.values()) done.reject(new Error(message));
    this.asked.clear();
  }

  private clearPendingQueries(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const done of this.asked.values()) done.resolve(null);
    this.asked.clear();
  }

  private scheduleReconnect(attach: (ws: WebSocket) => void, createWs: (url: string) => WebSocket): void {
    const maxAttempts = this.options.maxAttempts ?? Infinity;
    if (this.attempt >= maxAttempts) {
      this.options.onState?.("disconnected");
      return;
    }
    const baseDelay = this.options.initialDelayMs ?? DEFAULT_INITIAL_DELAY_MS;
    const maxDelay = this.options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
    const delay = Math.min(maxDelay, baseDelay * 2 ** this.attempt);
    this.attempt += 1;
    this.options.onState?.("reconnecting");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.closed) return;
      attach(createWs(this.url));
    }, delay);
  }

  ack(seq: string): void {
    if (!this.closed) this.ws.send(encodeAck(seq));
  }

  command(seat: number, cmd: Command, turn: number): void {
    this.ws.send(encodeCommand(seat, cmd, turn));
  }

  ready(): void {
    this.ws.send(encodeReady());
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    this.clearPendingQueries();
    this.options.onState?.("disconnected");
    this.ws.close();
  }
}
