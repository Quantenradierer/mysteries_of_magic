//! T-095a: an AI wizard's relations reach a seat only for the seat's own wizard, the mood meter
//! (DIP-02). Relations toward other AIs stay out of every other seat's view.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::state::{Relation, RuleProfile, TableKey, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::GameState;
use mysteries_session::view::{project, ViewScope};
use mysteries_std::ids::{SeatId, WizardId};

const HUMAN_A: WizardId = WizardId(1);
const HUMAN_B: WizardId = WizardId(2);
const AI: WizardId = WizardId(3);

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

/// Two humans (seats 0 and 1) and one AI (seat 2) that keeps a relation toward each human.
fn game() -> GameState {
    let mut s = GameState::new(7, 4, 4);
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Human));
        tx.create_wizard(wizard(2, RuleProfile::Ai));
        Ok(())
    })
    .unwrap();
    transact(&mut s, |tx| {
        let relation = |dp| Relation {
            dp,
            base: 0,
            initialised: true,
            ..Relation::default()
        };
        let relations = BTreeMap::from([(HUMAN_A, relation(12)), (HUMAN_B, relation(-7))]);
        WizardWriter::new(tx, AI).set_relations(relations);
        Ok(())
    })
    .unwrap();
    s
}

/// The keys of the AI's relations as one scope sees them, or `None` if the AI row is not in view.
fn relations_seen(s: &GameState, scope: ViewScope) -> Option<BTreeSet<WizardId>> {
    let view = project(s, scope);
    let key = postcard::to_allocvec(&AI).unwrap();
    let row = view.entities.get(&(TableKey::Wizards, key))?;
    let w: Wizard = postcard::from_bytes(row).unwrap();
    Some(w.relations.keys().copied().collect())
}

#[test]
fn a_seat_sees_only_the_mood_toward_its_own_wizard() {
    let s = game();
    assert_eq!(
        relations_seen(&s, ViewScope::Seat(SeatId(0))),
        Some(BTreeSet::from([HUMAN_A]))
    );
    assert_eq!(
        relations_seen(&s, ViewScope::Seat(SeatId(1))),
        Some(BTreeSet::from([HUMAN_B]))
    );
}

#[test]
fn an_observer_sees_every_relation() {
    let s = game();
    assert_eq!(
        relations_seen(&s, ViewScope::All),
        Some(BTreeSet::from([HUMAN_A, HUMAN_B]))
    );
}

#[test]
fn a_seat_with_no_wizard_sees_no_relation() {
    let s = game();
    assert_eq!(
        relations_seen(&s, ViewScope::Seat(SeatId(5))),
        Some(BTreeSet::new())
    );
}
