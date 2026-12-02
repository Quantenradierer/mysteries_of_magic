// Main thread: never calls WASM directly; talks to the core Worker (architecture §1).
import type { SpikeResult } from "./core.worker";

const out = document.getElementById("out")!;
const status = document.getElementById("status")!;
const worker = new Worker(new URL("./core.worker.ts", import.meta.url), { type: "module" });

worker.onmessage = (e: MessageEvent<SpikeResult>) => {
  if ("error" in e.data) {
    out.textContent = `error: ${e.data.error}`;
    status.textContent = "error";
    return;
  }
  out.textContent = e.data.lines.join("\n");
  status.textContent = e.data.match ? "match" : "mismatch";
};
worker.postMessage({ op: "golden" });
