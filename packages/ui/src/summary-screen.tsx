// The last step of the guided new-game flow (T-877, T-904): three grouped cards with one Edit link each, and Start game.
import { freshRoot } from "./fresh-root";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import { StepHeader } from "./new-game-screen";
import { SETUP_STEP_TOKENS, type SetupStepId, type SummaryRow } from "./guided-setup";
import { PortraitFrame } from "./portrait";
import { SkinImage, strangerPortraitKey, wizardPortraitKey } from "./skin-image";

/** Optional visual and count details displayed in the grouped summary cards (T-904). */
export interface SummaryDetails {
  portraitIndex?: number;
  presetId?: string;
  books?: string;
  wizardTraits?: string;
  spellCount?: number;
  /** The chosen starting spells by name, grouped by realm (UX-18). */
  spellNames?: { realm: string; names: string[] }[];
  bannerColour?: string;
}

export interface SummaryProps {
  rows: SummaryRow[];
  details?: SummaryDetails;
  onEdit(step: SetupStepId): void;
  onStart(): void;
  onBack(): void;
}

const GROUP_HEADINGS: Record<SetupStepId, string> = {
  world: "ui/new-game/summary/group/world",
  wizard: "ui/new-game/summary/group/wizard",
  spells: "ui/new-game/summary/group/setup",
  summary: "ui/new-game/step/summary",
};

const SUMMARY_GROUPS = [SETUP_STEP_TOKENS[0], SETUP_STEP_TOKENS[1], SETUP_STEP_TOKENS[2]] as const;
const SUMMARY_CLASS_TOKENS = ["summary-wizard-body"] as const;
const NAME_SEP = ", ";
const BANNER_KEY = "ui/new-game/summary/banner";
const BOOKS_KEY = "ui/new-game/summary/books";
const WIZARD_TRAITS_KEY = "ui/new-game/summary/wizardTraits";
const SPELLS_KEY = "ui/new-game/summary/spells";
const SPELLS_COUNT_KEY = "ui/new-game/summary/spells-count";

function SummaryPortrait({ details }: { details?: SummaryDetails }) {
  if (!details || (details.presetId === undefined && details.portraitIndex === undefined)) return null;
  const idx = details.portraitIndex ?? 0;
  const fallback = <PortraitFrame index={idx} size={48} />;
  const keys = details.presetId !== undefined ? [wizardPortraitKey(details.presetId)] : [strangerPortraitKey(idx)];
  return <SkinImage className="wizard-portrait" size={48} keys={keys} fallback={fallback} />;
}

/** The summary as markup. Pure: props in, elements out. */
export function SummaryView(props: SummaryProps) {
  useLocale();
  const { details } = props;
  return (
    <section className="new-game-summary" role="region" aria-label={english.t("ui/new-game/step/summary")}>
      <StepHeader step={SETUP_STEP_TOKENS.length - 1} />
      <h2>{english.t("ui/new-game/step/summary")}</h2>
      <div className="summary-cards">
        {SUMMARY_GROUPS.map((step) => {
          const groupRows = props.rows.filter((r) => r.edit === step);
          return (
            <article key={step} className="summary-card" data-group={step}>
              <header className="summary-card-header">
                <h3>{english.t(GROUP_HEADINGS[step])}</h3>
                <button type="button" className="summary-edit-btn" onClick={() => props.onEdit(step)}>
                  {english.t("ui/new-game/step/edit")}
                </button>
              </header>
              <div className={step === SETUP_STEP_TOKENS[1] && (details?.presetId !== undefined || details?.portraitIndex !== undefined) ? SUMMARY_CLASS_TOKENS[0] : undefined}>
                {step === SETUP_STEP_TOKENS[1] && (details?.presetId !== undefined || details?.portraitIndex !== undefined) && (
                  <div className="summary-wizard-hero">
                    <SummaryPortrait details={details} />
                  </div>
                )}
                <dl className="summary-list">
                  {groupRows.map((row) => (
                    <div key={row.key} className="summary-row">
                      <dt>{english.t(row.key)}</dt>
                      <dd>
                        {row.key === BANNER_KEY && details?.bannerColour ? (
                          <span className="summary-swatch" style={{ backgroundColor: details.bannerColour }} aria-hidden="true" />
                        ) : null}
                        <span>{row.value}</span>
                      </dd>
                    </div>
                  ))}
                  {step === SETUP_STEP_TOKENS[1] && details?.books ? (
                    <div className="summary-row">
                      <dt>{english.t(BOOKS_KEY)}</dt>
                      <dd>{details.books}</dd>
                    </div>
                  ) : null}
                  {step === SETUP_STEP_TOKENS[1] && details?.wizardTraits ? (
                    <div className="summary-row">
                      <dt>{english.t(WIZARD_TRAITS_KEY)}</dt>
                      <dd>{details.wizardTraits}</dd>
                    </div>
                  ) : null}
                  {step === SETUP_STEP_TOKENS[2] && details?.spellCount !== undefined ? (
                    <div className="summary-row">
                      <dt>{english.t(SPELLS_KEY)}</dt>
                      <dd>{english.t(SPELLS_COUNT_KEY, { count: details.spellCount })}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </article>
          );
        })}
      </div>
      {details?.spellNames && details.spellNames.length > 0 && (
        <article className="summary-card summary-spells" data-group="spell-names">
          <header className="summary-card-header">
            <h3>{english.t(SPELLS_KEY)}</h3>
            <button type="button" className="summary-edit-btn" onClick={() => props.onEdit(SETUP_STEP_TOKENS[2])}>
              {english.t("ui/new-game/step/edit")}
            </button>
          </header>
          <dl className="summary-list summary-spell-list">
            {details.spellNames.map((group) => (
              <div key={group.realm} className="summary-row">
                <dt>{group.realm}</dt>
                <dd>{group.names.join(NAME_SEP)}</dd>
              </div>
            ))}
          </dl>
        </article>
      )}
      <footer className="setup-actions">
        <button type="button" onClick={props.onBack}>
          {english.t("ui/new-game/step/back")}
        </button>
        <button type="button" className="primary" onClick={props.onStart}>
          {english.t("ui/new-game/summary/start")}
        </button>
      </footer>
    </section>
  );
}

/** Mounts the summary in `host`, replacing what it showed. */
export function mountSummary(host: HTMLElement, props: SummaryProps): void {
  freshRoot(host).render(<SummaryView {...props} />);
}
