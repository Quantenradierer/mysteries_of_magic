// CoreClient over the shipped game module in Node, converted from the Playwright test
// "explain through CoreClient" in spike.spec.ts (T-028a, design): the same replay main.ts runs,
// then the same two queries.
import { afterAll, expect, it } from "vitest";
import type { Command, CoreSetup } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

it("explain through CoreClient answers the debug stat and refuses an unknown one", async () => {
  const core = nodeCore();
  await core.init({
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  });
  for (const step of session.log) expect((await core.submit(step.seat, step.cmd as Command)).t).toBe("Ok");
  expect(await core.hash()).toBe(session.hash);

  // The debug stat in the replayed debug game is 5 (base 7, clamped to 0..5).
  const explained = await core.explain(0, { stat: 1, subject: { kind: "World" } });
  const refused = await core.explain(0, { stat: 99, subject: { kind: "World" } });
  expect(explained.t).toBe("Ok");
  if (explained.t !== "Ok") return;
  expect(explained.explanation.value).toBe(5000);
  expect(explained.explanation.scale).toBe(3);
  expect(explained.explanation.steps.length).toBeGreaterThanOrEqual(2);
  expect(refused.t).toBe("Rejected");
});
