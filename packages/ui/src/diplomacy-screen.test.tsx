// @vitest-environment happy-dom
// The diplomacy screen's markup, interactive Tribute / Exchange Spells / Break Treaty, and dialogue choices (T-111b, T-856, DIP-04, DIP-14..17).
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RivalView, SessionReply } from "client-sdk";
import { english, setLocale } from "i18n";
import { DiplomacyScreenView, menuFor, mountDiplomacy, saidOf, type DiplomacyView } from "./diplomacy-screen";
import { forgetWizardNames, rememberWizardName } from "./wizard-names";

afterEach(() => {
  document.body.innerHTML = "";
  forgetWizardNames();
});

function setInputValue(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

const rival: RivalView = {
  id: 2,
  treaty: 0,
  dp: 30,
  mood: 3,
  casting: null,
  banished: false, defeated: false, books: [],
  wizardTraits: [],
  gold: 0,
  mana: 0,
  fame: 0,
  heroes: [],
  personality: null,
  objective: null,
  exchangeable: ["core:spell/phantom-warriors", "core:spell/web"],
  receivable: ["core:spell/fire-bolt", "core:spell/fireball"],
};
const view = (extra: Partial<RivalView> = {}, viewExtra: Partial<DiplomacyView> = {}): DiplomacyView => ({
  rival: { ...rival, ...extra },
  wizard: 1,
  gold: 200,
  mana: 150,
  ...viewExtra,
});
const render = (props: Partial<Parameters<typeof DiplomacyScreenView>[0]> = {}): string =>
  renderToStaticMarkup(<DiplomacyScreenView view={view()} onPropose={() => undefined} onClose={() => undefined} {...props} />);

describe("the diplomacy screen", () => {
  it("shows a portrait placeholder, the treaty, a greeting for the mood and the action menu", () => {
    const out = render();
    expect(out).toContain(english.t("ui/diplo/portrait", { name: english.t("ui/wizard/unknown") }));
    expect(out).toContain(english.t("ui/magic/treaty/none"));
    expect(out).toContain(english.t("ui/diplo/greet/3"));
    for (const label of [
      "ui/diplo/propose-pact",
      "ui/diplo/propose-alliance",
      "ui/diplo/threaten",
      "ui/diplo/declare-war",
      "ui/diplo/offer-tribute",
      "ui/diplo/exchange-spells",
      "ui/diplo/goodbye",
    ]) {
      expect(out).toContain(`>${english.t(label)}</button>`);
    }
    expect(out).not.toContain(english.t("ui/diplo/propose-peace"));
    expect(out).not.toContain(english.t("ui/diplo/break-treaty"));
  });

  it("renders real wizard names when remembered (T-858)", () => {
    rememberWizardName(2, "Pyreus");
    const out = render();
    expect(out).toContain(english.t("ui/diplo/title", { name: "Pyreus" }));
    expect(out).toContain(english.t("ui/diplo/portrait", { name: "Pyreus" }));
  });

  it("offers peace only while at war, break treaty only during Pact/Alliance, and no new pact while there is one", () => {
    expect(menuFor(3).map((m) => m.offer)).toEqual(["Peace"]);
    expect(menuFor(1).map((m) => m.offer)).toEqual(["Alliance", "Tribute", "ExchangeSpells", "Threat", "BreakAlliance", "War"]);
    expect(menuFor(2).map((m) => m.offer)).toEqual(["Tribute", "ExchangeSpells", "Threat", "BreakAlliance", "War"]);
    expect(menuFor(0).map((m) => m.offer)).toEqual(["Pact", "Alliance", "Tribute", "ExchangeSpells", "Threat", "War"]);
  });

  it("answers in character to the core's verdict on the last proposal and updates mood portrait", () => {
    const pactYes = render({ said: { offer: "Pact", accepted: true } });
    expect(pactYes).toContain(english.t("ui/diplo/said/pact-yes"));
    expect(pactYes).toContain('data-mood="3"');

    const pactNo = render({ said: { offer: "Pact", accepted: false } });
    expect(pactNo).toContain(english.t("ui/diplo/said/pact-no"));
    expect(pactNo).toContain('data-mood="1"');

    const threatFail = render({ said: { offer: "Threat", accepted: false } });
    expect(threatFail).toContain(english.t("ui/diplo/said/threat"));
    expect(threatFail).toContain('data-mood="2"');

    const threatYield = render({ said: { offer: "Threat", accepted: true } });
    expect(threatYield).toContain(english.t("ui/diplo/said/threat-yield"));

    expect(render({ said: { offer: "Tribute", accepted: true } })).toContain(english.t("ui/diplo/said/tribute-yes"));
    expect(render({ said: { offer: "ExchangeSpells", accepted: true } })).toContain(english.t("ui/diplo/said/exchange-yes"));
    expect(render({ said: { offer: "ExchangeSpells", accepted: false } })).toContain(english.t("ui/diplo/said/exchange-no"));
    const broken = render({ said: { offer: "BreakAlliance", accepted: true } });
    expect(broken).toContain(english.t("ui/diplo/said/break"));
    expect(broken).toContain('data-mood="0"');
  });

  it("reads the verdict from the DiplomacyProposal event of an accepted reply", () => {
    const reply = { t: "Ok", events: [{ kind: { t: "DiplomacyProposal", from: 1, to: 2, offer: "Alliance", accepted: true } }] } as unknown as SessionReply;
    expect(saidOf(reply)).toEqual({ offer: "Alliance", accepted: true });
    expect(saidOf({ t: "BadInput", message: "x" })).toBeUndefined();
  });

  it("dispatches DiploProposeTerms for gold, mana, and spell tributes", async () => {
    const sent: unknown[] = [];
    const send = vi.fn(async (cmd) => {
      sent.push(cmd);
      return { t: "Ok", events: [{ kind: { t: "DiplomacyProposal", from: 1, to: 2, offer: "Tribute", accepted: true } }] } as unknown as SessionReply;
    });
    const host = document.createElement("div");
    document.body.append(host);
    const mounted = mountDiplomacy(host, send, () => undefined);
    await act(async () => mounted.show(view()));

    // Gold tribute
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="Tribute"]')!.click();
    });
    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>("#diplomacy-tribute-amount")!, "75");
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#diplomacy-tribute-send")!.click();
    });

    // Mana tribute
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="Tribute"]')!.click();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-tribute-kind="mana"]')!.click();
    });
    await act(async () => {
      setInputValue(host.querySelector<HTMLInputElement>("#diplomacy-tribute-amount")!, "60");
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#diplomacy-tribute-send")!.click();
    });

    // Spell tribute
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="Tribute"]')!.click();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-tribute-kind="spell"]')!.click();
    });
    await act(async () => {
      setInputValue(host.querySelector<HTMLSelectElement>("#diplomacy-tribute-spell")!, "core:spell/fireball");
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#diplomacy-tribute-send")!.click();
    });

    expect(sent).toEqual([
      { t: "DiploProposeTerms", to: 2, offer: "Tribute", terms: { gold: 75, mana: 0, give: null, take: null, third: null } },
      { t: "DiploProposeTerms", to: 2, offer: "Tribute", terms: { gold: 0, mana: 60, give: null, take: null, third: null } },
      { t: "DiploProposeTerms", to: 2, offer: "Tribute", terms: { gold: 0, mana: 0, give: "core:spell/fireball", take: null, third: null } },
    ]);
  });

  it("dispatches DiploProposeTerms for ExchangeSpells with give and take spells, and BreakAlliance", async () => {
    const sent: unknown[] = [];
    const send = vi.fn(async (cmd) => {
      sent.push(cmd);
      return { t: "Ok", events: [{ kind: { t: "DiplomacyProposal", from: 1, to: 2, offer: "ExchangeSpells", accepted: true } }] } as unknown as SessionReply;
    });
    const host = document.createElement("div");
    document.body.append(host);
    const mounted = mountDiplomacy(host, send, () => undefined);
    await act(async () => mounted.show(view({ treaty: 2 })));

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="ExchangeSpells"]')!.click();
    });
    await act(async () => {
      setInputValue(host.querySelector<HTMLSelectElement>("#diplomacy-exchange-give")!, "core:spell/fireball");
      setInputValue(host.querySelector<HTMLSelectElement>("#diplomacy-exchange-take")!, "core:spell/web");
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#diplomacy-exchange-send")!.click();
    });
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="BreakAlliance"]')!.click();
    });
    await act(async () => {
      const confirm = host.querySelector('[data-confirm="break-treaty"]')!;
      const yes = Array.from(confirm.querySelectorAll("button")).find((b) => b.textContent === english.t("ui/confirm/yes"))!;
      yes.click();
    });

    expect(sent).toEqual([
      {
        t: "DiploProposeTerms",
        to: 2,
        offer: "ExchangeSpells",
        terms: { gold: 0, mana: 0, give: "core:spell/fireball", take: "core:spell/web", third: null },
      },
      {
        t: "DiploProposeTerms",
        to: 2,
        offer: "BreakAlliance",
        terms: { gold: 0, mana: 0, give: null, take: null, third: null },
      },
    ]);
  });

  it("renders clean subpanels and German labels without .form-group collision ()", async () => {
    setLocale("de");
    try {
      const host = document.createElement("div");
      document.body.append(host);
      const mounted = mountDiplomacy(host, async () => ({ t: "Ok", events: [] } as unknown as SessionReply), () => undefined);
      await act(async () => mounted.show(view({ treaty: 0 })));

      expect(host.textContent).toContain("Verträge");
      expect(host.textContent).toContain("Handel & Tribut");
      expect(host.textContent).toContain("Drohung & Krieg");

      const tributeBtn = host.querySelector<HTMLButtonElement>('[data-offer="Tribute"]')!;
      await act(async () => tributeBtn.click());
      expect(tributeBtn.getAttribute("data-active")).toBe("true");
      expect(tributeBtn.getAttribute("aria-expanded")).toBe("true");

      const tributeSub = host.querySelector("#diplomacy-tribute")!;
      expect(tributeSub.classList.contains("diplo-subpanel")).toBe(true);
      expect(tributeSub.classList.contains("form-group")).toBe(false);

      const exchangeBtn = host.querySelector<HTMLButtonElement>('[data-offer="ExchangeSpells"]')!;
      await act(async () => exchangeBtn.click());
      expect(exchangeBtn.getAttribute("data-active")).toBe("true");

      const exchangeSub = host.querySelector("#diplomacy-exchange")!;
      expect(exchangeSub.classList.contains("diplo-subpanel")).toBe(true);
      expect(exchangeSub.querySelector(".diplo-exchange-grid")).not.toBeNull();
      expect(exchangeSub.textContent).toContain("Dein Zauber");
      expect(exchangeSub.textContent).toContain("Gewünschter Zauber");
      mounted.dispose();
    } finally {
      setLocale("en");
    }
  });
});
