// The panel stack (T-872, UI-02, UI-04): the top-bar screens are one layer of mutually exclusive
// tabs — opening one closes the others, Escape or the active tab's button closes it — and the
// mandatory decisions (research pick, offers, level-ups) queue above that layer: while one is open
// the panel hotkeys do nothing and Escape does not dismiss the decision. Focus stays in the top
// layer and returns to the opener when it goes (LP-08, reusing `focus-trap.ts` for Tab).
import { installFocusTrap } from "./focus-trap";

/** The top-bar screens that open a panel: Game, Spells, Armies, Cities, Magic, Info and Plane. */
export type PanelId = "game" | "spells" | "armies" | "cities" | "magic" | "info" | "plane";

/** The state of the stack: which panel is open and whether a mandatory decision sits above it. */
export interface PanelStackState {
  /** The open top-bar panel, if any (at most one). */
  open?: PanelId;
  /** Whether a mandatory decision is open above the panels. */
  decisionOpen: boolean;
}

/** What the stack tells its owner when the state changes. */
export interface PanelStackHooks {
  /** A panel was opened (the previous one, if any, is closed). */
  onOpen?(panel: PanelId): void;
  /** The open panel was closed (Escape or the active tab's button). */
  onClose?(): void;
}

/**
 * One layer of top-bar panels above the map, with the mandatory decisions queued on top.
 * Pure state: no DOM, so the rules are testable in Node; `withFocus` adds the focus side.
 */
export class PanelStack {
  private current: PanelId | undefined;
  private decisionOpen = false;
  private subviews: Array<() => void> = [];

  constructor(private hooks: PanelStackHooks = {}) {}

  /** The current state (a copy). */
  state(): PanelStackState {
    return { open: this.current, decisionOpen: this.decisionOpen };
  }

  /** The open panel, if any. */
  get openPanel(): PanelId | undefined {
    return this.current;
  }

  /** Whether a mandatory decision is open above the panels. */
  get hasDecision(): boolean {
    return this.decisionOpen;
  }

  /** Number of nested subviews registered on the active panel. */
  get subviewDepth(): number {
    return this.subviews.length;
  }

  /** Registers a nested subview close callback above the open panel (ignored when closed). */
  pushSubview(onClose: () => void): void {
    if (this.current === undefined) return;
    this.subviews.push(onClose);
  }

  /** Pops and invokes the innermost nested subview close handler, if any. */
  popSubview(): boolean {
    const handler = this.subviews.pop();
    if (!handler) return false;
    handler();
    return true;
  }

  /** Clears any registered subview handlers without invoking them. */
  clearSubviews(): void {
    this.subviews.length = 0;
  }

  /**
   * Opens `panel`, closing whatever else was open (the top-bar screens are mutually exclusive).
   * Clicking the active panel closes it instead. A mandatory decision does not stop a click from
   * switching panels — only the hotkeys are ignored while one is open.
   */
  open(panel: PanelId): void {
    if (this.current === panel) {
      this.close();
      return;
    }
    this.subviews.length = 0;
    const previous = this.current;
    this.current = panel;
    if (previous !== undefined) this.hooks.onClose?.();
    this.hooks.onOpen?.(panel);
  }

  /** Closes the open panel, if any, clearing any nested subviews. */
  close(): void {
    this.subviews.length = 0;
    if (this.current === undefined) return;
    this.current = undefined;
    this.hooks.onClose?.();
  }

  /**
   * Escape on the top layer: steps out of the innermost nested subview first, otherwise closes
   * the open panel. A mandatory decision is not dismissed by Escape, and stays above the panel.
   */
  escape(): void {
    if (this.popSubview()) return;
    this.close();
  }

  /**
   * Whether a panel hotkey (F1–F9, S, M, …) may run: no, while a mandatory decision is open.
   */
  hotkeyAllowed(): boolean {
    return !this.decisionOpen;
  }

  /** A mandatory decision opened above the panels (the queue keeps them in order). */
  decisionOpened(): void {
    this.decisionOpen = true;
  }

  /** The top decision was answered or dismissed: the next one in the queue, if any, stays open. */
  decisionClosed(remaining: number): void {
    this.decisionOpen = remaining > 0;
  }

  /** Forgets everything (a new game or a load). */
  reset(): void {
    this.subviews.length = 0;
    this.current = undefined;
    this.decisionOpen = false;
  }
}

/**
 * The focus side of the stack (LP-08): while a panel is open, focus stays in its host and returns
 * to the element that had it when the panel opened. Tab itself is trapped by `installFocusTrap`
 * (the host carries `role="dialog" aria-modal="true"`); this remembers the opener and hands focus
 * back. The top bar stays reachable: it is above the backdrop, not behind it.
 */
const PANEL_SELECTOR = "[data-panel]";

export function withFocus(stack: PanelStack, doc: Document = document): () => void {
  let opener: HTMLElement | null = null;
  const untrap = installFocusTrap(doc);
  const originalOpen = stack.open.bind(stack);
  const originalClose = stack.close.bind(stack);
  stack.open = (panel) => {
    if (stack.openPanel === panel) {
      // The active tab closes: just go.
      stack.close();
      return;
    }
    const active = doc.activeElement as HTMLElement | null;
    if (stack.openPanel === undefined || !active?.closest(PANEL_SELECTOR)) {
      opener = active && active !== doc.body ? active : null;
    }
    originalOpen(panel);
  };
  stack.close = () => {
    originalClose();
    if (opener?.isConnected) opener.focus();
    opener = null;
  };
  return untrap;
}
