// Decision dialogs (UI-11, UI-12; T-111, T-111a): every decision the core raises (`decision.required`)
// has a dialog. `DIALOGS` is the registry, keyed by decision kind; the kinds the core registers are
// listed in `decision-kinds.json` and a test (and mysteries-persist's `decision_kinds`) keeps the two in
// step. A kind with no entry of its own (a content mod's) falls back to the generic dialog, which
// lists the kind's options as buttons. Each answer is a `Decide` command; the page shows the next
// open decision once the core has removed this one.
import type { ReactElement, ReactNode } from "react";
import { useLocale } from "./use-locale";
import { builders, type Command, type DecisionRow, type ResearchRow, type SessionReply, type TreasureRow } from "client-sdk";
import { english } from "i18n";
import { numberOf, partOf, turnsLeft } from "./decision-rows";
import kinds from "./decision-kinds.json";
import data from "./decisions-data.json";
import magicData from "./magic-data.json";
import screenKeys from "./screen-hotkeys.json";
import { HeroDecision, MercenaryDecision, MerchantDecision } from "./offer-dialogs";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import { Panel } from "./panel-frame";
import { ResearchCards } from "./research-cards";
import { cityLabel } from "./city-names";
import { kindName } from "./decision-names";
import type { NewsPlace } from "./turn-log";
import { nameOf } from "./unit-window";
import { ensureWizardName } from "./wizard-names";

export { numberOf, partOf, turnsLeft } from "./decision-rows";
export { HeroDecision, MercenaryDecision, MerchantDecision } from "./offer-dialogs";

const DECISION_CLASS_TOKENS = ["dialog", "decision", "notice", "treasure"] as const;

/** The component of a `spell.target` decision that names the spell (mysteries-core targeting.rs `SPELL_KEY`). */
const TARGET_SPELL_IDS = "core:target/spell";

export interface DialogProps {
  row: DecisionRow;
  ctx: PanelContext;
  gold?: number;
  goldPerTurn?: number;
  /** How the player would call a square ("near Willowmere"). */
  near?(place: NewsPlace): string;
}

/** One dialog of the registry. `modal` dialogs block the screen until answered; the others are notices the map answers. */
export interface DialogSpec {
  modal: boolean;
  View(props: DialogProps): ReactElement;
}

/** The label of an answer: the catalogue's word for it, else the option as the core named it. */
export function optionLabel(option: string): string {
  const key = (data.optionKeys as Record<string, string>)[option];
  return key ? english.t(key) : option;
}

function Deadline({ row, labels }: DialogProps & { labels?: Record<string, string> }) {
  const left = turnsLeft(row);
  if (left === undefined || left <= 0) return null;
  const defLabel = labels?.[row.default] ? english.t(labels[row.default]) : optionLabel(row.default);
  return (
    <p className="deadline" role="timer">
      {english.t("ui/decision/deadline", { left, default: defLabel })}
    </p>
  );
}

/** The answer buttons of a decision, one per option the core lists; the default is marked. */
function Answers({
  row,
  ctx,
  labels,
  shortcuts,
  disabled,
}: DialogProps & { labels?: Record<string, string>; shortcuts?: Record<string, string>; disabled?: Record<string, boolean> }) {
  return (
    <p className="answers">
      {row.options.map((option) => (
        <button
          key={option}
          type="button"
          data-answer={option}
          disabled={disabled?.[option]}
          aria-keyshortcuts={shortcuts?.[option]}
          onClick={() => void ctx.run(builders.Decide({ decision: row.id, option }))}
        >
          {labels?.[option] ? english.t(labels[option]) : optionLabel(option)}
          {option === row.default ? <small className="answer-default"> {english.t("ui/decision/default-mark")}</small> : null}
        </button>
      ))}
    </p>
  );
}

function Shell({
  row,
  ctx,
  title,
  children,
  labels,
  shortcuts,
  disabled,
}: DialogProps & {
  title: string;
  children?: ReactNode;
  labels?: Record<string, string>;
  shortcuts?: Record<string, string>;
  disabled?: Record<string, boolean>;
}) {
  return (
    <Panel
      role={DECISION_CLASS_TOKENS[0]}
      ariaModal={true}
      ariaLabel={title}
      title={title}
      className={DECISION_CLASS_TOKENS[1]}
      size="s"
      dataDecision={row.id}
      dataKind={row.kind}
      footer={
        <>
          <Answers row={row} ctx={ctx} labels={labels} shortcuts={shortcuts} disabled={disabled} />
          {ctx.message ? <p className="decision-message">{ctx.message}</p> : null}
        </>
      }
    >
      {children}
      <Deadline row={row} ctx={ctx} labels={labels} />
    </Panel>
  );
}

/** The generic dialog: the kind's name, the open options as buttons, the deadline. */
export function GenericDecision({ row, ctx }: DialogProps) {
  return (
    <Shell row={row} ctx={ctx} title={english.t("ui/decision/generic", { kind: kindName(row.kind) })}>
      {row.parts.length > 0 ? (
        <ul>
          {row.parts.map(([key, values]) => (
            <li key={key}>{english.t("ui/decision/part", { key, value: values.join(", ") })}</li>
          ))}
        </ul>
      ) : null}
    </Shell>
  );
}

/** Groups identical guardian names while preserving order of first appearance (e.g. `4× Hell Hounds`). */
export function formatGuardians(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts.entries(), ([unit, count]) =>
    count > 1 ? english.t("ui/encounter/guardian-group", { count, unit }) : unit,
  ).join(", ");
}

/** WLD-16, UI-11: the guardians' names, or "unknown" when the prompt names none; Yes fights, No leaves. */
export function EncounterDecision({ row, ctx, near }: DialogProps) {
  const guardians = partOf(row, data.guardians);
  const site = partOf(row, data.site).map(Number);
  return (
    <Shell row={row} ctx={ctx} title={english.t("ui/encounter/title")}>
      <p className="guardians">
        {guardians.length > 0 ? english.t("ui/encounter/guarded", { guardians: formatGuardians(guardians.map(nameOf)) }) : english.t("ui/encounter/unknown")}
      </p>
      {site.length === 3 && near ? <p>{english.t("ui/encounter/site", { place: near({ plane: site[0]!, x: site[1]!, y: site[2]! }) })}</p> : null}
    </Shell>
  );
}

/** CTY-18: raze or occupy the captured city. */
export function ConquestDecision({ row, ctx }: DialogProps) {
  return (
    <Shell row={row} ctx={ctx} title={english.t("ui/conquest/title")}>
      <p>{english.t("ui/conquest/prompt", { city: cityLabel(numberOf(row, data.city)) })}</p>
    </Shell>
  );
}

const MERCHANT_LABELS = { [data.answers.accept]: "ui/offer/accept", [data.answers.decline]: "ui/offer/reject" };

/** DIP-04: an AI wizard proposes a Wizard Pact or an Alliance: Accept or Decline. */
export function TreatyDecision({ row, ctx }: DialogProps) {
  const alliance = numberOf(row, data.treaty.offer) === 1;
  return (
    <Shell row={row} ctx={ctx} title={english.t("ui/treaty/title")} labels={MERCHANT_LABELS}>
      <p>{english.t(alliance ? "ui/treaty/alliance" : "ui/treaty/pact", { wizard: ensureWizardName(numberOf(row, data.treaty.from)) })}</p>
    </Shell>
  );
}

/** A spell that waits for its target: the map answers it (MAG-10), so this is a banner under the top bar, not a modal. Cancel gives the empty answer. */
export function TargetNotice({ row, ctx }: DialogProps) {
  const spell = partOf(row, TARGET_SPELL_IDS)[0];
  return (
    <div role="status" className="decision-banner" data-decision={row.id} data-kind={row.kind}>
      <p>{english.t(spell ? "ui/decision/target-banner" : "ui/decision/target-notice", { spell: spell ? nameOf(spell) : "" })}</p>
      <button type="button" onClick={() => void ctx.run(builders.Decide({ decision: row.id, option: "" }))}>
        {english.t("ui/decision/target-cancel")}
      </button>
    </div>
  );
}

/** A full vault asks where an item goes: the Armies screen answers it (ITM-05), so this is a banner too. */
export function VaultNotice({ row }: DialogProps) {
  return (
    <div role="status" className="decision-banner" data-decision={row.id} data-kind={row.kind}>
      <p>{english.t("ui/decision/vault-notice")}</p>
    </div>
  );
}

const spec = (View: DialogSpec["View"], modal = true): DialogSpec => ({ modal, View });

/** The registry: one dialog per decision kind the core registers (`decision-kinds.json`). */
export const DIALOGS: Readonly<Record<string, DialogSpec>> = {
  [data.kinds.encounter]: spec(EncounterDecision),
  [data.kinds.conquest]: spec(ConquestDecision),
  [data.kinds.merchant]: spec(MerchantDecision),
  [data.kinds.mercenary]: spec(MercenaryDecision),
  [data.kinds.hero]: spec(HeroDecision),
  [data.kinds.treaty]: spec(TreatyDecision),
  [data.kinds.target]: spec(TargetNotice, false),
  [data.kinds.vault]: spec(VaultNotice, false),
  [data.kinds.probe]: spec(GenericDecision),
};

/** Every kind the core registers, from `decision-kinds.json`. */
export const CORE_KINDS: readonly string[] = kinds.kinds;

/** The dialog of a kind: its own, else the generic one. */
export function dialogFor(kind: string): DialogSpec {
  return DIALOGS[kind] ?? spec(GenericDecision);
}

/** The kinds of the core with no dialog of their own in the registry (the test expects none). */
export function missingKinds(): string[] {
  return CORE_KINDS.filter((kind) => !(kind in DIALOGS));
}

/** The decision shown: the first modal one by ID. Notices of the other kinds show beside it. */
export function modalOf(rows: DecisionRow[]): DecisionRow | undefined {
  return [...rows].sort((a, b) => a.id - b.id).find((row) => dialogFor(row.kind).modal);
}

/** The dialogs of every open decision: the first modal one as a dialog, the others as notices. */
export function DecisionDialogs({ rows, ctx, gold, goldPerTurn, near }: { rows: DecisionRow[] } & Omit<DialogProps, "row">) {
  const first = modalOf(rows);
  const notices = rows.filter((row) => !dialogFor(row.kind).modal);
  return (
    <div id="decision-dialogs">
      {first ? dialogFor(first.kind).View({ row: first, ctx, gold, goldPerTurn, near }) : null}
      {notices.map((row) => (
        <div key={row.id}>{dialogFor(row.kind).View({ row, ctx, gold, goldPerTurn })}</div>
      ))}
    </div>
  );
}

/** What the dialogs host shows: the open decisions and the announcements the page raised. */
export interface DialogsView {
  decisions: DecisionRow[];
  notices: Notice[];
  gold?: number;
  goldPerTurn?: number;
  near?(place: NewsPlace): string;
}

/**
 * An announcement of its own (UI-11): what a cleared site held, and the next spell to research. All
 * else a turn brings is a line of the news (UX-09), which blocks nothing.
 */
export type Notice =
  | { t: "treasure"; rows: TreasureRow[] }
  | { t: "research"; wizard: number; offered: ResearchRow[]; researchIncome?: number };

/** The treasure scroll (UI-11): gold, mana, items, spell, prisoner, books and wizardTraits of the cleared site. */
export function TreasureDialog({ rows, onOk }: { rows: TreasureRow[]; onOk(): void }) {
  return (
    <Panel
      role={DECISION_CLASS_TOKENS[0]}
      ariaModal={true}
      ariaLabel={english.t("ui/treasure/title")}
      title={english.t("ui/treasure/title")}
      className={DECISION_CLASS_TOKENS[2]}
      dataNotice={DECISION_CLASS_TOKENS[3]}
      size="s"
      footer={
        <button type="button" onClick={onOk}>
          {english.t("ui/button/ok")}
        </button>
      }
    >
      {rows.length === 0 ? (
        <p className="empty-state">{english.t("ui/treasure/empty")}</p>
      ) : (
        <ul>
          {rows.map((row, i) => (
            <li key={i} data-reward={row.kind}>
              {english.t((data.rewardKeys as Record<string, string>)[row.kind] ?? data.rewardKeys.item, { amount: row.amount })}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** ECO-11: the research pick after a spell is learned, with each spell's cost and turns; Pick sends `ResearchPick`. */
export function ResearchDialog({ notice, ctx, onLater }: { notice: Extract<Notice, { t: "research" }>; ctx: PanelContext; onLater?(): void }) {
  return (
    <Panel
      role="dialog"
      className="research-dialog notice"
      dataNotice={notice.t}
      size="l"
      title={english.t("ui/research/title")}
      onClose={onLater}
      footer={
        <>
          {ctx.message ? <p className="decision-message">{ctx.message}</p> : null}
          {onLater ? (
            <button type="button" onClick={onLater}>
              {english.t("ui/button/later")}
            </button>
          ) : null}
        </>
      }
    >
      <ResearchCards
        offers={notice.offered}
        wizard={notice.wizard}
        ctx={ctx}
        rarity={(n) => english.t(magicData.rarity[n] ?? magicData.rarity[0]!)}
        researchIncome={notice.researchIncome}
      />
    </Panel>
  );
}

/** The dialogs host: decisions first, then the announcements one at a time so modals never stack over OK (T-931). */
export function DialogsViewMarkup({ view, ctx, onDismiss }: { view: DialogsView; ctx: PanelContext; onDismiss(index: number): void }) {
  useLocale();
  const notice = modalOf(view.decisions) ? undefined : view.notices[0];
  if (view.decisions.length === 0 && !notice) return null;
  return (
    <>
      <DecisionDialogs rows={view.decisions} ctx={ctx} gold={view.gold} goldPerTurn={view.goldPerTurn} near={view.near} />
      {notice ? (
        <div key={notice.t}>
          {notice.t === "treasure" ? <TreasureDialog rows={notice.rows} onOk={() => onDismiss(0)} /> : null}
          {notice.t === "research" ? <ResearchDialog notice={notice} ctx={ctx} onLater={() => onDismiss(0)} /> : null}
        </div>
      ) : null}
    </>
  );
}

export type MountedDialogs = MountedPanel<DialogsView>;

/** Mounts the dialogs in `host`. `onDismiss` drops the announcement at an index (its OK). */
export function mountDialogs(host: HTMLElement, send: (cmd: Command) => Promise<SessionReply>, onDismiss: (index: number) => void): MountedDialogs {
  host.hidden = true;
  const mounted = mountPanel<DialogsView>(
    host,
    send,
    (view, ctx) => <DialogsViewMarkup view={view} ctx={ctx} onDismiss={onDismiss} />,
    // A refusal belongs to the decision it answered, not to the next one (B-12).
    (view) => modalOf(view.decisions)?.id ?? view.notices[0]?.t,
  );
  return {
    ...mounted,
    show(next) {
      host.hidden = !next || (next.decisions.length === 0 && next.notices.length === 0);
      mounted.show(next);
    },
  };
}
