// Human-readable explanations and next-step hints for SessionError / core Reject codes ().

const CORE_MESSAGES: Record<string, (payload: unknown) => string> = {
  Engaged: (id) =>
    `entity ${String(id ?? "")} is engaged in an active battle or city siege and cannot be moved or changed until it ends; resolve the battle via battle_act / get_battle first`.trim(),
  TooCloseToCity: (id) => `too close to an existing city for settler unit ${String(id ?? "")}; call inspect_tile to find legal city sites`.trim(),
  NotLand: () => "target tile is water or impassable terrain, not land",
  FoundingBlocked: () => "this tile cannot support a city (check terrain, site, or ownership via inspect_tile)",
  NoMovePoints: () => "unit cannot complete that move (no movement points remaining or path cost exceeds remaining movement)",
  EnemyOnPath: (step) => `step ${String(step ?? "?")} of the path is blocked by an enemy unit, enemy city, or guarded site; route around it or attack it directly`,
  NoPath: () => "no legal path to the target tile (tile may be water, impassable, or unreachable)",
  UnitDone: () => "unit has already finished acting this turn",
  AlreadyWaiting: () => "unit is already waiting",
  NotYourTurn: () => "it is not your turn to act (for Auto/Quick, ensure side matches your battle side; Quick combat is only allowed for the defender before any unit has acted)",
  NotYourUnit: () => "that unit does not belong to your seat",
  NotYourCity: () => "that city does not belong to your seat",
  NotYourWizard: () => "that wizard does not belong to your seat",
  NotYourDecision: () => "that decision belongs to another seat",
  UnknownDecision: () => "that decision is no longer open",
  InsufficientGold: (p) => {
    const obj = p && typeof p === "object" ? (p as Record<string, unknown>) : {};
    return `not enough gold: price is ${obj.price ?? "?"}, treasury has ${obj.gold ?? "?"}`;
  },
  InsufficientMana: (p) => {
    const obj = p && typeof p === "object" ? (p as Record<string, unknown>) : {};
    return `not enough mana: need ${obj.price ?? "?"}, reserve has ${obj.mana ?? "?"}`;
  },
  FarmersBelowMinimum: (city) => {
    const cityArg = city !== undefined && city !== null ? String(city) : "<id>";
    return `city ${String(city ?? "")} needs more farmers to feed its citizens (check get_cities with city: ${cityArg} for farmers_min)`.replace("  ", " ");
  },
  FarmersExceedPopulation: (city) => `city ${String(city ?? "")} farmers cannot exceed non-rebel citizens (population minus rebels)`.replace("  ", " "),
  InvalidCityName: (city) => `invalid city name for city ${String(city ?? "")}: name must be 1 to 12 characters after trimming whitespace`.replace("  ", " "),
  AlreadyBuilt: (b) => `${String(b ?? "that building")} is already built in this city`,
  MissingRequirement: (req) => `city lacks required prerequisite building ${String(req ?? "for that item")}`,
  NotBuildable: (b) => `${String(b ?? "that item")} cannot be built in this city`,
  UnknownBuild: (b) => `${String(b ?? "that item")} is not a known build ID`,
  SoldThisTurn: () => "a building was already sold in this city this turn",
  NotSellable: (b) => `${String(b ?? "that building")} cannot be sold`,
  HasDependants: (b) => `${String(b ?? "that building")} is required by another building in this city`,
  NothingToBuy: () => "nothing to rush-buy (no active production, or current production is already fully paid)",
  NotBuyable: (b) => `${String(b ?? "that item")} cannot be rush-bought`,
  AlreadyCasting: () => "already casting an overland spell; cancel it first or wait until it finishes",
  NotCasting: () => "not currently casting any spell",
  AlreadyResearching: () => "already researching a spell",
  NotOffered: (sp) => `${String(sp ?? "that spell")} is not in the current research offers; check get_magic section="spells"`,
  NotKnown: (sp) => `wizard does not know spell ${String(sp ?? "")}`.trim(),
  NoOverlandSpell: (sp) => `${String(sp ?? "that spell")} is a combat-only spell (no overland casting cost) and cannot be cast overland; cast it during battle via battle_act instead`.trim(),
  SpellNotKnown: (sp) => `spell ${String(sp ?? "")} is not known by this caster`.trim(),
  AlreadyInEffect: (sp) => `enchantment ${String(sp ?? "")} is already active`.trim(),
  Banished: () => "wizard is banished and cannot cast spells until returning",
  GameOver: () => "the game has ended or your wizard has been defeated",
  NoContact: () => "you have not made diplomatic contact with that wizard",
  NoRelation: (id) => `no diplomatic relation established yet with wizard ${String(id ?? "")}`.trim(),
  AlreadyAtWar: () => "already at war with that wizard",
  NoWar: () => "not currently at war with that wizard",
  InvalidOption: (opt) => {
    switch (opt) {
      case "tribute-gold":
        return "tribute requires nested terms (e.g. terms: { gold: 50 }, terms: { mana: 50 }, or terms: { give: '<spell>' })";
      case "exchange-spells":
        return "exchange-spells requires nested terms with both spells (e.g. terms: { give: '<your-spell>', take: '<their-spell>' })";
      case "join-war-third":
        return "join-war-third requires nested terms specifying a valid third wizard ID (e.g. terms: { third: <wizardId> })";
      case "no-treaty":
        return "no active Wizard Pact or Alliance with that wizard to break";
      case "cannot-cancel-return":
        return "cannot cancel Rite of Recall while banished";
      case "pending":
        return "an earlier treaty offer to this wizard is still awaiting a response";
      case "in-battle":
        return "cannot make peace while a battle between the two wizards is active";
      case "already-pact":
        return "a Wizard Pact or Alliance is already active with that wizard";
      case "already-allied":
        return "an Alliance is already active with that wizard";
      case "not-banished":
        return "Rite of Recall can only be cast while banished";
      case "use-item-crafting":
        return "item creation spells cannot be cast via SpellCast; use item_action instead";
      case "transport-loaded":
        return "cannot disband a transport ship that is carrying passengers; unload them first";
      default:
        return `invalid decision option ${String(opt ?? "")}; check get_decisions for valid options`.trim();
    }
  },
  NotAnEnemy: () => "target cannot be attacked (dead/not an enemy, invisible/in Darkness, or ground melee cannot reach a flying unit)",
  NotAdjacent: () => "target is out of melee reach",
  AlreadyStruck: () => "unit has already attacked this turn",
  AlreadyCast: () => "wizard has already cast a spell in this battle turn",
  NoAmmo: () => "unit has no ranged ammunition remaining",
  CannotBreach: () => "unit cannot breach walls",
  NotAWall: () => "there is no standing wall at that square",
  OutOfRange: () => "target is out of range (must be adjacent to breach a wall)",
  NotAi: (id) => `wizard ${String(id ?? "")} is human-controlled, not an AI; human-to-human diplomacy only supports Peace, Pact, Alliance, BreakAlliance, and War`.trim(),
  TransportFull: (id) => `transport ship ${String(id ?? "")} is at full passenger capacity`.trim(),
  NodeGuarded: (id) => `node at unit ${String(id ?? "")} is still guarded; defeat its guardians first`.trim(),
  NoNode: (id) => `no node on tile for unit ${String(id ?? "")}`.trim(),
  Incapable: (id) => `unit ${String(id ?? "")} lacks the ability required for that action`.trim(),
  NotOnPathStart: (id) => `unit ${String(id ?? "")} is not standing on the start of the path`.trim(),
  UnknownTaxStep: (step) => `tax step ${String(step ?? "")} is not a valid tax rate`.trim(),
  PathBlocked: () => "path is blocked and cannot be traversed",
  NotInCity: (b) => `city does not have ${String(b ?? "that building")}`,
  UnknownWizard: (id) => `unknown wizard ID ${String(id ?? "")} (use the wizard ID, not the seat index)`.trim(),
  UnknownUnit: (id) => `unit ${String(id ?? "")} is not a valid unit or valid target for this action`.trim(),
  OverSkill: (p) => {
    const obj = p && typeof p === "object" ? (p as Record<string, unknown>) : {};
    return `battle casting cost (${obj.spent ?? "?"}) exceeds remaining combat casting skill (${obj.skill ?? "?"})`;
  },
  MixedStack: () => "cannot move ships and land units together in the same stack; move them separately (or board via move_units { to } onto the ship)",
  PathTooShort: () => "path must include at least two tiles (start and destination)",
  BattleUnderway: () => "Quick combat is only allowed for the defender before any unit has acted",
  PowerNeedsRealm: (id) => `item power ${String(id ?? "")} requires more spellbooks in its realm`.trim(),
  PowerNotAllowed: (id) => `item power ${String(id ?? "")} is not allowed on this item (incompatible type, duplicate, or restricted)`.trim(),
  BadCharges: (max) => `invalid spell charges for this item (must be between 1 and ${String(max ?? "?")})`,
  NotAHero: (id) => `unit ${String(id ?? "")} is not a hero and cannot equip items`.trim(),
  NoItemSlot: (id) => `hero ${String(id ?? "")} has no compatible free item slot (either no slot of that type or all matching slots are occupied)`.trim(),
  ItemHeld: (id) => `item ${String(id ?? "")} is currently equipped by a hero (unequip it first)`.trim(),
  UnknownItem: (id) => `item ${String(id ?? "")} does not exist or is not in your vault`.trim(),
  PathBroken: (step) => `step ${String(step ?? "?")} of the path is not adjacent to the previous tile: each step of \`path\` goes one tile (use \`to\` to have the route found; planes are crossed only at a tower, on the same (x, y))`,
  ShareOutOfRange: () => "magic split share must be between 0 and 1000 (per-mille, summing to 1000 across mana, research, and skill)",
  SliderLocked: (s) => `magic slider ${String(s ?? "")} is locked; unlock it via magic_action set_lock before changing its share`.trim(),
  NoFreeSlider: () => "no unlocked magic slider is available to absorb the remaining share; unlock at least one other slider first",
  UnknownMagicSlider: (s) => `unknown magic slider ${String(s ?? "")}; expected "mana", "research", or "skill"`.trim(),
};

const SESSION_MESSAGES: Record<string, (payload: unknown) => string> = {
  not_your_turn: () => "it is not your turn; wait for the other seat or check get_state",
  open_decisions: (n) => `there are ${String(n ?? "")} open decisions to answer via decide first`.trim(),
  unknown_seat: (s) => `seat ${String(s ?? "")} is not in this game`.trim(),
  seat_empty: (s) => `seat ${String(s ?? "")} has no player`.trim(),
  no_wizard: (s) => `seat ${String(s ?? "")} has no wizard`.trim(),
  not_human: (s) => `seat ${String(s ?? "")} is AI-controlled`.trim(),
  not_taken_over: (s) => `seat ${String(s ?? "")} has not been taken over`.trim(),
  system_only: () => "that command is reserved for the host",
  turn_open: () => "the turn is still open",
  not_next_phase: () => "that phase is not next",
  no_seats: () => "there are no seats in this game",
  not_in_window: () => "that action is not allowed in the current window",
};

export function explainRefusal(error: unknown): string {
  if (typeof error === "string") {
    return SESSION_MESSAGES[error]?.(undefined) ?? error;
  }
  if (typeof error !== "object" || error === null) {
    return String(error);
  }
  const obj = error as Record<string, unknown>;
  if ("core" in obj) {
    const core = obj.core;
    if (typeof core === "string") {
      return CORE_MESSAGES[core]?.(undefined) ?? core;
    }
    if (typeof core === "object" && core !== null) {
      const [name, payload] = Object.entries(core)[0] ?? [];
      if (name) return CORE_MESSAGES[name]?.(payload) ?? `${name}: ${JSON.stringify(payload)}`;
    }
  }
  const [name, payload] = Object.entries(obj)[0] ?? [];
  if (name) return SESSION_MESSAGES[name]?.(payload) ?? `${name}: ${JSON.stringify(payload)}`;
  return "command rejected";
}
