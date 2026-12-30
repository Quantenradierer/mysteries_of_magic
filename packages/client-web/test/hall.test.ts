// Vitest: the Hall of Fame tracker (T-115a). A finished game of the armed human wizard writes one entry;
// a debug game and other wizards' ends write nothing.
import { describe, expect, it } from "vitest";
import type { HallEntry, HallStore, SessionReply } from "client-sdk";
import { english } from "i18n";
import { renderHallList, trackGameEnd } from "../src/hall";

function fakeCore() {
  const listeners: Array<(reply: SessionReply) => void> = [];
  return {
    listeners,
    core: { onReply: (l: (reply: SessionReply) => void) => (listeners.push(l), () => undefined) },
    send: (events: unknown[]) => listeners.forEach((l) => l({ t: "Ok", seq: "1", events, patch: { ops: [] }, hash: "0" } as unknown as SessionReply)),
  };
}

function memoryStore(): HallStore & { entries: HallEntry[] } {
  const store = {
    entries: [] as HallEntry[],
    load: async () => store.entries,
    add: async (e: HallEntry) => (store.entries = [...store.entries, e]),
  };
  return store;
}

const ended = (wizard: number, score: bigint, percent: bigint) => ({ kind: { t: "GameEnded", wizard, victory: true, score, percent }, turn: 3, seq: "9", vis: "Public" });

describe("hall of fame tracker", () => {
  it("writes the human wizard's game end once, with the score rule's figures", async () => {
    const { core, send } = fakeCore();
    const store = memoryStore();
    const recorded: HallEntry[][] = [];
    const tracker = trackGameEnd(core, store, (entries) => recorded.push(entries), () => "2026-12-25T10:00:00Z");
    tracker.arm({ wizard: 4, name: "Aldric", race: "Human", debug: false });
    send([ended(7, 900n, 11n)]); // another wizard: nothing
    send([ended(4, 4300n, 53n)]);
    send([ended(4, 4300n, 53n)]); // the same game again: nothing more
    await new Promise((r) => setTimeout(r, 0));
    expect(store.entries).toEqual([{ name: "Aldric", race: "Human", score: 4300, percent: 53, turns: 3, date: "2026-12-25T10:00:00Z" }]);
    expect(recorded).toHaveLength(1);
  });

  it("never records a debug game", async () => {
    const { core, send } = fakeCore();
    const store = memoryStore();
    trackGameEnd(core, store, () => undefined).arm({ wizard: 1, name: "Debug", race: "", debug: true });
    send([ended(1, 100n, 1n)]);
    await new Promise((r) => setTimeout(r, 0));
    expect(store.entries).toEqual([]);
  });

  it("renders a clean empty state and a 7-column table for populated entries (T-903)", () => {
    const host = document.createElement("section");
    host.innerHTML = `
      <header class="hall-header"><h2 id="hall-title">Hall of Fame</h2></header>
      <p id="hall-empty" class="hall-empty">No wizard has finished a game yet.</p>
      <table id="hall-table" class="hall-table" hidden>
        <thead>
          <tr>
            <th scope="col" class="hall-rank">Rank</th>
            <th scope="col" class="hall-wizard">Wizard</th>
            <th scope="col" class="hall-race">Race</th>
            <th scope="col" class="hall-difficulty">Difficulty</th>
            <th scope="col" class="hall-turns">Turns</th>
            <th scope="col" class="hall-date">Date</th>
            <th scope="col" class="hall-score">Score %</th>
          </tr>
        </thead>
        <tbody id="hall-list"></tbody>
      </table>
      <template id="hall-entry">
        <tr>
          <td class="hall-rank"></td>
          <td class="hall-wizard"></td>
          <td class="hall-race"></td>
          <td class="hall-difficulty"></td>
          <td class="hall-turns"></td>
          <td class="hall-date"></td>
          <td class="hall-score"></td>
        </tr>
      </template>
    `;

    renderHallList(host, []);
    expect(host.querySelector<HTMLElement>("#hall-empty")!.hidden).toBe(false);
    expect(host.querySelector<HTMLTableElement>("#hall-table")!.hidden).toBe(true);
    expect(host.querySelectorAll("#hall-list tr")).toHaveLength(0);

    renderHallList(host, [
      { name: "Aldric", race: "Human", score: 4300, percent: 53, turns: 212, difficulty: 2 },
      { name: "", race: "Elves", score: 1200, percent: 15 },
    ]);
    expect(host.querySelector<HTMLElement>("#hall-empty")!.hidden).toBe(true);
    expect(host.querySelector<HTMLTableElement>("#hall-table")!.hidden).toBe(false);
    const rows = Array.from(host.querySelectorAll("#hall-list tr"));
    expect(rows).toHaveLength(2);
    expect(Array.from(rows[0]!.querySelectorAll("td")).map((td) => td.textContent)).toEqual(["1", "Aldric", "Human", "Normal", "212", "", "53%"]);
    expect(Array.from(rows[1]!.querySelectorAll("td")).map((td) => td.textContent)).toEqual(["2", english.t("ui/hall/unnamed"), "Elves", "", "", "", "15%"]);
  });
});
