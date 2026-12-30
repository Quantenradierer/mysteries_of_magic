// The Hall of Fame page (T-115a, WIN-06): one entry per finished game, written from the human
// wizard's `GameEnded` reply (the score rule's score and percent). The page arms the tracker when it
// starts a game; a debug game is never armed, so it is never recorded.
import type { CoreClient, HallEntry, HallStore } from "client-sdk";
import { english } from "i18n";

/** The difficulties' names, the easiest first, as the core numbers them. */
const DIFFICULTY_KEYS = ["core/difficulty/intro", "core/difficulty/easy", "core/difficulty/normal", "core/difficulty/hard", "core/difficulty/impossible"] as const;

/** The game the page started: its human wizard, and the labels the entry shows. */
export interface FinishedGame {
  wizard: number;
  name: string;
  race: string;
  debug: boolean;
}

/**
 * Watches every reply of the core. The armed game's first `GameEnded` for its human wizard writes
 * one entry, then the tracker disarms; `onRecorded` gets the stored list.
 */
export function trackGameEnd(core: Pick<CoreClient, "onReply"> & Partial<Pick<CoreClient, "scoreBreakdown">>, store: HallStore, onRecorded: (entries: HallEntry[]) => void, today: () => string = () => new Date().toISOString()) {
  let armed: FinishedGame | null = null;
  core.onReply((reply) => {
    const game = armed;
    if (!game || reply.t !== "Ok") return;
    for (const event of reply.events) {
      const kind = event.kind;
      if (kind.t !== "GameEnded" || kind.wizard !== game.wizard) continue;
      armed = null;
      const entry: HallEntry = { name: game.name, race: game.race, score: Number(kind.score ?? 0), percent: Number(kind.percent ?? 0), turns: event.turn, date: today() };
      // The human plays seat 0 of a game the page starts.
      const terms = core.scoreBreakdown?.(0) ?? Promise.resolve(null);
      void terms.catch(() => null).then((b) => store.add(b ? { ...entry, difficulty: b.difficulty } : entry)).then(onRecorded);
      return;
    }
  });
  return {
    /** Arms the tracker for the game just started; a debug game is refused (never recorded). */
    arm(game: FinishedGame | null): void {
      armed = game && !game.debug ? game : null;
    },
  };
}

const DATE_TOKENS = ["medium"] as const;
const HALL_ROW_TOKENS = ["tr", "td"] as const;
const HALL_CELL_TOKENS = ["hall-rank", "hall-wizard", "hall-race", "hall-difficulty", "hall-turns", "hall-date", "hall-score"] as const;

function createHallRow(doc: Document): HTMLElement {
  const tr = doc.createElement(HALL_ROW_TOKENS[0]);
  for (const cls of HALL_CELL_TOKENS) {
    const td = doc.createElement(HALL_ROW_TOKENS[1]);
    td.className = cls;
    tr.append(td);
  }
  return tr;
}

const day = (iso: string | undefined): string => {
  const ms = iso === undefined ? NaN : Date.parse(iso);
  return Number.isNaN(ms) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: DATE_TOKENS[0] }).format(new Date(ms));
};

/** Fills the Hall table: one row per entry, best first. The empty text shows when there are none. */
export function renderHallList(host: HTMLElement, entries: readonly HallEntry[]): void {
  const list = host.querySelector<HTMLElement>("#hall-list")!;
  const empty = host.querySelector<HTMLElement>("#hall-empty") ?? host.querySelector<HTMLElement>("p")!;
  const table = host.querySelector<HTMLTableElement>("#hall-table");
  const template = host.querySelector<HTMLTemplateElement>("#hall-entry");
  const doc = host.ownerDocument;
  list.replaceChildren(
    ...entries.map((e, index) => {
      const tmplRow = template?.content.firstElementChild;
      const row = (tmplRow ? tmplRow.cloneNode(true) : createHallRow(doc)) as HTMLElement;
      const rank = row.querySelector<HTMLElement>(".hall-rank");
      const wizard = row.querySelector<HTMLElement>(".hall-wizard");
      const race = row.querySelector<HTMLElement>(".hall-race");
      const score = row.querySelector<HTMLElement>(".hall-score");
      const fill = (cls: string, text: string): void => {
        const cell = row.querySelector<HTMLElement>(`.${cls}`);
        if (cell) cell.textContent = text;
      };
      const level = e.difficulty === undefined ? undefined : DIFFICULTY_KEYS[e.difficulty];
      fill(HALL_CELL_TOKENS[3], level ? english.t(level) : "");
      fill(HALL_CELL_TOKENS[4], e.turns === undefined ? "" : String(e.turns));
      fill(HALL_CELL_TOKENS[5], day(e.date));
      if (rank && wizard && race && score) {
        rank.textContent = String(index + 1);
        wizard.textContent = e.name || english.t("ui/hall/unnamed");
        race.textContent = e.race;
        score.textContent = english.t("ui/hall/percent", { percent: e.percent });
      } else {
        row.textContent = english.t("ui/hall/entry", { name: e.name, race: e.race, percent: e.percent });
      }
      return row;
    }),
  );
  empty.hidden = entries.length > 0;
  if (table) table.hidden = entries.length === 0;
}
