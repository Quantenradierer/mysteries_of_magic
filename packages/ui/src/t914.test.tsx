// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SaveEntry } from "client-sdk";
import { english } from "i18n";
import { GameMenuView, GamePage } from "./game-menu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(() => {
  while (roots.length > 0) roots.pop()!.unmount();
  document.body.innerHTML = "";
});

const savesFixture: SaveEntry[] = [
  { slot: 2, title: "Solarius Campaign", turn: 14, savedAt: "2026-12-17 20:00", size: 512 },
];

async function mountMenu(props: Partial<Parameters<typeof GameMenuView>[0]> & { page: GamePage }): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(GameMenuView, {
        saves: savesFixture,
        onPage: () => undefined,
        onSlot: () => undefined,
        onContinue: () => undefined,
        ...props,
      }),
    );
  });
  return host;
}

describe("T-914: Game menu exit label, structured slot cards, overwrite ConfirmDialog, and Load Import", () => {
  it("labels quit as 'Return to main menu' in browser mode and 'Exit' only in installed app shells", async () => {
    const browserHost = await mountMenu({ page: GamePage.Menu, onQuit: () => undefined });
    expect(browserHost.textContent).toContain("Return to main menu");
    expect(browserHost.textContent).not.toContain("Exit");

    const appHost = await mountMenu({ page: GamePage.Menu, appShell: true, onQuit: () => undefined });
    expect(appHost.textContent).toContain("Exit");
  });

  it("places Import save inside Load Game (not Save) and triggers ConfirmDialog before overwriting an occupied slot", async () => {
    const onSlot = vi.fn();
    const saveHost = await mountMenu({ page: GamePage.Save, onSlot, onImport: () => undefined });
    expect(saveHost.querySelector('input[type="file"]')).toBeNull();
    expect(saveHost.querySelector(".game-menu-import")).toBeNull();

    // Saving to empty slot 1 proceeds immediately
    await act(async () => {
      saveHost.querySelector<HTMLButtonElement>('[data-slot="1"] [data-slot-action="save"]')!.click();
    });
    expect(onSlot).toHaveBeenCalledWith(1, undefined);
    onSlot.mockClear();

    // Saving to occupied slot 2 opens overwrite ConfirmDialog first
    await act(async () => {
      saveHost.querySelector<HTMLButtonElement>('[data-slot="2"] [data-slot-action="save"]')!.click();
    });
    expect(onSlot).not.toHaveBeenCalled();
    const confirm = saveHost.querySelector('[data-confirm="overwrite-slot"]')!;
    expect(confirm).not.toBeNull();
    expect(confirm.textContent).toContain("Solarius Campaign");
    await act(async () => {
      Array.from(confirm.querySelectorAll("button"))
        .find((b) => b.textContent === english.t("ui/confirm/yes"))!
        .click();
    });
    expect(onSlot).toHaveBeenCalledWith(2, undefined);

    // Load page offers themed Import save (.myst) button + hidden native file input
    const loadHost = await mountMenu({ page: GamePage.Load, onImport: () => undefined });
    expect(loadHost.querySelector(".game-menu-import-btn")?.textContent).toBe("Import save (.myst)");
    const input = loadHost.querySelector<HTMLInputElement>('.game-menu-import input[type="file"]');
    expect(input?.classList.contains("visually-hidden")).toBe(true);
  });
});
