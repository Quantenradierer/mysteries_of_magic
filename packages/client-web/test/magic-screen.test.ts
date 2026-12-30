// T-109: the Magic screen on the demo game in Node. AT-ECO-08 (UI): a share slider moves the others and respects locks.
import { configure, fireEvent, getByRole, getByText, queryByText, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { debugOp } from "client-sdk";
import { closeCores } from "./node-core";
import { byId, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(() => {
  h.demo.help.dispose();
  h.demo.screen.dispose();
});

const slider = (screen: HTMLElement, name: string): HTMLInputElement => getByRole(screen, "slider", { name }) as HTMLInputElement;

describe("AT-ECO-08 (UI): the linked power shares", () => {
  it("moves the other shares with one slider and keeps a locked one", async () => {
    const screen = await h.open("Magic", "magic");
    expect([slider(screen, "Mana").value, slider(screen, "Research").value, slider(screen, "Skill").value]).toEqual(["330", "340", "330"]);
    // Lock Research, then move Mana: Skill takes the difference (the core's linked adjustment).
    fireEvent.click(getByRole(screen, "checkbox", { name: "Lock Research" }));
    await waitFor(() => expect((getByRole(byId("magic"), "checkbox", { name: "Lock Research" }) as HTMLInputElement).checked).toBe(true));
    fireEvent.change(slider(byId("magic"), "Mana"), { target: { value: "500" } });
    await waitFor(() => expect(slider(byId("magic"), "Mana").value).toBe("500"));
    expect(slider(byId("magic"), "Research").value).toBe("340");
    expect(slider(byId("magic"), "Skill").value).toBe("160");
    // The locked slider itself refuses: the core's reason is shown, nothing moves.
    fireEvent.change(slider(byId("magic"), "Research"), { target: { value: "100" } });
    await waitFor(() => getByText(byId("magic"), "Refused", { exact: false }));
    expect(slider(byId("magic"), "Research").value).toBe("340");
  });
});

describe("the seat's own global enchantments", () => {
  it("lists one with Cancel, and cancelling asks first and then ends it", async () => {
    await h.open("Magic", "magic");
    await h.debug(debugOp.addWorldEnchantment(h.me, "test:spell/detect-magic", 2));
    await waitFor(() => getByText(byId("magic"), "Detect Magic (upkeep 2 mana)"));
    fireEvent.click(getByRole(byId("magic"), "button", { name: "Cancel" }));
    const confirm = await waitFor(() => getByRole(byId("magic"), "dialog", { name: "Confirm" }));
    fireEvent.click(getByRole(confirm, "button", { name: "Yes" }));
    await waitFor(() => expect(queryByText(byId("magic"), "Detect Magic (upkeep 2 mana)")).toBeNull());
  });
});
