// @vitest-environment happy-dom
// Mover status and sequential vs. concurrent Next Turn UI behavior (T-894, T-895, T-896).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionReply } from "client-sdk";
import { english } from "i18n";
import { buildKeymap } from "./keymap";
import { mountScreen, ScreenView, type MountedScreen } from "./main-screen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const unit = { id: 7, x: 3, y: 0, mine: true, plane: 0 };
const mounted: MountedScreen[] = [];

afterEach(() => {
  for (const s of mounted.splice(0)) act(() => s.dispose());
  document.body.innerHTML = "";
});

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("turn and mover UI (T-894, T-895, T-896)", () => {
  it("displays and updates #mover-status on desktop and phone layouts (T-894)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const screen = mountScreen(host, async () => ({ t: "Ok", events: [] }) as unknown as SessionReply);
    mounted.push(screen);

    await act(async () => {
      screen.update({ unit, turn: 1, mover: english.t("ui/mover/seat", { seat: 1 }) });
    });
    await flush();
    expect(host.querySelector("#mover-status")?.textContent).toBe(
      english.t("ui/sidebar/mover", { mover: english.t("ui/mover/seat", { seat: 1 }) }),
    );

    await act(async () => {
      screen.update({ unit, turn: 1, mover: english.t("ui/mover/seat", { seat: 2 }) });
    });
    await flush();
    expect(host.querySelector("#mover-status")?.textContent).toBe(
      english.t("ui/sidebar/mover", { mover: english.t("ui/mover/seat", { seat: 2 }) }),
    );

    await act(async () => {
      screen.update({ unit, turn: 2, mover: english.t("ui/mover/ai") });
    });
    await flush();
    expect(host.querySelector("#mover-status")?.textContent).toBe(
      english.t("ui/sidebar/mover", { mover: english.t("ui/mover/ai") }),
    );
  });

  it("disables UI and updates mover at once on sequential Next Turn, and respects external uiDisabled (T-895)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    let resolveTurn!: (reply: SessionReply) => void;
    const send = vi.fn(
      () =>
        new Promise<SessionReply>((resolve) => {
          resolveTurn = resolve;
        }),
    );
    const screen = mountScreen(host, send, {
      nextMover: () => english.t("ui/mover/seat", { seat: 2 }),
    });
    mounted.push(screen);

    await act(async () => {
      screen.update({ unit, turn: 1, turnMode: "sequential", mover: english.t("ui/mover/seat", { seat: 1 }), uiDisabled: false });
    });
    await flush();

    const nextTurnBtn = host.querySelector("p.next-turn button") as HTMLButtonElement;
    expect(nextTurnBtn.disabled).toBe(false);
    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBeNull();

    await act(async () => {
      nextTurnBtn.click();
    });
    await flush();

    expect(send).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBe("true");
    expect(host.querySelector("#mover-status")?.textContent).toBe(
      english.t("ui/sidebar/mover", { mover: english.t("ui/mover/seat", { seat: 2 }) }),
    );
    expect((host.querySelector("p.next-turn button") as HTMLButtonElement).disabled).toBe(true);
    expect((host.querySelectorAll(".order-buttons button")[1] as HTMLButtonElement).disabled).toBe(true);
    expect((host.querySelectorAll(".topbar button")[1] as HTMLButtonElement).disabled).toBe(true);
    // Game menu remains enabled even when turn controls are disabled.
    expect(host.querySelector<HTMLButtonElement>('.topbar [data-top="0"]')!.disabled).toBe(false);

    const keymap = buildKeymap();
    expect(screen.press({ key: keymap.done })).toBe(false);

    await act(async () => {
      resolveTurn({ t: "Ok", events: [] } as unknown as SessionReply);
    });
    await flush();

    // External uiDisabled locks until uiDisabled becomes false.
    await act(async () => {
      screen.update({ unit, turn: 1, turnMode: "sequential", mover: english.t("ui/mover/seat", { seat: 2 }), uiDisabled: true });
    });
    await flush();
    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBe("true");
    expect((host.querySelectorAll(".order-buttons button")[1] as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      screen.update({ unit, turn: 2, turnMode: "sequential", mover: english.t("ui/mover/seat", { seat: 1 }), uiDisabled: false });
    });
    await flush();
    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBeNull();
    expect((host.querySelector("p.next-turn button") as HTMLButtonElement).disabled).toBe(false);
    expect((host.querySelectorAll(".order-buttons button")[1] as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps UI active while waiting in concurrent mode and disables once resolving (T-896)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const send = vi.fn(async () => ({ t: "Ok", events: [] }) as unknown as SessionReply);
    const screen = mountScreen(host, send);
    mounted.push(screen);

    await act(async () => {
      screen.update({ unit, turn: 1, turnMode: "concurrent", mover: english.t("ui/mover/all"), uiDisabled: false, waitingForOthers: false });
    });
    await flush();

    const nextTurnBtn = () => host.querySelector("p.next-turn button") as HTMLButtonElement;
    expect(nextTurnBtn().textContent).toBe(english.t("ui/button/next-turn"));
    expect(nextTurnBtn().disabled).toBe(false);

    await act(async () => {
      nextTurnBtn().click();
    });
    await flush();

    expect(send).toHaveBeenCalledTimes(1);
    expect(nextTurnBtn().disabled).toBe(true);
    expect(nextTurnBtn().textContent).toBe(english.t("ui/button/waiting-others"));
    // UI controls remain active while waiting for other players.
    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBeNull();
    expect((host.querySelectorAll(".order-buttons button")[1] as HTMLButtonElement).disabled).toBe(false);
    expect((host.querySelectorAll(".topbar button")[1] as HTMLButtonElement).disabled).toBe(false);

    const keymap = buildKeymap();
    expect(screen.press({ key: keymap.wait })).toBe(true);

    // Once all players click Next Turn, server/HUD sets uiDisabled: true and resolving mover.
    await act(async () => {
      screen.update({ unit, turn: 1, turnMode: "concurrent", mover: english.t("ui/mover/resolving"), uiDisabled: true, waitingForOthers: true });
    });
    await flush();

    expect(host.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBe("true");
    expect(host.querySelector("#mover-status")?.textContent).toBe(english.t("ui/sidebar/mover", { mover: english.t("ui/mover/resolving") }));
    expect((host.querySelectorAll(".order-buttons button")[1] as HTMLButtonElement).disabled).toBe(true);
  });

  it("closes phone overflow menu on Escape and deduplicates expanded phone sheet orders without shortcut brackets (T-943)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <ScreenView
          phoneLayout={true}
          unit={unit}
          stack={[unit, { ...unit, id: 8 }]}
          turn={1}
          onOrder={() => {}}
          onContext={() => {}}
          onRebind={() => {}}
          onResetKeys={() => {}}
          onKeysToggle={() => {}}
          onEndTurn={() => {}}
          onTop={() => {}}
          onNameOk={() => {}}
          onNameCancel={() => {}}
          onSlot={() => {}}
          onMinimap={() => {}}
        />,
      );
    });
    await flush();

    // Open overflow menu and close on Escape
    const moreBtn = host.querySelector(".phone-overflow-btn") as HTMLButtonElement;
    await act(async () => moreBtn.click());
    await flush();
    expect(host.querySelector(".phone-overflow-menu")).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await flush();
    expect(host.querySelector(".phone-overflow-menu")).toBeNull();

    // Expand stack sheet and confirm quick orders disappear + no [G] / (Tab) brackets
    const handle = host.querySelector(".phone-sheet-handle") as HTMLButtonElement;
    await act(async () => handle.click());
    await flush();
    expect(host.querySelector(".phone-quick-orders")).toBeNull();
    const orderTexts = Array.from(host.querySelectorAll(".phone-sheet-details .order-buttons button")).map((b) => b.textContent ?? "");
    expect(new Set(orderTexts).size).toBe(orderTexts.length);
    for (const label of orderTexts) {
      expect(label).not.toMatch(/\[.\]|\(Tab\)/);
    }
    act(() => root.unmount());
  });
});
