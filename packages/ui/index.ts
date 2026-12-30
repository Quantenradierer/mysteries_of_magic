// The UI package: React screens over the client-sdk boundary (architecture §11). Screens take
// their selection from the page and send commands; they never call the core.
export { ScreenView, mountScreen } from "./src/main-screen";
export type { KeyboardEventLike, MountedScreen, ScreenHooks, ScreenPart, Selection, TurnUiMode, ViewAction } from "./src/main-screen";
export { TOP_SCREENS, TopScreen, signed } from "./src/main-screen";
export { PanelStack, withFocus, type PanelId, type PanelStackHooks, type PanelStackState } from "./src/panel-stack";
// The keyboard map (UI-04, T-106a) and the totals strip's numbers (UI-01, T-106b).
export { ACTIONS, DEFAULT_KEYS, actionFor, buildKeymap, keyName, overridesOf, rebind } from "./src/keymap";
export type { ActionId, KeyOverrides, Keymap } from "./src/keymap";
export { nextTotals } from "./src/totals";
export type { Totals, TotalsMemory, TotalsReading } from "./src/totals";
export { drawMinimap, minimapPointAt, minimapTileAt } from "./src/minimap";
export type { Minimap } from "./src/minimap";
export { endTurn, unitOrder } from "./src/unit-orders";
export type { OrderTag } from "./src/unit-orders";
export { BattleMode, BattleScreenView, mountBattleScreen } from "./src/battle-screen";
export type { BattleHandlers, BattleHoverKind, BattleHoverPreview, BattleLogLine, BattleResults, BattleScreenState, MountedBattle } from "./src/battle-screen";
export { battleAuto, battleBreach, battleCast, battleConquestAnswer, battleDone, battleFlee, battleMelee, battleMove, battleQuick, battleRanged, battleSummon, battleWait, conquestPromptOf } from "./src/battle-acts";
export { DELAY_MS, Playback, Speed, strikeLines } from "./src/battle-playback";
export type { StrikeLine } from "./src/battle-playback";
// The city panel (T-044a, design): the seat's city, its build picker and the explain popover.
export { CITY_STATS, CityPanelView, formatFixed, mountCityPanel } from "./src/city-panel";
export type { CityPanelProps, MountedCityPanel, Popover } from "./src/city-panel";
export { cityBuild } from "./src/city-orders";
// The turn status of a simultaneous game (T-049a, design): turn, timer, ready indicators and Ready.
export { TurnStatusView, mountTurnStatus } from "./src/turn-status";
export type { MountedTurnStatus, TurnSeat, TurnStatusProps } from "./src/turn-status";
// Online connection status, AI-takeover banner, and defender battle-policy dialog (T-831a).
export { DefenderChoiceView, OnlineBannerView, mountDefenderChoice, mountOnlineBanner } from "./src/online-status";
export type { DefenderChoiceProps, MountedDefenderChoice, MountedOnlineBanner, OnlineBannerProps, SeatBannerEntry } from "./src/online-status";
// The hotseat handover screen (T-048a): hides the map between local seats until the next human confirms.
export { HandoverView, mountHandover } from "./src/handover-screen";
export type { HandoverProps, MountedHandover } from "./src/handover-screen";
// The lobby (T-053a): open games, the create form and the waiting room.
export { LobbyView, mountLobby } from "./src/lobby-screen";
export type { LobbyHandlers, LobbyState, LobbyWaiting, MountedLobby } from "./src/lobby-screen";
// The Game menu's save and load dialog (SYS-01, SYS-04, T-054b): slots 1–8, Continue (slot 9).
export { GameMenuView, GamePage, continueAvailable, formatSaveTimestamp, loadAvailable, mountGameMenu } from "./src/game-menu";
export type { GameMenuHandlers, GameMenuState, MountedGameMenu } from "./src/game-menu";
export { HOTKEYS, MainMenuView, MenuItem, MenuPage, mountMainMenu, visibleItems } from "./src/main-menu";
export type { MainMenuHandlers, MainMenuState, MountedMainMenu } from "./src/main-menu";
export { NewGameView, mountNewGame } from "./src/new-game-screen";
export type { MountedNewGame, NewGameHandlers } from "./src/new-game-screen";
export { StepHeader } from "./src/new-game-screen";
export { SummaryView, mountSummary } from "./src/summary-screen";
export type { SummaryDetails, SummaryProps } from "./src/summary-screen";
export { summaryRows, SETUP_STEP_TOKENS } from "./src/guided-setup";
export type { SetupStepId, SummaryRow } from "./src/guided-setup";
export { DEFAULT_RULES, GameMode, clampInt, defaultOptions, hotseatCountsValid, maxAiOpponents, optionsValid } from "./src/new-game";
export type { Choice, GameRules, ModChoice, NewGameLists, NewGameOptions } from "./src/new-game";
// The wizard creation screens (T-105a; SET-06 to SET-12): premade or custom, from the wizard content.
export { WizardScreenView, mountWizardScreen } from "./src/wizard-screen";
export type { MountedWizard, WizardHandlers, WizardScreenState } from "./src/wizard-screen";
export { addBook, choiceFace, choicePortrait, choiceWizardTraits, customAvailable, customDone, emptyCustom, picksLeft, removeBook, requirementMet, wizardTraitAvailable, wizardTraitFlags, toggleWizardTrait } from "./src/wizard-creation";
export { PortraitFrame, portraitLook } from "./src/portrait";
export { installFocusTrap } from "./src/focus-trap";
export type { CustomWizard, PresetChoice, RealmChoice, WizardTraitChoice, WizardChoice, WizardLists } from "./src/wizard-creation";
// The starting spells, race and banner screen (T-105a1; SET-11, SET-13, SET-14): lists from the content.
export { SetupChoicesView, mountSetupChoices } from "./src/setup-choices-screen";
export type { MountedSetupChoices, SetupChoicesHandlers } from "./src/setup-choices-screen";
export { RARITY_TOKENS, Trait, playerBanners, raceProfile, racesFor, setupDone, spellRealms, spellsDone, spellsLeft, spellsOf, startPicks, toggleSpell } from "./src/setup-choices";
export type { BannerChoice, RaceChoice, RaceProfile, RaceTraits, Rarity, SetupChoice, SetupLists, SpellChoice, SpellPicks, StartPicks } from "./src/setup-choices";
// The Settings screen (SYS-02, T-490, T-889): the 19 toggles in sections; OK writes the record, Esc applies without writing.
export { SETTINGS_TABS, TOGGLE_DESCRIPTION_KEYS, VOLUME_FIELDS, SettingsView, mountSettings } from "./src/settings-screen";
export type { MountedSettings, SettingsHandlers, SettingsTab, VolumeField } from "./src/settings-screen";
// Context help and the explain table (UI-03, LP-05, T-107).
export { ExplainTable } from "./src/explain-table";
export { GLOSSARY, HELP_IDS, HelpView, catalogDetails, cityHelpTopic, helpAttr, helpBuilding, helpButton, helpRace, helpWizardTrait, helpSpell, helpUnit, mountHelp, mountTooltips, parseHelp, tileHelpTopic, TOOLTIP_CLASS, TOOLTIP_DELAY_MS, topicText, topicTitle } from "./src/help";
export type { HelpKind, HelpTopic, MountedHelp, MountedTooltips } from "./src/help";
// The unit info window (UNT-02, T-107a) and hero detail (UI-06, T-115d): stats with their maths, experience, enchantments, abilities, items.
// One unit card for every place, and the names events give units (UX-05, B-21).
export { HealthBar, UnitChips, UnitNumbers, UNIT_STATS, heroRank, numbersOf, rankLine } from "./src/unit-numbers";
export { forgetUnits, rememberUnits, unitLabel } from "./src/unit-names";
export { BuildPicker, BuildQueue } from "./src/build-picker";
export { buildReasons, reasonLine, turnsText } from "./src/build-reasons";
export { HeroDetailPanel, UnitWindowView, humanizeId, mountUnitWindow, nameOf } from "./src/unit-window";
export type { HeroDetail, HeroSlotDetail, MountedUnitWindow, UnitWindowProps } from "./src/unit-window";
// Shared confirmation dialog (UI-06, T-115d): Yes / No before Disband, sell building, cancel enchantment, quit.
export { ConfirmDialog } from "./src/confirm-dialog";
export type { ConfirmDialogProps } from "./src/confirm-dialog";
// The magic, spells and armies screens (T-109 to T-110a).
export { MagicScreenView, mountMagicScreen } from "./src/magic-screen";
export type { MountedMagic } from "./src/magic-screen";
export { ManaAdderView, SpellsScreenView, castabilityOf, categories, filterSpells, isPlusCostSpell, mountSpellsScreen, orderedRows, targetOption } from "./src/spells-screen";
export type { Castability, MountedSpells, SpellFilterOptions, SpellsTab } from "./src/spells-screen";
export { SpellUnitPickerDialog, isUnitTargetRule, matchingTargetUnits } from "./src/spell-unit-picker";
export type { SpellUnitCandidate, SpellUnitPickerState } from "./src/spell-unit-picker";
export { CATEGORY_KEY_TOKENS, RESEARCH_SORT_TOKENS, ResearchCards, castingCostText, categoryKey, categoryLabel, realmSlug, sortResearchOffers, spellDescription } from "./src/research-cards";
export type { ResearchSort, SpellCategoryKey } from "./src/research-cards";
export {
  ARMIES_SORT_TOKENS,
  ARMIES_TAB_TOKENS,
  ArmiesScreenView,
  buildUnitNames,
  filterUnits,
  formatMoves,
  groupByStack,
  isUnitIdle,
  mountArmiesScreen,
  sortUnits,
} from "./src/armies-screen";
export type { ArmiesData, ArmiesFilterOptions, ArmiesSort, ArmiesTab, MountedArmies, StackGroup } from "./src/armies-screen";
export { CITY_COLUMN_TOKENS, CitiesScreenView, mountCitiesScreen, sortCities } from "./src/cities-screen";
export type { CityColumn, MountedCities } from "./src/cities-screen";
export { ItemDesignerView, designName } from "./src/item-designer";
export { Panel } from "./src/panel-frame";
export type { PanelProps, PanelSize } from "./src/panel-frame";
export type { MountedPanel, PanelContext } from "./src/panel";
// Decision dialogs, notices and the diplomacy screen (T-111 to T-111b, T-115d).
export { CORE_KINDS, DIALOGS, DecisionDialogs, DialogsViewMarkup, GenericDecision, HeroDecision, MerchantDecision, ResearchDialog, TreasureDialog, TreatyDecision, dialogFor, formatGuardians, missingKinds, modalOf, mountDialogs, numberOf, optionLabel, partOf, turnsLeft } from "./src/decisions";
export type { DialogProps, DialogSpec, DialogsView, MountedDialogs, Notice } from "./src/decisions";
export { DiplomacyScreenView, menuFor, mountDiplomacy, saidOf } from "./src/diplomacy-screen";
export type { DiplomacyView, MountedDiplomacy } from "./src/diplomacy-screen";
// The map tools, the Wizards screen and the Treasury (UX-03, UX-07, UX-20): where the Info window's parts went.
export { AtlasView, SurveyView, mountAtlas, mountSurvey } from "./src/map-tools";
export type { AtlasHooks, AtlasState, SurveyHooks, SurveyState, WorldPlane } from "./src/map-tools";
export { PowerGraph, WizardsScreenView, mountWizardsScreen } from "./src/wizards-screen";
export type { MountedWizards, WizardsHooks, WizardsSection, WizardsView } from "./src/wizards-screen";
export { Alchemy, TaxRates, TreasuryScreenView, goldNet, halfGold, manaNet, mountTreasury } from "./src/treasury-screen";
export type { MountedTreasury, TreasuryHooks, TreasuryView } from "./src/treasury-screen";
// What waits for the player, and the news (UX-01, UX-09).
export { AimBanner, WaitingList, aimsAtWizard, nextUp, progressLines, waitingItems } from "./src/waiting";
export { HoverCardView, mountHoverCard } from "./src/hover-card";
export { mountSiteLand } from "./src/town-land";
export type { HoverAt, HoverFacts, MountedHoverCard } from "./src/hover-card";
export type { Aim, ProgressLine, WaitingFacts, WaitingItem } from "./src/waiting";
export { NewsPanel, newsByTurn } from "./src/news";
export { TurnLog, heroLevelDetail, lookOf } from "./src/turn-log";
export type { Alert, LogEntry, NewsPlace, Ownership, StoredNews } from "./src/turn-log";
export { ADVISOR_ACTIONS } from "./src/keymap";
export { cityLabel, cityNameOf, rememberCityName } from "./src/city-names";
export { reasonText, replyText } from "./src/reasons";
// Full-screen announcements and story/ending sequences (T-114, T-114a; UI-09, UI-10, WIN-04).
export {
  PresentationQueue,
  announcementAllowed,
  cityTargetOf,
  itemsFromEvents,
  newSpellItems,
  portraitKeyFor,
} from "./src/presentation";
export type {
  AnnouncementItem,
  AnnouncementKind,
  EventContext,
  PresentationItem,
  SequenceItem,
  SequenceKind,
  Toggles,
} from "./src/presentation";
export {
  AnnouncementOverlayView,
  type EndSummary,
  PresentationView,
  SequenceOverlayView,
  WizardPortrait,
  mountPresentation,
  motionAllowed,
} from "./src/announcements";
export type { MountedPresentation } from "./src/announcements";
// Accessibility (LP-08, T-115b): the screen-reader list of cities and units, banner palettes.
export { AccessListView, mountAccessList } from "./src/access-list";
export type { AccessListProps, AccessPiece, MountedAccessList } from "./src/access-list";
export { bannerColour } from "./src/palette";
// Hotkeys named in markup (UI-06, T-115c).
export { bindHotkeys, hotkeyTarget } from "./src/hotkeys";
export {
  ensureWizardName,
  forgetWizardNames,
  hasWizardName,
  knownWizardLabel,
  namedWizards,
  rememberWizardBanner,
  rememberWizardCandidates,
  rememberWizardName,
  rememberWizardPortrait,
  rememberWizardRace,
  wizardBanner,
  wizardLabel,
  wizardPortrait,
  wizardRace,
  type WizardBannerInfo,
} from "./src/wizard-names";
export { realmLabel, specialLabel, terrainLabel } from "./src/terrain-labels";
export { SkinImage, setSkinResolver, skinUrl } from "./src/skin-image";
