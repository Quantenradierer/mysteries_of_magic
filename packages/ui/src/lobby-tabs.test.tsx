// @vitest-environment happy-dom
// UX-30: the lobby is three tabs (sign in, games, create) and opens on the one that fits.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { LobbyView, type LobbyHandlers, type LobbyState } from "./lobby-screen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const handlers: LobbyHandlers = {
  onSaveName: () => {},
  onRetry: () => {},
  onRefresh: () => {},
  onCreate: () => {},
  onClaim: () => {},
  onCopyInvite: () => {},
  onManualJoin: () => {},
};
const state = (over: Partial<LobbyState> = {}): LobbyState => ({
  name: "",
  serverStatus: "reachable",
  rows: [],
  waiting: null,
  invites: null,
  message: null,
  availableMods: [],
  ...over,
});

let host: HTMLElement;
afterEach(() => host?.remove());

function mount(s: LobbyState) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(<LobbyView state={s} handlers={handlers} />));
  return root;
}
const shown = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tabpanel"]')).filter((p) => !p.hidden).map((p) => p.id);

describe("UX-30 lobby tabs", () => {
  it("opens on Sign in when nobody is signed in, showing no create form", () => {
    mount(state());
    expect(shown()).toEqual(["lobby-tab-signin-panel"]);
    expect(host.querySelector<HTMLElement>("#lobby-create")?.closest<HTMLElement>('[role="tabpanel"]')?.hidden).toBe(true);
  });

  it("opens on Games when signed in, and Create opens the create form", () => {
    mount(state({ name: "Ann" }));
    expect(shown()).toEqual(["lobby-tab-games-panel"]);
    act(() => host.querySelector<HTMLElement>("#lobby-tab-create")!.click());
    expect(shown()).toEqual(["lobby-tab-create-panel"]);
    expect(host.querySelector("#lobby-tab-create")?.getAttribute("aria-selected")).toBe("true");
  });

  it("moves on to Games once the player has signed in", () => {
    const root = mount(state());
    act(() => root.render(<LobbyView state={state({ name: "Ann" })} handlers={handlers} />));
    expect(shown()).toEqual(["lobby-tab-games-panel"]);
  });
});
