// T-828a: Hotseat live game controller over the unified Playing HUD (`mountDemo`), per-seat
// fog-filtered views, AI pool turn execution, and themed handover overlay.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { builders, type SessionReply } from "client-sdk";
import { mountDemo } from "../src/demo";
import { HotseatSlot } from "../src/hotseat-start";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import type { SessionController } from "../src/session-controller";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";

afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = {
  difficulty: lists.difficulties[2]!.id,
  wizards: 3,
  land: lists.lands[1]!.id,
  magic: lists.magics[1]!.id,
  width: 60,
  height: 40,
};

let slot: HotseatSlot | undefined;
let disposeDemo: (() => void) | undefined;
afterEach(() => {
  disposeDemo?.();
  disposeDemo = undefined;
  slot?.end();
  slot = undefined;
});

it("drives the unified Playing HUD per seat across handover and runs intervening AI turns (T-828a)", async () => {
  document.body.innerHTML = `
    <div class="playing-shell">
      <div id="screen"></div>
      <div id="map"></div>
      <p id="map-hint"></p>
      <div id="battle-field"></div>
      <div id="battle-panel"></div>
      <div id="handover"></div>
      <div id="city"></div>
      <div id="help"></div>
      <div id="unit-window"></div>
      <div id="dialogs"></div>
      <div id="cities"></div>
    </div>
  `;
  const core = nodeCore();
  const demo = mountDemo(
    core,
    { seed: "11", width: 60, height: 40, debug: false, controllers: [[0, "local"], [1, "local"], [2, "local"]] },
    {
      map: document.getElementById("map")!,
      battleField: document.getElementById("battle-field")!,
      battlePanel: document.getElementById("battle-panel")!,
      screen: document.getElementById("screen")!,
      city: document.getElementById("city")!,
      help: document.getElementById("help")!,
      unitWindow: document.getElementById("unit-window")!,
      dialogs: document.getElementById("dialogs")!,
      cities: document.getElementById("cities")!,
    },
    document.getElementById("map-hint")!,
    nodeSurfaces,
  );
  disposeDemo = () => demo.dispose();

  const playTurn = vi.fn(async () => {
    await core.hotseatTurnReady(2);
    return { timedOut: false, hash: "ai" };
  });

  slot = new HotseatSlot();
  let unifiedStarted = false;
  const controller: SessionController = {
    seats: () => [slot?.current?.seat ?? 0],
    seatLabel: (seat) => ["Aldric", "Pyreus", "AI"][seat],
    endTurn: async () => {
      const session = slot!.current!;
      const reply = await session.endTurn(session.seat!);
      if (reply.t !== "Ok") return reply as unknown as SessionReply;
      return {
        t: reply.t,
        seq: reply.batches[0]?.seq ?? "0",
        events: reply.batches.flatMap((b) => b.events),
        patch: { ops: [] },
        hash: reply.batches[0]?.hash ?? "0",
      } as unknown as SessionReply;
    },
  };

  const session = await slot.start(
    core,
    {
      seed: "11",
      width: 60,
      height: 40,
      wizards: 3,
      auto: [2],
      core: startRequest(options, "11", files, [], undefined, "", {}, 1),
    },
    {
      handover: document.getElementById("handover")!,
      map: document.getElementById("map")!,
      screen: document.getElementById("screen")!,
      names: ["Aldric", "Pyreus", "AI"],
      colours: ["#3a6fd8", "#c23b3b", "#2f8f4e"],
      ai: async () => ({ playTurn, terminate: vi.fn() }),
      onSeat: async (seat) => {
        if (seat === null) return;
        if (!unifiedStarted) {
          unifiedStarted = true;
          await core.setHotseatActive(true);
          await demo.startHotseat(controller, seat);
        } else {
          await demo.switchSeat(seat);
        }
      },
    },
  );

  // Seat 0 active on the unified Playing HUD: owns cities and units of its own.
  const seat0Cities = [...demo.handle()!.owns().cities];
  expect(seat0Cities.length).toBeGreaterThan(0);
  expect(document.getElementById("screen")!.hidden).toBe(false);
  expect(document.getElementById("map")!.hidden).toBe(false);
  expect(document.getElementById("screen")!.textContent).toContain("Turn 1");
  // UX-29: the sidebar names the wizard, not "Seat 1".
  expect(document.getElementById("screen")!.textContent).toContain("Aldric");
  expect(document.getElementById("screen")!.textContent).not.toContain("Seat 1");

  // Each seat hears its own news (UX-09): seat 0 has one line of its own before it hands over.
  const mine = demo.log;
  mine.noteSpells([]);
  mine.noteSpells(["core:spell/web"]);

  // Seat 0 ends turn via controller -> hides #screen and #map, shows styled handover for Seat 1 ("Pyreus").
  await demo.handle()!.command(builders.EndTurn());
  expect(session.seat).toBeNull();
  expect(playTurn).toHaveBeenCalledTimes(2);
  expect(document.getElementById("map")!.hidden).toBe(true);
  expect(document.getElementById("screen")!.hidden).toBe(true);
  await vi.waitFor(() => {
    const handoverHtml = document.getElementById("handover")!.innerHTML;
    expect(handoverHtml).toContain("handover-veil");
    expect(handoverHtml).toContain("handover-crest");
    expect(handoverHtml).toContain("Pass controls to Pyreus");
  });

  // Confirming handover swaps the live Playing HUD to Seat 1's disjoint cities and units.
  await session.continue();
  expect(session.seat).toBe(1);
  expect(document.getElementById("map")!.hidden).toBe(false);
  expect(document.getElementById("screen")!.hidden).toBe(false);
  const seat1Cities = [...demo.handle()!.owns().cities];
  expect(seat1Cities.length).toBeGreaterThan(0);
  expect(seat1Cities).not.toEqual(seat0Cities);
  expect(demo.log).not.toBe(mine);
  expect(demo.log.all().map((e) => e.key)).not.toContain("ui/report/new-spell");

  // Seat 1 ends turn -> AI seat 2 plays -> returning to Seat 0 shows Turn 2.
  await demo.handle()!.command(builders.EndTurn());
  await session.continue();
  expect(session.seat).toBe(0);
  await vi.waitFor(() => expect(document.getElementById("screen")!.textContent).toContain("Turn 2"));
  expect(demo.log).toBe(mine);
  expect(demo.log.current()).toBe(2);
  expect(demo.log.all().map((e) => e.key)).toContain("ui/report/new-spell");
  await core.setHotseatActive(false);
});
