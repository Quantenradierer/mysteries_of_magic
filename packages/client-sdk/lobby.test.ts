// Vitest: the lobby HTTP client (T-053a). A fake fetch checks the requests it makes and answers
// the way `lobby.rs` does: JSON bodies, a bearer token, and text bodies for errors.
import { describe, expect, it } from "vitest";
import { LobbyClient, LobbyError, lobbySetup, type OpenGameOptions } from "./lobby";

type Sent = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeServer(reply: (sent: Sent) => { status: number; json?: unknown; text?: string }) {
  const sent: Sent[] = [];
  const fetcher = (async (input: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const record: Sent = {
      url: input,
      method: init?.method ?? "GET",
      headers,
      body: init?.body === undefined ? undefined : JSON.parse(init.body as string),
    };
    sent.push(record);
    const answer = reply(record);
    const ok = answer.status >= 200 && answer.status < 300;
    return {
      ok,
      status: answer.status,
      json: async () => answer.json,
      text: async () => answer.text ?? "",
    } as Response;
  }) as typeof fetch;
  return { sent, fetcher };
}

const options: OpenGameOptions = {
  width: 40,
  height: 30,
  seed: 9,
  seats: ["human", "human", "ai"],
  turn: { simultaneous: { timer_secs: 60 } },
  battle_policy: "pause_involved",
  strategic_combat_only: false,
};

describe("lobby client", () => {
  it("creates an account with its display name and returns the token", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 201, json: { id: 1, name: "Ann", token: "t1" } }));
    const client = new LobbyClient("http://127.0.0.1:3000/", fetcher);
    const account = await client.createAccount("Ann", "correct horse");
    expect(account.token).toBe("t1");
    expect(sent[0]).toMatchObject({ url: "http://127.0.0.1:3000/accounts", method: "POST", body: { name: "Ann", password: "correct horse" } });
  });

  it("signs in with the name and password", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 200, json: { id: 1, name: "Ann", token: "t2" } }));
    const account = await new LobbyClient("http://h", fetcher).login("Ann", "correct horse");
    expect(account.token).toBe("t2");
    expect(sent[0]).toMatchObject({ url: "http://h/accounts/login", method: "POST", body: { name: "Ann", password: "correct horse" } });
  });

  it("opens a game with the setup, the seats and the options, and presents the token", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 201, json: { game: 5 } }));
    const client = new LobbyClient("http://h", fetcher);
    expect(await client.openGame("tok", options)).toBe(5);
    const req = sent[0];
    expect(req.url).toBe("http://h/lobby/games");
    expect(req.headers.Authorization).toBe("Bearer tok");
    expect(req.body).toMatchObject({
      seats: ["human", "human", "ai"],
      turn: { simultaneous: { timer_secs: 60 } },
      battle_policy: "pause_involved",
      strategic_combat_only: false,
      setup: { width: 40, height: 30, seed: 9, new_game: { seats: 3, map_params: { landPct: 30 } } },
    });
  });

  it("claims a seat and returns the seat token", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 200, json: { seat: 1, token: "seat-tok" } }));
    const client = new LobbyClient("http://h", fetcher);
    expect(await client.claimSeat("acc", 5, 1)).toEqual({ seat: 1, token: "seat-tok" });
    expect(sent[0]).toMatchObject({ url: "http://h/lobby/games/5/seats/1/claim", method: "POST" });
    expect(sent[0].headers.Authorization).toBe("Bearer acc");
  });

  it("lists open games with no token", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 200, json: [] }));
    expect(await new LobbyClient("http://h", fetcher).listGames()).toEqual([]);
    expect(sent[0].method).toBe("GET");
    expect(sent[0].headers.Authorization).toBeUndefined();
  });

  it("throws a LobbyError with the status and the server's message", async () => {
    const { fetcher } = fakeServer(() => ({ status: 409, text: "seat is taken" }));
    const client = new LobbyClient("http://h", fetcher);
    const error = await client.claimSeat("acc", 5, 0).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LobbyError);
    expect(error).toMatchObject({ status: 409, message: "seat is taken" });
  });

  it("builds the Core setup by default: land share, no test content IDs, one seat per wizard", () => {
    const setup = lobbySetup({ width: 60, height: 40, seed: 7, seats: ["human", "ai", "ai"] });
    expect(setup.new_game.seats).toBe(3);
    expect(setup.new_game.map_params).toEqual({ landPct: 30 });
    expect(setup.new_game.terrains).toEqual([]);
    expect(setup.new_game.capital.buildings).toEqual([]);
    expect(setup.new_game.capital.units).toEqual([]);
    expect(lobbySetup({ width: 60, height: 40, seed: 7, land_pct: 50 }).new_game.map_params).toEqual({ landPct: 50 });
  });

  it("builds the small test setup for a named non-standard", () => {
    const setup = lobbySetup({ width: 60, height: 40, seed: 7, ruleset: "test-content" });
    expect(setup.new_game.seats).toBe(2);
    expect(setup.new_game.map_params).toEqual({ width: 60, height: 40 });
    expect(setup.new_game.capital.units).toEqual(["test:unit/spearman"]);
  });

  it("unclaims a claimed seat via POST unclaim", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 204 }));
    await expect(new LobbyClient("http://h", fetcher).unclaimSeat("acc", 5, 1)).resolves.toBeUndefined();
    expect(sent[0]).toMatchObject({ url: "http://h/lobby/games/5/seats/1/unclaim", method: "POST" });
    expect(sent[0].headers.Authorization).toBe("Bearer acc");
  });

  it("forwards difficulty, node_power, ruleset, and mods when opening a game", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 201, json: { game: 8 } }));
    await new LobbyClient("http://h", fetcher).openGame("tok", {
      ...options,
      difficulty: 4,
      node_power: 150,
      ruleset: "core-content",
      mods: [{ id: "m1", version: "1.0.0", content_hash: "abc" }],
    });
    expect(sent[0].body).toMatchObject({
      node_power: 150,
      ruleset: "core-content",
      mods: [{ id: "m1", version: "1.0.0", content_hash: "abc" }],
      setup: { new_game: { difficulty: 4 } },
    });
  });

  it("asks for wizards and capitals in a Core game and leaves other rulesets to manual setup", async () => {
    const { sent, fetcher } = fakeServer(() => ({ status: 201, json: { game: 8 } }));
    const client = new LobbyClient("http://h", fetcher);
    await client.openGame("tok", options);
    await client.openGame("tok", { ...options, ruleset: "core-content", wizards: ["aldric", "none"] });
    await client.openGame("tok", { ...options, ruleset: "test-content" });
    await client.openGame("tok", { ...options, auto_setup: false });
    const bodies = sent.map((s) => s.body as { auto_setup: boolean; wizards?: string[] });
    expect(bodies.map((b) => b.auto_setup)).toEqual([true, true, false, false]);
    expect(bodies.map((b) => b.wizards)).toEqual([undefined, ["aldric", "none"], undefined, undefined]);
  });
});
