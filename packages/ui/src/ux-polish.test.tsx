// UI/UX polish tests: ConfirmDialog/NamingDialog scrim backdrops and Panel button tooltips.
// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NamingDialog } from "./city-naming";
import { ConfirmDialog } from "./confirm-dialog";
import { Panel } from "./panel-frame";

describe("UI/UX polish", () => {
  const roots: Array<{ root: Root; host: HTMLElement }> = [];

  function mount(node: React.ReactNode): HTMLElement {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(node));
    roots.push({ root, host });
    return host;
  }

  afterEach(() => {
    for (const { root, host } of roots.splice(0)) {
      act(() => root.unmount());
      host.remove();
    }
  });

  it("wraps ConfirmDialog in a scrim backdrop that cancels on outside click and hints Escape", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const host = mount(<ConfirmDialog kind="disband" prompt="Disband Spearman?" onConfirm={onConfirm} onCancel={onCancel} />);

    const backdrop = host.querySelector(".confirm-backdrop") as HTMLElement;
    const dialog = host.querySelector(".confirm-dialog") as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(dialog).not.toBeNull();

    // Clicking inside the dialog does not cancel.
    act(() => dialog.click());
    expect(onCancel).not.toHaveBeenCalled();

    // Clicking the backdrop outside the dialog cancels.
    act(() => backdrop.click());
    expect(onCancel).toHaveBeenCalledTimes(1);

    const noBtn = host.querySelector('button[aria-keyshortcuts="Escape"]') as HTMLButtonElement;
    expect(noBtn.title).toContain("Escape");
  });

  it("frames NamingDialog in SubDialog so it cancels on backdrop click or Escape", () => {
    const onOk = vi.fn();
    const onCancel = vi.fn();
    const host = mount(<NamingDialog name="Ironbridge" onOk={onOk} onCancel={onCancel} />);

    const backdrop = host.querySelector(".sub-layer") as HTMLElement;
    const dialog = host.querySelector('.sub-dialog[data-sub="naming"]') as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(dialog).not.toBeNull();

    act(() => dialog.click());
    expect(onCancel).not.toHaveBeenCalled();

    act(() => backdrop.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("adds hover titles to Panel close and pager buttons", () => {
    const host = mount(
      <Panel title="Cities" onClose={() => {}} closeKey={true} onPrev={() => {}} onNext={() => {}} prevLabel="Previous city" nextLabel="Next city">
        <p>Body</p>
      </Panel>,
    );
    const closeBtn = host.querySelector(".panel-close") as HTMLButtonElement;
    const prevBtn = host.querySelector(".panel-prev") as HTMLButtonElement;
    const nextBtn = host.querySelector(".panel-next") as HTMLButtonElement;
    expect(closeBtn.title).toContain("Escape");
    expect(prevBtn.title).toBe("Previous city");
    expect(nextBtn.title).toBe("Next city");
  });
});
