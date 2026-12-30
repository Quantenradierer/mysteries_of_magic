// @vitest-environment happy-dom
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { NewGameView } from "./new-game-screen";
import { defaultOptions, type NewGameLists } from "./new-game";

const lists: NewGameLists = {
  difficulties: [{ id: "d/normal", nameKey: "core/difficulty/normal", gold: 75 }],
  lands: [{ id: "l/medium", nameKey: "ui/new-game/land/medium", pct: 20 }],
  magics: [{ id: "m/normal", nameKey: "ui/new-game/magic/normal", pct: 100 }],
  wizards: { min: 2, max: 4 },
  map: { maxWidth: 60, maxHeight: 40, defaultWidth: 60, defaultHeight: 40 },
};

describe("NewGameView mod selector", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders listed mods with default enabled state and emits toggle callbacks", async () => {
    const { createRoot } = await import("react-dom/client");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    let toggled: [string, boolean] | undefined;
    root.render(
      createElement(NewGameView, {
        lists,
        options: defaultOptions(lists),
        mods: [{ id: "core-rebalance", label: "core rebalance (+fishing)", enabled: true }],
        onChange() {},
        onToggleMod(id, enabled) {
          toggled = [id, enabled];
        },
        onStart() {},
        onBack() {},
      }),
    );
    await new Promise((r) => setTimeout(r, 20));
    const box = host.querySelector<HTMLInputElement>('input[data-mod="core-rebalance"]')!;
    expect(box).toBeTruthy();
    expect(box.checked).toBe(true);
    expect(host.textContent).toContain("core rebalance (+fishing)");
    box.click();
    expect(toggled).toEqual(["core-rebalance", false]);
    root.unmount();
  });
});
