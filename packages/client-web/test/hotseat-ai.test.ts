// T-808a: a hotseat game with AI seats plays them through the AI pool, not through the core's
// auto seats; the pool is stopped on dispose; the attitudes reach the planner. Skipped without the AI module.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { AiPool, AiSeatRunner, InlineAi, attitudeBytes, type AiHandleLike, type AiWorker } from "../src/ai-pool";
import { hotseatAiPool } from "../src/hotseat-ai";
import { startHotseatGame } from "../src/hotseat-start";
import { closeCores, nodeCore } from "./node-core";

const aiWasm = join(import.meta.dirname, "../src/wasm-ai/mysteries_wasm_bg.wasm");
const built = existsSync(aiWasm) && existsSync(join(import.meta.dirname, "../src/wasm-session/mysteries_wasm_bg.wasm"));
afterAll(closeCores);

const screens = () => {
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  return { handover: document.getElementById("handover")!, map: document.getElementById("map")! };
};

describe.skipIf(!built)("hotseat with AI seats (T-808a)", () => {
  it("plays the AI seat through the pool and never sets it to auto", async () => {
    const core = nodeCore();
    const setAuto = vi.spyOn(core, "hotseatSetAuto");
    const { default: init, AiHandle } = await import("../src/wasm-ai/mysteries_wasm.js");
    await init({ module_or_path: readFileSync(aiWasm) });
    const workers = vi.fn(async (n: number): Promise<AiWorker[]> => Array.from({ length: n }, () => new InlineAi(new AiSeatRunner((s) => new AiHandle(s)))));
    let pool: AiPool | undefined;
    const spy = vi.spyOn(AiPool.prototype, "playTurn");
    const session = await startHotseatGame(core, { seed: "7", width: 60, height: 40, wizards: 2, auto: [1] }, {
      ...screens(),
      ai: async (seats) => {
        const p = await hotseatAiPool(core, seats, { width: 60, height: 40, workers });
        pool = p as AiPool;
        return p;
      },
    });
    expect(workers).toHaveBeenCalledWith(1);
    expect(setAuto).not.toHaveBeenCalled();
    expect(session.seat).toBe(0);
    // Ending the human's turn hands the AI seat to the pool, which ends its turn.
    await session.endTurn(0);
    expect(spy).toHaveBeenCalled();
    const report = (await spy.mock.results.at(-1)!.value) as { timedOut: boolean; hash: string };
    expect(report.timedOut).toBe(false);
    expect(report.hash).not.toBe("");
    session.dispose();
    expect(pool!.isDisposed).toBe(true);
    session.dispose();
    spy.mockRestore();
  });
});

describe("the pool's disposal and attitudes (T-808a)", () => {
  const host = { submit: async () => ({ t: "Ok" }) as never, turnReady: async () => ({ t: "Ok" }) as never };

  it("fails a turn after terminate, and terminate twice is harmless", async () => {
    const pool = new AiPool([new InlineAi(new AiSeatRunner(() => ({}) as AiHandleLike))], host as never, [1], { workPerTurn: 10 });
    pool.terminate();
    pool.terminate();
    expect(pool.isDisposed).toBe(true);
    await expect(pool.playTurn()).rejects.toBeDefined();
  });

  it("hands the synced attitudes to the planner before its turn", async () => {
    const calls: string[] = [];
    const handle: AiHandleLike = {
      syncAttitudes: (b: Uint8Array) => void calls.push(`sync:${b.length}`),
      beginTurn: () => void calls.push("begin"),
    } as never;
    const runner = new AiSeatRunner(() => handle);
    runner.init(1, new Uint8Array());
    const bytes = attitudeBytes([[2, 1]], [[2, -10]]);
    expect(bytes.length).toBeGreaterThan(0);
    runner.beginTurn(1, "5", 10, bytes);
    expect(calls).toEqual([`sync:${bytes.length}`, "begin"]);
  });
});
