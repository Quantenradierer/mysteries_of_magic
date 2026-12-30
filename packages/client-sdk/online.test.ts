// Vitest: the online wire (T-046). Client messages and server messages are MessagePack with the
// `t` tag and named fields, the same bytes mysteries-server reads and writes.
import { decode, encode } from "@msgpack/msgpack";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OnlineSocket, SeatIds, encodeCommand, decodeServerMsg, idsIn, varint, type ConnectionState } from "./online";
import type { ServerMsg } from "./generated/ServerMsg";

describe("online wire", () => {
  it("encodes a command as a named envelope with the seat and the t tag", () => {
    const bytes = encodeCommand(1, { t: "Move", unit: 4, dx: 1, dy: 0 }, 0);
    expect(decode(bytes)).toEqual({
      t: "Command",
      seq: "0",
      seat: 1,
      turn: 0,
      client_ref: null,
      cmd: { t: "Move", unit: 4, dx: 1, dy: 0 },
    });
  });

  it("decodes a batch with its seq and hash strings", () => {
    const msg: ServerMsg = {
      t: "Batch",
      seq: "18446744073709551615",
      events: [],
      patch: { ops: [] },
      hash: "00ff",
    };
    const got = decodeServerMsg(encode(msg));
    expect(got).toEqual(msg);
  });

  it("decodes a refusal and a bad-input message", () => {
    expect(decodeServerMsg(encode({ t: "BadInput", message: "no" }))).toEqual({ t: "BadInput", message: "no" });
    const rejected = { t: "Rejected", error: { NoWizard: 0 } } as unknown as ServerMsg;
    expect(decodeServerMsg(encode(rejected))).toEqual(rejected);
  });
});

describe("snapshot ids", () => {
  it("reads postcard varint keys, one byte and several", () => {
    expect(varint([0x04])).toBe(4);
    expect(varint([0x80, 0x01])).toBe(128);
    expect(varint([0xac, 0x02])).toBe(300);
  });

  it("lists the IDs of one table in a snapshot", () => {
    const snapshot = {
      seat: 0,
      seq: "0",
      hash: "0",
      entities: [
        ["Units", [0x01], [0]],
        ["Cities", [0x07], [0]],
        ["Units", [0x80, 0x01], [0]],
      ],
      terrain: [],
    } as unknown as Parameters<typeof idsIn>[0];
    expect(idsIn(snapshot, "Units")).toEqual([1, 128]);
    expect(idsIn(snapshot, "Cities")).toEqual([7]);
  });
});

describe("seat IDs kept from patches", () => {
  it("adds Put keys and drops Remove keys of its own table only", () => {
    const units = new SeatIds("Units");
    units.apply([
      { Put: { table: "Units", key: [0x05], row: [0] } },
      { Put: { table: "Cities", key: [0x09], row: [0] } },
      { Put: { table: "Units", key: [0x80, 0x01], row: [0] } },
    ]);
    units.apply([{ Remove: { table: "Units", key: [0x05] } }]);
    expect(units.list()).toEqual([128]);
  });

  it("clears stale IDs when applying a fresh reconnect snapshot", () => {
    const units = new SeatIds("Units");
    units.addSnapshot({
      seat: 0,
      turn: 1,
      seq: "1",
      hash: "0",
      entities: [["Units", [0x05], [0]]],
      terrain: [],
      width: 4,
      height: 4,
      wrap_x: true,
      wrap_y: false,
      planes: 2,
      visible: [],
    });
    expect(units.list()).toEqual([5]);
    units.addSnapshot({
      seat: 0,
      turn: 2,
      seq: "4",
      hash: "1",
      entities: [["Units", [0x09], [0]]],
      terrain: [],
      width: 4,
      height: 4,
      wrap_x: true,
      wrap_y: false,
      planes: 2,
      visible: [],
    });
    expect(units.list()).toEqual([9]);
  });
});

class FakeWebSocket {
  binaryType = "arraybuffer";
  /** The real WebSocket's `readyState`: 0 CONNECTING, 1 OPEN, 2 CLOSING, 3 CLOSED (). */
  readyState = 0;
  sent: Uint8Array[] = [];
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onmessage: ((ev: { data: ArrayBuffer }) => void) | null = null;
  closed = false;

  constructor(readonly url: string) {}

  send(data: Uint8Array): void {
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }

  emitOpen(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  emitMessage(msg: ServerMsg): void {
    const bytes = encode(msg);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    this.onmessage?.({ data: copy.buffer });
  }

  emitDrop(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

describe("OnlineSocket reconnect and resync (T-831a)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reconnects with capped exponential backoff, emits states, acks batches, and delivers Missed / two-plane Snapshot", async () => {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    const states: ConnectionState[] = [];
    const received: ServerMsg[] = [];

    const openPromise = OnlineSocket.open(
      "http://127.0.0.1:8080",
      3,
      "seat-tok",
      (msg) => received.push(msg),
      {
        lock: "lock-hash",
        initialDelayMs: 500,
        maxDelayMs: 2000,
        maxAttempts: 4,
        onState: (s) => states.push(s),
        webSocket: (url) => {
          const ws = new FakeWebSocket(url);
          sockets.push(ws);
          return ws as unknown as WebSocket;
        },
      },
    );

    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe("ws://127.0.0.1:8080/games/3/ws?token=seat-tok&lock=lock-hash");
    sockets[0].emitOpen();
    const client = await openPromise;
    expect(states).toEqual(["connected"]);

    // Initial two-plane snapshot followed by Batch seq 1 -> triggers automatic Ack(1).
    sockets[0].emitMessage({
      t: "Snapshot",
      seat: 0,
      turn: 1,
      seq: "0",
      hash: "h0",
      entities: [],
      terrain: [],
      width: 4,
      height: 4,
      wrap_x: true,
      wrap_y: false,
      planes: 2,
      visible: [0, 1],
    });
    sockets[0].emitMessage({ t: "Batch", seq: "1", events: [], patch: { ops: [] }, hash: "h1", visible: [0, 1] });
    expect(sockets[0].sent.map((b) => decode(b))).toContainEqual({ t: "Ack", seq: "1" });

    // Unexpected drop -> state becomes "reconnecting", schedules first retry after 500 ms.
    sockets[0].emitDrop(1006);
    expect(states).toEqual(["connected", "reconnecting"]);
    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    // Second attempt drops right away -> second delay doubles to 1000 ms (exponential backoff).
    sockets[1].emitDrop(1006);
    vi.advanceTimersByTime(999);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);

    // Reconnect succeeds -> state returns to "connected" and two-plane Snapshot + Missed arrive cleanly.
    sockets[2].emitOpen();
    expect(states).toEqual(["connected", "reconnecting", "reconnecting", "connected"]);
    sockets[2].emitMessage({
      t: "Snapshot",
      seat: 0,
      turn: 2,
      seq: "3",
      hash: "h3",
      entities: [],
      terrain: [],
      width: 4,
      height: 4,
      wrap_x: true,
      wrap_y: false,
      planes: 2,
      visible: [0, 1, 2],
    });
    sockets[2].emitMessage({ t: "Missed", after: "1", entries: [{ seq: "2", events: [] }] });
    expect(received.map((m) => m.t)).toEqual(["Snapshot", "Batch", "Snapshot", "Missed"]);

    client.close();
    expect(states[states.length - 1]).toBe("disconnected");
  });

  it("emits disconnected when maxAttempts is exhausted", async () => {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    const states: ConnectionState[] = [];
    const p = OnlineSocket.open("http://127.0.0.1:8080", 1, "tok", () => {}, {
      initialDelayMs: 250,
      maxAttempts: 1,
      onState: (s) => states.push(s),
      webSocket: (url) => {
        const ws = new FakeWebSocket(url);
        sockets.push(ws);
        return ws as unknown as WebSocket;
      },
    });
    sockets[0].emitOpen();
    await p;
    sockets[0].emitDrop();
    vi.advanceTimersByTime(250);
    sockets[1].emitDrop();
    expect(states).toEqual(["connected", "reconnecting", "disconnected"]);
  });
});

describe("OnlineSocket query timeout ()", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function openFakeSocket(options: { queryTimeoutMs?: number } = {}) {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    const openPromise = OnlineSocket.open(
      "http://127.0.0.1:8080",
      3,
      "seat-tok",
      () => {},
      {
        ...options,
        webSocket: (url) => {
          const ws = new FakeWebSocket(url);
          sockets.push(ws);
          return ws as unknown as WebSocket;
        },
      },
    );
    sockets[0].emitOpen();
    const client = await openPromise;
    return { client, sockets };
  }

  it("rejects with QueryTimeoutError when the server never answers", async () => {
    const { client, sockets } = await openFakeSocket({ queryTimeoutMs: 5_000 });
    const pending = client.query({ q: "TurnState" });
    expect(sockets[0].sent).toHaveLength(1);
    const settled = vi.fn();
    pending.then(settled, settled);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).rejects.toThrow(/did not answer the query within 5000 ms/);
  });

  it("resolves with the decoded view when the server answers in time", async () => {
    const { client, sockets } = await openFakeSocket({ queryTimeoutMs: 5_000 });
    const pending = client.query<{ ok: boolean }>({ q: "TurnState" });
    const frame = decode(sockets[0].sent[0]) as { t: string; id: number };
    sockets[0].emitMessage({
      t: "Answer",
      id: frame.id,
      body: encode({ ok: true }),
    } as unknown as ServerMsg);
    await expect(pending).resolves.toEqual({ ok: true });
    // The answer cleared the timer: no late rejection after the timeout elapses.
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toEqual({ ok: true });
  });

  it("settles pending queries with null on drop instead of rejecting", async () => {
    const { client, sockets } = await openFakeSocket({ queryTimeoutMs: 0 });
    const pending = client.query({ q: "TurnState" });
    sockets[0].emitDrop();
    await expect(pending).resolves.toBeNull();
  });

  it("does not time out when queryTimeoutMs is 0", async () => {
    const { client } = await openFakeSocket({ queryTimeoutMs: 0 });
    const pending = client.query({ q: "TurnState" });
    const settled = vi.fn();
    pending.then(settled, settled);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(settled).not.toHaveBeenCalled();
  });
});

describe("OnlineSocket BadInput settles queries ()", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects an in-flight query when the server answers with BadInput", async () => {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    const openPromise = OnlineSocket.open(
      "http://127.0.0.1:8080",
      3,
      "seat-tok",
      () => {},
      {
        webSocket: (url) => {
          const ws = new FakeWebSocket(url);
          sockets.push(ws);
          return ws as unknown as WebSocket;
        },
      },
    );
    sockets[0].emitOpen();
    const client = await openPromise;
    const pending = client.query({ q: "TurnState" });
    sockets[0].emitMessage({ t: "BadInput", message: "unknown variant `City`, expected one of ..." });
    await expect(pending).rejects.toThrow(/unknown variant `City`/);
  });
});

describe("OnlineSocket query while not open ()", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("settles a query with null instead of hanging when the socket dropped and is reconnecting", async () => {
    vi.useFakeTimers();
    const sockets: FakeWebSocket[] = [];
    const openPromise = OnlineSocket.open(
      "http://127.0.0.1:8080",
      3,
      "seat-tok",
      () => {},
      {
        queryTimeoutMs: 5_000,
        webSocket: (url) => {
          const ws = new FakeWebSocket(url);
          sockets.push(ws);
          return ws as unknown as WebSocket;
        },
      },
    );
    sockets[0].emitOpen();
    const client = await openPromise;

    // An unexpected drop leaves the socket reconnecting; a query sent now must settle with `null`
    // instead of hanging forever on a send that goes nowhere ().
    sockets[0].emitDrop();
    const pending = client.query({ q: "TurnState" });
    const settled = vi.fn();
    pending.then(settled, settled);
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(pending).resolves.toBeNull();
    expect(settled).toHaveBeenCalledTimes(1);
    // Nothing was written to the dead socket, and no timeout timer was scheduled for it.
    expect(sockets[0].sent).toHaveLength(0);
  });
});
