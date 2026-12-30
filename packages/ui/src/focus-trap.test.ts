// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installFocusTrap } from "./focus-trap";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("modal focus trap (LP-08, T-827)", () => {
  let stop: () => void;
  beforeEach(() => {
    document.body.innerHTML = '<button id="opener">open</button><button id="other">other</button>';
    stop = installFocusTrap(document);
  });
  afterEach(() => stop());

  const open = async (): Promise<HTMLElement> => {
    const dialog = document.createElement("section");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.innerHTML = '<button id="a">A</button><button id="b">B</button><button id="c">C</button>';
    document.body.append(dialog);
    await tick();
    return dialog;
  };
  const tab = (shift = false): void => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: shift, bubbles: true, cancelable: true }));
  };

  it("moves focus into the modal and wraps Tab and Shift+Tab inside it", async () => {
    document.getElementById("opener")!.focus();
    await open();
    expect(document.activeElement?.id).toBe("a");
    document.getElementById("c")!.focus();
    tab();
    expect(document.activeElement?.id).toBe("a");
    tab(true);
    expect(document.activeElement?.id).toBe("c");
  });

  it("restores focus to the opener when the modal is removed (Escape or close)", async () => {
    document.getElementById("opener")!.focus();
    const dialog = await open();
    dialog.remove();
    await tick();
    expect(document.activeElement?.id).toBe("opener");
  });

  it("restores focus when the modal is hidden instead of removed", async () => {
    document.getElementById("other")!.focus();
    const dialog = await open();
    dialog.hidden = true;
    await tick();
    expect(document.activeElement?.id).toBe("other");
  });

  it("pulls focus back inside when Tab is pressed from outside the modal", async () => {
    document.getElementById("opener")!.focus();
    await open();
    document.getElementById("other")!.focus();
    tab();
    expect(document.activeElement?.id).toBe("a");
  });
});
