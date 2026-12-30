// "Waiting for you" (UX-01): what still needs the player before the turn ends, each line leading
// straight to its place, and the button that says what is next. The page reads the facts from the
// core's views; this file only orders and words them. Ending the turn is always possible.
import type { CityLedgerRow, DecisionRow, Piece, SpellsView } from "client-sdk";
import { english } from "i18n";
import data from "./decisions-data.json";
import look from "./waiting-data.json";
import { Icon, iconNamed } from "./icon";
import { nameOf } from "./unit-window";

const WAITING_KIND_TOKENS = ["target", "vault", "research", "city", "cities", "units"] as const;
export type WaitingKind = (typeof WAITING_KIND_TOKENS)[number];

/** One line of the list. */
export interface WaitingItem {
  kind: WaitingKind;
  /** The city the line leads to. */
  city?: number;
  /** What it is about ("Willowmere"), and what it needs ("Choose what to build"). */
  title: string;
  need: string;
  /** What the button calls it, after "Next up". */
  next: string;
  /** For units: how many can move, and the stacks they stand in. */
  units?: number[];
}

/** Work that goes on by itself: the quiet lines under the list (research now, casting beside it). */
export interface ProgressLine {
  kind: "research" | "casting";
  title: string;
  turns?: number | null;
  /** The mana paid so far and the whole price: the bar under a spell being cast (UX-04). */
  spent?: number;
  cost?: number;
}

/** The finished spell that waits for the player to aim it (UX-04). */
export interface Aim {
  decision: number;
  spell: string;
  rule: string;
}

export interface WaitingFacts {
  decisions: readonly DecisionRow[];
  book?: SpellsView | null;
  cities: readonly Pick<CityLedgerRow, "id" | "name" | "mine" | "outpost" | "build">[];
  /** The seat's units with moves left and no order, in the order "Next unit" visits them. */
  units: readonly number[];
  /** The Grand Vizier picks what idle cities build, so they do not wait. */
  vizier?: boolean;
}

/** How many idle cities get a line of their own before they fold into one. */
const CITY_LINES = 3;
const KIND_ICONS: Record<WaitingKind | ProgressLine["kind"], string> = look.icons;

/** What waits for the player, the most pressing first. */
export function waitingItems(facts: WaitingFacts): WaitingItem[] {
  const out: WaitingItem[] = [];
  const open = (kind: string): boolean => facts.decisions.some((d) => d.kind === kind);
  const target = facts.book?.target;
  if (target || open(data.kinds.target)) {
    out.push({ kind: "target", title: target ? nameOf(target.spell) : english.t("ui/waiting/spell"), need: english.t("ui/waiting/target"), next: english.t("ui/waiting/next-target") });
  }
  if (open(data.kinds.vault)) out.push({ kind: "vault", title: english.t("ui/waiting/item"), need: english.t("ui/waiting/vault"), next: english.t("ui/waiting/item") });
  if (facts.book && !facts.book.researching && facts.book.offered.length > 0) {
    out.push({ kind: "research", title: english.t("ui/waiting/research"), need: english.t("ui/waiting/research-need"), next: english.t("ui/waiting/research") });
  }
  const idle = facts.vizier ? [] : facts.cities.filter((c) => c.mine && !c.outpost && c.build === null).sort((a, b) => a.id - b.id);
  const own = idle.length > CITY_LINES ? idle.slice(0, CITY_LINES - 1) : idle;
  for (const c of own) {
    const name = c.name ?? english.t("ui/city/title", { id: c.id });
    out.push({ kind: "city", city: c.id, title: name, need: english.t("ui/waiting/city"), next: english.t("ui/waiting/next-city", { name }) });
  }
  if (own.length < idle.length) {
    const rest = english.t("ui/waiting/more-cities", { count: idle.length - own.length });
    out.push({ kind: "cities", title: rest, need: english.t("ui/waiting/city"), next: rest });
  }
  if (facts.units.length > 0) {
    out.push({
      kind: "units",
      units: [...facts.units],
      title: facts.units.length === 1 ? english.t("ui/waiting/unit") : english.t("ui/waiting/units", { count: facts.units.length }),
      need: english.t("ui/waiting/units-need"),
      next: english.t("ui/waiting/next-unit"),
    });
  }
  return out;
}

/** The research and casting lines of the seat's spellbook. */
export function progressLines(book: SpellsView | null | undefined): ProgressLine[] {
  const out: ProgressLine[] = [];
  if (book?.researching) out.push({ kind: "research", title: nameOf(book.researching), turns: book.research_turns });
  // A finished spell that waits for its target stands in the list above, not here as well.
  if (book?.casting && !book.target) out.push({ kind: "casting", title: nameOf(book.casting), turns: book.cast_turns, spent: book.cast_spent, cost: book.cast_cost });
  return out;
}

/** The line the button leads to: the first one that is not just the stack the player already has in hand. */
export function nextUp(items: readonly WaitingItem[] | undefined, stack: readonly Pick<Piece, "id">[] = []): WaitingItem | undefined {
  const inHand = new Set(stack.map((p) => p.id));
  return items?.find((item) => item.kind !== "units" || (item.units ?? []).some((id) => !inHand.has(id)));
}

/** The list above Next turn. Closed to its heading while a stack is selected, so the orders keep their room. */
export function WaitingList({ items, disabled, compact, onOpen }: { items: readonly WaitingItem[]; disabled?: boolean; compact?: boolean; onOpen(item: WaitingItem): void }) {
  if (items.length === 0) return null;
  return (
    <details className="waiting" key={compact ? 1 : 0} open={!compact}>
      <summary>
        <span className="waiting-title">{english.t("ui/waiting/title")}</span> <span className="waiting-count">{items.length}</span>
      </summary>
      <ul>
        {items.map((item) => (
          <li key={`${item.kind}${item.city ?? ""}`}>
            <button type="button" className="waiting-row" data-waiting={item.kind} data-city={item.city} disabled={disabled} onClick={() => onOpen(item)}>
              <Icon name={iconNamed(KIND_ICONS[item.kind])} />
              <span className="waiting-what">
                <span>{item.title}</span>
                <span className="waiting-need">{item.need}</span>
              </span>
              <span className="waiting-go" aria-hidden="true">
                {"\u203a"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What goes on by itself, one quiet line each; a click opens the spellbook. A spell shows how much of it is paid and can be stopped. */
export function ProgressList({ lines, disabled, onOpen, onCancel }: { lines: readonly ProgressLine[]; disabled?: boolean; onOpen(): void; onCancel?(): void }) {
  if (lines.length === 0) return null;
  return (
    <ul className="progress-lines">
      {lines.map((line) => {
        const cost = line.cost ?? 0;
        const pct = cost > 0 ? Math.max(0, Math.min(100, Math.round(((line.spent ?? 0) / cost) * 100))) : undefined;
        return (
          <li key={line.kind}>
            <button type="button" className="progress-line" data-progress={line.kind} disabled={disabled} onClick={onOpen}>
              <Icon name={iconNamed(KIND_ICONS[line.kind])} />
              <span className="progress-title">{line.title}</span>
              {typeof line.turns === "number" ? <span className="progress-turns">{line.turns === 1 ? english.t("ui/waiting/turn") : english.t("ui/waiting/turns", { turns: line.turns })}</span> : null}
            </button>
            {pct !== undefined ? (
              <div className="progress-cast">
                <div className="research-progress" role="progressbar" aria-label={english.t("ui/spells/cast-progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div className="research-progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="progress-mana">{english.t("ui/cast/mana", { spent: line.spent ?? 0, cost })}</span>
                {onCancel ? (
                  <button type="button" className="progress-cancel" disabled={disabled} onClick={onCancel}>
                    {english.t("ui/cast/cancel")}
                  </button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const AIM_KEYS: Record<string, string> = {
  "own-unit": "ui/cast/aim/own-unit",
  "enemy-unit": "ui/cast/aim/enemy-unit",
  unit: "ui/cast/aim/unit",
  "own-city": "ui/cast/aim/own-city",
  "enemy-city": "ui/cast/aim/enemy-city",
  city: "ui/cast/aim/city",
  tile: "ui/cast/aim/tile",
};
const WIZARD_RULE_TOKENS = ["wizard"] as const;

/** What an aimed spell asks for: "Click one of your units on the map." */
export function aimText(rule: string): string {
  if (aimsAtWizard(rule)) return english.t("ui/cast/aim/wizard");
  return english.t(AIM_KEYS[rule] ?? "ui/cast/aim/tile");
}

/** A spell aimed at a wizard is answered on the Wizards screen, not on the map. */
export const aimsAtWizard = (rule: string): boolean => rule.endsWith(WIZARD_RULE_TOKENS[0]);

/** The banner over the map while a finished spell waits for its target (UX-04). The map stays free under it. */
export function AimBanner({ aim, disabled, onWizards, onLater, onCancel }: { aim: Aim; disabled?: boolean; onWizards(): void; onLater(): void; onCancel(): void }) {
  return (
    <section id="aim-banner" className="aim-banner" role="status">
      <Icon name={iconNamed(KIND_ICONS.casting)} />
      <p>
        <strong>{english.t("ui/cast/ready", { spell: nameOf(aim.spell) })}</strong> <span>{aimText(aim.rule)}</span>
      </p>
      <div className="aim-actions" role="group">
        {aimsAtWizard(aim.rule) ? (
          <button type="button" className="primary" disabled={disabled} onClick={onWizards}>
            {english.t("ui/top/wizards")}
          </button>
        ) : null}
        <button type="button" disabled={disabled} onClick={onLater}>
          {english.t("ui/cast/later")}
        </button>
        <button type="button" disabled={disabled} onClick={onCancel}>
          {english.t("ui/spells/cancel-cast")}
        </button>
      </div>
    </section>
  );
}
