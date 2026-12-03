// Main thread: never calls WASM directly; it talks to the core Worker through CoreClient (architecture §1).
import { CoreClient, type Command, type CoreSetup } from "client-sdk";
import session from "../../../fixtures/save-replay.json";

const out = document.getElementById("out")!;
const status = document.getElementById("status")!;
const worker = new Worker(new URL("./core.worker.ts", import.meta.url), { type: "module" });
const core = new CoreClient(worker);

// Replays the recorded session log and reports the hash after each step.
async function replay(): Promise<{ lines: string[]; match: boolean }> {
  await core.init({
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  });
  const lines: string[] = [];
  for (const [i, step] of session.log.entries()) {
    const reply = await core.submit(step.seat, step.cmd as Command);
    if (reply.t !== "Ok") throw new Error(`step ${i} refused: ${JSON.stringify(reply)}`);
    lines.push(`step #${i}: seat ${step.seat} ok`);
  }
  const hash = await core.hash();
  const view = await core.seatView(0);
  lines.push(`hash: ${hash}`, `seat 0 view: ${view.entities.length} rows, ${view.terrain.length} tiles`);
  return { lines, match: hash === session.hash };
}

replay().then(
  ({ lines, match }) => {
    out.textContent = lines.join("\n");
    status.textContent = match ? "match" : "mismatch";
  },
  (err: unknown) => {
    out.textContent = `error: ${String(err)}`;
    status.textContent = "error";
  },
);
