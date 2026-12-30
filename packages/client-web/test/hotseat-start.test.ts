// T-690, AT-MP-01 from the page: a hotseat game starts through the page's start path
// (`startHotseatGame`, which `main.ts` calls for GameMode.Hotseat) with two local humans. Human 1
// ends the turn: the handover screen shows for human 2 and the map is hidden until human 2 confirms.
import { waitFor } from "@testing-library/dom";
import { afterAll, expect, it } from "vitest";
import { startHotseatGame, validateHotseatCounts } from "../src/hotseat-start";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

it("AT-MP-01: a hotseat game started from the page shows the handover after human 1 ends the turn", async () => {
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  const handover = document.getElementById("handover")!;
  const map = document.getElementById("map")!;
  const session = await startHotseatGame(nodeCore(), { seed: "7", width: 60, height: 40, wizards: 2 }, { handover, map });
  expect(session.seat).toBe(0);
  expect(map.hidden).toBe(false);
  expect(handover.textContent).toBe("");

  const ended = await session.endTurn(0);
  expect(ended.t).toBe("Ok");
  expect(session.seat).toBeNull();
  expect(map.hidden).toBe(true);
  // React renders the handover asynchronously: wait for its screen to appear.
  await waitFor(() => expect(handover.querySelector('[data-handover="true"]')).not.toBeNull());
  expect(handover.querySelector("#handover-continue")?.textContent).toBeTruthy();

  await session.continue();
  expect(session.seat).toBe(1);
  expect(map.hidden).toBe(false);
  await waitFor(() => expect(handover.querySelector('[data-handover="true"]')).toBeNull());
});

it("T-048c1: a seat set to auto in the setup plays itself, so the handover returns to human 1", async () => {
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  const handover = document.getElementById("handover")!;
  const map = document.getElementById("map")!;
  // Seat 1 is auto: human 1 ends the turn, the core answers for seat 1 and the turn closes.
  const session = await startHotseatGame(nodeCore(), { seed: "7", width: 60, height: 40, wizards: 2, auto: [1] }, { handover, map });
  expect(session.seat).toBe(0);

  const ended = await session.endTurn(0);
  expect(ended.t).toBe("Ok");
  await session.continue();
  // Without the auto seat the handover would go to seat 1; with it, the next turn starts for seat 0.
  expect(session.seat).toBe(0);
});

it("T-196b (SET-03): rejects hotseat games with humans + AI above 14 and accepts 14", async () => {
  expect(() => validateHotseatCounts({ wizards: 14, humans: 4, ai: 10, auto: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13] })).not.toThrow();
  expect(() => validateHotseatCounts({ wizards: 15, humans: 4, ai: 11 })).toThrow(/14/);
  expect(() => validateHotseatCounts({ wizards: 15, humans: 10, ai: 5 })).toThrow(/14/);
  expect(() => validateHotseatCounts({ wizards: 14, humans: 10, ai: 5 })).toThrow(/14/);
  document.body.innerHTML = `<div id="handover"></div><div id="map"></div>`;
  const handover = document.getElementById("handover")!;
  const map = document.getElementById("map")!;
  await expect(
    startHotseatGame(nodeCore(), { seed: "7", width: 60, height: 40, wizards: 15, humans: 5, ai: 10 }, { handover, map }),
  ).rejects.toThrow(/14/);
});
