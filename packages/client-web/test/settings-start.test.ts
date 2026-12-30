// T-500 (SYS-02, AT-SYS-03): the start path. A stored toggle reaches the core as SetOption after Start,
// and the stored last new-game options seed the screen and come back from a start.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it } from "vitest";
import { defaultSettings, type Command, type CoreClient, type Settings } from "client-sdk";
import { defaultOptions, type NewGameLists } from "ui";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { applyRules, rulesFromSettings, seedFromSettings, sendRuleOptions, storedFromOptions, withSettings } from "../src/settings-start";
import { closeCores, nodeCore } from "./node-core";

afterAll(closeCores);

const dir = join(import.meta.dirname, "../../../data/core-content");
const files: ContentRow[] = readdirSync(join(dir, "content"))
  .filter((n) => n.endsWith(".json"))
  .sort()
  .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
const lists: NewGameLists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
const options = { difficulty: lists.difficulties[2]!.id, wizards: 3, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

/** A core started with `options`, with the settings' rule toggles sent; returns the sent commands and the hash. */
async function started(settings: Settings, sent: Command[]): Promise<string> {
  const core = nodeCore();
  await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
  const recording = {
    seatSummary: (seat: number) => core.seatSummary(seat),
    submit: (seat: number, cmd: Command) => {
      sent.push(cmd);
      return core.submit(seat, cmd);
    },
  } as Pick<CoreClient, "seatSummary" | "submit">;
  await sendRuleOptions(recording, settings, 0);
  return core.hash();
}

it("a stored raze_city = false reaches the core as SetOption after Start", async () => {
  const settings = defaultSettings();
  settings.toggles.raze_city = false;
  const sent: Command[] = [];
  const off = await started(settings, sent);
  const setOption = sent.find((c) => c.t === "SetOption");
  expect(setOption).toEqual({ t: "SetOption", wizard: expect.any(Number), option: "core:option/raze-city", value: { Bool: false } });
  // The core took it: the same start with the toggle on has another hash.
  const on = await started(defaultSettings(), []);
  expect(off).not.toBe(on);
});

it("the stored last options seed the new-game screen, and a start saves them back", () => {
  const stored = defaultSettings().newGame;
  const seeded = seedFromSettings(stored, lists);
  expect(seeded).toEqual({
    difficulty: "core:difficulty/normal",
    wizards: 5,
    land: "ui/new-game/land/medium",
    magic: "ui/new-game/magic/normal",
  });
  const chosen = { ...defaultOptions(lists), ...seeded, wizards: 3 };
  expect(storedFromOptions(chosen, stored)).toEqual({ intro: true, difficulty: "core:difficulty/normal", opponents: 2, magic: "normal", land: "medium" });
});

/** The hash of a core started with `settings`' start request. */
async function startedHash(settings: Settings): Promise<{ hash: string; request: ReturnType<typeof startRequest> }> {
  const core = nodeCore();
  const request = withSettings(startRequest(options, "11", files, [], undefined, "", {}, 1), settings);
  await core.startGame(request);
  return { hash: await core.hash(), request };
}

it("random_events on leaves the start request alone, and off sends random_events = false (T-854)", async () => {
  const on = defaultSettings();
  const off = defaultSettings();
  off.toggles.random_events = false;
  const a = await startedHash(on);
  const b = await startedHash(off);
  expect(a.request.random_events).toBeUndefined();
  expect(b.request.random_events).toBe(false);
  // The core records the option, so the two games differ from the first state.
  expect(b.hash).not.toBe(a.hash);
});

it("UX-22: the rules chosen for the game override the stored toggles, and default to them", () => {
  const stored = defaultSettings();
  stored.toggles.raze_city = false;
  expect(rulesFromSettings(stored)).toEqual({ raze: false, randomEvents: true, strategic: false, fogOfWar: true });
  const chosen = applyRules(stored, { rules: { raze: true, randomEvents: false, strategic: true, fogOfWar: false } });
  expect(chosen.toggles).toMatchObject({ raze_city: true, random_events: false, strategic_combat_only: true, fog_of_war: false });
  expect((withSettings({}, chosen) as { random_events?: boolean; fog_of_war?: boolean }).random_events).toBe(false);
  expect((withSettings({}, chosen) as { fog_of_war?: boolean }).fog_of_war).toBe(false);
  expect(applyRules(stored, {}).toggles.raze_city).toBe(false);
});
