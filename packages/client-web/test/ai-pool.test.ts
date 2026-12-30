// T-118a, T-118a1: the AI pool plays hotseat seats through the page's own CoreClient, with
// the AI module (`pnpm wasm:ai`) in the Workers' place (`InlineAi`, one runner per "Worker"). The
// browser half with real Workers is `e2e/ai-workers.spec.ts`. Skipped when a module is not built.
import { decode } from "@msgpack/msgpack";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { builders, localHuman, type ControllerKind, type CoreClient } from "client-sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiPool, AiSeatRunner, InlineAi, makeWorkers, setupBytes, workerCount, type AiWorker } from "../src/ai-pool";
import { closeCores, nodeCore } from "./node-core";

const aiWasm = join(import.meta.dirname, "../src/wasm-ai/mysteries_wasm_bg.wasm");
const built = existsSync(aiWasm) && existsSync(join(import.meta.dirname, "../src/wasm-session/mysteries_wasm_bg.wasm"));

afterAll(closeCores);

describe("worker sizing (T-118a)", () => {
  it("starts one Worker per seat, at most hardwareConcurrency - 1, at least one", () => {
    expect(workerCount(4, 8)).toBe(4);
    expect(workerCount(14, 8)).toBe(7);
    expect(workerCount(4, 2)).toBe(1);
    expect(workerCount(4, 1)).toBe(1);
    expect(workerCount(4, undefined)).toBe(1);
  });

  it("falls back to fewer Workers when one cannot be made, and to none", () => {
    let made = 0;
    const stub = { terminate() {} } as unknown as AiWorker;
    const two = makeWorkers(4, () => {
      if (made++ >= 2) throw new Error("no more Workers");
      return stub;
    });
    expect(two).toHaveLength(2);
    expect(
      makeWorkers(3, () => {
        throw new Error("no Workers");
      }),
    ).toHaveLength(0);
  });
});

const SEATS = [0, 1, 2, 3];
const controllers: [number, ControllerKind][] = SEATS.map((s) => [s, "local"]);

interface Game {
  core: CoreClient;
  pool: AiPool;
}

/** A 4-seat game with a unit each, its AI seats planned by `workers` in-process "Workers". */
async function game(workers: number, opts: { budgetMs?: number; now?: () => number } = {}): Promise<Game> {
  const core = nodeCore();
  await core.hotseatInit({ seed: "7", width: 60, height: 40, debug: true, controllers });
  for (const seat of SEATS) {
    expect((await core.hotseatSubmit(seat, builders.SetSeat({ seat, controller: localHuman }))).t).toBe("Ok");
    expect((await core.hotseatSubmit(seat, builders.CreateWizard({ seat }))).t).toBe("Ok");
  }
  const { default: init, AiHandle } = await import("../src/wasm-ai/mysteries_wasm.js");
  await init({ module_or_path: readFileSync(aiWasm) });
  const list: AiWorker[] = Array.from({ length: workers }, () => new InlineAi(new AiSeatRunner((setup) => new AiHandle(setup))));
  const pool = new AiPool(
    list,
    { submit: (seat, cmd) => core.hotseatSubmit(seat, cmd as never), turnReady: (seat) => core.hotseatTurnReady(seat) },
    SEATS,
    { workPerTurn: 200, ...opts },
  );
  await pool.start(async (seat) => {
    const view = await core.hotseatSeatView(seat);
    return setupBytes({ seat, width: 60, height: 40, fogSlots: 4, seed: String(seat + 1), view: view! });
  });
  return { core, pool };
}

describe.skipIf(!built)("the AI pool over the AI module", () => {
  beforeAll(() => undefined);

  it("ends a turn for every AI seat, and four Workers give the single Worker's hashes", async () => {
    const run = async (workers: number) => {
      const { pool } = await game(workers);
      const hashes: string[] = [];
      for (let turn = 0; turn < 3; turn++) {
        const report = await pool.playTurn();
        expect(report.timedOut).toBe(false);
        expect(report.workers).toBe(workers);
        hashes.push(report.hash);
      }
      return hashes;
    };
    const one = await run(1);
    expect(one.every((h) => h !== "")).toBe(true);
    expect(await run(4)).toEqual(one);
    expect(await run(2)).toEqual(one);
  });

  it("stops planning at the wall-clock budget and ends the seats' turns (T-118a1)", async () => {
    let t = 0;
    // Every clock read advances 10 ms: the budget of 5 ms is over at the first check.
    const { pool } = await game(2, { budgetMs: 5, now: () => (t += 10) });
    const report = await pool.playTurn();
    expect(report.timedOut).toBe(true);
    expect(report.rounds).toBe(0);
    // The turn still ended: the next one starts.
    const next = await pool.playTurn();
    expect(next.timedOut).toBe(true);
    expect(next.hash).not.toBe("");
  });
});

describe("the AI setup planes (T-851)", () => {
  const view = { entities: [], terrain: [] } as never;
  it("sends both wrapping Core planes when Core content is given", () => {
    const wire = decode(setupBytes({ seat: 2, width: 60, height: 40, fogSlots: 4, seed: "1", view, content: { rows: [], profileId: "p" } })) as { planes: { key: string; wrap_x: boolean }[] };
    expect(wire.planes.map((p) => p.key)).toEqual(["core:plane/solarius", "core:plane/lunarius"]);
    expect(wire.planes.every((p) => p.wrap_x)).toBe(true);
  });
  it("sends one test plane without content", () => {
    const wire = decode(setupBytes({ seat: 0, width: 60, height: 40, fogSlots: 4, seed: "1", view })) as { planes: unknown[] };
    expect(wire.planes).toHaveLength(1);
  });
});
