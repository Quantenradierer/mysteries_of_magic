// T-888 (review follow-up): behavioral proof for mountMainMenu itself. The pure view is covered in
// packages/ui (node env, no DOM); this mounts the real menu in the page's DOM and proves the Load Game
// item and its L hotkey open the Load page, and that choosing a slot calls the page's load handler.
import { CONTINUE_SLOT } from "client-sdk";
import { english } from "i18n";
import { describe, expect, it, vi } from "vitest";
import { formatSaveTimestamp, mountMainMenu } from "ui";

const NAMED_SLOT = 2;
const saves: { slot: number; title: string; turn: number; savedAt: string; size: number }[] = [
  { slot: CONTINUE_SLOT, title: "Continue save", turn: 12, savedAt: "2026-12-05T10:00:00Z", size: 10 },
  { slot: NAMED_SLOT, title: "Named save", turn: 7, savedAt: "2026-12-04T09:00:00Z", size: 10 },
];

const mount = (): { host: HTMLElement; load: ReturnType<typeof vi.fn>; continueCalled: ReturnType<typeof vi.fn> } => {
  const host = document.createElement("div");
  document.body.append(host);
  const load = vi.fn(async () => undefined);
  const continueCalled = vi.fn(async () => undefined);
  mountMainMenu(host, {
    slots: async () => saves,
    continue: continueCalled,
    load,
    newGame: () => undefined,
    multiplayer: () => undefined,
    settings: () => undefined,
    hallOfFame: () => undefined,
    exit: () => undefined,
  });
  return { host, load, continueCalled };
};

// The menu reads its save index on mount; wait until the Continue line (with the save's details) is drawn.
const waitFor = async (fn: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !fn(); i++) await new Promise((r) => setTimeout(r, 5));
};

describe("main menu mount (T-888 review follow-up)", () => {
  it("the Load Game item and the L hotkey open the Load page, which lists the named saves", async () => {
    const { host } = mount();
    await waitFor(() => host.textContent?.includes(english.t("ui/menu/continue")) ?? false);

    const buttons = (): HTMLButtonElement[] => Array.from(host.querySelectorAll("button"));
    const loadItem = buttons().find((b) => b.textContent === english.t("ui/menu/load-game"));
    expect(loadItem).toBeDefined();
    loadItem!.click();
    const expectedRow = english.t("ui/game/slot-row", { slot: NAMED_SLOT, title: "Named save", turn: 7, savedAt: formatSaveTimestamp("2026-12-04T09:00:00Z") });
    await waitFor(() => host.textContent?.includes(expectedRow) ?? false);

    // Back to the main list, then the L hotkey (SET-01) must open the same page.
    buttons().find((b) => b.textContent === english.t("ui/game/back"))!.click();
    await waitFor(() => buttons().some((b) => b.textContent === english.t("ui/menu/load-game")));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "l", bubbles: true }));
    await waitFor(() => host.textContent?.includes(expectedRow) ?? false);
  });

  it("choosing a slot on the Load page calls the load handler with that slot", async () => {
    const { host, load } = mount();
    await waitFor(() => host.textContent?.includes(english.t("ui/menu/continue")) ?? false);
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent === english.t("ui/menu/load-game"))!.click();
    const expectedRow = english.t("ui/game/slot-row", { slot: NAMED_SLOT, title: "Named save", turn: 7, savedAt: formatSaveTimestamp("2026-12-04T09:00:00Z") });
    await waitFor(() => host.textContent?.includes(expectedRow) ?? false);
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes(expectedRow))!.click();
    await waitFor(() => load.mock.calls.length > 0);
    expect(load).toHaveBeenCalledWith(NAMED_SLOT);
  });

  it("the C hotkey continues the save through the continue handler", async () => {
    const { host, continueCalled } = mount();
    await waitFor(() => host.textContent?.includes(english.t("ui/menu/continue")) ?? false);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }));
    await waitFor(() => continueCalled.mock.calls.length > 0);
    expect(host).toBeDefined();
  });

  it("B-03: the hotkeys do nothing while the menu's screen is hidden (a game is showing)", async () => {
    const { host, continueCalled } = mount();
    await waitFor(() => host.textContent?.includes(english.t("ui/menu/continue")) ?? false);
    const screen = document.createElement("section");
    screen.hidden = true;
    screen.append(host);
    document.body.append(screen);
    const calls = continueCalled.mock.calls.length;
    const key = new KeyboardEvent("keydown", { key: "c", bubbles: true });
    window.dispatchEvent(key);
    await new Promise((r) => setTimeout(r, 50));
    expect(continueCalled.mock.calls.length).toBe(calls);
    screen.hidden = false;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }));
    await waitFor(() => continueCalled.mock.calls.length > calls);
    expect(continueCalled.mock.calls.length).toBeGreaterThan(calls);
  });
});
