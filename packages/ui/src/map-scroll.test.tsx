// @vitest-environment happy-dom
// Scrolling without steps: the scroll keys steer the map while they are held, and the minimap gives exact points.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionReply } from "client-sdk";
import { mountScreen, type MountedScreen, type ScreenHooks } from "./main-screen";
import { minimapPointAt } from "./minimap";

describe("scrolling the map", () => {
  let screen: MountedScreen | undefined;
  const mount = (hooks: ScreenHooks): void => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    act(() => void (screen = mountScreen(host, async () => ({ t: "Ok" }) as unknown as SessionReply, hooks)));
  };
  const key = (type: "keydown" | "keyup", name: string): void => void document.body.dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true }));
  afterEach(() => {
    act(() => screen?.dispose());
    document.body.replaceChildren();
  });

  it("steers while keys are held, once per change, and stops when they are released or the page loses the focus", () => {
    const onSteer = vi.fn(() => true);
    const onView = vi.fn();
    mount({ onSteer, onView });
    key("keydown", "d");
    key("keydown", "d");
    key("keydown", "ArrowUp");
    key("keyup", "D");
    key("keyup", "ArrowUp");
    expect(onSteer.mock.calls).toEqual([[1, 0], [1, -1], [0, -1], [0, 0]]);
    key("keydown", "a");
    window.dispatchEvent(new Event("blur"));
    expect(onSteer.mock.calls.slice(4)).toEqual([[-1, 0], [0, 0]]);
    expect(onView).not.toHaveBeenCalled();
  });

  it("scrolls in steps where the map cannot be steered", () => {
    const onView = vi.fn();
    mount({ onSteer: () => false, onView });
    key("keydown", "s");
    key("keydown", "s");
    expect(onView.mock.calls).toEqual([["scrollDown"], ["scrollDown"]]);
  });

  it("finds the exact point of the world under the pointer on the minimap", () => {
    expect(minimapPointAt({ width: 60, height: 40 }, 0.51, 0.26)).toEqual({ x: 30.6, y: 10.4 });
    expect(minimapPointAt({ width: 60, height: 40 }, 1, 0.5)).toBeUndefined();
  });
});
