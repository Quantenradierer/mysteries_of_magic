//! Victory and defeat (T-104; WIN-01, WIN-02, WIN-03; AT-WIN-01, AT-WIN-02).
//!
//! A wizard is defeated when it is eliminated: it owns no city left (`conquest::is_eliminated`).
//! The check runs on `city.captured` (`conquest::resolve` calls [`after_capture`]). The magic
//! victory (the Spell of Dominion) runs in the spell-casting phase through [`after_magic`]. When
//! one wizard is left standing the game ends and that wizard wins; until then the game goes on
//! (multiplayer, per-seat outcome). Every decided outcome raises one `GameEnded` event.
//!
//! The outcome is recorded in `Meta::accumulators`, so a game with no outcome yet writes nothing.

use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::fmt;

use mysteries_std::ids::WizardId;

use crate::conquest::{is_eliminated, magic_victor};
use crate::state::{GameState, MetaWriter};
use crate::tx::Tx;
use crate::{EventKind, Reject, Visibility};

/// Accumulator key: `1` once the game has ended (every outcome is decided).
pub const ENDED_KEY: &str = "outcome.ended";
/// Accumulator key prefix: `outcome.defeated.<wizard>` is `1` once that wizard is defeated.
pub const DEFEATED_PREFIX: &str = "outcome.defeated.";
/// Accumulator key prefix: `outcome.by.<victim>` is the conqueror's wizard ID, stored when the
/// victim is defeated (the "defeated by" record that WIN-05's kill term counts).
pub const DEFEATED_BY_PREFIX: &str = "outcome.by.";

/// A wizard's final score and its percentage of the scale (WIN-05), as the score hook gives them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ScoreFigures {
    pub score: i64,
    pub percent: i64,
}

/// The score hook: a wizard's figures at this moment, or `None` when the rules give none. The
/// core does not know the score terms; the caller installs the rule (`mysteries-rules-core`).
pub type ScoreHook = Arc<dyn Fn(&GameState, WizardId) -> Option<ScoreFigures> + Send + Sync>;

/// Where the score hook is kept. Runtime wiring, not state: not saved, not hashed (like
/// `PhaseRules`). Empty: `GameEnded` carries no score.
#[derive(Clone, Default)]
pub struct ScoreRule(Option<ScoreHook>);

impl ScoreRule {
    pub fn set(&mut self, hook: ScoreHook) {
        self.0 = Some(hook);
    }

    pub fn get(&self, s: &GameState, wizard: WizardId) -> Option<ScoreFigures> {
        self.0.as_ref()?(s, wizard)
    }
}

impl PartialEq for ScoreRule {
    /// Two rules are equal when both are empty or hold the same hook.
    fn eq(&self, other: &Self) -> bool {
        match (&self.0, &other.0) {
            (None, None) => true,
            (Some(a), Some(b)) => Arc::ptr_eq(a, b),
            _ => false,
        }
    }
}

impl Eq for ScoreRule {}

impl fmt::Debug for ScoreRule {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(if self.0.is_some() {
            "ScoreRule(set)"
        } else {
            "ScoreRule(none)"
        })
    }
}

fn defeated_key(wizard: WizardId) -> String {
    alloc::format!("{DEFEATED_PREFIX}{}", wizard.0)
}

/// Whether a wizard has been defeated.
pub fn is_defeated(s: &GameState, wizard: WizardId) -> bool {
    s.meta().accumulators.contains_key(&defeated_key(wizard))
}

/// Whether the game has ended.
pub fn is_ended(s: &GameState) -> bool {
    s.meta().accumulators.contains_key(ENDED_KEY)
}

/// The wizards still in the game, in ID order.
fn active(s: &GameState) -> Vec<WizardId> {
    s.wizards
        .iter()
        .map(|(id, _)| WizardId(id.0))
        .filter(|w| !is_defeated(s, *w))
        .collect()
}

/// Checks victory and defeat after a city changed hands (WIN-03, AT-WIN-02). `owner` is the city's
/// previous owner, if any. A defeated owner loses the game; the game ends when one wizard is left.
pub fn after_capture(
    tx: &mut Tx,
    owner: Option<WizardId>,
    attacker: WizardId,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let Some(owner) = owner else {
        return Ok(Vec::new());
    };
    if is_ended(tx.state()) || is_defeated(tx.state(), owner) || !is_eliminated(tx.state(), owner) {
        return Ok(Vec::new());
    }
    defeat(tx, owner, Some(attacker))
}

/// Checks victory and defeat after a neutral capture leaves `owner` with no cities ().
pub fn after_neutral_loss(
    tx: &mut Tx,
    owner: WizardId,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    if is_ended(tx.state()) || is_defeated(tx.state(), owner) || !is_eliminated(tx.state(), owner) {
        return Ok(Vec::new());
    }
    defeat(tx, owner, None)
}

/// Checks the magic victory (WIN-02, WIN-03): the wizard who completed the Spell of Dominion wins
/// and every other wizard is defeated. Does nothing when no magic victory is recorded.
pub fn after_magic(tx: &mut Tx) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    if is_ended(tx.state()) {
        return Ok(Vec::new());
    }
    let Some(winner) = magic_victor(tx.state()) else {
        return Ok(Vec::new());
    };
    let mut events = Vec::new();
    for loser in active(tx.state()) {
        if loser != winner {
            events.extend(record_defeat(tx, loser, Some(winner))?);
        }
    }
    events.push(decide_winner(tx, winner));
    Ok(events)
}

/// Records one wizard's defeat by `by` (or neutral if `None`) and returns its `GameEnded`. If
/// one wizard is left, that wizard wins.
fn defeat(
    tx: &mut Tx,
    wizard: WizardId,
    by: Option<WizardId>,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut events = record_defeat(tx, wizard, by)?;
    let left = active(tx.state());
    if let [winner] = left.as_slice() {
        events.push(decide_winner(tx, *winner));
    }
    Ok(events)
}

/// Whether `cmd` is a gameplay command that requires an active (non-defeated) wizard and an
/// ongoing game.
pub(crate) fn check_playable(
    s: &GameState,
    seat: mysteries_std::ids::SeatId,
    cmd: &crate::Command,
) -> Result<(), Reject> {
    if matches!(
        cmd,
        crate::Command::SetSeat { .. }
            | crate::Command::CreateWizard { .. }
            | crate::Command::SetCityOwner { .. }
            | crate::Command::SetOption { .. }
            | crate::Command::Debug { .. }
            | crate::Command::SetStartingGold { .. }
            | crate::Command::SetStartingWizard { .. }
            | crate::Command::SetStartingSpells { .. }
            | crate::Command::GrantStartingSpells { .. }
            | crate::Command::SetStartingGrade { .. }
            | crate::Command::SetStartingTraits { .. }
            | crate::Command::SetAiProfile { .. }
            | crate::Command::Mod { .. }
            | crate::Command::SysPhase { .. }
    ) {
        return Ok(());
    }
    if is_ended(s) {
        return Err(Reject::GameOver);
    }
    if let Some(wizard) = crate::handler::wizard_of(s, seat) {
        if is_defeated(s, wizard) {
            return Err(Reject::GameOver);
        }
    }
    Ok(())
}

/// Closes any open battles involving `wizard` (awarding the win to the opposing side), stores
/// the defeat and its conqueror, removes any remaining units owned by the defeated wizard, and
/// returns the emitted events including the loser's `GameEnded` (victory false).
fn record_defeat(
    tx: &mut Tx,
    wizard: WizardId,
    by: Option<WizardId>,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut events = Vec::new();
    let open_battles: Vec<(mysteries_std::ids::BattleId, u8)> = tx
        .state()
        .battles
        .iter()
        .filter_map(|(id, b)| {
            if b.sides[0].wizard == Some(wizard) {
                Some((*id, 1))
            } else if b.sides[1].wizard == Some(wizard) {
                Some((*id, 0))
            } else {
                None
            }
        })
        .collect();
    for (battle_id, winner) in open_battles {
        events.extend(crate::battle::finish(tx, battle_id, winner)?);
    }
    let units: Vec<mysteries_std::ids::UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(wizard))
        .map(|(id, _)| *id)
        .collect();
    for id in units {
        crate::transport::lose(tx, id);
    }
    let owned_sites: Vec<mysteries_std::ids::SiteId> = tx
        .state()
        .sites
        .iter()
        .filter(|(_, site)| {
            matches!(
                site.c.get(crate::state::OWNER),
                Some(mysteries_std::value::Value::Int(w)) if *w == i64::from(wizard.0)
            )
        })
        .map(|(id, _)| *id)
        .collect();
    for id in owned_sites {
        tx.update::<crate::state::Site, _>(&id, |site| {
            site.c.remove(crate::state::OWNER);
            site.c.remove(crate::node::MELDER);
        });
    }
    let mut writer = crate::state::WizardWriter::new(tx, wizard);
    writer.set_casting(None);
    writer.set_cast_spent(0);
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(defeated_key(wizard), 1);
    if let Some(by) = by {
        all.insert(
            alloc::format!("{DEFEATED_BY_PREFIX}{}", wizard.0),
            i64::from(by.0),
        );
    }
    MetaWriter::new(tx, ()).set_accumulators(all);
    events.push(game_ended(tx.state(), wizard, false));
    Ok(events)
}

/// Marks the game ended and returns the winner's `GameEnded` (victory true).
fn decide_winner(tx: &mut Tx, winner: WizardId) -> (EventKind, Visibility) {
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(String::from(ENDED_KEY), 1);
    MetaWriter::new(tx, ()).set_accumulators(all);
    game_ended(tx.state(), winner, true)
}

/// The `GameEnded` for one wizard, with its score figures from the hook when one is installed.
fn game_ended(s: &GameState, wizard: WizardId, victory: bool) -> (EventKind, Visibility) {
    let figures = s.score_rule().get(s, wizard);
    (
        EventKind::GameEnded {
            wizard: wizard.0,
            victory,
            score: figures.map(|f| f.score),
            percent: figures.map(|f| f.percent),
        },
        Visibility::All,
    )
}

/// The wizard who defeated `victim`, if a defeat was recorded with a conqueror.
pub fn defeated_by(s: &GameState, victim: WizardId) -> Option<WizardId> {
    let key = alloc::format!("{DEFEATED_BY_PREFIX}{}", victim.0);
    let id = s.meta().accumulators.get(&key)?;
    u32::try_from(*id).ok().map(WizardId)
}

/// `Command::Resign` (T-848): the seat's wizard leaves the game.
pub(crate) struct ResignCmd;

fn resigner(s: &GameState, seat: mysteries_std::ids::SeatId) -> Result<WizardId, Reject> {
    let wizard = crate::handler::wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    if is_ended(s) || is_defeated(s, wizard) {
        return Err(Reject::GameOver);
    }
    Ok(wizard)
}

impl crate::handler::CommandHandler for ResignCmd {
    fn validate(
        &self,
        s: &GameState,
        seat: mysteries_std::ids::SeatId,
        _cmd: &crate::Command,
    ) -> Result<(), Reject> {
        resigner(s, seat).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: mysteries_std::ids::SeatId,
        _cmd: &crate::Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let wizard = resigner(tx.state(), seat)?;
        // A resignation has no conqueror: the wizard is recorded as its own.
        // Run `defeat` before neutralizing cities so any open siege battle finishes and opens its
        // conquest decision while the defender still owns the city (enabling fortress loot).
        let events = defeat(tx, wizard, Some(wizard))?;
        let cities: Vec<mysteries_std::ids::CityId> = tx
            .state()
            .cities
            .iter()
            .map(|(id, _)| *id)
            .filter(|id| {
                crate::cities::owner_of(tx.state(), id.0) == Some(wizard)
                    && !tx.state().decisions.iter().any(|(_, d)| {
                        d.kind == crate::conquest::CONQUEST_KIND
                            && d.c.get(crate::conquest::CITY_KEY)
                                == Some(&mysteries_std::value::Value::Int(i64::from(id.0)))
                    })
            })
            .collect();
        for id in cities {
            crate::state::CityWriter::new(tx, id).remove_component(crate::state::OWNER);
        }
        Ok(events)
    }
}
