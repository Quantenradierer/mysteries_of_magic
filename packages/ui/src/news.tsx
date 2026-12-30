// The news (UX-09, UX-11, B-11): one list beside the map for everything the seat was told of, grouped
// by turn, newest first. It opens by itself when a turn brought something and never blocks play; the
// bell in the top bar opens it again. Every line has the same shape: what kind of thing, what
// happened, and "Show" when it has a place. It replaces the turn report window, the Chancellor and
// the notification history.
import { useEffect, useRef } from "react";
import { english } from "i18n";
import { Icon, iconNamed } from "./icon";
import { SkinImage, eventPictureKeys } from "./skin-image";
import { lookOf, type LogEntry } from "./turn-log";
import keys from "./screen-hotkeys.json";

const LIVE_TOKENS = ["polite"] as const;

/** The lines grouped by turn, the newest turn first; within a turn they keep the order they happened in. */
export function newsByTurn(entries: readonly LogEntry[]): { turn: number; entries: LogEntry[] }[] {
  const groups = new Map<number, LogEntry[]>();
  for (const entry of entries) groups.set(entry.turn, [...(groups.get(entry.turn) ?? []), entry]);
  return [...groups].sort(([a], [b]) => b - a).map(([turn, list]) => ({ turn, entries: list }));
}

function NewsLine({ entry, fresh, onShow }: { entry: LogEntry; fresh: boolean; onShow(entry: LogEntry): void }) {
  const look = lookOf(entry);
  const picture = entry.event ? <SkinImage className="news-picture" size={44} keys={eventPictureKeys(entry.event)} fallback={<Icon name={iconNamed(look.icon)} />} /> : <Icon name={iconNamed(look.icon)} />;
  const body = (
    <>
      <span className="news-icon">{picture}</span>
      <span className="news-text">
        <span>{entry.text}</span>
        {entry.detail ? <span className="news-detail">{entry.detail}</span> : null}
      </span>
    </>
  );
  // One shape for every line: the ones with a place are a button as a whole, with "Show" at the end.
  return (
    <li className="news-line" data-news={entry.key} data-tone={look.tone} data-fresh={fresh ? "" : undefined}>
      {entry.at ? (
        <button type="button" className="news-row" onClick={() => onShow(entry)}>
          {body}
          <span className="news-show">{english.t("ui/news/show")}</span>
        </button>
      ) : (
        <div className="news-row">{body}</div>
      )}
    </li>
  );
}

export interface NewsPanelProps {
  entries: readonly LogEntry[];
  /** The current turn: its lines are headed "This turn". */
  turn: number;
  /** The first line the player has not seen; it and the later ones are marked. */
  freshFrom?: number;
  onShow(entry: LogEntry): void;
  onClose(): void;
}

/** The panel beside the map. Not modal: the map, the sidebar and Next turn stay in use. */
export function NewsPanel({ entries, turn, freshFrom, onShow, onClose }: NewsPanelProps) {
  const groups = newsByTurn(entries);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [turn]);
  return (
    <section id="news" className="news-panel" role="region" aria-label={english.t("ui/news/title")}>
      <header className="news-head">
        <h2>{english.t("ui/news/title")}</h2>
        <button type="button" className="panel-close" aria-label={english.t("ui/button/close")} aria-keyshortcuts={keys.esc} onClick={onClose}>
          {"\u00d7"}
        </button>
      </header>
      <div className="news-body" ref={body} aria-live={LIVE_TOKENS[0]}>
        {groups.length === 0 ? <p className="empty-state">{english.t("ui/news/empty")}</p> : null}
        {groups.map((group) => (
          <section key={group.turn} className="news-turn" data-turn={group.turn}>
            <h3>{group.turn === turn ? english.t("ui/news/this-turn", { turn: group.turn }) : english.t("ui/sidebar/turn", { turn: group.turn })}</h3>
            <ul>
              {group.entries.map((entry) => (
                <NewsLine key={entry.id} entry={entry} fresh={freshFrom !== undefined && entry.id >= freshFrom} onShow={onShow} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
