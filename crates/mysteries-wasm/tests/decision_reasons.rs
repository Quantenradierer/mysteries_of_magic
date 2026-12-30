//! The numbers a player decides from (UX-05, UX-08, UX-13, UX-16), read from a Core game: the unit
//! card is the same everywhere and is what the battle uses, the city says why it grows and what a
//! building does, and an offer shows what it brings.

use mysteries_core::state::{CityWriter, Unit, BUILD};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, GameState, Reject};
use mysteries_rules_core::combat::EXPERIENCE;
use mysteries_rules_core::phase::CityContent;
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use mysteries_wasm::build_info::city_builds;
use mysteries_wasm::game::{city_view_of, screen_content, unit_view_of};
use mysteries_wasm::ui_views::{
    armies_view, battle_info, cities_overview, decisions_view_with_upkeep, UiContent,
};
use mysteries_wasm::unit_card::{unit_cards, UnitCard};

const ME: SeatId = SeatId(0);
const BOWMEN: &str = "core:unit/human-bowmen";

struct Game {
    s: GameState,
    city: CityContent,
    ui: UiContent,
    capital: u32,
    wizard: WizardId,
}

fn core() -> Game {
    let bytes =
        crate::start_game::request_with(1, "medium", serde_json::json!({"withContent": true}));
    let req = rmp_serde::from_slice(&bytes).unwrap();
    let (_, host, content) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    let (city, ui) = screen_content(content.as_ref()).unwrap();
    let s = host.state().clone();
    let wizard = *s.wizards.iter().find(|(_, w)| w.seat == ME).unwrap().0;
    let capital = s
        .cities
        .iter()
        .find(|(id, _)| mysteries_core::cities::owner_of(&s, id.0) == Some(wizard))
        .unwrap()
        .0
         .0;
    Game {
        s,
        city: city.unwrap(),
        ui: ui.unwrap(),
        capital,
        wizard,
    }
}

impl Game {
    fn run(&mut self, cmd: Command) -> Result<(), Reject> {
        let env = CommandEnvelope {
            seq: 0,
            seat: ME,
            turn: self.s.meta().turn,
            client_ref: None,
            cmd,
        };
        self.s.apply_envelope(&env).map(|_| ())
    }

    /// Puts a unit of `record` with `xp` on the capital's tile plus `dx`.
    fn unit(&mut self, record: &str, xp: i64, owner: Option<WizardId>, dx: u16) -> UnitId {
        let mut at = mysteries_core::cities::city_tile(&self.s, self.capital).unwrap();
        at.x += dx;
        self.unit_at(record, xp, owner, at)
    }

    /// Puts a unit of `record` with `xp` at `at`.
    fn unit_at(
        &mut self,
        record: &str,
        xp: i64,
        owner: Option<WizardId>,
        at: mysteries_map::TileRef,
    ) -> UnitId {
        let key = self.s.ruleset().unit_type_key.clone();
        let mut c = mysteries_core::state::Components::new();
        c.insert(key, Value::Text(record.into()));
        c.insert(EXPERIENCE.into(), Value::Int(xp));
        c.insert(
            mysteries_core::units::PLANE.into(),
            Value::Int(i64::from(at.plane)),
        );
        let (id, _) = transact(&mut self.s, |tx| {
            Ok::<_, Reject>(tx.create_unit(Unit {
                x: at.x,
                y: at.y,
                c,
                owner,
                moves_left: 2,
            }))
        })
        .unwrap();
        id
    }

    fn cards(&self, unit: UnitId) -> UnitCard {
        unit_cards(&self.s, ME, &[unit.0], Some(&self.ui)).remove(0)
    }
}

#[test]
fn b_14_a_veteran_shows_the_same_numbers_everywhere_and_in_battle() {
    let mut g = core();
    let recruit = g.unit(BOWMEN, 0, Some(g.wizard), 0);
    let veteran = g.unit(BOWMEN, 60, Some(g.wizard), 0);
    let (low, card) = (g.cards(recruit), g.cards(veteran));
    assert_eq!(
        card.level_label.as_deref(),
        Some("core:experience.veteran")
    );
    assert!(
        card.melee > low.melee && card.defence > low.defence,
        "{card:?}"
    );
    assert!(card.ranged > low.ranged && card.max_ammo > 0, "{card:?}");
    assert!(card.resistance > low.resistance);
    assert_eq!(card.next_xp, Some(120));
    assert_eq!((card.hp, card.max_hp), (6, 6), "health is known (B-10)");
    assert!(card.moves > 0 && card.upkeep.is_some_and(|u| u.food > 0));

    let window = unit_view_of(&g.s, ME, veteran, Some(&g.ui)).unwrap();
    assert_eq!(window.card.as_ref(), Some(&card));
    let shown: Vec<i64> = window
        .stats
        .iter()
        .map(|s| s.explanation.value / 1000)
        .collect();
    let numbers = [card.melee, card.ranged, card.defence, card.resistance];
    assert_eq!(
        shown,
        numbers.map(i64::from),
        "the reasons add up to the card"
    );
    let armies = armies_view(&g.s, ME, &g.ui).unwrap();
    let row = armies.units.iter().find(|u| u.id == veteran.0).unwrap();
    assert_eq!(row.card.as_ref(), Some(&card));

    // The same veteran in a battle: the battle's own numbers are the card's.
    let at = mysteries_core::cities::city_tile(&g.s, g.capital).unwrap();
    let layer = mysteries_core::move_costs::layer_for(&g.s, &g.s.ruleset().move_costs, "walking");
    let to =
        g.s.map
            .neighbours(at)
            .into_iter()
            .find(|&t| {
                let idx = g.s.map.index(t).unwrap();
                layer.cost_at(idx) != mysteries_map::path::IMPASSABLE
                    && g.s.units.iter().all(|(_, u)| u.x != t.x || u.y != t.y)
            })
            .expect("a passable neighbour");
    let foe = g.unit_at(BOWMEN, 0, None, to);
    let moved = g.run(Command::UnitMove {
        units: vec![veteran.0],
        path: vec![at, to],
    });
    assert_eq!(moved, Ok(()));
    let info = battle_info(&g.s, ME).expect("the attack opens a battle");
    let of = |id: UnitId| {
        let row = info.combatants.iter().find(|c| c.unit == id.0).unwrap();
        row.card.clone().unwrap()
    };
    let fighting = of(veteran);
    assert_eq!(
        (
            fighting.melee,
            fighting.ranged,
            fighting.defence,
            fighting.resistance
        ),
        (card.melee, card.ranged, card.defence, card.resistance)
    );
    // The foe may shoot first, so only the full health is the same for certain.
    assert_eq!(fighting.max_hp, card.max_hp);
    assert_eq!(of(foe).upkeep, None, "a foe's upkeep is not ours");
}

#[test]
fn ux_08_a_city_says_why_it_grows_what_an_item_does_and_what_comes_next() {
    let mut g = core();
    let id = CityId(g.capital);
    let view = city_view_of(&g.s, ME, id, &g.city).unwrap();
    assert_eq!(view.growth_state.as_deref(), Some("grows"));
    let left = view.growth_threshold.unwrap() - view.growth_stock.unwrap();
    assert_eq!(
        view.growth_turns,
        Some((left + view.growth - 1) / view.growth)
    );

    let rows = city_builds(&g.s, ME, id, &g.ui, &g.city).unwrap();
    let row = |id: &str| rows.iter().find(|r| r.id == id).unwrap();
    let goods = row("core:building/trade-goods");
    assert!(
        goods.ongoing && goods.turns.is_none(),
        "B-18: it never ends"
    );
    let option = view.builds.iter().find(|b| b.id == goods.id).unwrap();
    assert!(option.ongoing && option.turns.is_none());
    let unit = rows.iter().find_map(|r| r.unit.as_ref()).unwrap();
    assert!(unit.max_hp > 0 && unit.upkeep.is_some());
    let opener = rows
        .iter()
        .find(|r| r.now && !r.unlocks.is_empty())
        .expect("some building opens another build");
    assert!(opener.upkeep >= 0);
    let next = opener.unlocks[0].clone();
    assert!(!row_now(&rows, &next), "{next} is not open yet");
    assert!(rows.iter().any(|r| !r.effects.is_empty()));
    // Housing's growth stands in the unit of the city's own growth number, as in its record (50).
    let housing = row("core:building/housing");
    assert!(housing
        .effects
        .iter()
        .any(|e| e.kind == "growth" && e.amount == 50));

    // The opened item can be queued behind its requirement.
    let opener = opener.id.clone();
    g.run(Command::CitySetBuild {
        city: id.0,
        item: opener,
    })
    .unwrap();
    let rows = city_builds(&g.s, ME, id, &g.ui, &g.city).unwrap();
    assert!(rows.iter().any(|r| r.id == next && r.queue && !r.now));
    g.run(Command::CitySetQueue {
        city: id.0,
        items: vec![next.clone()],
    })
    .unwrap();
    let view = city_view_of(&g.s, ME, id, &g.city).unwrap();
    assert_eq!(view.queue[0].id, next);
    assert!(view.queue[0].turns > view.turns, "it comes after the build");

    let led = cities_overview(&g.s, ME, &g.city);
    let mine = led.cities.iter().find(|c| c.id == id.0).unwrap();
    assert_eq!(mine.queued, 1);
    assert_eq!(mine.garrison as usize, view.garrison.len());
    assert_eq!(mine.rebels, view.rebels);
}

fn row_now(rows: &[mysteries_wasm::build_info::CityBuildInfo], id: &str) -> bool {
    rows.iter().any(|r| r.id == id && r.now)
}

#[test]
fn every_building_says_what_it_needs_and_what_keeps_it_out() {
    use mysteries_wasm::build_info::BuildBar;
    let g = core();
    let rows = city_builds(&g.s, ME, CityId(g.capital), &g.ui, &g.city).unwrap();
    let row = |id: &str| {
        let id = format!("core:building/{id}");
        rows.iter().find(|r| r.id == id).unwrap()
    };
    // The capital is of Human: a university is far off, a fantastic stable is not theirs.
    let far = row("university");
    assert!(!far.now && !far.queue && far.barred.is_none());
    assert_eq!(far.needs, ["core:building/scholars-guild"]);
    assert!(far.cost > 0 && !far.effects.is_empty());
    assert_eq!(row("sky-beast-stables").barred, Some(BuildBar::Race));
    // What may be built or queued is never barred, and only what is barred lacks a way there.
    for r in &rows {
        assert!(!(r.now || r.queue) || r.barred.is_none(), "{}", r.id);
        assert!(r.unit.is_none() || r.barred.is_none(), "{}", r.id);
    }
}

#[test]
fn a_rival_gets_no_build_reasons() {
    let g = core();
    assert!(city_builds(&g.s, SeatId(1), CityId(g.capital), &g.ui, &g.city).is_none());
}

#[test]
fn a_starving_city_says_so() {
    let mut g = core();
    let id = CityId(g.capital);
    transact(&mut g.s, |tx| {
        CityWriter::new(tx, id).set_component(BUILD.into(), Value::Text("x".into()));
        CityWriter::new(tx, id).set_component(
            mysteries_rules_core::setup::FARMERS.into(),
            Value::Int(0),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    let view = city_view_of(&g.s, ME, id, &g.city).unwrap();
    assert_eq!(view.growth_state.as_deref(), Some("starves"));
    assert!(view.growth_turns.is_some_and(|t| t >= 1));
}

#[test]
fn ux_13_offers_show_the_unit_the_item_and_the_whole_cost() {
    use mysteries_rules_core::offers as o;
    let mut g = core();
    let wizard = Value::Int(i64::from(g.wizard.0));
    let text = |t: &str| Value::Text(t.into());
    let hero =
        g.s.ruleset()
            .hero_random
            .keys()
            .next()
            .expect("a hero record")
            .clone();
    let offers = [
        (
            o::MERCENARY_KIND,
            vec![
                (o::OFFER_RECORD, text(BOWMEN)),
                (o::OFFER_COUNT, Value::Int(3)),
                (o::OFFER_XP, Value::Int(60)),
                (o::OFFER_LEVEL, Value::Int(2)),
            ],
        ),
        (
            o::HERO_KIND,
            vec![
                (o::OFFER_RECORD, text(&hero)),
                (o::OFFER_LEVEL, Value::Int(2)),
            ],
        ),
        (
            o::MERCHANT_KIND,
            vec![
                (o::OFFER_RECORD, text("core:itemType/axe")),
                (
                    o::OFFER_POWERS,
                    Value::List(vec![text("core:itemPower/bless")]),
                ),
            ],
        ),
    ];
    for (kind, parts) in offers {
        let mut c = mysteries_core::state::Components::new();
        c.insert(o::OFFER_WIZARD.into(), wizard.clone());
        c.insert(o::OFFER_PRICE.into(), Value::Int(150));
        c.extend(parts.into_iter().map(|(k, v)| (k.to_string(), v)));
        transact(&mut g.s, |tx| {
            let options = vec!["accept".into(), "decline".into()];
            mysteries_core::decision::open(tx, ME, kind, options, "decline".into(), 9, c);
            Ok::<_, Reject>(())
        })
        .unwrap();
    }
    let before = g.s.hash();
    let rows = decisions_view_with_upkeep(&g.s, ME, &g.ui);
    assert_eq!(g.s.hash(), before, "looking changes nothing");
    let offer = |kind: &str| {
        rows.iter()
            .find(|r| r.kind == kind)
            .unwrap()
            .offer
            .as_ref()
            .unwrap()
    };

    let hired = offer(o::MERCENARY_KIND);
    let veteran = g.unit(BOWMEN, 60, Some(g.wizard), 0);
    let real = g.cards(veteran);
    let shown = hired.unit.as_ref().unwrap();
    assert_eq!(
        (shown.melee, shown.ranged, shown.max_hp, shown.level),
        (real.melee, real.ranged, real.max_hp, real.level),
        "the offer shows the unit that arrives"
    );
    assert_eq!((hired.count, hired.price), (3, 150));
    assert_eq!(hired.upkeep.unwrap().food, 3 * real.upkeep.unwrap().food);

    let hero = offer(o::HERO_KIND).unit.as_ref().unwrap();
    assert!(hero.hero && hero.level == 2 && hero.melee > 0 && !hero.abilities.is_empty());
    let item = offer(o::MERCHANT_KIND).item.as_ref().unwrap();
    assert_eq!(item.powers, ["core:itemPower/bless"]);
    assert!(item.kind.is_some());
}
