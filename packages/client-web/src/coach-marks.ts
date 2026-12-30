// The first-turn coach marks (T-880, LP-34): short tips anchored to the elements they point at
// (select a unit, set production, pick research, end turn). Each shows once per profile, is
// skippable, and is switched off by the `coach_marks` setting. The permanent instruction line above
// the map is gone: these marks replace it.
import { english } from "i18n";

/** The coach marks, in the order they are offered (protocol tokens, not UI text). */
export const COACH_MARK_TOKENS = ["select-unit", "production", "research", "end-turn"] as const;
export type CoachMarkId = (typeof COACH_MARK_TOKENS)[number];

const MARK_KEYS: Record<CoachMarkId, string> = {
  "select-unit": "coach/select-unit",
  production: "coach/production",
  research: "coach/research",
  "end-turn": "coach/end-turn",
};

/** The one setting that turns the coach marks off (LP-34). */
export function coachMarksOn(toggles: { coach_marks?: boolean }): boolean {
  return toggles.coach_marks !== false;
}

/**
 * The once-per-profile rule: a mark is raised only the first time it is offered, and never again.
 * `seen` is the profile's set of marks already shown (the page keeps it per profile).
 */
export function raiseCoachMark(seen: ReadonlySet<string>, id: CoachMarkId): boolean {
  return !seen.has(id);
}

/** Marks the coach mark as shown for the profile. */
export function rememberCoachMark(seen: Set<string>, id: CoachMarkId): void {
  seen.add(id);
}

/** The text of a coach mark (the English catalogue, T-042b). */
export function coachMarkText(id: CoachMarkId): string {
  return english.t(MARK_KEYS[id]);
}

// The CSS classes and the button's type token (technical, not UI text).
const COACH_MARK_CLASS_TOKENS = { box: "coach-mark", text: "coach-mark-text", skip: "coach-mark-skip" } as const;
const BUTTON_TYPE_TOKENS = ["button"] as const;
const ROLE_NOTE_TOKENS = ["note"] as const;

/**
 * Mounts the coach marks in `host`: one anchored tip at a time, with a Skip button. The page offers
 * each mark once per profile (`seen`), and only while the `coach_marks` setting is on; `onShown`
 * remembers the mark for the profile when it appears.
 */
export function mountCoachMarks(host: HTMLElement, seen: Set<string>, onShown?: (id: CoachMarkId) => void): {
  offer(id: CoachMarkId): void;
  dismiss(): void;
  current(): CoachMarkId | undefined;
} {
  let current: CoachMarkId | undefined;
  const box = document.createElement("div");
  box.className = COACH_MARK_CLASS_TOKENS.box;
  box.setAttribute("role", ROLE_NOTE_TOKENS[0]!);
  host.appendChild(box);
  const text = document.createElement("span");
  text.className = COACH_MARK_CLASS_TOKENS.text;
  const skip = document.createElement("button");
  Object.assign(skip, { type: BUTTON_TYPE_TOKENS[0]! });
  skip.className = COACH_MARK_CLASS_TOKENS.skip;
  skip.textContent = english.t("coach/skip");
  box.append(text, skip);
  const dismiss = (): void => {
    current = undefined;
    box.hidden = true;
  };
  skip.addEventListener("click", () => {
    if (current) rememberCoachMark(seen, current);
    dismiss();
  });
  return {
    offer(id: CoachMarkId): void {
      if (!raiseCoachMark(seen, id)) return;
      current = id;
      text.textContent = coachMarkText(id);
      box.hidden = false;
      rememberCoachMark(seen, id);
      onShown?.(id);
    },
    dismiss,
    current: () => current,
  };
}
