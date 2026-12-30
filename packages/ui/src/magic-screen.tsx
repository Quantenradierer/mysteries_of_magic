// The Magic screen (ECO-08, MAG-14; T-109, T-911): unified resource & spellbook bar, three crystal
// power staves with locks, and the overland enchantments with Cancel. The wizards have a screen of
// their own (UX-07) and alchemy is in the Treasury (UX-20). Every number comes from the core's `MagicView`; the sliders send `MagicSetSplit` and `MagicSetLock`.
import { useState } from "react";
import { builders, type MagicView, type SessionReply, type Command } from "client-sdk";
import { english, formatNumber, getLocale } from "i18n";
import { useLocale } from "./use-locale";
import { ConfirmDialog } from "./confirm-dialog";
import data from "./magic-data.json";
import { rangeFill } from "./range-fill";
import screenKeys from "./screen-hotkeys.json";
import { InfoIcon } from "./help";
import { Panel } from "./panel-frame";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import { enchantmentCancel } from "./city-orders";
import { SkinImage, resourceIconKeys } from "./skin-image";
import { nameOf } from "./unit-window";

const STAT_TOKENS = ["gold", "mana", "mana-net", "fame", "power", "skill"] as const;
const MAGIC_RESOURCE_STATS: ReadonlySet<string> = new Set([STAT_TOKENS[0], STAT_TOKENS[1], STAT_TOKENS[3], STAT_TOKENS[4]]);
const PRESET_TOKENS = ["balanced", "mana", "research", "skill"] as const;
const PRESET_LABEL_KEYS: Record<(typeof PRESET_TOKENS)[number], string> = {
  balanced: "ui/magic/preset-balanced",
  mana: "ui/magic/preset-mana",
  research: "ui/magic/preset-research",
  skill: "ui/magic/preset-skill",
};
const SLIDER_TOKENS = ["mana", "research", "skill"] as const;
const REALM_SPLIT_RE = /^.*\//;
const STAVE_STEP = 50;
const CONFIRM_TOKENS = ["cancel-enchantment"] as const;

/** The screen as markup. Pure but for the open confirmation. */
export function MagicScreenView({
  view,
  ctx,
  onClose,
}: {
  view: MagicView;
  ctx: PanelContext;
  onClose?(): void;
}) {
  useLocale();
  const [confirmCancel, setConfirmCancel] = useState<{ id: number; record: string } | undefined>(undefined);
  const split = view.split as unknown as Record<string, number | boolean>;
  const keysActive = !confirmCancel;

  const enchantmentUpkeep = view.enchantments.reduce((sum, e) => sum + e.upkeep, 0);
  const manaUpkeep = view.upkeep_breakdown?.total ?? view.mana_upkeep ?? enchantmentUpkeep;
  const netMana = (view.shares[0] ?? 0) - manaUpkeep;
  const lockMana = Boolean(split.lock_mana);
  const lockResearch = Boolean(split.lock_research);
  const lockSkill = Boolean(split.lock_skill);
  const presetDisabled = (preset: (typeof PRESET_TOKENS)[number]): boolean => {
    switch (preset) {
      case "balanced":
        return lockMana || lockResearch || lockSkill;
      case "mana":
        return lockMana || (lockResearch && lockSkill);
      case "research":
        return lockResearch || (lockMana && lockSkill);
      case "skill":
        return lockSkill || (lockMana && lockResearch);
    }
  };
  const applyPreset = (preset: (typeof PRESET_TOKENS)[number]): void => {
    if (preset === PRESET_TOKENS[0]) {
      void (async () => {
        await ctx.run(builders.MagicSetSplit({ wizard: view.wizard, slider: SLIDER_TOKENS[0], share: 330n }));
        await ctx.run(builders.MagicSetSplit({ wizard: view.wizard, slider: SLIDER_TOKENS[1], share: 340n }));
      })();
      return;
    }
    void ctx.run(builders.MagicSetSplit({ wizard: view.wizard, slider: preset, share: 1000n }));
  };

  const summaryStats: Array<{ token: (typeof STAT_TOKENS)[number]; label: string; value: number; signed?: boolean }> = [
    { token: STAT_TOKENS[0], label: english.t("ui/magic/summary-gold"), value: view.gold },
    { token: STAT_TOKENS[1], label: english.t("ui/magic/summary-mana"), value: view.mana },
    { token: STAT_TOKENS[2], label: english.t("ui/magic/summary-mana-net"), value: netMana, signed: true },
    { token: STAT_TOKENS[3], label: english.t("ui/magic/summary-fame"), value: view.fame },
    { token: STAT_TOKENS[4], label: english.t("ui/magic/summary-power"), value: view.power },
    { token: STAT_TOKENS[5], label: english.t("ui/magic/summary-skill"), value: view.skill },
  ];

  return (
    <Panel
      role="region"
      id="magic-screen"
      className="magic-room"
      size="l"
      title={english.t("ui/magic/title")}
      onClose={onClose}
      closeKey={keysActive}
      footer={
        <>
          {onClose ? (
            <button type="button" aria-keyshortcuts={keysActive ? screenKeys.magic.ok : undefined} onClick={onClose}>
              {english.t("ui/button/ok")}
            </button>
          ) : null}
          {ctx.message ? <p id="magic-message">{ctx.message}</p> : null}
        </>
      }
    >
      <div className="magic-header-summary">
        <ul id="magic-stock" className="magic-summary-bar">
          {summaryStats.map((s) => (
            <li
              key={s.token}
              className="magic-stat-chip"
              data-stat={s.token}
              data-bad={s.signed && s.value < 0 ? "" : undefined}
            >
              {MAGIC_RESOURCE_STATS.has(s.token) ? <SkinImage className="magic-stat-icon" size={16} keys={resourceIconKeys(s.token)} /> : null}
              <span className="magic-stat-label">{s.label}</span>{" "}
              <strong className="magic-stat-value">
                {s.signed && s.value > 0 ? `+${formatNumber(s.value, getLocale().id)}` : formatNumber(s.value, getLocale().id)}
              </strong>
            </li>
          ))}
        </ul>
        <div id="magic-books" className="magic-books-strip">
          <span className="magic-books-label">{english.t("ui/magic/books-label")}</span>
          {view.books.length === 0 ? (
            <span className="magic-books-none">{english.t("ui/magic/none")}</span>
          ) : (
            view.books.map(([realm, count]) => (
              <span key={realm} className="magic-book-pill" data-realm={realm.replace(REALM_SPLIT_RE, "")}>
                {nameOf(realm)} {count}
              </span>
            ))
          )}
        </div>
      </div>

      <div id="magic-presets" className="magic-presets" role="group" aria-label={english.t("ui/magic/presets-label")}>
        <span className="magic-presets-label">{english.t("ui/magic/presets-label")}</span>
        <div className="magic-preset-buttons">
          {PRESET_TOKENS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="magic-preset-btn"
              data-preset={preset}
              disabled={presetDisabled(preset)}
              onClick={() => applyPreset(preset)}
            >
              {english.t(PRESET_LABEL_KEYS[preset])}
            </button>
          ))}
        </div>
      </div>

      <ul id="magic-sliders">
        {data.sliders.map((slider, i) => {
          const sharePct = Number(split[slider.id]) / 10;
          const label = english.t(slider.label);
          return (
            <li key={slider.id} className="crystal-stave" data-slider={slider.id}>
              <span
                className="stave-tube"
                role="img"
                aria-label={english.t("ui/magic/stave", { label, points: view.shares[i] ?? 0 })}
                data-fill={sharePct}
              >
                <span className="stave-liquid" style={{ height: `${Math.min(100, Math.max(0, sharePct))}%` }} />
              </span>
              <div className="stave-body">
                <div className="stave-head">
                  <span className="stave-name">{label}</span>
                  <output className="stave-readout">
                    {english.t("ui/magic/stave-share", { share: sharePct, points: view.shares[i] ?? 0 })}
                  </output>
                </div>
                <div className="stave-track">
                  <button
                    type="button"
                    className="stave-step-btn"
                    disabled={Number(split[slider.id]) <= 0}
                    aria-label={english.t("ui/magic/stave-step-down", { slider: label })}
                    onClick={() =>
                      void ctx.run(
                        builders.MagicSetSplit({
                          wizard: view.wizard,
                          slider: slider.id,
                          share: BigInt(Math.max(0, Number(split[slider.id]) - STAVE_STEP)),
                        }),
                      )
                    }
                  >
                    −
                  </button>
                  <input
                    type="range"
                    className="stave-range"
                    min={0}
                    max={1000}
                    step={10}
                    value={Number(split[slider.id])}
                    style={rangeFill(Number(split[slider.id]), 0, 1000)}
                    aria-label={label}
                    onChange={(e) => void ctx.run(builders.MagicSetSplit({ wizard: view.wizard, slider: slider.id, share: BigInt(e.target.value) }))}
                  />
                  <button
                    type="button"
                    className="stave-step-btn"
                    disabled={Number(split[slider.id]) >= 1000}
                    aria-label={english.t("ui/magic/stave-step-up", { slider: label })}
                    onClick={() =>
                      void ctx.run(
                        builders.MagicSetSplit({
                          wizard: view.wizard,
                          slider: slider.id,
                          share: BigInt(Math.min(1000, Number(split[slider.id]) + STAVE_STEP)),
                        }),
                      )
                    }
                  >
                    +
                  </button>
                </div>
                <div className="stave-foot">
                  <label className="stave-lock">
                    <input
                      type="checkbox"
                      checked={Boolean(split[`lock_${slider.id}`])}
                      aria-label={english.t("ui/magic/lock", { slider: label })}
                      onChange={(e) => void ctx.run(builders.MagicSetLock({ wizard: view.wizard, slider: slider.id, locked: e.target.checked }))}
                    />
                    {english.t("ui/magic/locked")}
                  </label>
                  <InfoIcon topic={{ kind: "term", id: data.terms[slider.id as keyof typeof data.terms] }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="magic-enchantments-head">
        <h3>{english.t("ui/magic/enchantments")}</h3>
        {view.enchantments.length > 0 ? (
          <span className="magic-enchantments-upkeep">
            {english.t("ui/magic/enchantment-upkeep-total", {
              upkeep: view.enchantments.reduce((sum, e) => sum + e.upkeep, 0),
            })}
          </span>
        ) : null}
      </div>
      {view.enchantments.length === 0 ? (
        <p className="empty-state">{english.t("ui/magic/enchantments-none")}</p>
      ) : (
        <ul id="magic-enchantments" className="enchantment-scroll" role="group" aria-label={english.t("ui/magic/enchantment-scroll")}>
          {view.enchantments.map((e) => (
            <li key={e.id}>
              <span>{english.t("ui/enchantment/row", { name: nameOf(e.record), upkeep: e.upkeep })}</span>
              <button type="button" onClick={() => setConfirmCancel({ id: e.id, record: e.record })}>
                {english.t("ui/button/cancel-enchantment")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {confirmCancel ? (
        <ConfirmDialog
          kind={CONFIRM_TOKENS[0]}
          prompt={english.t("ui/confirm/cancel-enchantment", { name: nameOf(confirmCancel.record) })}
          onConfirm={() => {
            const id = confirmCancel.id;
            setConfirmCancel(undefined);
            void ctx.run(enchantmentCancel(id));
          }}
          onCancel={() => setConfirmCancel(undefined)}
        />
      ) : null}
    </Panel>
  );
}

export type MountedMagic = MountedPanel<MagicView>;

/** Mounts the Magic screen in `host`; `send` submits a command for the seat. */
export function mountMagicScreen(
  host: HTMLElement,
  send: (cmd: Command) => Promise<SessionReply>,
  onClose?: () => void,
): MountedMagic {
  return mountPanel<MagicView>(host, send, (view, ctx) => <MagicScreenView view={view} ctx={ctx} onClose={onClose} />);
}
