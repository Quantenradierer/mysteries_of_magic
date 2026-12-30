// The diplomacy screen (DIP-04, UI-11; T-111b): a portrait placeholder with the wizard's mood, its
// line of dialogue and an action menu. Each action is a `DiploPropose` the core answers (the AI
// accepts or refuses by its thresholds, DIP-14); the answer arrives as a `DiplomacyProposal` event
// in the reply, which picks the wizard's reply from the dialogue keys. A refusal of the command
// itself (no contact, not an AI wizard, no war to make peace in) is shown as the core's reason.
import { useState } from "react";
import { useLocale } from "./use-locale";
import { freshRoot } from "./fresh-root";
import { builders, type Command, type DiploOffer, type DiploTerms, type RivalView, type SessionReply } from "client-sdk";
import { english } from "i18n";
import { ConfirmDialog } from "./confirm-dialog";
import data from "./diplomacy-data.json";
import magicData from "./magic-data.json";
import { bindHotkeys } from "./hotkeys";
import { Panel } from "./panel-frame";
import { PortraitFrame } from "./portrait";
import { replyText } from "./reasons";
import { SkinImage, wizardPortraitKey } from "./skin-image";
import { nameOf } from "./unit-window";
import { knownWizardLabel } from "./wizard-names";
import { wizardBanner } from "./wizard-names";

/** What the screen shows: the rival the seat talks to and the seat's own wizard. */
export interface DiplomacyView {
  rival: RivalView;
  wizard: number;
  gold?: number;
  mana?: number;
  knownSpells?: string[];
}

type Said = { offer: DiploOffer; accepted: boolean };
type SubMenu = "Tribute" | "ExchangeSpells";
type ConfirmOffer = "War" | "BreakAlliance";
const TRIBUTE_KIND_TOKENS = ["gold", "mana", "spell"] as const;
const DANGER_TOKENS = ["danger"] as const;
const OFFER_TOKENS = ["Tribute", "ExchangeSpells"] as const;
const DIPLO_PANEL_TOKENS = ["diplomacy-panel", "dialog"] as const;
const CONFIRM_KIND_TOKENS = ["war", "break-treaty"] as const;
type TributeKind = (typeof TRIBUTE_KIND_TOKENS)[number];

const TRIBUTE_LABELS: Record<TributeKind, string> = {
  gold: "ui/diplo/tribute/gold",
  mana: "ui/diplo/tribute/mana",
  spell: "ui/diplo/tribute/spell",
};

const RESERVE_KEYS: Record<"gold" | "mana", string> = {
  gold: "ui/diplo/tribute/reserve-gold",
  mana: "ui/diplo/tribute/reserve-mana",
};

const CONFIRM_PROMPTS: Record<ConfirmOffer, string> = {
  War: "ui/diplo/confirm-war",
  BreakAlliance: "ui/diplo/confirm-break",
};

const CONFIRM_KINDS: Record<ConfirmOffer, string> = {
  War: CONFIRM_KIND_TOKENS[0],
  BreakAlliance: CONFIRM_KIND_TOKENS[1],
};

const TRIBUTE_PRESETS = [25, 50, 100] as const;
const MOOD_STEPS = [0, 1, 2, 3, 4] as const;
const EMPTY_TERMS: DiploTerms = { gold: 0, mana: 0, give: null, take: null, third: null };

function replyMood(baseMood: number, said?: Said): number {
  if (!said) return baseMood;
  if (said.offer === "War" || said.offer === "BreakAlliance") return 0;
  if (said.offer === "Threat") return Math.max(0, baseMood - 1);
  if (said.accepted) return Math.min(4, Math.max(baseMood, 3));
  return Math.min(baseMood, 1);
}

/** The offers the menu lists for a treaty state (0 none, 1 Pact, 2 Alliance, 3 war). */
export function menuFor(treaty: number): { offer: DiploOffer; label: string; group: string }[] {
  return data.offers.filter((o) => o.when.includes(treaty)).map((o) => ({ offer: o.offer as DiploOffer, label: o.label, group: o.group }));
}

/** The wizard's answer to the last proposal, from the `DiplomacyProposal` event of its reply. */
export function saidOf(reply: SessionReply): Said | undefined {
  if (reply.t !== "Ok") return undefined;
  for (const event of reply.events) {
    if (event.kind.t === "DiplomacyProposal") return { offer: event.kind.offer, accepted: event.kind.accepted };
  }
  return undefined;
}

/** The wizard's face in the audience chamber (UI-11): an original vector portrait whose mouth bends with the mood, from a frown (0) to a broad smile (4). */
export function MoodPortrait({ mood }: { mood: number }) {
  const bend = (Math.max(0, Math.min(4, mood)) - 2) * 6;
  return (
    <svg viewBox="0 0 120 140" width="120" height="140" aria-hidden="true" focusable="false">
      <rect x="0" y="0" width="120" height="140" fill="#2a2038" />
      <path d="M10 140 L10 60 Q60 -10 110 60 L110 140 Z" fill="#3d2f57" />
      <ellipse cx="60" cy="72" rx="32" ry="38" fill="#d8b896" />
      <path d="M26 60 Q60 -4 94 60 Q60 30 26 60 Z" fill="#6a4a8c" />
      <circle cx="48" cy="68" r="4" fill="#222" />
      <circle cx="72" cy="68" r="4" fill="#222" />
      <path d={`M42 ${62 - Math.max(0, 2 - mood) * 2} L54 62 M66 62 L78 ${62 - Math.max(0, 2 - mood) * 2}`} stroke="#222" strokeWidth="2" fill="none" />
      <path d={`M46 96 Q60 ${96 + bend} 74 96`} stroke="#7a2a2a" strokeWidth="3" fill="none" />
    </svg>
  );
}

export function DiplomacyScreenView({
  view,
  said,
  message,
  onPropose,
  onClose,
}: {
  view: DiplomacyView;
  said?: Said;
  message?: string;
  onPropose(offer: DiploOffer, terms?: DiploTerms): void;
  onClose(): void;
}) {
  useLocale();
  const { rival } = view;
  const rivalName = knownWizardLabel(rival.id);
  const [subMenu, setSubMenu] = useState<SubMenu>();
  const [confirmOffer, setConfirmOffer] = useState<ConfirmOffer>();
  const [tributeKind, setTributeKind] = useState<TributeKind>(TRIBUTE_KIND_TOKENS[0]);
  const [amountText, setAmountText] = useState("50");
  const [giveSpell, setGiveSpell] = useState("");
  const [takeSpell, setTakeSpell] = useState("");

  const receivableSpells = rival.receivable ?? view.knownSpells ?? [];
  const exchangeableSpells = rival.exchangeable ?? [];
  const selectedGive = receivableSpells.includes(giveSpell) ? giveSpell : (receivableSpells[0] ?? "");
  const selectedTake = exchangeableSpells.includes(takeSpell) ? takeSpell : (exchangeableSpells[0] ?? "");

  const reserveMax = tributeKind === "gold" ? view.gold : tributeKind === "mana" ? view.mana : undefined;
  const parsedAmount = Number.parseInt(amountText, 10);
  const tributeAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const canSendTribute =
    tributeKind === "spell"
      ? selectedGive !== ""
      : tributeAmount > 0 && (reserveMax === undefined || tributeAmount <= reserveMax);
  const tributeReason =
    tributeKind !== "spell" && tributeAmount <= 0
      ? english.t("ui/diplo/tribute/empty-amount")
      : tributeKind !== "spell" && reserveMax !== undefined && tributeAmount > reserveMax
        ? english.t("ui/diplo/tribute/no-reserve", { reserve: reserveMax, amount: tributeAmount })
        : undefined;
  const canSendExchange = selectedGive !== "" && selectedTake !== "";

  const shownMood = replyMood(rival.mood, said);
  const line = said ? (data.said as Record<string, string[]>)[said.offer]?.[Number(said.accepted)] : data.greeting[rival.mood];

  const handleOfferClick = (offer: DiploOffer): void => {
    if (offer === "Tribute" || offer === "ExchangeSpells") {
      setConfirmOffer(undefined);
      setSubMenu((cur) => (cur === offer ? undefined : offer));
      return;
    }
    setSubMenu(undefined);
    if (offer === "War" || offer === "BreakAlliance") {
      setConfirmOffer(offer);
      return;
    }
    setConfirmOffer(undefined);
    onPropose(offer);
  };

  const submitTribute = (): void => {
    if (!canSendTribute) return;
    const terms: DiploTerms =
      tributeKind === "gold"
        ? { ...EMPTY_TERMS, gold: tributeAmount }
        : tributeKind === "mana"
          ? { ...EMPTY_TERMS, mana: tributeAmount }
          : { ...EMPTY_TERMS, give: selectedGive };
    setSubMenu(undefined);
    onPropose(OFFER_TOKENS[0], terms);
  };

  const submitExchange = (): void => {
    if (!canSendExchange) return;
    setSubMenu(undefined);
    onPropose(OFFER_TOKENS[1], { ...EMPTY_TERMS, give: selectedGive, take: selectedTake });
  };

  return (
    <Panel
      id="diplomacy-screen"
      className={DIPLO_PANEL_TOKENS[0]}
      size="m"
      role={DIPLO_PANEL_TOKENS[1]}
      ariaModal={true}
      ariaLabel={english.t("ui/diplo/label")}
      title={english.t("ui/diplo/title", { name: rivalName })}
      onClose={onClose}
      closeKey={!confirmOffer}
      footer={
        <>
          {message ? <p id="diplomacy-message">{message}</p> : null}
          <button type="button" onClick={onClose}>
            {english.t("ui/diplo/goodbye")}
          </button>
        </>
      }
    >
      <div className="diplo-head">
        <div role="img" className="portrait audience-chamber rival-portrait-wrap" aria-label={english.t("ui/diplo/portrait", { name: rivalName })} data-mood={shownMood}>
          <SkinImage
            className="rival-portrait"
            size={96}
            keys={[wizardPortraitKey(rivalName)]}
            fallback={<PortraitFrame index={rival.id} size={96} />}
          />
          {(() => {
            const banner = wizardBanner(rival.id);
            const crestBanner = rival.banner ?? banner?.index ?? rival.id % 5;
            return (
              <span
                className="rival-crest"
                data-banner={crestBanner}
                style={banner ? { backgroundColor: banner.colour } : undefined}
                aria-hidden="true"
              />
            );
          })()}
        </div>
        <div className="diplo-meta">
          <div className="rival-badges">
            <span id="diplomacy-treaty" className="gem" data-treaty={rival.treaty}>
              {english.t(data.treaty[rival.treaty] ?? data.treaty[0]!)}
            </span>
            <span className="rival-mood" data-mood={shownMood}>
              {english.t(magicData.mood[shownMood] ?? magicData.mood[2]!)}
            </span>
            <span
              className="diplo-mood-meter"
              role="img"
              data-mood={shownMood}
              aria-label={english.t("ui/diplo/mood-meter", {
                mood: english.t(magicData.mood[shownMood] ?? magicData.mood[2]!),
              })}
            >
              {MOOD_STEPS.map((step) => (
                <span key={step} className="diplo-mood-pip" data-filled={step <= shownMood} aria-hidden="true" />
              ))}
            </span>
            {said ? (
              <span className="diplo-said-badge" data-accepted={said.accepted}>
                {english.t(said.accepted ? "ui/diplo/said/accepted" : "ui/diplo/said/refused")}
              </span>
            ) : null}
          </div>
          <blockquote id="diplomacy-line">{english.t(line ?? data.greeting[2]!)}</blockquote>
        </div>
      </div>
      <div id="diplomacy-menu" className="diplo-menu">
        {data.groups.map((group) => {
          const offers = menuFor(rival.treaty).filter((o) => o.group === group.id);
          return offers.length === 0 ? null : (
            <section key={group.id} className="diplo-group" data-group={group.id}>
              <h3>{english.t(group.label)}</h3>
              <ul>
                {offers.map((item) => (
                  <li key={item.offer}>
                    <button
                      type="button"
                      className={data.danger.includes(item.offer) ? DANGER_TOKENS[0] : undefined}
                      data-offer={item.offer}
                      data-active={subMenu === item.offer || undefined}
                      aria-expanded={item.offer === "Tribute" || item.offer === "ExchangeSpells" ? subMenu === item.offer : undefined}
                      onClick={() => handleOfferClick(item.offer)}
                    >
                      {english.t(item.label)}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {subMenu === "Tribute" ? (
        <div id="diplomacy-tribute" className="diplo-subpanel">
          <h3>{english.t("ui/diplo/tribute/title")}</h3>
          <div className="diplo-tribute-kinds">
            {TRIBUTE_KIND_TOKENS.map((kind) => (
              <button
                key={kind}
                type="button"
                data-tribute-kind={kind}
                aria-pressed={tributeKind === kind}
                onClick={() => setTributeKind(kind)}
              >
                {english.t(TRIBUTE_LABELS[kind])}
              </button>
            ))}
          </div>
          {tributeKind !== "spell" && reserveMax !== undefined ? (
            <p className="option-effect diplo-reserve" id="diplomacy-tribute-reserve">
              {english.t(RESERVE_KEYS[tributeKind], { amount: reserveMax })}
            </p>
          ) : null}
          {tributeKind === "spell" ? (
            receivableSpells.length > 0 ? (
              <div className="diplo-field">
                <select id="diplomacy-tribute-spell" value={selectedGive} onChange={(e) => setGiveSpell(e.target.value)}>
                  {receivableSpells.map((spell) => (
                    <option key={spell} value={spell}>
                      {nameOf(spell)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="option-effect">{english.t("ui/diplo/tribute/no-spells")}</p>
            )
          ) : (
            <div className="diplo-tribute-amount-wrap">
              <div className="diplo-field diplo-amount-field">
                <label htmlFor="diplomacy-tribute-amount">{english.t("ui/diplo/tribute/amount")}</label>
                <input
                  id="diplomacy-tribute-amount"
                  type="number"
                  min={1}
                  max={reserveMax}
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                />
              </div>
              <div className="diplo-tribute-presets">
                {TRIBUTE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="diplo-preset-btn"
                    disabled={reserveMax !== undefined && preset > reserveMax}
                    onClick={() => setAmountText(String(preset))}
                  >
                    {preset}
                  </button>
                ))}
                {reserveMax !== undefined && reserveMax > 0 ? (
                  <button
                    type="button"
                    className="diplo-preset-btn"
                    onClick={() => setAmountText(String(reserveMax))}
                  >
                    {english.t("ui/diplo/tribute/preset-max")}
                  </button>
                ) : null}
              </div>
            </div>
          )}
          {tributeReason ? (
            <p className="option-effect diplo-sub-error" id="diplomacy-tribute-reason">
              {tributeReason}
            </p>
          ) : null}
          <div className="diplo-sub-actions">
            <button type="button" onClick={() => setSubMenu(undefined)}>
              {english.t("ui/diplo/cancel")}
            </button>
            <button id="diplomacy-tribute-send" className="diplo-send-btn" type="button" disabled={!canSendTribute} onClick={submitTribute}>
              {english.t("ui/diplo/tribute/send")}
            </button>
          </div>
        </div>
      ) : null}
      {subMenu === "ExchangeSpells" ? (
        <div id="diplomacy-exchange" className="diplo-subpanel">
          <h3>{english.t("ui/diplo/exchange/title")}</h3>
          {canSendExchange ? (
            <div className="diplo-exchange-grid">
              <div className="diplo-field">
                <label htmlFor="diplomacy-exchange-give">{english.t("ui/diplo/exchange/give")}</label>
                <select id="diplomacy-exchange-give" value={selectedGive} onChange={(e) => setGiveSpell(e.target.value)}>
                  {receivableSpells.map((spell) => (
                    <option key={spell} value={spell}>
                      {nameOf(spell)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="diplo-field">
                <label htmlFor="diplomacy-exchange-take">{english.t("ui/diplo/exchange/take")}</label>
                <select id="diplomacy-exchange-take" value={selectedTake} onChange={(e) => setTakeSpell(e.target.value)}>
                  {exchangeableSpells.map((spell) => (
                    <option key={spell} value={spell}>
                      {nameOf(spell)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <p className="option-effect">{english.t("ui/diplo/exchange/none")}</p>
          )}
          <div className="diplo-sub-actions">
            <button type="button" onClick={() => setSubMenu(undefined)}>
              {english.t("ui/diplo/cancel")}
            </button>
            <button id="diplomacy-exchange-send" className="diplo-send-btn" type="button" disabled={!canSendExchange} onClick={submitExchange}>
              {english.t("ui/diplo/exchange/send")}
            </button>
          </div>
        </div>
      ) : null}
      {confirmOffer ? (
        <ConfirmDialog
          kind={CONFIRM_KINDS[confirmOffer]}
          prompt={english.t(CONFIRM_PROMPTS[confirmOffer], { name: rivalName })}
          onConfirm={() => {
            const offer = confirmOffer;
            setConfirmOffer(undefined);
            if (offer === "BreakAlliance") onPropose(offer, EMPTY_TERMS);
            else onPropose(offer);
          }}
          onCancel={() => setConfirmOffer(undefined)}
        />
      ) : null}
    </Panel>
  );
}

function Mounted({ view, send, onClose, after }: { view: DiplomacyView; send: (cmd: Command) => Promise<SessionReply>; onClose(): void; after(): void }) {
  const [said, setSaid] = useState<Said>();
  const [message, setMessage] = useState<string>();
  const propose = async (offer: DiploOffer, terms?: DiploTerms): Promise<void> => {
    try {
      const cmd =
        terms !== undefined
          ? builders.DiploProposeTerms({ to: view.rival.id, offer, terms })
          : builders.DiploPropose({ to: view.rival.id, offer });
      const reply = await send(cmd);
      setSaid(saidOf(reply));
      setMessage(reply.t === "Ok" ? undefined : replyText(reply));
    } catch (err) {
      setMessage(String(err));
    }
    after();
  };
  return <DiplomacyScreenView view={view} said={said} message={message} onPropose={(offer, terms) => void propose(offer, terms)} onClose={onClose} />;
}

export interface MountedDiplomacy {
  /** Opens the screen on a rival, or closes it with `null`. */
  show(view: DiplomacyView | null): void;
  current(): DiplomacyView | undefined;
  dispose(): void;
}

/** Mounts the screen in `host`. `send` submits a command for the seat; `after` runs once a proposal is answered (the page refreshes). */
export function mountDiplomacy(host: HTMLElement, send: (cmd: Command) => Promise<SessionReply>, onClose: () => void, after: () => void = () => undefined): MountedDiplomacy {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let view: DiplomacyView | undefined;
  let gone = false;
  const draw = (): void => {
    if (gone) return;
    host.hidden = !view;
    root.render(view ? <Mounted key={view.rival.id} view={view} send={send} onClose={onClose} after={after} /> : <></>);
  };
  draw();
  return {
    show(next) {
      view = next ?? undefined;
      draw();
    },
    current: () => view,
    dispose: () => {
      gone = true;
      unbind();
      root.unmount();
    },
  };
}
