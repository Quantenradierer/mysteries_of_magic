// The Settings screen (SYS-02, T-490, T-889): the 19 toggles in four groups plus OK, now in sections
// (Audio, Messages, Combat, Display, Accessibility, Controls) with a one-line description under every
// switch, master/effects/music volume sliders, the hotkey list and a reset to the SYS-05 defaults.
// OK applies the toggles and writes the record; Esc applies them for the session and writes as OK
// does. The screen never touches the store: the page passes the actions in.
import { useEffect, useState } from "react";
import { useLocale } from "./use-locale";
import { freshRoot } from "./fresh-root";
import { DISPLAY_LIMITS, MODEL_DETAILS, PALETTES, defaultSettings, toggleGroups, type DisplaySettings, type GroupId, type Settings, type ToggleId } from "client-sdk";
import { english, labelText, localeIds } from "i18n";
import { DISPLAY_FIELDS } from "./palette";
import { ACTIONS, DEBUG_ACTIONS, DEFAULT_KEYS, MODIFIER_KEYS, buildKeymap, groupedActions, keyLabel, keyName, overridesOf, rebind, type ActionGroup, type ActionId } from "./keymap";
import { ConfirmDialog } from "./confirm-dialog";
import { rangeFill } from "./range-fill";
import { Panel } from "./panel-frame";

/** The page's side of the screen. */
export interface SettingsHandlers {
  /** Applies the toggles to the running session (every close, OK or Esc). */
  apply(settings: Settings): void;
  /** Writes the record (OK only). */
  save(settings: Settings): Promise<void>;
  /** Leaves the screen. */
  close(): void;
  /** Switches the UI language live (T-834b); the record keeps it through `save`. */
  setLocale?(id: string): void;
}

const GROUP_KEYS: Record<GroupId, string> = {
  sound: "ui/settings/group/sound",
  messages: "ui/settings/group/messages",
  combat: "ui/settings/group/combat",
  display: "ui/settings/group/display",
};

const TOGGLE_KEYS: Record<ToggleId, string> = {
  sound_effects: "ui/settings/toggle/sound-effects",
  background_music: "ui/settings/toggle/background-music",
  event_music: "ui/settings/toggle/event-music",
  city_spell_events: "ui/settings/toggle/city-spell-events",
  overland_spell_events: "ui/settings/toggle/overland-spell-events",
  summoning_events: "ui/settings/toggle/summoning-events",
  end_of_turn_summary: "ui/settings/toggle/end-of-turn-summary",
  raze_city: "ui/settings/toggle/raze-city",
  random_events: "ui/settings/toggle/random-events",
  fog_of_war: "ui/new-game/rules/fog-of-war",
  end_of_turn_wait: "ui/settings/toggle/end-of-turn-wait",
  strategic_combat_only: "ui/settings/toggle/strategic-combat-only",
  auto_unit_information: "ui/settings/toggle/auto-unit-information",
  movement_animations: "ui/settings/toggle/movement-animations",
  enemy_moves: "ui/settings/toggle/enemy-moves",
  enemy_spells: "ui/settings/toggle/enemy-spells",
  spell_book_ordering: "ui/settings/toggle/spell-book-ordering",
  spell_animations: "ui/settings/toggle/spell-animations",
  show_node_owners: "ui/settings/toggle/show-node-owners",
  expanding_help: "ui/settings/toggle/expanding-help",
  coach_marks: "ui/settings/toggle/coach-marks",
};

/** The one-line description of every toggle (T-889): the label says what it is, the description what it does. */
export const TOGGLE_DESCRIPTION_KEYS: Record<ToggleId, string> = {
  sound_effects: "ui/settings/desc/sound-effects",
  background_music: "ui/settings/desc/background-music",
  event_music: "ui/settings/desc/event-music",
  city_spell_events: "ui/settings/desc/city-spell-events",
  overland_spell_events: "ui/settings/desc/overland-spell-events",
  summoning_events: "ui/settings/desc/summoning-events",
  end_of_turn_summary: "ui/settings/desc/end-of-turn-summary",
  raze_city: "ui/settings/desc/raze-city",
  random_events: "ui/settings/desc/random-events",
  fog_of_war: "ui/new-game/rules/fog-of-war-hint",
  end_of_turn_wait: "ui/settings/desc/end-of-turn-wait",
  strategic_combat_only: "ui/settings/desc/strategic-combat-only",
  auto_unit_information: "ui/settings/desc/auto-unit-information",
  movement_animations: "ui/settings/desc/movement-animations",
  enemy_moves: "ui/settings/desc/enemy-moves",
  enemy_spells: "ui/settings/desc/enemy-spells",
  spell_book_ordering: "ui/settings/desc/spell-book-ordering",
  spell_animations: "ui/settings/desc/spell-animations",
  show_node_owners: "ui/settings/desc/show-node-owners",
  expanding_help: "ui/settings/desc/expanding-help",
  coach_marks: "ui/settings/desc/coach-marks",
};

const PALETTE_KEYS: Record<DisplaySettings["palette"], string> = {
  standard: "ui/settings/palette/standard",
  safe: "ui/settings/palette/safe",
};

const MODEL_KEYS: Record<DisplaySettings["models"], string> = {
  auto: "ui/settings/models/auto",
  "very-high": "ui/settings/models/very-high",
  high: "ui/settings/models/high",
  low: "ui/settings/models/low",
};
const MODELS_DESC_IDS = "models-desc";

const FIELD_KEYS: Record<(typeof DISPLAY_FIELDS)[number], string> = {
  scale: "ui/settings/scale",
  text: "ui/settings/text-size",
};

const FIELD_DESCRIPTION_KEYS: Record<(typeof DISPLAY_FIELDS)[number], string> = {
  scale: "ui/settings/desc/scale",
  text: "ui/settings/desc/text-size",
};

const PALETTE_DESCRIPTION_KEY = "ui/settings/desc/palette";
const PALETTE_DESC_IDS = "palette-desc";
const DESC_SUFFIX_IDS = "-desc";
const VOLUME_PREFIX_IDS = "volume-";
const SECTION_NAMES_SECTIONS = ["audio", "messages", "combat", "display", "accessibility", "controls"] as const;
const SECTION_AUDIO = SECTION_NAMES_SECTIONS[0];
const SECTION_MESSAGES = SECTION_NAMES_SECTIONS[1];
const SECTION_COMBAT = SECTION_NAMES_SECTIONS[2];
const SECTION_DISPLAY = SECTION_NAMES_SECTIONS[3];
const SECTION_ACCESS = SECTION_NAMES_SECTIONS[4];
const SECTION_CONTROLS = SECTION_NAMES_SECTIONS[5];
const GROUP_NAMES_GROUPS = ["sound", "messages", "combat", "display"] as const;
const GROUP_SOUND = GROUP_NAMES_GROUPS[0];

/** The sections of the screen, in order (T-889). */
export type SettingsTab = "audio" | "messages" | "combat" | "display" | "accessibility" | "controls";
export const SETTINGS_TABS: readonly SettingsTab[] = SECTION_NAMES_SECTIONS;

const TAB_KEYS: Record<SettingsTab, string> = {
  audio: "ui/settings/tab/audio",
  messages: "ui/settings/tab/messages",
  combat: "ui/settings/tab/combat",
  display: "ui/settings/tab/display",
  accessibility: "ui/settings/tab/accessibility",
  controls: "ui/settings/tab/controls",
};

const VOLUME_NAMES_FIELDS = ["master", "effects", "music"] as const;

/** The volume sliders of the Audio section, in order (T-889). */
export const VOLUME_FIELDS = VOLUME_NAMES_FIELDS;
export type VolumeField = (typeof VOLUME_FIELDS)[number];

const VOLUME_KEYS: Record<VolumeField, string> = {
  master: "ui/settings/volume/master",
  effects: "ui/settings/volume/effects",
  music: "ui/settings/volume/music",
};

const VOLUME_DESCRIPTION_KEYS: Record<VolumeField, string> = {
  master: "ui/settings/volume/master-hint",
  effects: "ui/settings/volume/effects-hint",
  music: "ui/settings/volume/music-hint",
};

/** The label of an action: the same names the main screen's key help uses (B-09), so the two lists cannot disagree. */
const ACTION_KEYS: Record<ActionId, string> = {
  scrollLeft: "ui/keys/action/scroll-left",
  scrollRight: "ui/keys/action/scroll-right",
  scrollUp: "ui/keys/action/scroll-up",
  scrollDown: "ui/keys/action/scroll-down",
  scrollHome: "ui/keys/action/scroll-home",
  scrollEnd: "ui/keys/action/scroll-end",
  scrollPageUp: "ui/keys/action/scroll-page-up",
  scrollPageDown: "ui/keys/action/scroll-page-down",
  nextTurn: "ui/keys/action/next-turn",
  nextTurnIdle: "ui/keys/action/next-turn-idle",
  goTo: "ui/keys/action/go-to",
  sentry: "ui/keys/action/sentry",
  nextUnit: "ui/keys/action/next-unit",
  done: "ui/keys/action/done",
  wait: "ui/keys/action/wait",
  patrol: "ui/keys/action/patrol",
  explore: "ui/keys/action/explore",
  build: "ui/keys/action/build",
  autoRoad: "ui/keys/action/auto-road",
  purify: "ui/keys/action/purify",
  meld: "ui/keys/action/meld",
  centre: "ui/keys/action/centre",
  plane: "ui/keys/action/plane",
  magic: "ui/keys/action/magic",
  spell: "ui/keys/action/spell",
  income: "ui/keys/action/income",
  save: "ui/keys/action/save",
  debugGold: "ui/keys/action/debug-gold",
  debugSkill: "ui/keys/action/debug-skill",
  advisor1: "ui/keys/action/advisor-1",
  advisor2: "ui/keys/action/advisor-2",
  advisor3: "ui/keys/action/advisor-3",
  advisor4: "ui/keys/action/advisor-4",
  advisor5: "ui/keys/action/advisor-5",
  advisor6: "ui/keys/action/advisor-6",
  advisor7: "ui/keys/action/advisor-7",
  advisor8: "ui/keys/action/advisor-8",
  advisor9: "ui/keys/action/advisor-9",
};

const GROUP_KEYS_BY_NAME: Partial<Record<ActionGroup, string>> = {
  map: "ui/settings/controls/group/map",
  units: "ui/settings/controls/group/units",
  spells: "ui/settings/controls/group/spells",
  advisors: "ui/settings/controls/group/advisors",
  game: "ui/settings/controls/group/game",
};

interface ViewProps {
  toggles: Settings["toggles"];
  display: DisplaySettings;
  sound: Settings["sound"];
  keymap: Record<string, string>;
  tab: SettingsTab;
  locale: string;
  capturing?: ActionId;
  onTab(tab: SettingsTab): void;
  onToggle(id: ToggleId, value: boolean): void;
  onDisplay(display: DisplaySettings): void;
  onVolume(field: VolumeField, value: number): void;
  onLocale(id: string): void;
  onStartRebind?(action: ActionId): void;
  onResetKeys?(): void;
  onOk(): void;
  onCancel?(): void;
  onReset(): void;
  /** Set while the reset confirmation is open. */
  confirming?: boolean;
  onResetConfirm(): void;
  onResetCancel(): void;
  message?: string;
}

const LANGUAGE_KEY_PREFIX = "ui/language/";

function languageLabel(id: string): string {
  const key = `${LANGUAGE_KEY_PREFIX}${id}`;
  return english.has(key) ? labelText(key) : id;
}

/** One switch with its label and its one-line description (T-889, T-913). */
function ToggleRow(props: { id: ToggleId; label: string; description: string; value: boolean; onChange(value: boolean): void }) {
  const descId = `${props.id}${DESC_SUFFIX_IDS}`;
  return (
    <div className="setting-row" data-setting={props.id}>
      <label className="setting-switch">
        <input type="checkbox" checked={props.value} aria-describedby={descId} onChange={(e) => props.onChange(e.target.checked)} />
        <span className="setting-label">{props.label}</span>
      </label>
      <p className="setting-desc" id={descId}>
        {props.description}
      </p>
    </div>
  );
}

/** One volume slider with its label, its value and its description (T-889, T-913). */
function VolumeRow(props: { id: VolumeField; value: number; onChange(value: number): void }) {
  const label = english.t(VOLUME_KEYS[props.id]);
  const descId = `${VOLUME_PREFIX_IDS}${props.id}${DESC_SUFFIX_IDS}`;
  return (
    <div className="setting-row" data-setting={`${VOLUME_PREFIX_IDS}${props.id}`}>
      <label className="slider-row">
        <span className="setting-label">{label}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={props.value}
          style={rangeFill(props.value, 0, 100)}
          aria-label={label}
          aria-describedby={descId}
          onChange={(e) => props.onChange(Number(e.target.value))}
        />
        <output>{english.t("ui/settings/percent", { value: props.value })}</output>
      </label>
      <p className="setting-desc" id={descId}>
        {english.t(VOLUME_DESCRIPTION_KEYS[props.id])}
      </p>
    </div>
  );
}

/** The groups a player sees, built from the real keymap: debug shortcuts are left out (B-09). */
function playerGroups(): Array<{ group: ActionGroup; actions: ActionId[] }> {
  const hidden = new Set<ActionId>(DEBUG_ACTIONS);
  return groupedActions()
    .map(({ group, actions }) => ({ group, actions: actions.filter((id) => !hidden.has(id)) }))
    .filter(({ actions }) => actions.length > 0);
}

/** The hotkey list: aligned 3-column table per group with live Rebind + Reset keys (T-889, T-913). */
function ControlsList(props: {
  keymap: Record<string, string>;
  capturing?: ActionId;
  onStartRebind?(action: ActionId): void;
  onResetKeys?(): void;
}) {
  const map = buildKeymap(props.keymap);
  return (
    <div className="settings-controls" data-controls="hotkeys">
      <div className="controls-toolbar">
        <p className="setting-desc">{english.t("ui/settings/controls/hint")}</p>
        <button type="button" data-reset="keys" onClick={() => props.onResetKeys?.()}>
          {english.t("ui/settings/controls/reset-keys")}
        </button>
      </div>
      {playerGroups().map(({ group, actions }) => (
        <fieldset key={group} data-control-group={group}>
          <legend>{english.t(GROUP_KEYS_BY_NAME[group] ?? "")}</legend>
          <table className="controls-table">
            <thead>
              <tr>
                <th scope="col">{english.t("ui/settings/controls/col-action")}</th>
                <th scope="col" className="controls-key-cell">{english.t("ui/settings/controls/col-key")}</th>
                <th scope="col" className="controls-action-cell">{english.t("ui/settings/controls/col-change")}</th>
              </tr>
            </thead>
            <tbody>
              {actions.map((id) => {
                const isCapturing = props.capturing === id;
                return (
                  <tr key={id} data-action={id}>
                    <td>
                      <span className="setting-name">{english.t(ACTION_KEYS[id])}</span>
                    </td>
                    <td className="controls-key-cell">
                      <kbd className="keycap">{keyLabel(map[id])}</kbd>
                    </td>
                    <td className="controls-action-cell">
                      <button
                        type="button"
                        aria-pressed={isCapturing}
                        onClick={() => props.onStartRebind?.(id)}
                      >
                        {english.t(isCapturing ? "ui/settings/controls/press-key" : "ui/settings/controls/rebind")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </fieldset>
      ))}
    </div>
  );
}

/**
 * Toggles that stay in the stored record but are not player preferences (UX-22): the game rules are chosen
 * on the New Game screen, and the unit figures always show on selection.
 */
const NOT_PLAYER_PREFERENCES: readonly string[] = Object.keys({ raze_city: 0, random_events: 0, strategic_combat_only: 0, auto_unit_information: 0, fog_of_war: 0 });

/** The screen as markup. Pure: props in, elements out. */
export function SettingsView(props: ViewProps) {
  useLocale();
  const group = (id: GroupId) => toggleGroups.find((g) => g.id === id)!.toggles.filter((t) => !NOT_PLAYER_PREFERENCES.includes(t));
  const footer = (
    <>
      <button type="button" onClick={props.onOk}>
        {english.t("ui/settings/ok")}
      </button>
      {props.message && <p role="status">{props.message}</p>}
    </>
  );
  return (
    <Panel
      role="region"
      className="settings"
      size="m"
      title={english.t("ui/settings/heading")}
      onClose={props.onCancel ?? props.onOk}
      closeKey={false}
      footer={footer}
    >
      <div className="settings-tabs" role="tablist" aria-label={english.t("ui/settings/tab/heading")}>
        {SETTINGS_TABS.map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={props.tab === tab} data-tab={tab} onClick={() => props.onTab(tab)}>
            {english.t(TAB_KEYS[tab])}
          </button>
        ))}
      </div>
      {props.tab === SECTION_AUDIO && (
        <fieldset data-section={SECTION_AUDIO}>
          <legend>{english.t(GROUP_KEYS[GROUP_SOUND])}</legend>
          {VOLUME_FIELDS.map((field) => (
            <VolumeRow key={field} id={field} value={props.sound[field]} onChange={(value) => props.onVolume(field, value)} />
          ))}
          {group(GROUP_SOUND).map((id) => (
            <ToggleRow
              key={id}
              id={id}
              label={english.t(TOGGLE_KEYS[id])}
              description={english.t(TOGGLE_DESCRIPTION_KEYS[id])}
              value={props.toggles[id]}
              onChange={(value) => props.onToggle(id, value)}
            />
          ))}
        </fieldset>
      )}
      {props.tab === SECTION_MESSAGES && (
        <fieldset data-section={SECTION_MESSAGES}>
          <legend>{english.t(GROUP_KEYS.messages)}</legend>
          {group(GROUP_NAMES_GROUPS[1]).map((id) => (
            <ToggleRow
              key={id}
              id={id}
              label={english.t(TOGGLE_KEYS[id])}
              description={english.t(TOGGLE_DESCRIPTION_KEYS[id])}
              value={props.toggles[id]}
              onChange={(value) => props.onToggle(id, value)}
            />
          ))}
        </fieldset>
      )}
      {props.tab === SECTION_COMBAT && (
        <fieldset data-section={SECTION_COMBAT}>
          <legend>{english.t(GROUP_KEYS.combat)}</legend>
          {group(GROUP_NAMES_GROUPS[2]).map((id) => (
            <ToggleRow
              key={id}
              id={id}
              label={english.t(TOGGLE_KEYS[id])}
              description={english.t(TOGGLE_DESCRIPTION_KEYS[id])}
              value={props.toggles[id]}
              onChange={(value) => props.onToggle(id, value)}
            />
          ))}
        </fieldset>
      )}
      {props.tab === SECTION_DISPLAY && (
        <fieldset data-section={SECTION_DISPLAY}>
          <legend>{english.t(GROUP_KEYS.display)}</legend>
          {group(GROUP_NAMES_GROUPS[3]).map((id) => (
            <ToggleRow
              key={id}
              id={id}
              label={english.t(TOGGLE_KEYS[id])}
              description={english.t(TOGGLE_DESCRIPTION_KEYS[id])}
              value={props.toggles[id]}
              onChange={(value) => props.onToggle(id, value)}
            />
          ))}
          <div className="setting-row" data-setting="models">
            <label className="setting-select-row">
              <span className="setting-label">{english.t("ui/settings/models")}</span>
              <select
                value={props.display.models}
                aria-describedby={MODELS_DESC_IDS}
                onChange={(e) => props.onDisplay({ ...props.display, models: e.target.value as DisplaySettings["models"] })}
              >
                {MODEL_DETAILS.map((m) => (
                  <option key={m} value={m}>
                    {english.t(MODEL_KEYS[m])}
                  </option>
                ))}
              </select>
            </label>
            <p className="setting-desc" id={MODELS_DESC_IDS}>
              {english.t("ui/settings/desc/models")}
            </p>
          </div>
        </fieldset>
      )}
      {props.tab === SECTION_ACCESS && (
        <fieldset className="settings-access" data-section={SECTION_ACCESS}>
          <legend>{english.t("ui/settings/group/access")}</legend>
          {DISPLAY_FIELDS.map((field) => {
            const descId = `${field}${DESC_SUFFIX_IDS}`;
            return (
              <div className="setting-row" key={field} data-setting={field}>
                <label className="slider-row">
                  <span className="setting-label">{english.t(FIELD_KEYS[field])}</span>
                  <input
                    type="range"
                    min={DISPLAY_LIMITS.min}
                    max={DISPLAY_LIMITS.max}
                    step={DISPLAY_LIMITS.step}
                    value={props.display[field]}
                    style={rangeFill(props.display[field], DISPLAY_LIMITS.min, DISPLAY_LIMITS.max)}
                    aria-label={english.t(FIELD_KEYS[field])}
                    aria-describedby={descId}
                    onChange={(e) => props.onDisplay({ ...props.display, [field]: Number(e.target.value) })}
                  />
                  <output>{english.t("ui/settings/percent", { value: props.display[field] })}</output>
                </label>
                <p className="setting-desc" id={descId}>
                  {english.t(FIELD_DESCRIPTION_KEYS[field])}
                </p>
              </div>
            );
          })}
          <div className="setting-row" data-setting="palette">
            <label className="setting-select-row">
              <span className="setting-label">{english.t("ui/settings/palette")}</span>
              <select
                value={props.display.palette}
                aria-describedby={PALETTE_DESC_IDS}
                onChange={(e) => props.onDisplay({ ...props.display, palette: e.target.value as DisplaySettings["palette"] })}
              >
                {PALETTES.map((p) => (
                  <option key={p} value={p}>
                    {english.t(PALETTE_KEYS[p])}
                  </option>
                ))}
              </select>
            </label>
            <p className="setting-desc" id={PALETTE_DESC_IDS}>
              {english.t(PALETTE_DESCRIPTION_KEY)}
            </p>
          </div>
          {localeIds().length > 1 && (
          <div className="setting-row" data-setting="locale">
            <label className="setting-select-row">
              <span className="setting-label">{english.t("ui/settings/language")}</span>
              <select value={props.locale} onChange={(e) => props.onLocale(e.target.value)}>
                {localeIds().map((id) => (
                  <option key={id} value={id}>
                    {languageLabel(id)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          )}
        </fieldset>
      )}
      {props.tab === SECTION_CONTROLS && (
        <ControlsList
          keymap={props.keymap}
          capturing={props.capturing}
          onStartRebind={props.onStartRebind}
          onResetKeys={props.onResetKeys}
        />
      )}
      <div className="settings-reset">
        <button type="button" data-reset="defaults" onClick={props.onReset}>
          {english.t("ui/settings/reset")}
        </button>
        <a href="credits.html">{english.t("ui/menu/credits")}</a>
      </div>
      {props.confirming && (
        <ConfirmDialog
          kind="reset-defaults"
          prompt={english.t("ui/settings/reset-confirm")}
          onConfirm={props.onResetConfirm}
          onCancel={props.onResetCancel}
        />
      )}
    </Panel>
  );
}

/** The settings the screen edits: the parts the player changes here (T-889, T-913). */
export interface SettingsDraft {
  toggles: Settings["toggles"];
  sound: Settings["sound"];
  display: DisplaySettings;
  locale: string;
  keymap: Record<string, string>;
}

function draftOf(s: Settings): SettingsDraft {
  return { toggles: s.toggles, sound: s.sound, display: s.display, locale: s.locale, keymap: s.keymap };
}

function Screen(props: {
  initial: Settings;
  handlers: SettingsHandlers;
  onCancel?(): void;
  track(draft: SettingsDraft): void;
  onCapturingChange?(active: boolean): void;
}) {
  const { initial, handlers, onCancel, track, onCapturingChange } = props;
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(initial));
  const [tab, setTab] = useState<SettingsTab>(SECTION_AUDIO);
  const [capturing, setCapturing] = useState<ActionId | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | undefined>();
  // The session follows the screen live: a volume drag, switch or key rebind applies immediately, before OK.
  useEffect(() => {
    handlers.apply({ ...initial, ...draft });
  }, [draft]);
  useEffect(() => {
    onCapturingChange?.(capturing !== undefined);
    return () => onCapturingChange?.(false);
  }, [capturing, onCapturingChange]);
  const change = (next: SettingsDraft): void => {
    setDraft(next);
    track(next);
  };
  useEffect(() => {
    if (capturing === undefined) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      if (event.key === "Escape") {
        setCapturing(undefined);
        return;
      }
      if (MODIFIER_KEYS.includes(event.key)) return;
      const nextMap = rebind(buildKeymap(draft.keymap), capturing, keyName(event));
      change({ ...draft, keymap: overridesOf(nextMap) });
      setCapturing(undefined);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturing, draft]);
  return (
    <SettingsView
      toggles={draft.toggles}
      sound={draft.sound}
      display={draft.display}
      keymap={draft.keymap}
      tab={tab}
      locale={draft.locale}
      capturing={capturing}
      confirming={confirming}
      message={message}
      onTab={(nextTab) => {
        setCapturing(undefined);
        setTab(nextTab);
      }}
      onToggle={(id, value) => change({ ...draft, toggles: { ...draft.toggles, [id]: value } })}
      onDisplay={(display) => change({ ...draft, display })}
      onVolume={(field, value) => change({ ...draft, sound: { ...draft.sound, [field]: value } })}
      onLocale={(locale) => {
        change({ ...draft, locale });
        handlers.setLocale?.(locale);
      }}
      onStartRebind={(action) => setCapturing((prev) => (prev === action ? undefined : action))}
      onResetKeys={() => {
        setCapturing(undefined);
        change({ ...draft, keymap: {} });
      }}
      onReset={() => setConfirming(true)}
      onResetCancel={() => setConfirming(false)}
      onResetConfirm={() => {
        // SYS-05 defaults; the key bindings are the player's own and stay (T-889).
        const next = { ...draftOf(defaultSettings()), keymap: draft.keymap };
        setDraft(next);
        track(next);
        setConfirming(false);
        setMessage(english.t("ui/settings/reset-done"));
      }}
      onCancel={onCancel}
      onOk={() => {
        const settings: Settings = { ...initial, ...draft };
        handlers.apply(settings);
        handlers.save(settings).then(handlers.close, () => setMessage(english.t("ui/settings/failed")));
      }}
    />
  );
}

export interface MountedSettings {
  /** Shows the screen with these settings. */
  open(settings: Settings): void;
}

/** Mounts the screen in `host`. Esc applies the toggles shown, saves the record, and closes. */
export function mountSettings(host: HTMLElement, handlers: SettingsHandlers): MountedSettings {
  const root = freshRoot(host);
  let shown: Settings | undefined;
  let draft: SettingsDraft = draftOf(defaultSettings());
  let capturingKey = false;
  let opened = 0;
  const close = (): void => {
    shown = undefined;
    capturingKey = false;
    handlers.close();
  };
  const cancel = (): void => {
    if (!shown) return;
    const settings: Settings = { ...shown, ...draft };
    handlers.apply(settings);
    // Esc writes the record as OK does; a failed write still closes (the toggles apply).
    handlers.save(settings).then(close, close);
  };
  window.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !shown || capturingKey) return;
    event.preventDefault();
    cancel();
  });
  return {
    open(settings) {
      shown = settings;
      draft = draftOf(settings);
      capturingKey = false;
      opened += 1;
      root.render(
        <Screen
          key={opened}
          initial={settings}
          handlers={{ ...handlers, close }}
          onCancel={cancel}
          onCapturingChange={(active) => {
            capturingKey = active;
          }}
          track={(next) => {
            draft = next;
          }}
        />,
      );
    },
  };
}

/** Every action the Controls section lists, for tests and for the follow-up rebinding ticket. */
export const CONTROLLED_ACTIONS: readonly ActionId[] = ACTIONS;
export const CONTROLLED_DEFAULTS: Readonly<Record<ActionId, string>> = DEFAULT_KEYS;