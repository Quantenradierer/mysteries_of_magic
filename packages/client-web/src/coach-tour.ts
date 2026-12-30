// The first-turn tour (T-880, LP-34, B-05): the coach marks of coach-marks.ts shown one after the other,
// each beside the element it is about. Once per profile (the shown marks are kept in localStorage), off
// with the `coach_marks` setting, and never in the way: the box floats, only the box takes pointer events.
import { COACH_MARK_TOKENS, coachMarksOn, mountCoachMarks, type CoachMarkId } from "./coach-marks";

/** The profile's storage key for the marks already shown (technical, not UI text). */
const COACH_SEEN_IDS = "mysteries.coach-marks.seen";
export const COACH_SEEN_KEY = COACH_SEEN_IDS;
const UNIT_TOKENS = "px";

// A mark whose element is missing is skipped quietly. The first tip has a fallback: before a unit is picked it stands on the map.
const MAP_SELECTOR = "#map canvas";
const SELECT_UNIT_SELECTOR = ["[data-coach=\"select-unit\"]", MAP_SELECTOR];
const PRODUCTION_SELECTOR = ["[data-coach=\"production\"]"];
const RESEARCH_SELECTOR = ["[data-coach=\"research\"]"];
const END_TURN_SELECTOR = ["[data-coach=\"end-turn\"]"];
// What asks something of the player and must stay readable: the tip stands beside or above it.
const SIDEBAR_SELECTOR = ".sidebar";
const KEEP_CLEAR_SELECTOR = ".phone-next-up, .phone-stack-sheet, .decision-banner";
const ANCHORS: Record<CoachMarkId, readonly string[]> = {
  "select-unit": SELECT_UNIT_SELECTOR,
  production: PRODUCTION_SELECTOR,
  research: RESEARCH_SELECTOR,
  "end-turn": END_TURN_SELECTOR,
};

const visible = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
const findAnchor = (id: CoachMarkId): Element | undefined => {
  for (const sel of ANCHORS[id]) {
    for (const el of Array.from(document.querySelectorAll(sel))) if (visible(el)) return el;
  }
  return undefined;
};

const loadSeen = (store: Pick<Storage, "getItem">): Set<string> => {
  try {
    const raw = JSON.parse(store.getItem(COACH_SEEN_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
};

export interface CoachTour {
  /** Offers the next unseen mark (when the setting is on). */
  start(): void;
  /** Hides the current mark without remembering more marks. */
  stop(): void;
  current(): CoachMarkId | undefined;
}

/** Places the box beside its anchor, kept inside the viewport (works at 390 px). */
function place(box: HTMLElement, anchor: Element): void {
  const a = anchor.getBoundingClientRect();
  const width = Math.min(box.offsetWidth || 240, window.innerWidth - 16);
  const height = box.offsetHeight || 60;
  let left = a.left + a.width / 2 - width / 2;
  let top = a.bottom + 8;
  // A big anchor (the map) gets the tip near its lower edge, not over its middle.
  if (a.height > window.innerHeight / 2) top = a.bottom - height - 72;
  if (top + height > window.innerHeight - 8) top = Math.max(8, a.top - height - 8);
  // In the sidebar the tip stands beside it, over the map: the waiting list and the orders stay free.
  const side = anchor.closest(SIDEBAR_SELECTOR)?.getBoundingClientRect();
  if (side && side.left >= width + 16) {
    left = side.left - width - 8;
    top = Math.max(8, Math.min(a.top + a.height / 2 - height / 2, window.innerHeight - height - 8));
  }
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
  for (const el of Array.from(document.querySelectorAll(KEEP_CLEAR_SELECTOR))) {
    const r = el.getBoundingClientRect();
    if (r.height === 0 || left >= r.right || left + width <= r.left || top >= r.bottom || top + height <= r.top) continue;
    top = r.top - height - 8 >= 8 ? r.top - height - 8 : r.bottom + 8;
  }
  box.style.left = `${left}${UNIT_TOKENS}`;
  box.style.top = `${top}${UNIT_TOKENS}`;
}

export function mountCoachTour(
  host: HTMLElement,
  toggles: () => { coach_marks?: boolean } | undefined,
  store: Pick<Storage, "getItem" | "setItem"> = localStorage,
): CoachTour {
  const seen = loadSeen(store);
  const marks = mountCoachMarks(host, seen, () => {
    try {
      store.setItem(COACH_SEEN_KEY, JSON.stringify([...seen]));
    } catch {
      // A full or blocked store only means the tips may show again.
    }
  });
  const box = host.querySelector<HTMLElement>(".coach-mark")!;
  box.hidden = true;
  let anchored: Element | undefined;
  const offerNext = (): void => {
    if (!coachMarksOn(toggles() ?? {})) return marks.dismiss();
    for (const id of COACH_MARK_TOKENS) {
      if (seen.has(id)) continue;
      const anchor = findAnchor(id);
      if (!anchor) continue;
      marks.offer(id);
      anchored = anchor;
      place(box, anchor);
      return;
    }
    marks.dismiss();
  };
  // Skip dismisses (coach-marks.ts); the next mark follows. Using the pointed-at element does the same.
  box.addEventListener("click", (e) => {
    if ((e.target as Element).closest(".coach-mark-skip")) offerNext();
  });
  document.addEventListener(
    "click",
    (e) => {
      if (marks.current() && anchored && !anchored.matches(MAP_SELECTOR) && e.target instanceof Node && anchored.contains(e.target)) setTimeout(offerNext, 0);
    },
    true,
  );
  // On the map only a picked unit counts, however it was picked (map, waiting list or key): the page then shows its orders.
  new MutationObserver(() => {
    if (marks.current() === COACH_MARK_TOKENS[0] && anchored?.matches(MAP_SELECTOR) && findAnchor(COACH_MARK_TOKENS[0]) !== anchored) offerNext();
  }).observe(host, { childList: true, subtree: true });
  const replace = (): void => {
    if (marks.current() && anchored) place(box, anchored);
  };
  window.addEventListener("resize", replace);
  // The waiting list opened or closed: the tip makes room.
  document.addEventListener("toggle", replace, true);
  return { start: offerNext, stop: () => marks.dismiss(), current: marks.current };
}
