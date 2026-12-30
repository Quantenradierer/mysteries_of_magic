// T-870: no visible text in the Playing route of a Core game matches the internal-ID pattern.
// The test walks the sidebar, Armies, Cities, Wizards, Treasury and Magic screens and fails on
// any text matching /core:|Unit \d+|Wizard \d+|seat \d/.
import { configure, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { rememberWizardName } from "ui";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
  // T-870: the seat has named the rival, so every screen shows the name, never the raw id.
  rememberWizardName(h.rival, "TestName");
});
afterEach(async () => {
  h.demo.dispose();
  await new Promise((r) => setTimeout(r, 20));
});

/** The ID pattern the ticket forbids in visible text. */
const ID_PATTERN = /core:|Unit \d+|Wizard \d+|seat \d/;

/** Collects every visible text node under `root` and asserts none matches the ID pattern. */
function expectNoIds(root: HTMLElement, label: string): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const offenders: string[] = [];
  let node = walker.nextNode();
  while (node) {
    const text = node.textContent ?? "";
    // Skip text inside elements that are not visible (hidden, visually-hidden, etc.).
    const el = node.parentElement;
    const visible = el && !el.closest("[hidden]") && !el.closest(".visually-hidden");
    if (visible && ID_PATTERN.test(text)) offenders.push(text.trim());
    node = walker.nextNode();
  }
  expect(offenders, `${label} shows internal IDs: ${offenders.join(", ")}`).toEqual([]);
}

describe("T-870: no visible text in the Playing route matches the ID pattern", () => {
  it("the sidebar (main screen) shows no internal IDs", async () => {
    // The sidebar is the main screen's status window.
    await waitFor(() => expect(byId("screen").querySelector("nav")).not.toBeNull());
    expectNoIds(byId("screen"), "sidebar");
  });

  it("the Armies screen shows no internal IDs", async () => {
    await h.open("Armies", "armies");
    expectNoIds(byId("armies"), "Armies");
  });

  it("the Cities screen shows no internal IDs", async () => {
    await h.open("Cities", "cities");
    expectNoIds(byId("cities"), "Cities");
  });

  it("the Wizards screen shows no internal IDs", async () => {
    await h.open("Wizards", "wizards");
    await waitFor(() => expect(byId("wizards").querySelectorAll(".wizard-row").length).toBeGreaterThan(1));
    expectNoIds(byId("wizards"), "Wizards");
  });

  it("the Treasury shows no internal IDs", async () => {
    byId("screen").querySelector<HTMLButtonElement>("#totals-gold button")!.click();
    await waitFor(() => expect(byId("treasury").querySelector("#treasury-screen")).not.toBeNull());
    expectNoIds(byId("treasury"), "Treasury");
  });

  it("the Magic screen shows no internal IDs", async () => {
    await h.open("Magic", "magic");
    expectNoIds(byId("magic"), "Magic");
  });
});