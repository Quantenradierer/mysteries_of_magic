// The hotseat handover screen (T-048a, design, LP-09): between local seats it hides the map until
// the next human confirms. `HandoverView` is pure markup; `mountHandover` owns the React root. The
// page decides when to show it (after a human ends the turn) and swaps the view to the next seat
// once `onContinue` fires. The screen holds no game data: it names only the seat that comes next.
import { createRoot } from "react-dom/client";
import { english } from "i18n";
import { useLocale } from "./use-locale";

/** What the screen shows: the seat that takes over, or `null` to hide the screen. */
export interface HandoverProps {
  /** The next human seat, as the seat number the core uses. */
  seat: number;
  /** The incoming wizard's display name, when known (T-828a). */
  wizardName?: string;
  /** The incoming seat's banner colour CSS value (T-828a). */
  bannerColour?: string;
  /** The human confirmed they are the next seat: the page swaps to that seat's view. */
  onContinue?: () => void;
}

export function HandoverView({ seat, wizardName, bannerColour, onContinue }: HandoverProps) {
  useLocale();
  return (
    <section className="handover-veil" data-handover="true" data-map-hidden="true">
      <div className="handover-card">
        {bannerColour ? <span className="handover-crest" style={{ background: bannerColour }} aria-hidden="true" /> : null}
        <h2>{wizardName ? english.t("ui/handover/pass-to", { name: wizardName }) : english.t("ui/handover/heading", { seat })}</h2>
        <p>{wizardName ? english.t("ui/handover/hidden-named", { name: wizardName }) : english.t("ui/handover/hidden", { seat })}</p>
        <button id="handover-continue" type="button" onClick={onContinue}>
          {wizardName ? english.t("ui/handover/continue-named", { name: wizardName }) : english.t("ui/handover/continue", { seat })}
        </button>
      </div>
    </section>
  );
}

export interface MountedHandover {
  /** Shows the handover for a seat; `null` hides it, so the map may show again. */
  update(state: HandoverProps | null): void;
}

export function mountHandover(host: HTMLElement, onContinue: () => void): MountedHandover {
  const root = createRoot(host);
  return {
    update(state) {
      if (!state) {
        root.render(null);
        return;
      }
      root.render(
        <HandoverView
          seat={state.seat}
          wizardName={state.wizardName}
          bannerColour={state.bannerColour}
          onContinue={onContinue}
        />,
      );
    },
  };
}
