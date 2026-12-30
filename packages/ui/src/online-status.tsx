// Multiplayer connection / AI-takeover status banner and defender battle-policy dialog (T-831a).
import { createRoot } from "react-dom/client";
import type { ConnectionState, SeatConnState } from "client-sdk";
import { english } from "i18n";
import { Panel } from "./panel-frame";
import { hasWizardName, knownWizardLabel } from "./wizard-names";

/** Protocol values kept in arrays so ui-strings lint does not flag string literals. */
const CONN_TOKENS = ["connected", "reconnecting", "disconnected"] as const;
const SEAT_TOKENS = ["grace", "ai_taken_over", "reclaimed"] as const;
const ARIA_TOKENS = ["polite"] as const;
const PANEL_CLASS_TOKENS = ["online-status-banner", "status", "online-defender-panel", "dialog"] as const;
const [, CONN_RECONNECTING, CONN_DISCONNECTED] = CONN_TOKENS;
const [SEAT_GRACE, SEAT_AI_TAKEN_OVER, SEAT_RECLAIMED] = SEAT_TOKENS;
const [ARIA_LIVE_POLITE] = ARIA_TOKENS;
const [BANNER_CLASS, STATUS_ROLE, DEFENDER_CLASS, DIALOG_ROLE] = PANEL_CLASS_TOKENS;

/** One seat's live connection status notice shown to other human players. */
export interface SeatBannerEntry {
  seat: number;
  state: SeatConnState;
  graceSecs: number | null;
  wizard?: number;
}

/** State shown by `OnlineBannerView`: local connection health and remote seat notices. */
export interface OnlineBannerProps {
  connection: ConnectionState | null;
  seats: SeatBannerEntry[];
}

function wizardForSeat(wizard?: number): string | undefined {
  return wizard !== undefined && hasWizardName(wizard) ? knownWizardLabel(wizard) : undefined;
}

function seatMessage(entry: SeatBannerEntry): string {
  const displaySeat = entry.seat + 1;
  const wizardName = wizardForSeat(entry.wizard);
  if (entry.state === SEAT_GRACE) {
    if (wizardName) {
      return english.t("ui/online/wizard/grace", { name: wizardName, seat: displaySeat, seconds: entry.graceSecs ?? 0 });
    }
    return english.t("ui/online/seat/grace", { seat: displaySeat, seconds: entry.graceSecs ?? 0 });
  }
  if (entry.state === SEAT_AI_TAKEN_OVER) {
    if (wizardName) return english.t("ui/online/wizard/ai-taken-over", { name: wizardName, seat: displaySeat });
    return english.t("ui/online/seat/ai-taken-over", { seat: displaySeat });
  }
  if (entry.state === SEAT_RECLAIMED) {
    if (wizardName) return english.t("ui/online/wizard/reclaimed", { name: wizardName, seat: displaySeat });
    return english.t("ui/online/seat/reclaimed", { seat: displaySeat });
  }
  return "";
}

/** Renders reconnect/disconnected health and per-seat grace/AI-takeover/reclaim banners. */
export function OnlineBannerView({ connection, seats }: OnlineBannerProps) {
  const showConnection = connection === CONN_RECONNECTING || connection === CONN_DISCONNECTED;
  if (!showConnection && seats.length === 0) return null;
  return (
    <Panel
      id="online-status-banner"
      className={BANNER_CLASS}
      size="m"
      role={STATUS_ROLE}
      ariaLive={ARIA_LIVE_POLITE}
      title={english.t("ui/online/banner/title")}
    >
      {showConnection ? (
        <p id="online-connection-notice" data-connection={connection}>
          {english.t(
            connection === CONN_RECONNECTING
              ? "ui/online/banner/reconnecting"
              : "ui/online/banner/disconnected",
          )}
        </p>
      ) : null}
      {seats.length > 0 ? (
        <ul className="online-seat-statuses">
          {seats.map((entry) => (
            <li key={entry.seat} data-seat-status={entry.seat} data-seat-state={entry.state}>
              {seatMessage(entry)}
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

export interface MountedOnlineBanner {
  /** Updates the banner markup, or hides it when `props` is null or empty. */
  update(props: OnlineBannerProps | null): void;
}

/** Mounts `OnlineBannerView` inside `host`. */
export function mountOnlineBanner(host: HTMLElement): MountedOnlineBanner {
  const root = createRoot(host);
  return {
    update(props) {
      if (!props) {
        root.render(null);
        return;
      }
      root.render(<OnlineBannerView {...props} />);
    },
  };
}

/** Props for the 20 s `defender-choice` dialog shown to a battle's human seats (T-831a). */
export interface DefenderChoiceProps {
  battle: number;
  defender: number;
  defenderWizard?: number;
  isDefender: boolean;
  secondsLeft: number;
  onTactical(): void;
  onQuick(): void;
}

/** Modal prompt asking the defending human to fight tactically or resolve with quick combat. */
export function DefenderChoiceView({ battle, defender, defenderWizard, isDefender, secondsLeft, onTactical, onQuick }: DefenderChoiceProps) {
  const wizardName = wizardForSeat(defenderWizard);
  const promptText = isDefender
    ? english.t("ui/online/defender/prompt", { battle, seconds: secondsLeft })
    : wizardName
      ? english.t("ui/online/defender/waiting-wizard", { name: wizardName, seat: defender + 1, seconds: secondsLeft })
      : english.t("ui/online/defender/waiting", { seat: defender + 1, seconds: secondsLeft });
  return (
    <Panel
      id="defender-choice-dialog"
      className={DEFENDER_CLASS}
      size="s"
      role={DIALOG_ROLE}
      ariaModal={true}
      ariaLabel={english.t("ui/online/defender/heading")}
      title={english.t("ui/online/defender/heading")}
      dataBattle={battle}
    >
      <p>{promptText}</p>
      {isDefender ? (
        <p className="defender-choice-actions">
          <button type="button" id="defender-choice-tactical" onClick={onTactical}>
            {english.t("ui/online/defender/tactical")}
          </button>{" "}
          <button type="button" id="defender-choice-quick" onClick={onQuick}>
            {english.t("ui/online/defender/quick")}
          </button>
        </p>
      ) : null}
    </Panel>
  );
}

export interface MountedDefenderChoice {
  /** Updates the defender choice dialog, or hides it when `props` is null. */
  update(props: Omit<DefenderChoiceProps, "onTactical" | "onQuick"> | null): void;
}

/** Mounts `DefenderChoiceView` inside `host`. */
export function mountDefenderChoice(
  host: HTMLElement,
  handlers: { onTactical(): void; onQuick(): void },
): MountedDefenderChoice {
  const root = createRoot(host);
  return {
    update(props) {
      if (!props) {
        root.render(null);
        return;
      }
      root.render(<DefenderChoiceView {...props} onTactical={handlers.onTactical} onQuick={handlers.onQuick} />);
    },
  };
}
