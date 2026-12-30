//! Explain queries at the session boundary (T-028a, design): "why does this stat have this
//! value" for a subject the seat may see. The rules and the effect index come from the caller
//! (the browser `GameHandle` keeps them next to the host); they are not part of the game state.
//!
//! The seat is a call argument, never a field of the query. Unknown and hidden subjects get the
//! same kind of refusal as a missing one would, so a refusal reveals nothing the seat cannot see.

use alloc::format;
use alloc::string::String;

use mysteries_core::state::{GameState, TableKey};
use mysteries_rules::{
    CtxShape, EffectIndex, Explanation, Holder, Rules, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use serde::{Deserialize, Serialize};

use crate::host::SessionHost;
use crate::view::{insight_row, project_entity, ruleset_insight, seat_insight, ViewScope};

/// The debug stat: the one stat `debug_rules` defines. It is engine test content, not game
/// content (CLAUDE.md content rule). A ruleset replaces it when the session gets its stats.
pub const DEBUG_STAT: StatId = StatId(1);

/// Rules for debug games: `DEBUG_STAT` only. Base 7, clamped to 0..=5, so its value is 5.
pub fn debug_rules() -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: DEBUG_STAT,
            ctx: CtxShape::Global,
            base: |_, _| Fx::from_int(7),
            round: Rounding::Trunc,
            clamp: Some((Fx::ZERO, Fx::from_int(5))),
        })
        .expect("the debug stat is defined once");
    rules
}

/// What to explain: a stat for one subject. `stat` is the `StatId` number.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ExplainQuery.d.ts")
)]
pub struct ExplainQuery {
    pub stat: u32,
    pub subject: ExplainSubject,
}

/// The subjects a stat can be explained for. Mirrors `mysteries_rules::Holder`; more variants arrive
/// with the stats that need them.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ExplainSubject.d.ts")
)]
pub enum ExplainSubject {
    World,
    Wizard {
        id: u32,
    },
    Unit {
        id: u32,
    },
    /// A city the seat sees. Its stats are built by the caller's city context (T-044a).
    City {
        id: u32,
    },
}

/// Why an explain query was refused. Refused queries change nothing.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ExplainError.d.ts")
)]
pub enum ExplainError {
    UnknownSeat(u32),
    UnknownStat(u32),
    UnknownWizard(u32),
    UnknownUnit(u32),
    UnknownCity(u32),
    /// The effect index could not give the modifiers (debug text of the provider error).
    Provider(String),
}

/// Explains `q` for `seat`. The subject is checked against what the seat's view holds, so a
/// wizard or unit the seat cannot see is refused like one that does not exist.
pub fn explain(
    host: &SessionHost,
    rules: &Rules,
    effects: &EffectIndex,
    seat: SeatId,
    q: &ExplainQuery,
) -> Result<Explanation, ExplainError> {
    explain_with_cities(host, rules, effects, seat, q, &|_, _| None)
}

/// The stat context of a city, from the caller's city rules: every modifier the city's stats read.
/// `None` when the city is absent. The session does not know city rules; the caller passes them.
pub type CityCtx<'a> = &'a dyn Fn(&GameState, CityId) -> Option<StatCtx>;

/// As [`explain`], with the city subjects answered from `cities` (T-044a). A city the seat cannot
/// see, or one `cities` has no context for, is refused as unknown.
pub fn explain_with_cities(
    host: &SessionHost,
    rules: &Rules,
    effects: &EffectIndex,
    seat: SeatId,
    q: &ExplainQuery,
    cities: CityCtx,
) -> Result<Explanation, ExplainError> {
    if !host.controllers().contains_key(&seat) {
        return Err(ExplainError::UnknownSeat(seat.0));
    }
    let stat = StatId(q.stat);
    if !rules.has_stat(stat) {
        return Err(ExplainError::UnknownStat(q.stat));
    }
    let state = host.state();
    let mut ctx = StatCtx::default();
    let holder = match q.subject {
        ExplainSubject::World => Holder::World,
        ExplainSubject::City { id } => {
            let city = CityId(id);
            if !is_visible(state, seat, TableKey::Cities, &city) {
                return Err(ExplainError::UnknownCity(id));
            }
            ctx = cities(state, city).ok_or(ExplainError::UnknownCity(id))?;
            Holder::World
        }
        ExplainSubject::Wizard { id } => {
            let wizard = WizardId(id);
            if !is_visible(state, seat, TableKey::Wizards, &wizard) {
                return Err(ExplainError::UnknownWizard(id));
            }
            ctx.wizard = Some(wizard);
            Holder::Wizard(wizard)
        }
        ExplainSubject::Unit { id } => {
            let unit = UnitId(id);
            if !is_visible(state, seat, TableKey::Units, &unit) {
                return Err(ExplainError::UnknownUnit(id));
            }
            let Some(row) = state.units.get(&unit) else {
                return Err(ExplainError::UnknownUnit(id));
            };
            ctx.unit = Some(unit);
            match row.owner {
                Some(owner) => {
                    ctx.wizard = Some(owner);
                    Holder::Unit { id: unit, owner }
                }
                // Units made by debug commands have no owner, so no holder can carry their
                // effects; they are explained with the world's modifiers.
                None => Holder::World,
            }
        }
    };
    let effect_mods = effects
        .modifiers(stat, holder, &[])
        .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
    ctx.modifiers.extend(effect_mods);
    Ok(rules.explain(stat, &ctx))
}

/// Whether the seat's view holds the row of `id` in `table` (the same postcard key as the view).
pub fn is_visible<T: serde::Serialize>(
    state: &GameState,
    seat: SeatId,
    table: TableKey,
    id: &T,
) -> bool {
    let key = postcard::to_allocvec(id).expect("IDs encode");
    let scope = ViewScope::Seat(seat);
    if project_entity(state, scope, table, &key).is_some() {
        return true;
    }
    let Some((detect, awareness)) = ruleset_insight(state) else {
        return false;
    };
    let Some(insight) = seat_insight(state, scope, detect, awareness) else {
        return false;
    };
    insight_row(state, &insight, table, &key).is_some()
}

#[cfg(test)]
mod tests {
    use alloc::collections::BTreeMap;
    use alloc::vec::Vec;

    use mysteries_std::ids::UnitId;

    use mysteries_core::debug::DebugOp;
    use mysteries_core::state::SeatController;
    use mysteries_core::{Command, GameState};
    use mysteries_map::MapState;
    use mysteries_std::ids::SeatId;

    use super::*;
    use crate::view::{project, ViewScope};
    use crate::{ControllerKind, SessionHost};
    use mysteries_std::ids::CityId;

    /// A debug game with two seats, set up as `mysteries-scenarios::Scenario::hotseat` does.
    fn two_seats() -> SessionHost {
        let mut state = GameState::new_debug(7, 60, 40);
        state.map = MapState::with_seats(state.map.planes.clone(), 2).expect("two seats");
        let controllers: BTreeMap<SeatId, ControllerKind> =
            (0..2).map(|s| (SeatId(s), ControllerKind::Local)).collect();
        let mut host = SessionHost::sequential(state, controllers);
        for s in 0..2 {
            let seat = SeatId(s);
            host.submit(
                seat,
                Command::SetSeat {
                    seat,
                    controller: SeatController::LocalHuman,
                },
            )
            .expect("seat set up");
            host.submit(seat, Command::CreateWizard { seat })
                .expect("wizard created");
        }
        host
    }

    fn query(stat: u32, subject: ExplainSubject) -> ExplainQuery {
        ExplainQuery { stat, subject }
    }

    fn world(stat: u32) -> ExplainQuery {
        query(stat, ExplainSubject::World)
    }

    #[test]
    fn world_query_explains_the_debug_stat() {
        let host = two_seats();
        let rules = debug_rules();
        let effects = EffectIndex::new();
        let e = explain(&host, &rules, &effects, SeatId(0), &world(1)).expect("explained");
        assert_eq!(e.value, 5000);
        assert_eq!(e.scale, 3);
        assert!(e.steps.len() >= 2);
        assert_eq!(e, rules.explain(DEBUG_STAT, &StatCtx::default()));
    }

    #[test]
    fn refusals_name_the_missing_part() {
        let host = two_seats();
        let rules = debug_rules();
        let effects = EffectIndex::new();
        let run = |seat: u32, q: &ExplainQuery| explain(&host, &rules, &effects, SeatId(seat), q);
        assert_eq!(run(0, &world(99)), Err(ExplainError::UnknownStat(99)));
        assert_eq!(run(7, &world(1)), Err(ExplainError::UnknownSeat(7)));
        assert_eq!(
            run(0, &query(1, ExplainSubject::Wizard { id: 999 })),
            Err(ExplainError::UnknownWizard(999))
        );
        assert_eq!(
            run(0, &query(1, ExplainSubject::Unit { id: 999 })),
            Err(ExplainError::UnknownUnit(999))
        );
    }

    #[test]
    fn a_game_without_the_stat_refuses_it() {
        let host = two_seats();
        let e = explain(
            &host,
            &Rules::new(),
            &EffectIndex::new(),
            SeatId(0),
            &world(1),
        );
        assert_eq!(e, Err(ExplainError::UnknownStat(1)));
    }

    /// `two_seats` with a city at (10, 10), made before the host so the setup is not logged. Seat 0
    /// spawns on the city's tile, so it sees the city; seat 1 does not.
    fn two_seats_and_city() -> (SessionHost, u32) {
        let mut state = GameState::new_debug(7, 60, 40);
        state.map = MapState::with_seats(state.map.planes.clone(), 2).expect("two seats");
        let (city, _) = mysteries_core::tx::transact(&mut state, |tx| {
            Ok::<u32, mysteries_core::Reject>(tx.create_city(mysteries_core::state::City {
                x: 10,
                y: 10,
                c: mysteries_core::state::Components::new(),
            }))
        })
        .expect("city made");
        let controllers: BTreeMap<SeatId, ControllerKind> =
            (0..2).map(|s| (SeatId(s), ControllerKind::Local)).collect();
        let mut host = SessionHost::sequential(state, controllers);
        for s in 0..2 {
            let seat = SeatId(s);
            host.submit(
                seat,
                Command::SetSeat {
                    seat,
                    controller: SeatController::LocalHuman,
                },
            )
            .expect("seat set up");
            host.submit(seat, Command::CreateWizard { seat })
                .expect("wizard created");
        }
        host.submit(SeatId(0), Command::Spawn { x: 10, y: 10 })
            .expect("seat 0 sees the city");
        (host, city)
    }

    #[test]
    fn a_city_is_explained_from_the_callers_context_for_a_seat_that_sees_it() {
        let (host, city) = two_seats_and_city();
        let rules = debug_rules();
        let effects = EffectIndex::new();
        let ctx = |_: &GameState, _: CityId| Some(StatCtx::default());
        let q = query(1, ExplainSubject::City { id: city });
        let run = |seat: u32, q: &ExplainQuery| {
            explain_with_cities(&host, &rules, &effects, SeatId(seat), q, &ctx)
        };
        let e = run(0, &q).expect("seat 0 sees the city");
        assert_eq!(e.value, 5000);
        assert_eq!(
            run(1, &q),
            Err(ExplainError::UnknownCity(city)),
            "seat 1 does not see it"
        );
        assert_eq!(
            run(0, &query(1, ExplainSubject::City { id: 99 })),
            Err(ExplainError::UnknownCity(99))
        );
        // Without a context for cities, a visible city is still refused as unknown.
        let none = explain(&host, &rules, &effects, SeatId(0), &q);
        assert_eq!(none, Err(ExplainError::UnknownCity(city)));
    }

    #[test]
    fn units_are_explained_exactly_where_the_view_holds_them() {
        let mut host = two_seats();
        // Seat 0 spawns a unit, which its wizard owns and whose vision it stamps (WLD-04). A debug
        // unit on the same tile has no owner and is visible to seat 0 only.
        host.submit(SeatId(0), Command::Spawn { x: 10, y: 10 })
            .expect("seat 0 spawns a unit");
        host.submit(
            SeatId(0),
            Command::Debug {
                op: DebugOp::AddUnit { x: 10, y: 10 },
            },
        )
        .expect("debug unit added");

        let rules = debug_rules();
        let effects = EffectIndex::new();
        let units: Vec<UnitId> = host.state().units.iter().map(|(id, _)| *id).collect();
        assert!(units.len() >= 2, "a starting unit and the debug unit");
        for unit in units {
            let key = postcard::to_allocvec(&unit).expect("ID encodes");
            let q = query(1, ExplainSubject::Unit { id: unit.0 });
            for s in 0..2 {
                let seat = SeatId(s);
                let view = project(host.state(), ViewScope::Seat(seat));
                let visible = view.entities.contains_key(&(TableKey::Units, key.clone()));
                let got = explain(&host, &rules, &effects, seat, &q);
                assert_eq!(got.is_ok(), visible, "unit {} for seat {s}", unit.0);
            }
        }
        let debug_unit = host
            .state()
            .units
            .iter()
            .find(|(_, u)| u.owner.is_none())
            .map(|(id, _)| *id)
            .expect("the debug unit has no owner");
        let q = query(1, ExplainSubject::Unit { id: debug_unit.0 });
        assert!(explain(&host, &rules, &effects, SeatId(0), &q).is_ok());
    }
}
