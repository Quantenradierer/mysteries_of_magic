// The checker the page uses: a Worker that holds the `wasm-mods` module (T-122a). The main thread
// never calls WASM directly; a request goes over `postMessage` and the JSON report comes back.
import type { ModChecker } from "./mods";

interface Reply {
  id: number;
  json?: string;
  error?: string;
}

/** A checker over a Worker running `mods.worker.ts`. */
export function workerChecker(worker: Pick<Worker, "postMessage" | "addEventListener">): ModChecker {
  let next = 0;
  const waiting = new Map<number, { resolve: (json: string) => void; reject: (e: Error) => void }>();
  worker.addEventListener("message", (event) => {
    const reply = (event as MessageEvent<Reply>).data;
    const pending = waiting.get(reply.id);
    if (!pending) return;
    waiting.delete(reply.id);
    if (reply.json !== undefined) pending.resolve(reply.json);
    else pending.reject(new Error(reply.error ?? ""));
  });
  return (request) =>
    new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, request });
    });
}
