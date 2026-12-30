// Modal focus management (LP-08, T-827): while a modal dialog is open, Tab and Shift+Tab stay inside
// it, and when it closes (Escape, a button, or the host removing it) focus returns to the element that
// had it before the dialog opened. One observer on the document serves every modal screen: any
// `[role="dialog"][aria-modal="true"]` that is in the document and not hidden is a modal.

const MODAL_SELECTOR = '[role="dialog"][aria-modal="true"]';
const OBSERVED_ATTRIBUTE_TOKENS = ["hidden", "aria-modal"] as const;
export const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isOpen(el: HTMLElement): boolean {
  return el.isConnected && !el.closest("[hidden]");
}

function focusable(el: HTMLElement): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((e) => !e.closest("[hidden]") && e.getAttribute("aria-hidden") !== "true");
}

interface Entry {
  el: HTMLElement;
  opener: HTMLElement | null;
}

/**
 * Starts trapping focus in the modal dialogs of `doc`. Returns a function that stops it. The opener
 * is the element that had focus when the modal appeared; it gets focus back when the modal goes.
 */
export function installFocusTrap(doc: Document = document): () => void {
  const stack: Entry[] = [];
  // The last element focused outside every modal: what a modal that opens next returns focus to.
  let outside: HTMLElement | null = null;
  const inModal = (el: Element | null): boolean => el !== null && stack.some((e) => e.el.contains(el));

  const onFocusIn = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (target && target !== doc.body && !inModal(target) && !target.closest(MODAL_SELECTOR)) outside = target;
  };

  const sync = (): void => {
    // Modals that went away: give focus back to the one that opened them.
    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i]!;
      if (isOpen(entry.el)) continue;
      stack.splice(i, 1);
      const active = doc.activeElement;
      const lost = active === null || active === doc.body || entry.el.contains(active);
      if (lost && entry.opener?.isConnected) entry.opener.focus();
    }
    // Modals that appeared: remember the opener and move focus in.
    for (const el of Array.from(doc.querySelectorAll<HTMLElement>(MODAL_SELECTOR))) {
      if (!isOpen(el) || stack.some((e) => e.el === el)) continue;
      const active = doc.activeElement as HTMLElement | null;
      const opener = active && active !== doc.body && !el.contains(active) ? active : outside;
      stack.push({ el, opener });
      if (!el.contains(doc.activeElement)) {
        const first = focusable(el)[0];
        if (first) first.focus();
        else {
          if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
          el.focus();
        }
      }
    }
  };

  const onKeyDown = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.key !== "Tab" || stack.length === 0) return;
    const top = stack[stack.length - 1]!.el;
    const items = focusable(top);
    if (items.length === 0) {
      key.preventDefault();
      top.focus();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = doc.activeElement as HTMLElement | null;
    if (!active || !top.contains(active)) {
      key.preventDefault();
      (key.shiftKey ? last : first).focus();
    } else if (key.shiftKey && active === first) {
      key.preventDefault();
      last.focus();
    } else if (!key.shiftKey && active === last) {
      key.preventDefault();
      first.focus();
    }
  };

  const View = doc.defaultView;
  const observer = View ? new View.MutationObserver(sync) : undefined;
  observer?.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: [...OBSERVED_ATTRIBUTE_TOKENS] });
  doc.addEventListener("focusin", onFocusIn);
  doc.addEventListener("keydown", onKeyDown, true);
  sync();
  return () => {
    observer?.disconnect();
    doc.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("keydown", onKeyDown, true);
  };
}
