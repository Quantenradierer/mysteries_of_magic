//! T-087: banishment and the Rite of Recall (DIP-07, DIP-08, MAG-13; AT-MAG-13 as a mechanic
//! form on neutral test content). The fortress capture is in `mysteries-core/tests/conquest.rs`.
use mysteries_core::conquest::{is_banished, is_eliminated};
use mysteries_core::magic::points_for_skill;
use mysteries_core::ruleset::ConquestRules;
use mysteries_core::state::{City, Components, GameState, SeatController, WizardWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, Visibility};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const FORTRESS: &str = "test:city/fortress";
const RETURN: &str = "test:spell/return";
const LONG: &str = "test:spell/long";
const WIZARD: u32 = 1;

fn spell(id: &str, cost: i64) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: "test:realm/alpha".into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(cost),
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![spell(RETURN, 10), spell(LONG, 50)],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

/// One wizard (ID 1) with the casting phase, the conquest rules naming the fortress and the
/// return spell, the given casting skill (as points) and mana, and two known spells.
fn game(skill: i64, mana: i64) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.ruleset_mut().conquest = Some(ConquestRules {
        fortress_key: FORTRESS.into(),
        return_spells: [RETURN.to_string()].into_iter().collect(),
        ..Default::default()
    });
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(WIZARD));
        w.set_skill_points(skill);
        w.set_mana(mana);
        w.set_known([RETURN.to_string(), LONG.to_string()].into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

/// Gives the wizard a city, with or without the fortress component. Returns its ID.
fn add_city(s: &mut GameState, fortress: bool) -> u32 {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(WIZARD)));
    if fortress {
        c.insert(FORTRESS.into(), Value::Bool(true));
    }
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City { x: 1, y: 1, c }))
    })
    .unwrap();
    id
}

fn cast(s: &mut GameState, spell: &str) -> Result<(), Reject> {
    s.apply(&Command::SpellCast {
        wizard: WIZARD,
        spell: spell.into(),
        extra_mana: 0,
    })
    .map(|_| ())
}

fn turn(s: &mut GameState) -> Vec<(EventKind, Visibility)> {
    let cat = catalogue();
    transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain()))
        .unwrap()
        .0
}

fn has_fortress(s: &GameState, city: u32) -> bool {
    s.cities
        .get(&mysteries_std::ids::CityId(city))
        .is_some_and(|c| mysteries_core::cities::is_fortress(c, FORTRESS))
}

#[test]
fn losing_the_fortress_city_banishes_and_only_the_return_can_be_cast() {
    let mut s = game(points_for_skill(20), 100);
    add_city(&mut s, false);
    assert!(
        is_banished(&s, WizardId(WIZARD)),
        "a city but no fortress is banished"
    );
    assert!(!is_eliminated(&s, WizardId(WIZARD)));
    // AT-MAG-13: a banished wizard can cast only the return spell.
    assert_eq!(cast(&mut s, LONG), Err(Reject::Banished(LONG.into())));
    assert_eq!(cast(&mut s, RETURN), Ok(()));
}

#[test]
fn a_wizard_with_its_fortress_is_not_banished() {
    let mut s = game(points_for_skill(20), 100);
    add_city(&mut s, true);
    assert!(!is_banished(&s, WizardId(WIZARD)));
    assert_eq!(cast(&mut s, LONG), Ok(()));
}

#[test]
fn the_return_spell_starts_on_its_own_and_restores_the_fortress() {
    let mut s = game(points_for_skill(20), 100);
    let city = add_city(&mut s, false);
    // A long spell was in progress before the banishment: the return replaces it.
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(WIZARD));
        w.set_casting(Some(LONG.into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let events = turn(&mut s);
    assert!(
        events.iter().any(|(e, _)| matches!(
            e,
            EventKind::SpellCastDone { spell, .. } if spell == RETURN
        )),
        "the return spell completes this turn: {events:?}"
    );
    assert!(
        has_fortress(&s, city),
        "the fortress is back in the chosen city"
    );
    assert!(!is_banished(&s, WizardId(WIZARD)));
}

#[test]
fn a_legacy_false_or_int_fortress_marker_is_read_correctly() {
    let mut s = game(points_for_skill(20), 100);
    let city = add_city(&mut s, false);
    let set = |s: &mut GameState, v: Value| {
        transact(s, |tx| {
            mysteries_core::state::CityWriter::new(tx, mysteries_std::ids::CityId(city))
                .set_component(FORTRESS.into(), v);
            Ok::<(), Reject>(())
        })
        .unwrap();
    };
    set(&mut s, Value::Bool(false));
    assert!(
        is_banished(&s, WizardId(WIZARD)),
        "Bool(false) is no fortress"
    );
    set(&mut s, Value::Int(0));
    assert!(is_banished(&s, WizardId(WIZARD)), "Int(0) is no fortress");
    set(&mut s, Value::Int(1));
    assert!(
        !is_banished(&s, WizardId(WIZARD)),
        "legacy Int(1) still counts"
    );
    set(&mut s, Value::Bool(true));
    assert!(!is_banished(&s, WizardId(WIZARD)));
}

#[test]
fn banishing_wizard_with_open_spell_target_closes_decision() {
    let mut s = game(points_for_skill(20), 100);
    let fortress = add_city(&mut s, true);
    let _other = add_city(&mut s, false);
    // Open a spell.target decision for LONG while WIZARD is casting LONG.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(WIZARD)).set_casting(Some(LONG.into()));
        mysteries_core::targeting::open_for_cast(
            tx,
            SeatId(0),
            WizardId(WIZARD),
            LONG,
            mysteries_core::targeting::TargetRule::parse("wizard").unwrap(),
            None,
        )?;
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(mysteries_core::targeting::is_awaiting(&s, WizardId(WIZARD)));

    // Add a rival wizard (ID 2) to capture the fortress and banish WIZARD.
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    let rival = s
        .wizards
        .iter()
        .find(|(id, _)| id.0 != WIZARD)
        .map(|(id, _)| *id)
        .unwrap();
    s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(1),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SetOption {
            wizard: rival.0,
            option: mysteries_core::options::RAZE_CITY.into(),
            value: mysteries_core::options::OptionValue::Bool(false),
        },
    })
    .unwrap();
    transact(&mut s, |tx| {
        mysteries_core::conquest::begin(tx, mysteries_std::ids::CityId(fortress), rival)?;
        Ok::<(), Reject>(())
    })
    .unwrap();

    assert!(is_banished(&s, WizardId(WIZARD)));
    assert!(
        !mysteries_core::targeting::is_awaiting(&s, WizardId(WIZARD)),
        "open spell.target decision must be closed on banishment"
    );
    assert!(s.decisions.iter().next().is_none());
}

#[test]
fn banishing_wizard_clears_extra_mana_for_return_spell() {
    let mut s = game(points_for_skill(20), 100);
    let fortress = add_city(&mut s, true);
    let _other = add_city(&mut s, false);

    // Start casting LONG with extra_mana = 500.
    s.apply(&Command::SpellCast {
        wizard: WIZARD,
        spell: LONG.into(),
        extra_mana: 500,
    })
    .unwrap();
    assert_eq!(mysteries_core::magic::extra_mana(&s, WIZARD), 500);

    // Capture the fortress with a rival wizard to banish WIZARD.
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    let rival = s
        .wizards
        .iter()
        .find(|(id, _)| id.0 != WIZARD)
        .map(|(id, _)| *id)
        .unwrap();
    s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(1),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SetOption {
            wizard: rival.0,
            option: mysteries_core::options::RAZE_CITY.into(),
            value: mysteries_core::options::OptionValue::Bool(false),
        },
    })
    .unwrap();
    transact(&mut s, |tx| {
        mysteries_core::conquest::begin(tx, mysteries_std::ids::CityId(fortress), rival)?;
        Ok::<(), Reject>(())
    })
    .unwrap();

    assert!(is_banished(&s, WizardId(WIZARD)));
    assert_eq!(
        mysteries_core::magic::extra_mana(&s, WIZARD),
        0,
        "extra_mana from interrupted spell must be cleared on banishment"
    );
    assert_eq!(
        s.wizards.get(&WizardId(WIZARD)).unwrap().casting.as_deref(),
        Some(RETURN)
    );
}
