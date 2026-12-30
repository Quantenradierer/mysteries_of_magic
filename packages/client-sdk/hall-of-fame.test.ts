// Vitest: the Hall of Fame (T-115a, WIN-06, AT-WIN-05) in the MAGIC.SET record.
import { describe, expect, it } from "vitest";
import { addHallEntry, hallStore, HALL_SIZE, normalizeHall, type HallEntry } from "./hall-of-fame";
import { defaultSettings, settingsStore, type RecordBackend } from "./settings";

function memory(): RecordBackend & { map: Map<string, unknown> } {
  const map = new Map<string, unknown>();
  return { map, get: async (k) => map.get(k), put: async (k, v) => void map.set(k, structuredClone(v)) };
}

const game = (n: number, score: number): HallEntry => ({ name: `Wizard ${n}`, race: "Human", score, percent: Math.round((score * 100) / 8000) });

describe("hall of fame", () => {
  it("AT-WIN-05: after 11 finished games the 10 best are listed, best first", async () => {
    const scores = [300, 4200, 1500, 800, 6100, 250, 3900, 2600, 7000, 150, 5000];
    const store = hallStore(memory());
    for (const [i, score] of scores.entries()) await store.add(game(i, score));
    const listed = await store.load();
    expect(listed).toHaveLength(HALL_SIZE);
    expect(listed.map((e) => e.score)).toEqual([7000, 6100, 5000, 4200, 3900, 2600, 1500, 800, 300, 250]);
    expect(listed[0]).toEqual({ name: "Wizard 8", race: "Human", score: 7000, percent: 88 });
  });

  it("a tie keeps the older entry above the newer one", () => {
    const list = addHallEntry([game(1, 500)], game(2, 500));
    expect(list.map((e) => e.name)).toEqual(["Wizard 1", "Wizard 2"]);
  });

  it("keeps the MAGIC.SET settings beside the entries", async () => {
    const backend = memory();
    const settings = settingsStore(backend);
    await settings.save(defaultSettings());
    await hallStore(backend).add(game(1, 900));
    const s = defaultSettings();
    s.newGame.opponents = 1;
    await settings.save(s);
    expect((await hallStore(backend).load()).map((e) => e.score)).toEqual([900]);
    expect((await settings.load()).newGame.opponents).toBe(1);
  });

  it("drops stored entries of the wrong shape", () => {
    const raw = [game(1, 100), { name: "x", race: 3, score: 9, percent: 1 }, null, { name: "y", race: "z", score: NaN, percent: 0 }];
    expect(normalizeHall(raw).map((e) => e.name)).toEqual(["Wizard 1"]);
    expect(normalizeHall("nope")).toEqual([]);
  });
});
