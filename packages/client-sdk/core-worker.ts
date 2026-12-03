// Bootstrap for the core Worker: answers CoreClient requests with one WASM GameHandle. Requests
// are handled in arrival order; the module loads once, on the first `init` (architecture §1).
import type { CoreRequest, CoreResponse } from "./protocol";

/** The part of a `GameHandle` (wasm-bindgen) that the Worker uses. */
export interface CoreGame {
  submit(seat: number, cmd: Uint8Array): Uint8Array;
  seat_view(seat: number): Uint8Array;
  hash(): string;
}

/** The wasm-bindgen module, as `init()` leaves it. */
export interface CoreModule {
  GameHandle: new (seed: string, width: number, height: number, debug: boolean, controllers: Uint8Array) => CoreGame;
}

interface Port {
  onmessage: ((e: MessageEvent<CoreRequest>) => void) | null;
  postMessage(message: CoreResponse, transfer: Transferable[]): void;
}

export function serveCore(load: () => Promise<CoreModule>, port: Port = self as unknown as Port): void {
  let module: Promise<CoreModule> | undefined;
  let game: CoreGame | undefined;
  let queue: Promise<void> = Promise.resolve();

  const current = (): CoreGame => {
    if (!game) throw new Error("core is not initialised");
    return game;
  };

  const run = async (req: CoreRequest): Promise<CoreResponse> => {
    switch (req.op) {
      case "init": {
        module ??= load();
        const { GameHandle } = await module;
        game = new GameHandle(req.seed, req.width, req.height, req.debug, req.controllers);
        return { id: req.id, ok: true, value: null };
      }
      case "submit":
        return { id: req.id, ok: true, value: current().submit(req.seat, req.cmd) };
      case "seatView":
        return { id: req.id, ok: true, value: current().seat_view(req.seat) };
      case "hash":
        return { id: req.id, ok: true, value: current().hash() };
    }
  };

  port.onmessage = (e) => {
    const req = e.data;
    queue = queue.then(async () => {
      let res: CoreResponse;
      try {
        res = await run(req);
      } catch (err) {
        res = { id: req.id, ok: false, error: String(err) };
      }
      const transfer = res.ok && res.value instanceof Uint8Array ? [res.value.buffer as ArrayBuffer] : [];
      port.postMessage(res, transfer);
    });
  };
}
