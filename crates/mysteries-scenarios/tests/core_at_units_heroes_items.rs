//! T-126e2: unit, hero and item acceptance tests (AT-UNT-01..13, AT-HER-01..09, AT-ITM-01..06) run
//! against `data/core-content` with the ATs' own Core IDs and expected values (LP-01,
//! NFR-02). The mechanic-form tests stay in their crates.
//!
//! Gaps found while running against Core content, each with a follow-up ticket:
//! - `T-126e5` (done): the hero records carry the random-ability table, pick count and item-slot
//!   kinds. The per-point attribute cost for AT-ITM-02 stays an open spec question (the tab
//!   says it was not found), so the bonus adds 0 there.
//! - `T-126e6` (done): the battle and site ATs run through the harness in `core_at_battle_sites.rs`;
//!   the scenarios here still build their rule inputs by hand.

#![allow(clippy::field_reassign_with_default)]

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::battle::{FIGURES_KEY, WOUNDS_KEY};
use mysteries_core::ruleset::UnitProfile;
use mysteries_core::state::{
    City, Components, GameState, MetaWriter, RuleProfile, SeatController, Unit, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Reject};
use mysteries_map::MapState;
use mysteries_modhost::content::{Movement, Record, UnitClass};
use mysteries_rules::Rules;
use mysteries_rules_core::combat::{
    defence_ctx, define_combat_stats, melee_attack_ctx, HERO, SUMMONED, UNIT_DEFENCE, UNIT_MELEE,
};
use mysteries_rules_core::healing::{self, HealContent, HEALER_ID, HEAL_PHASE};
use mysteries_rules_core::heroes::{hire_hero, HeroDef, HeroPool, PoolEntry};
use mysteries_rules_core::offers::{
    eligible_heroes, hero_chance, hero_fee, hero_level, hero_level_key, install_offers_phase,
    mercenary_price, offer_hero, roll_mercenaries, HeroOffer, MercenaryUnit, OfferConstants,
    OfferContent, HERO_KIND, OFFERS,
};
use mysteries_rules_core::setup::{BUILDINGS, FORTRESS, UNIT_TYPE};
use mysteries_rules_core::summoning::{circle_city, relocate, summon, call_champion, CIRCLE};
use mysteries_rules_core::upkeep::{
    install_upkeep_phases, BuildingUpkeep, UnitUpkeep, UpkeepConstants, UpkeepContent, UPKEEP,
};
use mysteries_rules_core::weapons::{rules_from_values, MITHRIL};
use mysteries_rules_core::world_mapgen::PLANE_KEY;
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_std::fixed::Fx;
use mysteries_std::ids::{SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const LIFE: &str = "core:realm/life";

fn core_constants() -> BTreeMap<String, i64> {
    let frozen = core_frozen();
    let mut out = BTreeMap::new();
    for entry in frozen.content().entries() {
        if let Record::RuleConstants(r) = &entry.record {
            out.extend(r.values.clone());
        }
    }
    out
}

fn unit_record(id: &str) -> mysteries_modhost::content::Unit {
    let frozen = core_frozen();
    match &frozen
        .content()
        .get(id)
        .unwrap_or_else(|| panic!("{id}"))
        .record
    {
        Record::Unit(u) => u.clone(),
        other => panic!("{id} is not a unit: {other:?}"),
    }
}

fn hero_records() -> Vec<mysteries_modhost::content::Unit> {
    let frozen = core_frozen();
    frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if u.class == UnitClass::Hero => Some(u.clone()),
            _ => None,
        })
        .collect()
}

fn hero_level_xp() -> Vec<i64> {
    let frozen = core_frozen();
    let Record::ExperienceTable(t) = &frozen
        .content()
        .get("core:experienceTable/hero")
        .expect("hero experience table")
        .record
    else {
        panic!("not a table");
    };
    t.levels
        .iter()
        .map(|l| i64::from(l.xp.unwrap_or(0)))
        .collect()
}

fn hero_offer(u: &mysteries_modhost::content::Unit) -> HeroOffer {
    HeroOffer {
        id: u.id.clone(),
        cost: i64::from(u.cost),
        books: u
            .requires_books
            .iter()
            .map(|(realm, n)| (realm.clone(), i64::from(*n)))
            .collect(),
    }
}

/// The Core offer content: every land normal unit that is not a settler (UNT-14) and every
/// hero record that is offerable (HER-09).
fn offer_content(heroes_only: Option<&str>) -> OfferContent {
    let frozen = core_frozen();
    let mercenaries = frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u)
                if u.class == UnitClass::Normal
                    && u.cost > 0
                    && !u.founds_city
                    && u.movement == Movement::Walking =>
            {
                Some(MercenaryUnit {
                    id: u.id.clone(),
                    cost: i64::from(u.cost),
                    lunarias: false,
                })
            }
            _ => None,
        })
        .collect();
    let heroes = hero_records()
        .iter()
        .filter(|u| !u.no_offer)
        .filter(|u| heroes_only.is_none_or(|only| u.id == only))
        .map(hero_offer)
        .collect();
    OfferContent {
        constants: OfferConstants::from_values(&core_constants()).expect("Core offers"),
        mercenaries,
        heroes,
        hero_level_xp: hero_level_xp(),
    }
}

fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<mysteries_core::Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

/// Two wizards (seats 0 and 1), wizard 1 with a fortress and plenty of gold, the Core offers
/// phase installed.
fn offers_game(content: OfferContent) -> GameState {
    let mut s = GameState::new_debug(5, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    mysteries_rules_core::install(&mut s);
    install_offers_phase(&mut s, content);
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s.ruleset_mut().max_heroes = core_constants()["heroSlotsPerWizard"] as u8;
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WIZARD).set_gold(100_000);
        let mut c = Components::new();
        c.insert(FORTRESS.into(), Value::Bool(true));
        c.insert(OWNER.into(), Value::Int(1));
        tx.create_city(City { x: 10, y: 10, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn set_turn(s: &mut GameState, turn: u32) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn set_gold(s: &mut GameState, gold: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, WIZARD).set_gold(gold);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn run_offers(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: OFFERS.into(),
            rule: OFFERS.into(),
        },
    };
    s.apply_envelope(&env).expect("the offers phase runs");
}

fn hero_offers(s: &GameState) -> Vec<(String, i64)> {
    s.decisions
        .iter()
        .filter(|(_, d)| d.kind == HERO_KIND)
        .map(|(_, d)| {
            let record = match d.c.get("core:offer/record") {
                Some(Value::Text(t)) => t.clone(),
                other => panic!("{other:?}"),
            };
            let price = match d.c.get("core:offer/price") {
                Some(Value::Int(n)) => *n,
                other => panic!("{other:?}"),
            };
            (record, price)
        })
        .collect()
}

fn give_hero(s: &mut GameState, id: &str) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text(id.into()));
        c.insert(HERO.into(), Value::Bool(true));
        Ok::<_, Reject>(tx.create_unit(Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(WIZARD),
            moves_left: 2,
        }))
    })
    .unwrap();
}

/// Completes the cast of the designed item (ITM-03), as the casting phase does.
fn finish_forge(s: &mut GameState, wizard: WizardId) {
    mysteries_core::tx::transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_casting(None);
        mysteries_core::forge::complete(tx, wizard)
    })
    .unwrap();
}

#[test]
fn at_unt_12_and_13_core_mercenary_start_turn_level_and_price() {
    let content = offer_content(None);
    let constants = core_constants();
    assert_eq!(constants["mercenaryFirstTurn"], 30);

    // AT-UNT-12: none on turn 29; possible on turn 31 at Regular level with 1 unit.
    let mut s = offers_game(content.clone());
    let roll = |s: &mut GameState, turn: u32| {
        set_turn(s, turn);
        let c = content.clone();
        transact(s, |tx| Ok::<_, Reject>(roll_mercenaries(tx, &c, WIZARD, 0)))
            .unwrap()
            .0
    };
    for _ in 0..200 {
        assert!(roll(&mut s, 29).is_none(), "AT-UNT-12: none before turn 30");
    }
    let mut seen = Vec::new();
    for _ in 0..400 {
        seen.extend(roll(&mut s, 31));
    }
    assert!(!seen.is_empty(), "AT-UNT-12: turn 31 can offer");
    assert!(
        seen.iter()
            .any(|r| r.level == 1 && r.count == 1 && r.xp == constants["mercenaryLowXp"]),
        "AT-UNT-12: Regular level, 1 unit"
    );

    // AT-UNT-13: 2 Veteran units of cost 40 (Core Orc Halberdiers): 40 x 5 / 2 x 2 = 200,
    // 100 with Charismatic.
    let halberdiers = unit_record("core:unit/orcs-halberdiers");
    assert_eq!(halberdiers.cost, 40);
    let c = &content.constants;
    let plain = mercenary_price(c, i64::from(halberdiers.cost), 2, 2, false);
    assert_eq!((plain.full, plain.pay), (200, 200));
    let charismatic = mercenary_price(c, i64::from(halberdiers.cost), 2, 2, true);
    assert_eq!((charismatic.full, charismatic.pay), (200, 100));
}

#[test]
fn at_her_01_02_08_09_core_hero_offers_limits_fame_and_fees() {
    let all = hero_records();
    let dain = all.iter().find(|u| u.id == "core:unit/dain").unwrap();
    assert_eq!(dain.cost, 100);

    // AT-HER-01: about 3% of 1,000 turns offer a hero at fame 0 with 0 heroes.
    let mut s = offers_game(offer_content(Some("core:unit/dain")));
    let mut offers = 0;
    for turn in 1..=1000 {
        set_turn(&mut s, turn);
        let before = hero_offers(&s).len();
        run_offers(&mut s);
        offers += hero_offers(&s).len() - before;
    }
    assert!((14..=50).contains(&offers), "AT-HER-01: {offers} offers");
    assert!(hero_offers(&s)
        .iter()
        .all(|(id, price)| id == "core:unit/dain" && *price == 100));

    // AT-HER-02: with 6 heroes (Core heroSlotsPerWizard) no offer, with 5 one.
    let content = offer_content(None);
    let mut s = offers_game(content.clone());
    let offer = |s: &mut GameState| {
        let c = content.clone();
        transact(s, |tx| offer_hero(tx, &c, WIZARD))
            .unwrap()
            .0
            .len()
    };
    for _ in 0..5 {
        give_hero(&mut s, "core:unit/old-hero");
    }
    assert_eq!(offer(&mut s), 1, "AT-HER-02: five heroes leave a free slot");
    give_hero(&mut s, "core:unit/old-hero");
    s.decisions = Default::default();
    for _ in 0..300 {
        assert_eq!(offer(&mut s), 0, "AT-HER-02: six heroes leave none");
    }

    // AT-HER-08: fame 39 then 40; champions needing more fame excluded; Seraphina and Godfrey need a
    // Life book.
    let s = offers_game(content.clone());
    let ids = |s: &GameState, fame: i64| -> BTreeSet<String> {
        eligible_heroes(s, &content, WIZARD, fame)
            .iter()
            .map(|h| h.id.clone())
            .collect()
    };
    let at39 = ids(&s, 39);
    assert!(at39.contains("core:unit/dain"));
    assert!(at39.contains("core:unit/thorne"));
    assert!(at39.contains("core:unit/pip"));
    assert!(at39.contains("core:unit/jin"));
    for champion in ["shadowfang", "sir-gawain", "seraphina", "godfrey"] {
        assert!(
            !at39.contains(&format!("core:unit/{champion}")),
            "AT-HER-08: {champion} out at fame 39"
        );
    }
    // Real Core fame gates across non-champion cost tiers (HER-09, design).
    let at0 = ids(&s, 0);
    assert!(at0.contains("core:unit/dain"));
    assert!(!at0.contains("core:unit/thorne"));
    assert!(!at0.contains("core:unit/pip"));
    assert!(!at0.contains("core:unit/jin"));
    let at5 = ids(&s, 5);
    assert!(at5.contains("core:unit/thorne"));
    assert!(!at5.contains("core:unit/pip"));
    let at10 = ids(&s, 10);
    assert!(at10.contains("core:unit/pip"));
    assert!(!at10.contains("core:unit/jin"));
    let at20 = ids(&s, 20);
    assert!(at20.contains("core:unit/jin"));
    assert!(!at20.contains("core:unit/shadowfang"));
    let at40 = ids(&s, 40);
    assert!(at40.contains("core:unit/shadowfang") && at40.contains("core:unit/sir-gawain"));
    assert!(!at40.contains("core:unit/morte"), "needs a Death book");
    assert!(!at40.contains("core:unit/seraphina"), "no Life book");
    assert!(!at40.contains("core:unit/godfrey"), "no Life book");
    let mut with_life = offers_game(content.clone());
    transact(&mut with_life, |tx| {
        WizardWriter::new(tx, WIZARD).set_realm_books([(LIFE.to_string(), 1)].into());
        Ok::<(), Reject>(())
    })
    .unwrap();
    let at40 = ids(&with_life, 40);
    assert!(at40.contains("core:unit/seraphina") && at40.contains("core:unit/godfrey"));
    assert!(!ids(&with_life, 39).contains("core:unit/seraphina"));

    // AT-HER-09: a hero of cost 100 at level 2 with 140 gold: fee 100 + 2 x 100 / 4 = 150, the
    // offer is skipped and the hero gains a level for later.
    let c = &content.constants;
    assert_eq!(hero_fee(c, 100, 2, false).full, 150);
    let cost_of = |id: &str| all.iter().find(|u| u.id == id).unwrap().cost as i64;
    assert_eq!(
        hero_fee(c, cost_of("core:unit/thorne"), 2, false).full,
        225
    );
    assert_eq!(
        hero_fee(c, cost_of("core:unit/thorne"), 2, true).pay,
        112
    );
    assert_eq!(
        hero_fee(c, cost_of("core:unit/jin"), 2, false).full,
        450
    );
    assert_eq!(
        hero_fee(c, cost_of("core:unit/shadowfang"), 0, false).full,
        500
    );
    let mut s = offers_game(offer_content(Some("core:unit/dain")));
    let one = offer_content(Some("core:unit/dain"));
    transact(&mut s, |tx| {
        let mut all = tx.state().meta().accumulators.clone();
        all.insert(hero_level_key(WIZARD, "core:unit/dain"), 2);
        MetaWriter::new(tx, ()).set_accumulators(all);
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_gold(&mut s, 140);
    let before = transact(&mut s, |tx| offer_hero(tx, &one, WIZARD))
        .unwrap()
        .0;
    assert!(before.is_empty(), "AT-HER-09: fee 150 > gold 140, skipped");
    assert_eq!(
        hero_level(&s, WIZARD, "core:unit/dain"),
        3,
        "AT-HER-09: the hero gained a level"
    );
    // Offer chance at fame 0 is the Core 3 percent (HER-01).
    assert_eq!(hero_chance(c, 0, false, RuleProfile::Human, 0), 3);
}

#[test]
fn at_her_03_core_summon_hero_draws_from_the_first_24_types_at_no_cost() {
    let all = hero_records();
    assert_eq!(all.len(), 35, "AT-HER-04: 35 hero types");
    let first24: Vec<&mysteries_modhost::content::Unit> =
        all.iter().filter(|u| !u.no_offer).take(24).collect();
    let pool = HeroPool::new(
        first24
            .iter()
            .map(|u| PoolEntry {
                id: u.id.clone(),
                tags: vec!["summon".into()],
            })
            .collect(),
    );
    let defs: BTreeMap<String, HeroDef> = all
        .iter()
        .map(|u| {
            (
                u.id.clone(),
                HeroDef {
                    id: u.id.clone(),
                    fame: 0,
                    fixed: u.abilities.clone(),
                    random_table: Vec::new(),
                    random_picks: 0,
                },
            )
        })
        .collect();
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    // The core limits (`maxHeroes`, `maxStackSize`): a bare ruleset allows no hero at all.
    s.ruleset_mut().max_heroes = 6;
    s.ruleset_mut().max_stack = 9;
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(FORTRESS.into(), Value::Bool(true));
        tx.create_city(City { x: 2, y: 2, c });
        let mut w = WizardWriter::new(tx, WIZARD);
        w.set_mana(50);
        w.set_gold(500);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let (id, _) = transact(&mut s, |tx| call_champion(tx, WIZARD, &pool, &defs)).unwrap();
    let unit = s.units.get(&id).expect("the hero exists");
    let Some(Value::Text(kind)) = unit.c.get(UNIT_TYPE) else {
        panic!("a hero has a type");
    };
    assert!(
        first24.iter().any(|u| &u.id == kind),
        "AT-HER-03: {kind} is one of the first 24 types"
    );
    assert!(unit.c.contains_key(HERO));
    let w = s.wizards.get(&WIZARD).unwrap();
    assert_eq!((w.mana, w.gold), (50, 500), "AT-HER-03: no cost");

    // AT-HER-04: Gabriel only via Incarnation (noOffer, outside the summon pool).
    let gabriel = all.iter().find(|u| u.id == "core:unit/gabriel").unwrap();
    assert!(gabriel.no_offer);
    assert!(!first24.iter().any(|u| u.id == gabriel.id));

    // AT-HER-05: Shade carries Leadership and Legendary (the fixed abilities), hired through
    // the Core hire rule, plus exactly one random ability from the record's own table.
    let shade = all.iter().find(|u| u.id == "core:unit/shade").unwrap();
    let def = HeroDef {
        id: shade.id.clone(),
        fame: 0,
        fixed: shade.abilities.clone(),
        random_table: shade.random_table.clone(),
        random_picks: shade.random_picks,
    };
    assert_eq!(def.random_picks, 1, "Shade has 1 random pick");
    assert!(!def.random_table.is_empty());
    let (hired, _) = transact(&mut s, |tx| {
        hire_hero(
            tx,
            &def,
            WIZARD,
            mysteries_map::TileRef {
                plane: 0,
                x: 2,
                y: 2,
            },
            0,
            6,
        )
    })
    .expect("the hire is accepted");
    let held: Vec<String> = match s
        .units
        .get(&hired)
        .and_then(|u| u.c.get(mysteries_rules_core::experience::ABILITIES))
    {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    assert!(held.contains(&"core:ability/leadership".to_string()));
    assert!(held.contains(&"core:ability/legendary".to_string()));
    let random: Vec<&String> = held
        .iter()
        .filter(|a| def.random_table.contains(*a))
        .collect();
    assert_eq!(
        random.len(),
        1,
        "AT-HER-05: exactly one random ability, from the table"
    );
    assert_eq!(held.len(), shade.abilities.len() + 1);
}

/// The unit stack of a damaged unit: `total` hits out of `figures * hits`.
fn damaged_unit(kind: &str, figures: i64, hits_each: i64, total: i64) -> Unit {
    let alive = (total + hits_each - 1) / hits_each;
    let wounds = alive * hits_each - total;
    let _ = figures;
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(kind.into()));
    c.insert(FIGURES_KEY.into(), Value::Int(alive));
    c.insert(WOUNDS_KEY.into(), Value::Int(wounds));
    Unit {
        x: 1,
        y: 1,
        c,
        owner: Some(WIZARD),
        moves_left: 2,
    }
}

fn unit_hits(s: &GameState, id: UnitId, hits_each: i64) -> i64 {
    let unit = s.units.get(&id).unwrap();
    let get = |k: &str| match unit.c.get(k) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    };
    get(FIGURES_KEY) * hits_each - get(WOUNDS_KEY)
}

#[test]
fn at_unt_05_core_healing_in_field_city_guild_and_with_healer() {
    // A Core unit with 60 hits: Beastborn... Great Druid-sized figures are not needed; use the
    // Core Dwarves Ironfists record shape, 15 figures of 4 hits, on a ruleset profile.
    const KIND: &str = "core:unit/test-sixty-hits";
    let guild = "core:building/beastkeepers-guild";
    let values = core_constants();
    let content = |with_guild: bool| {
        HealContent::new(&values, with_guild.then(|| guild.to_string())).expect("Core heal")
    };
    let state = |with_guild: bool, healer: bool| {
        let mut s = GameState::new(1, 60, 40);
        mysteries_rules_core::install(&mut s);
        mysteries_rules_core::install_heal_phase(&mut s, content(with_guild));
        let ruleset = s.ruleset_mut();
        ruleset.unit_type_key = UNIT_TYPE.to_string();
        ruleset.unit_profiles.insert(
            KIND.to_string(),
            UnitProfile {
                figures: 15,
                hits: 4,
                ..Default::default()
            },
        );
        ruleset.unit_abilities.insert(
            KIND.to_string(),
            if healer {
                vec![HEALER_ID.to_string()]
            } else {
                Vec::new()
            },
        );
        s
    };
    let heal = |s: &mut GameState, with_guild: bool| {
        assert!(s.phase_rules().get(HEAL_PHASE).is_some());
        transact(s, |tx| healing::heal_phase(tx, &content(with_guild))).unwrap();
    };
    let city = |s: &mut GameState, buildings: &[&str]| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(
            BUILDINGS.into(),
            Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
        );
        transact(s, |tx| {
            tx.create_city(City { x: 1, y: 1, c });
            Ok::<_, Reject>(())
        })
        .unwrap();
    };
    let add = |s: &mut GameState| {
        transact(s, |tx| {
            Ok::<_, Reject>(tx.create_unit(damaged_unit(KIND, 15, 4, 30)))
        })
        .unwrap()
        .0
    };

    let mut s = state(false, false);
    let id = add(&mut s);
    heal(&mut s, false);
    assert_eq!(unit_hits(&s, id, 4), 33, "AT-UNT-05: field 5% of 60");

    let mut s = state(false, false);
    city(&mut s, &[]);
    let id = add(&mut s);
    heal(&mut s, false);
    assert_eq!(unit_hits(&s, id, 4), 36, "AT-UNT-05: city 10% of 60");

    let mut s = state(true, false);
    city(&mut s, &[guild]);
    let id = add(&mut s);
    heal(&mut s, true);
    assert_eq!(unit_hits(&s, id, 4), 40, "AT-UNT-05: Beastkeepers' Guild 1/6");

    let mut s = state(false, true);
    let id = add(&mut s);
    heal(&mut s, false);
    assert_eq!(unit_hits(&s, id, 4), 45, "AT-UNT-05: Healer +20%");
}

#[test]
fn t953_damaged_solarius_spearmen_in_city_regains_all_figures() {
    let spearmen = unit_record("core:unit/human-spearmen");
    let combat = spearmen.combat.as_ref().expect("spearmen combat stats");
    let figures = i64::from(combat.figures);
    let hits_each = i64::from(combat.hits);
    assert_eq!(
        figures * hits_each,
        8,
        "Human Spearmen have 8 total hits"
    );

    let values = core_constants();
    let content = HealContent::new(&values, None).expect("Core heal");
    let mut s = GameState::new(42, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_heal_phase(&mut s, HealContent::new(&values, None).unwrap());
    let ruleset = s.ruleset_mut();
    ruleset.unit_type_key = UNIT_TYPE.to_string();
    ruleset.unit_profiles.insert(
        spearmen.id.clone(),
        UnitProfile {
            figures: combat.figures,
            hits: combat.hits,
            ..Default::default()
        },
    );

    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(WIZARD.0)));
        tx.create_city(City { x: 1, y: 1, c });
        Ok::<_, Reject>(())
    })
    .unwrap();

    let unit = damaged_unit(&spearmen.id, figures, hits_each, 4);
    let id = transact(&mut s, |tx| Ok::<_, Reject>(tx.create_unit(unit)))
        .unwrap()
        .0;
    assert_eq!(unit_hits(&s, id, hits_each), 4);

    for _ in 0..30 {
        transact(&mut s, |tx| healing::heal_phase(tx, &content)).unwrap();
        if unit_hits(&s, id, hits_each) == 8 {
            break;
        }
    }
    assert_eq!(
        unit_hits(&s, id, hits_each),
        8,
        "8-hit Spearmen in a city should regain all 8 figures within 30 turns"
    );
}

#[test]
fn at_unt_03_core_swordsmen_on_mithril_show_the_mithril_bonus() {
    let swordsmen = unit_record("core:unit/human-swordsmen");
    let combat = swordsmen.combat.as_ref().expect("combat profile");
    let weapons = rules_from_values(&core_constants()).expect("Core weapon constants");
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).unwrap();
    let melee = rules.explain(
        UNIT_MELEE,
        &melee_attack_ctx(combat.melee, Some(&weapons), MITHRIL),
    );
    // Mithril: Core weaponGradeAttack2 = +1 attack, weaponGradeDefence2 = +1 defence.
    assert_eq!(melee.value, Fx::from_int(i64::from(combat.melee) + 1).0);
    let defence = rules.explain(
        UNIT_DEFENCE,
        &defence_ctx(combat.defence, Some(&weapons), MITHRIL),
    );
    assert_eq!(defence.value, Fx::from_int(i64::from(combat.defence) + 1).0);
    fn has(e: &mysteries_rules::Explanation, label: &str) -> bool {
        e.steps.iter().any(|s| s.label.0 == label) || e.parts.iter().any(|p| has(p, label))
    }
    assert!(has(&melee, "core:weapon-grade.mithril"));
    assert!(has(&defence, "core:weapon-grade.mithril"));
}

#[test]
fn at_unt_10_and_11_core_hell_hounds_appear_in_the_circle_city_and_cost_mana() {
    let hounds = unit_record("core:unit/hell-hounds");
    assert_eq!(hounds.upkeep_mana, 1, "AT-UNT-11: mana upkeep 1");
    assert!(
        hounds.upkeep_gold.is_none() && hounds.upkeep_food == 0,
        "no gold or food"
    );
    assert_eq!(hounds.class, UnitClass::Summon);

    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let ((_a, b), _) = transact(&mut s, |tx| {
        let city = |tx: &mut mysteries_core::Tx, x: u16, y: u16, circle: bool, fortress: bool| {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(1));
            if circle {
                c.insert(CIRCLE.into(), Value::Bool(true));
            }
            if fortress {
                c.insert(FORTRESS.into(), Value::Bool(true));
            }
            tx.create_city(City { x, y, c })
        };
        let a = city(tx, 2, 2, true, true);
        let b = city(tx, 9, 4, false, false);
        WizardWriter::new(tx, WIZARD).set_gold(1000);
        Ok::<_, Reject>((a, b))
    })
    .unwrap();
    transact(&mut s, |tx| {
        relocate(tx, WIZARD, mysteries_std::ids::CityId(b))?;
        summon(tx, WIZARD, "core:unit/hell-hounds").map(|_| ())
    })
    .unwrap();
    assert_eq!(circle_city(&s, WIZARD), Some(mysteries_std::ids::CityId(b)));
    let (_, unit) = s.units.iter().next().expect("the hounds");
    assert_eq!(
        (unit.x, unit.y),
        (9, 4),
        "AT-UNT-10: hounds appear in city B"
    );
    assert_eq!(unit.c.get(PLANE_KEY), Some(&Value::Int(0)));
    assert!(unit.c.contains_key(SUMMONED));

    // AT-UNT-11: the upkeep phase takes 1 mana and no gold.
    let constants = core_constants();
    let uconst = UpkeepConstants::from_values(&constants).expect("Core upkeep constants");
    let _ = uconst;
    let upkeep = UpkeepContent::new(
        &constants,
        vec![UnitUpkeep {
            id: hounds.id.clone(),
            content: mysteries_rules::ContentId(950),
            cost: i64::from(hounds.cost),
            gold: None,
            mana: i64::from(hounds.upkeep_mana),
            normal: false,
            hero: false,
            type_index: None,
        }],
        Vec::<BuildingUpkeep>::new(),
    )
    .expect("Core upkeep content");
    install_upkeep_phases(&mut s, upkeep);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WIZARD).set_mana(10);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: UPKEEP.into(),
            rule: UPKEEP.into(),
        },
    };
    s.apply_envelope(&env).expect("the upkeep phase runs");
    let w = s.wizards.get(&WIZARD).unwrap();
    assert_eq!(w.gold, 1000, "AT-UNT-11: no gold");
    assert_eq!(w.mana, 9, "AT-UNT-11: 1 mana");
}

#[test]
fn at_unt_09_core_trireme_carries_two() {
    let trireme = unit_record("core:unit/trireme");
    assert_eq!(trireme.transport, 2, "AT-UNT-09: carries 2 land units");
    assert_eq!(trireme.movement, Movement::Sailing);
}

#[test]
fn at_unt_04_core_xp_caps_and_level_bonuses() {
    let c = core_constants();
    assert_eq!(c["xpNormalCap"], 120, "AT-UNT-04: XP stops at 120");
    assert_eq!(c["unitExperienceCap"], 120);
    assert_eq!(c["xpElite"], 120, "AT-UNT-04: Elite at 120");
    assert_eq!(c["tacticianLevelBonus"], 1);
    assert_eq!(c["crusadeLevelBonus"], 1);
    assert_eq!(c["heroExperienceCap"], 1000);
}

#[test]
fn at_her_06_core_hero_at_199_xp_reaches_champion_and_raises_a_level_up() {
    use mysteries_core::state::UnitWriter;
    use mysteries_core::{EventKind, Visibility};
    use mysteries_rules_core::combat::EXPERIENCE;
    use mysteries_rules_core::experience::{self, XpContent};

    let constants = core_constants();
    assert_eq!(constants["xpHero4"], 200, "Champion at 200 XP");
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    let content = XpContent::new(&constants).expect("Core xp content");
    mysteries_rules_core::install_xp_phase(&mut s, XpContent::new(&constants).unwrap());
    let dain = unit_record("core:unit/dain");
    let def = HeroDef {
        id: dain.id.clone(),
        fame: 0,
        fixed: dain.abilities.clone(),
        random_table: Vec::new(),
        random_picks: 0,
    };
    let at = mysteries_map::TileRef {
        plane: 0,
        x: 1,
        y: 1,
    };
    let (id, _) = transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at, 0, 6)).unwrap();
    transact(&mut s, |tx| {
        UnitWriter::new(tx, id).set_component(EXPERIENCE.to_string(), Value::Int(199));
        Ok::<_, Reject>(())
    })
    .unwrap();
    let (events, _) = transact(&mut s, |tx| experience::xp_phase(tx, &content)).unwrap();
    assert_eq!(
        s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)),
        Some(&Value::Int(200))
    );
    let levels: Vec<(i64, Visibility)> = events
        .iter()
        .filter_map(|(kind, vis)| match kind {
            EventKind::HeroLevelUp { unit, level } if *unit == id.0 => Some((*level, vis.clone())),
            _ => None,
        })
        .collect();
    assert_eq!(
        levels,
        vec![(4, Visibility::Owner(WIZARD))],
        "Champion is level 4"
    );
}

fn core_item_slots() -> BTreeMap<String, String> {
    let frozen = core_frozen();
    frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::ItemType(t) => Some((t.id.clone(), t.slot.clone())),
            _ => None,
        })
        .collect()
}

#[test]
fn at_itm_01_and_05_core_hero_slots_vault_of_four_and_the_anvil() {
    use mysteries_core::items::{ItemRules, VAULT_KIND};
    use mysteries_core::state::Item;
    use mysteries_rules_core::items::{hero_slots, HeroSlots};

    // AT-ITM-01: a warrior has weapon, armour and jewelry; a mage a staff or wand and 2 jewelry.
    // The slot kinds are read from the Core hero records.
    let frozen = core_frozen();
    let table: HeroSlots = frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if !u.item_slots.is_empty() => {
                Some((u.id.clone(), u.item_slots.clone()))
            }
            _ => None,
        })
        .collect();
    assert_eq!(
        hero_slots(&table, "core:unit/dain"),
        [
            "core:slot/weapon",
            "core:slot/armour",
            "core:slot/jewelry"
        ]
    );
    assert_eq!(
        hero_slots(&table, "core:unit/seraphina"),
        [
            "core:slot/magic-weapon",
            "core:slot/jewelry",
            "core:slot/jewelry"
        ]
    );
    let slots = core_item_slots();
    assert_eq!(slots["core:itemType/staff"], "core:slot/magic-weapon");
    assert_eq!(slots["core:itemType/wand"], "core:slot/magic-weapon");
    assert_eq!(slots["core:itemType/sword"], "core:slot/weapon");
    assert_eq!(slots["core:itemType/jewelry"], "core:slot/jewelry");

    // AT-ITM-05: 4 items in the vault (Core vaultItemSlots); a fifth forces a decision; the
    // anvil returns 50% of the value as mana.
    let constants = core_constants();
    assert_eq!(constants["vaultItemSlots"], 4);
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().items = Some(ItemRules {
        vault_cap: constants["vaultItemSlots"] as u32,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: slots,
        hero_slots: table.into_iter().collect(),
        prefabs: Vec::new(),
    });
    s.ruleset_mut().unit_type_key = UNIT_TYPE.into();
    s.ruleset_mut().forge = Some(forge_rules());
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WIZARD).set_mana(100);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let ids: Vec<mysteries_std::ids::ItemId> = (0..4)
        .map(|_| {
            transact(&mut s, |tx| {
                Ok::<_, Reject>(tx.create_item(Item {
                    value: 200,
                    record: "core:itemType/sword".into(),
                    powers: Vec::new(),
                    holder: None,
                    paid: 200,
                    owner: Some(WIZARD),
                    ..Default::default()
                }))
            })
            .unwrap()
            .0
        })
        .collect();
    let (hero, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text("core:unit/dain".into()));
        Ok::<_, Reject>(tx.create_unit(Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(WIZARD),
            moves_left: 0,
        }))
    })
    .unwrap();
    know(&mut s, "core:spell/forge-relic", None);
    s.apply(&Command::ItemCreate {
        design: mysteries_core::forge::ItemDesign {
            record: "core:itemType/sword".into(),
            bonus: 0,
            powers: vec![],
            ..Default::default()
        },
    })
    .unwrap();
    finish_forge(&mut s, WIZARD);
    assert_eq!(s.items.len(), 4, "AT-ITM-05: the fifth waits on a decision");
    let (did, row) = s
        .decisions
        .iter()
        .next()
        .map(|(i, d)| (*i, d.clone()))
        .unwrap();
    assert_eq!(row.kind, VAULT_KIND);
    assert!(row.options.contains(&"discard".to_string()));
    assert!(row.options.contains(&format!("equip:{}", hero.0)));
    s.apply(&Command::Decide {
        decision: did.0,
        option: format!("equip:{}", hero.0),
    })
    .unwrap();
    assert_eq!(s.items.len(), 5);
    let before = s.wizards.get(&WIZARD).unwrap().mana;
    s.apply(&Command::ItemBreak { item: ids[0].0 }).unwrap();
    assert_eq!(s.wizards.get(&WIZARD).unwrap().mana, before + 100);
}

fn forge_rules() -> mysteries_core::forge::ForgeRules {
    use mysteries_core::forge::{ForgePower, ForgeRules, ForgeType};
    let frozen = core_frozen();
    let mut rules = ForgeRules {
        grants: BTreeSet::from([
            "core:spell/forge-relic".to_string(),
            "core:spell/enchant-item".to_string(),
        ]),
        reductions: BTreeMap::from([
            ("core:wizardTrait/artificer".to_string(), 50),
            ("core:wizardTrait/runemaster".to_string(), 25),
        ]),
        limits: BTreeMap::from([("core:spell/enchant-item".to_string(), 200)]),
        max_powers: Some(4),
        ..ForgeRules::default()
    };
    for entry in frozen.content().entries() {
        match &entry.record {
            // The spec gives no per-point attribute cost (03-heroes-and-items, T-126e5): 0.
            Record::ItemType(t) => {
                rules.types.insert(
                    t.id.clone(),
                    ForgeType {
                        base_cost: i64::from(t.base_cost),
                        bonus_cost: 0,
                    },
                );
            }
            Record::ItemPower(p) => {
                rules.powers.insert(
                    p.id.clone(),
                    ForgePower {
                        cost: i64::from(p.cost),
                        realm: p.realm.clone(),
                        min_books: i64::from(p.min_books),
                        allowed_on: p.allowed_on.clone(),
                    },
                );
            }
            _ => {}
        }
    }
    rules
}

fn know(s: &mut GameState, spell: &str, wizard_trait: Option<&str>) {
    use mysteries_core::options::OptionValue;
    use mysteries_core::state::Wizard;
    transact(s, |tx| {
        let _ = tx.update::<Wizard, _>(&WIZARD, |w| {
            w.known.insert(spell.to_string());
            if let Some(r) = wizard_trait {
                w.options.insert(r.to_string(), OptionValue::Bool(true));
            }
            w.realm_books.insert("core:realm/chaos".into(), 2);
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
}

#[test]
fn at_itm_02_and_03_core_forge_cost_artificer_and_enchant_item_limit() {
    let constants = core_constants();
    assert_eq!(constants["itemCostBasic"], 100);

    // AT-ITM-02: Forge Relic known, Artificer; sword with Flaming: (100 + 300) x 50% = 200.
    // The tab gives no per-point cost for "+3 attack" (T-126e5), so the bonus adds 0.
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().forge = Some(forge_rules());
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WIZARD).set_mana(1000);
        Ok::<_, Reject>(())
    })
    .unwrap();
    know(
        &mut s,
        "core:spell/forge-relic",
        Some("core:wizardTrait/artificer"),
    );
    s.apply(&Command::ItemCreate {
        design: mysteries_core::forge::ItemDesign {
            record: "core:itemType/sword".into(),
            bonus: 3,
            powers: vec!["core:itemPower/flaming".into()],
            ..Default::default()
        },
    })
    .unwrap();
    finish_forge(&mut s, WIZARD);
    let (_, item) = s.items.iter().next().expect("the item is created");
    assert_eq!(item.value, 200, "stored value matches paid price");
    assert_eq!(item.paid, 200, "Artificer -50%");
    assert_eq!(
        s.wizards.get(&WIZARD).unwrap().mana,
        1000,
        "the cost is paid by the cast, not by the design"
    );

    // AT-ITM-03: Enchant Item offers only powers costing <= 200, and refuses Flaming (300).
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().forge = Some(forge_rules());
    know(&mut s, "core:spell/enchant-item", None);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WIZARD).set_realm_books(
            ["life", "death", "chaos", "nature", "sorcery"]
                .iter()
                .map(|r| (format!("core:realm/{r}"), 5))
                .collect(),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    let offered = mysteries_core::forge::offered_powers(&s, SeatId(0));
    let rules = forge_rules();
    assert!(!offered.is_empty());
    assert!(offered.iter().all(|id| rules.powers[id].cost <= 200));
    assert!(!offered.contains(&"core:itemPower/flaming".to_string()));
    assert_eq!(
        s.apply(&Command::ItemCreate {
            design: mysteries_core::forge::ItemDesign {
                record: "core:itemType/sword".into(),
                bonus: 0,
                powers: vec!["core:itemPower/flaming".into()],
                ..Default::default()
            },
        })
        .unwrap_err(),
        Reject::PowerOverLimit("core:itemPower/flaming".into())
    );
    assert_eq!(rules.max_powers, Some(4), "AT-ITM-03: at most 4 powers");
}
