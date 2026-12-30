// AI Worker (T-118a, design): holds the `AiHandle`s of the AI seats it is given, from the AI WASM
// module (`src/wasm-ai`, `pnpm wasm:ai`). It plans; the game Worker applies. Requests and answers are
// the `AiRequest` and `AiAnswer` of `ai-pool.ts`.
import type { AiAnswer, AiRequest } from "./ai-pool";
import { AiSeatRunner } from "./ai-pool";
import init, { AiHandle } from "./wasm-ai/mysteries_wasm.js";

let runner: AiSeatRunner | undefined;
const ready = init().then(() => {
  runner = new AiSeatRunner((setup) => new AiHandle(setup));
});

self.onmessage = async (e: MessageEvent<AiRequest>) => {
  const req = e.data;
  let answer: AiAnswer;
  try {
    await ready;
    const r = runner!;
    if (req.t === "init") {
      r.init(req.seat, req.setup);
      answer = { id: req.id, ok: true };
    } else if (req.t === "beginTurn") {
      r.beginTurn(req.seat, req.seed, req.work, req.attitudes);
      answer = { id: req.id, ok: true };
    } else {
      answer = { id: req.id, ok: true, results: r.round(req.jobs) };
    }
  } catch (err) {
    answer = { id: req.id, ok: false, error: String(err) };
  }
  (self as unknown as Worker).postMessage(answer);
};
