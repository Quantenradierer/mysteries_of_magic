// Tap support for the tooltips (B-06, UI-03). `mountTooltips` shows a tooltip on mouse hover and on
// keyboard focus; a finger has neither. A tap on a `[data-help]` control (the "i" buttons, buttons,
// spells) therefore raises the same `focusin` the keyboard does, which shows the tooltip; a tap
// anywhere else, or a second tap on the same control, takes it away again.

const HELP_SELECTOR = "[data-help]";
const FOCUS_TOKENS = { out: "focusout", in: "focusin" };

export function mountTapTooltips(target: Pick<Document, "addEventListener" | "removeEventListener">): () => void {
  let shown: Element | null = null;
  const hide = (): void => {
    if (!shown) return;
    shown.dispatchEvent(new FocusEvent(FOCUS_TOKENS.out, { bubbles: true }));
    shown = null;
  };
  const onTap = (event: Event): void => {
    const e = event as PointerEvent;
    if (e.pointerType === "mouse") return; // the mouse has hover
    const el = (e.target as Element | null)?.closest?.(HELP_SELECTOR) ?? null;
    const same = el !== null && el === shown;
    hide();
    if (el && !same) {
      el.dispatchEvent(new FocusEvent(FOCUS_TOKENS.in, { bubbles: true }));
      shown = el;
    }
  };
  target.addEventListener("pointerup", onTap);
  return () => {
    target.removeEventListener("pointerup", onTap);
    hide();
  };
}
