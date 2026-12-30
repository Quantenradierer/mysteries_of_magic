//! Command handlers: one per `Command` kind (architecture §3). `validate` reads only; `apply`
//! writes only through `Tx`, after `validate` has passed. The toy rules live here.

use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::state::{
    CityWriter, GameState, MetaWriter, RuleProfile, Seat, SeatController, Unit, UnitWriter, Wizard,
    WizardWriter, OWNER,
};
use crate::tx::Tx;
use crate::{script, Command, EventKind, Reject, Visibility};

/// The stream the toy `Roll` draws from.
const CORE_STREAM: &str = "core";

pub trait CommandHandler {
    /// Read-only checks. Must not write.
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject>;
    /// Writes through `tx` and names the events (with their visibility) it produced.
    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject>;
}

/// The handler for each kind. The match is exhaustive, so a new command cannot ship without one.
pub fn handler(cmd: &Command) -> &'static dyn CommandHandler {
    match cmd {
        Command::Spawn { .. } => &Spawn,
        Command::Move { .. } => &Move,
        Command::UnitMove { .. } => &crate::units::UnitMoveCmd,
        Command::UnitOrder { .. } => &crate::units::UnitOrderCmd,
        Command::Resign => &crate::outcome::ResignCmd,
        Command::UnitDisband { .. } => &crate::units::UnitDisbandCmd,
        Command::BattleAct { .. } => &crate::battle::ActCmd,
        Command::BattleCast { .. } => &crate::battle::CastCmd,
        Command::Roll { .. } => &Roll,
        Command::EndTurn => &EndTurn,
        Command::SysPhase { .. } => &crate::phase::SysPhaseCmd,
        Command::SetSeat { .. } => &SetSeat,
        Command::CreateWizard { .. } => &CreateWizard,
        Command::SetCityOwner { .. } => &SetCityOwner,
        Command::CitySetBuild { .. } => &crate::cities::BuildCmd,
        Command::CitySetQueue { .. } => &crate::cities::QueueCmd,
        Command::CityCancelBuild { .. } => &crate::cities::CancelBuildCmd,
        Command::CitySwapBuild { .. } => &crate::cities::SwapBuildCmd,
        Command::CitySetFarmers { .. } => &crate::cities::FarmersCmd,
        Command::CityBuy { .. } => &crate::cities::BuyCmd,
        Command::CitySell { .. } => &crate::cities::SellCmd,
        Command::ItemCreate { .. } => &crate::forge::ItemCreateCmd,
        Command::ItemEquip { .. } => &crate::items::EquipCmd,
        Command::ItemUnequip { .. } => &crate::items::UnequipCmd,
        Command::ItemSwap { .. } => &crate::items::SwapCmd,
        Command::ItemBreak { .. } => &crate::items::BreakCmd,
        Command::Decide { .. } => &crate::decision::DecideCmd,
        Command::SetOption { .. } => &SetOption,
        Command::Debug { .. } => &crate::debug::DebugCmd,
        Command::SetStartingGold { .. } => &SetStartingGold,
        Command::SetStartingWizard { .. } => &SetStartingWizard,
        Command::SetStartingSpells { .. } => &SetStartingSpells,
        Command::GrantStartingSpells { .. } => &GrantStartingSpells,
        Command::SetStartingGrade { .. } => &SetStartingGrade,
        Command::Meld { .. } => &crate::node::MeldCmd,
        Command::UnitFoundCity { .. } => &crate::cities::FoundCmd,
        Command::WizardSetTax { .. } => &WizardSetTax,
        Command::MagicSetSplit { .. } => &crate::magic::SetSplitCmd,
        Command::MagicSetLock { .. } => &crate::magic::SetLockCmd,
        Command::AlchemyConvert { .. } => &crate::magic::AlchemyCmd,
        Command::ResearchPick { .. } => &crate::magic::ResearchPickCmd,
        Command::SpellCast { .. } => &crate::magic::SpellCastCmd,
        Command::SpellCancel { .. } => &crate::magic::SpellCancelCmd,
        Command::EnchCancel { .. } => &crate::enchant::EnchCancelCmd,
        Command::Dispel { .. } => &crate::dispel::DispelCmd,
        Command::Parley { .. } => &crate::diplomacy::ParleyCmd,
        Command::DiploPropose { .. } | Command::DiploProposeTerms { .. } => {
            &crate::diplomacy::ProposeCmd
        }
        Command::SetAiProfile { .. } => &SetAiProfile,
        Command::WizardSetAutoProduction { .. } => &SetAutoProduction,
        Command::CityRename { .. } => &crate::cities::RenameCmd,
        Command::Mod { .. } => &ModCmd,
        Command::SetStartingTraits { .. } => &SetStartingTraits,
    }
}

struct Spawn;
struct Move;
struct Roll;
struct EndTurn;
struct SetSeat;
struct CreateWizard;
struct SetCityOwner;
struct SetOption;
struct SetStartingGold;
struct SetStartingWizard;
struct SetStartingSpells;
struct GrantStartingSpells;
struct SetStartingGrade;
struct SetStartingTraits;
struct SetAiProfile;
struct WizardSetTax;
struct SetAutoProduction;
struct ModCmd;

/// Each handler is only reached through `handler`, which matches its own kind.
macro_rules! dispatched {
    ($cmd:expr, $pat:pat => $body:expr) => {
        match $cmd {
            $pat => $body,
            _ => unreachable!("dispatched by `handler`"),
        }
    };
}

impl CommandHandler for Spawn {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        if s.ruleset().forbid_toy_commands {
            return Err(Reject::Unsupported);
        }
        dispatched!(cmd, &Command::Spawn { x, y } => {
            let index = s
                .map
                .index(TileRef { plane: 0, x, y })
                .map_err(|_| Reject::OutOfBounds)?;
            // T-156: a typed spawn must be able to leave its tile, so a tile its profile
            // cannot enter is refused. An untyped spawn (no `spawn_type`) has no profile yet, and a
            // profile with no cost row in the ruleset has nothing to check against.
            let ruleset = s.ruleset();
            if ruleset.spawn_type.is_empty() {
                return Ok(());
            }
            let profile = crate::transport::profile_of_record(s, &ruleset.spawn_type);
            let costs = &ruleset.move_costs;
            if !costs.has_profile(profile) {
                return Ok(());
            }
            let terrain = s.map.get(mysteries_map::LayerKey::Terrain, index).ok_or(Reject::OutOfBounds)?;
            if costs.cost(profile, terrain as u8) == mysteries_map::path::IMPASSABLE {
                return Err(Reject::SpawnClosed);
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Spawn { x, y } => {
            let owner = wizard_of(tx.state(), seat);
            let mut c = crate::state::Components::default();
            {
                let ruleset = tx.state().ruleset();
                if !ruleset.spawn_type.is_empty() {
                    c.insert(ruleset.unit_type_key.clone(), Value::Text(ruleset.spawn_type.clone()));
                }
            }
            let moves_left = crate::units::record_move_points(tx.state(), &c);
            let id = tx.create_unit(Unit { x, y, c, owner, moves_left });
            // A unit that starts beside a sentry wakes it ().
            crate::units::wake_sentries(tx, &[TileRef { plane: 0, x, y }]);
            if let Some(wizard) = owner {
                crate::units::stamp_wizard(tx, wizard)?;
            }
            Ok(alloc::vec![(
                EventKind::Spawned { unit: id.0, x, y },
                Visibility::Tile { plane: 0, x, y },
            )])
        })
    }
}

/// The target tile of a move. The map applies the plane's wrap rules: east–west wraps,
/// north–south does not (WLD-02).
fn move_target(s: &GameState, unit: u32, dx: i8, dy: i8) -> Result<(u16, u16), Reject> {
    let u = s
        .units
        .get(&UnitId(unit))
        .ok_or(Reject::UnknownUnit(unit))?;
    if crate::battle::engaged(s, UnitId(unit)) {
        return Err(Reject::Engaged(unit));
    }
    let from = TileRef {
        plane: 0,
        x: u.x,
        y: u.y,
    };
    let to = s
        .map
        .step(from, i32::from(dx), i32::from(dy))
        .ok_or(Reject::OutOfBounds)?;
    // a legacy one-step move never stacks onto a unit its owner does not own — a foe
    // or a neutral creature on the target tile is refused, as `UnitMove` would never let it in.
    let owner = u.owner;
    if crate::battle::units_at(s, to)
        .iter()
        .any(|id| s.units.get(id).and_then(|row| row.owner) != owner)
    {
        return Err(Reject::EnemyOnPath(1));
    }
    Ok((to.x, to.y))
}

impl CommandHandler for Move {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        if s.ruleset().forbid_toy_commands {
            return Err(Reject::Unsupported);
        }
        dispatched!(cmd, &Command::Move { unit, dx, dy } => {
            move_target(s, unit, dx, dy).map(|_| ())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Move { unit, dx, dy } => {
            let (x, y) = move_target(tx.state(), unit, dx, dy)?;
            let mover = wizard_of(tx.state(), seat);
            // The unit was read by `move_target`, so both writes land; each records one `Set` op.
            let mut writer = UnitWriter::new(tx, UnitId(unit));
            writer.set_x(x);
            writer.set_y(y);
            // The mover's seat sees the unit from its new tile (T-046d, as `UnitMove` does).
            if let Some(wizard) = mover {
                crate::units::stamp_wizard(tx, wizard)?;
            }
            Ok(alloc::vec![(
                EventKind::Moved { unit, x, y },
                Visibility::Tile { plane: 0, x, y },
            )])
        })
    }
}

impl CommandHandler for Roll {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        if s.ruleset().forbid_toy_commands {
            return Err(Reject::Unsupported);
        }
        dispatched!(cmd, &Command::Roll { sides } => {
            if sides == 0 {
                return Err(Reject::InvalidDie);
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Roll { sides } => {
            let value = tx.draw_die(CORE_STREAM, 0, sides);
            Ok(alloc::vec![(EventKind::Rolled { sides, value }, Visibility::All)])
        })
    }
}

impl CommandHandler for EndTurn {
    fn validate(&self, _s: &GameState, _seat: SeatId, _cmd: &Command) -> Result<(), Reject> {
        // A hook that fails is found while applying; the rollback undoes what was written.
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        _cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let meta = tx.state().meta();
        let (hook, counter, next_turn) = (meta.hook.clone(), meta.counter, meta.turn + 1);
        let counter =
            script::run_end_turn(&hook, counter, i64::from(next_turn)).map_err(Reject::Script)?;
        let mut events = crate::encounter::close_all_expired(tx);
        let mut meta = MetaWriter::new(tx, ());
        meta.set_counter(counter);
        meta.set_turn(next_turn);
        events.push((EventKind::TurnStarted { turn: next_turn }, Visibility::All));
        // Script mods bound to `turn.end` run after the turn counter moved (T-120).
        let args = crate::mods::HookArgs {
            stats: alloc::vec![("turn".into(), i64::from(next_turn))],
            ..Default::default()
        };
        events.extend(crate::mods::raise(tx, "turn.end", &args)?);
        Ok(events)
    }
}

impl CommandHandler for ModCmd {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::Mod { module, name, .. } => {
            match s.mod_rules().host() {
                Some(host) if host.has_command(module, name) => Ok(()),
                _ => Err(Reject::UnknownModCommand {
                    module: module.clone(),
                    name: name.clone(),
                }),
            }
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::Mod { module, name, args } => {
            let host = tx.state().mod_rules().host().ok_or_else(|| Reject::UnknownModCommand {
                module: module.clone(),
                name: name.clone(),
            })?;
            host.run_command(tx, seat, module, name, args)
        })
    }
}

/// The setup window is turn 1. Nothing a setup command writes can change after it.
fn in_setup_window(s: &GameState) -> Result<(), Reject> {
    if s.meta().turn == 1 {
        Ok(())
    } else {
        Err(Reject::NotSetupWindow)
    }
}

/// The wizard of a seat, if one was created for it.
pub(crate) fn wizard_of(s: &GameState, seat: SeatId) -> Option<WizardId> {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id)
}

impl CommandHandler for SetSeat {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::SetSeat { seat, .. } => {
            in_setup_window(s)?;
            match wizard_of(s, seat) {
                Some(_) => Err(Reject::SeatHasWizard(seat.0)),
                None => Ok(()),
            }
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetSeat { seat, controller } => {
            tx.insert(*seat, Seat { controller: controller.clone() });
            Ok(alloc::vec![(EventKind::SeatSet { seat: seat.0 }, Visibility::All)])
        })
    }
}

impl CommandHandler for CreateWizard {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::CreateWizard { seat } => {
            in_setup_window(s)?;
            let row = s.seats.get(&seat).ok_or(Reject::UnknownSeat(seat.0))?;
            if row.controller == SeatController::Empty {
                return Err(Reject::SeatEmpty(seat.0));
            }
            if wizard_of(s, seat).is_some() {
                return Err(Reject::SeatHasWizard(seat.0));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::CreateWizard { seat } => {
            // `validate` found the seat, so the controller is read from the state it saw.
            let rule_profile = match tx.state().seats.get(&seat).map(|row| &row.controller) {
                Some(SeatController::AiProfile { .. }) => RuleProfile::Ai,
                _ => RuleProfile::Human,
            };
            let options = crate::options::wizard_defaults();
            let wizard = tx.create_wizard(Wizard {
                gold: 0,
                power: 0,
                mana: 0,
                research: 0,
                skill_points: 0,
                split: crate::magic::MagicSplit::default(),
                seat,
                rule_profile,
                options,
                fame: 0,
                books: 0,
                realm_books: Default::default(),
                learnable: Default::default(),
                known: Default::default(),
                researching: None,
                research_spent: 0,
                offered: Default::default(),
                personality: None,
                relations: Default::default(),
                casting: None,
                cast_spent: 0,
            });
            Ok(alloc::vec![(
                EventKind::WizardCreated { wizard: wizard.0, seat: seat.0 },
                Visibility::All,
            )])
        })
    }
}

/// Component keys and RNG stream used when promoting a capital's hero unit at setup,
/// matching `mysteries_rules_core::heroes::create_hero`.
const HERO_EXPERIENCE_KEY: &str = "core:component/experience";
const HERO_ABILITIES_KEY: &str = "core:component/abilities";
const HERO_ABILITY_STREAM: &str = "heroAbility";

/// Assigns an unowned capital starting unit to `wizard`, promoting hero records so they carry
/// `HERO_MARK`, zero experience, and their random abilities while respecting `max_heroes` and
/// per-wizard hero uniqueness.
fn assign_capital_unit(tx: &mut Tx, id: UnitId, wizard: WizardId) {
    let unit_type = tx.state().units.get(&id).and_then(|u| {
        match u.c.get(&tx.state().ruleset().unit_type_key) {
            Some(Value::Text(t)) => Some(t.clone()),
            _ => None,
        }
    });
    let is_hero_record = unit_type.as_ref().is_some_and(|t| {
        let r = tx.state().ruleset();
        r.hero_requirements.contains_key(t)
            || r.items
                .as_ref()
                .is_some_and(|i| i.hero_slots.contains_key(t))
    });
    let already_marked = tx
        .state()
        .units
        .get(&id)
        .is_some_and(|u| u.c.contains_key(crate::battle::HERO_MARK));

    if is_hero_record && !already_marked {
        let (max_heroes, held, duplicate, draw_info, record_fixed, has_xp, has_abilities) = {
            let s = tx.state();
            let r = s.ruleset();
            let max_heroes = usize::from(r.max_heroes);
            let mut held = 0usize;
            let mut duplicate = false;
            for (_, u) in s.units.iter() {
                if u.owner == Some(wizard) && u.c.contains_key(crate::battle::HERO_MARK) {
                    held += 1;
                    if unit_type.as_ref().is_some_and(
                        |t| matches!(u.c.get(&r.unit_type_key), Some(Value::Text(ut)) if ut == t),
                    ) {
                        duplicate = true;
                    }
                }
            }
            let draw_info = unit_type
                .as_ref()
                .and_then(|t| r.hero_random.get(t).cloned());
            let record_fixed = unit_type
                .as_ref()
                .and_then(|t| r.unit_abilities.get(t).cloned())
                .unwrap_or_default();
            let row = s.units.get(&id);
            let has_xp = row.is_some_and(|u| u.c.contains_key(HERO_EXPERIENCE_KEY));
            let has_abilities = row.is_some_and(|u| u.c.contains_key(HERO_ABILITIES_KEY));
            (
                max_heroes,
                held,
                duplicate,
                draw_info,
                record_fixed,
                has_xp,
                has_abilities,
            )
        };
        if duplicate || (max_heroes > 0 && held >= max_heroes) {
            tx.remove::<Unit>(&id);
            return;
        }
        let mut abilities = Vec::new();
        if !has_abilities {
            if let Some(draw) = draw_info {
                let mut candidates: Vec<alloc::string::String> = draw
                    .table
                    .into_iter()
                    .filter(|a| !record_fixed.contains(a))
                    .collect();
                for _ in 0..draw.picks {
                    if candidates.is_empty() {
                        break;
                    }
                    let sides = u32::try_from(candidates.len()).unwrap_or(u32::MAX);
                    let index = tx.draw_die(HERO_ABILITY_STREAM, u64::from(wizard.0), sides) - 1;
                    abilities.push(candidates.remove(index as usize));
                }
            }
        }
        let mut writer = UnitWriter::new(tx, id);
        writer.set_component(
            alloc::string::String::from(crate::battle::HERO_MARK),
            Value::Bool(true),
        );
        if !has_xp {
            writer.set_component(
                alloc::string::String::from(HERO_EXPERIENCE_KEY),
                Value::Int(0),
            );
        }
        if !has_abilities {
            writer.set_component(
                alloc::string::String::from(HERO_ABILITIES_KEY),
                Value::List(abilities.into_iter().map(Value::Text).collect()),
            );
        }
    }
    UnitWriter::new(tx, id).set_owner(Some(wizard));
}

impl CommandHandler for SetCityOwner {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::SetCityOwner { city, wizard } => {
            in_setup_window(s)?;
            if !s.cities.contains(&CityId(city)) {
                return Err(Reject::UnknownCity(city));
            }
            if !s.wizards.contains(&WizardId(wizard)) {
                return Err(Reject::UnknownWizard(wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::SetCityOwner { city, wizard } => {
            // `validate` found the city, so the write must land.
            let written = CityWriter::new(tx, CityId(city))
                .set_component(alloc::string::String::from(OWNER), Value::Int(i64::from(wizard)));
            debug_assert!(written);
            // The units standing in the city with no owner (a capital's starting units, SET-15)
            // go to the same wizard (T-841). Setup window only, so no unit is taken from another.
            let capital_key = tx.state().ruleset().city_keys.capital.clone();
            let is_capital = !capital_key.is_empty()
                && tx
                    .state()
                    .cities
                    .get(&CityId(city))
                    .is_some_and(|c| c.c.contains_key(capital_key.as_str()));
            if let (true, Some(tile)) = (is_capital, crate::cities::city_tile(tx.state(), city)) {
                let stand: alloc::vec::Vec<UnitId> = tx
                    .state()
                    .units
                    .iter()
                    .filter(|(_, u)| u.owner.is_none() && crate::units::tile_of(u) == tile)
                    .map(|(id, _)| *id)
                    .collect();
                for id in stand {
                    assign_capital_unit(tx, id, WizardId(wizard));
                }
            }
            // The owner's seat sees its capital and its units from now on (T-046d).
            crate::units::stamp_wizard(tx, WizardId(wizard))?;
            Ok(alloc::vec![(EventKind::CityOwnerSet { city, wizard }, Visibility::All)])
        })
    }
}

impl CommandHandler for SetStartingGold {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::SetStartingGold { wizard, gold } => {
            in_setup_window(s)?;
            if !s.wizards.contains(&WizardId(wizard)) {
                return Err(Reject::UnknownWizard(wizard));
            }
            if gold < 0 {
                return Err(Reject::NegativeGold(gold));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::SetStartingGold { wizard, gold } => {
            // `validate` found the wizard, so the write must land.
            let written = WizardWriter::new(tx, WizardId(wizard)).set_gold(gold);
            debug_assert!(written);
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for SetStartingWizard {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetStartingWizard { wizard, realm_books, skill_points, alchemy: _ } => {
            in_setup_window(s)?;
            let row = s.wizards.get(&WizardId(*wizard)).ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            if *skill_points < 0 {
                return Err(Reject::NegativeGold(*skill_points));
            }
            if let Some(n) = realm_books.values().find(|n| **n < 0) {
                return Err(Reject::NegativeGold(*n));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetStartingWizard { wizard, realm_books, skill_points, alchemy } => {
            // `validate` found the wizard, so the writes must land.
            let total: i64 = realm_books.values().sum();
            let mut w = WizardWriter::new(tx, WizardId(*wizard));
            let written = w.set_realm_books(realm_books.clone())
                && w.set_books(total)
                && w.set_skill_points(*skill_points);
            debug_assert!(written);
            // The Alchemy option is written only when held, so an absent option still means no wizard_trait.
            if *alchemy {
                let set = w.set_option(
                    alloc::string::String::from(crate::magic::ALCHEMY_WIZARD_TRAIT),
                    crate::options::OptionValue::Bool(true),
                );
                debug_assert!(set);
            }
            Ok(Vec::new())
        })
    }
}

/// The rule that draws a wizard's learnable pool, run by `SetStartingSpells`. The base ruleset
/// registers it with the spell catalogue (`mysteries_rules_core::research::install`); the core only
/// names it.
pub const SPELL_POOL_RULE: &str = "core:spellPool";

/// The rule run after every command, which pays an unguarded encounter site to the stack that
/// now stands on it (`mysteries_rules_core::encounter_sites::take_unguarded`).
pub const SITE_ENTRY_RULE: &str = "core:siteEntry";

impl CommandHandler for SetStartingSpells {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetStartingSpells { wizard, picks: _ } => {
            in_setup_window(s)?;
            let row = s.wizards.get(&WizardId(*wizard)).ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetStartingSpells { wizard, picks } => {
            let mut w = WizardWriter::new(tx, WizardId(*wizard));
            let written = w.set_known(picks.iter().cloned().collect());
            debug_assert!(written);
            // A game with no spell rules installed keeps the picks and draws no pool.
            if let Some(rule) = tx.state().phase_rules().get(SPELL_POOL_RULE) {
                (*rule)(tx)?;
            }
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for GrantStartingSpells {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::GrantStartingSpells { wizard, spells: _ } => {
            in_setup_window(s)?;
            let row = s.wizards.get(&WizardId(*wizard)).ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::GrantStartingSpells { wizard, spells } => {
            let wid = WizardId(*wizard);
            let Some(row) = tx.state().wizards.get(&wid) else {
                return Err(Reject::UnknownWizard(*wizard));
            };
            let mut known = row.known.clone();
            let mut learnable = row.learnable.clone();
            let mut offered = row.offered.clone();
            for sp in spells {
                known.insert(sp.clone());
                learnable.insert(sp.clone());
                offered.remove(sp);
            }
            let mut w = WizardWriter::new(tx, wid);
            w.set_known(known);
            w.set_learnable(learnable);
            w.set_offered(offered);
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for SetStartingGrade {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetStartingGrade { city, key: _, grade: _ } => {
            in_setup_window(s)?;
            let row = s.cities.get(&CityId(*city)).ok_or(Reject::UnknownCity(*city))?;
            let owner = match row.c.get(OWNER) {
                Some(Value::Int(n)) => u32::try_from(*n).map_err(|_| Reject::UnknownCity(*city))?,
                _ => return Err(Reject::UnknownCity(*city)),
            };
            let wizard = s.wizards.get(&WizardId(owner)).ok_or(Reject::UnknownWizard(owner))?;
            if wizard.seat != seat {
                return Err(Reject::NotYourWizard(owner));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetStartingGrade { city, key, grade } => {
            let (x, y) = match tx.state().cities.get(&CityId(*city)) {
                Some(row) => (row.x, row.y),
                None => return Err(Reject::UnknownCity(*city)),
            };
            let targets: Vec<UnitId> = tx
                .state()
                .units
                .iter()
                .filter(|(_, u)| u.x == x && u.y == y && !u.c.contains_key(key))
                .map(|(id, _)| *id)
                .collect();
            for unit in targets {
                let written = UnitWriter::new(tx, unit).set_component(key.clone(), Value::Int(*grade));
                debug_assert!(written);
            }
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for SetAiProfile {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetAiProfile { wizard, personality: _, objective: _ } => {
            in_setup_window(s)?;
            let row = s.wizards.get(&WizardId(*wizard)).ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            if row.rule_profile != crate::state::RuleProfile::Ai {
                return Err(Reject::NotAi(*wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetAiProfile { wizard, personality, objective } => {
            let mut w = WizardWriter::new(tx, WizardId(*wizard));
            let written = w.set_personality(personality.clone());
            debug_assert!(written);
            // The objective is a wizard option, so no row field changes. Absent: none.
            if let Some(index) = objective {
                let set = w.set_option(
                    alloc::string::String::from(crate::options::AI_OBJECTIVE),
                    crate::options::OptionValue::Int(i64::from(*index)),
                );
                debug_assert!(set);
            }
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for SetStartingTraits {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetStartingTraits { wizard, wizard_traits: _, banner: _ } => {
            in_setup_window(s)?;
            let row = s.wizards.get(&WizardId(*wizard)).ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetStartingTraits { wizard, wizard_traits, banner } => {
            let mut w = WizardWriter::new(tx, WizardId(*wizard));
            for wizard_trait in wizard_traits {
                let written = w.set_option(wizard_trait.clone(), crate::options::OptionValue::Bool(true));
                debug_assert!(written);
            }
            if let Some(index) = banner {
                let written = w.set_option(
                    alloc::string::String::from(crate::options::WIZARD_BANNER),
                    crate::options::OptionValue::Int(i64::from(*index)),
                );
                debug_assert!(written);
            }
            Ok(Vec::new())
        })
    }
}

impl CommandHandler for SetAutoProduction {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::WizardSetAutoProduction { wizard, on: _ } => {
            let row = s
                .wizards
                .get(&WizardId(wizard))
                .ok_or(Reject::UnknownWizard(wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(wizard));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::WizardSetAutoProduction { wizard, on } => {
            let value = crate::options::OptionValue::Bool(on);
            WizardWriter::new(tx, WizardId(wizard))
                .set_option(crate::options::AUTO_PRODUCTION.into(), value.clone());
            Ok(alloc::vec![(
                EventKind::OptionSet {
                    wizard,
                    option: crate::options::AUTO_PRODUCTION.into(),
                    value,
                },
                Visibility::All,
            )])
        })
    }
}

impl CommandHandler for SetOption {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetOption { wizard, option, value } => {
            let row = s
                .wizards
                .get(&WizardId(*wizard))
                .ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            let def = crate::options::find_wizard(option)
                .ok_or_else(|| Reject::UnknownOption(option.clone()))?;
            if !crate::options::same_kind(&def.default, value) {
                return Err(Reject::WrongOptionKind(option.clone()));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetOption { wizard, option, value } => {
            // `validate` found the wizard, so the write lands.
            WizardWriter::new(tx, WizardId(*wizard)).set_option(option.clone(), value.clone());
            Ok(alloc::vec![(
                EventKind::OptionSet {
                    wizard: *wizard,
                    option: option.clone(),
                    value: value.clone(),
                },
                Visibility::All,
            )])
        })
    }
}

impl CommandHandler for WizardSetTax {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::WizardSetTax { wizard, half_gold } => {
            let row = s
                .wizards
                .get(&WizardId(wizard))
                .ok_or(Reject::UnknownWizard(wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(wizard));
            }
            if !s.ruleset().tax_steps.contains(&half_gold) {
                return Err(Reject::UnknownTaxStep(half_gold));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::WizardSetTax { wizard, half_gold } => {
            // `validate` found the wizard, so the write lands.
            let value = crate::options::OptionValue::Int(half_gold);
            WizardWriter::new(tx, WizardId(wizard))
                .set_option(crate::options::TAX_RATE.into(), value.clone());
            Ok(alloc::vec![(
                EventKind::OptionSet {
                    wizard,
                    option: crate::options::TAX_RATE.into(),
                    value,
                },
                Visibility::All,
            )])
        })
    }
}
