//! T-079: the offers phase and the merchant (ITM-07; AT-ECO-14). Test harness only: the numbers
//! are the Core `offer-chances-per-turn` and `merchant-price` records' values, and the phase
//! runs as a `SysPhase` command like the turn pipeline runs it.

use std::collections::BTreeMap;

use mysteries_core::items::{ItemRules, PrefabItem};
use mysteries_core::options::OptionValue;
use mysteries_core::state::{
    City, Components, GameState, MetaWriter, RuleProfile, SeatController, Unit, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Reject};
use mysteries_map::MapState;
use mysteries_rules_core::offers::{
    deliver_mercenaries, eligible_heroes, fortress_tile, hero_chance, hero_dead_key, hero_fee,
    hero_level_key, install_offers_phase, mark_hero_dead, mercenary_chance, mercenary_price,
    merchant_chance, offer_fame, offer_hero, planes_held, roll_mercenaries, HeroOffer,
    MercenaryUnit, OfferConstants, OfferContent, ACCEPT, CHARISMATIC_WIZARD_TRAIT, DECLINE,
    RENOWNED_WIZARD_TRAIT, HERO_KIND, MERCENARY_KIND, MERCHANT_KIND, OFFERS,
};
use mysteries_rules_core::setup::FORTRESS;
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

pub fn values() -> BTreeMap<String, i64> {
    [
        ("merchantBasePct", 2),
        ("merchantFameStep", 25),
        ("merchantFameBonusPct", 1),
        ("merchantMaxPct", 10),
        ("renownedOfferMultiplier", 2),
        ("merchantPriceMult", 3),
        ("merchantCharismaticPct", 50),
        ("mercenaryFirstTurn", 30),
        ("mercenaryBasePct", 1),
        ("mercenaryFameStep", 20),
        ("mercenaryFameBonusPct", 1),
        ("mercenaryMaxPct", 10),
        ("aiOfferBonusPoints", 10),
        ("offerUnitLimit", 947),
        ("mercenaryRollSides", 100),
        ("mercenaryLowMax", 60),
        ("mercenaryMidMax", 90),
        ("mercenaryLowUnits", 1),
        ("mercenaryMidUnits", 2),
        ("mercenaryHighUnits", 3),
        ("mercenaryLowXp", 20),
        ("mercenaryMidXp", 60),
        ("mercenaryHighXp", 120),
        ("mercenaryPriceLevelOffset", 3),
        ("mercenaryPriceDivisor", 2),
        ("mercenaryCharismaticPct", 50),
        ("offerUnitTableLimit", 1000),
        ("aiMercenaryMinTurn", 50),
        ("aiMercenaryGoldDivisor", 2),
        ("heroOfferBasePct", 3),
        ("heroOfferFameStep", 25),
        ("heroOfferFameBonusPct", 1),
        ("heroOfferMaxPct", 10),
        ("heroOfferOwnedOffset", 1),
        ("heroOfferOwnedDivisor", 2),
        ("heroOfferOwnedAdd", 1),
        ("heroFameCostBase", 100),
        ("heroFameCostStep", 10),
        ("aiHeroGoldPct", 90),
        ("heroHireLevelDivisor", 4),
        ("heroHireCharismaticPct", 50),
        ("heroOfferMaxLevel", 4),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

const LIFE: &str = "test:realm/life";

fn hero(id: &str, cost: i64, books: &[(&str, i64)]) -> HeroOffer {
    HeroOffer {
        id: id.into(),
        cost,
        books: books.iter().map(|(r, n)| (r.to_string(), *n)).collect(),
    }
}

fn content() -> OfferContent {
    let unit = |id: &str, cost: i64, lunarias: bool| MercenaryUnit {
        id: id.into(),
        cost,
        lunarias,
    };
    OfferContent {
        constants: OfferConstants::from_values(&values()).expect("the record is whole"),
        mercenaries: vec![
            unit("test:unit/spearman", 40, false),
            unit("test:unit/pikeman", 60, false),
            unit("test:unit/lunarias-brute", 100, true),
        ],
        heroes: vec![
            hero("test:hero/dain", 100, &[]),
            hero("test:hero/champion", 500, &[]),
            hero("test:hero/seraphina", 500, &[(LIFE, 1)]),
            hero("test:hero/godfrey", 150, &[(LIFE, 1)]),
        ],
        hero_level_xp: vec![0, 20, 60, 120, 200],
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

/// One human wizard (seat 0, wizard 1) with a fortress city, three prefab items worth 100, 200
/// and 300, and plenty of gold.
fn game() -> GameState {
    game_with(content())
}

/// The same game with `content` installed in the offers phase.
fn game_with(content: OfferContent) -> GameState {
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
    let prefab = |value: u32| PrefabItem {
        record: "test:itemType/sword".into(),
        powers: vec![],
        value,
        books: Default::default(),
        ..Default::default()
    };
    s.ruleset_mut().items = Some(ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: Default::default(),
        hero_slots: Default::default(),
        prefabs: vec![prefab(100), prefab(200), prefab(300)],
    });
    s.ruleset_mut().max_heroes = 6;
    transact(&mut s, |tx| {
        for w in [WizardId(1), WizardId(2)] {
            WizardWriter::new(tx, w).set_gold(100_000);
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    give_fortress(&mut s, WizardId(1), 10, 10);
    s
}

fn give_fortress(s: &mut GameState, wizard: WizardId, x: u16, y: u16) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(FORTRESS.into(), Value::Bool(true));
        c.insert(OWNER.into(), Value::Int(i64::from(wizard.0)));
        Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
    })
    .unwrap();
}

fn set_fame(s: &mut GameState, wizard: WizardId, fame: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_fame(fame);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn set_option(s: &mut GameState, wizard: WizardId, key: &str) {
    transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_option(key.into(), OptionValue::Bool(true));
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn set_turn(s: &mut GameState, turn: u32) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// Runs the offers phase once.
pub fn run_offers(s: &mut GameState) {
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

/// The open merchant decisions, as (decision ID, price, item value).
fn merchant_offers(s: &GameState) -> Vec<(u32, i64, i64)> {
    s.decisions
        .iter()
        .filter(|(_, d)| d.kind == MERCHANT_KIND)
        .map(|(id, d)| {
            let int = |k: &str| match d.c.get(k) {
                Some(Value::Int(n)) => *n,
                other => panic!("{k}: {other:?}"),
            };
            (id.0, int("core:offer/price"), int("core:offer/value"))
        })
        .collect()
}

fn answer(s: &mut GameState, decision: u32, option: &str) {
    run(
        s,
        0,
        Command::Decide {
            decision,
            option: option.into(),
        },
    )
    .expect("the answer is accepted");
}

#[test]
fn the_merchant_chance_is_two_plus_fame_over_25_doubled_by_famous_and_capped() {
    let c = OfferConstants::from_values(&values()).unwrap();
    assert_eq!(merchant_chance(&c, 0, false), 2);
    assert_eq!(merchant_chance(&c, 50, false), 4);
    assert_eq!(merchant_chance(&c, 50, true), 8);
    assert_eq!(merchant_chance(&c, 1000, false), 10, "capped at 10");
    assert_eq!(merchant_chance(&c, 24, false), 2, "fame steps round down");
}

#[test]
fn at_eco_14_fame_50_over_1000_turns_offers_about_4_percent_at_three_times_the_value() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 50);
    let mut offers = 0;
    for turn in 1..=1000 {
        set_turn(&mut s, turn);
        let before = merchant_offers(&s).len();
        run_offers(&mut s);
        offers += merchant_offers(&s).len() - before;
    }
    // Expected 40; a wide 3-sigma band.
    assert!(
        (20..=62).contains(&offers),
        "{offers} offers in 1,000 turns"
    );
    for (_, price, value) in merchant_offers(&s) {
        assert_eq!(price, 3 * value, "the price is three times the value");
    }
}

#[test]
fn accepting_pays_the_price_and_puts_the_item_in_the_vault() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 50);
    let (decision, price, value) = loop {
        run_offers(&mut s);
        if let Some(first) = merchant_offers(&s).first() {
            break *first;
        }
    };
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    answer(&mut s, decision, ACCEPT);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold - price);
    let held: Vec<_> = s.items.iter().collect();
    assert_eq!(held.len(), 1);
    assert_eq!(i64::from(held[0].1.value), value);
    assert_eq!(held[0].1.owner, Some(WizardId(1)));
    assert!(s
        .decisions
        .get(&mysteries_std::ids::DecisionId(decision))
        .is_none());
}

#[test]
fn declining_or_timing_out_changes_nothing() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 50);
    let (decision, _, _) = loop {
        run_offers(&mut s);
        if let Some(first) = merchant_offers(&s).first() {
            break *first;
        }
    };
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    let default = s
        .decisions
        .get(&mysteries_std::ids::DecisionId(decision))
        .unwrap()
        .default
        .clone();
    assert_eq!(default, DECLINE, "a timeout declines");
    answer(&mut s, decision, DECLINE);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold);
    assert!(s.items.is_empty());
}

#[test]
fn nothing_is_offered_unless_the_wizard_holds_the_full_price() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000); // 10%
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_gold(299);
        Ok::<(), Reject>(())
    })
    .unwrap();
    for _ in 0..500 {
        run_offers(&mut s);
    }
    // 299 gold buys no 300-value item at 3x, and no 200 or 100 item either way: 600 and 300 are
    // both above it; only the 100 item (price 300) is above 299 as well.
    assert!(merchant_offers(&s).is_empty());
}

#[test]
fn charismatic_halves_the_price_but_must_hold_the_full_one() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000);
    set_option(&mut s, WizardId(1), CHARISMATIC_WIZARD_TRAIT);
    transact(&mut s, |tx| {
        // 450: full prices are 300, 600 and 900, so only the 100-value item is offered, at 150.
        WizardWriter::new(tx, WizardId(1)).set_gold(450);
        Ok::<(), Reject>(())
    })
    .unwrap();
    for _ in 0..500 {
        run_offers(&mut s);
    }
    let offers = merchant_offers(&s);
    assert!(!offers.is_empty());
    for (_, price, value) in offers {
        assert_eq!(value, 100, "only the cheap item is within the full price");
        assert_eq!(price, 150, "half of 3 x 100");
    }
}

#[test]
fn famous_doubles_the_chance() {
    let count = |renowned: bool| {
        let mut s = game();
        set_fame(&mut s, WizardId(1), 50);
        if renowned {
            set_option(&mut s, WizardId(1), RENOWNED_WIZARD_TRAIT);
        }
        for _ in 0..2000 {
            run_offers(&mut s);
        }
        merchant_offers(&s).len()
    };
    let plain = count(false);
    let renowned = count(true);
    // 4% and 8% of 2,000: 80 and 160.
    assert!((50..=115).contains(&plain), "{plain}");
    assert!((120..=205).contains(&renowned), "{renowned}");
}

#[test]
fn no_fortress_no_offers_and_ai_wizards_get_no_merchant() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000);
    set_fame(&mut s, WizardId(2), 1000);
    // Wizard 2 has no fortress. Wizard 1 becomes an AI.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_rule_profile(RuleProfile::Ai);
        Ok::<(), Reject>(())
    })
    .unwrap();
    give_fortress(&mut s, WizardId(2), 20, 20);
    for _ in 0..300 {
        run_offers(&mut s);
    }
    let for_seat: Vec<_> = s.decisions.iter().map(|(_, d)| d.seat).collect();
    assert!(!for_seat.contains(&SeatId(0)), "the AI gets no merchant");
    assert!(
        for_seat.contains(&SeatId(1)),
        "the human with a fortress does"
    );
    let mut s = game();
    set_fame(&mut s, WizardId(2), 1000);
    for _ in 0..300 {
        run_offers(&mut s);
    }
    let seats: Vec<_> = s.decisions.iter().map(|(_, d)| d.seat).collect();
    assert!(!seats.contains(&SeatId(1)), "no fortress, no offer");
}

#[test]
fn the_offers_phase_is_deterministic_for_a_seed() {
    let go = || {
        let mut s = game();
        set_fame(&mut s, WizardId(1), 50);
        for turn in 1..=200 {
            set_turn(&mut s, turn);
            run_offers(&mut s);
        }
        s.hash()
    };
    assert_eq!(go(), go());
}

fn turn_roll(
    s: &mut GameState,
    turn: u32,
    fame: i64,
) -> Option<mysteries_rules_core::offers::MercenaryRoll> {
    set_turn(s, turn);
    let content = content();
    let (roll, _) = transact(s, |tx| {
        Ok::<_, Reject>(roll_mercenaries(tx, &content, WizardId(1), fame))
    })
    .unwrap();
    roll
}

fn add_unit_on(s: &mut GameState, wizard: WizardId, plane: u8) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(
            mysteries_rules_core::world_mapgen::PLANE_KEY.into(),
            Value::Int(i64::from(plane)),
        );
        tx.create_unit(mysteries_core::state::Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(wizard),
            moves_left: 2,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn the_mercenary_chance_is_one_plus_fame_over_20_doubled_capped_and_ai_adds_ten() {
    let c = OfferConstants::from_values(&values()).unwrap();
    let human = RuleProfile::Human;
    assert_eq!(mercenary_chance(&c, 0, false, human), 1);
    assert_eq!(mercenary_chance(&c, 40, false, human), 3);
    assert_eq!(mercenary_chance(&c, 40, true, human), 6);
    assert_eq!(mercenary_chance(&c, 500, true, human), 10, "capped at 10");
    assert_eq!(
        mercenary_chance(&c, 500, false, RuleProfile::Ai),
        20,
        "cap, then +10"
    );
    assert_eq!(mercenary_chance(&c, 0, false, RuleProfile::Ai), 11);
}

#[test]
fn at_unt_12_none_on_turn_29_possible_on_turn_31_at_regular_with_one_unit() {
    let mut s = game();
    for _ in 0..200 {
        assert!(
            turn_roll(&mut s, 29, 0).is_none(),
            "no mercenaries before turn 30"
        );
    }
    let mut seen = Vec::new();
    for _ in 0..400 {
        seen.extend(turn_roll(&mut s, 31, 0));
    }
    assert!(!seen.is_empty(), "turn 31 can offer");
    assert!(
        seen.iter()
            .any(|r| r.level == 1 && r.count == 1 && r.xp == 20),
        "the lowest level and one unit"
    );
    // Turn 30 is the first turn.
    assert!((0..50).any(|_| turn_roll(&mut s, 30, 0).is_some()));
}

#[test]
fn the_level_and_count_come_from_d100_plus_fame() {
    // Fame 0: 60% Regular, 30% Veteran, 10% Elite for both the level and the count.
    let mut s = game();
    let mut levels = [0u32; 3];
    let mut counts = [0u32; 3];
    for _ in 0..3000 {
        let r = turn_roll(&mut s, 40, 0).expect("a pool is held");
        levels[(r.level - 1) as usize] += 1;
        counts[(r.count - 1) as usize] += 1;
        assert_eq!(r.xp, [20, 60, 120][(r.level - 1) as usize]);
    }
    for tally in [levels, counts] {
        assert!((1650..=1950).contains(&tally[0]), "{tally:?}");
        assert!((750..=1050).contains(&tally[1]), "{tally:?}");
        assert!((200..=400).contains(&tally[2]), "{tally:?}");
    }
    // Fame 91 or more: every roll is above 90, so every offer is Elite, three units.
    for _ in 0..50 {
        let r = turn_roll(&mut s, 40, 91).unwrap();
        assert_eq!((r.level, r.count, r.xp), (3, 3, 120));
    }
}

#[test]
fn solarius_races_need_a_unit_or_city_on_solarius_and_lunarias_ones_a_presence_on_lunarius() {
    let mut s = game();
    // The fortress is on Solarius: only the two Solarius records are offered.
    let mut ids = std::collections::BTreeSet::new();
    for _ in 0..300 {
        ids.extend(turn_roll(&mut s, 40, 0).map(|r| r.unit));
    }
    assert_eq!(
        ids.iter().map(String::as_str).collect::<Vec<_>>(),
        ["test:unit/pikeman", "test:unit/spearman"]
    );
    assert_eq!(planes_held(&s, WizardId(1)), (true, false));
    // A unit on Lunarius adds the Lunarias record.
    add_unit_on(&mut s, WizardId(1), 1);
    assert_eq!(planes_held(&s, WizardId(1)), (true, true));
    let mut ids = std::collections::BTreeSet::new();
    for _ in 0..300 {
        ids.extend(turn_roll(&mut s, 40, 0).map(|r| r.unit));
    }
    assert!(ids.contains("test:unit/lunarias-brute"));
}

#[test]
fn an_owned_tower_counts_for_both_planes() {
    let mut s = game();
    s.ruleset_mut().founding.kind_key = "test:site-kind".into();
    s.ruleset_mut().founding.towers = ["test:site/tower".to_string()].into();
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(
            "test:site-kind".into(),
            Value::Text("test:site/tower".into()),
        );
        c.insert(OWNER.into(), Value::Int(1));
        let _site = tx.create_site(mysteries_core::state::Site {
            x: 30,
            y: 30,
            plane: 0,
            portal_to: None,
            c,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(planes_held(&s, WizardId(1)), (true, true));
}

#[test]
fn a_wizard_with_nothing_on_a_plane_gets_no_offer_from_that_plane() {
    // Wizard 2 has no fortress, no city, no unit: no plane, so no pool.
    let mut s = game();
    set_turn(&mut s, 40);
    let content = content();
    let (roll, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(roll_mercenaries(tx, &content, WizardId(2), 0))
    })
    .unwrap();
    assert!(roll.is_none());
}

#[test]
fn an_ai_wizard_rolls_with_its_own_fame() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 77);
    set_fame(&mut s, WizardId(2), 5);
    assert_eq!(offer_fame(&s, WizardId(2)), 5, "a human reads its own fame");
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(2)).set_rule_profile(RuleProfile::Ai);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(offer_fame(&s, WizardId(2)), 5, "an AI reads its own fame too");
}

/// The open mercenary decisions as (decision, unit record, count, xp, price).
fn mercenary_offers(s: &GameState) -> Vec<(u32, String, i64, i64, i64)> {
    s.decisions
        .iter()
        .filter(|(_, d)| d.kind == MERCENARY_KIND)
        .map(|(id, d)| {
            let int = |k: &str| match d.c.get(k) {
                Some(Value::Int(n)) => *n,
                other => panic!("{k}: {other:?}"),
            };
            let unit = match d.c.get("core:offer/record") {
                Some(Value::Text(t)) => t.clone(),
                other => panic!("{other:?}"),
            };
            (
                id.0,
                unit,
                int("core:offer/count"),
                int("core:offer/xp"),
                int("core:offer/price"),
            )
        })
        .collect()
}

#[test]
fn at_unt_13_two_veteran_units_of_cost_40_price_200_and_100_with_charismatic() {
    let c = OfferConstants::from_values(&values()).unwrap();
    let plain = mercenary_price(&c, 40, 2, 2, false);
    assert_eq!((plain.full, plain.pay), (200, 200));
    let charismatic = mercenary_price(&c, 40, 2, 2, true);
    assert_eq!(
        (charismatic.full, charismatic.pay),
        (200, 100),
        "half is paid, the full price is what must be held"
    );
    // The unit price rounds down before the count: 25 x 4 / 2 = 50 each, 150 for three.
    assert_eq!(mercenary_price(&c, 25, 1, 3, false).full, 150);
    assert_eq!(mercenary_price(&c, 25, 2, 1, false).full, 62);
}

/// Runs the phase from turn 40 until a mercenary offer to seat 0 is open.
fn until_a_mercenary_offer(s: &mut GameState) -> (u32, String, i64, i64, i64) {
    set_turn(s, 40);
    for _ in 0..2000 {
        run_offers(s);
        if let Some(first) = mercenary_offers(s).first() {
            return first.clone();
        }
    }
    panic!("no mercenary offer in 2,000 turns");
}

#[test]
fn accepting_pays_the_price_and_the_units_arrive_at_the_fortress_with_their_xp() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000);
    let (decision, unit, count, xp, price) = until_a_mercenary_offer(&mut s);
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    let units_before = s.units.len();
    answer(&mut s, decision, ACCEPT);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold - price);
    assert_eq!(s.units.len(), units_before + count as usize);
    let fortress = fortress_tile(&s, WizardId(1)).unwrap();
    let arrived: Vec<_> = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(WizardId(1)))
        .collect();
    assert_eq!(arrived.len(), count as usize);
    for (_, u) in arrived {
        assert_eq!((u.x, u.y), (fortress.x, fortress.y));
        assert_eq!(
            u.c.get("core:component/unit-type"),
            Some(&Value::Text(unit.clone()))
        );
        assert_eq!(
            u.c.get("core:component/experience"),
            Some(&Value::Int(xp)),
            "the level's XP"
        );
    }
}

#[test]
fn declining_a_mercenary_offer_costs_nothing_and_brings_no_unit() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000);
    let (decision, ..) = until_a_mercenary_offer(&mut s);
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    answer(&mut s, decision, DECLINE);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold);
    assert!(s.units.is_empty());
}

#[test]
fn a_charismatic_wizard_only_needs_the_halved_mercenary_price() {
    let mut s = game();
    set_option(&mut s, WizardId(1), CHARISMATIC_WIZARD_TRAIT);
    // Gold 50 holds the halved price of one Regular (40) or one Veteran (50) spearman.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_gold(50);
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_turn(&mut s, 40);
    let content = content();
    for _ in 0..1000 {
        transact(&mut s, |tx| {
            mysteries_rules_core::offers::offer_mercenaries(tx, &content, WizardId(1))
        })
        .unwrap();
    }
    let offers = mercenary_offers(&s);
    assert!(!offers.is_empty());
    for (_, unit, count, xp, price) in offers {
        assert_eq!((unit.as_str(), count), ("test:unit/spearman", 1));
        assert_eq!(
            price,
            if xp == 20 { 40 } else { 50 },
            "half of 80 or 100, and 50 gold suffices"
        );
    }
}

#[test]
fn no_mercenary_offer_when_the_units_would_fill_the_table() {
    let mut s = game();
    set_fame(&mut s, WizardId(1), 1000);
    set_turn(&mut s, 40);
    // 998 units held: even one more unit leaves no room for the offered ones (count >= 2).
    transact(&mut s, |tx| {
        for _ in 0..998 {
            tx.create_unit(Unit {
                x: 1,
                y: 1,
                c: Components::new(),
                owner: Some(WizardId(2)),
                moves_left: 2,
            });
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    // Above offerUnitLimit (947) neither mercenaries nor heroes are rolled at all.
    for _ in 0..500 {
        run_offers(&mut s);
    }
    assert!(mercenary_offers(&s).is_empty());
    // Just under the limit, 946 units: offers come, but a 3-unit offer needs room for 1000.
    transact(&mut s, |tx| {
        let ids: Vec<_> = tx
            .state()
            .units
            .iter()
            .map(|(id, _)| *id)
            .take(52)
            .collect();
        for id in ids {
            tx.remove::<Unit>(&id);
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(s.units.len(), 946);
    for _ in 0..500 {
        run_offers(&mut s);
    }
    assert!(!mercenary_offers(&s).is_empty());
}

#[test]
fn an_ai_wizard_takes_a_mercenary_offer_only_from_turn_50_and_with_gold_to_spare() {
    let mut s = game();
    // Wizard 2 is an AI with a fortress, rich, with its own high fame.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(2)).set_rule_profile(RuleProfile::Ai);
        Ok::<(), Reject>(())
    })
    .unwrap();
    give_fortress(&mut s, WizardId(2), 30, 30);
    set_fame(&mut s, WizardId(2), 1000);
    let ai_units = |s: &GameState| {
        s.units
            .iter()
            .filter(|(_, u)| {
                u.owner == Some(WizardId(2)) && !u.c.contains_key("core:component/hero")
            })
            .count()
    };
    set_turn(&mut s, 40);
    for _ in 0..800 {
        run_offers(&mut s);
    }
    assert_eq!(ai_units(&s), 0, "no AI hire before turn 50");
    set_turn(&mut s, 50);
    for _ in 0..800 {
        run_offers(&mut s);
    }
    assert!(ai_units(&s) > 0, "from turn 50 the AI hires");
    assert!(
        s.decisions.iter().all(|(_, d)| d.seat != SeatId(1)),
        "the AI is never asked"
    );
    // A poor AI (gold / 2 below the price) hires nothing.
    let mut poor = game();
    transact(&mut poor, |tx| {
        WizardWriter::new(tx, WizardId(2)).set_rule_profile(RuleProfile::Ai);
        WizardWriter::new(tx, WizardId(2)).set_gold(30);
        Ok::<(), Reject>(())
    })
    .unwrap();
    give_fortress(&mut poor, WizardId(2), 30, 30);
    set_fame(&mut poor, WizardId(2), 1000);
    set_turn(&mut poor, 60);
    for _ in 0..800 {
        run_offers(&mut poor);
    }
    assert_eq!(
        poor.units
            .iter()
            .filter(|(_, u)| u.owner == Some(WizardId(2))
                && !u.c.contains_key("core:component/hero"))
            .count(),
        0
    );
}

#[test]
fn delivery_is_refused_without_gold_and_changes_nothing() {
    let mut s = game();
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_gold(10);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.hash();
    let result = transact(&mut s, |tx| {
        deliver_mercenaries(tx, WizardId(1), "test:unit/spearman", 2, 20, 100)
    });
    assert!(matches!(result, Err(Reject::InsufficientGold { .. })));
    assert_eq!(s.hash(), before);
}

/// Gives `wizard` a hero unit of record `id` (the marker the held-hero count reads).
fn give_hero(s: &mut GameState, wizard: WizardId, id: &str) -> mysteries_std::ids::UnitId {
    let (unit, _) = transact(s, |tx| {
        let mut c = Components::new();
        c.insert("core:component/unit-type".into(), Value::Text(id.into()));
        c.insert("core:component/hero".into(), Value::Bool(true));
        Ok::<_, Reject>(tx.create_unit(Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(wizard),
            moves_left: 2,
        }))
    })
    .unwrap();
    unit
}

fn hero_offers(s: &GameState) -> Vec<(u32, String, i64)> {
    s.decisions
        .iter()
        .filter(|(_, d)| d.kind == HERO_KIND)
        .map(|(id, d)| {
            let name = match d.c.get("core:offer/record") {
                Some(Value::Text(t)) => t.clone(),
                other => panic!("{other:?}"),
            };
            let price = match d.c.get("core:offer/price") {
                Some(Value::Int(n)) => *n,
                other => panic!("{other:?}"),
            };
            (id.0, name, price)
        })
        .collect()
}

fn offer_a_hero(s: &mut GameState) -> usize {
    let c = content();
    let (events, _) = transact(s, |tx| offer_hero(tx, &c, WizardId(1))).unwrap();
    events.len()
}

#[test]
fn the_hero_chance_is_three_plus_fame_over_25_capped_then_divided_by_the_heroes_owned() {
    let c = OfferConstants::from_values(&values()).unwrap();
    let human = RuleProfile::Human;
    assert_eq!(hero_chance(&c, 0, false, human, 0), 3);
    assert_eq!(hero_chance(&c, 50, false, human, 0), 5);
    assert_eq!(hero_chance(&c, 50, true, human, 0), 10);
    assert_eq!(hero_chance(&c, 900, true, human, 0), 10, "capped at 10");
    assert_eq!(hero_chance(&c, 0, false, RuleProfile::Ai, 0), 13);
    // Divided by (owned + 1) / 2 + 1: 1, 1 (1 owned: 2/2+1 = 2), so 10 -> 5 with one hero.
    assert_eq!(hero_chance(&c, 900, false, human, 0), 10);
    assert_eq!(hero_chance(&c, 900, false, human, 1), 5);
    assert_eq!(hero_chance(&c, 900, false, human, 3), 3, "10 / 3");
    assert_eq!(hero_chance(&c, 900, false, human, 5), 2, "10 / 4");
}

#[test]
fn at_her_01_about_three_percent_of_1000_turns_offer_a_hero_at_fame_0() {
    // One cheap hero in the pool, so every chance hit finds it.
    let mut c = content();
    c.heroes.truncate(1);
    let mut s = game_with(c);
    let mut offers = 0;
    for turn in 1..=1000 {
        set_turn(&mut s, turn);
        let before = hero_offers(&s).len();
        run_offers(&mut s);
        offers += hero_offers(&s).len() - before;
    }
    // Expected 30; a wide band.
    assert!(
        (14..=50).contains(&offers),
        "{offers} hero offers in 1,000 turns"
    );
    assert!(hero_offers(&s)
        .iter()
        .all(|(_, name, price)| name == "test:hero/dain" && *price == 100));
}

#[test]
fn at_her_02_no_offer_at_the_hero_limit() {
    let mut s = game();
    for _ in 0..5 {
        give_hero(&mut s, WizardId(1), "test:hero/old");
    }
    assert_eq!(offer_a_hero(&mut s), 1, "five heroes leave a free slot");
    give_hero(&mut s, WizardId(1), "test:hero/old");
    s.decisions = Default::default();
    for _ in 0..300 {
        assert_eq!(offer_a_hero(&mut s), 0, "six heroes leave none");
    }
    assert!(hero_offers(&s).is_empty());
}

#[test]
fn at_her_08_champions_need_the_fame_and_seraphina_and_godfrey_need_a_life_book() {
    let mut s = game();
    let c = content();
    let ids = |s: &GameState, fame: i64| -> Vec<String> {
        eligible_heroes(s, &c, WizardId(1), fame)
            .iter()
            .map(|h| h.id.clone())
            .collect()
    };
    // Fame 39: the champion (500: needs 40) is out; Seraphina and Godfrey have no Life book.
    assert_eq!(ids(&s, 39), ["test:hero/dain"]);
    // Fame 40: the champion is in; Seraphina and Godfrey still never come without the book.
    assert_eq!(ids(&s, 40), ["test:hero/dain", "test:hero/champion"]);
    // With a Life book Godfrey (cost 150: needs 5) and Seraphina (needs 40) are eligible.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_realm_books([(LIFE.to_string(), 1)].into());
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(ids(&s, 4), ["test:hero/dain"], "Godfrey needs 5 fame");
    assert_eq!(ids(&s, 5), ["test:hero/dain", "test:hero/godfrey"]);
    assert_eq!(
        ids(&s, 40),
        [
            "test:hero/dain",
            "test:hero/champion",
            "test:hero/seraphina",
            "test:hero/godfrey"
        ]
    );
}

#[test]
fn a_dead_or_a_held_hero_is_not_offered_again() {
    let mut s = game();
    let c = content();
    let ids = |s: &GameState| -> Vec<String> {
        eligible_heroes(s, &c, WizardId(1), 40)
            .iter()
            .map(|h| h.id.clone())
            .collect()
    };
    assert!(ids(&s).contains(&"test:hero/dain".to_string()));
    let dain = give_hero(&mut s, WizardId(1), "test:hero/dain");
    assert!(!ids(&s).contains(&"test:hero/dain".to_string()), "held");
    transact(&mut s, |tx| {
        mark_hero_dead(tx, dain);
        tx.remove::<Unit>(&dain);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(
        !ids(&s).contains(&"test:hero/dain".to_string()),
        "dead for good"
    );
    assert!(s
        .meta()
        .accumulators
        .contains_key(&hero_dead_key(WizardId(1), "test:hero/dain")));
    // Another wizard's hero is its own.
    assert!(eligible_heroes(&s, &c, WizardId(2), 40)
        .iter()
        .any(|h| h.id == "test:hero/dain"));
}

#[test]
fn accepting_a_hero_offer_pays_the_fee_and_the_hero_joins_at_the_fortress() {
    let mut s = game();
    assert_eq!(offer_a_hero(&mut s), 1);
    let (decision, name, price) = hero_offers(&s)[0].clone();
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    answer(&mut s, decision, ACCEPT);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold - price);
    let heroes: Vec<_> = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(WizardId(1)))
        .collect();
    assert_eq!(heroes.len(), 1);
    let fortress = fortress_tile(&s, WizardId(1)).unwrap();
    assert_eq!((heroes[0].1.x, heroes[0].1.y), (fortress.x, fortress.y));
    assert_eq!(
        heroes[0].1.c.get("core:component/unit-type"),
        Some(&Value::Text(name))
    );
    assert!(heroes[0].1.c.contains_key("core:component/hero"));
}

fn set_hero_level(s: &mut GameState, hero: &str, level: i64) {
    transact(s, |tx| {
        let mut all = tx.state().meta().accumulators.clone();
        all.insert(hero_level_key(WizardId(1), hero), level);
        MetaWriter::new(tx, ()).set_accumulators(all);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn stored_level(s: &GameState, hero: &str) -> i64 {
    mysteries_rules_core::offers::hero_level(s, WizardId(1), hero)
}

fn set_gold(s: &mut GameState, wizard: WizardId, gold: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_gold(gold);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// The one-hero game: only Dain (cost 100) can be drawn.
fn dain_game() -> GameState {
    let mut c = content();
    c.heroes.truncate(1);
    game_with(c)
}

#[test]
fn the_hero_fee_is_cost_plus_level_times_cost_over_four_half_for_charismatic() {
    let c = OfferConstants::from_values(&values()).unwrap();
    let fee = hero_fee(&c, 100, 2, false);
    assert_eq!((fee.full, fee.pay), (150, 150));
    let fee = hero_fee(&c, 100, 2, true);
    assert_eq!(
        (fee.full, fee.pay),
        (150, 75),
        "the full fee must still be held"
    );
    assert_eq!(hero_fee(&c, 150, 3, false).full, 150 + 3 * 150 / 4);
    assert_eq!(hero_fee(&c, 100, 0, false).full, 100);
}

#[test]
fn at_her_09_an_unaffordable_fee_skips_the_offer_and_the_hero_gains_a_level() {
    let mut s = dain_game();
    set_hero_level(&mut s, "test:hero/dain", 2);
    set_gold(&mut s, WizardId(1), 140);
    assert_eq!(offer_a_hero(&mut s), 0, "the fee is 150, gold 140: skipped");
    assert!(hero_offers(&s).is_empty());
    assert_eq!(
        stored_level(&s, "test:hero/dain"),
        3,
        "the hero gained a level"
    );
    // At level 3 the fee is 175; 150 gold is short again and the hero reaches Champion.
    set_gold(&mut s, WizardId(1), 150);
    assert_eq!(offer_a_hero(&mut s), 0);
    assert_eq!(stored_level(&s, "test:hero/dain"), 4);
    // Champion is the top: another skip leaves it at 4.
    assert_eq!(offer_a_hero(&mut s), 0);
    assert_eq!(stored_level(&s, "test:hero/dain"), 4, "up to Champion only");
    // With 200 gold the Champion's fee (200) is met: the offer comes at that price.
    set_gold(&mut s, WizardId(1), 200);
    assert_eq!(offer_a_hero(&mut s), 1);
    assert_eq!(hero_offers(&s)[0].2, 200);
}

/// HER-10: the test is against the halved fee the wizard pays, so 100 gold buys
/// the 75 fee and the hero does not gain a level.
#[test]
fn charismatic_hero_fee_tests_the_halved_fee() {
    let mut s = dain_game();
    set_option(&mut s, WizardId(1), CHARISMATIC_WIZARD_TRAIT);
    set_hero_level(&mut s, "test:hero/dain", 2);
    set_gold(&mut s, WizardId(1), 100);
    assert_eq!(offer_a_hero(&mut s), 1);
    assert_eq!(hero_offers(&s)[0].2, 75);
    assert_eq!(stored_level(&s, "test:hero/dain"), 2, "no level gained");
}

#[test]
fn a_skipped_hero_arrives_at_its_raised_level_with_that_levels_xp() {
    let mut s = dain_game();
    set_hero_level(&mut s, "test:hero/dain", 3);
    assert_eq!(offer_a_hero(&mut s), 1);
    let (decision, _, price) = hero_offers(&s)[0].clone();
    assert_eq!(price, 175, "100 + 3 x 100 / 4");
    let gold = s.wizards.get(&WizardId(1)).unwrap().gold;
    answer(&mut s, decision, ACCEPT);
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold - 175);
    let hero = s.units.iter().next().unwrap().1;
    assert_eq!(
        hero.c.get("core:component/experience"),
        Some(&Value::Int(120)),
        "level 3 starts at 120 XP"
    );
}

#[test]
fn an_ai_wizard_pays_the_base_cost_only_and_hires_within_ninety_percent_of_its_gold() {
    let ai = |gold: i64, charismatic: bool| {
        let mut s = dain_game();
        transact(&mut s, |tx| {
            WizardWriter::new(tx, WizardId(1)).set_rule_profile(RuleProfile::Ai);
            Ok::<(), Reject>(())
        })
        .unwrap();
        if charismatic {
            set_option(&mut s, WizardId(1), CHARISMATIC_WIZARD_TRAIT);
        }
        // Level 2 would cost a human 150; the AI still pays 100.
        set_hero_level(&mut s, "test:hero/dain", 2);
        set_gold(&mut s, WizardId(1), gold);
        assert_eq!(offer_a_hero(&mut s), 0, "an AI is never asked");
        (s.units.len(), s.wizards.get(&WizardId(1)).unwrap().gold)
    };
    assert_eq!(
        ai(112, false),
        (1, 12),
        "90% of 112 is 100: the base cost is paid"
    );
    assert_eq!(ai(111, false), (0, 111), "90% of 111 is 99, below 100");
    assert_eq!(
        ai(56, true),
        (1, 6),
        "Charismatic: 50 is paid, 90% of 56 is 50"
    );
    assert_eq!(ai(55, true), (0, 55), "90% of 55 is 49, below 50");
}

#[test]
fn merchant_item_keeps_prefab_name_and_bonuses() {
    let mut s = game();
    if let Some(items) = s.ruleset_mut().items.as_mut() {
        for prefab in &mut items.prefabs {
            prefab.name = Some("The Scarlet Bow".into());
            prefab.bonuses.insert("unitRanged".into(), 3);
            prefab.bonuses.insert("unitDefence".into(), 3);
        }
    }
    set_fame(&mut s, WizardId(1), 500);
    let mut decision_id = None;
    for turn in 1..=200 {
        set_turn(&mut s, turn);
        run_offers(&mut s);
        if let Some((id, _, _)) = merchant_offers(&s).first().copied() {
            decision_id = Some(id);
            break;
        }
    }
    let id = decision_id.expect("merchant offer appeared");
    answer(&mut s, id, "accept");
    let (_, item) = s.items.iter().next().expect("merchant item was granted");
    assert_eq!(item.name.as_deref(), Some("The Scarlet Bow"));
    assert_eq!(item.bonuses.get("unitRanged"), Some(&3));
    assert_eq!(item.bonuses.get("unitDefence"), Some(&3));
}

#[test]
fn deliver_mercenaries_refuses_when_fortress_stack_is_full_without_charging_gold() {
    let mut s = game();
    s.ruleset_mut().max_stack = 9;
    let at = mysteries_rules_core::offers::fortress_tile(&s, WizardId(1)).unwrap();
    let gold_before = s.wizards.get(&WizardId(1)).unwrap().gold;
    mysteries_core::tx::transact(&mut s, |tx| {
        for _ in 0..9 {
            tx.create_unit(mysteries_core::state::Unit {
                x: at.x,
                y: at.y,
                c: mysteries_rules_core::offers::offered_mercenary("u:swordsmen", 0),
                owner: Some(WizardId(1)),
                moves_left: 2,
            });
        }
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    let res = mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_rules_core::offers::deliver_mercenaries(
            tx,
            WizardId(1),
            "u:swordsmen",
            2,
            0,
            100,
        )
    });
    assert!(matches!(
        res,
        Err(mysteries_core::Reject::MissingRequirement(ref r)) if r == "fortress-full"
    ));
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold_before);
}

#[test]
fn hero_offer_accept_refuses_when_fortress_stack_is_full() {
    let mut s = game();
    s.ruleset_mut().max_stack = 9;
    let at = fortress_tile(&s, WizardId(1)).unwrap();
    set_gold(&mut s, WizardId(1), 500);
    let gold_before = s.wizards.get(&WizardId(1)).unwrap().gold;
    transact(&mut s, |tx| {
        for _ in 0..9 {
            tx.create_unit(Unit {
                x: at.x,
                y: at.y,
                c: mysteries_rules_core::offers::offered_mercenary("u:swordsmen", 0),
                owner: Some(WizardId(1)),
                moves_left: 2,
            });
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(offer_a_hero(&mut s), 1);
    let decision = hero_offers(&s)[0].0;
    let res = s.apply(&Command::Decide {
        decision,
        option: ACCEPT.into(),
    });
    assert_eq!(res.unwrap_err(), Reject::StackTooLarge(9));
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, gold_before);
    assert_eq!(
        mysteries_rules_core::heroes::stack_size(&s, WizardId(1), at),
        9,
        "fortress stack must remain at 9/9"
    );
}
