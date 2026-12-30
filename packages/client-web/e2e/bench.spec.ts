import { test, expect } from "./fixtures";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import baseline from "./bench-baseline.json" with { type: "json" };

// Browser benchmarks for the WASM round trip (T-116a, architecture §14, NFR-04). Each target is one
// CoreClient call in the real core Worker, timed inside the page: the command in and the patch
// reply out (apply), the seat view build, and one explain. They run on the replayed game that
// main.ts leaves in the core (`window.mystBench`), on Chromium only.
//
// Two gates per target, as design does natively:
//   1. the §14 budget where the table has a row (apply 2 ms, explain 1 ms, Core);
//   2. the median must stay within 110% of e2e/bench-baseline.json, plus a noise floor, because
//      Chromium clamps timers to 0.1 ms and a Worker round trip jitters on a shared runner.
// The view build has no §14 row, so it is under the baseline gate only.
//
// Load: the bench runs in its own Playwright project (chromium-bench), alone and after every other
// browser project (playwright.config.ts), so the heavy two-browser specs never share the machine
// with it. As a second guard against a busy machine, it times ROUNDS rounds and gates the best
// (lowest) median per target: a real regression is slow in every round, load is usually not. Each
// round is still a median of SAMPLES calls, so one lucky call cannot pass the gate.
//
// Record a new baseline on the reference machine with MYSTERIES_BENCH_RECORD=1 (and say why in the commit).

const WARMUP = 20;
const SAMPLES = 200;
const ROUNDS = 3;
const REGRESSION = 1.1;
const NOISE_FLOOR_MS = 0.2;
const BUDGET_MS = { apply: 2, explain: 1 } as const;

type Target = "apply" | "explain" | "view";
type Timings = Record<Target, number[]>[];

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

test("WASM round trip stays within the §14 budgets and the stored baseline", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium-bench", "browser benches run alone in the chromium-bench project");
  test.setTimeout(240_000);

  await page.goto("/?dev=replays");
  // Wait for the page's own games to load: the replays, then the map's demo game, which the page
  // starts last. Then start a debug game of our own from the recorded session log, so the debug
  // command is allowed and no other game replaces it during the run.
  await expect(page.locator("#online-status")).toHaveText("match", { timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 30_000 });

  const timings: Timings = await page.evaluate(
    async ({ warmup, samples, rounds, setup, log }) => {
      const core = (window as unknown as { mystBench: { core: any } }).mystBench.core;
      await core.init({ seed: setup.seed, width: setup.width, height: setup.height, debug: setup.debug, controllers: setup.controllers });
      for (const step of log) {
        const reply = await core.submit(step.seat, step.cmd);
        if (reply.t !== "Ok") throw new Error(`replay step rejected: ${JSON.stringify(reply)}`);
      }
      const run = async (count: number, op: (i: number) => Promise<{ t: string }>): Promise<number[]> => {
        const out: number[] = [];
        for (let i = 0; i < warmup + count; i++) {
          const t0 = performance.now();
          const reply = await op(i);
          const t1 = performance.now();
          // A rejected call times nothing useful: fail the run loudly instead.
          if (reply.t !== "Ok") throw new Error(`bench call rejected: ${JSON.stringify(reply)}`);
          if (i >= warmup) out.push(t1 - t0);
        }
        return out;
      };
      // Gold alternates so every set changes the wizard and produces a patch. Debug ops run only
      // in debug games; this one is (wizard 1 is the first one the log creates).
      const out = [];
      for (let r = 0; r < rounds; r++) {
        const apply = await run(samples, (i) =>
          core.submit(0, { t: "Debug", op: { op: "SetWizardGold", wizard: 1, gold: String((i % 2) + 1) } }),
        );
        const explain = await run(samples, () => core.explain(0, { stat: 1, subject: { kind: "World" } }));
        const view = await run(samples, () => core.seatView(0).then(() => ({ t: "Ok" })));
        out.push({ apply, explain, view });
      }
      return out;
    },
    { warmup: WARMUP, samples: SAMPLES, rounds: ROUNDS, setup: session, log: session.log },
  );

  const targets: Target[] = ["apply", "explain", "view"];
  const roundMedians = (t: Target): number[] => timings.map((round) => median(round[t]));
  const medians = Object.fromEntries(targets.map((t) => [t, Math.min(...roundMedians(t))])) as Record<Target, number>;

  if (process.env.MYSTERIES_BENCH_RECORD) {
    const out = {
      note: "Median ms per call, Chromium, WASM core Worker round trip. Recorded by MYSTERIES_BENCH_RECORD=1.",
      ...Object.fromEntries(targets.map((t) => [t, Math.round(medians[t] * 1000) / 1000])),
    };
    writeFileSync(fileURLToPath(new URL("./bench-baseline.json", import.meta.url)), `${JSON.stringify(out, null, 2)}\n`);
    console.log(`bench baseline recorded: ${JSON.stringify(out)}`);
    return;
  }

  const report: string[] = [];
  for (const t of targets) {
    const base = (baseline as Record<Target, number>)[t];
    const limit = base * REGRESSION + NOISE_FLOOR_MS;
    const budget = t in BUDGET_MS ? BUDGET_MS[t as keyof typeof BUDGET_MS] : undefined;
    report.push(
      `${t}: best median ${medians[t].toFixed(3)} ms (rounds ${roundMedians(t).map((m) => m.toFixed(3)).join("/")}), baseline ${base.toFixed(3)} ms, gate ${limit.toFixed(3)} ms` +
        (budget === undefined ? "" : `, §14 budget ${budget} ms`),
    );
    expect(medians[t], `${t} regressed against the baseline`).toBeLessThanOrEqual(limit);
    if (budget !== undefined) expect(medians[t], `${t} over its §14 budget`).toBeLessThanOrEqual(budget);
  }
  console.log(report.join("\n"));
});
