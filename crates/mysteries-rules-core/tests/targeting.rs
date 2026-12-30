//! T-083a: overland spell targeting (MAG-10; AT-MAG-10 as a mechanic form on neutral test
//! content). The cast opens a target prompt; the seat's answer is checked by `mysteries_core::targeting`.

use mysteries_core::state::{City, GameState, SeatController, WizardWriter, OWNER};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_rules_core::overland::CastCosts;
use mysteries_rules_core::overland::{self, spell_casting_phase};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const LIFE: &str = "core:realm/life";
const ME: u32 = 1;
const RIVAL: u32 = 2;

fn spell(id: &str, target: Option<&str>) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(10),
        target: target.map(|t| TargetRule::parse(t).unwrap()),
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell("life/own-city", Some("own-city")),
            spell("life/any-city", Some("city")),
            spell("life/short", None),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

struct Game {
    s: GameState,
    enemy_city: u32,
    own_city: u32,
}

/// Two wizards on two seats, with 100 mana and a skill of 20 for `ME`, who knows `known`. The
/// rival owns one city and `ME` owns another.
fn game(known: &[&str]) -> Game {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    for (seat, wizard) in [(0, ME), (1, RIVAL)] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
        assert_eq!(s.wizards.iter().last().map(|(w, _)| w.0), Some(wizard));
    }
    let known: Vec<String> = known.iter().map(|k| k.to_string()).collect();
    let ((enemy_city, own_city), _) = transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(ME));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known(known.into_iter().collect());
        let mut city = |owner: u32, x: u16| {
            let mut c = mysteries_core::state::Components::new();
            c.insert(OWNER.into(), Value::Int(i64::from(owner)));
            tx.create_city(City { x, y: 5, c })
        };
        Ok::<_, Reject>((city(RIVAL, 5), city(ME, 9)))
    })
    .unwrap();
    Game {
        s,
        enemy_city,
        own_city,
    }
}

fn cast(s: &mut GameState, spell: &str) {
    s.apply(&Command::SpellCast {
        wizard: ME,
        spell: spell.into(),
        extra_mana: 0,
    })
    .unwrap();
}

/// Runs one turn of the casting phase and returns the decision the cast opened, if any.
fn turn(s: &mut GameState) -> Option<u32> {
    let cat = catalogue();
    let (events, _) = transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
    events.iter().find_map(|(kind, _)| match kind {
        EventKind::DecisionRequired { decision, .. } => Some(*decision),
        _ => None,
    })
}

fn decide(s: &mut GameState, decision: u32, option: &str) -> Result<Vec<EventKind>, Reject> {
    s.apply(&Command::Decide {
        decision,
        option: option.into(),
    })
    .map(|out| out.events.into_iter().map(|e| e.kind).collect())
}

#[test]
fn at_mag_10_own_city_only_refuses_an_enemy_city_and_accepts_an_own_city() {
    let Game {
        mut s,
        enemy_city,
        own_city,
    } = game(&["life/own-city"]);
    cast(&mut s, "life/own-city");
    let decision = turn(&mut s).expect("a finished targeted cast asks for a target");

    let before = s.hash();
    assert_eq!(
        decide(&mut s, decision, &format!("city:{enemy_city}")),
        Err(Reject::InvalidOption(format!("city:{enemy_city}")))
    );
    assert_eq!(s.hash(), before, "a refused target changes nothing");
    assert_eq!(
        s.wizards.get(&WizardId(ME)).unwrap().casting.as_deref(),
        Some("life/own-city")
    );

    let events = decide(&mut s, decision, &format!("city:{own_city}")).unwrap();
    assert!(events.iter().any(|kind| matches!(
        kind,
        EventKind::SpellCastDone { wizard: ME, spell } if spell == "life/own-city"
    )));
    assert_eq!(s.wizards.get(&WizardId(ME)).unwrap().casting, None);
}

#[test]
fn a_kind_the_rule_does_not_name_is_refused() {
    let Game {
        mut s, own_city, ..
    } = game(&["life/any-city"]);
    cast(&mut s, "life/any-city");
    let decision = turn(&mut s).unwrap();
    assert!(decide(&mut s, decision, &format!("unit:{own_city}")).is_err());
    assert!(decide(&mut s, decision, &format!("wizard:{RIVAL}")).is_err());
    assert!(decide(&mut s, decision, "city:99").is_err());
    assert!(decide(&mut s, decision, &format!("city:{own_city}")).is_ok());
}

#[test]
fn the_empty_answer_cancels_and_keeps_the_mana_spent() {
    let Game { mut s, .. } = game(&["life/own-city"]);
    cast(&mut s, "life/own-city");
    let decision = turn(&mut s).unwrap();
    let events = decide(&mut s, decision, "").unwrap();
    assert!(events.iter().any(|kind| matches!(
        kind,
        EventKind::SpellCastCancelled {
            wizard: ME,
            spent: 10,
            ..
        }
    )));
    let row = s.wizards.get(&WizardId(ME)).unwrap();
    assert_eq!(row.casting, None);
    assert_eq!(row.mana, 90);
}

#[test]
fn a_waiting_prompt_is_not_asked_again_and_cancel_closes_it() {
    let Game { mut s, .. } = game(&["life/own-city"]);
    cast(&mut s, "life/own-city");
    let decision = turn(&mut s).unwrap();
    assert_eq!(turn(&mut s), None, "no second prompt while one is open");
    s.apply(&Command::SpellCancel { wizard: ME }).unwrap();
    assert_eq!(
        decide(&mut s, decision, ""),
        Err(Reject::UnknownDecision(decision))
    );
}

#[test]
fn an_untargeted_spell_asks_nothing() {
    let Game { mut s, .. } = game(&["life/short"]);
    cast(&mut s, "life/short");
    assert_eq!(turn(&mut s), None);
    assert_eq!(s.wizards.get(&WizardId(ME)).unwrap().casting, None);
}
