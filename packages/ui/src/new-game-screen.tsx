// The new-game options screen (T-105): mode, difficulty, wizards, land, magic and map size. The
// lists come from the setup content (`new-game.ts`). The screen never starts a game itself: `onStart`
// hands the page the picked options.
import { useState } from "react";
import { freshRoot } from "./fresh-root";
import { english, labelText } from "i18n";
import { useLocale } from "./use-locale";
import { bindHotkeys } from "./hotkeys";
import keys from "./screen-hotkeys.json";
import { DEFAULT_RULES, GameMode, clampInt, defaultOptions, minMapSize, optionsValid, type GameRules, type ModChoice, type NewGameLists, type NewGameOptions } from "./new-game";
import { Segmented } from "./segmented";
import { rangeFill } from "./range-fill";
import { MAP_PRESETS, MAP_PRESET_KEYS, SETUP_STEP_KEYS, SETUP_STEP_TOKENS, mapPresetFor } from "./guided-setup";

/** The progress line of a setup step ("Step 1 of 4: World"). Shared by the world screen and the summary. */
export function StepHeader(props: { step: number }) {
  const { step } = props;
  const total = SETUP_STEP_TOKENS.length;
  const name = english.t(SETUP_STEP_KEYS[SETUP_STEP_TOKENS[step]!]);
  return (
    <nav className="step-header" aria-label={english.t("ui/new-game/step/progress", { step: step + 1, total, name })}>
      <ol>
        {SETUP_STEP_TOKENS.map((token, i) => (
          <li key={token} aria-current={i === step ? SCREEN_TOKENS.step : undefined} data-done={i < step || undefined}>
            {english.t(SETUP_STEP_KEYS[token])}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The one-line effect under an option group: the description of the selected entry, from i18n. */
// Protocol and DOM tokens of this screen, not user-facing text.
const SCREEN_TOKENS = { step: "step", polite: "polite", custom: "custom", desc: "/desc" } as const;

function Effect(props: { nameKey: string | undefined }) {
  if (props.nameKey === undefined) return null;
  const key = `${props.nameKey}${SCREEN_TOKENS.desc}`;
  const text = english.t(key);
  return text === key ? null : <p className="option-effect">{text}</p>;
}

export interface NewGameHandlers {
  start(options: NewGameOptions): void;
  back(): void;
  /** One click into a game with the default choices (UX-17). */
  quick?(options: NewGameOptions): void;
  /** Toggles an installed mod on or off from the new-game screen. */
  toggleMod?(id: string, enabled: boolean): void;
}

/** The mode choices in screen order, with their catalogue keys. */
const MODES: { mode: GameMode; key: string }[] = [
  { mode: GameMode.Single, key: "ui/new-game/mode/single" },
  { mode: GameMode.Hotseat, key: "ui/new-game/mode/hotseat" },
];

const RULE_ROWS: { key: string; hint: string; read(r: GameRules): boolean; write(r: GameRules, on: boolean): GameRules }[] = [
  { key: "ui/new-game/rules/raze", hint: "ui/new-game/rules/raze-hint", read: (r) => r.raze, write: (r, raze) => ({ ...r, raze }) },
  { key: "ui/new-game/rules/random-events", hint: "ui/new-game/rules/random-events-hint", read: (r) => r.randomEvents, write: (r, randomEvents) => ({ ...r, randomEvents }) },
  { key: "ui/new-game/rules/strategic", hint: "ui/new-game/rules/strategic-hint", read: (r) => r.strategic, write: (r, strategic) => ({ ...r, strategic }) },
  { key: "ui/new-game/rules/fog-of-war", hint: "ui/new-game/rules/fog-of-war-hint", read: (r) => r.fogOfWar, write: (r, fogOfWar) => ({ ...r, fogOfWar }) },
];

interface ViewProps {
  lists: NewGameLists;
  options: NewGameOptions;
  mods?: ModChoice[];
  message?: string;
  onChange(options: NewGameOptions): void;
  onToggleMod?(id: string, enabled: boolean): void;
  onStart(): void;
  onQuick?(): void;
  onBack(): void;
}

/** The options as markup. Pure: props in, elements out. */
export function NewGameView(props: ViewProps) {
  useLocale();
  const { lists, options, onChange } = props;
  const preset = mapPresetFor(options.width, options.height);
  const [customMap, setCustomMap] = useState(false);
  const { minWidth, minHeight } = minMapSize(lists);
  const mapTooSmall = options.width < minWidth || options.height < minHeight;
  const set = (patch: Partial<NewGameOptions>) => onChange({ ...options, ...patch });
  const rules = options.rules ?? DEFAULT_RULES;
  const humans = options.humans ?? Math.max(1, options.wizards - options.autoSeats.length);
  const ai = options.ai ?? options.autoSeats.length;
  return (
    <section className="new-game" role="region" aria-label={english.t("ui/new-game/heading")}>
      <StepHeader step={0} />
      <h2>{english.t("ui/new-game/heading")}</h2>
      <div className="form-group">
        <label className="form-control-label">{english.t("ui/new-game/mode")}</label>
        <Segmented
          name={english.t("ui/new-game/mode")}
          options={MODES.map(({ mode, key }) => ({ value: String(mode), label: english.t(key) }))}
          value={String(options.mode === GameMode.AiVsAi ? GameMode.Single : options.mode)}
          onChange={(value) => {
            const mode = Number(value) as GameMode;
            if (mode === GameMode.Hotseat && options.humans === undefined) {
              const total = Math.max(options.wizards, 2);
              const autoSeats = Array.from({ length: total - 2 }, (_, i) => 2 + i);
              set({ mode, humans: 2, ai: autoSeats.length, wizards: total, autoSeats });
            } else set({ mode });
          }}
        />
      </div>
      <div className="form-group">
        <label className="form-control-label">{english.t("ui/new-game/difficulty")}</label>
        <Segmented
          name={english.t("ui/new-game/difficulty")}
          options={lists.difficulties.map((d) => ({ value: d.id, label: labelText(d.nameKey) }))}
          value={options.difficulty}
          onChange={(value) => set({ difficulty: value })}
        />
        <Effect nameKey={lists.difficulties.find((d) => d.id === options.difficulty)?.nameKey} />
      </div>
      {options.mode === GameMode.Hotseat && (() => {
        const min = 1;
        const max = lists.wizards.max;
        const label = english.t("ui/new-game/seat/human");
        return (
          <div className="form-group">
            <label className="form-control-label" htmlFor="new-game-humans">
              {label}
            </label>
            <div className="slider-row">
              <input
                id="new-game-humans"
                type="range"
                min={min}
                max={max}
                step={1}
                value={humans}
                style={rangeFill(humans, min, max)}
                aria-label={label}
                onChange={(e) => {
                  const nextHumans = Number(e.target.value);
                  const nextAi = nextHumans < lists.wizards.min && ai === 0 ? 1 : ai;
                  const wizards = nextHumans + nextAi;
                  const autoSeats = Array.from({ length: nextAi }, (_, i) => nextHumans + i);
                  set({ humans: nextHumans, ai: nextAi, wizards, autoSeats });
                }}
              />
              <output aria-live={SCREEN_TOKENS.polite}>{humans}</output>
              <span className="opponents-range">
                {english.t("ui/new-game/opponents/range", { min, max })}
              </span>
            </div>
          </div>
        );
      })()}
      {(() => {
        const hotseat = options.mode === GameMode.Hotseat;
        const min = hotseat ? (humans >= lists.wizards.min ? 0 : 1) : options.mode === GameMode.AiVsAi ? lists.wizards.min : lists.wizards.min - 1;
        const max = options.mode === GameMode.AiVsAi ? lists.wizards.max : lists.wizards.max - 1;
        const value = hotseat ? ai : options.mode === GameMode.AiVsAi ? options.wizards : options.wizards - 1;
        const label = english.t("ui/new-game/opponents");
        return (
          <div className="form-group">
            <label className="form-control-label" htmlFor="new-game-opponents">
              {label}
            </label>
            <div className="slider-row">
              <input
                id="new-game-opponents"
                type="range"
                min={min}
                max={max}
                step={1}
                value={value}
                style={rangeFill(value, min, max)}
                aria-label={label}
                onChange={(e) => {
                  if (hotseat) {
                    const nextAi = Number(e.target.value);
                    const wizards = humans + nextAi;
                    const autoSeats = Array.from({ length: nextAi }, (_, i) => humans + i);
                    set({ humans, ai: nextAi, wizards, autoSeats });
                  } else {
                    const wizards = options.mode === GameMode.AiVsAi ? Number(e.target.value) : Number(e.target.value) + 1;
                    set({ wizards, autoSeats: options.autoSeats.filter((s) => s < wizards) });
                  }
                }}
              />
              <output aria-live={SCREEN_TOKENS.polite}>{value}</output>
              <span className="opponents-range">
                {english.t("ui/new-game/opponents/range", { min, max })}
              </span>
            </div>
            {hotseat && options.wizards > lists.wizards.max && (
              <p className="field-error" role="alert">
                {english.t("ui/new-game/hotseat-cap", {
                  max: lists.wizards.max,
                  humans,
                  maxAi: Math.max(0, lists.wizards.max - humans),
                })}
              </p>
            )}
          </div>
        );
      })()}
      <div className="form-group">
        <label className="form-control-label">{english.t("ui/new-game/land")}</label>
        <Segmented
          name={english.t("ui/new-game/land")}
          options={lists.lands.map((l) => ({ value: l.id, label: labelText(l.nameKey) }))}
          value={options.land}
          onChange={(value) => set({ land: value })}
        />
        <Effect nameKey={lists.lands.find((l) => l.id === options.land)?.nameKey} />
      </div>
      <div className="form-group">
        <label className="form-control-label">{english.t("ui/new-game/magic")}</label>
        <Segmented
          name={english.t("ui/new-game/magic")}
          options={lists.magics.map((m) => ({ value: m.id, label: labelText(m.nameKey) }))}
          value={options.magic}
          onChange={(value) => set({ magic: value })}
        />
        <Effect nameKey={lists.magics.find((m) => m.id === options.magic)?.nameKey} />
      </div>
      {props.mods && props.mods.length > 0 && (
        <fieldset className="game-mods" data-group="game-mods">
          <legend>{english.t("ui/new-game/mods")}</legend>
          {props.mods.map((m) => (
            <label key={m.id} className="toggle-row">
              <input
                type="checkbox"
                data-mod={m.id}
                checked={m.enabled}
                onChange={(e) => props.onToggleMod?.(m.id, e.target.checked)}
              />
              <span>{m.label}</span>
            </label>
          ))}
        </fieldset>
      )}
      <details className="advanced">
        <summary>{english.t("ui/new-game/advanced")}</summary>
      <div className="form-group">
        <label className="form-control-label">{english.t("ui/new-game/map-size")}</label>
        <Segmented
          name={english.t("ui/new-game/map-size")}
          options={[
            ...MAP_PRESETS.map((p, i) => ({ value: String(i), label: english.t(MAP_PRESET_KEYS[i]!) })),
            { value: SCREEN_TOKENS.custom, label: english.t("ui/new-game/map-preset/custom") },
          ]}
          value={customMap || preset < 0 ? SCREEN_TOKENS.custom : String(preset)}
          onChange={(value) => {
            if (value === "custom") setCustomMap(true);
            else {
              setCustomMap(false);
              const p = MAP_PRESETS[Number(value)]!;
              set({ width: Math.min(p.width, lists.map.maxWidth), height: Math.min(p.height, lists.map.maxHeight) });
            }
          }}
        />
      </div>
      {(customMap || preset < 0) && (
      <fieldset>
        <legend>{english.t("ui/new-game/map-size")}</legend>
        <div className="map-custom-size">
          <label>
            {english.t("ui/new-game/width")}{" "}
            <input
              type="number"
              min={minWidth}
              max={lists.map.maxWidth}
              value={options.width}
              onChange={(e) => set({ width: clampInt(Math.trunc(Number(e.target.value)) || 0, 0, lists.map.maxWidth) })}
            />
          </label>
          <label>
            {english.t("ui/new-game/height")}{" "}
            <input
              type="number"
              min={minHeight}
              max={lists.map.maxHeight}
              value={options.height}
              onChange={(e) => set({ height: clampInt(Math.trunc(Number(e.target.value)) || 0, 0, lists.map.maxHeight) })}
            />
          </label>
        </div>
        {mapTooSmall && (
          <p className="field-error" role="alert">
            {english.t("ui/new-game/map-size-min", { width: minWidth, height: minHeight })}
          </p>
        )}
      </fieldset>
      )}
        <fieldset className="game-rules" data-group="game-rules">
          <legend>{english.t("ui/new-game/rules")}</legend>
          {RULE_ROWS.map(({ key, hint, read, write }) => (
            <label key={key} className="toggle-row">
              <input
                type="checkbox"
                data-rule={key}
                checked={read(rules)}
                onChange={(e) => set({ rules: write(rules, e.target.checked) })}
              />
              <span>{english.t(key)}</span>
              <small>{english.t(hint)}</small>
            </label>
          ))}
        </fieldset>
      </details>
      <footer className="setup-actions">
        <button type="button" aria-keyshortcuts={keys.esc} onClick={props.onBack}>
          {english.t("ui/new-game/step/back")}
        </button>
        {props.onQuick && (
          <button type="button" className="quick-start" onClick={props.onQuick}>
            {english.t("ui/new-game/quick-start")}
          </button>
        )}
        <button type="button" className="primary" onClick={props.onStart} disabled={!optionsValid(lists, options)}>
          {english.t("ui/new-game/step/next")}
        </button>
      </footer>
      {props.message && <p role="status">{props.message}</p>}
    </section>
  );
}

export interface MountedNewGame {
  /** Shows the screen again with the preselected options. */
  reset(): void;
  /** Sets the options the screen shows, over the preselected ones (the stored last options, T-500). */
  seed(options: Partial<NewGameOptions>): void;
  /** Sets the mods shown in the new-game mod selector. */
  setMods(mods: ModChoice[]): void;
  /** Stops listening for the screen's hotkeys (Esc). */
  dispose(): void;
}

/** Mounts the new-game screen in `host`, starting from the preselected options. */
export function mountNewGame(host: HTMLElement, lists: NewGameLists, handlers: NewGameHandlers): MountedNewGame {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let options = defaultOptions(lists);
  let mods: ModChoice[] = [];
  let message: string | undefined;

  const draw = (): void => {
    root.render(
      <NewGameView
        lists={lists}
        options={options}
        mods={mods}
        message={message}
        onChange={(next) => {
          options = next;
          message = undefined;
          draw();
        }}
        onToggleMod={handlers.toggleMod}
        onStart={() => {
          if (!optionsValid(lists, options)) {
            message = english.t("ui/new-game/invalid");
            draw();
            return;
          }
          handlers.start(options);
        }}
        onQuick={handlers.quick ? () => handlers.quick!(defaultOptions(lists)) : undefined}
        onBack={handlers.back}
      />,
    );
  };

  draw();
  return {
    reset() {
      options = defaultOptions(lists);
      message = undefined;
      draw();
    },
    seed(patch) {
      options = { ...options, ...patch };
      message = undefined;
      draw();
    },
    setMods(next) {
      mods = next;
      draw();
    },
    dispose: unbind,
  };
}
