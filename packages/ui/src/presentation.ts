// Event-driven presentation queue for full-screen announcements (T-114; UI-09, SYS-03, MAG-17) and
// story/ending sequences (T-114a; UI-10, WIN-04). Pure state and event decoding: no rule logic here.
import type { Event, ScoreBreakdownView, ToggleId } from "client-sdk";
import data from "./announcements-data.json";

export type AnnouncementKind = "global" | "ultimate" | "summon" | "newSpell" | "city";

export type AnnouncementItem =
  | { t: "announcement"; kind: "global"; wizard: number; spell: string; portraitKey: string }
  | { t: "announcement"; kind: "ultimate"; wizard: number; spell: string; portraitKey: string }
  | { t: "announcement"; kind: "summon"; wizard: number; spell: string; portraitKey: string }
  | { t: "announcement"; kind: "newSpell"; wizard: number; spell: string; portraitKey: string }
  | { t: "announcement"; kind: "city"; wizard: number; spell: string; city: number };

export type SequenceKind = "intro" | "conquest" | "return" | "masteryWin" | "masteryLoss" | "gameWin" | "gameLoss" | "score";

export type SequenceItem =
  | { t: "sequence"; kind: "intro" }
  | { t: "sequence"; kind: "conquest"; conqueror: number; victim: number; city: number }
  | { t: "sequence"; kind: "return"; wizard: number }
  | { t: "sequence"; kind: "masteryWin"; wizard: number; score: number; percent: number }
  | { t: "sequence"; kind: "masteryLoss"; winner: number; score: number; percent: number }
  | { t: "sequence"; kind: "gameWin"; score: number; percent: number }
  | { t: "sequence"; kind: "gameLoss"; score: number; percent: number }
  | { t: "sequence"; kind: "score"; victory: boolean; score: number; percent: number; breakdown?: ScoreBreakdownView };

export type PresentationItem = AnnouncementItem | SequenceItem;

export type Toggles = Partial<Record<ToggleId, boolean>>;

/** The project-owned placeholder portrait key for `wizard` (UI-09, design). */
export function portraitKeyFor(wizard: number): string {
  return `${data.portraitPrefix}${wizard}`;
}

/** Whether user toggles allow showing `item` (UI-09, SYS-02). Missing toggles default to on (SYS-05). */
export function announcementAllowed(item: AnnouncementItem, toggles: Toggles = {}, myWizard?: number): boolean {
  if (item.kind !== "newSpell" && myWizard !== undefined && item.wizard !== myWizard && toggles.enemy_spells === false) {
    return false;
  }
  switch (item.kind) {
    case "global":
    case "ultimate":
    case "newSpell":
      return toggles.overland_spell_events !== false;
    case "summon":
      return toggles.summoning_events !== false;
    case "city":
      return toggles.city_spell_events !== false;
  }
}

export interface EventContext {
  /** The local seat's wizard ID, used to tell own victory/defeat from rivals. */
  wizard?: number;
  /** User settings toggles (Messages / Display). */
  toggles?: Toggles;
  /** City ID when the triggering command answered a city-targeted spell. */
  cityTarget?: number;
  /** Known owner of a captured fortress city before capture, if known. */
  capturedOwner?: number;
  /** The final score's terms (WIN-05), shown with the score sequence. */
  scoreBreakdown?: ScoreBreakdownView;
}

const RETURN_SPELLS: readonly string[] = data.returnSpells;

/** Decodes one accepted reply's core events into queued announcements and sequences (UI-09, UI-10). */
export function itemsFromEvents(events: readonly Event[], ctx: EventContext = {}): PresentationItem[] {
  const out: PresentationItem[] = [];
  const toggles = ctx.toggles ?? {};
  const pushAnn = (item: AnnouncementItem): void => {
    if (announcementAllowed(item, toggles, ctx.wizard)) out.push(item);
  };

  let fortressLost = false;
  let capturedCity: { city: number; wizard: number; from: number | undefined } | undefined;
  let masteryWinner: number | undefined;
  let myGameEnd: { victory: boolean; score: number; percent: number } | undefined;
  let resolvedCity = ctx.cityTarget;

  for (const event of events) {
    if (event.kind.t === "DecisionResolved" && resolvedCity === undefined) {
      resolvedCity = cityTargetOf(event.kind.option);
    }
  }

  for (const event of events) {
    const k = event.kind;
    switch (k.t) {
      case "GlobalCast":
        pushAnn({ t: "announcement", kind: "global", wizard: k.wizard, spell: k.spell, portraitKey: portraitKeyFor(k.wizard) });
        break;
      case "UltimateCastStarted":
        pushAnn({ t: "announcement", kind: "ultimate", wizard: k.wizard, spell: k.spell, portraitKey: portraitKeyFor(k.wizard) });
        break;
      case "SpellCastDone":
        if (RETURN_SPELLS.includes(k.spell)) {
          out.push({ t: "sequence", kind: "return", wizard: k.wizard });
        } else if (k.spell.toLowerCase().includes(data.summonMarker)) {
          pushAnn({ t: "announcement", kind: "summon", wizard: k.wizard, spell: k.spell, portraitKey: portraitKeyFor(k.wizard) });
        } else if (resolvedCity !== undefined) {
          pushAnn({ t: "announcement", kind: "city", wizard: k.wizard, spell: k.spell, city: resolvedCity });
        }
        break;
      case "CityCaptured":
        capturedCity = { city: k.city, wizard: k.wizard, from: k.from ?? undefined };
        break;
      case "HookRaised":
        if (k.hook === data.fortressLostHook) fortressLost = true;
        break;
      case "VictoryMagic":
        masteryWinner = k.wizard;
        break;
      case "GameEnded":
        if (ctx.wizard === undefined || k.wizard === ctx.wizard) {
          myGameEnd = { victory: k.victory, score: Number(k.score ?? 0), percent: Number(k.percent ?? 0) };
        }
        break;
      default:
        break;
    }
  }

  if (fortressLost && capturedCity) {
    const victim = capturedCity.from ?? ctx.capturedOwner ?? (ctx.wizard !== undefined && ctx.wizard !== capturedCity.wizard ? ctx.wizard : 0);
    out.push({ t: "sequence", kind: "conquest", conqueror: capturedCity.wizard, victim, city: capturedCity.city });
  }

  if (masteryWinner !== undefined) {
    const score = myGameEnd?.score ?? 0;
    const percent = myGameEnd?.percent ?? 0;
    const won = ctx.wizard !== undefined ? masteryWinner === ctx.wizard : (myGameEnd?.victory ?? true);
    out.push(
      won
        ? { t: "sequence", kind: "masteryWin", wizard: masteryWinner, score, percent }
        : { t: "sequence", kind: "masteryLoss", winner: masteryWinner, score, percent },
    );
    out.push({ t: "sequence", kind: "score", victory: won, score, percent, breakdown: ctx.scoreBreakdown });
  } else if (myGameEnd) {
    out.push(
      myGameEnd.victory
        ? { t: "sequence", kind: "gameWin", score: myGameEnd.score, percent: myGameEnd.percent }
        : { t: "sequence", kind: "gameLoss", score: myGameEnd.score, percent: myGameEnd.percent },
    );
    out.push({ t: "sequence", kind: "score", victory: myGameEnd.victory, score: myGameEnd.score, percent: myGameEnd.percent, breakdown: ctx.scoreBreakdown });
  }

  return out;
}

/** Builds full-screen new-spell announcements for spells the wizard just learned (UI-09). */
export function newSpellItems(wizard: number, spells: readonly string[], toggles: Toggles = {}): AnnouncementItem[] {
  const out: AnnouncementItem[] = [];
  for (const spell of spells) {
    const item: AnnouncementItem = {
      t: "announcement",
      kind: "newSpell",
      wizard,
      spell,
      portraitKey: portraitKeyFor(wizard),
    };
    if (announcementAllowed(item, toggles, wizard)) out.push(item);
  }
  return out;
}

/** Extracts the city ID from a `city:<id>` decision option, or undefined. */
export function cityTargetOf(option: string): number | undefined {
  if (!option.startsWith(data.cityPrefix)) return undefined;
  const n = Number(option.slice(data.cityPrefix.length));
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** FIFO queue of announcements and story/ending sequences; one item shows at a time, all skippable. */
export class PresentationQueue {
  private readonly items: PresentationItem[] = [];
  private readonly listeners = new Set<(current: PresentationItem | undefined) => void>();

  enqueue(items: readonly PresentationItem[]): void {
    if (items.length === 0) return;
    const wasEmpty = this.items.length === 0;
    this.items.push(...items);
    if (wasEmpty) this.notify();
  }

  current(): PresentationItem | undefined {
    return this.items[0];
  }

  length(): number {
    return this.items.length;
  }

  /** Dismisses or skips the current item and moves to the next. Returns the item that was closed. */
  skip(): PresentationItem | undefined {
    const closed = this.items.shift();
    if (closed !== undefined) this.notify();
    return closed;
  }

  clear(): void {
    if (this.items.length === 0) return;
    this.items.length = 0;
    this.notify();
  }

  subscribe(listener: (current: PresentationItem | undefined) => void): () => void {
    this.listeners.add(listener);
    listener(this.current());
    return () => void this.listeners.delete(listener);
  }

  private notify(): void {
    const head = this.current();
    for (const listener of this.listeners) listener(head);
  }
}
