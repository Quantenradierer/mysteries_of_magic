//! Battle records (T-035; architecture §10; UNT-08, CMB-01).
//!
//! An attack is a `UnitMove` whose last step enters an enemy stack. It creates one
//! `Battle` row with the defenders and attackers as its two sides, and a combat RNG stream keyed
//! by the battle's ID. Every unit in a battle is engaged until the battle ends, and
//! commands that touch an engaged unit are rejected. Stacks are found by position
//! (plane 0, as units have no plane yet), so this module reads the unit table only.

use alloc::borrow::ToOwned;
use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

pub use mysteries_combat::Act;
use mysteries_combat::{ActError, Cell, Combatant, Deployee, Field};
use mysteries_map::{LayerKey, TileRef};
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

use crate::conquest;
use crate::handler::{wizard_of, CommandHandler};
use crate::ruleset::{Ruleset, UnitProfile};
use crate::state::{
    Battle, BattleKind, BattleSide, BattleWriter, GameState, StreamKey, TargetRef, Unit, UnitWriter,
};
use crate::tx::Tx;
use crate::units::{place, WALKING};
use crate::{Command, EventKind, Reject, Visibility};

/// The RNG stream a battle draws from. Its key is the battle ID (architecture §4).
pub const COMBAT_STREAM: &str = "combat";

/// The hook a battle raises when it starts (architecture §5, "Hooks"; design).
pub const COMBAT_START: &str = "combat.start";

/// Component keys a unit's combat profile is read from (CMB-07, design). Absent keys take the
/// defaults of [`profile`].
pub const FIGURES_KEY: &str = "combat.figures";
pub const HITS_KEY: &str = "combat.hits";
pub const MELEE_KEY: &str = "combat.melee";
pub const DEFENCE_KEY: &str = "combat.defence";
/// Component key that marks a unit as having a ranged attack when it is above 0 (CMB-21). A
/// unit without it fights in melee only; the ranged attack data arrives with T-089.
pub const RANGED_KEY: &str = "combat.ranged";
/// The damage on a stack's front figure, kept on the unit between battles.
pub const WOUNDS_KEY: &str = "combat.wounds";

/// The battle rule that ends a battle once a side has no living unit (CMB-03, design). It is
/// also the name of the `combat.end` hook the core raises before it runs.
pub const COMBAT_END: &str = "combat.end";

/// The battle rule a melee act runs. The core rule rolls the strike.
pub const MELEE_RULE: &str = "combat.act.melee";

/// A melee rule: `attacker` fights `target` in the battle, writing through `Tx` only.
pub type MeleeRule = fn(&mut Tx, BattleId, UnitId, UnitId) -> Result<(), Reject>;

/// The battle rule a breach act runs (CMB-12, T-088). The core rule rolls the breach.
pub const BREACH_RULE: &str = "combat.act.breach";

/// The battle rule a ranged act runs (CMB-09, T-089). The core rule rolls the shot.
pub const RANGED_RULE: &str = "combat.act.ranged";

/// The battle rule a creature-summoning act runs (UNT-01, CMB-06).
pub const SUMMON_RULE: &str = "combat.act.summon";

/// A creature-summoning rule: `unit` summons a creature into `battle`, writing through `Tx` only.
pub type SummonRule = fn(&mut Tx, BattleId, UnitId) -> Result<(), Reject>;

/// The battle rule a combat spell cast runs (T-600, MAG-16). The core rule pays the spell's
/// mana, runs `spell.beforeCast` and returns the events; the core spends the unit's strike.
pub const CAST_RULE: &str = "combat.act.cast";

/// The component that marks a hero unit (T-076). The wizard's once-per-turn cast limit does not
/// bind a hero: it casts from an item charge or its own mana pool (CMB-15, HER-07, ITM-06).
pub const HERO_MARK: &str = "core:component/hero";

/// The rule that decides a battle still running at the turn limit (CMB-28, T-092): given the
/// combat turn and the ruleset's limit it names the winning side (0 the defender) or `None`.
pub const TURN_LIMIT_RULE: &str = "combat.turnLimit";

/// A turn limit rule (see [`TURN_LIMIT_RULE`]). It is pure.
pub type TurnLimitRule = fn(turn: u16, limit: u16) -> Option<u8>;

/// The rule that runs when a side flees (CMB-04, T-092b): it rolls each fleeing unit's survival and
/// writes the lost units' figures as zero, scatters surviving defenders and applies sea losses. The
/// core then ends the battle through `combat.end` with the other side as the winner.
pub const RETREAT_RULE: &str = "combat.retreat";

/// A retreat rule: the units of side `side` (0 defender, 1 attacker) of the battle flee, writing
/// through `Tx` only.
pub type RetreatRule = fn(&mut Tx, BattleId, u8) -> Result<(), Reject>;

/// The rule that picks a battle's path when it opens (CMB-02, T-093): given the defending and the
/// attacking wizard (`None` for guardians and neutral monsters) it says whether the battle is
/// resolved strategically (true) or fought on the tactical field (false). It reads state only.
/// With no path rule, or no strategic rule, every battle is tactical.
pub const PATH_RULE: &str = "combat.path";

/// A path rule (see [`PATH_RULE`]). It is pure.
pub type PathRule = fn(&GameState, Option<WizardId>, Option<WizardId>) -> bool;

/// The rule that resolves a battle by formula in one step (CMB-30, T-093b): it writes the survivors'
/// figures and wounds to the battle's combatants, draws only from the battle's `combat` stream, and
/// returns the winning side (0 the defender). The core then ends the battle through `combat.end`.
pub const STRATEGIC_RULE: &str = "combat.strategic";

/// A strategic rule (see [`STRATEGIC_RULE`]).
pub type StrategicRule = fn(&mut Tx, BattleId) -> Result<u8, Reject>;

/// The `Meta::accumulators` key prefix of a side's Auto toggle (CMB-02, T-094a): `battle.auto.{battle}.{side}`
/// is 1 while the combat AI controls the side. Removed when the battle ends.
pub const AUTO_PREFIX: &str = "battle.auto.";

/// The accumulator key of the Auto toggle of `side` in `battle`.
pub fn auto_key(battle: BattleId, side: u8) -> String {
    alloc::format!("{AUTO_PREFIX}{}.{side}", battle.0)
}

/// Whether the combat AI controls `side` of `battle` (CMB-02, T-094a).
pub fn is_auto(s: &GameState, battle: BattleId, side: u8) -> bool {
    s.meta()
        .accumulators
        .get(&auto_key(battle, side))
        .is_some_and(|n| *n != 0)
}

/// The `Meta::accumulators` key `battle.strategic.{battle}`: 1 while a battle resolves by the strategic
/// formula (CMB-30, T-093b). `combat.end` reads it (no hero items change hands) and `finish`
/// removes it, so no row grows.
pub fn strategic_key(battle: BattleId) -> String {
    alloc::format!("battle.strategic.{}", battle.0)
}

/// Whether battle `id` is resolving by the strategic formula (CMB-30).
pub fn is_strategic(s: &GameState, id: BattleId) -> bool {
    s.meta()
        .accumulators
        .get(&strategic_key(id))
        .is_some_and(|n| *n != 0)
}

/// A cast rule: `caster` casts the spell `spell` (its record ID) in the battle, writing through `Tx`
/// only. It returns the events of the cast.
pub type CastRule = fn(
    &mut Tx,
    BattleId,
    UnitId,
    &str,
    Option<UnitId>,
    u32,
) -> Result<Vec<(EventKind, Visibility)>, Reject>;

/// The rule that starts a combat turn for the side now to act (T-814b): it rolls and applies the
/// unit status effects (sleep, web, stasis, confusion). Registered rule name.
pub const TURN_START_RULE: &str = "combat.turnStart";

/// A turn-start rule: reads the battle's active side and writes the status effects on its units.
pub type TurnStartRule = fn(&mut Tx, BattleId) -> Result<(), Reject>;

/// The rule that checks a battle move before it is made (T-3980, standard city barriers such as Flying
/// Fortress): given the battle, the moving unit and its path (`path[0]` its cell) it refuses a
/// path the ruleset forbids. It is pure, so validation and apply agree. Registered rule name.
pub const MOVE_CHECK_RULE: &str = "combat.moveCheck";

/// A move check rule (see [`MOVE_CHECK_RULE`]).
pub type MoveCheckRule = fn(&GameState, BattleId, UnitId, &[Cell]) -> Result<(), Reject>;

/// The rule that checks a battle act before it is made (): given the battle, the acting
/// unit and the act it refuses an act the ruleset forbids (a ground melee against a flyer, a shot
/// at an invisible or dark-walled target, a breach without the Wall Crusher ability). It is pure,
/// so validation and apply agree and [`legal_acts`] emits only accepted acts. Registered rule name.
pub const ACT_CHECK_RULE: &str = "combat.actCheck";

/// An act check rule (see [`ACT_CHECK_RULE`]).
pub type ActCheckRule = fn(&GameState, BattleId, UnitId, &Act) -> Result<(), Reject>;

/// The rule that runs after a battle move has been written (T-3980, standard Wall of Fire): it may
/// damage the unit for the cells it crossed. Registered rule name.
pub const MOVED_RULE: &str = "combat.moved";

/// A moved rule (see [`MOVED_RULE`]): writes through `Tx` only.
pub type MovedRule = fn(&mut Tx, BattleId, UnitId, &[Cell]) -> Result<(), Reject>;

/// The `Meta::accumulators` key prefix of the base mana a side's wizard has cast in a battle
/// (CMB-15, MAG-11, T-814): `battle.cast.{battle}.{side}`. Removed when the battle ends.
pub const CAST_SPENT_PREFIX: &str = "battle.cast.";

/// The accumulator key of the base casting cost `side` has spent in `battle`.
pub fn cast_spent_key(battle: BattleId, side: u8) -> String {
    alloc::format!("{CAST_SPENT_PREFIX}{}.{side}", battle.0)
}

/// The base casting cost the wizard of `side` has spent in `battle`.
pub fn cast_spent(s: &GameState, battle: BattleId, side: u8) -> i64 {
    s.meta()
        .accumulators
        .get(&cast_spent_key(battle, side))
        .copied()
        .unwrap_or(0)
}

/// The rule that gives the movement an act spends (CMB-06, T-089a, design). A registered rule
/// takes its cost off the unit's moves; with no rule, acts spend no movement.
pub const ACTION_COST_RULE: &str = "combat.actionCost";

/// The kind of battle act an action cost is for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActionKind {
    Melee,
    Ranged,
    Cast,
}

/// An action cost rule: the half points an act of `kind` spends, given the unit's `moves` left and
/// its full movement `full` (both in half points, design). It is pure.
pub type ActionCostRule = fn(ActionKind, u16, u16) -> u16;

/// The component holding a unit's ranged shots for a battle (CMB-09, T-089). Missing or not above
/// 0 means no shots: the unit cannot fire.
pub const AMMO_KEY: &str = "combat.ammo";

/// The component holding a magic shooter's mana pool (MAG-16, CMB-24, T-655). Present means the
/// unit fires from the pool, not from its shots: each magic shot spends [`SHOT_MANA_KEY`] mana from
/// it, and a shot the pool cannot pay for is refused. Absent for ordinary shooters, whose shots are
/// `combat.ammo` as before.
pub const MANA_KEY: &str = "combat.mana";

/// The component holding the mana one magic shot costs (CMB-24, T-655). Absent or negative means
/// 0, so a pool with no cost never runs out through its shots.
pub const SHOT_MANA_KEY: &str = "combat.shotMana";

/// Half points an act of `kind` spends from `moves`, by the `combat.actionCost` rule (0 if none).
/// `full` is the acting unit's full battle movement allowance (): the rule prices an act
/// against the unit's own points, not the ruleset's base.
///
/// A ranged attack ends the shooter's movement.
fn cost(s: &GameState, kind: ActionKind, moves: u16, full: u16) -> u16 {
    if kind == ActionKind::Ranged {
        return moves;
    }
    s.battle_rules()
        .action_cost(ACTION_COST_RULE)
        .map_or(0, |rule| rule(kind, moves, full))
}

/// Whether `unit` has Haste from either `core:itemPower/haste` or `core:spell/haste`.
pub fn has_haste(s: &GameState, unit: UnitId) -> bool {
    crate::items::unit_holds_power(s, unit, "core:itemPower/haste")
        || s.enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == "core:spell/haste")
}

/// The movement points a combatant gets in a battle (): its own overland allowance
/// (`unit_movement.moves` of its record, else the ruleset's base — [`record_move_points`]), plus
/// the `unit:movePoints` of its enchantments (Endurance). Never 0 unless the ruleset says 0.
pub fn battle_move_points(s: &GameState, unit: UnitId) -> u16 {
    let base = s.units.get(&unit).map_or_else(
        || s.ruleset().move_points,
        |row| crate::units::record_move_points(s, &row.c),
    );
    let base = if crate::enchant::sum_on(s, TargetRef::Unit(unit), "unit:flying") > 0 {
        base.max(6)
    } else {
        base
    };
    let bonus = crate::enchant::sum_on(s, TargetRef::Unit(unit), "unit:movePoints")
        .saturating_add(crate::items::item_bonus_sum(s, unit, "unitMoves").saturating_mul(2))
        .saturating_add(
            if crate::items::unit_holds_power(s, unit, "core:itemPower/endurance") {
                2
            } else {
                0
            },
        );
    let mut points = i64::from(base).saturating_add(bonus).max(0);
    if has_haste(s, unit) {
        points = points.saturating_mul(2);
    }
    u16::try_from(points).unwrap_or(u16::MAX)
}

/// The battle rule a resistance roll runs (CMB-25, T-090c). The core rule rolls 1d10 against the
/// resistance the caller passes, and returns true when the roll fails.
pub const RESIST_RULE: &str = "combat.resist";

/// The rule that builds a battle's field when it opens (CMB-20, T-088, design). The core's
/// default is the contested tile's terrain over the ruleset's size, with no walls.
pub const FIELD_RULE: &str = "combat.battlefield";

/// A battlefield rule: the field for a battle at `site` of `kind`. It reads the state through `Tx`
/// and writes nothing.
pub type FieldRule = fn(&Tx, TileRef, BattleKind) -> Result<Field, Reject>;

/// The rule that places each side's units on the field when a battle opens (CMB-21, design). It
/// gets the field, the side (0 defender, 1 attacker) and the side's units in ID order, and returns
/// one cell per unit, or `None` if there are not enough slots. The core's default is the T-036
/// slot rows; the core rule replaces it.
pub const DEPLOY_RULE: &str = "combat.deploy";

/// A deployment rule (see [`DEPLOY_RULE`]). It is pure: it reads only its arguments.
pub type DeployRule = fn(&Field, u8, &[Deployee]) -> Option<Vec<Cell>>;

/// A breach rule: `unit` attacks the wall on the adjacent cell `cell`, writing through `Tx` only.
pub type BreachRule = fn(&mut Tx, BattleId, UnitId, Cell) -> Result<(), Reject>;

/// A ranged rule: `attacker` shoots `target` (an enemy on the field), writing through `Tx` only.
pub type RangedRule = fn(&mut Tx, BattleId, UnitId, UnitId) -> Result<(), Reject>;

/// City battle constants (CMB-12, CMB-20, T-088). Wiring, like the rules: set by the installer
/// from content, not stored in state and not hashed. `None` on the registry means no city block
/// and no wall or city defence, so a field is the plain terrain.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CityBattle {
    /// The city block's top-left cell on the field and its side length (a square block).
    pub block_x: u8,
    pub block_y: u8,
    pub block_size: u8,
    /// The building that gives a city walls. A city without it has no wall on its block.
    pub walls: String,
    /// Defence points added to a defender standing on a wall cell.
    pub wall_defence: u8,
    /// Defence points added to every defender of a city battle.
    pub city_defence: u8,
    /// Chance in percent that a breach clears the wall it attacks (about 50).
    pub breach_pct: u32,
    /// Chance in percent that a ranged Wall Crusher breach clears the wall (about 25, CMB-12).
    pub breach_ranged_pct: u32,
}

/// An end rule: the battle is over and `winner` (a side index) has won. It writes the results back
/// through `Tx` and returns the events they raise.
pub type EndRule = fn(&mut Tx, BattleId, u8) -> Result<Vec<(EventKind, Visibility)>, Reject>;

/// A resistance roll (CMB-25): the battle and the target's resistance after its modifiers, which
/// the caller works out. Returns true when the roll fails. It writes nothing but the die it draws.
pub type ResistRule = fn(&mut Tx, BattleId, i64) -> bool;

/// The combat bonus one experience level gives a unit (UNT-04, design): flat points per figure
/// for melee and defence, and a chance in percent for to-hit. Wiring from content, not stored.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LevelBonus {
    pub melee: i64,
    pub to_hit: i64,
    pub defence: i64,
    /// Flat resistance points (UNT-04, T-816): added to the unit's resistance against gazes.
    pub resistance: i64,
    /// Flat hit points per figure (UNT-04, T-818): added to the unit's hits per figure.
    pub hits: i64,
}

/// The experience level table (UNT-04, design): the XP at which a normal unit reaches Regular,
/// Veteran and Elite, the XP thresholds of the hero levels (`xpHero1`..`xpHero8`, HER-05), and the
/// bonus of each level index (0 Recruit to 5 Champion for normal units, 0 Hero to 8 Demigod for
/// heroes). A level past the table gives no bonus. Wiring from content, not stored in state and
/// not hashed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CombatLevels {
    pub thresholds: [i64; 3],
    /// The hero level thresholds `xpHero1`..`xpHero8` (HER-05), lowest first. `i64::MAX` marks an
    /// absent key, so a missing threshold ends the hero table.
    pub hero_thresholds: [i64; 8],
    pub bonus: Vec<LevelBonus>,
    /// Hero level bonuses (HER-05), indexed by hero level (0 Hero to 8 Demigod). When empty,
    /// [`bonus_for`](Self::bonus_for) falls back to [`bonus`](Self::bonus).
    pub hero_bonus: Vec<LevelBonus>,
}

impl Default for CombatLevels {
    fn default() -> Self {
        CombatLevels {
            thresholds: [i64::MAX; 3],
            hero_thresholds: [i64::MAX; 8],
            bonus: Vec::new(),
            hero_bonus: Vec::new(),
        }
    }
}

impl CombatLevels {
    /// The bonus of level index `level`; zero when the table has no row for it.
    pub fn bonus_of(&self, level: usize) -> LevelBonus {
        self.bonus.get(level).copied().unwrap_or_default()
    }

    /// The bonus of level index `level` for a hero (`is_hero = true`) or normal unit.
    pub fn bonus_for(&self, is_hero: bool, level: usize) -> LevelBonus {
        if is_hero && !self.hero_bonus.is_empty() {
            self.hero_bonus.get(level).copied().unwrap_or_default()
        } else {
            self.bonus_of(level)
        }
    }
}

/// Battle rule functions by name. Wiring, not state: not serialised, not hashed, and
/// installed again by a loader. Registering a name again replaces its rule. A battle act with no
/// registered rule is refused (`Reject::NoStrikeRule`, `Reject::NoEndRule`).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct BattleRules {
    melee: Vec<(String, MeleeRule)>,
    end: Vec<(String, EndRule)>,
    field: Vec<(String, FieldRule)>,
    deploy: Vec<(String, DeployRule)>,
    breach: Vec<(String, BreachRule)>,
    ranged: Vec<(String, RangedRule)>,
    summon: Vec<(String, SummonRule)>,
    cast: Vec<(String, CastRule)>,
    turn_start: Vec<(String, TurnStartRule)>,
    turn_limit: Vec<(String, TurnLimitRule)>,
    retreat: Vec<(String, RetreatRule)>,
    path: Vec<(String, PathRule)>,
    strategic: Vec<(String, StrategicRule)>,
    action_cost: Vec<(String, ActionCostRule)>,
    resist: Vec<(String, ResistRule)>,
    move_check: Vec<(String, MoveCheckRule)>,
    act_check: Vec<(String, ActCheckRule)>,
    moved: Vec<(String, MovedRule)>,
    city: Option<CityBattle>,
    levels: Option<CombatLevels>,
}

/// Puts `rule` under `name` in `rules`, replacing any rule already there.
fn put<F>(rules: &mut Vec<(String, F)>, name: &str, rule: F) {
    rules.retain(|(n, _)| n != name);
    rules.push((String::from(name), rule));
}

fn get<F: Copy>(rules: &[(String, F)], name: &str) -> Option<F> {
    rules.iter().find(|(n, _)| n == name).map(|(_, rule)| *rule)
}

impl BattleRules {
    pub fn register_melee(&mut self, name: &str, rule: MeleeRule) {
        put(&mut self.melee, name, rule);
    }

    pub fn melee(&self, name: &str) -> Option<MeleeRule> {
        get(&self.melee, name)
    }

    pub fn register_end(&mut self, name: &str, rule: EndRule) {
        put(&mut self.end, name, rule);
    }

    pub fn end(&self, name: &str) -> Option<EndRule> {
        get(&self.end, name)
    }

    pub fn register_field(&mut self, name: &str, rule: FieldRule) {
        put(&mut self.field, name, rule);
    }

    pub fn field(&self, name: &str) -> Option<FieldRule> {
        get(&self.field, name)
    }

    pub fn register_deploy(&mut self, name: &str, rule: DeployRule) {
        put(&mut self.deploy, name, rule);
    }

    pub fn deploy(&self, name: &str) -> Option<DeployRule> {
        get(&self.deploy, name)
    }

    pub fn register_breach(&mut self, name: &str, rule: BreachRule) {
        put(&mut self.breach, name, rule);
    }

    pub fn breach(&self, name: &str) -> Option<BreachRule> {
        get(&self.breach, name)
    }

    pub fn register_ranged(&mut self, name: &str, rule: RangedRule) {
        put(&mut self.ranged, name, rule);
    }

    pub fn ranged(&self, name: &str) -> Option<RangedRule> {
        get(&self.ranged, name)
    }

    pub fn register_summon(&mut self, name: &str, rule: SummonRule) {
        put(&mut self.summon, name, rule);
    }

    pub fn summon(&self, name: &str) -> Option<SummonRule> {
        get(&self.summon, name)
    }

    pub fn register_cast(&mut self, name: &str, rule: CastRule) {
        put(&mut self.cast, name, rule);
    }

    pub fn cast(&self, name: &str) -> Option<CastRule> {
        get(&self.cast, name)
    }

    pub fn register_turn_start(&mut self, name: &str, rule: TurnStartRule) {
        put(&mut self.turn_start, name, rule);
    }

    pub fn turn_start(&self, name: &str) -> Option<TurnStartRule> {
        get(&self.turn_start, name)
    }

    pub fn register_retreat(&mut self, name: &str, rule: RetreatRule) {
        put(&mut self.retreat, name, rule);
    }

    pub fn retreat(&self, name: &str) -> Option<RetreatRule> {
        get(&self.retreat, name)
    }

    pub fn register_path(&mut self, name: &str, rule: PathRule) {
        put(&mut self.path, name, rule);
    }

    pub fn path(&self, name: &str) -> Option<PathRule> {
        get(&self.path, name)
    }

    pub fn register_strategic(&mut self, name: &str, rule: StrategicRule) {
        put(&mut self.strategic, name, rule);
    }

    pub fn strategic(&self, name: &str) -> Option<StrategicRule> {
        get(&self.strategic, name)
    }

    pub fn register_turn_limit(&mut self, name: &str, rule: TurnLimitRule) {
        put(&mut self.turn_limit, name, rule);
    }

    pub fn turn_limit(&self, name: &str) -> Option<TurnLimitRule> {
        get(&self.turn_limit, name)
    }

    pub fn register_action_cost(&mut self, name: &str, rule: ActionCostRule) {
        put(&mut self.action_cost, name, rule);
    }

    pub fn action_cost(&self, name: &str) -> Option<ActionCostRule> {
        get(&self.action_cost, name)
    }

    pub fn register_resist(&mut self, name: &str, rule: ResistRule) {
        put(&mut self.resist, name, rule);
    }

    pub fn resist(&self, name: &str) -> Option<ResistRule> {
        get(&self.resist, name)
    }

    pub fn register_move_check(&mut self, name: &str, rule: MoveCheckRule) {
        put(&mut self.move_check, name, rule);
    }

    pub fn move_check(&self, name: &str) -> Option<MoveCheckRule> {
        get(&self.move_check, name)
    }

    pub fn register_act_check(&mut self, name: &str, rule: ActCheckRule) {
        put(&mut self.act_check, name, rule);
    }

    pub fn act_check(&self, name: &str) -> Option<ActCheckRule> {
        get(&self.act_check, name)
    }

    pub fn register_moved(&mut self, name: &str, rule: MovedRule) {
        put(&mut self.moved, name, rule);
    }

    pub fn moved(&self, name: &str) -> Option<MovedRule> {
        get(&self.moved, name)
    }

    /// Sets the city battle constants (`None` clears them).
    pub fn set_city(&mut self, city: Option<CityBattle>) {
        self.city = city;
    }

    /// The city battle constants, if an installer set them.
    pub fn city(&self) -> Option<&CityBattle> {
        self.city.as_ref()
    }

    /// Sets the experience level table (`None` clears it).
    pub fn set_levels(&mut self, levels: Option<CombatLevels>) {
        self.levels = levels;
    }

    /// The experience level table, if an installer set it.
    pub fn levels(&self) -> Option<&CombatLevels> {
        self.levels.as_ref()
    }
}

/// The core's default deployment: the T-036 slot rows, in the order the units are listed.
fn default_deploy(field: &Field, side: u8, units: &[Deployee]) -> Option<Vec<Cell>> {
    mysteries_combat::deploy(field, side, units.len())
}

/// The combat profile of a unit's record, read from its type component (T-089e).
pub fn record_profile<'a>(ruleset: &'a Ruleset, unit: &Unit) -> Option<&'a UnitProfile> {
    match unit.c.get(&ruleset.unit_type_key) {
        Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
        _ => None,
    }
}

/// The movement profile a unit walks the battlefield with (T-816a): its record's profile from the
/// ruleset's `unit_movement` table, or `WALKING` when the unit has no type or the record is not
/// listed. The profile names a row of the ruleset's `move_costs` table; an unlisted profile walks
/// like `walking`.
///
/// Flight, teleporting, non-corporeal and merging units cross intact walls and barriers (CMB-12,
/// T-816a): a `unit:flying` enchantment or one of those abilities raises the profile to one that
/// crosses barriers, preferring the specific profile when the cost table lists it and falling
/// back to `flying` (which the setup always lists).
pub fn movement_profile(s: &GameState, unit: UnitId) -> String {
    const FLYING_ABILITY: &str = "core:ability/swimming-sailing-flying";
    const TELEPORTING_ABILITY: &str = "core:ability/teleporting";
    const NON_CORPOREAL_ABILITY: &str = "core:ability/non-corporeal";
    const MERGING_ABILITY: &str = "core:ability/merging";
    let Some(row) = s.units.get(&unit) else {
        return WALKING.to_owned();
    };
    let record = match row.c.get(&s.ruleset().unit_type_key) {
        Some(Value::Text(id)) => Some(id.as_str()),
        _ => None,
    };
    let base = record
        .and_then(|r| s.ruleset().unit_movement.get(r))
        .map_or_else(|| WALKING.to_owned(), |m| m.profile.clone());
    if matches!(
        base.as_str(),
        "flying" | "teleporting" | "non-corporeal" | "merging"
    ) {
        return base;
    }
    let item_crossed = [
        ("core:itemPower/flight", "flying"),
        ("core:itemPower/wraithform", "non-corporeal"),
        ("core:itemPower/meld", "merging"),
    ]
    .iter()
    .find(|(power, _)| crate::items::unit_holds_power(s, unit, power))
    .map(|(_, profile)| *profile);
    let crossed = record.is_some_and(|r| {
        s.ruleset().unit_abilities.get(r).is_some_and(|list| {
            list.iter().any(|a| {
                matches!(
                    a.as_str(),
                    FLYING_ABILITY | TELEPORTING_ABILITY | NON_CORPOREAL_ABILITY | MERGING_ABILITY
                )
            })
        })
    }) || crate::enchant::sum_on(s, TargetRef::Unit(unit), "unit:flying") > 0
        || item_crossed.is_some();
    if !crossed {
        return base;
    }
    let want = record
        .and_then(|r| s.ruleset().unit_abilities.get(r))
        .and_then(|list| {
            [
                (FLYING_ABILITY, "flying"),
                (TELEPORTING_ABILITY, "teleporting"),
                (NON_CORPOREAL_ABILITY, "non-corporeal"),
                (MERGING_ABILITY, "merging"),
            ]
            .iter()
            .find(|(id, _)| list.iter().any(|a| a == id))
            .map(|(_, profile)| *profile)
        })
        .or(item_crossed)
        .unwrap_or("flying");
    // The profile must name a cost-table row, or the walk would read it as impassable; a cost
    // table without the specific profile (or without `flying`) keeps the base profile.
    let costs = s.ruleset().move_costs.profiles();
    if costs.contains_key(want) {
        want.to_owned()
    } else if costs.contains_key("flying") {
        String::from("flying")
    } else {
        base
    }
}

/// A unit's ranged strength per figure (CMB-09, T-089e): its `combat.ranged` component when
/// present, else its record's ranged strength.
pub fn ranged_strength(unit: &Unit, typed: Option<&UnitProfile>) -> u8 {
    match unit.c.get(RANGED_KEY) {
        Some(Value::Int(n)) => u8::try_from((*n).max(0)).unwrap_or(u8::MAX),
        _ => typed.map_or(0, |p| p.ranged),
    }
}

/// A unit's shots for a battle (CMB-09, T-089, T-197): its `combat.ammo` component when present,
/// else its record's ammunition, 0 when neither is given.
pub fn ammo(unit: &Unit, typed: Option<&UnitProfile>) -> u8 {
    match unit.c.get(AMMO_KEY) {
        Some(Value::Int(n)) => u8::try_from((*n).max(0)).unwrap_or(u8::MAX),
        _ => typed.map_or(0, |p| p.ammo),
    }
}

/// A unit's mana pool, when it has one (T-655). Reads only the unit's `combat.mana` component.
pub fn mana_pool(unit: &Unit) -> Option<i64> {
    match unit.c.get(MANA_KEY) {
        Some(Value::Int(n)) => Some(*n),
        _ => None,
    }
}

/// The mana one shot of a unit with a mana pool costs (T-655): its `combat.shotMana` component,
/// 0 when absent or negative.
pub fn shot_mana(unit: &Unit) -> i64 {
    match unit.c.get(SHOT_MANA_KEY) {
        Some(Value::Int(n)) => (*n).max(0),
        _ => 0,
    }
}

/// Whether a unit has a ranged attack (CMB-21): its ranged strength is above 0 (T-089e).
fn is_ranged(unit: &Unit, typed: Option<&UnitProfile>) -> bool {
    ranged_strength(unit, typed) > 0
}

fn default_field(tx: &Tx, site: TileRef, _kind: BattleKind) -> Result<Field, Reject> {
    overland_field(tx, site)
}

/// The core's default field: the contested tile's terrain over the ruleset's size, no walls
///. A rule set by `FIELD_RULE` replaces it.
pub fn overland_field(tx: &Tx, site: TileRef) -> Result<Field, Reject> {
    let s = tx.state();
    let ruleset = s.ruleset();
    let index = s.map.index(site).map_err(|_| Reject::OutOfBounds)?;
    let code = s
        .map
        .get(LayerKey::Terrain, index)
        .and_then(|v| u8::try_from(v).ok())
        .ok_or(Reject::OutOfBounds)?;
    let field = Field::uniform(ruleset.battle_width, ruleset.battle_height, code);
    // the special layer carries feature data (trees, rocks, roads), not a terrain code.
    // Scattering an offset variant onto cells produced unmapped codes the cost table reads as
    // impassable, so the default field is the contested tile's terrain, uniform.
    Ok(field)
}

/// A unit's stack profile: living figures, hit points per figure, melee and defence points per
/// figure, and the wounds it carries in. A component the unit carries wins; otherwise the unit's
/// record profile (`typed`, T-047a) gives the value; otherwise one figure with one hit point, no
/// attack or defence. A stack always has at least one figure, so both sides of a battle start with
/// someone to act.
fn profile(unit: &Unit, typed: Option<&UnitProfile>) -> (u8, u8, u8, u8, u8) {
    let get = |key: &str, from_record: fn(&UnitProfile) -> u8, default: i64| match unit.c.get(key) {
        Some(Value::Int(n)) => u8::try_from((*n).max(0)).unwrap_or(u8::MAX),
        _ => typed.map_or_else(|| u8::try_from(default).unwrap_or(0), from_record),
    };
    (
        get(FIGURES_KEY, |p| p.figures, 1).max(1),
        get(HITS_KEY, |p| p.hits, 1),
        get(MELEE_KEY, |p| p.melee, 0),
        get(DEFENCE_KEY, |p| p.defence, 0),
        get(WOUNDS_KEY, |_| 0, 0),
    )
}

/// The hit points per figure of a unit in battle (T-812c): `hits`, raised by the owner's Charm of
/// Life (`global:charmOfLife=<pct>`) by that percentage, and by at least 1.
pub fn charmed_hits(s: &GameState, row: &Unit, hits: u8) -> u8 {
    let pct = row.owner.map_or(0, |o| {
        crate::enchant::world_sum_by(s, o, "global:charmOfLife")
    });
    if pct <= 0 {
        return hits;
    }
    let bonus = (i64::from(hits) * pct / 100).max(1);
    u8::try_from(i64::from(hits).saturating_add(bonus)).unwrap_or(u8::MAX)
}

/// A unit's figures, hit points, melee and defence points per figure and carried wounds, as a
/// battle would read them (T-107a: the unit window shows the same numbers).
pub fn unit_points(s: &GameState, unit: &Unit) -> (u8, u8, u8, u8, u8) {
    let ruleset = s.ruleset();
    let typed = match unit.c.get(ruleset.unit_type_key.as_str()) {
        Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
        _ => None,
    };
    profile(unit, typed)
}

/// Whether `unit` is still fighting in `battle`: it is on the field with at least one figure.
pub fn standing(battle: &Battle, unit: UnitId) -> bool {
    battle.combatants.get(&unit).is_some_and(|c| c.figures > 0)
}

/// The side that has won a battle: the only side still standing, or the defender when neither
/// side stands. `None` while both sides stand.
fn victor(battle: &Battle) -> Option<u8> {
    let stands = |side: usize| {
        battle.sides[side]
            .units
            .iter()
            .any(|u| standing(battle, *u))
    };
    match (stands(0), stands(1)) {
        (true, true) => None,
        (false, true) => Some(1),
        _ => Some(0),
    }
}

/// The winner of battle `id` as it stands: the side left standing, else the side the turn limit
/// rule names once the combat turn passes the ruleset's limit (CMB-28). `None` keeps it going.
fn decided(s: &GameState, id: &BattleId) -> Option<u8> {
    let b = s.battles.get(id)?;
    victor(b).or_else(|| {
        s.battle_rules()
            .turn_limit(TURN_LIMIT_RULE)
            .and_then(|rule| rule(b.turn, s.ruleset().combat_turn_limit))
    })
}

/// Whether a city is the site of a battle that has not ended. Its commands wait until
/// the battle is over, as an engaged unit's do (T-051). The site of a city battle is the city's
/// tile on its plane.
pub fn city_engaged(s: &GameState, city: &crate::state::City) -> bool {
    let city_plane = crate::cities::plane_of(s, city);
    s.battles
        .iter()
        .any(|(_, b)| b.site.plane == city_plane && b.site.x == city.x && b.site.y == city.y)
}

/// Whether `unit` is in a battle that has not ended (UNT-08, CMB-01).
pub fn engaged(s: &GameState, unit: UnitId) -> bool {
    s.battles
        .iter()
        .any(|(_, b)| b.sides.iter().any(|side| side.units.contains(&unit)))
}

/// Whether `wizard` is currently participating in any open battle.
pub fn wizard_engaged(s: &GameState, wizard: WizardId) -> bool {
    s.battles
        .iter()
        .any(|(_, b)| b.sides.iter().any(|side| side.wizard == Some(wizard)))
}

/// The units standing on `tile`, in ID order, on its plane.
pub fn units_at(s: &GameState, tile: TileRef) -> Vec<UnitId> {
    s.units
        .iter()
        .filter(|(_, u)| crate::units::tile_of(u) == tile)
        .map(|(id, _)| *id)
        .collect()
}

/// The units on `tile` that belong to a wizard other than `wizard`. Units with no owner are
/// neither friends nor enemies and are not returned (neutral units arrive with T-064).
pub fn enemies_at(s: &GameState, wizard: WizardId, tile: TileRef) -> Vec<UnitId> {
    units_at(s, tile)
        .into_iter()
        .filter(|id| {
            s.units
                .get(id)
                .and_then(|u| u.owner)
                .is_some_and(|owner| owner != wizard)
        })
        .collect()
}

/// The guardians on `tile`: units with no owner, in ID order (T-063a, design). For an
/// uncleared portal (e.g. a Planar Tower, WLD-19) whose guardians live on the paired plane,
/// also returns the guardians at the paired portal end.
pub fn guardians_at(s: &GameState, tile: TileRef) -> Vec<UnitId> {
    let direct: Vec<UnitId> = units_at(s, tile)
        .into_iter()
        .filter(|id| s.units.get(id).is_some_and(|u| u.owner.is_none()))
        .collect();
    if !direct.is_empty() {
        return direct;
    }
    let mut paired = Vec::new();
    for (_, site) in s.sites.iter() {
        if (site.plane, site.x, site.y) == (tile.plane, tile.x, tile.y)
            && !crate::portal::is_cleared(site)
        {
            if let Some(other) = site.portal_to {
                if other != tile {
                    for id in units_at(s, other) {
                        if s.units.get(&id).is_some_and(|u| u.owner.is_none())
                            && !paired.contains(&id)
                        {
                            paired.push(id);
                        }
                    }
                }
            }
        }
    }
    paired.sort();
    paired
}

/// The units on `tile` that are not enemies of `wizard`: friends, and units with no owner.
/// For an uncleared portal whose guardians live on the paired plane, also includes those paired
/// guardians when no owner-less unit stands directly on `tile`.
pub(crate) fn others_at(s: &GameState, wizard: WizardId, tile: TileRef) -> Vec<UnitId> {
    let mut result: Vec<UnitId> = units_at(s, tile)
        .into_iter()
        .filter(|id| {
            s.units
                .get(id)
                .and_then(|u| u.owner)
                .is_none_or(|owner| owner == wizard)
        })
        .collect();
    if !result
        .iter()
        .any(|id| s.units.get(id).is_some_and(|u| u.owner.is_none()))
    {
        for id in guardians_at(s, tile) {
            if !result.contains(&id) {
                result.push(id);
            }
        }
    }
    result
}

/// Hands the turn to the side at `active` and readies its units (design points reset). Each unit
/// gets its own movement allowance back (). A side with
/// no wizard is not skipped: the core's neutral AI acts for it (design, T-809a), whether it is a
/// neutral attacker or an encounter's guardians. Returns the side and combat turn to act.
fn pass_unseated(
    s: &GameState,
    sides: &[BattleSide; 2],
    active: u8,
    turn: u16,
    combatants: &mut BTreeMap<UnitId, Combatant>,
) -> (u8, u16) {
    for u in &sides[usize::from(active)].units {
        if let Some(c) = combatants.get_mut(u) {
            c.moves = battle_move_points(s, *u);
            c.done = false;
            c.waiting = false;
            c.struck = false;
        }
    }
    (active, turn)
}

/// Opens a battle between `defenders` on `site` and `attackers`, and seeds its combat stream.
/// The field is the contested tile's terrain over the ruleset's size, and each side deploys into
/// its slots. A defender side with no wizard is an encounter's guardians and
/// fights under the neutral combat AI (T-809a, was design's pass); so does a neutral attacker (`None`, design). Returns the events the attack raises: `battle.started` and the
/// `combat.start` hook.
pub fn start(
    tx: &mut Tx,
    site: TileRef,
    kind: BattleKind,
    defender: (Option<WizardId>, Vec<UnitId>),
    attacker: (Option<WizardId>, Vec<UnitId>),
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    // The path comes from state alone, so a replay takes the same one (CMB-02, T-093).
    let strategic = {
        let rules = tx.state().battle_rules();
        match (
            rules.path(PATH_RULE),
            rules.strategic(STRATEGIC_RULE),
            rules.end(COMBAT_END),
        ) {
            (Some(path), Some(_), Some(_)) => path(tx.state(), defender.0, attacker.0),
            _ => false,
        }
    };
    if strategic {
        return start_strategic(tx, site, kind, defender, attacker);
    }
    // CMB-14: an ocean battle fights only sailing, flying and swimming units — land cargo stays
    // aboard its ship and sinks with it (T-969).
    let (defender, attacker) = if crate::transport::is_water(tx.state(), site) {
        let deployable = |units: &[UnitId]| -> Vec<UnitId> {
            units
                .iter()
                .copied()
                .filter(|id| {
                    tx.state().units.get(id).is_some_and(|u| {
                        crate::transport::transported_by(u).is_none()
                            || crate::transport::naval_combatant(tx.state(), *id, u)
                    })
                })
                .collect()
        };
        (
            (defender.0, deployable(&defender.1)),
            (attacker.0, deployable(&attacker.1)),
        )
    } else {
        (defender, attacker)
    };
    let rule: FieldRule = tx
        .state()
        .battle_rules()
        .field(FIELD_RULE)
        .unwrap_or(default_field);
    let field = rule(tx, site, kind)?;
    let deploy: DeployRule = tx
        .state()
        .battle_rules()
        .deploy(DEPLOY_RULE)
        .unwrap_or(default_deploy);
    let (field, mut combatants) = {
        let s = tx.state();
        let ruleset = s.ruleset();
        let mut combatants = BTreeMap::new();
        for (side, units) in [(0u8, &defender.1), (1u8, &attacker.1)] {
            let mut facts = Vec::with_capacity(units.len());
            for unit in units {
                let row = s.units.get(unit).ok_or(Reject::UnknownUnit(unit.0))?;
                let typed = match row.c.get(&ruleset.unit_type_key) {
                    Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
                    _ => None,
                };
                let (_, _, melee, _, _) = profile(row, typed);
                facts.push(Deployee {
                    ranged: is_ranged(row, typed),
                    melee,
                });
            }
            let cells = deploy(&field, side, &facts).ok_or(Reject::TooManyForBattlefield)?;
            for (unit, at) in units.iter().zip(cells) {
                let row = s.units.get(unit).ok_or(Reject::UnknownUnit(unit.0))?;
                let typed = match row.c.get(&ruleset.unit_type_key) {
                    Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
                    _ => None,
                };
                let (figures, hits, melee, defence, wounds) = profile(row, typed);
                let hits = charmed_hits(s, row, hits);
                let (to_hit, to_block) = typed.map_or((0, 0), |p| (p.to_hit, p.to_defend));
                combatants.insert(
                    *unit,
                    Combatant {
                        at,
                        moves: battle_move_points(s, *unit),
                        waiting: false,
                        done: false,
                        figures,
                        wounds,
                        hits,
                        melee,
                        defence,
                        struck: false,
                        ammo: ammo(row, typed),
                        to_hit,
                        to_block,
                    },
                );
            }
        }
        (field, combatants)
    };
    let sides = [
        BattleSide {
            wizard: defender.0,
            units: defender.1,
            cast_turn: 0,
        },
        BattleSide {
            wizard: attacker.0,
            units: attacker.1,
            cast_turn: 0,
        },
    ];
    let (active, turn) = pass_unseated(tx.state(), &sides, 0, 1, &mut combatants);
    let id = tx.create_battle(Battle {
        site,
        kind,
        turn,
        active,
        sides,
        field,
        combatants,
    });
    let key = u64::from(id.0);
    let seed = mysteries_std::hash::stream_seed(tx.state().meta().seed, COMBAT_STREAM, key);
    tx.insert(
        StreamKey {
            name: COMBAT_STREAM.into(),
            key,
        },
        Rng::from_seed(seed),
    );
    let mut events = alloc::vec![
        (
            EventKind::BattleStarted {
                battle: id.0,
                x: site.x,
                y: site.y,
            },
            Visibility::Tile {
                plane: site.plane,
                x: site.x,
                y: site.y,
            },
        ),
        (
            EventKind::HookRaised {
                hook: COMBAT_START.into(),
            },
            Visibility::All,
        ),
    ];
    events.extend(neutral_turns(tx, id)?);
    Ok(events)
}

/// Opens and ends a battle that takes the strategic path (CMB-02, CMB-30, T-093): no battlefield is
/// built, the units stand in one cell of a one-cell field, the `combat.strategic` rule writes the
/// survivors and the battle ends through the same `combat.end` as a tactical one. The battle row
/// and its stream exist only inside this call, so no battle is ever visible to a seat. Raises the
/// `combat.start` hook but no `battle.started` event: no screen opens.
fn start_strategic(
    tx: &mut Tx,
    site: TileRef,
    kind: BattleKind,
    defender: (Option<WizardId>, Vec<UnitId>),
    attacker: (Option<WizardId>, Vec<UnitId>),
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut combatants = BTreeMap::new();
    {
        let s = tx.state();
        let ruleset = s.ruleset();
        for unit in defender.1.iter().chain(attacker.1.iter()) {
            let row = s.units.get(unit).ok_or(Reject::UnknownUnit(unit.0))?;
            let typed = match row.c.get(&ruleset.unit_type_key) {
                Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
                _ => None,
            };
            let (figures, hits, melee, defence, wounds) = profile(row, typed);
            let hits = charmed_hits(s, row, hits);
            let (to_hit, to_block) = typed.map_or((0, 0), |p| (p.to_hit, p.to_defend));
            combatants.insert(
                *unit,
                Combatant {
                    at: Cell { x: 0, y: 0 },
                    moves: 0,
                    waiting: false,
                    done: false,
                    figures,
                    wounds,
                    hits,
                    melee,
                    defence,
                    struck: false,
                    ammo: ammo(row, typed),
                    to_hit,
                    to_block,
                },
            );
        }
    }
    let sides = [
        BattleSide {
            wizard: defender.0,
            units: defender.1,
            cast_turn: 0,
        },
        BattleSide {
            wizard: attacker.0,
            units: attacker.1,
            cast_turn: 0,
        },
    ];
    let id = tx.create_battle(Battle {
        site,
        kind,
        turn: 1,
        active: 0,
        sides,
        field: Field::uniform(1, 1, 0),
        combatants,
    });
    let key = u64::from(id.0);
    let seed = mysteries_std::hash::stream_seed(tx.state().meta().seed, COMBAT_STREAM, key);
    tx.insert(
        StreamKey {
            name: COMBAT_STREAM.into(),
            key,
        },
        Rng::from_seed(seed),
    );
    let mut events = alloc::vec![(
        EventKind::HookRaised {
            hook: COMBAT_START.into(),
        },
        Visibility::All,
    )];
    events.extend(resolve_strategic(tx, id)?);
    Ok(events)
}

/// Runs the strategic rule on battle `id` and ends the battle with the winner it names.
fn resolve_strategic(tx: &mut Tx, id: BattleId) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let rule = tx
        .state()
        .battle_rules()
        .strategic(STRATEGIC_RULE)
        .ok_or(Reject::NoStrategicRule)?;
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(strategic_key(id), 1);
    crate::state::MetaWriter::new(tx, ()).set_accumulators(all);
    let winner = rule(tx, id)?;
    finish(tx, id, winner)
}

/// Chebyshev distance between two cells: the number of king moves between them.
fn gap(a: Cell, b: Cell) -> u16 {
    u16::from(mysteries_combat::distance(a, b))
}

/// Starts the combat turn of the side now to act (T-814b): the registered turn-start rule rolls
/// the status effects on its units, and a side left with no unit able to act passes at once.
/// Runs after a pass of the turn has been written; does nothing with no rule registered.
fn begin_turn(tx: &mut Tx, id: BattleId) -> Result<(), Reject> {
    let Some(rule) = tx.state().battle_rules().turn_start(TURN_START_RULE) else {
        return Ok(());
    };
    // a side left with every unit incapacitated (Black Sleep, Stasis, Web, Confusion)
    // passes on; the loop must run until a side can act or the turn limit ends the battle, so the
    // cap scales with the combat turn limit instead of a fixed four rounds.
    let cap = 8 + u32::from(tx.state().ruleset().combat_turn_limit) * 2;
    for _ in 0..cap {
        if !tx.state().battles.contains(&id) {
            return Ok(());
        }
        rule(tx, id)?;
        let (side, sides, turn, mut combatants, ready) = {
            let b = tx
                .state()
                .battles
                .get(&id)
                .ok_or(Reject::UnknownBattle(id.0))?;
            let active = usize::from(b.active);
            let ready = b.sides[active].wizard.is_none()
                || b.sides[active].units.iter().any(|u| {
                    b.combatants
                        .get(u)
                        .is_some_and(|c| c.figures > 0 && !c.done)
                });
            (
                b.active,
                b.sides.clone(),
                b.turn,
                b.combatants.clone(),
                ready,
            )
        };
        if ready || decided(tx.state(), &id).is_some() {
            return Ok(());
        }
        let (to, to_turn) = mysteries_combat::next_side(side, turn);
        let (active, turn) = pass_unseated(tx.state(), &sides, to, to_turn, &mut combatants);
        let mut writer = BattleWriter::new(tx, id);
        writer.set_combatants(combatants);
        writer.set_active(active);
        writer.set_turn(turn);
    }
    Ok(())
}

/// The neutral combat AI (design, T-299, T-809a). While the active side has no wizard (a neutral
/// attacker or an encounter's guardians; side 1 or 0), its standing units act once each in ID order: each walks toward its nearest
/// standing foe while it has points, strikes that foe if it is adjacent and has not struck, then
/// is done. The side then passes to the next seated side. The rule only reads the battle and
/// writes through `Tx`, so a replay gives the same result. Does nothing for any other side.
fn neutral_turns(tx: &mut Tx, id: BattleId) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut events = Vec::new();
    // Two unseated sides alternate here; the round cap keeps a stalemate from looping forever.
    for _ in 0..NEUTRAL_ROUND_CAP {
        let (more, mut round) = neutral_round(tx, id)?;
        events.append(&mut round);
        if !more {
            break;
        }
    }
    Ok(events)
}

/// Rounds of neutral play one call may run (only two unseated sides can need more than one).
const NEUTRAL_ROUND_CAP: u16 = 512;

/// One round of the neutral AI for the active unseated side. The flag is true when the battle goes
/// on with another unseated side to act.
fn neutral_round(
    tx: &mut Tx,
    id: BattleId,
) -> Result<(bool, Vec<(EventKind, Visibility)>), Reject> {
    let mut events = Vec::new();
    let (site, sides, active, turn) = match tx.state().battles.get(&id) {
        Some(b) if b.sides[usize::from(b.active)].wizard.is_none() => {
            (b.site, b.sides.clone(), b.active, b.turn)
        }
        _ => return Ok((false, events)),
    };
    let s_costs = tx.state().ruleset().move_costs.clone();
    let mut combatants = tx
        .state()
        .battles
        .get(&id)
        .map(|b| b.combatants.clone())
        .unwrap_or_default();
    let field = tx
        .state()
        .battles
        .get(&id)
        .map(|b| b.field.clone())
        .ok_or(Reject::UnknownBattle(id.0))?;
    let units: Vec<UnitId> = sides[usize::from(active)].units.clone();
    for unit in units {
        if !combatants
            .get(&unit)
            .is_some_and(|c| c.figures > 0 && !c.done)
        {
            continue;
        }
        let me = combatants[&unit];
        let act_check = tx.state().battle_rules().act_check(ACT_CHECK_RULE);
        let standing_foes: Vec<(UnitId, Combatant)> = sides[usize::from(1 - active)]
            .units
            .iter()
            .filter_map(|u| {
                combatants
                    .get(u)
                    .filter(|c| c.figures > 0)
                    .map(|c| (*u, *c))
            })
            .collect();
        if standing_foes.is_empty() {
            // No foe stands: the battle is over and `victor` will end it below.
            break;
        }
        let legal_melee_foes: Vec<(UnitId, Combatant)> = standing_foes
            .iter()
            .copied()
            .filter(|(u, _)| {
                act_check.is_none_or(|check| {
                    check(
                        tx.state(),
                        id,
                        unit,
                        &Act::Melee {
                            unit: unit.0,
                            target: u.0,
                        },
                    )
                    .is_ok()
                })
            })
            .collect();
        let legal_ranged_foes: Vec<(UnitId, Combatant)> = standing_foes
            .iter()
            .copied()
            .filter(|(u, _)| {
                act_check.is_none_or(|check| {
                    check(
                        tx.state(),
                        id,
                        unit,
                        &Act::Ranged {
                            unit: unit.0,
                            target: u.0,
                        },
                    )
                    .is_ok()
                })
            })
            .collect();
        let adjacent_melee = legal_melee_foes
            .iter()
            .any(|(_, c)| mysteries_combat::adjacent(me.at, c.at));

        let mut mine = me;
        let mut acted = false;
        let mut rules_ran = false;

        // Neutral guardians with ranged attacks fire when not engaged in legal melee (/ Round 6 #4).
        let ranged_shot = if !mine.struck
            && !adjacent_melee
            && tx.state().battle_rules().ranged(RANGED_RULE).is_some()
        {
            let row = tx.state().units.get(&unit);
            let ruleset = tx.state().ruleset();
            let typed = row.and_then(|r| match r.c.get(&ruleset.unit_type_key) {
                Some(Value::Text(id)) => ruleset.unit_profiles.get(id),
                _ => None,
            });
            let has_ranged = row.is_some_and(|r| ranged_strength(r, typed) > 0);
            let pool = row.and_then(mana_pool);
            let price = row.map_or(0, shot_mana);
            let can_pay = match pool {
                Some(mana) => mana >= price,
                None => mine.ammo > 0,
            };
            if has_ranged && can_pay {
                legal_ranged_foes
                    .iter()
                    .copied()
                    .min_by_key(|(u, c)| (gap(mine.at, c.at), *u))
                    .map(|(target, _)| (target, pool, price))
            } else {
                None
            }
        } else {
            None
        };

        if let Some((ranged_target, pool, price)) = ranged_shot {
            mine.struck = true;
            if pool.is_none() {
                mine.ammo = mine.ammo.saturating_sub(1);
            }
            mine.moves = mine.moves.saturating_sub(cost(
                tx.state(),
                ActionKind::Ranged,
                mine.moves,
                battle_move_points(tx.state(), unit),
            ));
            combatants.insert(unit, mine);
            BattleWriter::new(tx, id).set_combatants(combatants.clone());
            if let Some(mana) = pool {
                UnitWriter::new(tx, unit).set_component(MANA_KEY.into(), Value::Int(mana - price));
            }
            let rule = tx
                .state()
                .battle_rules()
                .ranged(RANGED_RULE)
                .ok_or(Reject::NoRangedRule)?;
            if rule(tx, id, unit, ranged_target).is_ok() {
                rules_ran = true;
                acted = true;
                combatants = tx
                    .state()
                    .battles
                    .get(&id)
                    .map(|b| b.combatants.clone())
                    .unwrap_or_default();
                if let Some(c) = combatants.get(&unit) {
                    mine = *c;
                }
            }
        } else if let Some((target, theirs)) = legal_melee_foes
            .iter()
            .copied()
            .min_by_key(|(u, c)| (gap(me.at, c.at), *u))
        {
            // Walk toward the nearest legal melee foe while the points last, one cell at a time.
            let mut walked: Vec<Cell> = Vec::new();
            for _ in 0..64 {
                if mysteries_combat::adjacent(mine.at, theirs.at) || mine.moves == 0 {
                    break;
                }
                let others: Vec<Cell> = combatants
                    .iter()
                    .filter(|(u, c)| **u != unit && c.figures > 0)
                    .map(|(_, c)| c.at)
                    .collect();
                let next = (-1i16..=1)
                    .flat_map(|dy| (-1i16..=1).map(move |dx| (dx, dy)))
                    .filter(|(dx, dy)| (*dx, *dy) != (0, 0))
                    .filter_map(|(dx, dy)| {
                        let x = u8::try_from(i16::from(mine.at.x) + dx).ok()?;
                        let y = u8::try_from(i16::from(mine.at.y) + dy).ok()?;
                        Some(Cell { x, y })
                    })
                    .filter(|c| field.contains(*c) && !others.contains(c))
                    .min_by_key(|c| (gap(*c, theirs.at), c.y, c.x))
                    .filter(|c| gap(*c, theirs.at) < gap(mine.at, theirs.at));
                let Some(to) = next else { break };
                // The ruleset's move check runs on the step (Flying Fortress and friends, );
                // a refused step ends the walk.
                if let Some(check) = tx.state().battle_rules().move_check(MOVE_CHECK_RULE) {
                    if check(tx.state(), id, unit, &[mine.at, to]).is_err() {
                        break;
                    }
                }
                let profile = movement_profile(tx.state(), unit);
                let Ok(spent) = mysteries_combat::walk(
                    &field,
                    active,
                    &s_costs,
                    &profile,
                    &[mine.at, to],
                    &others,
                    mine.moves,
                ) else {
                    break;
                };
                mine.at = to;
                mine.moves = mine.moves.saturating_sub(spent);
                walked.push(to);
                acted = true;
            }
            // The ruleset's moved rule runs on the walked path (Wall of Fire, T-3980, ). It
            // reads the battle with the unit on its new cell and may wound or kill it, so the rule's
            // writes are reloaded below.
            if !walked.is_empty() {
                if let Some(rule) = tx.state().battle_rules().moved(MOVED_RULE) {
                    combatants.insert(unit, mine);
                    BattleWriter::new(tx, id).set_combatants(combatants.clone());
                    rule(tx, id, unit, &walked)?;
                    rules_ran = true;
                    combatants = tx
                        .state()
                        .battles
                        .get(&id)
                        .map(|b| b.combatants.clone())
                        .unwrap_or_default();
                    if let Some(c) = combatants.get(&unit) {
                        mine = *c;
                    }
                }
            }
            // A unit the moved rule killed stands down: it neither strikes nor acts again.
            if rules_ran && !combatants.contains_key(&unit) {
                continue;
            }
            for _ in 0..2 {
                if mine.struck && !(has_haste(tx.state(), unit) && mine.moves > 0) {
                    break;
                }
                let strike_target = combatants
                    .iter()
                    .filter(|(u, c)| {
                        legal_melee_foes.iter().any(|(foe, _)| foe == *u)
                            && c.figures > 0
                            && mysteries_combat::adjacent(mine.at, c.at)
                    })
                    .min_by_key(|(u, _)| if **u == target { (0, u.0) } else { (1, u.0) })
                    .map(|(u, _)| *u);
                let Some(strike_target) = strike_target else {
                    break;
                };
                mine.struck = true;
                mine.moves = mine.moves.saturating_sub(cost(
                    tx.state(),
                    ActionKind::Melee,
                    mine.moves,
                    battle_move_points(tx.state(), unit),
                ));
                combatants.insert(unit, mine);
                BattleWriter::new(tx, id).set_combatants(combatants.clone());
                let rule = tx
                    .state()
                    .battle_rules()
                    .melee(MELEE_RULE)
                    .ok_or(Reject::NoStrikeRule)?;
                // Never let a guardian's illegal melee reject the player's Done command.
                if rule(tx, id, unit, strike_target).is_ok() {
                    rules_ran = true;
                    // Reload the combatants: the melee rule wrote the counter-attack damage, and a unit
                    // it killed is gone from the map — it stays dead ().
                    combatants = tx
                        .state()
                        .battles
                        .get(&id)
                        .map(|b| b.combatants.clone())
                        .unwrap_or_default();
                    let Some(c) = combatants.get(&unit) else {
                        break;
                    };
                    mine = *c;
                    acted = true;
                } else {
                    break;
                }
            }
        }
        if rules_ran {
            // Keep the rules' writes: mark the reloaded row done, or leave a killed unit dead.
            if let Some(c) = combatants.get_mut(&unit) {
                c.done = true;
            }
        } else {
            mine.done = true;
            combatants.insert(unit, mine);
        }
        if acted {
            events.push((
                EventKind::BattleActed {
                    battle: id.0,
                    unit: unit.0,
                },
                Visibility::Tile {
                    plane: site.plane,
                    x: site.x,
                    y: site.y,
                },
            ));
        }
    }
    BattleWriter::new(tx, id).set_combatants(combatants.clone());
    let finished = decided(tx.state(), &id);
    if let Some(winner) = finished {
        events.extend(finish(tx, id, winner)?);
        return Ok((false, events));
    }
    // The neutral side is done: pass to the next seated side, as an act's `done` does.
    let (to, to_turn) = mysteries_combat::next_side(active, turn);
    let (next_active, next_turn) = pass_unseated(tx.state(), &sides, to, to_turn, &mut combatants);
    let (old_active, old_turn) = (active, turn);
    let step = Step {
        combatants: combatants.clone(),
        active: next_active,
        turn: next_turn,
    };
    let accrued = city_round_damage(tx.state(), id, &step);
    let mut writer = BattleWriter::new(tx, id);
    writer.set_combatants(step.combatants);
    writer.set_active(step.active);
    writer.set_turn(step.turn);
    if let Some((city, damage)) = accrued {
        conquest::add_damage(tx, city, damage);
    }
    if let Some(winner) = decided(tx.state(), &id) {
        events.extend(finish(tx, id, winner)?);
        return Ok((false, events));
    }
    if old_active != next_active || old_turn != next_turn {
        begin_turn(tx, id)?;
        if let Some(winner) = decided(tx.state(), &id) {
            events.extend(finish(tx, id, winner)?);
            return Ok((false, events));
        }
    }
    let more = tx
        .state()
        .battles
        .get(&id)
        .is_some_and(|b| b.sides[usize::from(b.active)].wizard.is_none());
    Ok((more, events))
}

/// `BattleAct` (T-036, design): a move, wait or done for one unit of the side that acts.
pub struct ActCmd;

impl CommandHandler for ActCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        match cmd {
            Command::BattleAct { battle, act } => {
                if let Some(checked) = side_act(s, seat, BattleId(*battle), act) {
                    return checked;
                }
                next(s, seat, BattleId(*battle), act)?;
                if matches!(act, Act::Breach { .. })
                    && s.battle_rules().breach(BREACH_RULE).is_none()
                {
                    return Err(Reject::NoBreachRule);
                }
                if matches!(act, Act::Ranged { .. })
                    && s.battle_rules().ranged(RANGED_RULE).is_none()
                {
                    return Err(Reject::NoRangedRule);
                }
                if matches!(act, Act::Summon { .. })
                    && s.battle_rules().summon(SUMMON_RULE).is_none()
                {
                    return Err(Reject::NoSummonRule);
                }
                if matches!(act, Act::Flee { .. }) {
                    let rules = s.battle_rules();
                    if rules.retreat(RETREAT_RULE).is_none() {
                        return Err(Reject::NoRetreatRule);
                    }
                    if rules.end(COMBAT_END).is_none() {
                        return Err(Reject::NoEndRule);
                    }
                }
                if matches!(act, Act::Melee { .. }) {
                    // A melee may end the battle, so both of its rules must be registered.
                    let rules = s.battle_rules();
                    if rules.melee(MELEE_RULE).is_none() {
                        return Err(Reject::NoStrikeRule);
                    }
                    if rules.end(COMBAT_END).is_none() {
                        return Err(Reject::NoEndRule);
                    }
                }
                Ok(())
            }
            _ => unreachable!("dispatched by `handler`"),
        }
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::BattleAct { battle, act } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let id = BattleId(*battle);
        if let Some(checked) = side_act(tx.state(), seat, id, act) {
            checked?;
            return apply_side_act(tx, id, act);
        }
        let step = next(tx.state(), seat, id, act)?;
        if let Act::Flee { unit } = act {
            return flee(tx, id, *unit);
        }
        let (site, old_active, old_turn) = tx
            .state()
            .battles
            .get(&id)
            .map(|b| (b.site, b.active, b.turn))
            .ok_or(Reject::UnknownBattle(*battle))?;
        let fights = match act {
            Act::Melee { unit, target } => Some((*unit, *target)),
            _ => None,
        };
        let breaches = match act {
            Act::Breach { unit, target } => Some((*unit, *target)),
            _ => None,
        };
        let shots = match act {
            Act::Ranged { unit, target } => Some((*unit, *target)),
            _ => None,
        };
        let summons = match act {
            Act::Summon { unit } => Some(*unit),
            _ => None,
        };
        let walked = match act {
            Act::Move { unit, path } => Some((*unit, path.clone())),
            _ => None,
        };
        let mut accrued = city_round_damage(tx.state(), id, &step);
        let mut turn_switched = step.active != old_active || step.turn != old_turn;
        let mut writer = BattleWriter::new(tx, id);
        writer.set_combatants(step.combatants);
        writer.set_active(step.active);
        writer.set_turn(step.turn);
        if let Some((unit, target)) = fights {
            // The rule reads the battle as the act left it (struck flag set) and writes the damage.
            let rule = tx
                .state()
                .battle_rules()
                .melee(MELEE_RULE)
                .ok_or(Reject::NoStrikeRule)?;
            rule(tx, id, UnitId(unit), UnitId(target))?;
        }
        if let Some((unit, path)) = walked {
            // The rule reads the battle with the unit on its new cell (Wall of Fire, T-3980).
            if let Some(rule) = tx.state().battle_rules().moved(MOVED_RULE) {
                rule(tx, id, UnitId(unit), &path)?;
            }
        }
        if let Some((unit, cell)) = breaches {
            // The rule reads the battle with the struck flag set and clears the wall on a breach.
            let rule = tx
                .state()
                .battle_rules()
                .breach(BREACH_RULE)
                .ok_or(Reject::NoBreachRule)?;
            rule(tx, id, UnitId(unit), cell)?;
        }
        if let Some((unit, target)) = shots {
            // A magic shot is paid from the shooter's mana pool before the rule runs (T-655).
            let paid = tx
                .state()
                .units
                .get(&UnitId(unit))
                .and_then(|row| mana_pool(row).map(|mana| mana - shot_mana(row)));
            if let Some(left) = paid {
                UnitWriter::new(tx, UnitId(unit)).set_component(MANA_KEY.into(), Value::Int(left));
            }
            // The rule reads the battle with the shot spent and writes the damage.
            let rule = tx
                .state()
                .battle_rules()
                .ranged(RANGED_RULE)
                .ok_or(Reject::NoRangedRule)?;
            rule(tx, id, UnitId(unit), UnitId(target))?;
        }
        if let Some(unit) = summons {
            let rule = tx
                .state()
                .battle_rules()
                .summon(SUMMON_RULE)
                .ok_or(Reject::NoSummonRule)?;
            rule(tx, id, UnitId(unit))?;
        }
        if !turn_switched && pass_if_side_done(tx, id)? {
            turn_switched = true;
            if accrued.is_none() {
                accrued = city_round_damage_after_pass(tx.state(), id, old_turn);
            }
        }
        let mut events = alloc::vec![(
            EventKind::BattleActed {
                battle: *battle,
                unit: act.unit().unwrap_or_default(),
            },
            Visibility::Tile {
                plane: site.plane,
                x: site.x,
                y: site.y,
            },
        )];
        if let Some((city, damage)) = accrued {
            conquest::add_damage(tx, city, damage);
        }
        if let Some(winner) = decided(tx.state(), &id) {
            events.extend(finish(tx, id, winner)?);
        } else {
            if turn_switched {
                begin_turn(tx, id)?;
            }
            if let Some(winner) = decided(tx.state(), &id) {
                events.extend(finish(tx, id, winner)?);
            } else {
                events.extend(neutral_turns(tx, id)?);
            }
        }
        Ok(events)
    }
}

/// Checks the side-wide acts, `Auto` and `Quick`: the seat must lead the side. `None` for any other
/// act. Reads only.
fn side_act(s: &GameState, seat: SeatId, id: BattleId, act: &Act) -> Option<Result<(), Reject>> {
    let side = match act {
        Act::Auto { side } | Act::Quick { side } => *side,
        _ => return None,
    };
    Some((|| {
        let battle = s.battles.get(&id).ok_or(Reject::UnknownBattle(id.0))?;
        let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
        let led = battle
            .sides
            .get(usize::from(side))
            .is_some_and(|b| b.wizard == Some(wizard));
        if !led {
            return Err(Reject::NotYourTurn);
        }
        if matches!(act, Act::Quick { .. }) {
            // Quick combat is the defender's, before anything has happened (T-093a).
            let rules = s.battle_rules();
            if side != 0 {
                return Err(Reject::NotYourTurn);
            }
            if rules.strategic(STRATEGIC_RULE).is_none() {
                return Err(Reject::NoStrategicRule);
            }
            if rules.end(COMBAT_END).is_none() {
                return Err(Reject::NoEndRule);
            }
            if !quick_open(s, id) {
                return Err(Reject::BattleUnderway(id.0));
            }
        }
        Ok(())
    })())
}

/// Whether battle `id` has not started yet: it is the first combat turn, the defender is to act and
/// no unit has moved, waited, struck or finished. Quick combat is possible only then (T-093a).
pub fn quick_open(s: &GameState, id: BattleId) -> bool {
    let Some(battle) = s.battles.get(&id) else {
        return false;
    };
    battle.turn == 1
        && battle.active == 0
        && battle.combatants.iter().all(|(u, c)| {
            !c.done && !c.waiting && !c.struck && c.moves == battle_move_points(s, *u)
        })
}

/// Applies a checked `Auto` (toggles the side's combat AI control) or `Quick` (resolves the battle
/// by the strategic formula).
fn apply_side_act(
    tx: &mut Tx,
    id: BattleId,
    act: &Act,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let (site, first) = {
        let b = tx
            .state()
            .battles
            .get(&id)
            .ok_or(Reject::UnknownBattle(id.0))?;
        let side = match act {
            Act::Auto { side } | Act::Quick { side } => usize::from(*side),
            _ => 0,
        };
        (b.site, b.sides[side].units.first().map_or(0, |u| u.0))
    };
    let mut events = alloc::vec![(
        EventKind::BattleActed {
            battle: id.0,
            unit: first,
        },
        Visibility::Tile {
            plane: site.plane,
            x: site.x,
            y: site.y,
        },
    )];
    match act {
        Act::Auto { side } => {
            // On while absent or zero; the key is removed when the battle ends or it is toggled off.
            let key = auto_key(id, *side);
            let mut all = tx.state().meta().accumulators.clone();
            if all.remove(&key).is_none() {
                all.insert(key, 1);
            }
            crate::state::MetaWriter::new(tx, ()).set_accumulators(all);
        }
        Act::Quick { .. } => events.extend(resolve_strategic(tx, id)?),
        _ => {}
    }
    Ok(events)
}

/// A side flees (CMB-04, T-092b): the retreat rule decides who survives and where they stand, then
/// the battle ends with the other side as the winner.
fn flee(tx: &mut Tx, id: BattleId, unit: u32) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let (site, side) = {
        let b = tx
            .state()
            .battles
            .get(&id)
            .ok_or(Reject::UnknownBattle(id.0))?;
        (b.site, b.active)
    };
    let rule = tx
        .state()
        .battle_rules()
        .retreat(RETREAT_RULE)
        .ok_or(Reject::NoRetreatRule)?;
    let mut events = alloc::vec![(
        EventKind::BattleActed { battle: id.0, unit },
        Visibility::Tile {
            plane: site.plane,
            x: site.x,
            y: site.y,
        },
    )];
    rule(tx, id, side)?;
    events.extend(finish(tx, id, 1 - side)?);
    Ok(events)
}

/// Whether `unit` casts from its own hero/caster turn rather than as a proxy for the wizard.
fn is_own_caster(s: &GameState, unit: u32) -> bool {
    is_hero(s, unit)
        || s.units
            .get(&UnitId(unit))
            .is_some_and(|u| mana_pool(u).is_some())
}

/// The battle after a combat cast by `unit`: a hero or caster unit spends its strike and movement
/// (`ActionKind::Cast`); a wizard cast through a normal unit spends only the wizard's once-per-turn
/// cast (CMB-15), leaving the unit's strike and movement intact. Reads only.
fn cast_step(s: &GameState, seat: SeatId, id: BattleId, unit: u32) -> Result<Step, Reject> {
    let battle = s.battles.get(&id).ok_or(Reject::UnknownBattle(id.0))?;
    if is_own_caster(s, unit) {
        let (active, mut combatants, me) = acting_unit(s, seat, id, unit)?;
        if me.struck {
            return Err(Reject::AlreadyStruck(unit));
        }
        let mut mine = me;
        mine.struck = true;
        mine.moves = me.moves.saturating_sub(cost(
            s,
            ActionKind::Cast,
            me.moves,
            battle_move_points(s, UnitId(unit)),
        ));
        combatants.insert(UnitId(unit), mine);
        return Ok(settle(s, battle, active, combatants));
    }
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let active = usize::from(battle.active);
    if battle.sides[active].wizard != Some(wizard) {
        return Err(Reject::NotYourTurn);
    }
    let uid = UnitId(unit);
    if !battle.sides[active].units.contains(&uid) || !battle.combatants.contains_key(&uid) {
        return Err(Reject::NotYourUnit(unit));
    }
    // A wizard casts once per combat turn (CMB-15).
    if battle.sides[active].cast_turn == battle.turn {
        return Err(Reject::AlreadyCast(unit));
    }
    Ok(Step {
        combatants: battle.combatants.clone(),
        active: battle.active,
        turn: battle.turn,
    })
}

fn is_hero(s: &GameState, unit: u32) -> bool {
    s.units
        .get(&UnitId(unit))
        .is_some_and(|u| u.c.contains_key(HERO_MARK))
}

/// `BattleCast` (T-600, MAG-16): a unit casts a combat spell. The core spends the strike and the
/// movement; the cast rule pays the mana, runs `spell.beforeCast` and reports what happened.
pub struct CastCmd;

impl CommandHandler for CastCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        match cmd {
            Command::BattleCast {
                battle,
                unit,
                spell,
                ..
            } => {
                cast_step(s, seat, BattleId(*battle), *unit)?;
                if s.battle_rules().cast(CAST_RULE).is_none() {
                    return Err(Reject::NoCastRule);
                }
                if !s.ruleset().combat_spell_costs.contains_key(spell) {
                    return Err(Reject::NoCombatSpell(spell.clone()));
                }
                // The wizard casts only what its spellbook holds (MAG-13, T-814). A hero or a unit
                // with its own mana pool casts from its own pool or an item charge instead, which
                // the cast rule checks.
                let b = s
                    .battles
                    .get(&BattleId(*battle))
                    .ok_or(Reject::UnknownBattle(*battle))?;
                let own_caster = is_hero(s, *unit)
                    || s.units
                        .get(&UnitId(*unit))
                        .is_some_and(|u| mana_pool(u).is_some());
                let knows = b.sides[usize::from(b.active)]
                    .wizard
                    .and_then(|w| s.wizards.get(&w))
                    .is_some_and(|w| w.known.contains(spell));
                if !own_caster && !knows {
                    return Err(Reject::SpellNotKnown(spell.clone()));
                }
                Ok(())
            }
            _ => unreachable!("dispatched by `handler`"),
        }
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::BattleCast {
            battle,
            unit,
            spell,
            target,
            extra_mana,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let id = BattleId(*battle);
        let step = cast_step(tx.state(), seat, id, *unit)?;
        let site = tx
            .state()
            .battles
            .get(&id)
            .map(|b| b.site)
            .ok_or(Reject::UnknownBattle(*battle))?;
        // The caster's side records the turn it cast in (CMB-15), read before the battle moves on.
        let (mut sides, caster_side, old_active, turn) = {
            let b = tx
                .state()
                .battles
                .get(&id)
                .ok_or(Reject::UnknownBattle(*battle))?;
            (b.sides.clone(), usize::from(b.active), b.active, b.turn)
        };
        if !is_own_caster(tx.state(), *unit) {
            sides[caster_side].cast_turn = turn;
        }
        let mut accrued = city_round_damage(tx.state(), id, &step);
        let mut turn_switched = step.active != old_active || step.turn != turn;
        let mut writer = BattleWriter::new(tx, id);
        writer.set_combatants(step.combatants);
        writer.set_active(step.active);
        writer.set_turn(step.turn);
        writer.set_sides(sides);
        let rule = tx
            .state()
            .battle_rules()
            .cast(CAST_RULE)
            .ok_or(Reject::NoCastRule)?;
        let mut events = alloc::vec![(
            EventKind::BattleActed {
                battle: *battle,
                unit: *unit,
            },
            Visibility::Tile {
                plane: site.plane,
                x: site.x,
                y: site.y,
            },
        )];
        events.extend(rule(
            tx,
            id,
            UnitId(*unit),
            spell,
            target.map(UnitId),
            *extra_mana,
        )?);
        if !turn_switched && pass_if_side_done(tx, id)? {
            turn_switched = true;
            if accrued.is_none() {
                accrued = city_round_damage_after_pass(tx.state(), id, turn);
            }
        }
        if let Some((city, damage)) = accrued {
            conquest::add_damage(tx, city, damage);
        }
        if let Some(winner) = decided(tx.state(), &id) {
            events.extend(finish(tx, id, winner)?);
        } else {
            if turn_switched {
                begin_turn(tx, id)?;
            }
            if let Some(winner) = decided(tx.state(), &id) {
                events.extend(finish(tx, id, winner)?);
            } else {
                events.extend(neutral_turns(tx, id)?);
            }
        }
        Ok(events)
    }
}

/// Passes the battle turn to the next side if all units on the active side are dead or `done`
/// after a combat rule (melee counter-attack, Wall of Fire, combat spell) ran, provided the battle
/// has not already been decided.
fn pass_if_side_done(tx: &mut Tx, id: BattleId) -> Result<bool, Reject> {
    if decided(tx.state(), &id).is_some() {
        return Ok(false);
    }
    let pass = tx.state().battles.get(&id).and_then(|b| {
        let side_done = b.sides[usize::from(b.active)]
            .units
            .iter()
            .all(|u| b.combatants.get(u).is_none_or(|c| c.done || c.figures == 0));
        if !side_done {
            return None;
        }
        let (to, to_turn) = mysteries_combat::next_side(b.active, b.turn);
        let mut combatants = b.combatants.clone();
        let (next_active, next_turn) =
            pass_unseated(tx.state(), &b.sides, to, to_turn, &mut combatants);
        Some((combatants, next_active, next_turn))
    });
    let Some((combatants, next_active, next_turn)) = pass else {
        return Ok(false);
    };
    let mut writer = BattleWriter::new(tx, id);
    writer.set_combatants(combatants);
    writer.set_active(next_active);
    writer.set_turn(next_turn);
    Ok(true)
}

fn city_round_damage_after_pass(
    s: &GameState,
    id: BattleId,
    old_turn: u16,
) -> Option<(mysteries_std::ids::CityId, i64)> {
    let b = s.battles.get(&id)?;
    if !matches!(b.kind, BattleKind::City) || b.turn == old_turn {
        return None;
    }
    let city = conquest::city_at(s, b.site)?;
    let inside = b.sides[1]
        .units
        .iter()
        .filter_map(|u| b.combatants.get(u))
        .filter(|c| c.figures > 0 && conquest::in_city_area(c.at.x, c.at.y))
        .count();
    (inside > 0).then(|| (city, i64::try_from(inside).unwrap_or(i64::MAX)))
}

/// The damage a city battle's round adds to the city (standard, T-072a): one for each
/// living attacker inside the city area, counted when the combat turn moves on. `None` for a field
/// battle, a round that has not ended, or no city at the site.
fn city_round_damage(
    s: &GameState,
    id: BattleId,
    step: &Step,
) -> Option<(mysteries_std::ids::CityId, i64)> {
    let b = s.battles.get(&id)?;
    if !matches!(b.kind, BattleKind::City) || step.turn == b.turn {
        return None;
    }
    let city = conquest::city_at(s, b.site)?;
    let inside = b.sides[1]
        .units
        .iter()
        .filter_map(|u| step.combatants.get(u))
        .filter(|c| c.figures > 0 && conquest::in_city_area(c.at.x, c.at.y))
        .count();
    (inside > 0).then(|| (city, i64::try_from(inside).unwrap_or(i64::MAX)))
}

fn advance_survivors(tx: &mut Tx, survivors: &[UnitId], site: TileRef) {
    for &unit in survivors {
        place(&mut UnitWriter::new(tx, unit), site);
        // Carried land cargo did not fight in the ocean battle (CMB-14), so advance it with its ship.
        for passenger in crate::transport::passengers(tx.state(), unit) {
            place(&mut UnitWriter::new(tx, passenger), site);
        }
    }
}

/// The battle's end (CMB-03, design): raises `combat.end`, runs the end rule, which writes the
/// results back through `tx`, then removes the battle record and its combat stream. Rejected with
/// `NoEndRule` if no end rule is registered.
pub(crate) fn finish(
    tx: &mut Tx,
    id: BattleId,
    winner: u8,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let rule = tx
        .state()
        .battle_rules()
        .end(COMBAT_END)
        .ok_or(Reject::NoEndRule)?;
    let mut events = alloc::vec![(
        EventKind::HookRaised {
            hook: COMBAT_END.into(),
        },
        Visibility::All,
    )];
    events.extend(rule(tx, id, winner)?);
    // A city battle (CTY-18, standard): the city's damage costs citizens and buildings
    // whoever wins; a city the attacker wins is taken; the attacker's living stack moves in. The
    // battle still stands, so its sides and site are read here.
    let (is_city, site, attacker, survivors, fantastic) = {
        let b = tx
            .state()
            .battles
            .get(&id)
            .ok_or(Reject::UnknownBattle(id.0))?;
        let survivors: Vec<UnitId> = b.sides[1]
            .units
            .iter()
            .copied()
            .filter(|u| standing(b, *u))
            .collect();
        // The rampage test reads the first unit of the attacking side (standard).
        let fantastic = b.sides[1].units.first().is_some_and(|u| {
            tx.state()
                .units
                .get(u)
                .is_some_and(|row| row.c.contains_key(conquest::FANTASTIC_KEY))
        });
        (
            matches!(b.kind, BattleKind::City),
            b.site,
            b.sides[1].wizard,
            survivors,
            fantastic,
        )
    };
    // Remove the battle record, accumulators, and combat stream before `conquest::begin` /
    // `conquest::neutral_take` so any resulting `outcome::after_capture` -> `record_defeat` does
    // not see this battle as still open.
    let mut keys = tx.state().meta().accumulators.clone();
    let held = keys.len();
    keys.remove(&auto_key(id, 0));
    keys.remove(&auto_key(id, 1));
    keys.remove(&strategic_key(id));
    keys.remove(&cast_spent_key(id, 0));
    keys.remove(&cast_spent_key(id, 1));
    if keys.len() != held {
        crate::state::MetaWriter::new(tx, ()).set_accumulators(keys);
    }
    tx.remove::<Battle>(&id);
    tx.remove::<Rng>(&StreamKey {
        name: COMBAT_STREAM.into(),
        key: u64::from(id.0),
    });
    if is_city {
        if let Some(city) = conquest::city_at(tx.state(), site) {
            let city_owner = crate::cities::owner_of(tx.state(), city.0);
            let damage = conquest::take_damage(tx, city);
            let victor = match (winner, attacker) {
                (1, None) => conquest::Victor::Neutral { rampage: fantastic },
                (1, Some(_)) => conquest::Victor::Player,
                _ => conquest::Victor::Defender,
            };
            if conquest::battle_losses(tx, city, damage, victor)? {
                let victor_wizard = if winner == 1 { attacker } else { None };
                events.extend(conquest::after_battle_razed(
                    tx,
                    city,
                    city_owner,
                    victor_wizard,
                )?);
            }
        }
        if winner == 1 {
            match attacker {
                // A wizard's army takes the city (CTY-18).
                Some(attacker) => {
                    if let Some(city) = conquest::city_at(tx.state(), site) {
                        events.extend(conquest::begin(tx, city, attacker)?);
                    }
                }
                // A neutral raider stack wins: the city is handed to the neutral player (T-823,
                // design). A rampaging monster stack razed it in the losses above; a city that
                // still stands keeps its race and garrison under no owner.
                None => {
                    if let Some(city) = conquest::city_at(tx.state(), site) {
                        events.extend(conquest::neutral_take(tx, city)?);
                    }
                }
            }
            advance_survivors(tx, &survivors, site);
            if let Some(wizard) = attacker {
                crate::units::stamp_wizard(tx, wizard)?;
            }
        }
    } else if winner == 1 {
        // a field or encounter battle the attackers win advances its living stack onto
        // the site, as a city win does; before, they stranded on the square before the target.
        advance_survivors(tx, &survivors, site);
        if !survivors.is_empty() {
            crate::node::break_meld_at(tx, site, attacker);
        }
        if let Some(wizard) = attacker {
            crate::units::stamp_wizard(tx, wizard)?;
        }
    }
    Ok(events)
}

/// What a battle act leaves behind: the combatants, the side to act and the combat turn.
struct Step {
    combatants: BTreeMap<UnitId, Combatant>,
    active: u8,
    turn: u16,
}

/// Checks one battle act for `seat` against the battle as it stands. Reads only: a refused act
/// changes nothing. The command's own validation adds the battle rules' registration.
pub fn check_act(s: &GameState, seat: SeatId, id: BattleId, act: &Act) -> Result<(), Reject> {
    if let Some(checked) = side_act(s, seat, id, act) {
        return checked;
    }
    // The ruleset's act check runs first: a pure rule-level refusal (ground-vs-flyer melee, a
    // blocked ranged shot, a breach without the Wall Crusher ability) is rejected here too, so
    // `legal_acts` emits only acts the rules accept ().
    if let (Some(unit), Some(check)) = (act.unit(), s.battle_rules().act_check(ACT_CHECK_RULE)) {
        check(s, id, UnitId(unit), act)?;
    }
    next(s, seat, id, act).map(|_| ())
}

/// The battle acts `seat` may send to battle `id` now, in order: for each unit of the
/// side to act, in ID order, a move to each neighbouring cell on the field, a melee on each
/// adjacent foe, a breach on each adjacent wall, a ranged shot on each standing foe, then Wait,
/// Flee and Done. Every candidate goes through [`check_act`], so the list is exactly the acts the
/// core accepts. Empty when the seat cannot act in the battle now.
pub fn legal_acts(s: &GameState, seat: SeatId, id: BattleId) -> Vec<Act> {
    let Some(battle) = s.battles.get(&id) else {
        return Vec::new();
    };
    let active = usize::from(battle.active);
    let mut out = Vec::new();
    for unit in &battle.sides[active].units {
        let Some(me) = battle.combatants.get(unit) else {
            continue;
        };
        let mut candidates = Vec::new();
        for dy in -1i16..=1 {
            for dx in -1i16..=1 {
                let x = i16::from(me.at.x) + dx;
                let y = i16::from(me.at.y) + dy;
                let (Ok(x), Ok(y)) = (u8::try_from(x), u8::try_from(y)) else {
                    continue;
                };
                let to = Cell { x, y };
                if (dx, dy) != (0, 0) && battle.field.contains(to) {
                    candidates.push(Act::Move {
                        unit: unit.0,
                        path: alloc::vec![me.at, to],
                    });
                }
                if (dx, dy) != (0, 0) && battle.field.wall_at(to) {
                    candidates.push(Act::Breach {
                        unit: unit.0,
                        target: to,
                    });
                }
            }
        }
        for foe in &battle.sides[1 - active].units {
            if battle.combatants.contains_key(foe) {
                candidates.push(Act::Melee {
                    unit: unit.0,
                    target: foe.0,
                });
                candidates.push(Act::Ranged {
                    unit: unit.0,
                    target: foe.0,
                });
            }
        }
        candidates.push(Act::Summon { unit: unit.0 });
        candidates.push(Act::Wait { unit: unit.0 });
        candidates.push(Act::Flee { unit: unit.0 });
        candidates.push(Act::Done { unit: unit.0 });
        out.extend(
            candidates
                .into_iter()
                .filter(|act| check_act(s, seat, id, act).is_ok()),
        );
    }
    out
}

/// Who may act for `unit` in battle `id` for `seat`: the active side's index, a copy of the
/// combatants and the unit's combatant. Reads only.
fn acting_unit(
    s: &GameState,
    seat: SeatId,
    id: BattleId,
    unit: u32,
) -> Result<(usize, BTreeMap<UnitId, Combatant>, Combatant), Reject> {
    let battle = s.battles.get(&id).ok_or(Reject::UnknownBattle(id.0))?;
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let active = usize::from(battle.active);
    if battle.sides[active].wizard != Some(wizard) {
        return Err(Reject::NotYourTurn);
    }
    let uid = UnitId(unit);
    if !battle.sides[active].units.contains(&uid) {
        return Err(Reject::NotYourUnit(unit));
    }
    let combatants = battle.combatants.clone();
    let me = *combatants.get(&uid).ok_or(Reject::NotYourUnit(unit))?;
    if me.done {
        return Err(Reject::UnitDone(unit));
    }
    Ok((active, combatants, me))
}

/// Checks one battle act and works out the battle after it. Reads only.
fn next(s: &GameState, seat: SeatId, id: BattleId, act: &Act) -> Result<Step, Reject> {
    let battle = s.battles.get(&id).ok_or(Reject::UnknownBattle(id.0))?;
    let unit = act.unit().ok_or(Reject::NotYourTurn)?;
    let uid = UnitId(unit);
    let (active, mut combatants, me) = acting_unit(s, seat, id, unit)?;
    let mut mine = me;
    match act {
        Act::Melee { target, .. } => {
            let haste = has_haste(s, uid);
            if me.struck && !haste {
                return Err(Reject::AlreadyStruck(unit));
            }
            if me.struck && me.moves == 0 {
                return Err(Reject::NoMovePoints);
            }
            let them = UnitId(*target);
            let foe = battle.sides[1 - active].units.contains(&them);
            let Some(theirs) = combatants.get(&them).copied().filter(|_| foe) else {
                return Err(Reject::NotAnEnemy(*target));
            };
            if !mysteries_combat::adjacent(me.at, theirs.at) {
                return Err(Reject::NotAdjacent(*target));
            }
            mine.struck = true;
            mine.moves = me.moves.saturating_sub(cost(
                s,
                ActionKind::Melee,
                me.moves,
                battle_move_points(s, uid),
            ));
        }
        Act::Breach { target, .. } => {
            if me.struck {
                return Err(Reject::AlreadyStruck(unit));
            }
            if !battle.field.wall_at(*target) {
                return Err(Reject::NotAWall);
            }
            if !mysteries_combat::adjacent(me.at, *target) {
                return Err(Reject::OutOfRange);
            }
            mine.struck = true;
        }
        Act::Ranged { target, .. } => {
            if me.struck {
                return Err(Reject::AlreadyStruck(unit));
            }
            if me.moves == 0 {
                return Err(Reject::NoMovePoints);
            }
            let row = s.units.get(&uid).ok_or(Reject::UnknownUnit(unit))?;
            let pool = mana_pool(row);
            match pool {
                // A magic shooter fires while its pool pays for a shot; its shots are not counted.
                Some(mana) => {
                    let price = shot_mana(row);
                    if mana < price {
                        return Err(Reject::InsufficientMana { price, mana });
                    }
                }
                None if me.ammo == 0 => return Err(Reject::NoAmmo(unit)),
                None => {}
            }
            let them = UnitId(*target);
            let foe = battle.sides[1 - active].units.contains(&them);
            if !foe || !combatants.contains_key(&them) {
                return Err(Reject::NotAnEnemy(*target));
            }
            mine.struck = true;
            if pool.is_none() {
                mine.ammo -= 1;
            }
            mine.moves = me.moves.saturating_sub(cost(
                s,
                ActionKind::Ranged,
                me.moves,
                battle_move_points(s, uid),
            ));
        }
        Act::Summon { .. } => {
            if me.struck {
                return Err(Reject::AlreadyStruck(unit));
            }
            mine.struck = true;
            mine.moves = me.moves.saturating_sub(cost(
                s,
                ActionKind::Cast,
                me.moves,
                battle_move_points(s, uid),
            ));
        }
        Act::Flee { .. } | Act::Auto { .. } | Act::Quick { .. } => {}
        Act::Wait { .. } => {
            if me.waiting {
                return Err(Reject::AlreadyWaiting(unit));
            }
            mine.waiting = true;
        }
        Act::Done { .. } => {
            mine.done = true;
            mine.waiting = false;
        }
        Act::Move { path, .. } => {
            if path.first() != Some(&me.at) {
                return Err(Reject::NotOnPathStart(unit));
            }
            let others: Vec<Cell> = combatants
                .iter()
                .filter(|(other, _)| **other != uid)
                .map(|(_, c)| c.at)
                .collect();
            let profile = movement_profile(s, uid);
            let spent = mysteries_combat::walk(
                &battle.field,
                battle.active,
                &s.ruleset().move_costs,
                &profile,
                path,
                &others,
                me.moves,
            )
            .map_err(battle_reject)?;
            if let Some(check) = s.battle_rules().move_check(MOVE_CHECK_RULE) {
                check(s, id, uid, path)?;
            }
            mine.at = *path.last().ok_or(Reject::PathTooShort)?;
            mine.moves = mine.moves.saturating_sub(spent);
        }
    }
    // The ruleset's act check (): breach, melee and ranged legality lives in the
    // ruleset, so `check_act`, `legal_acts` and the auto-player all refuse the same acts.
    if let Some(check) = s.battle_rules().act_check(ACT_CHECK_RULE) {
        check(s, id, uid, act)?;
    }
    combatants.insert(uid, mine);
    Ok(settle(s, battle, active, combatants))
}

/// The battle after a unit's act: the side passes when all its units are done (a fallen unit
/// counts as done). Reads only.
fn settle(
    s: &GameState,
    battle: &Battle,
    active: usize,
    mut combatants: BTreeMap<UnitId, Combatant>,
) -> Step {
    // A fallen unit has left `combatants` and counts as done.
    let side_done = battle.sides[active]
        .units
        .iter()
        .all(|u| combatants.get(u).is_none_or(|c| c.done));
    let (mut next_active, mut turn) = (battle.active, battle.turn);
    if side_done {
        let (to, to_turn) = mysteries_combat::next_side(battle.active, battle.turn);
        (next_active, turn) = pass_unseated(s, &battle.sides, to, to_turn, &mut combatants);
    }
    Step {
        combatants,
        active: next_active,
        turn,
    }
}

fn battle_reject(e: ActError) -> Reject {
    match e {
        ActError::OutOfBounds => Reject::OutOfBounds,
        ActError::PathTooShort => Reject::PathTooShort,
        ActError::Broken(n) => Reject::PathBroken(n),
        ActError::Closed(n) => Reject::PathBlocked(n),
        ActError::Occupied(n) => Reject::BattleOccupied(n),
        ActError::NoPoints => Reject::NoMovePoints,
    }
}
