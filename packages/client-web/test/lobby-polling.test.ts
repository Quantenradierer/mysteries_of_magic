// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOBBY_URL, type LobbyStore } from "client-sdk";
import { mountLobbyPage, resolveServerUrl } from "../src/lobby";

function memoryStore(): LobbyStore {
  return {
    account: async () => null,
    saveAccount: async () => {},
    seat: async () => null,
    saveSeat: async () => {},
    dropSeat: async () => {},
    serverUrl: async () => "http://127.0.0.1:8080",
    saveServerUrl: async () => {},
  };
}

describe("T-921: active-route lobby polling", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.body.replaceChildren();
  });

  it("does not poll while inactive, polls on activation, pauses when hidden, and stops on deactivate", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const host = document.createElement("div");
    document.body.append(host);
    const handle = await mountLobbyPage(host, async () => {}, () => {}, memoryStore(), { active: false });

    await vi.advanceTimersByTimeAsync(3500);
    expect(fetchMock).not.toHaveBeenCalled();

    handle.setActive(true);
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2100);
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3);

    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    const whileVisibleCount = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2500);
    expect(fetchMock.mock.calls.length).toBe(whileVisibleCount);

    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(whileVisibleCount);

    handle.setActive(false);
    const beforeStop = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2500);
    expect(fetchMock.mock.calls.length).toBe(beforeStop);

    handle.dispose();
  });
});

describe("same-origin server resolution", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("defaults to window.location.origin and supports ?server= override for dev/tests", () => {
    expect(resolveServerUrl("", "https://play.example.com")).toBe("https://play.example.com");
    expect(resolveServerUrl("?server=http://127.0.0.1:9090", "https://play.example.com")).toBe("http://127.0.0.1:9090");
    expect(resolveServerUrl("", "null")).toBe(DEFAULT_LOBBY_URL);
    expect(resolveServerUrl("", "")).toBe(DEFAULT_LOBBY_URL);
  });

  it("polls the hosting origin rather than any stale stored serverUrl", async () => {
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("location", { origin: "https://host.example", search: "" });

    const host = document.createElement("div");
    document.body.append(host);
    const handle = await mountLobbyPage(host, async () => {}, () => {}, memoryStore(), { active: true });

    expect(fetchMock).toHaveBeenCalledWith("https://host.example/lobby/games", expect.any(Object));
    expect(host.querySelector("#lobby-server")).toBeNull();
    handle.dispose();
  });
});

describe("the create form", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("opens a Core game whose seats the server sets up with wizards and capitals", async () => {
    let opened: Record<string, unknown> | undefined;
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      if (init?.method !== "POST") return new Response("[]", { status: 200 });
      if (input.endsWith("/claim")) return Response.json({ seat: 0, token: "seat-tok" });
      opened = JSON.parse(init.body as string) as Record<string, unknown>;
      return Response.json({ game: 5 }, { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const host = document.createElement("div");
    document.body.append(host);
    const store = { ...memoryStore(), account: async () => ({ name: "Ann", token: "acc" }) };
    const handle = await mountLobbyPage(host, async () => {}, () => {}, store, { active: true });

    await vi.waitFor(() => expect(host.querySelector("#lobby-tab-create")).not.toBeNull());
    host.querySelector<HTMLElement>("#lobby-tab-create")!.click();
    await vi.waitFor(() => expect(host.querySelector("#lobby-create-submit")).not.toBeNull());
    host.querySelector<HTMLElement>("#lobby-create-submit")!.click();

    await vi.waitFor(() => expect(opened).toBeDefined());
    expect(opened).toMatchObject({ auto_setup: true, seats: ["human", "human", "ai"] });
    handle.dispose();
  });
});
