// A small window over the window it belongs to (B-23): always in the middle of the screen with the rest
// dimmed, whatever the place it was opened from. It owns Escape while it is open: the window below
// gives its own Escape up (`closeKey={false}`). A press beside it closes it.
import type { ReactNode } from "react";
import { english } from "i18n";
import keys from "./screen-hotkeys.json";

/** The dimmed layer. A `ConfirmDialog` or `SubDialog` stands in its middle. */
export function SubLayer({ onClose, children }: { onClose?(): void; children: ReactNode }) {
  return (
    <div className="sub-layer" onClick={onClose ? (e) => e.target === e.currentTarget && onClose() : undefined}>
      {children}
    </div>
  );
}

export interface SubDialogProps {
  /** Machine tag for tests and styles. */
  kind: string;
  title: string;
  /** Optional picture beside the title. */
  picture?: ReactNode;
  /** The actions beside Close. */
  actions?: ReactNode;
  onClose(): void;
  children?: ReactNode;
}

/** A titled small window with Close. */
export function SubDialog({ kind, title, picture, actions, onClose, children }: SubDialogProps) {
  return (
    <SubLayer onClose={onClose}>
      <section role="dialog" aria-modal={true} aria-label={title} className="sub-dialog" data-sub={kind}>
        <header className="sub-dialog-head">
          {picture}
          <h3>{title}</h3>
        </header>
        <div className="sub-dialog-body">{children}</div>
        <footer className="sub-dialog-actions">
          {actions}
          <button type="button" aria-keyshortcuts={keys.esc} onClick={onClose}>
            {english.t("ui/button/close")}
          </button>
        </footer>
      </section>
    </SubLayer>
  );
}
