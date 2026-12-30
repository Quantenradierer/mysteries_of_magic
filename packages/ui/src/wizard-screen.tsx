// The wizard screen (T-105a): premade or custom wizard. `WizardScreenView` is pure markup; the
// rules are in `wizard-creation.ts`. The screen never starts a game: `done` hands the page the choice.
// The custom-wizard editor (T-879): name, portrait, books as realm rows with pips, wizardTrait cards and
// the live summary (SET-07, SET-08, SET-10, SET-12, SET-16).
import { freshRoot } from "./fresh-root";
import { english, labelText } from "i18n";
import { useLocale } from "./use-locale";
import { PortraitFrame } from "./portrait";
import { helpWizardTrait } from "./help";
import { StepHeader } from "./new-game-screen";
import { WIZARD_THEME } from "./wizard-theme";
import { SkinImage, wizardTraitIconKeys, strangerPortraitKey, strangerStaticPortraitKey, wizardPortraitKey, wizardStaticPortraitKey } from "./skin-image";
import {
  addBook,
  bookPips,
  clampName,
  clampPortrait,
  customAvailable,
  customDone,
  emptyCustom,
  picksLeft,
  prerequisiteText,
  removeBook,
  wizardTraitAvailable,
  wizardTraitRows,
  setBooks,
  toggleWizardTrait,
  wizardSummary,
  type CustomWizard,
  type WizardChoice,
  type WizardLists,
} from "./wizard-creation";

const RARITY_KEYS = ["ui/wizard/rarity-common", "ui/wizard/rarity-uncommon", "ui/wizard/rarity-rare", "ui/wizard/rarity-very-rare"] as const;
const RARITY_SEP = " · ";
const WIZARD_ID_TOKENS = ["custom-unavailable-note"] as const;
const [CUSTOM_NOTE_ID] = WIZARD_ID_TOKENS;

interface TomePalette {
  cover: string;
  spine: string;
  edge: string;
  emblem: string;
}

const TOME_PALETTES: Record<string, TomePalette> = {
  life: { cover: "#e8dfc5", spine: "#c2ae7a", edge: "#b09658", emblem: "#8f620f" },
  death: { cover: "#2e2338", spine: "#1b1323", edge: "#523d63", emblem: "#d3adf2" },
  chaos: { cover: "#8a221d", spine: "#5e1310", edge: "#ba3e30", emblem: "#ffc46b" },
  nature: { cover: "#265936", spine: "#173b22", edge: "#3e8052", emblem: "#c5ed9f" },
  sorcery: { cover: "#1d4b80", spine: "#123157", edge: "#3472b8", emblem: "#96e9ff" },
  arcane: { cover: "#5b3270", spine: "#3d204d", edge: "#824f9e", emblem: "#f0c869" },
};

const REALM_DEFAULT_TOKENS = ["arcane"] as const;

function realmSlug(realmId: string): string {
  const slug = realmId.split(/[/:]/).pop()?.toLowerCase() ?? REALM_DEFAULT_TOKENS[0];
  return slug in TOME_PALETTES ? slug : REALM_DEFAULT_TOKENS[0];
}

function TomeEmblem({ slug, color }: { slug: string; color: string }) {
  switch (slug) {
    case "life":
      return (
        <g stroke={color} fill="none" strokeWidth="1.2" strokeLinecap="round">
          <circle cx="13" cy="16" r="2.4" fill={color} />
          <path d="M13 11.2v1.3M13 19.5v1.3M8.2 16h1.3M16.5 16h1.3M9.6 12.6l.9.9M15.5 18.5l.9.9M16.4 12.6l-.9.9M10.5 18.5l-.9.9" />
        </g>
      );
    case "death":
      return (
        <g fill={color}>
          <path d="M14.2 12a4.1 4.1 0 1 0 0 8 3.2 3.2 0 1 1 0-8Z" />
          <circle cx="15.5" cy="16" r="1.1" />
        </g>
      );
    case "chaos":
      return (
        <g stroke={color} strokeWidth="1.25" strokeLinecap="round">
          <path d="M13 11.4v9.2M8.4 16h9.2M9.8 12.8l6.4 6.4M16.2 12.8l-6.4 6.4" />
        </g>
      );
    case "nature":
      return (
        <g fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 11.5c2.8 1.2 3.8 3.4 3.5 5.6-.3 1.7-1.6 2.9-3.5 3.4-1.9-.5-3.2-1.7-3.5-3.4-.3-2.2.7-4.4 3.5-5.6Z" fill={color} fillOpacity="0.28" />
          <path d="M13 12.5v8.2M13 15.2l1.8-1.1M13 17.2l-1.8-1.1" />
        </g>
      );
    case "sorcery":
      return (
        <g fill="none" stroke={color} strokeWidth="1.2" strokeLinejoin="round">
          <path d="M13 11.4l4 4.6-4 4.6-4-4.6Z" fill={color} fillOpacity="0.22" />
          <circle cx="13" cy="16" r="1.3" fill={color} />
        </g>
      );
    default:
      return <path d="M13 11.5l1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2Z" fill={color} />;
  }
}

/** Illustrated magical tome SVG for custom wizard spellbook shelves and preset detail cards. */
export function SpellbookTome({ realm, filled }: { realm: string; filled: boolean }) {
  const slug = realmSlug(realm);
  const pal = TOME_PALETTES[slug] ?? TOME_PALETTES.arcane!;
  if (!filled) {
    return (
      <svg className="tome-svg tome-svg-empty" viewBox="0 0 24 32" aria-hidden="true">
        <rect x="2" y="3" width="19" height="26" rx="2" fill="none" stroke="currentColor" strokeWidth="1.25" strokeDasharray="2.5 2" opacity="0.45" />
        <line x1="6" y1="3.5" x2="6" y2="28.5" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      </svg>
    );
  }
  return (
    <svg className="tome-svg tome-svg-filled" data-realm-slug={slug} viewBox="0 0 24 32" aria-hidden="true">
      {/* Parchment page block peeking at top and fore-edge */}
      <path d="M4.5 2.5h15.2a1.3 1.3 0 0 1 1.3 1.3v23.4a1.3 1.3 0 0 1-1.3 1.3H4.5Z" fill="#f3e7cf" stroke="#b89f72" strokeWidth="0.7" />
      <line x1="19.5" y1="4" x2="19.5" y2="27" stroke="#cdb68c" strokeWidth="0.7" />
      {/* Leather cover */}
      <rect x="2" y="4" width="17.8" height="25.5" rx="2" fill={pal.cover} stroke={pal.edge} strokeWidth="0.9" />
      {/* Gilded spine */}
      <path d="M2 6a2 2 0 0 1 2-2h2.6v25.5H4a2 2 0 0 1-2-2Z" fill={pal.spine} />
      <line x1="6.6" y1="4.4" x2="6.6" y2="29.1" stroke="#d8b25c" strokeWidth="0.8" opacity="0.85" />
      {/* Raised spine bands */}
      <rect x="2.2" y="8" width="4.2" height="1.3" rx="0.4" fill="#d8b25c" />
      <rect x="2.2" y="16" width="4.2" height="1.3" rx="0.4" fill="#d8b25c" />
      <rect x="2.2" y="24" width="4.2" height="1.3" rx="0.4" fill="#d8b25c" />
      {/* Gold corner brackets */}
      <path d="M16.5 4.5h2.8v2.8M16.5 29h2.8v-2.8" fill="none" stroke="#e4c372" strokeWidth="1.2" strokeLinecap="round" />
      {/* Fore-edge gold clasp */}
      <rect x="18.2" y="14.2" width="3.5" height="4.6" rx="1" fill="#d8b25c" stroke="#7d5d1a" strokeWidth="0.6" />
      <circle cx="19.9" cy="16.5" r="0.65" fill="#5e4310" />
      {/* Embossed realm emblem */}
      <TomeEmblem slug={slug} color={pal.emblem} />
    </svg>
  );
}

export interface WizardHandlers {
  /** The player chose a premade wizard or finished a custom one. */
  done(choice: WizardChoice): void;
  back(): void;
  /** A hotseat seat's turn (T-861): the heading says which seat is choosing. */
  seat?: { number: number; of: number };
  /** Optional initial state for restoring an in-progress draft. */
  initial?: Partial<Pick<WizardScreenState, "custom" | "preset" | "name">>;
  /** Called whenever the wizard draft state changes. */
  onStateChange?(state: WizardScreenState): void;
}

export interface WizardScreenState {
  /** Whether custom wizards are allowed at the chosen difficulty (SET-06). */
  customAllowed: boolean;
  /** The custom wizard being built, or `undefined` while the premade list shows. */
  custom?: CustomWizard;
  /** The premade wizard the player highlighted, by ID. */
  preset?: string;
  /** The name typed for the premade wizard (SET-07); the preset's own name until the player edits it. */
  name?: string;
}

interface ViewProps extends WizardScreenState {
  lists: WizardLists;
  seat?: { number: number; of: number };
  onPreset(id: string): void;
  onName(name: string): void;
  onStartCustom(): void;
  onCustomChange(next: CustomWizard): void;
  onConfirmPreset(): void;
  onConfirmCustom(): void;
  onBack(): void;
}

/** The custom-wizard editor: name, portrait, books, wizardTraits and the picks left (SET-07, SET-08). */
function CustomEditor({ lists, custom, onChange }: { lists: WizardLists; custom: CustomWizard; onChange(next: CustomWizard): void }) {
  const left = picksLeft(lists, custom);
  const summary = wizardSummary(lists, custom);
  // The screen's palette (T-879): every text colour is AA-checked against the ground in the
  // Vitest suite, which reads these inline colours out of the rendered markup.
  const screenStyle = { color: WIZARD_THEME.text, background: WIZARD_THEME.bg };
  const mutedStyle = { color: WIZARD_THEME.muted };
  const heldRealms = summary.realms.filter((r) => r.books > 0);
  return (
    <fieldset className="custom-wizard" style={screenStyle}>
      <legend>{english.t("ui/wizard/custom")}</legend>
      <label className="custom-name-field">
        {english.t("ui/wizard/name-required")}{" "}
        <input
          type="text"
          required
          placeholder={english.t("ui/wizard/name-placeholder")}
          maxLength={lists.rules.maxNameLength}
          value={custom.name}
          onChange={(e) => onChange({ ...custom, name: clampName(e.target.value, lists.rules.maxNameLength) })}
        />
      </label>
      {custom.name.trim() === "" && <p className="name-missing">{english.t("ui/wizard/name-missing")}</p>}
      <fieldset className="portrait-grid">
        <legend>{english.t("ui/wizard/portrait")}</legend>
        {Array.from({ length: lists.rules.portraitCount }, (_, i) => {
          return (
            <label key={i} className="portrait-card" data-selected={custom.portrait === i}>
              <input
                type="radio"
                name="wizard-portrait"
                checked={custom.portrait === i}
                aria-label={english.t("ui/wizard/portrait-n", { n: i + 1 })}
                onChange={() => onChange({ ...custom, portrait: clampPortrait(i, lists.rules.portraitCount) })}
              />
              <SkinImage className="wizard-portrait" size={64} keys={[strangerStaticPortraitKey(i), strangerPortraitKey(i)]} fallback={<PortraitFrame index={i} />} />
            </label>
          );
        })}
      </fieldset>
      <fieldset className="bookshelf" style={screenStyle}>
        <legend>{english.t("ui/wizard/books")}</legend>
        {lists.realms.map((realm) => {
          const count = custom.books[realm.id] ?? 0;
          const name = labelText(realm.nameKey);
          const realmReach = summary.realms.find((r) => r.id === realm.id)?.perRarity ?? [];
          const unlocked = RARITY_KEYS.filter((_, idx) => (realmReach[idx] ?? 0) > 0).map((key) => english.t(key));
          return (
            <div key={realm.id} className="shelf-row" data-realm={realm.id}>
              <span className="shelf-name">{name}</span>
              <span className="pips" role="group" aria-label={english.t("ui/wizard/book-count", { realm: name, count })}>
                {Array.from({ length: lists.rules.maxBooks }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    className="pip"
                    data-filled={i < count}
                    aria-label={english.t("ui/wizard/set-books", { realm: name, count: i + 1 })}
                    onClick={() => onChange(setBooks(lists, custom, realm.id, i + 1))}
                  >
                    <SpellbookTome realm={realm.id} filled={i < count} />
                  </button>
                ))}
              </span>
              <div className="shelf-stepper">
                <button type="button" aria-label={english.t("ui/wizard/remove-book", { realm: name })} onClick={() => onChange(removeBook(lists, custom, realm.id))} disabled={count < 1}>
                  −
                </button>
                <span className="shelf-count">{String(count)}</span>
                <button type="button" aria-label={english.t("ui/wizard/add-book", { realm: name })} onClick={() => onChange(addBook(lists, custom, realm.id))} disabled={left < 1}>
                  +
                </button>
              </div>
              <span className="shelf-reach">{unlocked.length > 0 ? unlocked.join(RARITY_SEP) : english.t("ui/wizard/no-books")}</span>
            </div>
          );
        })}
        <details className="rarity-reach-disclosure">
          <summary>{english.t("ui/wizard/rarity-reach-toggle")}</summary>
          <table className="rarity-reach">
            <caption>{english.t("ui/wizard/rarity-reach")}</caption>
            <thead>
              <tr>
                <th scope="col">{english.t("ui/wizard/rarity-header")}</th>
                {RARITY_KEYS.map((key) => (
                  <th key={key} scope="col">{english.t(key)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lists.ranks.map((row) => (
                <tr key={row.books}>
                  <th scope="row">{row.books}</th>
                  {row.counts.map((n, i) => (
                    <td key={i}>{n}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </fieldset>
      <fieldset className="wizard-trait-plaque" style={screenStyle}>
        <legend>{english.t("ui/wizard/wizardTraits")}</legend>
        {lists.wizardTraits.map((wizardTrait) => {
          const taken = custom.wizardTraits.includes(wizardTrait.id);
          const open = taken || wizardTraitAvailable(lists, custom, wizardTrait.id);
          const needs = open ? undefined : prerequisiteText(lists, wizardTrait.requires);
          return (
            <div key={wizardTrait.id} className="wizard-trait-card" data-taken={taken} data-greyed={!open} data-help={helpWizardTrait(wizardTrait.id)} style={open ? screenStyle : mutedStyle}>
              <label>
                <input type="checkbox" checked={taken} disabled={!open} onChange={() => onChange(toggleWizardTrait(lists, custom, wizardTrait.id))} />
                <SkinImage className="wizard-trait-icon" size={20} keys={wizardTraitIconKeys(wizardTrait.id)} />
                <span className="wizard-trait-name">{labelText(wizardTrait.nameKey)}</span>
                <span className="wizard-trait-cost">
                  {wizardTrait.picks === 1 ? english.t("ui/wizard/wizard-trait-cost", { count: wizardTrait.picks }) : english.t("ui/wizard/wizard-trait-cost-many", { count: wizardTrait.picks })}
                </span>
              </label>
              {wizardTrait.descKey !== undefined && <p className="wizard-trait-effect">{labelText(wizardTrait.descKey)}</p>}
              {!open && needs !== undefined && <p className="wizard-trait-needs">{needs}</p>}
            </div>
          );
        })}
      </fieldset>
      <fieldset className="wizard-summary" style={screenStyle}>
        <legend>{english.t("ui/wizard/summary")}</legend>
        <p role="status" className="summary-skill">{english.t("ui/wizard/summary-skill", { count: summary.skill })}</p>
        {heldRealms.length > 0 && (
          <table className="summary-realms">
            <caption>{english.t("ui/wizard/summary-realms")}</caption>
            <thead>
              <tr>
                <th scope="col">{english.t("ui/wizard/rarity-header")}</th>
                {RARITY_KEYS.map((key) => (
                  <th key={key} scope="col">{english.t(key)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {heldRealms.map((realm) => (
                <tr key={realm.id}>
                  <th scope="row">{labelText(realm.nameKey)}</th>
                  {realm.perRarity.map((n, i) => (
                    <td key={i}>{n}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </fieldset>
    </fieldset>
  );
}

/** Validation hint for the Custom Wizard footer when picks remain or name is blank. */
function customValidationHint(left: number, missingName: boolean): string | undefined {
  if (left > 0 && missingName) return english.t("ui/wizard/custom-hint-both", { count: left });
  if (left > 0) return english.t("ui/wizard/custom-hint-picks", { count: left });
  if (missingName) return english.t("ui/wizard/custom-hint-name");
  return undefined;
}

/** The wizard screen as markup. Pure: props in, elements out. */
export function WizardScreenView(props: ViewProps) {
  useLocale();
  const { lists, custom } = props;
  if (custom) {
    const left = picksLeft(lists, custom);
    const hint = customValidationHint(left, custom.name.trim() === "");
    return (
      <section className="wizard" role="region" aria-label={english.t("ui/wizard/heading")}>
        <StepHeader step={1} />
        <h2>{english.t("ui/wizard/heading")}</h2>
        {props.seat ? <p className="seat-heading">{english.t("ui/setup/seat", { seat: props.seat.number, count: props.seat.of })}</p> : null}
        <CustomEditor lists={lists} custom={custom} onChange={props.onCustomChange} />
        <footer className="setup-actions setup-actions-sticky">
          <button type="button" onClick={props.onBack}>
            {english.t("ui/game/back")}
          </button>
          <div className="sticky-status">
            <strong className="sticky-picks">{english.t("ui/wizard/summary-picks", { count: left })}</strong>
            {hint ? <span className="action-hint" role="status">{hint}</span> : null}
          </div>
          <button type="button" className="primary" onClick={props.onConfirmCustom} disabled={!customDone(lists, custom)}>
            {english.t("ui/wizard/ok")}
          </button>
        </footer>
      </section>
    );
  }
  const selectedIdx = props.preset !== undefined ? lists.presets.findIndex((p) => p.id === props.preset) : -1;
  const selectedPreset = selectedIdx >= 0 ? lists.presets[selectedIdx] : undefined;
  const selectedBooks = selectedPreset ? bookPips(lists, selectedPreset.books).filter((b) => b.count > 0) : [];
  const selectedWizardTraits = selectedPreset ? wizardTraitRows(lists, selectedPreset.wizardTraits) : [];
  return (
    <section className="wizard" role="region" aria-label={english.t("ui/wizard/heading")}>
      <StepHeader step={1} />
      <h2>{english.t("ui/wizard/heading")}</h2>
      {props.seat ? <p className="seat-heading">{english.t("ui/setup/seat", { seat: props.seat.number, count: props.seat.of })}</p> : null}
      <div className="wizard-select-layout">
        <fieldset className="portrait-grid">
          <legend>{english.t("ui/wizard/premade")}</legend>
          {lists.presets.map((p, i) => (
            <label key={p.id} className="portrait-card" data-selected={props.preset === p.id}>
              <input type="radio" name="wizard-premade" checked={props.preset === p.id} onChange={() => props.onPreset(p.id)} />
              <SkinImage className="wizard-portrait" size={64} keys={[wizardStaticPortraitKey(p.id), wizardPortraitKey(p.id)]} fallback={<PortraitFrame index={i} />} />
              <span className="portrait-name">{labelText(p.nameKey)}</span>
            </label>
          ))}
        </fieldset>
        <aside className="wizard-detail-card" aria-label={english.t("ui/wizard/details")}>
          {selectedPreset ? (
            <>
              <header className="detail-header">
                <SkinImage className="wizard-portrait" size={64} keys={[wizardPortraitKey(selectedPreset.id)]} fallback={<PortraitFrame index={selectedIdx} />} />
                <div>
                  <h3>{labelText(selectedPreset.nameKey)}</h3>
                  <label className="premade-name">
                    {english.t("ui/wizard/name")}{" "}
                    <input
                      type="text"
                      maxLength={lists.rules.maxNameLength}
                      value={props.name ?? labelText(selectedPreset.nameKey)}
                      onChange={(e) => props.onName(clampName(e.target.value, lists.rules.maxNameLength))}
                    />
                  </label>
                </div>
              </header>
              <div className="detail-section">
                <h4>{english.t("ui/wizard/books")}</h4>
                {selectedBooks.length > 0 ? (
                  <ul className="detail-book-list">
                    {selectedBooks.map((b) => {
                      const realmEntry = lists.realms.find((r) => r.id === b.realm);
                      const realmName = realmEntry ? labelText(realmEntry.nameKey) : b.realm;
                      return (
                        <li key={b.realm} className="detail-book-row" data-realm={b.realm}>
                          <span className="detail-book-swatch" aria-hidden="true">
                            <SpellbookTome realm={b.realm} filled={true} />
                          </span>
                          <span className="detail-book-name">{realmName}</span>
                          <span className="detail-book-count">{String(b.count)}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="detail-empty">{english.t("ui/wizard/no-books")}</p>
                )}
              </div>
              <div className="detail-section">
                <h4>{english.t("ui/wizard/wizardTraits")}</h4>
                {selectedWizardTraits.length > 0 ? (
                  <ul className="detail-wizard-trait-list">
                    {selectedWizardTraits.map((r) => (
                      <li key={r.id} className="detail-wizard-trait-item" data-help={helpWizardTrait(r.id)}>
                        <div className="detail-wizard-trait-head">
                          <SkinImage className="wizard-trait-icon" size={18} keys={wizardTraitIconKeys(r.id)} />
                          <strong>{labelText(r.nameKey)}</strong>
                        </div>
                        {r.descKey !== undefined && <p className="detail-wizard-trait-desc">{labelText(r.descKey)}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="detail-empty">{english.t("ui/wizard/no-wizardTraits")}</p>
                )}
              </div>
            </>
          ) : (
            <p className="detail-empty">{english.t("ui/wizard/detail-empty")}</p>
          )}
        </aside>
      </div>
      <div className="wizard-mode-bar">
        <button
          type="button"
          onClick={props.onStartCustom}
          disabled={!props.customAllowed}
          title={props.customAllowed ? undefined : english.t("ui/wizard/custom-unavailable")}
          aria-describedby={props.customAllowed ? undefined : CUSTOM_NOTE_ID}
        >
          {english.t("ui/wizard/custom")}
        </button>
        {!props.customAllowed && (
          <p id={CUSTOM_NOTE_ID} className="custom-unavailable-note">
            {english.t("ui/wizard/custom-unavailable")}
          </p>
        )}
      </div>
      <footer className="setup-actions" data-premade={true}>
        <button type="button" onClick={props.onBack}>
          {english.t("ui/game/back")}
        </button>
        <div className="setup-actions-end">
          {selectedPreset === undefined && (
            <span className="action-hint" role="status">{english.t("ui/wizard/select-hint")}</span>
          )}
          <button type="button" className="primary" onClick={props.onConfirmPreset} disabled={props.preset === undefined}>
            {english.t("ui/wizard/ok")}
          </button>
        </div>
      </footer>
    </section>
  );
}

export interface MountedWizard {
  /** Shows the screen again from the premade list. */
  reset(): void;
}

const WIZARD_SCROLL_TOKENS = [".screen"] as const;

/** Mounts the wizard screen in `host`; custom wizards are allowed from the difficulty index (SET-06). */
export function mountWizardScreen(
  host: HTMLElement,
  lists: WizardLists,
  difficultyIndex: number,
  handlers: WizardHandlers,
): MountedWizard {
  const root = freshRoot(host);
  const customAllowed = customAvailable(lists, difficultyIndex);
  let state: WizardScreenState = {
    customAllowed,
    ...(handlers.initial?.preset !== undefined ? { preset: handlers.initial.preset } : {}),
    ...(handlers.initial?.name !== undefined ? { name: handlers.initial.name } : {}),
    ...(handlers.initial?.custom && customAllowed ? { custom: handlers.initial.custom } : {}),
  };

  const scrollTop = (): void => {
    const screen = host.closest<HTMLElement>(WIZARD_SCROLL_TOKENS[0]);
    if (screen) screen.scrollTop = 0;
    if (typeof window !== "undefined") window.scrollTo?.(0, 0);
  };

  const updateState = (next: WizardScreenState): void => {
    state = next;
    handlers.onStateChange?.(state);
    draw();
  };

  const draw = (): void => {
    root.render(
      <WizardScreenView
        {...state}
        lists={lists}
        seat={handlers.seat}
        onPreset={(id) => updateState({ ...state, preset: id, name: undefined })}
        onName={(name) => updateState({ ...state, name })}
        onStartCustom={() => {
          if (!state.customAllowed) return;
          updateState({ ...state, custom: emptyCustom() });
          scrollTop();
        }}
        onCustomChange={(next) => updateState({ ...state, custom: next })}
        onConfirmPreset={() => {
          if (state.preset !== undefined) handlers.done({ kind: "premade", id: state.preset, ...(state.name?.trim() ? { name: state.name.trim() } : {}) });
        }}
        onConfirmCustom={() => {
          if (state.custom && customDone(lists, state.custom)) handlers.done({ kind: "custom", wizard: state.custom });
        }}
        onBack={() => {
          if (state.custom) {
            updateState({ ...state, custom: undefined });
            scrollTop();
            return;
          }
          handlers.back();
        }}
      />,
    );
  };

  draw();
  return {
    reset() {
      state = { customAllowed: state.customAllowed };
      draw();
    },
  };
}
