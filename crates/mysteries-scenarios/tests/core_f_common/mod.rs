//! Shared helpers of the T-126f Core acceptance sweeps: records and constants read from
//! `data/core-content` (never from hand-written values), so each AT runs on the real data.
#![allow(dead_code)]

use std::collections::BTreeMap;

use mysteries_modhost::content::{Record, Spell, Unit};
use mysteries_rules_core::spells::SpellCatalogue;
use mysteries_scenarios::core_wizards::core_frozen;

/// Every `ruleConstants` value of the Core content, merged.
pub fn constants() -> BTreeMap<String, i64> {
    static CACHE: std::sync::OnceLock<BTreeMap<String, i64>> = std::sync::OnceLock::new();
    CACHE.get_or_init(read_constants).clone()
}

fn read_constants() -> BTreeMap<String, i64> {
    let frozen = core_frozen();
    let mut out = BTreeMap::new();
    for entry in frozen.content().entries() {
        if let Record::RuleConstants(r) = &entry.record {
            out.extend(r.values.clone());
        }
    }
    out
}

pub fn constant(key: &str) -> i64 {
    *constants()
        .get(key)
        .unwrap_or_else(|| panic!("no Core constant {key}"))
}

/// The Core spell catalogue (every `spell` record, every `spellRanks` row).
pub fn catalogue() -> SpellCatalogue {
    mysteries_persist::setup::spell_catalogue(core_frozen().content())
        .expect("Core spells build")
}

pub fn spell(id: &str) -> Spell {
    let frozen = core_frozen();
    match &frozen
        .content()
        .get(id)
        .unwrap_or_else(|| panic!("no record {id}"))
        .record
    {
        Record::Spell(s) => s.clone(),
        other => panic!("{id} is not a spell: {other:?}"),
    }
}

pub fn unit(id: &str) -> Unit {
    let frozen = core_frozen();
    match &frozen
        .content()
        .get(id)
        .unwrap_or_else(|| panic!("no record {id}"))
        .record
    {
        Record::Unit(u) => u.clone(),
        other => panic!("{id} is not a unit: {other:?}"),
    }
}

/// A tactical-battle harness over `mysteries-core` with Core records: units take their figures, hit
/// points, melee, defence, abilities and resistance from `data/core-content` (T-126f).
pub mod battle {
    use std::collections::BTreeMap;

    use mysteries_combat::{Act, Cell};
    use mysteries_core::battle::{
        CityBattle, COMBAT_STREAM, DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY,
    };
    use mysteries_core::debug::DebugOp;
    use mysteries_core::ruleset::{CityKeys, FleeRules, Ruleset, UnitProfile};
    use mysteries_core::state::{City, Components, SeatController, OWNER};
    use mysteries_core::tx::transact;
    use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject};
    use mysteries_map::path::CostTable;
    use mysteries_map::{MapState, TileRef};
    use mysteries_modhost::content::Record;
    use mysteries_rules_core::setup::{BUILDINGS, FORTRESS, UNIT_TYPE};
    use mysteries_scenarios::core_wizards::core_frozen;
    use mysteries_std::hash::stream_seed;
    use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
    use mysteries_std::rng::Rng;
    use mysteries_std::value::Value;

    pub const PLAIN: u8 = 0;
    pub const HILLS: u8 = 2;
    pub const WALLS: &str = "core:building/city-walls";

    pub fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<Outcome, Reject> {
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(seat),
            turn: s.meta().turn,
            client_ref: None,
            cmd,
        };
        s.apply_envelope(&env)
    }

    pub fn t(x: u16, y: u16) -> TileRef {
        TileRef { plane: 0, x, y }
    }

    pub fn spawn(s: &mut GameState, seat: u32, x: u16, y: u16) -> u32 {
        let out = run(s, seat, Command::Spawn { x, y }).unwrap();
        match out.events[0].kind {
            EventKind::Spawned { unit, .. } => unit,
            ref other => panic!("not a spawn: {other:?}"),
        }
    }

    pub fn set(s: &mut GameState, unit: u32, key: &str, value: i64) {
        run(
            s,
            0,
            Command::Debug {
                op: DebugOp::SetUnitComponent {
                    unit,
                    key: key.into(),
                    value,
                },
            },
        )
        .unwrap();
    }

    pub fn profile(
        s: &mut GameState,
        unit: u32,
        figures: i64,
        hits: i64,
        melee: i64,
        defence: i64,
    ) {
        for (key, value) in [
            (FIGURES_KEY, figures),
            (HITS_KEY, hits),
            (MELEE_KEY, melee),
            (DEFENCE_KEY, defence),
        ] {
            set(s, unit, key, value);
        }
    }

    pub fn set_type(s: &mut GameState, unit: u32, record: &str) {
        run(
            s,
            0,
            Command::Debug {
                op: DebugOp::SetUnitType {
                    unit,
                    record: record.into(),
                },
            },
        )
        .unwrap();
    }

    pub fn set_terrain(s: &mut GameState, x: u16, y: u16, terrain: u8) {
        run(
            s,
            0,
            Command::Debug {
                op: DebugOp::SetTerrain {
                    x,
                    y,
                    terrain: u32::from(terrain),
                },
            },
        )
        .unwrap();
    }

    pub fn wizard_of(s: &GameState, seat: u32) -> WizardId {
        s.wizards
            .iter()
            .find(|(_, w)| w.seat == SeatId(seat))
            .map(|(id, _)| *id)
            .unwrap()
    }

    pub fn act(
        s: &mut GameState,
        seat: u32,
        battle: BattleId,
        act: Act,
    ) -> Result<Outcome, Reject> {
        run(
            s,
            seat,
            Command::BattleAct {
                battle: battle.0,
                act,
            },
        )
    }

    pub fn battle_of(out: &Outcome) -> BattleId {
        out.events
            .iter()
            .find_map(|e| match e.kind {
                EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
                _ => None,
            })
            .expect("an attack starts a battle")
    }

    /// The path that walks unit `a` to the cell just below defender `d`.
    pub fn step_in(s: &GameState, battle: BattleId, a: u32, d: u32) -> Vec<Cell> {
        let combatants = &s.battles.get(&battle).unwrap().combatants;
        let from = combatants[&UnitId(a)].at;
        let at = combatants[&UnitId(d)].at;
        let to = Cell {
            x: at.x,
            y: at.y + 1,
        };
        let mut path = vec![from];
        let mut here = from;
        while here.y != to.y {
            here.y = if here.y < to.y {
                here.y + 1
            } else {
                here.y - 1
            };
            path.push(here);
        }
        while here.x != to.x {
            here.x = if here.x < to.x {
                here.x + 1
            } else {
                here.x - 1
            };
            path.push(here);
        }
        path
    }

    pub fn route(from: Cell, to: Cell) -> Vec<Cell> {
        let mut out = vec![from];
        let mut at = from;
        while at.x != to.x {
            at.x = if at.x < to.x { at.x + 1 } else { at.x - 1 };
            out.push(at);
        }
        while at.y != to.y {
            at.y = if at.y < to.y { at.y + 1 } else { at.y - 1 };
            out.push(at);
        }
        out
    }

    pub fn cell_of(s: &GameState, battle: BattleId, unit: u32) -> Cell {
        s.battles.get(&battle).unwrap().combatants[&UnitId(unit)].at
    }

    pub fn replay(s: &GameState, battle: BattleId) -> Rng {
        Rng::from_seed(stream_seed(
            s.meta().seed,
            COMBAT_STREAM,
            u64::from(battle.0),
        ))
    }

    /// The Core city battle: the block, the bonuses and the breach chance are Core constants
    /// (`rules-combat.json`).
    pub fn city_battle() -> CityBattle {
        mysteries_rules_core::combat::city_battle_from_values(&super::constants(), WALLS.into())
            .expect("Core city battle constants")
    }

    /// Two seats with a wizard each, the core rules, the Core battle constants and every
    /// Core unit record's profile, abilities and ability values in the ruleset.
    pub fn game(seed: u64) -> GameState {
        game_with(seed, 2, &[])
    }

    /// `seats` seats with a wizard each; the seats in `ai` are AI controlled, the rest human.
    pub fn game_with(seed: u64, seats: u32, ai: &[u32]) -> GameState {
        let c = super::constants();
        let mut s = GameState::new_debug(seed, 60, 40);
        s.map = MapState::with_seats(s.map.planes.clone(), u8::try_from(seats).unwrap()).unwrap();
        let mut costs = CostTable::default();
        costs.set("walking", PLAIN, 2);
        costs.set("walking", HILLS, 4);
        *s.ruleset_mut() = Ruleset {
            move_costs: costs,
            max_stack: u8::try_from(c["unitsPerStack"]).unwrap_or(9),
            vision_radius: 2,
            move_points: 60,
            battle_width: 21,
            battle_height: 22,
            combat_base_chance: u8::try_from(c["toHitPctPerPoint"]).unwrap(),
            combat_min_chance: 10,
            city_keys: CityKeys {
                buildings: BUILDINGS.into(),
                ..Default::default()
            },
            unit_type_key: UNIT_TYPE.into(),
            combat_turn_limit: u16::try_from(c["battleMaxTurns"]).unwrap(),
            xp_per_kill: u32::try_from(c["battleXpPerKill"]).unwrap(),
            ..Default::default()
        };
        install_units(&mut s);
        mysteries_rules_core::install(&mut s);
        mysteries_rules_core::combat::install_city_battles(&mut s, city_battle());
        for seat in 0..seats {
            let controller = if ai.contains(&seat) {
                SeatController::AiProfile {
                    profile: "core".into(),
                }
            } else {
                SeatController::LocalHuman
            };
            run(
                &mut s,
                seat,
                Command::SetSeat {
                    seat: SeatId(seat),
                    controller,
                },
            )
            .unwrap();
            run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
        }
        s
    }

    /// The Core flee rules (CMB-04).
    pub fn flee_rules() -> FleeRules {
        let c = super::constants();
        FleeRules {
            normal_pct: u8::try_from(c["fleeUnitLossPct"]).unwrap(),
            hero_pct: u8::try_from(c["fleeHeroLossPct"]).unwrap(),
            protected_up_to: 1,
        }
    }

    /// Puts every Core unit record with a combat block into the ruleset as a profile.
    type UnitTables = (
        BTreeMap<String, UnitProfile>,
        BTreeMap<String, Vec<String>>,
        BTreeMap<String, BTreeMap<String, u32>>,
    );

    pub fn install_units(s: &mut GameState) {
        static CACHE: std::sync::OnceLock<UnitTables> = std::sync::OnceLock::new();
        let (profiles, abilities, values) = CACHE.get_or_init(unit_tables).clone();
        let r = s.ruleset_mut();
        r.unit_profiles = profiles;
        r.unit_abilities = abilities;
        r.unit_ability_values = values;
    }

    fn unit_tables() -> UnitTables {
        let frozen = core_frozen();
        let registry = mysteries_rules_core::abilities::core_registry();
        let mut profiles = BTreeMap::new();
        let mut abilities = BTreeMap::new();
        let mut values: BTreeMap<String, BTreeMap<String, u32>> = BTreeMap::new();
        for entry in frozen.content().entries() {
            let Record::Unit(u) = &entry.record else {
                continue;
            };
            let Some(combat) = &u.combat else { continue };
            profiles.insert(
                u.id.clone(),
                UnitProfile {
                    figures: combat.figures,
                    hits: combat.hits,
                    melee: combat.melee,
                    defence: combat.defence,
                    to_hit: u.to_hit,
                    to_defend: u.to_defend,
                    ranged: u.ranged.as_ref().map_or(0, |r| r.strength),
                    ammo: u.ranged.as_ref().map_or(0, |r| r.ammo),
                    ranged_magic: u
                        .ranged
                        .as_ref()
                        .is_some_and(|r| r.kind == mysteries_modhost::content::RangedKind::Magic),
                    resistance: u.resistance,
                },
            );
            // The engine's registry holds the abilities that act in a battle; a record's others
            // (construction, mountaineer, ...) have no battle effect and would void the list.
            let known: Vec<String> = u
                .abilities
                .iter()
                .filter(|a| registry.get(a).is_ok())
                .cloned()
                .collect();
            if !known.is_empty() {
                abilities.insert(u.id.clone(), known);
            }
            if !u.ability_values.is_empty() {
                values.insert(u.id.clone(), u.ability_values.clone());
            }
        }
        (profiles, abilities, values)
    }

    /// A city at (x, y) owned by `owner` with the listed buildings.
    pub fn city(s: &mut GameState, x: u16, y: u16, owner: i64, buildings: &[&str], fortress: bool) {
        transact(s, |tx| {
            let mut c = Components::new();
            let list = buildings.iter().map(|b| Value::Text((*b).into())).collect();
            c.insert(BUILDINGS.into(), Value::List(list));
            c.insert(OWNER.into(), Value::Int(owner));
            if fortress {
                c.insert(FORTRESS.into(), Value::Int(1));
            }
            Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
        })
        .unwrap();
    }

    /// Seat 1 defends a unit at (5, 5), seat 0 attacks it from (3, 5). `attacker` and `defender`
    /// are Core records (their profiles stay) with an optional override of
    /// (figures, hits, melee, defence). Returns the attacker, the defender and the battle.
    pub fn duel(
        s: &mut GameState,
        attacker: (&str, Option<(i64, i64, i64, i64)>),
        defender: (&str, Option<(i64, i64, i64, i64)>),
    ) -> (u32, u32, BattleId) {
        let a = spawn(s, 0, 3, 5);
        let d = spawn(s, 1, 5, 5);
        for (u, (record, over)) in [(a, attacker), (d, defender)] {
            set_type(s, u, record);
            if let Some((f, h, m, df)) = over {
                profile(s, u, f, h, m, df);
            }
        }
        let out = run(
            s,
            0,
            Command::UnitMove {
                units: vec![a],
                path: vec![t(3, 5), t(4, 5), t(5, 5)],
            },
        )
        .unwrap();
        (a, d, battle_of(&out))
    }

    /// Ends the defender's phase, then walks the attacker next to the defender.
    pub fn close_in(s: &mut GameState, battle: BattleId, d: u32, a: u32) {
        act(s, 1, battle, Act::Done { unit: d }).unwrap();
        let path = step_in(s, battle, a, d);
        act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
    }

    /// (figures, wounds) of both sides after the battle's strikes.
    pub fn figures_after(s: &GameState, battle: BattleId, a: u32, d: u32) -> (u8, u8) {
        let b = s.battles.get(&battle).unwrap();
        let figures = |u: u32| b.combatants.get(&UnitId(u)).map_or(0, |c| c.figures);
        (figures(a), figures(d))
    }
}
