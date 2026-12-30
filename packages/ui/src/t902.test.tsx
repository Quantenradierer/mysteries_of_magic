// @vitest-environment happy-dom
// T-902: clean Escape stack across nested Armies -> Items and Game -> Save subviews, plus
// single-click switching / active toggle on MountScreen's Game button.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArmiesView, Command, DesignerView, SessionReply } from "client-sdk";
import { english } from "i18n";
import { mountArmiesScreen } from "./armies-screen";
import { mountGameMenu } from "./game-menu";
import { mountScreen, TopScreen } from "./main-screen";

const okReply = { t: "Ok", events: [] } as unknown as SessionReply;

const armiesFixture: ArmiesView = {
  units: [],
  heroes: [],
  items: [],
  upkeep: 0,
  hero_limit: 6,
  vault_cap: 4,
  overflow: null,
};

const designerFixture: DesignerView = {
  casting: false,
  open: true,
  types: [{ id: "test:item/sword", base: 100, bonus_cost: 10, numeric_cost_pct: 100, kind: "test:slot/weapon" }],
  powers: [],
  spells: [],
  icons: null,
  name_max: 24,
  max_powers: 4,
  max_charges: null,
  mana: 1000,
};

const cleanup: Array<() => void> = [];

afterEach(() => {
  while (cleanup.length > 0) cleanup.pop()!();
  document.body.innerHTML = "";
});

const tick = async (ms = 0): Promise<void> => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

describe("T-902: nested Escape and top-bar Game switching", () => {
  it("closes Armies -> Item designer on 1st Escape and Armies on 2nd Escape", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onClose = vi.fn();
    const mounted = mountArmiesScreen(
      host,
      async (_cmd: Command) => okReply,
      async () => null,
      onClose,
    );
    cleanup.push(() => mounted.dispose());

    await act(async () => {
      mounted.show({ armies: armiesFixture, designer: designerFixture });
    });
    await tick();

    // The designer opens from Heroes & items only (UX-19).
    expect(host.querySelector("#armies-design")).toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('[data-tab="gear"]')!.click());
    const designerBtn = host.querySelector<HTMLButtonElement>("#armies-design")!;

    await act(async () => {
      designerBtn.click();
    });
    expect(host.querySelector("#item-designer")).not.toBeNull();

    // 1st Escape closes ItemDesignerView only, keeping Armies open.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(host.querySelector("#item-designer")).toBeNull();
    expect(host.querySelector("#armies-screen")).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // 2nd Escape closes the outer Armies panel.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("steps Game -> Save -> Menu -> Closed on Escape even from the save name input, and supports silent close()", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onClose = vi.fn();
    const menu = mountGameMenu(host, {
      slots: async () => [],
      save: async () => undefined,
      load: async () => undefined,
      onClose,
    });
    cleanup.push(() => menu.dispose());

    await act(async () => {
      await menu.open();
    });
    await tick();

    const saveGameBtn = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === english.t("ui/game/save-game"))!;
    await act(async () => {
      saveGameBtn.click();
    });
    await tick();

    const input = host.querySelector<HTMLInputElement>('input[type="text"]');
    expect(input).not.toBeNull();
    input!.focus();

    // 1st Escape while focus is in the input returns from Save subpage to Game Menu.
    await act(async () => {
      input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await tick();
    expect(Array.from(host.querySelectorAll("button")).some((b) => b.textContent === english.t("ui/game/save-game"))).toBe(true);
    expect(onClose).not.toHaveBeenCalled();

    // 2nd Escape closes the Game Menu and fires onClose.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await tick();
    expect(host.querySelector(".game-menu-panel")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);

    // Programmatic menu.close() closes without firing onClose.
    await act(async () => {
      await menu.open();
    });
    await tick();
    expect(host.querySelector(".game-menu-panel")).not.toBeNull();
    await act(async () => {
      menu.close();
    });
    await tick();
    expect(host.querySelector(".game-menu-panel")).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("toggles aria-pressed on Game and calls onGameClose when switching to another top-bar screen", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onGame = vi.fn();
    const onGameClose = vi.fn();
    const onScreen = vi.fn();
    const screen = mountScreen(host, async () => okReply, { onGame, onGameClose, onScreen });
    cleanup.push(() => screen.dispose());
    await tick();

    const gameBtn = () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>(".topbar button")).find((b) => b.textContent?.trim() === english.t("ui/top/game"))!;
    const citiesBtn = () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>(".topbar button")).find((b) => b.textContent?.trim() === english.t("ui/top/cities"))!;

    // Opening Game presses Game and notifies onGame.
    await act(async () => {
      gameBtn().click();
    });
    expect(gameBtn().getAttribute("aria-pressed")).toBe("true");
    expect(onGame).toHaveBeenCalledTimes(1);

    // Clicking Cities switches directly: Game closes via onGameClose and Cities becomes active.
    await act(async () => {
      citiesBtn().click();
    });
    expect(onGameClose).toHaveBeenCalledTimes(1);
    expect(gameBtn().getAttribute("aria-pressed")).toBe("false");
    expect(citiesBtn().getAttribute("aria-pressed")).toBe("true");
    expect(onScreen).toHaveBeenLastCalledWith(TopScreen.Cities, undefined);

    // Re-opening then clicking Game again closes Game.
    await act(async () => {
      gameBtn().click();
    });
    expect(gameBtn().getAttribute("aria-pressed")).toBe("true");
    expect(citiesBtn().getAttribute("aria-pressed")).toBe("false");
    await act(async () => {
      gameBtn().click();
    });
    expect(gameBtn().getAttribute("aria-pressed")).toBe("false");
    expect(onGameClose).toHaveBeenCalledTimes(2);
  });
});
