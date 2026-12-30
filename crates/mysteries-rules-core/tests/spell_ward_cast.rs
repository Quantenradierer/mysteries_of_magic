//! T-240: the Spell Ward cast sets the city's ward realm, and a targeted city curse of that realm
//! is refused by `spell.beforeCast` (MAG-16, design).

use mysteries_core::state::{City, GameState, SeatController, TargetRef, WizardWriter, OWNER};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_rules_core::defense::{ward_realm, SPELL_WARD};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const REALM: &str = "core:realm/life";
const ME: u32 = 1;
const CURSE: &str = "test/curse";
const BLESSING: &str = "test/other-realm-curse";

fn spell(id: &str, target: &str) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: REALM.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(10),
        target: Some(TargetRule::parse(target).unwrap()),
        global: false,
        enchantment: true,
        upkeep: Some(1),
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell(SPELL_WARD, "own-city"),
            spell(CURSE, "city"),
            spell(BLESSING, "city"),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

fn game() -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().spell_realms.insert(CURSE.into(), 2);
    s.ruleset_mut().spell_realms.insert(BLESSING.into(), 3);
    let (city, _) = transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(ME));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known([SPELL_WARD.to_string(), CURSE.into(), BLESSING.into()].into());
        let mut c = mysteries_core::state::Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(ME)));
        Ok::<_, Reject>(tx.create_city(City { x: 5, y: 5, c }))
    })
    .unwrap();
    (s, city)
}

fn cast_and_answer(s: &mut GameState, spell: &str, option: &str) -> Result<Vec<EventKind>, Reject> {
    s.apply(&Command::SpellCast {
        wizard: ME,
        spell: spell.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    let (events, _) = transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
    let decision = events
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::DecisionRequired { decision, .. } => Some(*decision),
            _ => None,
        })
        .expect("a target prompt");
    s.apply(&Command::Decide {
        decision,
        option: option.into(),
    })
    .map(|out| out.events.into_iter().map(|e| e.kind).collect())
}

fn enchanted(s: &GameState, record: &str) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.record == record && matches!(e.target, TargetRef::City(_)))
}

#[test]
fn a_warded_city_refuses_a_matching_realm_curse_and_takes_another_realm() {
    let (mut s, city) = game();
    cast_and_answer(&mut s, SPELL_WARD, &format!("city:{city}/realm:2")).unwrap();
    assert_eq!(ward_realm(&s, CityId(city)), Some(2));
    assert!(enchanted(&s, SPELL_WARD));

    let events = cast_and_answer(&mut s, CURSE, &format!("city:{city}")).unwrap();
    assert!(events
        .iter()
        .any(|k| matches!(k, EventKind::SpellCastCancelled { spell, .. } if spell == CURSE)));
    assert!(
        !enchanted(&s, CURSE),
        "the warded realm's curse made no row"
    );
    assert_eq!(s.wizards.get(&WizardId(ME)).unwrap().casting, None);

    let events = cast_and_answer(&mut s, BLESSING, &format!("city:{city}")).unwrap();
    assert!(events
        .iter()
        .any(|k| matches!(k, EventKind::SpellCastDone { spell, .. } if spell == BLESSING)));
    assert!(enchanted(&s, BLESSING));
}

#[test]
fn a_ward_answer_must_name_a_realm() {
    let (mut s, city) = game();
    assert_eq!(
        cast_and_answer(&mut s, SPELL_WARD, &format!("city:{city}")),
        Err(Reject::InvalidOption(format!("city:{city}")))
    );
    assert_eq!(ward_realm(&s, CityId(city)), None);
}
