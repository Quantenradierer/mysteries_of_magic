// A local game of AI seats played by the Worker pool (T-118a, T-118a1): the page's hook for
// e2e/ai-workers.spec.ts. The game is a hotseat game in the core Worker; the AI seats plan in the AI
// Workers. The report holds the turn reports, the hashes and how long the page's own timer was held up.
import { builders, localHuman, type ControllerKind, type CoreClient } from "client-sdk";
import { AiPool, makeWorkers, setupBytes, WorkerAi, type TurnReport } from "./ai-pool";
import tokens from "./ai-tokens.json";
import { loadInlineAi, startAiWorkers } from "./ai-workers";

export interface AiDemoOptions {
  seats: number;
  width: number;
  height: number;
  turns: number;
  /** Workers to start; default one per seat, at most `hardwareConcurrency - 1`. */
  workers?: number;
  /** Wall-clock budget per AI turn in ms. */
  budgetMs?: number;
}

export interface AiDemoReport {
  turns: TurnReport[];
  workers: number;
  /** The longest gap between two ticks of a 10 ms timer on the page while the AIs planned, in ms. */
  maxGapMs: number;
}

export async function runAiDemo(core: CoreClient, opts: AiDemoOptions): Promise<AiDemoReport> {
  const seats = Array.from({ length: opts.seats }, (_, i) => i);
  const controllers: [number, ControllerKind][] = seats.map((s) => [s, tokens.hostSeat as ControllerKind]);
  await core.hotseatInit({ seed: "7", width: opts.width, height: opts.height, debug: true, controllers });
  for (const seat of seats) {
    await core.hotseatSubmit(seat, builders.SetSeat({ seat, controller: localHuman }));
    await core.hotseatSubmit(seat, builders.CreateWizard({ seat }));
  }
  const workers =
    opts.workers === undefined
      ? await startAiWorkers(opts.seats)
      : makeWorkers(Math.max(1, opts.workers), () => new WorkerAi(new Worker(new URL("./ai.worker.ts", import.meta.url), { type: "module" })));
  const list = workers.length > 0 ? workers : [await loadInlineAi()];
  const pool = new AiPool(
    list,
    { submit: (seat, cmd) => core.hotseatSubmit(seat, cmd as never), turnReady: (seat) => core.hotseatTurnReady(seat) },
    seats,
    { workPerTurn: 1000, budgetMs: opts.budgetMs },
  );
  await pool.start(async (seat) => {
    const view = await core.hotseatSeatView(seat);
    return setupBytes({ seat, width: opts.width, height: opts.height, fogSlots: opts.seats, seed: String(seat + 1), view: view! });
  });
  // The page's own timer: a long gap would mean the main thread planned or waited on a blocking call.
  let last = performance.now();
  let maxGapMs = 0;
  const tick = setInterval(() => {
    const now = performance.now();
    maxGapMs = Math.max(maxGapMs, now - last);
    last = now;
  }, 10);
  const turns: TurnReport[] = [];
  try {
    for (let i = 0; i < opts.turns; i++) turns.push(await pool.playTurn());
  } finally {
    clearInterval(tick);
    pool.terminate();
  }
  return { turns, workers: list.length, maxGapMs };
}

