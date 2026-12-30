//! Encounter sites in play (T-063a; AT-WLD-11, AT-WLD-12, WLD-16 to WLD-18, WLD-33 to WLD-37;
//! design to design). Guardians are placed by `encounter_sites::place`, then the game is played
//! through real commands: the enter prompt, the site battle, clearing and payment.
use crate::common::{profile, run, spawn, t, wizard_of};

use mysteries_core::encounter::{ENCOUNTER_KIND, GUARDIANS_KEY, NO, YES};
use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::{HeroRandom, Ruleset};
use mysteries_core::state::{Components, SeatController, Site, Unit};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_rules_core::encounter::{paid, Creature, Draw, Formula, Reward};
use mysteries_rules_core::encounter_sites::{
    self, GuardianSpec, GuardianTables, BUDGET_KEY, REALM_KEY, TREASURE_KEY,
};
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_rules_core::site_mapgen::KIND_KEY;
use mysteries_std::ids::{BattleId, DecisionId, SeatId, UnitId};
use mysteries_std::value::Value;

const PLAIN: u8 = 0;
const SITE_KIND: &str = "test:site/lair";
const DEATH: &str = "test:realm/death";
const GHOUL: &str = "test:unit/ghoul";

/// Plains cost one half point a step and the field gives each stack 60 points.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        max_heroes: 6,
        prisoner_heroes: vec!["test:unit/prisoner".to_string()],
        unit_abilities: [(
            "test:unit/prisoner".to_string(),
            vec!["test:ability/leadership".to_string()],
        )]
        .into_iter()
        .collect(),
        hero_random: [(
            "test:unit/prisoner".to_string(),
            HeroRandom {
                table: vec![
                    "test:ability/might".to_string(),
                    "test:ability/sage".to_string(),
                ],
                picks: 1,
            },
        )]
        .into_iter()
        .collect(),
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        xp_per_kill: 2,
        unit_type_key: UNIT_TYPE.into(),
        ..Default::default()
    }
}

/// Two seats with a wizard each, the core rules installed, on a 60 × 40 map.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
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
    s
}

/// Sets one integer component on a unit through the debug command.
/// A combat profile: figures, hit points, melee and defence.
/// One realm, one creature of 200 gold, a guardian budget of 1,000 at a 125% factor (Impossible,
/// index 4). The pool always buys a group, and the treasure is always above the minimum.
fn tables() -> GuardianTables {
    GuardianTables {
        difficulty: 4,
        creatures: vec![Creature {
            id: GHOUL.into(),
            realm: DEATH.into(),
            cost: 200,
        }],
        kinds: vec![GuardianSpec {
            kind: SITE_KIND.into(),
            budget: Formula {
                base: 1000,
                step: 0,
                sides: 1,
            },
            realms: vec![(DEATH.into(), 1)],
            treasure: vec![(Draw::Gold, 3), (Draw::Mana, 1)],
            first_spell: None,
            first_spell_die: None,
            lunarius_budget: None,
            book_realm: None,
        }],
    }
}

/// A site of the test kind on `tile`, with its guardians and treasure record placed on it. Returns
/// the site's ID.
fn place_site(s: &mut GameState, tile: TileRef) -> mysteries_std::ids::SiteId {
    place_with_tables(s, &tables(), tile)
}

fn place_with_tables(
    s: &mut GameState,
    tables: &GuardianTables,
    tile: TileRef,
) -> mysteries_std::ids::SiteId {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(KIND_KEY.into(), Value::Text(SITE_KIND.into()));
        let id = tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })?;
        encounter_sites::place(tx, tables, SITE_KIND, None, id, tile, false)
            .map_err(|_| Reject::OutOfBounds)?;
        Ok(id)
    })
    .map(|(id, _)| id)
    .expect("the site is placed")
}

/// Removes every guardian on `tile` but one, and gives that one a single hit point. The record
/// keeps what was drawn; the fight is then one strike.
fn leave_one_guardian(s: &mut GameState, tile: TileRef) -> u32 {
    let guards: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(_, u)| u.owner.is_none() && u.x == tile.x && u.y == tile.y)
        .map(|(id, _)| *id)
        .collect();
    assert!(!guards.is_empty(), "placement put guardians on the site");
    for id in &guards[1..] {
        transact(s, |tx| {
            tx.remove::<Unit>(id);
            Ok(())
        })
        .unwrap();
    }
    let keep = guards[0].0;
    profile(s, keep, 1, 1, 0, 0);
    keep
}

fn decision_of(out: &Outcome) -> DecisionId {
    out.events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(DecisionId(*decision))
            }
            _ => None,
        })
        .expect("a move onto guardians opens the enter prompt")
}

fn battle_of(out: &Outcome) -> Option<BattleId> {
    out.events.iter().find_map(|e| match &e.kind {
        EventKind::BattleStarted { battle, .. } => Some(BattleId(*battle)),
        _ => None,
    })
}

#[test]
fn the_guardians_stand_on_the_site_without_an_owner_and_the_record_is_stored() {
    // WLD-16, WLD-33, WLD-34: owner-less units on the tile; budget and realm as components.
    let mut s = game();
    let tile = t(20, 20);
    let site = place_site(&mut s, tile);
    let guards: Vec<&Unit> = s
        .units
        .iter()
        .filter(|(_, u)| (u.x, u.y) == (tile.x, tile.y))
        .map(|(_, u)| u)
        .collect();
    assert!(!guards.is_empty());
    assert!(guards.iter().all(|u| u.owner.is_none()));
    let row = s.sites.get(&site).unwrap();
    assert_eq!(
        row.c.get(BUDGET_KEY),
        Some(&Value::Int(1250)),
        "1000 × 125%"
    );
    assert_eq!(row.c.get(REALM_KEY), Some(&Value::Text(DEATH.into())));
    assert!(matches!(row.c.get(TREASURE_KEY), Some(Value::List(_))));
}

#[test]
fn at_wld_11_the_prompt_names_the_guardians_no_cancels_and_yes_starts_the_battle() {
    let mut s = game();
    let tile = t(5, 5);
    place_site(&mut s, tile);
    let keep = leave_one_guardian(&mut s, tile);
    let a = spawn(&mut s, 0, 3, 5);
    profile(&mut s, a, 1, 1, 90, 0);

    // The stack walks to (4, 5) and stops; the last step onto the guardians is the prompt.
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), tile],
        },
    )
    .unwrap();
    assert!(battle_of(&out).is_none(), "no battle before the answer");
    let decision = decision_of(&out);
    let row = s.decisions.get(&decision).unwrap();
    assert_eq!(row.options, vec![NO.to_string(), YES.to_string()]);
    assert_eq!(row.default, NO);
    assert_eq!(
        row.c.get(GUARDIANS_KEY),
        Some(&Value::List(vec![Value::Text(GHOUL.into())])),
        "the prompt names the guardians"
    );

    // No cancels: the stack stays where it stopped and nothing is fought.
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision: decision.0,
            option: NO.into(),
        },
    )
    .unwrap();
    assert!(battle_of(&out).is_none());
    assert!(s.decisions.get(&decision).is_none());
    assert!(s.battles.iter().next().is_none());
    assert_eq!(s.units.get(&UnitId(a)).map(|u| (u.x, u.y)), Some((4, 5)));
    assert!(s.units.get(&UnitId(keep)).is_some());

    // Yes starts the battle; the guardians side has no seat, so the neutral AI plays its turn
    // (T-809a) and then the attacker acts.
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), tile],
        },
    )
    .unwrap();
    let decision = decision_of(&out);
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision: decision.0,
            option: YES.into(),
        },
    )
    .unwrap();
    let battle = battle_of(&out).expect("yes starts the battle");
    // T-809a + the guardians side has no seat, so the neutral AI plays its turn: the
    // guardian walks at the attacker and strikes it, and the counter-attack cuts it down for
    // good — it is no longer written back over the melee rule's damage. The battle ends with
    // the attacker winning.
    assert!(
        out.events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleActed { battle: b, .. } if b == battle.0)),
        "the guardian took its turn instead of being skipped"
    );
    assert!(
        out.events.iter().any(|e| matches!(
            e.kind,
            EventKind::BattleEnded {
                winner: Some(1),
                ..
            }
        )),
        "the counter-attack kills the guardian and the attacker wins"
    );
    assert!(
        s.battles.iter().next().is_none(),
        "the ended battle is gone"
    );
    assert!(
        s.units.get(&UnitId(keep)).is_none(),
        "the guardian stays dead"
    );
}

#[test]
fn ac_wld_12_clearing_pays_the_stored_record_and_opens_the_site() {
    let mut s = game();
    let tile = t(5, 5);
    let site = place_site(&mut s, tile);
    let record = match s.sites.get(&site).unwrap().c.get(TREASURE_KEY) {
        Some(v) => v.clone(),
        None => panic!("a record is stored"),
    };
    let (gold, mana) = stored_paid(&record);
    assert!(gold + mana >= 50, "the record is above the minimum");
    let keep = leave_one_guardian(&mut s, tile);
    let a = spawn(&mut s, 0, 3, 5);
    profile(&mut s, a, 1, 1, 90, 0);
    let before = s.wizards.get(&wizard_of(&s, 0)).unwrap().clone();

    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), tile],
        },
    )
    .unwrap();
    let decision = decision_of(&out);
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision: decision.0,
            option: YES.into(),
        },
    )
    .unwrap();
    let battle = battle_of(&out).expect("yes starts the battle");
    // the guardian plays its turn under the neutral AI, strikes the attacker and is cut
    // down by the counter-attack for good; the attacker wins the battle on the spot, and the
    // clearing pays the record as any win does.
    let won = out.events.iter().find_map(|e| match &e.kind {
        EventKind::BattleEnded {
            battle: b, winner, ..
        } if *b == battle.0 => Some(*winner),
        _ => None,
    });
    assert_eq!(won, Some(Some(wizard_of(&s, 0).0)), "the attacker wins");
    assert!(
        s.sites.get(&site).unwrap().c.contains_key(CLEARED),
        "the site is cleared"
    );

    let after = s.wizards.get(&wizard_of(&s, 0)).unwrap();
    assert_eq!(
        after.gold - before.gold,
        gold as i64,
        "gold equals the record"
    );
    assert_eq!(
        after.mana - before.mana,
        mana as i64,
        "mana equals the record"
    );
    assert_eq!(
        s.sites.get(&site).unwrap().c.get(TREASURE_KEY),
        Some(&record),
        "the record stays on the site"
    );
    assert!(
        s.units.get(&UnitId(keep)).is_none(),
        "the guardian stays dead"
    );
}

/// Gold and mana of a stored record, read the way clearing reads it.
fn stored_paid(record: &Value) -> (u64, u64) {
    let Value::List(items) = record else {
        panic!("a record is a list");
    };
    let rewards: Vec<Reward> = items
        .iter()
        .filter_map(|item| match item {
            Value::Map(m) => match m.get("kind") {
                Some(Value::Text(k)) if k == "gold" => match m.get("amount") {
                    Some(Value::Int(n)) => Some(Reward::Gold(*n as u64)),
                    _ => None,
                },
                Some(Value::Text(k)) if k == "mana" => match m.get("amount") {
                    Some(Value::Int(n)) => Some(Reward::Mana(*n as u64)),
                    _ => None,
                },
                _ => None,
            },
            _ => None,
        })
        .collect();
    paid(&rewards)
}

// --- WLD-37: the book reward ----------------------------------------------------------------

const LIFE_R: &str = "core:realm/life";
const DEATH_R: &str = "core:realm/death";

/// A site on `tile` whose record holds only one book, guarded by `realm`.
fn book_site(s: &mut GameState, tile: TileRef, realm: &str) -> mysteries_std::ids::SiteId {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(realm.into()));
        let mut book = std::collections::BTreeMap::new();
        book.insert("kind".to_string(), Value::Text("book".into()));
        book.insert("count".to_string(), Value::Int(1));
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(book)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .map(|(id, _)| id)
    .expect("the site is made")
}

fn prisoner_site(s: &mut GameState, tile: TileRef) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(DEATH_R.into()));
        let mut prisoner = std::collections::BTreeMap::new();
        prisoner.insert("kind".to_string(), Value::Text("prisoner".into()));
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(prisoner)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .expect("the site is made");
}

fn fill_stack(s: &mut GameState, wizard: mysteries_std::ids::WizardId, tile: TileRef, n: usize) {
    transact(s, |tx| {
        for _ in 0..n {
            let mut c = Components::new();
            c.insert(UNIT_TYPE.into(), Value::Text("test:unit/filler".into()));
            tx.create_unit(Unit {
                x: tile.x,
                y: tile.y,
                c,
                owner: Some(wizard),
                moves_left: 0,
            });
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
}

#[test]
fn a_cleared_prisoner_site_frees_a_hero_for_the_winner() {
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    fill_stack(&mut s, wizard, tile, 2);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 1, "the prisoner joins the winner");
    assert_eq!(
        mysteries_rules_core::heroes::stack_size(&s, wizard, tile),
        3
    );
}

#[test]
fn a_freed_prisoner_has_its_fixed_and_random_abilities() {
    use mysteries_rules_core::experience::ABILITIES;
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    fill_stack(&mut s, wizard, tile, 2);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 1);
    let hero = s
        .units
        .iter()
        .map(|(_, u)| u)
        .find(|u| {
            u.owner == Some(wizard) && u.c.contains_key(mysteries_rules_core::combat::HERO)
        })
        .expect("the hero is held");
    let Some(Value::List(abilities)) = hero.c.get(ABILITIES) else {
        panic!("the hero has an ability list");
    };
    let stored: Vec<&str> = abilities
        .iter()
        .map(|a| match a {
            Value::Text(t) => t.as_str(),
            _ => panic!("ability IDs are text"),
        })
        .collect();
    assert_eq!(
        stored.len(),
        1,
        "only the random pick is stored in ABILITIES when fixed is in unit_abilities"
    );
    let held = mysteries_rules_core::experience::held_abilities(&s, hero);
    assert_eq!(held.len(), 2, "one fixed and one random ability");
    assert_eq!(held[0], "test:ability/leadership");
    assert!(
        held[1] == "test:ability/might" || held[1] == "test:ability/sage",
        "the random pick comes from the record's table, got {}",
        held[1]
    );
}

#[test]
fn a_prisoner_is_lost_when_the_stack_is_full() {
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    fill_stack(&mut s, wizard, tile, 9);
    let units = s.units.len();
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 0);
    assert_eq!(s.units.len(), units, "a full stack gains nothing");
}

#[test]
fn a_prisoner_whose_fame_need_is_unmet_is_not_freed() {
    use mysteries_core::ruleset::HeroRequirement;
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    // Cost 300 needs fame (300 - 100) / 10 = 20; the wizard has none.
    s.ruleset_mut().hero_requirements.insert(
        "test:unit/prisoner".to_string(),
        HeroRequirement {
            cost: 300,
            books: Default::default(),
        },
    );
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 0);

    // With enough fame the same hero is freed.
    let mut s = game();
    s.ruleset_mut().hero_requirements.insert(
        "test:unit/prisoner".to_string(),
        HeroRequirement {
            cost: 300,
            books: Default::default(),
        },
    );
    let wizard = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        let mut w = tx.state().wizards.get(&wizard).unwrap().clone();
        w.fame = 20;
        tx.update::<mysteries_core::state::Wizard, _>(&wizard, |row| *row = w);
        Ok::<(), Reject>(())
    })
    .unwrap();
    prisoner_site(&mut s, tile);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 1);
}

#[test]
fn a_prisoner_needing_books_the_wizard_lacks_is_not_freed() {
    use mysteries_core::ruleset::HeroRequirement;
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    s.ruleset_mut().hero_requirements.insert(
        "test:unit/prisoner".to_string(),
        HeroRequirement {
            cost: 100,
            books: [("core:realm/life".to_string(), 1)]
                .into_iter()
                .collect(),
        },
    );
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 0);
}

#[test]
fn a_prisoner_is_lost_at_the_hero_limit_read_from_the_ruleset() {
    use mysteries_rules_core::heroes::held_heroes;
    let mut s = game();
    s.ruleset_mut().max_heroes = 0;
    let wizard = wizard_of(&s, 0);
    let tile = t(5, 5);
    prisoner_site(&mut s, tile);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert_eq!(held_heroes(&s, wizard), 0);
}

fn give_books_to(s: &mut GameState, wizard: mysteries_std::ids::WizardId, books: &[(&str, i64)]) {
    transact(s, |tx| {
        let mut w = mysteries_core::state::WizardWriter::new(tx, wizard);
        let map: std::collections::BTreeMap<String, i64> =
            books.iter().map(|(r, n)| (r.to_string(), *n)).collect();
        w.set_books(map.values().sum());
        w.set_realm_books(map);
        Ok(())
    })
    .unwrap();
}

#[test]
fn at_wld_22_a_book_reward_is_of_the_site_realm_and_never_death_for_a_life_wizard() {
    for seed in 0..12u64 {
        let mut s = game();
        let wizard = wizard_of(&s, 0);
        give_books_to(&mut s, wizard, &[(LIFE_R, 2)]);
        let tile = t(5, 5);
        book_site(&mut s, tile, DEATH_R);
        let before = s.wizards.get(&wizard).unwrap().clone();
        // Different draws per game: advance the stream with a few rolls first.
        for _ in 0..seed {
            run(&mut s, 0, Command::Roll { sides: 6 }).unwrap();
        }
        transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
        let after = s.wizards.get(&wizard).unwrap();
        assert_eq!(after.realm_books.get(DEATH_R), None, "no Death book");
        assert_eq!(after.books, before.books + 1, "one book is given");
        assert_eq!(after.realm_books.values().sum::<i64>(), after.books);
        assert_eq!(after.gold, before.gold, "no gold");
        assert_eq!(after.power, before.power, "no mana");
    }
}

#[test]
fn a_book_reward_without_a_clash_is_of_the_site_realm_and_grows_the_pool() {
    use mysteries_rules_core::spells::{
        RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec,
    };
    let mut s = game();
    let spells = (0..4)
        .map(|i| SpellSpec {
            category: String::new(),
            id: format!("death/c{i}"),
            realm: DEATH_R.into(),
            rarity: Rarity::Common,
            research_cost: Some(10),
            overland_cost: None,
            target: None,
            global: false,
            enchantment: false,
            upkeep: None,
        })
        .collect();
    let catalogue = SpellCatalogue::new(SpellContent {
        spells,
        rows: vec![
            RankRow {
                books: 1,
                counts: [1, 0, 0, 0],
                starts: [0; 4],
            },
            RankRow {
                books: 2,
                counts: [2, 0, 0, 0],
                starts: [0; 4],
            },
        ],
    })
    .unwrap();
    mysteries_rules_core::research::install(&mut s, catalogue);
    let wizard = wizard_of(&s, 0);
    give_books_to(&mut s, wizard, &[(DEATH_R, 1)]);
    transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wizard)
            .set_learnable(["death/c0".to_string()].into_iter().collect());
        Ok(())
    })
    .unwrap();
    let tile = t(5, 5);
    book_site(&mut s, tile, DEATH_R);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    let after = s.wizards.get(&wizard).unwrap();
    assert_eq!(after.realm_books.get(DEATH_R), Some(&2));
    assert_eq!(after.books, 2);
    assert_eq!(after.learnable.len(), 2, "the second book adds a spell");
    assert!(
        after.learnable.contains("death/c0"),
        "the pool never shrinks"
    );
}

/// A book site whose record names its own book realm, apart from the guardians'.
fn table_site(s: &mut GameState, tile: TileRef, book_realm: &str) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(DEATH_R.into()));
        c.insert(
            encounter_sites::BOOK_REALM_KEY.into(),
            Value::Text(book_realm.into()),
        );
        let mut book = std::collections::BTreeMap::new();
        book.insert("kind".to_string(), Value::Text("book".into()));
        book.insert("count".to_string(), Value::Int(1));
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(book)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .expect("the site is made");
}

#[test]
fn a_site_book_realm_overrides_the_guardian_realm() {
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    table_site(&mut s, t(5, 5), LIFE_R);
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert_eq!(
        s.wizards.get(&wizard).unwrap().realm_books.get(LIFE_R),
        Some(&1)
    );
}

#[test]
fn a_uniform_book_realm_gives_colour_realms_and_stays_deterministic() {
    let run_once = || {
        let mut s = game();
        let wizard = wizard_of(&s, 0);
        for _ in 0..12 {
            table_site(&mut s, t(5, 5), encounter_sites::UNIFORM_BOOK_REALM);
        }
        transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
        s.wizards.get(&wizard).unwrap().realm_books.clone()
    };
    let books = run_once();
    assert_eq!(books.values().sum::<i64>(), 12);
    assert!(books.keys().all(|r| r.starts_with("core:realm/")));
    assert!(books.len() > 1, "several realms are reachable: {books:?}");
    assert_eq!(books, run_once());
}

// --- design: the spell reward ------------------------------------------------------------

fn spell_game(books: &[(&str, i64)]) -> (GameState, mysteries_std::ids::WizardId) {
    use mysteries_rules_core::spells::{
        RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec,
    };
    let spec = |id: &str, realm: &str, rarity| SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: realm.into(),
        rarity,
        research_cost: Some(100),
        overland_cost: None,
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    };
    let content = SpellContent {
        spells: vec![
            spec("t:l/c1", LIFE_R, Rarity::Common),
            spec("t:l/c2", LIFE_R, Rarity::Common),
            spec("t:l/u1", LIFE_R, Rarity::Uncommon),
            spec("t:d/c1", DEATH_R, Rarity::Common),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [2, 1, 0, 0],
            starts: [0; 4],
        }],
    };
    let mut s = game();
    mysteries_rules_core::research::install(&mut s, SpellCatalogue::new(content).unwrap());
    let wizard = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        let mut w = mysteries_core::state::WizardWriter::new(tx, wizard);
        w.set_realm_books(books.iter().map(|(r, n)| (r.to_string(), *n)).collect());
        Ok::<_, Reject>(())
    })
    .unwrap();
    (s, wizard)
}

fn spell_site(s: &mut GameState, tile: TileRef, rarity: u64) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(DEATH_R.into()));
        let mut r = std::collections::BTreeMap::new();
        r.insert("kind".to_string(), Value::Text("spell".into()));
        r.insert("rarity".to_string(), Value::Int(rarity as i64));
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(r)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .unwrap();
}

#[test]
fn a_cleared_site_teaches_a_spell_from_a_realm_the_wizard_has_books_in() {
    let (mut s, wizard) = spell_game(&[(LIFE_R, 1)]);
    spell_site(&mut s, t(5, 5), 1);
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    let known = &s.wizards.get(&wizard).unwrap().known;
    assert_eq!(known.len(), 1, "{known:?}");
    assert!(known.iter().all(|k| k.starts_with("t:l/")), "{known:?}");
}

#[test]
fn a_spell_reward_is_lost_when_no_realm_gives_one() {
    let (mut s, wizard) = spell_game(&[]);
    spell_site(&mut s, t(5, 5), 1);
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(s.wizards.get(&wizard).unwrap().known.is_empty());
}

#[test]
fn three_spell_rewards_scan_to_three_different_spells() {
    let (mut s, wizard) = spell_game(&[(LIFE_R, 3)]);
    for _ in 0..3 {
        spell_site(&mut s, t(5, 5), 1);
    }
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert_eq!(s.wizards.get(&wizard).unwrap().known.len(), 3);
}

/// A site whose treasure is one WizardTrait reward.
fn wizard_trait_site(s: &mut GameState, tile: TileRef) {
    wizard_trait_site_picks(s, tile, None);
}

/// A site whose treasure is one WizardTrait reward; `picks` is written only when given (above 1).
fn wizard_trait_site_picks(s: &mut GameState, tile: TileRef, picks: Option<i64>) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(DEATH_R.into()));
        let mut wizard_trait = std::collections::BTreeMap::new();
        wizard_trait.insert("kind".to_string(), Value::Text("wizardTrait".into()));
        if let Some(n) = picks {
            wizard_trait.insert("picks".to_string(), Value::Int(n));
        }
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(wizard_trait)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .expect("the site is made");
}

fn wizard_trait_held(s: &GameState, wizard: mysteries_std::ids::WizardId, id: &str) -> bool {
    matches!(
        s.wizards.get(&wizard).unwrap().options.get(id),
        Some(mysteries_core::options::OptionValue::Bool(true))
    )
}

#[test]
fn a_wizard_trait_reward_gives_a_one_pick_wizard_trait_the_wizard_lacks() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![
            ("core:wizardTrait/alchemy".into(), 1),
            ("core:wizardTrait/lunarias".into(), 3),
            ("core:wizardTrait/tactician".into(), 2),
        ],
    );
    let wizard = wizard_of(&s, 0);
    wizard_trait_site(&mut s, t(5, 5));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(wizard_trait_held(&s, wizard, "core:wizardTrait/alchemy"));
    assert!(!wizard_trait_held(&s, wizard, "core:wizardTrait/lunarias"));
    assert!(!wizard_trait_held(&s, wizard, "core:wizardTrait/tactician"));
    let site = s.sites.iter().next().unwrap().1;
    assert!(
        !site
            .c
            .contains_key(mysteries_rules_core::research::WIZARD_TRAIT_CLAIM_KEY),
        "the claim is removed once paid"
    );
}

#[test]
fn a_wizard_trait_reward_skips_wizard_traits_the_wizard_holds() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![
            ("core:wizardTrait/alchemy".into(), 1),
            ("core:wizardTrait/artificer".into(), 1),
        ],
    );
    let wizard = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wizard).set_option(
            "core:wizardTrait/alchemy".into(),
            mysteries_core::options::OptionValue::Bool(true),
        );
        Ok(())
    })
    .unwrap();
    wizard_trait_site(&mut s, t(5, 5));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(wizard_trait_held(&s, wizard, "core:wizardTrait/artificer"));
}

#[test]
fn a_wizard_trait_reward_is_lost_when_only_lunarias_is_left() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![("core:wizardTrait/lunarias".into(), 3)],
    );
    let wizard = wizard_of(&s, 0);
    wizard_trait_site(&mut s, t(5, 5));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(!wizard_trait_held(&s, wizard, "core:wizardTrait/lunarias"));
}

#[test]
fn a_two_pick_wizard_trait_reward_offers_a_second_pick() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![
            ("core:wizardTrait/alchemy".into(), 1),
            ("core:wizardTrait/artificer".into(), 1),
        ],
    );
    let wizard = wizard_of(&s, 0);
    wizard_trait_site_picks(&mut s, t(5, 5), Some(2));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(wizard_trait_held(&s, wizard, "core:wizardTrait/alchemy"));
    assert!(wizard_trait_held(&s, wizard, "core:wizardTrait/artificer"));
}

#[test]
fn a_two_pick_wizard_trait_ends_a_two_pick_reward() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![
            ("core:wizardTrait/tactician".into(), 2),
            ("core:wizardTrait/alchemy".into(), 1),
        ],
    );
    let wizard = wizard_of(&s, 0);
    wizard_trait_site_picks(&mut s, t(5, 5), Some(2));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    // Taken first, the 2-pick wizard_trait uses both picks; otherwise the 1-pick wizard_trait is the first.
    if wizard_trait_held(&s, wizard, "core:wizardTrait/tactician") {
        assert!(!wizard_trait_held(&s, wizard, "core:wizardTrait/alchemy"));
    } else {
        assert!(wizard_trait_held(&s, wizard, "core:wizardTrait/alchemy"));
    }
}

#[test]
fn a_two_pick_wizard_trait_is_not_given_by_a_one_pick_reward() {
    let mut s = game();
    mysteries_rules_core::research::install_wizard_traits(
        &mut s,
        vec![("core:wizardTrait/tactician".into(), 2)],
    );
    let wizard = wizard_of(&s, 0);
    wizard_trait_site(&mut s, t(5, 5));
    transact(&mut s, |tx| encounter_sites::clear(tx, t(5, 5), wizard)).unwrap();
    assert!(!wizard_trait_held(&s, wizard, "core:wizardTrait/tactician"));
}

#[test]
fn a_wizard_trait_reward_without_picks_is_a_one_pick_reward() {
    let mut s = game();
    let tile = t(5, 5);
    wizard_trait_site_picks(&mut s, tile, None);
    let site = s.sites.iter().next().unwrap().1;
    let v = site.c.get(TREASURE_KEY).unwrap();
    assert_eq!(encounter_sites::wizard_trait_picks(v), 1);
}

/// A site whose treasure record holds one item reward worth `worth`.
fn item_site(s: &mut GameState, tile: TileRef, worth: i64) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(REALM_KEY.into(), Value::Text(DEATH_R.into()));
        let mut reward = std::collections::BTreeMap::new();
        reward.insert("kind".to_string(), Value::Text("item".into()));
        reward.insert("amount".to_string(), Value::Int(worth));
        c.insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(reward)]));
        tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: tile.plane,
            portal_to: None,
            c,
        })
    })
    .expect("the site is made");
}

fn item_rules(cap: u32) -> mysteries_core::items::ItemRules {
    use mysteries_core::items::{ItemRules, PrefabItem};
    let prefab = |record: &str, value: u32, books: i64| PrefabItem {
        record: record.into(),
        powers: vec![],
        value,
        books: if books > 0 {
            [(DEATH_R.to_string(), books)].into()
        } else {
            Default::default()
        },
        ..Default::default()
    };
    ItemRules {
        vault_cap: cap,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: [("test:itemType/sword".to_string(), "weapon".to_string())].into(),
        hero_slots: Default::default(),
        // 100 is below worth/2, 3000 above worth, 600 needs two books, 400 fits.
        prefabs: vec![
            prefab("test:itemType/sword", 100, 0),
            prefab("test:itemType/sword", 400, 0),
            prefab("test:itemType/sword", 600, 2),
            prefab("test:itemType/sword", 3000, 0),
        ],
    }
}

#[test]
fn at_itm_04_a_sites_item_reward_goes_to_the_vault() {
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    s.ruleset_mut().items = Some(item_rules(4));
    let tile = t(5, 5);
    item_site(&mut s, tile, 700);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    let items: Vec<_> = s.items.iter().collect();
    assert_eq!(items.len(), 1, "one item reward gives one item");
    assert_eq!(
        items[0].1.value, 400,
        "only the 400 prefab fits and is allowed"
    );
    assert_eq!(items[0].1.owner, Some(wizard));
    assert_eq!(items[0].1.holder, None, "it waits in the vault");
}

#[test]
fn an_item_reward_at_a_full_vault_asks_where_it_goes() {
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    s.ruleset_mut().items = Some(item_rules(0));
    let tile = t(5, 5);
    item_site(&mut s, tile, 700);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert!(s.items.is_empty(), "no item is made before the answer");
    let (id, d) = s.decisions.iter().next().expect("the vault decision");
    assert_eq!(d.kind, mysteries_core::items::VAULT_KIND);
    let id = id.0;
    s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::Decide {
            decision: id,
            option: "discard".into(),
        },
    })
    .unwrap();
    assert!(s.items.is_empty());
}

#[test]
fn no_prefab_in_the_value_window_gives_no_item() {
    let mut s = game();
    let wizard = wizard_of(&s, 0);
    s.ruleset_mut().items = Some(item_rules(4));
    let tile = t(5, 5);
    item_site(&mut s, tile, 50);
    transact(&mut s, |tx| encounter_sites::clear(tx, tile, wizard)).unwrap();
    assert!(s.items.is_empty());
}

#[test]
fn clearing_one_tower_end_clears_paired_end_and_guardians() {
    let mut s = game();
    let plane = |id: u8| mysteries_map::PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 12,
        height: 12,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = mysteries_map::MapState::new(vec![plane(0), plane(1)]).unwrap();
    let wizard = wizard_of(&s, 0);
    let a = TileRef {
        plane: 0,
        x: 3,
        y: 4,
    };
    let b = TileRef {
        plane: 1,
        x: 3,
        y: 4,
    };
    let (((ea, eb), _), _) = transact(&mut s, |tx| {
        let (ea, eb) = tx.create_portal(a, b)?;
        let mut comp = mysteries_core::state::Components::new();
        comp.insert("core:unit/type".into(), Value::Text("t:guardian".into()));
        tx.create_unit(mysteries_core::state::Unit {
            x: a.x,
            y: a.y,
            c: comp,
            owner: None,
            moves_left: 0,
        });
        Ok(((ea, eb), Vec::<()>::new()))
    })
    .unwrap();

    // Clearing the Solarius end marks both ends cleared.
    transact(&mut s, |tx| encounter_sites::clear(tx, a, wizard)).unwrap();
    assert!(s.sites.get(&ea).unwrap().c.contains_key(CLEARED));
    assert!(
        s.sites.get(&eb).unwrap().c.contains_key(CLEARED),
        "paired tower end on Lunarius must also be marked cleared"
    );
}

#[test]
fn cleared_rewards_reads_paired_portal_treasure_when_cleared_from_lunarius() {
    let mut s = game();
    let plane = |id: u8| mysteries_map::PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 12,
        height: 12,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = mysteries_map::MapState::new(vec![plane(0), plane(1)]).unwrap();
    let wizard = wizard_of(&s, 0);
    let solarius = TileRef {
        plane: 0,
        x: 3,
        y: 4,
    };
    let lunarius = TileRef {
        plane: 1,
        x: 3,
        y: 4,
    };
    let expected = vec![Reward::Gold(200), Reward::Mana(150), Reward::Item(1400)];
    let entry = |kind: &str, amount: i64| {
        let mut m = std::collections::BTreeMap::new();
        m.insert("kind".to_string(), Value::Text(kind.to_string()));
        m.insert("amount".to_string(), Value::Int(amount));
        Value::Map(m)
    };
    let treasure = Value::List(vec![
        entry("gold", 200),
        entry("mana", 150),
        entry("item", 1400),
    ]);
    transact(&mut s, |tx| {
        let (ea, _eb) = tx.create_portal(solarius, lunarius)?;
        let mut c = tx.state().sites.get(&ea).unwrap().c.clone();
        c.insert(TREASURE_KEY.into(), treasure);
        mysteries_core::state::SiteWriter::new(tx, ea).set_c(c);
        Ok::<(), Reject>(())
    })
    .unwrap();

    transact(&mut s, |tx| encounter_sites::clear(tx, lunarius, wizard)).unwrap();
    assert_eq!(encounter_sites::cleared_rewards(&s, lunarius), expected);
    assert_eq!(encounter_sites::cleared_rewards(&s, solarius), expected);
}

/// The test tables with a budget too small to buy a creature: the site has no guardians.
fn unguarded_tables() -> GuardianTables {
    let mut tables = tables();
    tables.kinds[0].budget = Formula {
        base: 10,
        step: 0,
        sides: 1,
    };
    tables
}

#[test]
fn an_unguarded_site_keeps_its_treasure_for_the_first_stack_that_enters() {
    let mut s = game();
    let tile = t(5, 5);
    let site = place_with_tables(&mut s, &unguarded_tables(), tile);
    let row = s.sites.get(&site).unwrap();
    assert!(!row.c.contains_key(CLEARED), "nobody has been here yet");
    let record = row.c.get(TREASURE_KEY).expect("treasure is drawn").clone();
    let (gold, mana) = stored_paid(&record);
    assert!(gold + mana > 0);
    let a = spawn(&mut s, 0, 3, 5);
    let before = s.wizards.get(&wizard_of(&s, 0)).unwrap().clone();

    // A path across the site stops on it.
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), tile, t(6, 5)],
        },
    )
    .unwrap();

    assert_eq!(s.units.get(&UnitId(a)).map(|u| (u.x, u.y)), Some((5, 5)));
    let row = s.sites.get(&site).unwrap();
    assert_eq!(row.c.get(CLEARED), Some(&Value::Bool(true)));
    let after = s.wizards.get(&wizard_of(&s, 0)).unwrap();
    assert_eq!(after.gold - before.gold, gold as i64);
    assert_eq!(after.mana - before.mana, mana as i64);
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::SiteLooted { .. })));
}
