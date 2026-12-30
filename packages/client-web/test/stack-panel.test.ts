// T-842 / T-843: the unit panel acts on the whole active stack, the slots show who is active, and an
// engineer's Build Road button (and [B]) sends the road order. The screen alone, no game: `send` is a spy.
import { configure, fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, type Command, type SessionReply } from "client-sdk";
import { mountScreen, type MountedScreen, type Selection } from "ui";

configure({ asyncUtilTimeout: 5_000 });

const piece = (id: number) => ({ id, x: 4, y: 4, mine: true, plane: 0 });
const stack = [piece(1), piece(2), piece(3)];
const OK = { t: "Ok" } as unknown as SessionReply;

let sent: Command[];
let toggled: number[];
let screen: MountedScreen;
beforeEach(() => {
  document.body.innerHTML = `<div id="screen"></div>`;
  sent = [];
  toggled = [];
  screen = mountScreen(
    document.getElementById("screen")!,
    async (cmd) => (sent.push(cmd), OK),
    { onToggleUnit: (id) => void toggled.push(id) },
  );
});
afterEach(() => screen.dispose());

const show = async (selection: Selection, name: string | RegExp): Promise<void> => {
  screen.update({ unit: stack[0], stack, plane: 0, planes: 2, ...selection });
  await waitFor(() => getByRole(document.body, "button", { name }));
};
const click = (name: string | RegExp): void => void fireEvent.click(getByRole(document.body, "button", { name }));

describe("the unit panel acts on the active stack (T-842)", () => {
  it("shows the active units pressed and reports a slot click", async () => {
    // The cards stand in the stack's order; none is called by its number (B-21).
    await show({ active: [1, 3] }, /^Sentry/);
    const cards = Array.from(document.querySelectorAll<HTMLButtonElement>(".stack-slots button[aria-pressed]"));
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["A unit", "A unit", "A unit"]);
    expect(cards.map((c) => c.getAttribute("aria-pressed"))).toEqual(["true", "false", "true"]);
    fireEvent.click(cards[1]!);
    expect(toggled).toEqual([2]);
  });

  it("sends every active unit with Done, Wait and Sentry, and only the selected one without a stack", async () => {
    await show({ active: [1, 3] }, /^Sentry/);
    click(/^Sentry/);
    click(/^Done/);
    click(/^Wait/);
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent).toEqual([
      builders.UnitOrder({ units: [1, 3], order: { t: "Sentry" } }),
      builders.UnitOrder({ units: [1, 2, 3], order: { t: "Done" } }),
      builders.UnitOrder({ units: [1, 3], order: { t: "Wait" } }),
    ]);
    sent.length = 0;
    await show({ active: undefined }, /^Done/);
    click(/^Done/);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [1], order: { t: "Done" } })]));
  });

  it("sends Go To for the active units along the path", async () => {
    const path = [
      { plane: 0, x: 4, y: 4 },
      { plane: 0, x: 5, y: 4 },
    ];
    await show({ active: [2, 3], path }, /^Go to/);
    click(/^Go to/);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [2, 3], order: { t: "GoTo", path } })]));
  });
});

describe("the Build Road button (T-843)", () => {
  it("shows for an engineer and sends the road order, from the button and from [B]", async () => {
    await show({ active: [1], actions: [{ t: "BuildRoad" }] }, /^Build Road/);
    click(/^Build Road/);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [1], order: { t: "BuildRoad" } })]));
    sent.length = 0;
    expect(screen.press({ key: "b" })).toBe(true);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [1], order: { t: "BuildRoad" } })]));
  });

  it("is absent for a unit without the action and [B] does nothing", async () => {
    await show({ active: [1], actions: [] }, /^Done/);
    expect(document.body.textContent).not.toContain("Build Road");
    expect(screen.press({ key: "b" })).toBe(false);
    expect(sent).toEqual([]);
  });
});

describe("the Auto-Road button (LP-17)", () => {
  it("shows for an engineer and sends the AutoRoad order, from the button and from [A]", async () => {
    await show({ active: [1], actions: [{ t: "AutoRoad" }] }, /^Auto-Road/);
    click(/^Auto-Road/);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [1], order: { t: "AutoRoad" } })]));
    sent.length = 0;
    expect(screen.press({ key: "a" })).toBe(true);
    await waitFor(() => expect(sent).toEqual([builders.UnitOrder({ units: [1], order: { t: "AutoRoad" } })]));
  });
});
