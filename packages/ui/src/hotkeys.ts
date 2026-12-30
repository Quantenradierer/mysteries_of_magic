// Screen hotkeys by markup (UI-06, UI-04, T-115c): a button names its key in `aria-keyshortcuts`, and
// `bindHotkeys(host)` clicks it when that key goes down while `host` is on screen. The listener runs in the
// capture phase and stops the event, so a screen on top of the map (the battle) takes its keys before the
// main screen's keymap does.
import data from "./hotkeys.json";

/** The keys that are never a hotkey: they are typed into a field or belong to the browser. */
function typing(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  return el?.isContentEditable === true || data.typing.includes(el?.tagName ?? "");
}

/** The enabled button in `host` that names `key` in `aria-keyshortcuts`, if the host is shown. */
export function hotkeyTarget(host: HTMLElement, key: string): HTMLElement | undefined {
  if (!host.isConnected || host.closest(data.hidden)) return undefined;
  const wanted = key.toLowerCase();
  for (const el of Array.from(host.querySelectorAll<HTMLElement>(data.selector))) {
    const names = (el.getAttribute(data.attribute) ?? "").toLowerCase().split(/\s+/);
    if (names.includes(wanted) && !(el as HTMLButtonElement).disabled) return el;
  }
  return undefined;
}

/** Listens on the window for the keys `host`'s buttons name; returns the function that stops it. */
export function bindHotkeys(host: HTMLElement): () => void {
  const onKey = (event: KeyboardEvent): void => {
    // A window on top took the key already: one press closes one window.
    if (event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== data.escape && typing(event.target)) return;
    const button = hotkeyTarget(host, event.key);
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    button.click();
  };
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
