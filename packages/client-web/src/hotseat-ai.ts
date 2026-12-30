// The AI seats of a hotseat game, played by the AI Worker pool (T-808a, design). The AI WASM and its
// Workers load lazily here, at the first AI hotseat game, so the page's start does no AI work.
import type { CoreClient } from "client-sdk";
import { AiPool, setupBytes, type AiWorker, type PoolOptions } from "./ai-pool";
import type { AiTurns } from "./hotseat";

export interface HotseatAiOptions {
  width: number;
  height: number;
  /** Starts the Workers for this many AI seats; the page passes `startAiWorkers`, tests pass in-process ones. */
  workers: (seats: number) => Promise<AiWorker[]>;
  pool?: Partial<PoolOptions>;
  /** Core content for the AI's ruleset and profile; absent: the test-plane setup. */
  content?: { rows: unknown[]; schema?: number; profileId: string };
}

/** Builds and starts the pool for `seats` over the hotseat game in `core`. */
export async function hotseatAiPool(core: CoreClient, seats: number[], opts: HotseatAiOptions): Promise<AiTurns> {
  const workers = await opts.workers(seats.length);
  const pool = new AiPool(
    workers,
    { submit: (seat, cmd) => core.hotseatSubmit(seat, cmd as never), turnReady: (seat) => core.hotseatTurnReady(seat) },
    seats,
    { workPerTurn: 1000, ...opts.pool },
  );
  try {
    await pool.start(async (seat) => {
      const view = await core.hotseatSeatView(seat);
      return setupBytes({ seat, width: opts.width, height: opts.height, fogSlots: Math.max(seats.length, ...seats.map((s) => s + 1)) + 1, seed: String(seat + 1), view: view!, content: opts.content });
    });
  } catch (err) {
    pool.terminate();
    throw err;
  }
  return pool;
}
