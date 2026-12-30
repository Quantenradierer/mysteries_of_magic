//! The unit card (UX-05): every number a player decides from, in one view. The unit window, the
//! sidebar's stack cards, the armies list, the garrison, the offers, the build list and the battle
//! bar all show a [`UnitCard`], so they cannot disagree. The numbers come from
//! `mysteries_rules_core::unit_numbers`, which reads the battle's own rules.

use mysteries_core::state::{Components, TableKey, Unit};
use mysteries_core::GameState;
use mysteries_rules_core::unit_numbers::{abilities_with_values, next_level_xp, unit_numbers};
use mysteries_session::explain::is_visible;
use mysteries_std::ids::{SeatId, UnitId, WizardId};
use serde::Serialize;

use crate::game::panel_number;
use crate::ui_views::UiContent;

/// An ability with the value its record gives it (Thrown 3), when it has one.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "UnitCard.d.ts")
)]
pub struct CardAbility {
    pub id: String,
    pub value: Option<u32>,
}

/// What a unit costs its owner each turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "UnitCard.d.ts")
)]
pub struct CardUpkeep {
    pub gold: i32,
    pub food: i32,
    pub mana: i32,
}

/// All numbers of one unit, as a battle would read them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "UnitCard.d.ts")
)]
pub struct UnitCard {
    /// The unit's ID; 0 for a unit that does not exist yet (an offer, a build).
    pub id: u32,
    pub record: Option<String>,
    pub hero: bool,
    pub figures: u32,
    pub max_figures: u32,
    /// Hit points of one figure.
    pub hits: u32,
    /// Hit points of the whole unit, now and when healthy.
    pub hp: u32,
    pub max_hp: u32,
    /// Attack and defence of one figure.
    pub melee: i32,
    /// Strength of one figure's shot; 0 for a unit without shots.
    pub ranged: i32,
    pub magic_ranged: bool,
    /// Shots left in this battle (all of them outside one), and a full supply.
    pub ammo: u32,
    pub max_ammo: u32,
    pub defence: i32,
    pub resistance: i32,
    /// Half movement points left this turn; `None` for a unit the seat does not own.
    pub moves_left: Option<u16>,
    /// Half movement points at the start of a turn.
    pub moves: u16,
    /// Upkeep each turn; `None` for a unit the seat does not own, or without content.
    pub upkeep: Option<CardUpkeep>,
    pub xp: i32,
    /// The experience of the next level, `None` when there is none to reach.
    pub next_xp: Option<i32>,
    /// The level's index (0 Recruit or Hero) and its label (`None` for index 0).
    pub level: u32,
    pub level_label: Option<String>,
    pub abilities: Vec<CardAbility>,
}

/// The gold, food and mana upkeep of a unit: nothing in gold for a summoned or noble one, and in
/// mana also what its owner pays for the spells on it.
pub(crate) fn upkeep_of(s: &GameState, id: UnitId, unit: &Unit, ui: &UiContent) -> CardUpkeep {
    let record = crate::ui_views::unit_record(s, unit);
    let read = |table: &std::collections::BTreeMap<String, i64>| {
        record
            .as_ref()
            .and_then(|r| table.get(r))
            .copied()
            .map_or(0, panel_number)
    };
    let free = mysteries_rules_core::upkeep::is_gold_upkeep_free(s, id, unit);
    let spells: i64 = s
        .enchantments
        .iter()
        .filter(|(_, e)| {
            e.target == mysteries_core::state::TargetRef::Unit(id) && Some(e.caster) == unit.owner
        })
        .map(|(_, e)| e.upkeep)
        .sum();
    CardUpkeep {
        gold: if free { 0 } else { read(&ui.unit_gold) },
        food: if mysteries_core::cities::is_undead(s, id) {
            0
        } else {
            read(&ui.unit_food)
        },
        mana: read(&ui.unit_mana).saturating_add(panel_number(spells)),
    }
}

/// The card of a unit, whoever asks: `mine` says whether movement left and upkeep are shown.
pub(crate) fn card_of(
    s: &GameState,
    id: UnitId,
    mine: bool,
    ui: Option<&UiContent>,
) -> Option<UnitCard> {
    let row = s.units.get(&id)?;
    let n = unit_numbers(s, id)?;
    let (level, level_label) = crate::ui_views::unit_level(s, id);
    Some(UnitCard {
        id: id.0,
        record: crate::ui_views::unit_record(s, row),
        hero: row.c.contains_key(mysteries_rules_core::combat::HERO),
        figures: n.figures,
        max_figures: n.max_figures,
        hits: n.hits,
        hp: n.hp,
        max_hp: n.max_hp,
        melee: panel_number(n.melee),
        ranged: panel_number(n.ranged),
        magic_ranged: n.magic_ranged,
        ammo: n.ammo,
        max_ammo: n.max_ammo,
        defence: panel_number(n.defence),
        resistance: panel_number(n.resistance),
        moves_left: mine.then_some(row.moves_left),
        moves: mysteries_core::units::full_move_points(s, id),
        upkeep: ui.filter(|_| mine).map(|ui| upkeep_of(s, id, row, ui)),
        xp: crate::ui_views::xp_of(row),
        next_xp: next_level_xp(s, id).map(panel_number),
        level,
        level_label,
        abilities: abilities_with_values(s, id)
            .into_iter()
            .map(|(id, value)| CardAbility { id, value })
            .collect(),
    })
}

/// The cards of the units of `ids` the seat sees, in the order asked.
pub fn unit_cards(
    s: &GameState,
    seat: SeatId,
    ids: &[u32],
    ui: Option<&UiContent>,
) -> Vec<UnitCard> {
    ids.iter()
        .map(|id| UnitId(*id))
        .filter(|id| is_visible(s, seat, TableKey::Units, id))
        .filter_map(|id| {
            let owner = s.units.get(&id)?.owner;
            let mine = owner
                .and_then(|w| s.wizards.get(&w))
                .is_some_and(|w| w.seat == seat);
            card_of(s, id, mine, ui)
        })
        .collect()
}

/// Builds the cards of units that do not exist: each is put on a copy of the state, so the owner's
/// enchantments and wizard_traits count as they will.
pub(crate) struct Samples<'a> {
    state: GameState,
    ui: Option<&'a UiContent>,
}

impl<'a> Samples<'a> {
    pub(crate) fn new(s: &GameState, ui: Option<&'a UiContent>) -> Samples<'a> {
        Samples {
            state: s.clone(),
            ui,
        }
    }

    /// The card of a unit with the components `c`, as `owner` would get it.
    pub(crate) fn card(&mut self, owner: Option<WizardId>, c: Components) -> Option<UnitCard> {
        let id = UnitId(u32::MAX);
        let moves_left = mysteries_core::units::record_move_points(&self.state, &c);
        self.state.units.insert(
            id,
            Unit {
                x: 0,
                y: 0,
                c,
                owner,
                moves_left,
            },
        );
        let card = card_of(&self.state, id, true, self.ui);
        self.state.units.remove(&id);
        card.map(|card| UnitCard {
            id: 0,
            moves_left: None,
            ..card
        })
    }
}
