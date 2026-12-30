// The turn status of a simultaneous game (T-049a, design): the turn, each acting seat's ready
// indicator, the countdown of the turn timer and the Ready button. `TurnStatusView` is pure markup;
// `mountTurnStatus` owns the React root. The server decides when the turn ends; this screen only
// shows what the server sent and sends the seat's Ready (`onReady`).
import { createRoot } from "react-dom/client";
import { english } from "i18n";
import { useLocale } from "./use-locale";

/** One acting seat of the turn: whether it has ended its turn. */
export interface TurnSeat {
  seat: number;
  ready: boolean;
}

/** What the screen shows. `secondsLeft` is null before the timer is known. */
export interface TurnStatusProps {
  turn: number;
  seats: TurnSeat[];
  secondsLeft: number | null;
  /** The seat this page plays, if it acts in the turn and has not yet ended it: its Ready is live. */
  canReady: boolean;
  onReady?: () => void;
}

export function TurnStatusView({ turn, seats, secondsLeft, canReady, onReady }: TurnStatusProps) {
  useLocale();
  return (
    <section>
      <h2>{english.t("ui/turn/heading", { turn })}</h2>
      <p>
        {secondsLeft === null
          ? english.t("ui/turn/timer-unknown")
          : english.t("ui/turn/timer", { seconds: secondsLeft })}
      </p>
      <ul>
        {seats.map((s) => (
          <li key={s.seat} data-ready={String(s.ready)}>
            {english.t("ui/turn/seat", { seat: s.seat })}{" "}
            <strong>{english.t(s.ready ? "ui/turn/ready" : "ui/turn/waiting")}</strong>
          </li>
        ))}
      </ul>
      <button id="join-ready" type="button" disabled={!canReady} onClick={onReady}>
        {english.t("ui/button/ready")}
      </button>
    </section>
  );
}

export interface MountedTurnStatus {
  /** Shows the turn as the server last sent it; `null` hides it (not in a simultaneous game). */
  update(state: TurnStatusProps | null): void;
}

export function mountTurnStatus(host: HTMLElement, onReady: () => void): MountedTurnStatus {
  const root = createRoot(host);
  return {
    update(state) {
      if (!state) {
        root.render(null);
        return;
      }
      root.render(<TurnStatusView {...state} onReady={onReady} />);
    },
  };
}
