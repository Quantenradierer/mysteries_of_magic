// The only TypeScript that describes the core boundary. Every type here is generated from Rust
// by `pnpm types`; do not hand-write boundary types.
export type { SeatQuery } from "./generated/SeatQuery";
export type { Command } from "./generated/Command";
export type { Act } from "./generated/Act";
export type { Order } from "./generated/Order";
export type { Event } from "./generated/Event";
export type { Reject } from "./generated/Reject";
export type { Outcome } from "./generated/Outcome";
export type { Reply } from "./generated/Reply";
export type { Explanation } from "./generated/Explanation";
export type { ExplainQuery } from "./generated/ExplainQuery";
export type { ExplainSubject } from "./generated/ExplainSubject";
export type { ExplainReply } from "./generated/ExplainReply";
export type { ExplainError } from "./generated/ExplainError";
export type { ExplainStep } from "./generated/ExplainStep";
export type { SourceRef } from "./generated/SourceRef";
export type { I18nKey } from "./generated/I18nKey";
export type { ControllerKind } from "./generated/ControllerKind";
export type { Input } from "./generated/Input";
export type { LogEntry } from "./generated/LogEntry";
export type { HostMsg } from "./generated/HostMsg";
export type { SessionError } from "./generated/SessionError";
export type { SessionReply } from "./generated/SessionReply";
export type { SeatViewWire } from "./generated/SeatView";
export type { TileRef } from "./generated/TileRef";
export type { MapPieces } from "./generated/MapPieces";
export type { SitePiece } from "./generated/SitePiece";
export type { Piece } from "./generated/Piece";
export type { PathPreview } from "./generated/PathPreview";
export type { BattleView } from "./generated/BattleView";
export type { SeatSummary } from "./generated/SeatSummary";
export type { UnitSummary, CitySummary, UnitAction } from "./generated/SeatSummary";
export type { LegalActs } from "./generated/LegalActs";
export type { CombatantView, BattleSideView } from "./generated/BattleView";
export type { Field } from "./generated/Field";
export type { CityView, BuildOption, BuildingRow, EnchantRow, GarrisonRow, CatchmentSquare, QueueRow } from "./generated/CityView";
export type { UnitView, UnitStat } from "./generated/UnitView";
export type { MagicView, RivalView, SplitView, SpellsView, SpellRow, ResearchRow, ArmiesView, ArmyUnit, HeroRow, SlotRow, ItemRow, DesignerView, DesignType, DesignPower, QuoteView, DecisionRow, TileInfoView, HistoryView, WizardSeries, AstroRow, TaxView, TaxCity, TreasureRow, BattleInfoView, BattleUnitInfo, BattleItemCharge, BattleSpellRow, RangedPreviewView, ScoreBreakdownView, CitiesOverviewView, CityLedgerRow, BattleEnchantRow, OfferView, OfferItem } from "./generated/UiViews";
export type { UnitCard, CardAbility, CardUpkeep } from "./generated/UnitCard";
export type { BuildBar, CityBuildInfo, BuildEffect } from "./generated/CityBuildInfo";
export type { WireInstalledMod } from "./generated/LoadMods";
export type { ItemDesign } from "./generated/ItemDesign";
export type { DiploOffer } from "./generated/DiploOffer";
export type { DiploTerms } from "./generated/DiploTerms";
export { acts, builders, debugOp, localHuman } from "./commands";
export type { CommandBuilders } from "./commands";
export { CoreClient } from "./core-client";
export type { HotseatSeatHud, CoreSetup, StartGameRequest, HotseatBatch, HotseatReply } from "./core-client";
export { serveCore } from "./core-worker";
export { OnlineCoreClient } from "./online-core";
export { serveView } from "./view-worker";
export type { ViewModule, ViewCoreHandle } from "./view-worker";
export type { CoreGame, CoreModule } from "./core-worker";
export { SeatStore } from "./seat-store";
export { applyCorePatch } from "./seat-sync";
export type { ViewOp } from "./generated/ViewOp";
export type { ViewPatch } from "./generated/ViewPatch";
export { OnlineSocket, QueryTimeoutError, SeatIds, seatCities, seatUnits, decodeServerMsg, encodeAck, encodeCommand, idsIn } from "./online";
export type { ConnectionState, OnlineSocketOptions } from "./online";
export type { ServerMsg } from "./generated/ServerMsg";
export type { SeatConnState } from "./generated/SeatConnState";
export type { SeatSnapshot } from "./generated/SeatSnapshot";
export type { TurnStatus } from "./generated/TurnStatus";
export type { TurnStateView } from "./generated/TurnStateView";
export type { SeatBatch } from "./generated/SeatBatch";
export { OnlineMap } from "./online-map";
export { defaultChosen } from "./stack-choice";
export type { MapAnswers, OnlineMapModel, PickResult } from "./online-map";

// The lobby's HTTP client (T-053a): accounts, open games and seat claims.
export {
  DEFAULT_LOBBY_URL,
  LobbyClient,
  LobbyError,
  LobbyTokens,
  inviteLink,
  lobbySetup,
  lobbyTurn,
  parseInvite,
} from "./lobby";
export type { LobbyServerStatus } from "./lobby";
export { BundleError, fetchBundle, fetchLock, uploadBundle } from "./bundles";
export type { LockView, ModRef } from "./bundles";
export { openLobbyStore } from "./lobby-store";
export type { LobbyStore, StoredAccount, StoredSeat } from "./lobby-store";
export type { BattlePolicy, Invite, InviteLink, LobbyAccount, LobbyKind, LobbySeat, LobbyTurn, OpenGameOptions, OpenRow } from "./lobby";
export { SaveStore } from "./save-store";
export { serveSaves } from "./save-worker";
export { SaveError, CONTINUE_SLOT, FIRST_SLOT, LAST_SLOT, exportFileName, readSaveSummary, readSavedWizards, slotFileName, type SaveEntry, type SavedWizard } from "./save-format";

// The client settings and the MAGIC.SET record (T-115, SYS-02, SYS-05).
export { DEFAULT_SETTINGS, DISPLAY_LIMITS, MODEL_DETAILS, PALETTES, defaultSettings, normalizeSettings, openSettingsBackend, ruleOptionCommands, settingsStore, toggleGroups, RECORD_KEY } from "./settings";
export type { DisplaySettings, GroupId, NewGameOptions, RecordBackend, Settings, SettingsStore, ToggleId } from "./settings";
// The Hall of Fame (T-115a, WIN-06): the `hallOfFame` field of MAGIC.SET.
export { addHallEntry, hallStore, normalizeHall, HALL_SIZE } from "./hall-of-fame";
export type { HallEntry, HallStore } from "./hall-of-fame";
// Bug report submission to mysteries-server.
export { BugReportError, BugReportMode, encodeBase64, submitBugReport } from "./bug-report";
export type { BugReportRequest, BugReportResponse } from "./bug-report";
