// Touch long press = right click (LP-08, T-115b, UI-03). A touch or pen held still on the canvas for
// `LONG_PRESS_MS` dispatches a `contextmenu` event at the same point, so the help handlers a right click
// uses run unchanged. The release that ends the press does not pick a tile.

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP = 10;

/** Watches `canvas` for long presses; returns the function that stops it. */
export function watchLongPress(canvas: HTMLElement): () => void {
  let press: { timer: ReturnType<typeof setTimeout>; x: number; y: number; pointer: number } | undefined;
  const cancel = (): void => {
    if (press) clearTimeout(press.timer);
    press = undefined;
  };
  const down = (event: Event): void => {
    const e = event as PointerEvent;
    cancel();
    if (e.pointerType === "mouse") return;
    const at = { clientX: e.clientX, clientY: e.clientY };
    press = {
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      timer: setTimeout(() => {
        press = undefined;
        canvas.addEventListener("pointerup", (up) => up.stopImmediatePropagation(), { capture: true, once: true });
        canvas.dispatchEvent(new MouseEvent("contextmenu", { ...at, bubbles: true, cancelable: true }));
      }, LONG_PRESS_MS),
    };
  };
  const move = (event: Event): void => {
    const e = event as PointerEvent;
    if (press && press.pointer === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_SLOP) cancel();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", cancel);
  canvas.addEventListener("pointercancel", cancel);
  return () => {
    cancel();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", cancel);
    canvas.removeEventListener("pointercancel", cancel);
  };
}
