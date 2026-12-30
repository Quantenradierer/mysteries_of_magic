// The item designer (ITM-02, ITM-03; T-110a): an item type, bonus points and powers (only those the
// core offers this wizard), and the cost preview with its lines. The price is the core's: every
// change asks `quote` and shows what comes back, line by line, or the reason the core refuses.
// Create sends `ItemCreate`, which starts the overland cast (ITM-03): the previewed cost is paid over
// the turns of the cast and the item arrives when it completes.
import { useEffect, useState } from "react";
import { builders, type Command, type DesignerView, type ItemDesign, type QuoteView, type SessionReply } from "client-sdk";
import { english } from "i18n";
import type { PanelContext } from "./panel";
import { Panel } from "./panel-frame";
import { replyText } from "./reasons";
import screenKeys from "./screen-hotkeys.json";
import { nameOf } from "./content-names";
import { ItemGlyph, typeIcon } from "./item-view";

const DESIGNER_PANEL_TOKENS = ["designer-panel", "region", "selected", "open", "designer-bonus-help", "true", "-", "+", "×"] as const;
const POWERS_PER_PAGE = 8;

export interface DesignerProps {
  view: DesignerView;
  ctx: PanelContext;
  quote(design: ItemDesign): Promise<QuoteView | null>;
  onClose?(): void;
}

/** The name of a design: the one the forger typed, else the type with its powers. */
export function designName(design: ItemDesign): string {
  if (design.name) return design.name;
  return [nameOf(design.record), ...design.powers.map(nameOf)].join(" · ");
}

interface StepperProps {
  id: string;
  value: number;
  min: number;
  max?: number;
  decLabel: string;
  incLabel: string;
  describedBy?: string;
  onChange(next: number): void;
}

function Stepper({ id, value, min, max, decLabel, incLabel, describedBy, onChange }: StepperProps) {
  const clamp = (n: number): number => {
    const floored = Number.isFinite(n) ? Math.floor(n) : min;
    const low = Math.max(min, floored);
    return max !== undefined ? Math.min(max, low) : low;
  };
  return (
    <div className="designer-stepper">
      <button
        type="button"
        className="designer-step-btn"
        aria-label={decLabel}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - 1))}
      >
        {DESIGNER_PANEL_TOKENS[6]}
      </button>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        aria-describedby={describedBy}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <button
        type="button"
        className="designer-step-btn"
        aria-label={incLabel}
        disabled={max !== undefined && value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        {DESIGNER_PANEL_TOKENS[7]}
      </button>
    </div>
  );
}

export function ItemDesignerView({ view, ctx, quote, onClose }: DesignerProps) {
  const [record, setRecord] = useState(view.types[0]?.id ?? "");
  const [bonus, setBonus] = useState(0);
  const [powers, setPowers] = useState<string[]>([]);
  // Until the player picks an icon, the picture follows the item type.
  const [pickedIcon, setIcon] = useState<number | undefined>(undefined);
  const [itemName, setItemName] = useState("");
  const [spell, setSpell] = useState<string | null>(null);
  const [charges, setCharges] = useState(1);
  const [powerQuery, setPowerQuery] = useState("");
  const [powerPage, setPowerPage] = useState(1);
  const [price, setPrice] = useState<QuoteView | null>(null);

  const icon = pickedIcon ?? (view.icons === null || typeIcon(record) < view.icons ? typeIcon(record) : 0);
  const type = view.types.find((t) => t.id === record);
  const fits = (p: { allowed_on?: string[] }, on: string): boolean => p.allowed_on === undefined || p.allowed_on.includes(on);

  const groupOf = (id: string): string | undefined => view.powers.find((p) => p.id === id)?.group;
  // A tier replaces the picked tier of the same stat, so it needs no free slot.
  const replaces = (id: string): boolean => {
    const group = groupOf(id);
    return group !== undefined && powers.some((other) => other !== id && groupOf(other) === group);
  };
  const costOn = (p: { cost: number; group?: string }): number =>
    p.group === undefined ? p.cost : Math.floor((p.cost * (type?.numeric_cost_pct ?? 100)) / 100);

  // Only what this type can carry is on the list, and a new type drops what it cannot (B-21).
  const pickType = (next: string): void => {
    setRecord(next);
    setPowerPage(1);
    setPowers((all) => all.filter((id) => view.powers.some((p) => p.id === id && fits(p, next))));
    if ((view.types.find((t) => t.id === next)?.bonus_cost ?? 0) === 0) setBonus(0);
  };

  const design: ItemDesign = {
    record,
    bonus,
    powers,
    icon,
    name: itemName.trim() === "" ? null : itemName,
    spell,
    charges: spell === null ? 0 : charges,
  };
  const key = JSON.stringify(design) + String(view.mana);
  useEffect(() => {
    let live = true;
    void quote(design).then((q) => live && setPrice(q));
    return () => void (live = false);
    // The design is rebuilt from the state values each render; the key names its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!view.open) {
    return (
      <Panel
        id="designer-closed"
        className={DESIGNER_PANEL_TOKENS[0]}
        size="m"
        role={DESIGNER_PANEL_TOKENS[1]}
        ariaLabel={english.t("ui/designer/label")}
        title={english.t("ui/designer/title")}
        onClose={onClose}
        closeKey={true}
        footer={
          onClose ? (
            <button type="button" aria-keyshortcuts={screenKeys.designer.esc} onClick={onClose}>
              {english.t("ui/button/ok")}
            </button>
          ) : undefined
        }
      >
        <p>{english.t("ui/designer/closed")}</p>
      </Panel>
    );
  }

  const normalizedQuery = powerQuery.trim().toLowerCase();
  const allowed = view.powers.filter((p) => fits(p, record));
  const visiblePowers = normalizedQuery === ""
    ? allowed
    : allowed.filter((p) => nameOf(p.id).toLowerCase().includes(normalizedQuery));
  const totalPages = Math.max(1, Math.ceil(visiblePowers.length / POWERS_PER_PAGE));
  const currentPage = Math.min(powerPage, totalPages);
  const pagedPowers = visiblePowers.slice((currentPage - 1) * POWERS_PER_PAGE, currentPage * POWERS_PER_PAGE);
  const atPowerCap = view.max_powers !== null && powers.length >= view.max_powers;

  const toggle = (id: string): void => {
    setPowers((all) => {
      if (all.includes(id)) return all.filter((p) => p !== id);
      const group = groupOf(id);
      const rest = group === undefined ? all : all.filter((p) => groupOf(p) !== group);
      if (view.max_powers !== null && rest.length >= view.max_powers) return all;
      return [...rest, id];
    });
  };

  const updateSearch = (next: string): void => {
    setPowerQuery(next);
    setPowerPage(1);
  };

  const refusal = price && !price.ok && price.error ? replyText({ t: "Rejected", error: price.error } as SessionReply) : undefined;
  const hasForgeSection = Boolean((type && type.bonus_cost > 0) || view.spells.length > 0);

  const autoTitle = designName({ ...design, name: null });
  const summaryParts: string[] = [];
  if (design.name !== null) summaryParts.push(nameOf(record));
  if (bonus > 0) summaryParts.push(`+${bonus}`);
  if (spell !== null) summaryParts.push(`${nameOf(spell)} ${DESIGNER_PANEL_TOKENS[8]}${charges}`);

  return (
    <Panel
      id="item-designer"
      className={DESIGNER_PANEL_TOKENS[0]}
      size="l"
      role={DESIGNER_PANEL_TOKENS[1]}
      ariaLabel={english.t("ui/designer/label")}
      title={english.t("ui/designer/title")}
      onClose={onClose}
      closeKey={true}
      footer={
        <>
          <button
            id="designer-create"
            type="button"
            className="primary"
            disabled={!price?.ok || view.casting}
            onClick={() => void ctx.run(builders.ItemCreate({ design }) as Command)}
          >
            {english.t("ui/designer/create")}
          </button>
          {onClose ? (
            <button type="button" aria-keyshortcuts={screenKeys.designer.esc} onClick={onClose}>
              {english.t("ui/diplo/cancel")}
            </button>
          ) : null}
        </>
      }
    >
      <div className="designer-layout">
        <div className="designer-main">
          <section className="designer-section">
            <h4>{english.t("ui/designer/section-basics")}</h4>
            <div className="designer-row">
              <label>
                {english.t("ui/designer/type")}
                <select id="designer-type" value={record} onChange={(e) => pickType(e.target.value)}>
                  {view.types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {english.t("ui/designer/type-row", { name: nameOf(t.id), base: t.base })}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {english.t("ui/designer/item-name")}
                <input
                  id="designer-item-name"
                  type="text"
                  maxLength={view.name_max}
                  placeholder={autoTitle}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                />
              </label>
            </div>
            {view.icons !== null && view.icons > 0 ? (
              <div className="designer-icon-block">
                <div className="designer-icon-head">
                  <span className="designer-field-label">{english.t("ui/designer/icon")}</span>
                  {pickedIcon !== undefined ? (
                    <button type="button" className="designer-icon-auto" onClick={() => setIcon(undefined)}>
                      {english.t("ui/designer/icon-auto")}
                    </button>
                  ) : null}
                </div>
                <div id="designer-icon" className="designer-icon-grid" role="radiogroup" aria-label={english.t("ui/designer/icon")}>
                  {Array.from({ length: view.icons }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      data-icon={String(i)}
                      aria-checked={icon === i}
                      aria-label={english.t("ui/designer/icon-choice", { n: i + 1 })}
                      data-auto={pickedIcon === undefined && icon === i ? "" : undefined}
                      className="designer-icon-btn"
                      onClick={() => setIcon(i)}
                    >
                      <ItemGlyph index={i} size={28} />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {hasForgeSection ? (
            <section className="designer-section">
              <h4>{english.t("ui/designer/section-forge")}</h4>
              <div className="designer-row">
                {type && type.bonus_cost > 0 ? (
                  <label>
                    {english.t("ui/designer/bonus")}
                    <Stepper
                      id="designer-bonus"
                      value={bonus}
                      min={0}
                      decLabel={english.t("ui/designer/bonus-dec")}
                      incLabel={english.t("ui/designer/bonus-inc")}
                      describedBy={DESIGNER_PANEL_TOKENS[4]}
                      onChange={setBonus}
                    />
                    <small id={DESIGNER_PANEL_TOKENS[4]} className="option-effect">
                      {english.t("ui/designer/bonus-help", { cost: type.bonus_cost })}
                    </small>
                  </label>
                ) : null}
                {view.spells.length > 0 ? (
                  <>
                    <label>
                      {english.t("ui/designer/spell")}
                      <select id="designer-spell" value={spell ?? ""} onChange={(e) => setSpell(e.target.value === "" ? null : e.target.value)}>
                        <option value="">{english.t("ui/designer/no-spell")}</option>
                        {view.spells.map((s) => (
                          <option key={s.id} value={s.id}>
                            {english.t("ui/designer/spell-row", { name: nameOf(s.id), cost: s.cost })}
                          </option>
                        ))}
                      </select>
                    </label>
                    {spell !== null ? (
                      <label>
                        {english.t("ui/designer/charges")}
                        <Stepper
                          id="designer-charges"
                          value={charges}
                          min={1}
                          max={view.max_charges ?? undefined}
                          decLabel={english.t("ui/designer/charges-dec")}
                          incLabel={english.t("ui/designer/charges-inc")}
                          onChange={setCharges}
                        />
                      </label>
                    ) : null}
                  </>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="designer-section designer-powers-block">
            <div className="designer-powers-title-row">
              <h4>{english.t("ui/designer/powers-for", { type: nameOf(record) })}</h4>
              <span id="designer-power-count" className="designer-power-count" data-at-cap={atPowerCap ? DESIGNER_PANEL_TOKENS[5] : undefined}>
                {view.max_powers !== null
                  ? english.t("ui/designer/power-count", { selected: powers.length, max: view.max_powers })
                  : english.t("ui/designer/power-count-open", { selected: powers.length })}
              </span>
            </div>
            {powers.length > 0 ? (
              <div className="designer-selected-powers">
                {powers.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="designer-power-chip"
                    aria-label={english.t("ui/designer/power-remove", { name: nameOf(id) })}
                    onClick={() => toggle(id)}
                  >
                    <span>{nameOf(id)}</span>
                    <span aria-hidden="true">{DESIGNER_PANEL_TOKENS[8]}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="designer-powers-head">
              <label className="designer-power-filter">
                <input
                  id="designer-power-search"
                  type="search"
                  aria-label={english.t("ui/designer/power-search")}
                  placeholder={english.t("ui/designer/power-search")}
                  value={powerQuery}
                  onChange={(e) => updateSearch(e.target.value)}
                />
                {powerQuery !== "" ? (
                  <button
                    type="button"
                    className="designer-power-clear"
                    aria-label={english.t("ui/designer/power-clear")}
                    onClick={() => updateSearch("")}
                  >
                    {DESIGNER_PANEL_TOKENS[8]}
                  </button>
                ) : null}
              </label>
              <span id="designer-pages" className="designer-power-nav">
                <button
                  id="designer-power-back"
                  type="button"
                  disabled={currentPage <= 1}
                  aria-keyshortcuts={screenKeys.designer.back}
                  onClick={() => setPowerPage((p) => Math.max(1, p - 1))}
                >
                  {english.t("ui/designer/page-back")}
                </button>
                <span id="designer-power-page" className="designer-power-page">
                  {english.t("ui/designer/page", { page: currentPage, total: totalPages })}
                </span>
                <button
                  id="designer-power-forward"
                  type="button"
                  disabled={currentPage >= totalPages}
                  aria-keyshortcuts={screenKeys.designer.forward}
                  onClick={() => setPowerPage((p) => Math.min(totalPages, p + 1))}
                >
                  {english.t("ui/designer/page-forward")}
                </button>
              </span>
            </div>
            {visiblePowers.length === 0 ? (
              <p className="option-effect designer-power-empty">{english.t("ui/designer/power-empty")}</p>
            ) : (
              <ul id="designer-powers" className="designer-power-list">
                {pagedPowers.map((p) => {
                  const picked = powers.includes(p.id);
                  const disabled = !picked && atPowerCap && !replaces(p.id);
                  return (
                    <li
                      key={p.id}
                      className="designer-power-item"
                      data-selected={picked ? DESIGNER_PANEL_TOKENS[5] : undefined}
                      data-disabled={disabled ? DESIGNER_PANEL_TOKENS[5] : undefined}
                    >
                      <label>
                        <input type="checkbox" checked={picked} disabled={disabled} onChange={() => toggle(p.id)} />
                        <span className="designer-power-name">{nameOf(p.id)}</span>
                        <span className="designer-power-cost">{costOn(p)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside id="designer-preview" className="designer-preview-card">
          <h4>{english.t("ui/designer/preview-title")}</h4>
          <div className="designer-preview-head">
            <span className="designer-preview-icon">
              <ItemGlyph index={icon} size={42} />
            </span>
            <div className="designer-preview-meta">
              <p id="designer-name" className="designer-preview-name">{designName(design)}</p>
              {summaryParts.length > 0 ? <p className="designer-preview-summary">{summaryParts.join(" · ")}</p> : null}
            </div>
          </div>
          <h4 className="designer-cost-heading">{english.t("ui/designer/cost")}</h4>
          {price?.ok ? (
            <>
              <ul id="designer-cost" className="designer-cost-list">
                <li>{english.t("ui/designer/line-base", { cost: price.base })}</li>
                {price.bonus > 0 ? <li>{english.t("ui/designer/line-bonus", { cost: price.bonus })}</li> : null}
                {price.powers.map(([id, cost]) => (
                  <li key={id}>{english.t("ui/designer/line-power", { name: nameOf(id), cost })}</li>
                ))}
                {design.spell !== null ? <li>{english.t("ui/designer/line-spell", { cost: price.spell })}</li> : null}
                <li id="designer-value" className="designer-cost-subtotal">{english.t("ui/designer/line-value", { cost: price.value })}</li>
                {price.reduction_pct > 0 ? <li className="designer-cost-discount">{english.t("ui/designer/line-reduction", { pct: price.reduction_pct })}</li> : null}
                <li id="designer-paid" className="designer-cost-total">
                  {english.t("ui/designer/line-paid", { cost: price.paid, mana: view.mana })}
                </li>
              </ul>
              <p className="designer-cast-note">
                {english.t(view.casting ? "ui/designer/casting" : "ui/designer/cast-note")}
              </p>
            </>
          ) : (
            <div className="designer-refusal-box">
              <p id="designer-refusal">{refusal ?? ""}</p>
            </div>
          )}
        </aside>
      </div>
    </Panel>
  );
}
