//! The events phase's fire chance (EVT-01, EVT-03, EVT-08; T-102a, design). Once a turn one
//! check runs on the `events` stream. It fires when `1d512 <= turns since the last event x
//! chance%`, where the chance is the difficulty's percentage (50 to 100). No check fires in the
//! first [`QUIET_TURNS`] turns, and none at all while Random Events are off (EVT-08).
//!
//! The clock is `Meta::accumulators[LAST_EVENT]`: the turn of the last fired check. A missing key
//! reads as turn 0, so a game that has not fired yet counts from its start. Nothing is written on a
//! turn that does not fire, so a game with no event keeps its bytes.
//!
//! After a fired check the phase picks the event's type and victim (T-102b, [`crate::event_pick`]),
//! and raises `EventKind::EventChosen` when a type applies.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;

use alloc::sync::Arc;

use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{MetaWriter, Unit, OWNER};
use mysteries_core::PhaseRules;
use mysteries_core::{options, EventKind, GameState, Reject, Tx, Visibility};
use mysteries_std::ids::WizardId;
use mysteries_std::value::Value;

use crate::event_effects;
use crate::event_pick::{pick_type, pick_victim, EventType, Running};
use crate::outpost::DIFFICULTY_OPTION;
use crate::phase::CityContent;

/// The events phase: one check a turn (architecture §7, phase 8).
pub const EVENTS: &str = "core:events";
/// The RNG stream the check rolls on (EVT-03). One stream for the whole game; key 0.
pub const EVENT_STREAM: &str = "events";
/// Accumulator prefix of a running condition (EVT-06, T-821): `core:events/active/<event id>`
/// holds the turn it started on. A game with no running condition has no such key.
pub const ACTIVE: &str = "core:events/active/";
/// Accumulator prefix of a running condition's victim wizard: `core:events/victim/<event id>`.
pub const VICTIM: &str = "core:events/victim/";
/// The accumulator that holds the turn of the last fired check (EVT-03).
pub const LAST_EVENT: &str = "core:events/last";
/// Turns after start (or after the last event) in which no check can fire (EVT-03).
pub const QUIET_TURNS: i64 = 5;

/// The numbers of the events phase, from `ruleConstants.random-events` (`eventDieSides`,
/// `eventChancePct0` to `eventChancePct4`), and the `event` records the pick draws from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EventRules {
    /// Sides of the die a check rolls.
    pub die_sides: u32,
    /// The chance percent by difficulty index (0 Intro to 4 Impossible).
    pub chance_pct: [i64; 5],
    /// The event types the pick draws from (T-102b). Empty until the content is set.
    pub types: Vec<EventType>,
    /// The racial unrest table a Rebellion's city pick reads (`racialUnrest/<capital>/<city>`).
    pub racial: BTreeMap<String, i64>,
}

impl EventRules {
    /// Reads the constants from a `ruleConstants` table. `None` when one is missing or invalid, so
    /// content without the record has no events phase (its pipeline names it and fails, as for any
    /// unregistered rule).
    pub fn from_values(values: &BTreeMap<String, i64>) -> Option<EventRules> {
        let die_sides = u32::try_from(*values.get("eventDieSides")?).ok()?;
        if die_sides == 0 {
            return None;
        }
        let mut chance_pct = [0i64; 5];
        for (i, slot) in chance_pct.iter_mut().enumerate() {
            let key = alloc::format!("eventChancePct{i}");
            *slot = *values.get(&key)?;
        }
        Some(EventRules {
            die_sides,
            chance_pct,
            types: Vec::new(),
            racial: values
                .iter()
                .filter(|(k, _)| k.starts_with("racialUnrest/"))
                .map(|(k, v)| (k.clone(), *v))
                .collect(),
        })
    }

    /// Sets the event types the pick draws from (T-102b), from the `event` records.
    pub fn with_types(mut self, types: Vec<EventType>) -> EventRules {
        self.types = types;
        self
    }

    /// The chance percent for difficulty index `difficulty`, clamped to the table.
    pub fn chance(&self, difficulty: i64) -> i64 {
        let index = usize::try_from(difficulty.clamp(0, 4)).unwrap_or(0);
        self.chance_pct[index]
    }
}

/// Whether a check that rolled `roll` (1 to `die_sides`) fires after `turns_since` turns, at
/// `chance_pct` percent (EVT-03). Integer arithmetic, rounded down: 20 turns at 75% is 15.
pub fn fires(roll: u32, turns_since: i64, chance_pct: i64) -> bool {
    i64::from(roll) <= turns_since.saturating_mul(chance_pct) / 100
}

/// The turns since the last fired check, from the stored clock. Counts from turn 0 when none has
/// fired.
pub fn turns_since(state: &GameState) -> i64 {
    let last = state
        .meta()
        .accumulators
        .get(LAST_EVENT)
        .copied()
        .unwrap_or(0);
    i64::from(state.meta().turn).saturating_sub(last)
}

/// The difficulty index of the game (`core:option/difficulty`); 0 when unset, as the outposts
/// phase reads it.
fn difficulty(state: &GameState) -> i64 {
    match state.meta().game_options.get(DIFFICULTY_OPTION) {
        Some(options::OptionValue::Int(i)) => *i,
        _ => 0,
    }
}

/// A wizard's Astrologer total for the victim lottery (EVT-04), read from the state.
pub type Strength = Arc<dyn Fn(&GameState, WizardId) -> i64 + Send + Sync>;

/// The Astrologer total of `wizard` (EVT-04): its magic power (the city and fortress terms of
/// [`crate::magic::wizard_power`]), plus its research points, plus the units it owns. Research
/// is the points the wizard holds after the research phase, the stored figure until a per-turn
/// research rate is read. Zero for a wizard that does not exist.
pub fn astrologer_total(state: &GameState, wizard: WizardId, content: &CityContent) -> i64 {
    let Some(w) = state.wizards.get(&wizard) else {
        return 0;
    };
    let power = crate::magic::wizard_power(state, wizard, w, content);
    let army = state
        .units
        .iter()
        .filter(|(_, u): &(_, &Unit)| owned_by(u.c.get(OWNER), wizard))
        .count();
    power
        .saturating_add(w.research)
        .saturating_add(i64::try_from(army).unwrap_or(i64::MAX))
}

/// Registers the events phase rule with its numbers and the Astrologer total (EVT-01, EVT-03,
/// EVT-04).
pub fn register(rules: &mut PhaseRules, numbers: EventRules, strength: Strength) {
    rules.register_events(EVENTS, move |tx| events_phase(tx, &numbers, &strength));
}

/// The events phase rule (EVT-01, EVT-03, EVT-08). Off, or inside the quiet turns, it does
/// nothing and draws nothing. A fired check picks its type and victim (T-102b).
pub(crate) fn events_phase(
    tx: &mut Tx,
    rules: &EventRules,
    strength: &Strength,
) -> Result<PhaseEvents, Reject> {
    if !options::random_events_on(tx.state()) {
        return Ok(Vec::new());
    }
    let running = tick_running(tx, &rules.types);
    let since = turns_since(tx.state());
    if since <= QUIET_TURNS {
        return Ok(Vec::new());
    }
    let chance = rules.chance(difficulty(tx.state()));
    let roll = tx.draw_die(EVENT_STREAM, 0, rules.die_sides);
    if !fires(roll, since, chance) {
        return Ok(Vec::new());
    }
    let turn = tx.state().meta().turn;
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(String::from(LAST_EVENT), i64::from(turn));
    MetaWriter::new(tx, ()).set_accumulators(all);
    let mut events = vec![(EventKind::EventFired { turn }, Visibility::All)];
    if let Some(event) = pick_type(tx, &rules.types, turn, &running) {
        let victim = if event.picks_victim {
            let candidates = wizard_strengths(tx.state(), strength);
            pick_victim(tx, &candidates, event.good)
        } else {
            None
        };
        // An event that cannot fire now (remove-all-globals with none) is cancelled (EVT-07), as
        // is a Rebellion with no city it may take (EVT-05).
        if event_effects::check_victim(tx.state(), victim, &event.effects).is_err() {
            return Ok(events);
        }
        let rebels = event
            .effects
            .contains(&event_effects::EventEffect::Rebellion);
        if rebels
            && victim.is_none_or(|w| {
                event_effects::rebellion_candidates(tx.state(), w, &rules.racial).is_empty()
            })
        {
            return Ok(events);
        }
        let needs_city = event.effects.iter().any(|e| {
            matches!(
                e,
                event_effects::EventEffect::GrowthBoost { .. }
                    | event_effects::EventEffect::CityStrike(_)
                    | event_effects::EventEffect::Marriage
            )
        });
        if needs_city
            && victim.is_none_or(|w| {
                event_effects::strike_candidates(tx.state(), w, &rules.racial).is_empty()
            })
        {
            return Ok(events);
        }
        event_effects::apply_world(tx, &event.effects);
        let place = victim.and_then(|w| {
            event_effects::apply_in(tx, w, &event.effects, &rules.racial).map(|p| (w, p))
        });
        if event.end.is_some() {
            start_running(tx, event, victim, turn);
        }
        events.push((
            EventKind::EventChosen {
                turn,
                event: event.id.clone(),
                victim: victim.map(|w| w.0),
            },
            Visibility::All,
        ));
        if let Some((w, p)) = place {
            events.push((
                EventKind::EventPlace {
                    turn,
                    event: event.id.clone(),
                    city: p.city.map(|c| c.0),
                    plane: p.tile.plane,
                    x: p.tile.x,
                    y: p.tile.y,
                },
                Visibility::Owner(w),
            ));
        }
    }
    Ok(events)
}

/// Stores a condition as running (EVT-06): its start turn and, for a victim event, the victim.
fn start_running(tx: &mut Tx, event: &EventType, victim: Option<WizardId>, turn: u32) {
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(alloc::format!("{ACTIVE}{}", event.id), i64::from(turn));
    if let Some(w) = victim {
        all.insert(alloc::format!("{VICTIM}{}", event.id), i64::from(w.0));
    }
    MetaWriter::new(tx, ()).set_accumulators(all);
}

/// One turn of every running condition (EVT-06, T-821): a condition past its `afterTurns` rolls
/// its end (`event_effects::ends`) and, once ended, is removed with its realm-power terms; one that
/// continues applies its per-turn effects to its victim (Plague's population loss). Realm-power
/// terms that ran out are cleared (`event_effects::expire`). Returns the events still running.
/// Draws and writes only while a condition runs.
fn tick_running(tx: &mut Tx, types: &[EventType]) -> Vec<Running> {
    let turn = tx.state().meta().turn;
    let active: Vec<(String, i64)> = tx
        .state()
        .meta()
        .accumulators
        .iter()
        .filter_map(|(k, v)| k.strip_prefix(ACTIVE).map(|id| (String::from(id), *v)))
        .collect();
    let mut running = Vec::new();
    for (id, started) in active {
        let Some(event) = types.iter().find(|t| t.id == id) else {
            continue;
        };
        let Some(end) = event.end else { continue };
        let active_for = u32::try_from(i64::from(turn) - started).unwrap_or(0);
        if event_effects::ends(tx, end, active_for) {
            let mut all = tx.state().meta().accumulators.clone();
            all.remove(&alloc::format!("{ACTIVE}{id}"));
            all.remove(&alloc::format!("{VICTIM}{id}"));
            for key in event_effects::condition_keys(tx.state(), &event.effects) {
                all.remove(&key);
            }
            MetaWriter::new(tx, ()).set_accumulators(all);
            continue;
        }
        running.push(Running {
            id: event.id.clone(),
            group: event.exclusivity_group.clone(),
        });
        let victim = tx
            .state()
            .meta()
            .accumulators
            .get(&alloc::format!("{VICTIM}{id}"))
            .and_then(|w| u32::try_from(*w).ok())
            .map(WizardId);
        if let Some(w) = victim {
            let each: Vec<_> = event
                .effects
                .iter()
                .filter(|e| matches!(e, event_effects::EventEffect::PopulationLoss { .. }))
                .cloned()
                .collect();
            event_effects::apply(tx, w, &each);
        }
    }
    event_effects::expire(tx, turn);
    running
}

/// Every wizard with its Astrologer total, in ascending ID order.
fn wizard_strengths(state: &GameState, strength: &Strength) -> Vec<(WizardId, i64)> {
    state
        .wizards
        .iter()
        .map(|(id, _)| (*id, strength(state, *id)))
        .collect()
}

fn owned_by(owner: Option<&Value>, wizard: WizardId) -> bool {
    matches!(owner, Some(Value::Int(n)) if u32::try_from(*n).ok() == Some(wizard.0))
}
