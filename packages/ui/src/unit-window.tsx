// The unit info window (UNT-02, LP-05, UX-05; T-107a): a unit's record and description, all its numbers
// with the maths behind them, its rank, upkeep, abilities and enchantments. What it lacks has no box. Every ability and
// enchantment opens its help on a right-click (`data-help`). `UnitWindowView` is pure markup;
// `mountUnitWindow` owns the React root. Nothing is computed here: the core's `UnitView` carries the
// stats and their explanations.
import { useState } from "react";
import { useLocale } from "./use-locale";
import { freshRoot } from "./fresh-root";
import type { UnitView } from "client-sdk";
import { english } from "i18n";
import { ensureWizardName } from "./wizard-names";
import { ConfirmDialog } from "./confirm-dialog";
import { nameOf } from "./content-names";
import { ExplainTable } from "./explain-table";
import { HELP_IDS as H, helpAttr, helpButton, topicText } from "./help";
import { bindHotkeys } from "./hotkeys";
import { Panel } from "./panel-frame";
import keys from "./screen-hotkeys.json";
import { SkinImage, unitFigureKeys } from "./skin-image";
import { SubLayer } from "./sub-dialog";
import { UnitAbilities, UnitNumbers, rankLine, upkeepText } from "./unit-numbers";

export { humanizeId, nameOf } from "./content-names";

/** The label of an item: the name its forger gave it, else its type; then its powers, when it has any. */
export function itemLabel(item: { record: string; powers: string[]; name?: string | null }): string {
  const name = item.name ?? nameOf(item.record);
  return item.powers.length === 0 ? name : english.t("ui/armies/item", { name, powers: item.powers.map(nameOf).join(", ") });
}

/** One equipment slot of a hero, for the Hero detail panel (UI-06, T-115d). */
export interface HeroSlotDetail {
  kind: string;
  item?: { record: string; powers: string[]; name?: string | null };
}

/** Hero-specific detail shown on right-clicking a hero: level, abilities and item slots (UI-06, T-115d). */
export interface HeroDetail {
  slots: HeroSlotDetail[];
}

/** What a hero carries, slot by slot (UI-06, T-115d). Its rank and abilities stand with the unit's own. */
export function HeroDetailPanel({ hero }: { hero: HeroDetail }) {
  if (hero.slots.length === 0) return null;
  return (
    <div id="hero-detail" className="hero-detail-card">
      <h3>{english.t("ui/unit-window/items")}</h3>
      <ul id="hero-detail-items">
        {hero.slots.map((slot, i) => (
          <li key={i} data-hero-slot={i}>
            {english.t("ui/unit-window/item-line", { kind: nameOf(slot.kind), item: slot.item ? itemLabel(slot.item) : english.t("ui/armies/slot-empty") })}
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface UnitWindowProps {
  view?: UnitView;
  /** Hero detail (level, abilities, equipped items) when the right-clicked unit is a hero (T-115d). */
  hero?: HeroDetail;
  /** The stat whose explain table is open, if any. */
  open?: number;
  /** The reply to the last command (cancelling an enchantment or disbanding), already a message. */
  message?: string;
  onExplain(stat: number): void;
  onCancel(enchantment: number): void;
  onDisband?(): void;
  onClose(): void;
}

const UNIT_WINDOW_TOKENS = ["unit-window-panel", "dialog"] as const;

function UnitSpriteFallback() {
  return (
    <svg className="unit-window-sprite-fallback" viewBox="0 0 32 32" width={48} height={48} aria-hidden="true" focusable="false">
      <rect x={2} y={2} width={28} height={28} rx={4} fill="#2a241c" stroke="#c8a862" strokeWidth={1.5} />
      <circle cx={16} cy={11} r={4.5} fill="#e8d8b8" />
      <path d="M9 26c0-4.5 3-7 7-7s7 2.5 7 7" fill="#c8a862" />
    </svg>
  );
}

/** The window as markup. Pure: props in, elements out. */
export function UnitWindowView({ view, hero, open, message, onExplain, onCancel, onDisband, onClose }: UnitWindowProps) {
  useLocale();
  const [confirm, setConfirm] = useState<{ kind: "disband" } | { kind: "cancel"; id: number; record: string } | undefined>(undefined);
  if (!view) return null;
  const title = view.record ? nameOf(view.record) : english.t("ui/unit/unknown");
  const card = view.card;
  const explained = open === undefined ? undefined : view.stats.find((stat) => stat.stat === open);
  const desc = view.record ? topicText({ kind: "unit", id: view.record }) : undefined;
  return (
    <Panel
      id="unit-window-panel"
      className={UNIT_WINDOW_TOKENS[0]}
      size="m"
      role={UNIT_WINDOW_TOKENS[1]}
      ariaModal={true}
      ariaLabel={english.t("ui/unit-window/label")}
      title={title}
      subtitle={card ? rankLine(card) : undefined}
      onClose={onClose}
      closeKey={!confirm}
      footer={
        <>
          {message ? <p id="unit-message">{message}</p> : null}
          {view.mine && onDisband ? (
            <details className="unit-more">
              <summary aria-label={english.t("ui/unit-window/more-label", { name: title })}>{english.t("ui/unit-window/more")}</summary>
              <div className="unit-more-menu">
                <button type="button" className="unit-disband-btn" onClick={() => setConfirm({ kind: "disband" })}>
                  {english.t("ui/button/disband")}
                </button>
              </div>
            </details>
          ) : null}
          <button type="button" data-help={helpButton(H.close)} aria-keyshortcuts={confirm ? undefined : keys.esc} onClick={onClose}>
            {english.t("ui/button/ok")}
          </button>
        </>
      }
    >
      <div className="unit-window-head">
        <SkinImage className="unit-window-sprite" size={128} keys={unitFigureKeys(view.record ?? undefined)} fallback={<UnitSpriteFallback />} />
        <div className="unit-window-meta">
          {!view.mine && view.owner != null ? <p id="unit-owner">{english.t("ui/unit-window/owner", { wizard: ensureWizardName(view.owner) })}</p> : null}
          {desc && desc !== english.t("ui/help/none") ? <p id="unit-desc">{desc}</p> : null}
          {card ? <UnitAbilities id="unit-abilities" card={card} /> : null}
          {card?.upkeep ? (
            <p id="unit-upkeep" data-help={helpAttr({ kind: "term", id: "upkeep" })}>
              {english.t("ui/numbers/upkeep-line", { costs: upkeepText(card.upkeep) })}
            </p>
          ) : null}
        </div>
      </div>
      {card ? <UnitNumbers id="unit-stats" card={card} explained={view.stats.map((stat) => stat.stat)} open={open} onExplain={onExplain} /> : null}
      {explained ? <ExplainTable explanation={explained.explanation} /> : null}
      {view.enchantments.length > 0 ? (
        <>
          <h3>{english.t("ui/unit-window/enchantments")}</h3>
          <ul id="unit-enchantments">
            {view.enchantments.map((e) => (
              <li key={e.id} data-help={helpAttr({ kind: "spell", id: e.record })}>
                {english.t("ui/enchantment/row", { name: nameOf(e.record), upkeep: e.upkeep })}
                {e.cancel ? (
                  <>
                    {" "}
                    <button type="button" data-help={helpButton(H.cancelEnchantment)} onClick={() => setConfirm({ kind: "cancel", id: e.id, record: e.record })}>
                      {english.t("ui/button/cancel-enchantment")}
                    </button>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {hero ? <HeroDetailPanel hero={hero} /> : null}
      {confirm ? (
        <SubLayer>
          <ConfirmDialog
            kind={confirm.kind === "disband" ? keys.tokens.disband : keys.tokens.cancelEnchantment}
            prompt={
              confirm.kind === "disband"
                ? english.t("ui/confirm/disband", { name: title })
                : english.t("ui/confirm/cancel-enchantment", { name: nameOf(confirm.record) })
            }
            onConfirm={() => {
              const next = confirm;
              setConfirm(undefined);
              if (next.kind === "disband") onDisband?.();
              else onCancel(next.id);
            }}
            onCancel={() => setConfirm(undefined)}
          />
        </SubLayer>
      ) : null}
    </Panel>
  );
}

export interface MountedUnitWindow {
  /** Shows a unit's view (and optional hero detail), or closes the window with `null`. */
  show(view: UnitView | null, hero?: HeroDetail): void;
  /** The view on show, if any. */
  current(): UnitView | undefined;
  /** Sets the line under the window (the reply to a cancel or disband). */
  say(message: string): void;
  /** Stops listening for hotkeys. */
  dispose(): void;
}

/**
 * Mounts the window in `host`. `cancel` sends `EnchCancel` for one enchantment and resolves with
 * the message to show; the page refreshes the view after it. `onClosed` runs when the player closes it.
 */
export function mountUnitWindow(
  host: HTMLElement,
  cancel: (enchantment: number) => Promise<string>,
  onClosed: () => void = () => {},
  disband?: (unit: number) => Promise<string>,
): MountedUnitWindow {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let state: { view?: UnitView; hero?: HeroDetail; open?: number; message?: string } = {};
  const draw = (): void => {
    host.hidden = !state.view;
    root.render(
      <UnitWindowView
        {...state}
        onExplain={(stat) => {
          state = { ...state, open: state.open === stat ? undefined : stat };
          draw();
        }}
        onCancel={(id) => void cancel(id).then((message) => say(message))}
        onDisband={
          disband
            ? () => {
                if (!state.view) return;
                void disband(state.view.id).then((message) => say(message));
              }
            : undefined
        }
        onClose={() => {
          state = {};
          draw();
          onClosed();
        }}
      />,
    );
  }
  function say(message: string): void {
    state = { ...state, message };
    draw();
  }
  draw();
  return {
    show(view, hero) {
      state = view
        ? { view, hero, open: state.view?.id === view.id ? state.open : undefined, message: state.view?.id === view.id ? state.message : undefined }
        : {};
      draw();
    },
    current: () => state.view,
    say: say,
    dispose: unbind,
  };
}
