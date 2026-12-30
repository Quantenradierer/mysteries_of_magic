// T-888: the first-run intro plays once per profile. The page asks on mount and again on every return
// to the menu route, so a repeat ask must be a no-op (a second enqueue would leave a stray React render
// scheduled behind the test's teardown — the unhandled "window is not defined" error in the Node suite).
// A new game, a load or leaving a game does not clear the flag (B-15).
import { configure, fireEvent, getByRole, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { closeCores } from "./node-core";
import { byId, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness | undefined;
afterEach(() => {
  h?.demo.dispose();
  h = undefined;
});

const pres = (): HTMLElement => byId("presentation");
const dialog = (): HTMLElement => getByRole(pres(), "dialog");
const noPres = (): void => {
  expect(queryByRole(pres(), "dialog")).toBeNull();
};

describe("T-888: the intro plays once per profile", () => {
  it("a repeat ask is a no-op, also after a new game, a load or leaving a game (B-15)", async () => {
    h = await startHarness();
    h.demo.playIntro();
    const logo = await waitFor(dialog);
    expect(logo.getAttribute("data-sequence")).toBe("intro");
    // T-888: any key skips the intro.
    fireEvent.keyDown(document, { key: "a" });
    await waitFor(noPres);

    // The page asks again on every return to the menu route; nothing may be enqueued twice.
    h.demo.playIntro();
    await new Promise((r) => setTimeout(r, 100));
    noPres();

    // B-15: a new game, a load (reset) or leaving a game must not bring the intro back.
    h.demo.reset();
    h.demo.playIntro();
    await new Promise((r) => setTimeout(r, 100));
    noPres();
    h.demo.leave();
    h.demo.playIntro();
    await new Promise((r) => setTimeout(r, 100));
    noPres();
  });
});
