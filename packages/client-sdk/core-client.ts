// CoreClient: the main thread's only way to the core. Each call is one postMessage round trip with
// one coarse crossing: a command in, a reply out, a seat view, or the hash (architecture §1, §11).
import { decode, encode } from "@msgpack/msgpack";
import type { Command } from "./generated/Command";
import type { ControllerKind } from "./generated/ControllerKind";
import type { SeatViewWire } from "./generated/SeatView";
import type { SessionReply } from "./generated/SessionReply";
import type { CoreBody, CoreRequest, CoreResponse } from "./protocol";

export interface CoreSetup {
  /** A u64 as a decimal string: JS numbers cannot hold every seed. */
  seed: string;
  width: number;
  height: number;
  debug: boolean;
  /** `[seat, kind]` pairs for the host's controllers. */
  controllers: [number, ControllerKind][];
}

// 64-bit integers in replies (seq, hash) decode as BigInt, as the boundary types declare.
const decodeReply = <T>(bytes: Uint8Array): T => decode(bytes, { useBigInt64: true }) as T;

export class CoreClient {
  private next = 1;
  private readonly pending = new Map<number, (res: CoreResponse) => void>();

  constructor(private readonly worker: Worker) {
    worker.addEventListener("message", (e: MessageEvent<CoreResponse>) => {
      const settle = this.pending.get(e.data.id);
      this.pending.delete(e.data.id);
      settle?.(e.data);
    });
  }

  init(setup: CoreSetup): Promise<void> {
    const controllers = new Uint8Array(encode(setup.controllers));
    return this.call({ op: "init", seed: setup.seed, width: setup.width, height: setup.height, debug: setup.debug, controllers }).then(() => undefined);
  }

  /** The seat is the caller's; the host checks it. */
  submit(seat: number, cmd: Command): Promise<SessionReply> {
    return this.call({ op: "submit", seat, cmd: new Uint8Array(encode(cmd)) }).then((b) => decodeReply<SessionReply>(b as Uint8Array));
  }

  seatView(seat: number): Promise<SeatViewWire> {
    return this.call({ op: "seatView", seat }).then((b) => decodeReply<SeatViewWire>(b as Uint8Array));
  }

  hash(): Promise<string> {
    return this.call({ op: "hash" }).then((s) => s as string);
  }

  private call(body: CoreBody): Promise<Uint8Array | string | null> {
    const id = this.next++;
    const req = { ...body, id } as CoreRequest;
    const transfer = Object.values(body)
      .filter((v): v is Uint8Array => v instanceof Uint8Array)
      .map((v) => v.buffer as ArrayBuffer);
    return new Promise((resolve, reject) => {
      this.pending.set(id, (res) => (res.ok ? resolve(res.value) : reject(new Error(res.error))));
      this.worker.postMessage(req, transfer);
    });
  }
}
