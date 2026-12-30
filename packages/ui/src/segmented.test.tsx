// @vitest-environment happy-dom
// T-876: the segmented control is a radiogroup of labelled buttons with roving focus; the arrow
// keys move the selection (wrapping around, skipping disabled options) and Home/End jump to the ends.
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { Segmented, type SegmentedOption } from "./segmented";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

// Segmented is controlled, so the test harness must hold the value in state and re-render with it —
// exactly like NewGameView does. Each onChange therefore produces fresh DOM nodes.
function Harness({ options, initial, onChange }: { options: readonly SegmentedOption<string>[]; initial: string; onChange(v: string): void }) {
  const [value, setValue] = useState(initial);
  return <Segmented name="Mode" options={options} value={value} onChange={(v) => { setValue(v); onChange(v); }} />;
}

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  return host;
}

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
];

// The component re-renders on every change, so always re-query the live button by its text.
const radio = (host: HTMLElement, label: string): HTMLButtonElement =>
  Array.from(host.querySelectorAll<HTMLButtonElement>('button[role="radio"]')).find((b) => b.textContent === label)!;

const press = async (host: HTMLElement, label: string, key: string): Promise<void> => {
  const el = radio(host, label);
  el.focus();
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
};

describe("segmented control (T-876)", () => {
  it("renders a radiogroup of labelled buttons with the current one checked", () => {
    const html = renderToStaticMarkup(<Segmented name="Mode" options={options} value="b" onChange={() => undefined} />);
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Mode"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html).toContain("Alpha");
    expect(html).toContain("Beta");
    expect(html).toContain("Gamma");
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>Beta<\/button>/);
    expect(html).not.toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>Alpha<\/button>/);
  });

  it("moves the selection and focus with ArrowRight, wrapping around", async () => {
    const calls: string[] = [];
    const host = await mount(<Harness options={options} initial="a" onChange={(v) => calls.push(v)} />);
    // The checked option is the only one in the tab order (roving tabindex).
    expect(Array.from(host.querySelectorAll<HTMLButtonElement>('button[role="radio"]')).map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    await press(host, "Alpha", "ArrowRight");
    expect(calls).toEqual(["b"]);
    expect(document.activeElement).toBe(radio(host, "Beta"));
    // Focus now sits on Beta (the new selection); pressing there moves to Gamma…
    await press(host, "Beta", "ArrowRight");
    expect(calls).toEqual(["b", "c"]);
    expect(document.activeElement).toBe(radio(host, "Gamma"));
    // …and pressing ArrowRight on Gamma (the last option) wraps around to Alpha.
    await press(host, "Gamma", "ArrowRight");
    expect(calls).toEqual(["b", "c", "a"]);
    expect(document.activeElement).toBe(radio(host, "Alpha"));
  });

  it("moves the selection and focus with ArrowLeft, wrapping around", async () => {
    const calls: string[] = [];
    const host = await mount(<Harness options={options} initial="a" onChange={(v) => calls.push(v)} />);
    await press(host, "Alpha", "ArrowLeft");
    expect(calls).toEqual(["c"]);
    expect(document.activeElement).toBe(radio(host, "Gamma"));
  });

  it("jumps to the ends with Home and End", async () => {
    const calls: string[] = [];
    const host = await mount(<Harness options={options} initial="b" onChange={(v) => calls.push(v)} />);
    await press(host, "Beta", "End");
    expect(calls).toEqual(["c"]);
    expect(document.activeElement).toBe(radio(host, "Gamma"));
    // Focus now sits on Gamma; Home jumps back to the first option.
    await press(host, "Gamma", "Home");
    expect(calls).toEqual(["c", "a"]);
    expect(document.activeElement).toBe(radio(host, "Alpha"));
  });

  it("skips disabled options when moving", async () => {
    const calls: string[] = [];
    const host = await mount(
      <Harness options={[...options, { value: "d", label: "Delta", disabled: true }]} initial="a" onChange={(v) => calls.push(v)} />,
    );
    expect(radio(host, "Delta").disabled).toBe(true);
    await press(host, "Alpha", "ArrowRight");
    expect(calls).toEqual(["b"]);
    expect(document.activeElement).toBe(radio(host, "Beta"));
    await press(host, "Beta", "ArrowRight");
    expect(calls).toEqual(["b", "c"]);
    expect(document.activeElement).toBe(radio(host, "Gamma"));
  });

  it("selects an option on click", async () => {
    const calls: string[] = [];
    const host = await mount(<Harness options={options} initial="a" onChange={(v) => calls.push(v)} />);
    await act(async () => {
      radio(host, "Gamma").click();
    });
    expect(calls).toEqual(["c"]);
  });
});
