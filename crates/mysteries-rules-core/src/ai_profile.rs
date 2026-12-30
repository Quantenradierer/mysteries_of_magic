//! AI profiles: personalities and objectives (T-097; AI-01, AI-05, AI-06; design).
//!
//! An AI profile record lists the personalities (each with its personality modifier, PM) and the
//! objectives an AI wizard may roll at game start. The roll follows standard
//! `core rule`: the weight of each entry is the entry's weight for the
//! wizard's primary realm (the realm with the most books; a tie goes to the first realm in ID
//! order, as standard's scan keeps the first maximum) plus the weights of the wizard_traits the wizard
//! holds; a personality barred for the primary realm weighs 0. One die then picks from the sum.
//! Nothing is stored here: setup sends the result as `Command::SetAiProfile`, the personality
//! lands in `Wizard::personality` and the objective in the wizard option `core:ai/objective`.
//! Every number comes from the record.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::options::{OptionValue, AI_OBJECTIVE};
use mysteries_core::GameState;
use mysteries_std::ids::WizardId;

/// One personality of a profile (AI-05): its key, modifier and roll weights.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PersonalitySpec {
    pub id: String,
    /// The personality modifier of the hostility check (AI-05).
    pub modifier: i64,
    pub name_key: Option<String>,
    pub realm_weights: BTreeMap<String, i64>,
    pub wizard_trait_weights: BTreeMap<String, i64>,
    pub barred_realms: BTreeSet<String>,
}

/// One objective of a profile (AI-06): its key and roll weights.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ObjectiveSpec {
    pub id: String,
    pub name_key: Option<String>,
    pub realm_weights: BTreeMap<String, i64>,
    pub wizard_trait_weights: BTreeMap<String, i64>,
}

/// The profile an AI seat plays with, as the setup reads it.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AiProfileSpec {
    pub id: String,
    pub personalities: Vec<PersonalitySpec>,
    pub objectives: Vec<ObjectiveSpec>,
}

/// The result of a roll: the personality key and the objective's position in the profile.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AiRoll {
    pub personality: Option<String>,
    pub objective: Option<u32>,
}

/// What the mirror screen shows of one AI wizard (AT-AI-01): the personality and objective keys,
/// with their catalogue keys for the names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MirrorView {
    pub personality: Option<String>,
    pub personality_name_key: Option<String>,
    pub objective: Option<String>,
    pub objective_name_key: Option<String>,
}

/// The realm holding the most books; the first realm in ID order wins a tie (standard keeps the first
/// maximum). `None` when no realm has a book.
pub fn primary_realm(books: &BTreeMap<String, i64>) -> Option<&str> {
    let mut best: Option<(&str, i64)> = None;
    for (realm, count) in books {
        if *count > 0 && best.is_none_or(|(_, n)| *count > n) {
            best = Some((realm.as_str(), *count));
        }
    }
    best.map(|(realm, _)| realm)
}

/// A weighted pick (standard: one die over the sum, subtract each weight in order until the roll is
/// no longer positive). `draw(sides)` returns 1 to `sides`. All weights zero: a uniform pick.
fn pick(weights: &[i64], draw: &mut dyn FnMut(u32) -> u32) -> usize {
    let total: i64 = weights.iter().map(|w| (*w).max(0)).sum();
    if total <= 0 {
        let sides = u32::try_from(weights.len()).unwrap_or(u32::MAX).max(1);
        return (draw(sides).max(1) - 1) as usize;
    }
    let sides = u32::try_from(total).unwrap_or(u32::MAX);
    let mut left = i64::from(draw(sides));
    let mut index = 0;
    left -= weights[0].max(0);
    while left > 0 && index + 1 < weights.len() {
        index += 1;
        left -= weights[index].max(0);
    }
    index
}

fn weight(
    realms: &BTreeMap<String, i64>,
    wizard_traits: &BTreeMap<String, i64>,
    primary: Option<&str>,
    held: &BTreeSet<String>,
) -> i64 {
    let base = primary.and_then(|r| realms.get(r)).copied().unwrap_or(0);
    let extra: i64 = wizard_traits
        .iter()
        .filter(|(id, _)| held.contains(*id))
        .map(|(_, w)| *w)
        .sum();
    (base + extra).max(0)
}

impl AiProfileSpec {
    /// The personality's modifier (AI-05) by its key.
    pub fn modifier_of(&self, personality: &str) -> Option<i64> {
        self.personalities
            .iter()
            .find(|p| p.id == personality)
            .map(|p| p.modifier)
    }

    /// Rolls a personality and an objective for a wizard with `books` by realm and the wizard_traits it
    /// `held`. A list that is empty rolls nothing. `draw(sides)` is one die, 1 to `sides`.
    pub fn roll(
        &self,
        books: &BTreeMap<String, i64>,
        held: &BTreeSet<String>,
        draw: &mut dyn FnMut(u32) -> u32,
    ) -> AiRoll {
        let primary = primary_realm(books);
        let personality = if self.personalities.is_empty() {
            None
        } else {
            let weights: Vec<i64> = self
                .personalities
                .iter()
                .map(|p| {
                    if primary.is_some_and(|r| p.barred_realms.contains(r)) {
                        0
                    } else {
                        weight(&p.realm_weights, &p.wizard_trait_weights, primary, held)
                    }
                })
                .collect();
            Some(self.personalities[pick(&weights, draw)].id.clone())
        };
        let objective = if self.objectives.is_empty() {
            None
        } else {
            let weights: Vec<i64> = self
                .objectives
                .iter()
                .map(|o| weight(&o.realm_weights, &o.wizard_trait_weights, primary, held))
                .collect();
            u32::try_from(pick(&weights, draw)).ok()
        };
        AiRoll {
            personality,
            objective,
        }
    }

    /// What the mirror screen shows of `wizard`: its personality and objective, read from the
    /// state (AT-AI-01). `None` for an unknown wizard.
    pub fn mirror(&self, state: &GameState, wizard: WizardId) -> Option<MirrorView> {
        let row = state.wizards.get(&wizard)?;
        let personality = row
            .personality
            .as_ref()
            .and_then(|id| self.personalities.iter().find(|p| &p.id == id));
        let objective = match row.options.get(AI_OBJECTIVE) {
            Some(OptionValue::Int(i)) => usize::try_from(*i)
                .ok()
                .and_then(|i| self.objectives.get(i)),
            _ => None,
        };
        Some(MirrorView {
            personality: row.personality.clone(),
            personality_name_key: personality.and_then(|p| p.name_key.clone()),
            objective: objective.map(|o| o.id.clone()),
            objective_name_key: objective.and_then(|o| o.name_key.clone()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::string::ToString;
    use mysteries_std::rng::Rng;

    fn weights(pairs: &[(&str, i64)]) -> BTreeMap<String, i64> {
        pairs.iter().map(|(k, v)| (k.to_string(), *v)).collect()
    }

    fn profile() -> AiProfileSpec {
        AiProfileSpec {
            id: "t:ai".into(),
            personalities: alloc::vec![
                PersonalitySpec {
                    id: "calm".into(),
                    modifier: 20,
                    realm_weights: weights(&[("a", 1), ("b", 5)]),
                    wizard_trait_weights: weights(&[("r", 4)]),
                    ..Default::default()
                },
                PersonalitySpec {
                    id: "grim".into(),
                    modifier: -50,
                    realm_weights: weights(&[("a", 5), ("b", 1)]),
                    barred_realms: ["b".to_string()].into_iter().collect(),
                    ..Default::default()
                },
            ],
            objectives: alloc::vec![
                ObjectiveSpec {
                    id: "plain".into(),
                    ..Default::default()
                },
                ObjectiveSpec {
                    id: "bold".into(),
                    realm_weights: weights(&[("a", 3)]),
                    ..Default::default()
                },
            ],
        }
    }

    #[test]
    fn the_primary_realm_is_the_most_books_and_ties_go_to_the_first_id() {
        assert_eq!(primary_realm(&weights(&[("a", 2), ("b", 5)])), Some("b"));
        assert_eq!(primary_realm(&weights(&[("a", 3), ("b", 3)])), Some("a"));
        assert_eq!(primary_realm(&weights(&[("a", 0)])), None);
        assert_eq!(primary_realm(&BTreeMap::new()), None);
    }

    #[test]
    fn a_barred_personality_never_rolls_for_that_primary_realm() {
        let p = profile();
        let books = weights(&[("b", 6)]);
        let mut rng = Rng::from_seed(7);
        for _ in 0..200 {
            let roll = p.roll(&books, &BTreeSet::new(), &mut |n| rng.die(n));
            assert_eq!(roll.personality.as_deref(), Some("calm"));
        }
    }

    #[test]
    fn weights_follow_the_realm_row_and_the_wizard_traits() {
        let p = profile();
        let books = weights(&[("a", 6)]);
        let mut rng = Rng::from_seed(11);
        let (mut grim, mut calm) = (0, 0);
        for _ in 0..6000 {
            match p
                .roll(&books, &BTreeSet::new(), &mut |n| rng.die(n))
                .personality
                .as_deref()
            {
                Some("grim") => grim += 1,
                _ => calm += 1,
            }
        }
        // 5 to 1 without the wizard_trait.
        assert!((4800..5200).contains(&grim), "{grim} {calm}");
        // The wizard_trait adds 4 to calm: 5 to 5.
        let held: BTreeSet<String> = ["r".to_string()].into_iter().collect();
        let mut grim = 0;
        for _ in 0..6000 {
            if p.roll(&books, &held, &mut |n| rng.die(n))
                .personality
                .as_deref()
                == Some("grim")
            {
                grim += 1;
            }
        }
        assert!((2800..3200).contains(&grim), "{grim}");
    }

    #[test]
    fn an_all_zero_row_rolls_uniformly_and_an_empty_list_rolls_nothing() {
        let p = profile();
        let mut rng = Rng::from_seed(3);
        let mut seen = BTreeSet::new();
        for _ in 0..100 {
            let r = p.roll(&BTreeMap::new(), &BTreeSet::new(), &mut |n| rng.die(n));
            seen.insert(r.objective);
        }
        assert_eq!(seen.len(), 2);
        let none = AiProfileSpec::default().roll(&BTreeMap::new(), &BTreeSet::new(), &mut |n| n);
        assert_eq!(
            none,
            AiRoll {
                personality: None,
                objective: None
            }
        );
    }
}
