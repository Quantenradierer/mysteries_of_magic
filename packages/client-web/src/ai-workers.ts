// Starts the AI Workers of the page (T-118a): one per AI seat, at most `hardwareConcurrency - 1`, with
// the fallback to fewer Workers and, with none, to planning on this thread.
import { AiSeatRunner, InlineAi, WorkerAi, makeWorkers, workerCount, type AiWorker } from "./ai-pool";

export async function startAiWorkers(seats: number): Promise<AiWorker[]> {
  const count = workerCount(seats, typeof navigator === "undefined" ? undefined : navigator.hardwareConcurrency);
  const workers = makeWorkers(count, () => new WorkerAi(new Worker(new URL("./ai.worker.ts", import.meta.url), { type: "module" })));
  return workers.length > 0 ? workers : [await loadInlineAi()];
}

/** The inline fallback: the AI module loaded on this thread. */
export async function loadInlineAi(): Promise<AiWorker> {
  const { default: init, AiHandle } = await import("./wasm-ai/mysteries_wasm.js");
  await init();
  return new InlineAi(new AiSeatRunner((setup) => new AiHandle(setup)));
}
