// The Wizards screen (UX-07; UI-08, DIP-03, DIP-12, WIN-07): the seat's own wizard first, then every
// wizard it has met, each with the relation, the treaty, its strength and what is known of it, and
// the power of all of them over time. Talk opens diplomacy. It takes over the rivals of the Magic
// screen, the Mirror, the Astrologer and the Historian. What the seat cannot know says "Unknown".
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { builders, type AstroRow, type Command, type DisplaySettings, type HistoryView, type MagicView, type RivalView, type SessionReply } from "client-sdk";
import { useLocale } from "./use-locale";
import { english } from "i18n";
import data from "./advisors-data.json";
import { Marker, SERIES_DASHES, markerOf } from "./chart-marks";
import magicData from "./magic-data.json";
import { bannerColour } from "./palette";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import { Panel } from "./panel-frame";
import { PortraitFrame } from "./portrait";
import { realmSlug } from "./research-cards";
import { SkinImage, strangerPortraitKey, wizardFaceKeys } from "./skin-image";
import { targetOption } from "./spells-screen";
import { nameOf } from "./unit-window";
import { knownWizardLabel, wizardBanner, wizardLabel } from "./wizard-names";

const SECTION_TOKENS = ["you", "strength", "graph"] as const;
const WIZARD_RULE_TOKENS = ["enemy-wizard"] as const;
/** The part a function key asks for: F9 the seat's own wizard, F5 the strengths, F4 the graph. */
export type WizardsSection = (typeof SECTION_TOKENS)[number];
export const WIZARDS_SECTION = { you: SECTION_TOKENS[0], strength: SECTION_TOKENS[1], graph: SECTION_TOKENS[2] } as const;

export interface WizardsView {
  magic: MagicView;
  strengths: AstroRow[];
  history: HistoryView | null;
  /** The records of the seat's own heroes. */
  heroes: string[];
  /** How many wizards of this world the seat has not met. */
  unmet: number;
  section?: WizardsSection;
  /** A finished spell that waits for the wizard it strikes (MAG-10): the rivals offer themselves as targets. */
  target?: { decision: number; spell: string };
}

export interface WizardsHooks {
  onTalk(wizard: number): void;
  onClose?(): void;
  palette?(): DisplaySettings["palette"] | undefined;
}

const TRAIT_TOKENS = ["ui/wizards/trait/"] as const;

/** A rival's character or goal in words; a mod's own id reads as a name. */
function traitName(id: string): string {
  const key = `${TRAIT_TOKENS[0]}${id}`;
  return english.has(key) ? english.t(key) : nameOf(id);
}

type Known = Pick<RivalView, "books" | "wizardTraits" | "heroes" | "fame"> & { gold?: number; mana?: number; skill?: number; personality?: string | null; objective?: number | null; dp?: number };

function colourOf(wizard: number, palette?: DisplaySettings["palette"]): string {
  const banner = wizardBanner(wizard);
  return bannerColour(banner ?? { index: wizard, colour: data.colours[wizard % data.colours.length]! }, palette);
}

/** A wizard's face with its banner's colour. */
export function WizardFace({ id, size, banner }: { id: number; size: number; banner?: number }): ReactElement {
  const own = wizardBanner(id);
  return (
    <span className="rival-portrait-wrap">
      <SkinImage className="rival-portrait" size={size} keys={[...wizardFaceKeys(id, wizardLabel(id)), strangerPortraitKey(id)]} fallback={<PortraitFrame index={id} size={size} />} />
      <span className="rival-crest" data-banner={banner ?? own?.index ?? id % 5} style={own ? { backgroundColor: own.colour } : undefined} aria-hidden="true" />
    </span>
  );
}

const BARS: { label: string; pick(row: AstroRow): number }[] = [
  { label: "ui/astrologer/army", pick: (r) => r.army },
  { label: "ui/astrologer/power", pick: (r) => r.power },
  { label: "ui/astrologer/research", pick: (r) => r.research },
];

function Strengths({ row, all, colour }: { row: AstroRow | undefined; all: AstroRow[]; colour: string }) {
  return (
    <dl className="wizard-strengths">
      {BARS.map(({ label, pick }) => {
        const most = Math.max(1, ...all.map(pick));
        return (
          <div key={label}>
            <dt>{english.t(label)}</dt>
            <dd>
              {row ? (
                <>
                  <span className="wizard-bar" aria-hidden="true">
                    <span style={{ width: `${(Math.max(0, pick(row)) / most) * 100}%`, background: colour }} />
                  </span>
                  <span className="stat-num">{pick(row)}</span>
                </>
              ) : (
                english.t("ui/wizards/unknown")
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Facts({ known }: { known: Known }) {
  const none = english.t("ui/magic/none");
  const unknown = english.t("ui/wizards/unknown");
  const list = (records: string[]): string => records.map(nameOf).join(", ") || none;
  // The view gives the goal as its position in the ruleset's list; a goal the list lacks is not shown.
  const objective = typeof known.objective === "number" ? data.objectives[known.objective] : undefined;
  const rows: [string, ReactNode][] = [
    ["ui/wizards/gold", known.gold ?? unknown],
    ["ui/wizards/mana", known.mana ?? unknown],
    ["ui/wizards/fame", known.fame],
    ...(known.skill === undefined ? [] : ([["ui/wizards/skill", known.skill]] as [string, ReactNode][])),
    ["ui/wizards/wizardTraits", list(known.wizardTraits)],
    ["ui/wizards/heroes", list(known.heroes)],
    ...(known.personality ? ([["ui/wizards/personality", traitName(known.personality)]] as [string, ReactNode][]) : []),
    ...(objective ? ([["ui/wizards/objective", traitName(objective)]] as [string, ReactNode][]) : []),
    ...(known.dp === undefined ? [] : ([["ui/wizards/relation", known.dp > 0 ? `+${known.dp}` : known.dp]] as [string, ReactNode][])),
  ];
  return (
    <dl className="wizard-facts">
      <div>
        <dt>{english.t("ui/wizards/books")}</dt>
        <dd>
          {known.books.length === 0
            ? none
            : known.books.map(([realm, n]) => (
                <span key={realm} className="magic-book-pill" data-realm={realmSlug(realm)}>
                  {nameOf(realm)} {n}
                </span>
              ))}
        </dd>
      </div>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{english.t(label)}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const W = 640;
const H = 180;

/** Each known wizard's power per turn as one line, told apart by colour, dash and end mark. */
export function PowerGraph({ history, palette }: { history: HistoryView | null; palette?: DisplaySettings["palette"] }): ReactElement {
  const series = (history?.series ?? []).filter((s) => s.points.length > 0);
  if (series.length === 0) return <p className="empty-state">{english.t("ui/historian/none")}</p>;
  const all = series.flatMap((s) => s.points);
  const first = Math.min(...all.map(([turn]) => turn));
  const last = Math.max(first + 1, ...all.map(([turn]) => turn));
  const top = Math.max(1, ...all.map(([, power]) => power));
  const x = (turn: number): number => 8 + ((turn - first) / (last - first)) * (W - 16);
  const y = (power: number): number => H - 8 - (power / top) * (H - 16);
  const name = (s: { wizard: number; mine: boolean }): string => (s.mine ? english.t("ui/wizards/you-named", { name: knownWizardLabel(s.wizard) }) : knownWizardLabel(s.wizard));
  return (
    <figure className="power-graph">
      <div className="power-graph-plot">
        <span className="power-graph-top stat-num">{top}</span>
        <svg role="img" aria-label={english.t("ui/historian/chart")} viewBox={`0 0 ${W} ${H}`}>
          <line className="power-graph-base" x1={0} x2={W} y1={H - 8} y2={H - 8} />
          {series.map((s) => {
            const end = s.points[s.points.length - 1]!;
            return (
              <g key={s.wizard} data-wizard={s.wizard}>
                <polyline fill={data.noFill} stroke={colourOf(s.wizard, palette)} strokeWidth={s.mine ? 3 : 2} strokeDasharray={SERIES_DASHES[s.wizard % SERIES_DASHES.length] || undefined} points={s.points.map(([turn, power]) => `${x(turn)},${y(power)}`).join(" ")} />
                <Marker kind={markerOf(s.wizard)} x={x(end[0])} y={y(end[1])} r={5} colour={colourOf(s.wizard, palette)} />
              </g>
            );
          })}
        </svg>
        <span className="power-graph-from">{english.t("ui/sidebar/turn", { turn: first })}</span>
        <span className="power-graph-to">{english.t("ui/sidebar/turn", { turn: last })}</span>
      </div>
      <figcaption>
        <ul className="advisor-legend">
          {series.map((s) => (
            <li key={s.wizard} data-wizard={s.wizard}>
              <svg aria-hidden="true" className="legend-key" width={36} height={12}>
                <line x1={0} y1={6} x2={26} y2={6} stroke={colourOf(s.wizard, palette)} strokeWidth={2.5} strokeDasharray={SERIES_DASHES[s.wizard % SERIES_DASHES.length] || undefined} />
                <Marker kind={markerOf(s.wizard)} x={30} y={6} colour={colourOf(s.wizard, palette)} />
              </svg>{" "}
              {name(s)} <span className="stat-num">{s.points[s.points.length - 1]![1]}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

/** A rival's standing: gone, or its treaty and mood toward the seat. */
function Standing({ rival }: { rival: RivalView }) {
  if (rival.defeated) return <span className="gem">{english.t("ui/wizards/defeated")}</span>;
  return (
    <>
      <span className="gem" data-treaty={rival.treaty}>
        {english.t(magicData.treaty[rival.treaty] ?? magicData.treaty[0]!)}
      </span>
      <span className="rival-mood" data-mood={rival.mood}>
        {english.t(magicData.mood[rival.mood] ?? magicData.mood[2]!)}
      </span>
      {rival.banished ? <span className="gem">{english.t("ui/wizards/banished")}</span> : null}
    </>
  );
}

function WizardRow({ id, banner, title, standing, casting, strength, known, open, own, actions }: { id: number; banner?: number; title: string; standing?: ReactNode; casting?: string; strength: ReactNode; known: Known; open?: boolean; own?: boolean; actions?: ReactNode }) {
  return (
    <li className="wizard-row rival-card" data-wizard={id}>
      <div className="wizard-row-main">
        <WizardFace id={id} size={56} banner={banner} />
        <div className="wizard-row-who">
          <h3>{title}</h3>
          {standing ? <div className="rival-badges">{standing}</div> : null}
          {casting ? <p className="rival-casting">{casting}</p> : null}
        </div>
        {strength}
        {actions ? <div className="wizard-row-actions">{actions}</div> : null}
      </div>
      <details open={open}>
        <summary>{english.t(own ? "ui/wizards/own-details" : "ui/wizards/details")}</summary>
        <Facts known={known} />
      </details>
    </li>
  );
}

export function WizardsScreenView({ view, ctx, hooks }: { view: WizardsView; ctx: PanelContext; hooks: WizardsHooks }): ReactElement {
  useLocale();
  const { magic, strengths } = view;
  const palette = hooks.palette?.();
  const graph = useRef<HTMLElement>(null);
  useEffect(() => {
    if (view.section === WIZARDS_SECTION.graph) graph.current?.scrollIntoView?.();
  }, [view.section]);
  const strengthOf = (id: number) => <Strengths row={strengths.find((r) => r.wizard === id)} all={strengths} colour={colourOf(id, palette)} />;
  return (
    <Panel
      role="region"
      id="wizards-screen"
      className="wizards-panel"
      size="l"
      title={english.t("ui/wizards/title")}
      onClose={hooks.onClose}
      footer={
        <>
          {hooks.onClose ? (
            <button type="button" onClick={hooks.onClose}>
              {english.t("ui/button/ok")}
            </button>
          ) : null}
          {ctx.message ? <p id="wizards-message">{ctx.message}</p> : null}
        </>
      }
    >
      {view.target ? <p className="wizards-aim" role="status">{english.t("ui/wizards/aim", { spell: nameOf(view.target.spell) })}</p> : null}
      <ul className="wizard-rows">
        <WizardRow
          id={magic.wizard}
          banner={magic.banner}
          title={english.t("ui/wizards/you-named", { name: knownWizardLabel(magic.wizard) })}
          strength={strengthOf(magic.wizard)}
          known={{ books: magic.books, wizardTraits: magic.wizardTraits, heroes: view.heroes, fame: magic.fame, gold: magic.gold, mana: magic.mana, skill: magic.skill }}
          own
          open={view.section === WIZARDS_SECTION.you}
        />
        {magic.rivals.map((r) => (
          <WizardRow
            key={r.id}
            id={r.id}
            banner={r.banner}
            title={knownWizardLabel(r.id)}
            standing={<Standing rival={r} />}
            casting={magic.detect && !r.defeated ? (r.casting ? english.t("ui/magic/casting", { spell: nameOf(r.casting) }) : english.t("ui/magic/idle")) : undefined}
            strength={strengthOf(r.id)}
            known={{ books: r.books, wizardTraits: r.wizardTraits, heroes: r.heroes, fame: r.fame, personality: r.personality, objective: r.objective, dp: r.dp, ...(magic.detect ? { gold: r.gold, mana: r.mana } : {}) }}
            actions={
              r.defeated ? undefined : view.target ? (
                <button type="button" className="primary" data-target={r.id} onClick={() => void ctx.run(builders.Decide({ decision: view.target!.decision, option: targetOption(WIZARD_RULE_TOKENS[0], { wizard: r.id, plane: 0, x: 0, y: 0 })! }))}>
                  {english.t("ui/wizards/target")}
                </button>
              ) : (
                <button type="button" data-talk={r.id} onClick={() => hooks.onTalk(r.id)}>
                  {english.t("ui/wizards/talk")}
                </button>
              )
            }
          />
        ))}
      </ul>
      {view.unmet > 0 ? <p className="wizards-unmet">{view.unmet === 1 ? english.t("ui/wizards/unmet-one") : english.t("ui/wizards/unmet", { count: view.unmet })}</p> : null}
      <section ref={graph} className="wizards-graph" aria-label={english.t("ui/wizards/graph")}>
        <h3>{english.t("ui/wizards/graph")}</h3>
        <PowerGraph history={view.history} palette={palette} />
      </section>
    </Panel>
  );
}

export type MountedWizards = MountedPanel<WizardsView>;

export function mountWizardsScreen(host: HTMLElement, send: (cmd: Command) => Promise<SessionReply>, hooks: WizardsHooks): MountedWizards {
  return mountPanel<WizardsView>(host, send, (view, ctx) => <WizardsScreenView view={view} ctx={ctx} hooks={hooks} />);
}
