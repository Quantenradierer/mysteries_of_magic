// Shared Yes / No confirmation dialog (UI-06, T-115d): guards destructive or irreversible actions
// (Disband, sell building, cancel enchantment, quit) before the command runs.
import { useEffect } from "react";
import { english } from "i18n";
import keys from "./screen-hotkeys.json";

export interface ConfirmDialogProps {
  /** Machine tag for tests (`disband`, `sell`, `cancel-enchantment`, `quit`). */
  kind: string;
  /** Already-translated confirmation prompt. */
  prompt: string;
  onConfirm(): void;
  onCancel(): void;
}

/** A Yes / No confirmation dialog; Escape or clicking the backdrop clicks No. */
export function ConfirmDialog({ kind, prompt, onConfirm, onCancel }: ConfirmDialogProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== keys.esc) return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  return (
    <div
      className="confirm-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <section role="dialog" aria-modal={true} aria-label={english.t("ui/confirm/title")} className="confirm-dialog" data-confirm={kind}>
        <h3>{english.t("ui/confirm/title")}</h3>
        <p>{prompt}</p>
        <p>
          <button type="button" className="danger" onClick={onConfirm}>
            {english.t("ui/confirm/yes")}
          </button>{" "}
          <button type="button" aria-keyshortcuts={keys.esc} title={`${english.t("ui/confirm/no")} (${keys.esc})`} onClick={onCancel}>
            {english.t("ui/confirm/no")}
          </button>
        </p>
      </section>
    </div>
  );
}
