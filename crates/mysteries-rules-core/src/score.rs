//! Final score (WIN-05, T-104a; AT-WIN-04). Every term and the difficulty percentages come from
//! the caller's `ruleConstants` record `core:ruleConstants/score` (keys `score*`); none is in Rust.
//! Pure: it reads no clock. [`inputs_for`] gathers the terms from state; [`install_score`] puts
//! the score on the victory event through the core's score hook (T-260).

use alloc::collections::BTreeMap;
use alloc::string::String;

use mysteries_core::conquest::magic_victor;
use mysteries_core::options::OptionValue;
use mysteries_core::outcome::{defeated_by, ScoreFigures};
use mysteries_core::state::{GameState, OWNER};
use mysteries_std::ids::WizardId;
use mysteries_std::value::Value;

use crate::setup::{FORTRESS, POPULATION};

/// The game option that sets the difficulty index (SET-02). Absent means 0 (Intro).
pub const DIFFICULTY_OPTION: &str = "core:option/difficulty";

/// Difficulty percentages are indexed 0 (Intro) to 4 (Impossible), as the neutral rules do.
pub const DIFFICULTY_COUNT: usize = 5;

/// The score terms, read from `ruleConstants`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScoreConstants {
    pub fame_per_point: i64,
    pub per_spell: i64,
    pub population_divisor: i64,
    pub per_defeated_wizard: i64,
    pub mastery_cast: i64,
    pub turn_base: i64,
    pub turn_step: i64,
    pub percent_of: i64,
    /// Difficulty multiplier in percent, by difficulty index.
    pub difficulty_pct: [i64; DIFFICULTY_COUNT],
}

/// A `score*` constant the caller did not supply.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingScoreConstant(pub &'static str);

/// Reads the score terms from the caller's `ruleConstants` values.
pub fn score_constants_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<ScoreConstants, MissingScoreConstant> {
    let get = |key: &'static str| values.get(key).copied().ok_or(MissingScoreConstant(key));
    Ok(ScoreConstants {
        fame_per_point: get("scoreFameMultiplier")?,
        per_spell: get("scoreSpell")?,
        population_divisor: get("scoreCityPopDivisor")?,
        per_defeated_wizard: get("scoreWizardDefeated")?,
        mastery_cast: get("scoreMastery")?,
        turn_base: get("scoreBase")?,
        turn_step: get("scoreTurnPenalty")?,
        percent_of: get("scoreShownOfMax")?,
        difficulty_pct: [
            get("scoreDifficultyPct0")?,
            get("scoreDifficultyPct1")?,
            get("scoreDifficultyPct2")?,
            get("scoreDifficultyPct3")?,
            get("scoreDifficultyPct4")?,
        ],
    })
}

/// What a wizard's score is made of at the end of the game.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScoreInputs {
    pub fame: i64,
    pub spells_known: i64,
    /// Total population of the wizard's own cities.
    pub population: i64,
    pub defeated_wizards: i64,
    /// The wizard still keeps a fortress city.
    pub fortress_kept: bool,
    /// This wizard cast the Spell of Dominion.
    pub cast_mastery: bool,
    /// A rival cast the Spell of Dominion; the turn term then no longer applies.
    pub rival_cast_mastery: bool,
    pub turn: i64,
    /// Difficulty index, 0 (Intro) to 4 (Impossible).
    pub difficulty: usize,
}

/// Gathers one wizard's score inputs from state (WIN-05). Fame and known spells are the wizard's
/// own; population and the fortress come from the cities it owns; the Spell of Dominion comes from
/// the magic-victory record; the difficulty from the game option (absent means 0, and an index
/// outside 0 to 4 is clamped to the nearest end).
///
/// `defeated_wizards` counts the wizards this one defeated, from the "defeated by" record the
/// core keeps when a wizard falls (`outcome::defeated_by`).
pub fn inputs_for(s: &GameState, wizard: WizardId) -> Option<ScoreInputs> {
    let w = s.wizards.get(&wizard)?;
    let owned = || {
        s.cities.iter().filter(move |(_, c)| {
            matches!(c.c.get(OWNER), Some(Value::Int(o)) if *o == i64::from(wizard.0))
        })
    };
    let population = owned()
        .map(|(_, c)| match c.c.get(POPULATION) {
            Some(Value::Int(p)) => *p,
            _ => 0,
        })
        .sum();
    let fortress_kept = owned().any(|(_, c)| mysteries_core::cities::is_fortress(c, FORTRESS));
    let victor = magic_victor(s);
    let defeated_wizards = s
        .meta()
        .accumulators
        .keys()
        .filter_map(|k| {
            k.strip_prefix(mysteries_core::outcome::DEFEATED_BY_PREFIX)?
                .parse::<u32>()
                .ok()
        })
        .filter(|victim| defeated_by(s, WizardId(*victim)) == Some(wizard))
        .count();
    let defeated_wizards = i64::try_from(defeated_wizards).unwrap_or(i64::MAX);
    let difficulty = match s.meta().game_options.get(DIFFICULTY_OPTION) {
        Some(OptionValue::Int(d)) => (*d).clamp(0, (DIFFICULTY_COUNT - 1) as i64) as usize,
        _ => 0,
    };
    Some(ScoreInputs {
        fame: (w.fame + crate::offers::enchant_fame(s, wizard)).max(0),
        spells_known: i64::try_from(w.known.len()).unwrap_or(i64::MAX),
        population,
        defeated_wizards,
        fortress_kept,
        cast_mastery: victor == Some(wizard),
        rival_cast_mastery: victor.is_some_and(|v| v != wizard),
        turn: i64::from(s.meta().turn),
        difficulty,
    })
}

/// Installs the score hook (WIN-05, T-260): every `GameEnded` then carries the wizard's score and
/// percentage. Runtime wiring: the caller reads `ruleConstants` into `constants` and installs it
/// once per game, as the phase installers are.
pub fn install_score(state: &mut GameState, constants: ScoreConstants) {
    state
        .score_rule_mut()
        .set(alloc::sync::Arc::new(move |s, wizard| {
            let inputs = inputs_for(s, wizard)?;
            let figures = score_with(&constants, &inputs, false)?;
            Some(ScoreFigures {
                score: figures.score,
                percent: figures.percent,
            })
        }));
}

/// The score before and after the difficulty, and its percentage of the scale.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Score {
    pub raw: i64,
    pub score: i64,
    pub percent: i64,
}

/// The final score (WIN-05). Returns `None` when the difficulty index has no percentage or the
/// scale is zero. Integer maths: the difficulty step and the percentage round toward zero.
pub fn score(k: &ScoreConstants, i: &ScoreInputs) -> Option<Score> {
    score_with(k, i, true)
}

/// [`score`] with the turn term's floor chosen by option `core.score-no-floor`: `no_floor` is
/// the core formula, where the 2,000 - 2 per turn term goes negative after turn 1,000; fixed, the
/// term stops at 0 (WIN-05, standard).
pub fn score_with(k: &ScoreConstants, i: &ScoreInputs, no_floor: bool) -> Option<Score> {
    let pct = *k.difficulty_pct.get(i.difficulty)?;
    if k.percent_of == 0 || k.population_divisor == 0 {
        return None;
    }
    let mut raw = i
        .fame
        .saturating_mul(k.fame_per_point)
        .saturating_add(i.spells_known.saturating_mul(k.per_spell))
        .saturating_add(i.population / k.population_divisor)
        .saturating_add(i.defeated_wizards.saturating_mul(k.per_defeated_wizard));
    if i.cast_mastery {
        raw = raw.saturating_add(k.mastery_cast);
    }
    if i.fortress_kept && !i.rival_cast_mastery {
        let term = k
            .turn_base
            .saturating_sub(k.turn_step.saturating_mul(i.turn));
        raw = raw.saturating_add(if no_floor { term } else { term.max(0) });
    }
    let score = raw.saturating_mul(pct) / 100;
    let percent = score.saturating_mul(100) / k.percent_of;
    Some(Score {
        raw,
        score,
        percent,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn constants() -> ScoreConstants {
        let pairs: [(&str, i64); 13] = [
            ("scoreFameMultiplier", 2),
            ("scoreSpell", 1),
            ("scoreCityPopDivisor", 2),
            ("scoreWizardDefeated", 50),
            ("scoreMastery", 250),
            ("scoreBase", 2000),
            ("scoreTurnPenalty", 2),
            ("scoreShownOfMax", 8000),
            ("scoreDifficultyPct0", 50),
            ("scoreDifficultyPct1", 75),
            ("scoreDifficultyPct2", 100),
            ("scoreDifficultyPct3", 200),
            ("scoreDifficultyPct4", 300),
        ];
        let values: BTreeMap<String, i64> =
            pairs.iter().map(|(k, v)| (String::from(*k), *v)).collect();
        score_constants_from_values(&values).unwrap()
    }

    fn at_turn_300() -> ScoreInputs {
        ScoreInputs {
            fame: 20,
            spells_known: 60,
            population: 40,
            defeated_wizards: 2,
            fortress_kept: true,
            cast_mastery: false,
            rival_cast_mastery: false,
            turn: 300,
            difficulty: 2,
        }
    }

    /// AT-WIN-04: Normal, turn 300, fame 20, 60 spells, population 40, 2 defeated, fortress kept
    /// gives 40 + 60 + 20 + 100 + 1,400 = 1,620, which is 20%.
    #[test]
    fn at_win_04_normal_score_is_1620_and_twenty_percent() {
        let s = score(&constants(), &at_turn_300()).unwrap();
        assert_eq!(s.raw, 1620);
        assert_eq!(s.score, 1620);
        assert_eq!(s.percent, 20);
    }

    #[test]
    fn difficulty_scales_the_score() {
        let mut i = at_turn_300();
        i.difficulty = 0;
        assert_eq!(score(&constants(), &i).unwrap().score, 810);
        i.difficulty = 4;
        assert_eq!(score(&constants(), &i).unwrap().score, 4860);
    }

    #[test]
    fn lost_fortress_or_rival_mastery_drops_the_turn_term() {
        let k = constants();
        let mut i = at_turn_300();
        i.fortress_kept = false;
        assert_eq!(score(&k, &i).unwrap().raw, 220);
        i.fortress_kept = true;
        i.rival_cast_mastery = true;
        assert_eq!(score(&k, &i).unwrap().raw, 220);
    }

    #[test]
    fn mastery_cast_adds_its_term() {
        let mut i = at_turn_300();
        i.cast_mastery = true;
        assert_eq!(score(&constants(), &i).unwrap().raw, 1870);
    }

    /// The core bug is kept: the turn term has no floor, so after turn 1,000 it lowers the score.
    /// At turn 1,500: 40 + 60 + 20 + 100 + (2,000 - 3,000) = -780.
    #[test]
    fn the_turn_term_has_no_floor() {
        let mut i = at_turn_300();
        i.turn = 1500;
        assert_eq!(score(&constants(), &i).unwrap().raw, -780);
    }

    /// One wizard with a city of population 12 and a fortress, and the difficulty option at Hard.
    #[test]
    fn inputs_are_read_from_state() {
        use mysteries_core::options::{set_game_option, OptionValue};
        use mysteries_core::state::{City, Components, GameState, SeatController};
        use mysteries_core::tx::transact;
        use mysteries_core::{Command, Reject};
        use mysteries_std::ids::SeatId;

        let mut st = GameState::new(7, 60, 40);
        crate::install(&mut st);
        for seat in 0..2 {
            st.apply(&Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            })
            .unwrap();
            st.apply(&Command::CreateWizard { seat: SeatId(seat) })
                .unwrap();
        }
        transact(&mut st, |tx| {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(1));
            c.insert(POPULATION.into(), Value::Int(12));
            c.insert(FORTRESS.into(), Value::Bool(true));
            tx.create_city(City { x: 1, y: 1, c });
            Ok::<(), Reject>(())
        })
        .unwrap();
        set_game_option(&mut st, DIFFICULTY_OPTION, OptionValue::Int(3));
        let i = inputs_for(&st, WizardId(1)).unwrap();
        assert_eq!(i.population, 12);
        assert!(i.fortress_kept);
        assert_eq!(i.difficulty, 3);
        assert_eq!(i.defeated_wizards, 0);
        assert!(!i.cast_mastery && !i.rival_cast_mastery);
        assert_eq!(i.spells_known, 0);
        assert!(inputs_for(&st, WizardId(9)).is_none());
    }

    #[test]
    fn inputs_for_includes_enchant_fame() {
        use mysteries_core::state::{Enchantment, SeatController, TargetRef};
        use mysteries_core::tx::transact;
        use mysteries_core::Command;
        use mysteries_std::ids::SeatId;

        let mut st = GameState::new(7, 60, 40);
        crate::install(&mut st);
        st.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        st.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        st.ruleset_mut().enchant_rules.insert(
            "core:spell/noble-cause".into(),
            vec![("global:fame".into(), 6)],
        );
        transact(&mut st, |tx| {
            mysteries_core::state::WizardWriter::new(tx, WizardId(1)).set_fame(2);
            tx.create_enchantment(Enchantment {
                caster: WizardId(1),
                target: TargetRef::World,
                record: "core:spell/noble-cause".into(),
                upkeep: 0,
                cost: 0,
            });
            Ok::<(), mysteries_core::Reject>(())
        })
        .unwrap();
        let i = inputs_for(&st, WizardId(1)).unwrap();
        assert_eq!(i.fame, 8);
    }

    #[test]
    fn missing_constant_is_named() {
        let err = score_constants_from_values(&BTreeMap::new()).unwrap_err();
        assert_eq!(err, MissingScoreConstant("scoreFameMultiplier"));
    }
}
