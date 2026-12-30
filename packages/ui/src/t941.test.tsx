// T-941: Normalized wizard portrait slugs, Diplomacy/Magic PortraitFrame fallback, Announcement SkinImage & layered SVG scenes.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { MagicView, RivalView } from "client-sdk";
import { AnnouncementOverlayView, SequenceOverlayView, WizardPortrait } from "./announcements";
import { DiplomacyScreenView } from "./diplomacy-screen";
import { WizardsScreenView } from "./wizards-screen";
import { WizardScreenView } from "./wizard-screen";
import { emptyCustom, type WizardLists } from "./wizard-creation";
import { normalizeWizardSlug, setSkinResolver, strangerStaticPortraitKey, wizardPortraitKey, wizardStaticPortraitKey } from "./skin-image";
import { rememberWizardName } from "./wizard-names";

const noop = () => undefined;
const mockCtx = { loading: false, run: async () => undefined, say: noop };

afterEach(() => {
  setSkinResolver(() => undefined);
});

describe("T-941: portrait slug normalization, Diplomacy/Magic fallbacks, and layered Announcement art", () => {
  it("normalizes apostrophes and spaces in wizard portrait keys (Xaliss, Shen Wei)", () => {
    expect(normalizeWizardSlug("Xaliss")).toBe("xaliss");
    expect(normalizeWizardSlug("Shen Wei")).toBe("shen-wei");
    expect(wizardPortraitKey("Xaliss")).toBe("wizard/xaliss/portrait");
    expect(wizardPortraitKey("Shen Wei")).toBe("wizard/shen-wei/portrait");
    expect(wizardPortraitKey("core:wizard/xaliss")).toBe("wizard/xaliss/portrait");
  });

  it("uses normalized SkinImage keys and PortraitFrame fallback in Diplomacy and Wizards", () => {
    rememberWizardName(11, "Xaliss");
    rememberWizardName(12, "Shen Wei");
    rememberWizardName(13, "Custom Grand Magus");
    setSkinResolver((key) =>
      key === "wizard/xaliss/portrait" || key === "wizard/shen-wei/portrait" ? `/skins/${key}.svg` : undefined,
    );

    const xalissRival = { id: 11, treaty: 0, dp: 20, mood: 2, books: [], wizardTraits: [], heroes: [] } as unknown as RivalView;
    const customRival = { id: 13, treaty: 0, dp: 20, mood: 1, books: [], wizardTraits: [], heroes: [] } as unknown as RivalView;

    const xalissDiplo = renderToStaticMarkup(<DiplomacyScreenView view={{ rival: xalissRival, wizard: 0 }} onPropose={noop} onClose={noop} />);
    expect(xalissDiplo).toContain("/skins/wizard/xaliss/portrait.svg");

    const customDiplo = renderToStaticMarkup(<DiplomacyScreenView view={{ rival: customRival, wizard: 0 }} onPropose={noop} onClose={noop} />);
    expect(customDiplo).toContain('class="wizard-portrait"');
    expect(customDiplo).toContain('class="rival-mood"');

    const magicView = {
      wizard: 0,
      gold: 10,
      mana: 10,
      fame: 0,
      power: 5,
      skill: 5,
      alchemy: 2,
      shares: [0, 0, 0],
      split: { research: 334, mana: 333, skill: 333, research_locked: false, mana_locked: false, skill_locked: false },
      books: [],
      wizardTraits: [],
      rivals: [
        { id: 12, name: "Shen Wei", treaty: 0, mood: 2, dp: 10, personality: null, books: [], wizardTraits: [], heroes: [] },
        { id: 13, name: "Custom Grand Magus", treaty: 0, mood: 2, dp: 10, personality: null, books: [], wizardTraits: [], heroes: [] },
      ],
      enchantments: [],
    } as unknown as MagicView;
    const wizardsHtml = renderToStaticMarkup(<WizardsScreenView view={{ magic: magicView, strengths: [], history: null, heroes: [], unmet: 0 }} ctx={mockCtx} hooks={{ onTalk: noop }} />);
    expect(wizardsHtml).toContain("/skins/wizard/shen-wei/portrait.svg");
    expect(wizardsHtml).toContain('class="wizard-portrait"');
  });

  it("renders WizardPortrait with SkinImage and layered SVG scenes in SequenceArtwork and CityOverlayArtwork", () => {
    rememberWizardName(14, "Lumina");
    setSkinResolver((key) => (key === "wizard/lumina/portrait" ? "/skins/wizard/lumina/portrait.svg" : undefined));

    const portraitHtml = renderToStaticMarkup(<WizardPortrait wizard={14} portraitKey="portrait/wizard/14" ring={true} />);
    expect(portraitHtml).toContain("/skins/wizard/lumina/portrait.svg");
    expect(portraitHtml).toContain('class="anim-vortex"');

    const seqHtml = renderToStaticMarkup(<SequenceOverlayView item={{ t: "sequence", kind: "intro" }} onSkip={noop} />);
    expect(seqHtml).toContain("url(#seq-sky)");
    expect(seqHtml).toContain("url(#seq-halo)");

    const cityHtml = renderToStaticMarkup(
      <AnnouncementOverlayView item={{ t: "announcement", kind: "city", wizard: 14, spell: "test:spell/ward", city: 1 }} onSkip={noop} />,
    );
    expect(cityHtml).toContain("url(#ann-city-sky)");
    expect(cityHtml).toContain("ann-city-sky");
  });

  it("shows the authored skin scenes, with the wizard tint on conquest, when the skin has them", () => {
    setSkinResolver((key) => (key.startsWith("scene/") ? `/skins/${key}.svg` : undefined));
    const intro = renderToStaticMarkup(<SequenceOverlayView item={{ t: "sequence", kind: "intro" }} onSkip={noop} />);
    expect(intro).toContain("/skins/scene/intro-0/art.svg");
    expect(intro).not.toContain("seq-sky");
    const conquest = renderToStaticMarkup(
      <SequenceOverlayView item={{ t: "sequence", kind: "conquest", conqueror: 2, city: 1, loser: 3 } as never} onSkip={noop} />,
    );
    expect(conquest).toContain("/skins/scene/conquest/art.svg");
    expect(conquest).toContain("scene-tint");
    const city = renderToStaticMarkup(
      <AnnouncementOverlayView item={{ t: "announcement", kind: "city", wizard: 14, spell: "test:spell/ward", city: 1 }} onSkip={noop} />,
    );
    expect(city).toContain("/skins/scene/city-enchant/art.svg");
    setSkinResolver(() => undefined);
  });

  it("renders static thumbnails in WizardScreenView portrait grids and animated portrait in detail-header", () => {
    expect(wizardStaticPortraitKey("Aldric")).toBe("wizard/aldric/portrait-static");
    expect(strangerStaticPortraitKey(3)).toBe("wizard/stranger-3/portrait-static");
    setSkinResolver((key) => `/skins/${key}.webp`);

    const lists: WizardLists = {
      presets: [{ id: "core:wizard/aldric", nameKey: "core/wizard-preset/aldric", portrait: "wizard/aldric/portrait", books: {}, wizardTraits: [] }],
      realms: [],
      wizardTraits: [],
      rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
      ranks: [{ books: 1, counts: [1, 0, 0, 0] }],
    };
    const noop = () => undefined;
    const premadeHtml = renderToStaticMarkup(
      <WizardScreenView
        lists={lists}
        customAllowed={true}
        preset="core:wizard/aldric"
        onPreset={noop}
        onName={noop}
        onStartCustom={noop}
        onCustomChange={noop}
        onConfirmPreset={noop}
        onConfirmCustom={noop}
        onBack={noop}
      />,
    );
    const [gridPart, detailPart] = premadeHtml.split("wizard-detail-card");
    expect(gridPart).toContain("/skins/wizard/aldric/portrait-static.webp");
    expect(detailPart).toContain("/skins/wizard/aldric/portrait.webp");
    expect(detailPart).not.toContain("/skins/wizard/aldric/portrait-static.webp");

    const customHtml = renderToStaticMarkup(
      <WizardScreenView
        lists={lists}
        customAllowed={true}
        custom={emptyCustom()}
        onPreset={noop}
        onName={noop}
        onStartCustom={noop}
        onCustomChange={noop}
        onConfirmPreset={noop}
        onConfirmCustom={noop}
        onBack={noop}
      />,
    );
    expect(customHtml).toContain("/skins/wizard/stranger-0/portrait-static.webp");
    expect(customHtml).not.toContain("/skins/wizard/stranger-0/portrait.webp");
  });
});
