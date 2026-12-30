//! Wizard creation rules (T-057; SET-06 to SET-08, SET-12, SET-13, SET-16; design). A custom
//! wizard is a `WizardSpec`: a name and portrait, a difficulty, a race, book counts per realm and
//! the wizard_traits taken. `WizardCatalogue::check` refuses it with a typed reason or returns the plan:
//! the picks spent and the starting casting skill. Nothing is stored in state; the caller applies
//! the wizard as setup commands once the state can hold it.
//!
//! Every number comes from the catalogue (`ruleConstants`, `wizard_trait`, `realm` and `race` records).
//! Prerequisites and race availability are expressions (mysteries-rules `expr`) over a wizard context:
//! `books.<realm key>` (book count), `maxBooks`, `realmsHeld` (realms with one book or more),
//! `realmsWithTwo` (realms with two books or more) and `has.<wizard_trait key>` (the wizard_trait is taken).
//! A key is the last segment of the record ID (`test:realm/alpha` gives `alpha`). A `-` in the key
//! becomes `_` in the name: `core:wizardTrait/chaos-mastery` is `has.chaos_mastery`. Two
//! records whose names match (`a-b` and `a_b`) are refused, and so is a name that is not an
//! identifier after the mapping (`9-lives`).

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_rules::expr::{Expr, Field as SchemaField, Ty, Value};

/// A spellbook realm: the realms it may not be held with (SET-09).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RealmSpec {
    pub id: String,
    pub exclusive_with: Vec<String>,
}

/// A wizard_trait: its picks, its prerequisite expression (`None` when it has none) and the starting
/// casting skill it adds (SET-16).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WizardTraitSpec {
    pub id: String,
    pub picks: u32,
    pub skill_bonus: i64,
    pub requires: Option<String>,
}

/// A race and the condition under which it is offered (`None`: always).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RaceSpec {
    pub id: String,
    pub availability: Option<String>,
}

/// The wizard content of a load. `difficulties` lists the difficulty IDs easiest first (their
/// index is the position); `constants` are the `ruleConstants` values by name.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct WizardContent {
    pub difficulties: Vec<String>,
    pub constants: BTreeMap<String, i64>,
    pub realms: Vec<RealmSpec>,
    pub wizard_traits: Vec<WizardTraitSpec>,
    pub races: Vec<RaceSpec>,
}

/// A wizard a player builds (SET-07). Books are `realm` IDs with their counts, wizard_traits are
/// `wizard_trait` IDs and `race` names a `race` ID.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WizardSpec {
    pub name: String,
    pub portrait: u32,
    pub difficulty: String,
    pub race: String,
    pub books: BTreeMap<String, u32>,
    pub wizard_traits: Vec<String>,
}

/// The starting state of a wizard (SET-07, ECO-10): what setup writes to the wizard row and the
/// capital's units. `explain` lists the starting skill's terms (the books and each wizard_trait bonus).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WizardStart {
    pub realm_books: BTreeMap<String, i64>,
    pub skill_points: i64,
    pub alchemy: bool,
    /// The grade of the capital's starting units when the wizard holds Alchemy.
    pub grade: Option<i64>,
    /// The starting spells (SET-11): empty from `WizardCatalogue::start`, which has no spell
    /// content. The caller fills them from the player's picks, checked by
    /// `SpellCatalogue::check_starting`; setup writes them as the known spells (T-154a).
    pub picks: Vec<String>,
    /// The wizard_traits the wizard holds, in the spec's order (T-097: the AI profile roll reads them).
    pub wizard_traits: Vec<String>,
    pub explain: Vec<(String, i64)>,
}

/// The Lunarias wizard_trait (WLD-31): its holder starts on Lunarius and may take a Lunarias race.
pub const LUNARIAS_WIZARD_TRAIT: &str = "core:wizardTrait/lunarias";

/// Whether a wizard holding `wizard_traits` is Lunarias (rules read the wizard_trait, never the seat).
pub fn is_lunarias(wizard_traits: &[String]) -> bool {
    wizard_traits.iter().any(|r| r == LUNARIAS_WIZARD_TRAIT)
}

impl WizardStart {
    /// Whether this wizard holds the Lunarias wizard_trait.
    pub fn lunarias(&self) -> bool {
        is_lunarias(&self.wizard_traits)
    }

    /// The start of a wizard known only by its books and starting spells (T-390): the books as
    /// held, `skill_per_book` per book as the casting skill (the wizard_trait bonuses are not known),
    /// no Alchemy. `WizardCatalogue::start` is the checked path for a full wizard spec.
    pub fn from_books(
        books: &BTreeMap<String, u32>,
        skill_per_book: i64,
        picks: Vec<String>,
    ) -> WizardStart {
        let total: u32 = books.values().sum();
        let skill = skill_per_book * i64::from(total);
        WizardStart {
            realm_books: books
                .iter()
                .filter(|(_, n)| **n > 0)
                .map(|(realm, n)| (realm.clone(), i64::from(*n)))
                .collect(),
            skill_points: mysteries_core::magic::points_for_skill(skill),
            alchemy: false,
            grade: None,
            picks,
            wizard_traits: Vec::new(),
            explain: alloc::vec![(String::from("books"), skill)],
        }
    }

    /// Computes a wizard's starting state from books, wizard_traits, wizard_trait skill bonuses, and the
    /// Alchemy starting unit grade.
    pub fn from_books_and_wizard_traits(
        books: &BTreeMap<String, u32>,
        skill_per_book: i64,
        picks: Vec<String>,
        wizard_traits: Vec<String>,
        wizard_trait_bonuses: &BTreeMap<String, i64>,
        alchemy_grade: i64,
    ) -> WizardStart {
        let mut ws = Self::from_books(books, skill_per_book, picks);
        if !wizard_traits.is_empty() {
            let total_books: u32 = books.values().sum();
            let wizard_trait_skill: i64 = wizard_traits.iter().filter_map(|r| wizard_trait_bonuses.get(r)).sum();
            ws.skill_points = mysteries_core::magic::points_for_skill(
                skill_per_book * i64::from(total_books) + wizard_trait_skill,
            );
            ws.alchemy = wizard_traits
                .iter()
                .any(|r| r == mysteries_core::magic::ALCHEMY_WIZARD_TRAIT);
            ws.grade = ws.alchemy.then_some(alchemy_grade);
            ws.wizard_traits = wizard_traits;
        }
        ws
    }
}

/// A checked wizard: the picks spent, the books held and the starting casting skill.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WizardPlan {
    pub picks: u32,
    pub books: u32,
    pub skill: i64,
}

/// Why a wizard is refused. A refused wizard changes nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum WizardRefusal {
    /// The name is empty or longer than `maxNameLength`.
    Name {
        len: usize,
        max: i64,
    },
    /// The portrait is not below `portraitCount`.
    Portrait(u32),
    UnknownDifficulty(String),
    /// Custom wizards need a difficulty at or above `customWizardMinIndex` (SET-06).
    CustomDifficulty(String),
    UnknownRace(String),
    RaceUnavailable(String),
    UnknownRealm(String),
    /// Two realms that may not be held together, in ID order.
    Exclusive(String, String),
    UnknownWizardTrait(String),
    DuplicateWizardTrait(String),
    TooManyWizardTraits {
        count: usize,
        max: i64,
    },
    /// The picks spent are not exactly `wizardPicks` (SET-08).
    Picks {
        used: u32,
        budget: i64,
    },
    /// A wizard_trait whose prerequisite is not met (SET-12).
    Prerequisite(String),
    /// A named integer the content does not give.
    MissingConstant(String),
}

/// Why the wizard content cannot be used: a condition that does not compile, or a key that is
/// not an identifier or is used twice.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum WizardCatalogueError {
    Condition { id: String, reason: String },
    Key(String),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Slot {
    Books(usize),
    MaxBooks,
    RealmsHeld,
    RealmsWithTwo,
    Has(usize),
}

/// The wizard rules, checked and compiled once.
pub struct WizardCatalogue {
    difficulties: Vec<String>,
    constants: BTreeMap<String, i64>,
    realms: Vec<RealmSpec>,
    wizard_traits: Vec<WizardTraitSpec>,
    races: Vec<RaceSpec>,
    layout: Vec<(String, Slot)>,
    wizard_trait_exprs: Vec<Option<Expr>>,
    race_exprs: Vec<Option<Expr>>,
}

fn key(id: &str) -> &str {
    id.rsplit_once('/').map_or(id, |(_, name)| name)
}

/// The expression name of a record: its key with each `-` replaced by `_`. The
/// grammar reads `-` as minus, so `core:wizardTrait/chaos-mastery` is `has.chaos_mastery`.
fn name(id: &str) -> String {
    key(id).replace('-', "_")
}

fn is_key(s: &str) -> bool {
    !s.is_empty()
        && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
        && !s.as_bytes()[0].is_ascii_digit()
}

impl WizardCatalogue {
    /// Sorts the records by ID, builds the context layout and compiles every prerequisite and
    /// availability expression against it.
    pub fn new(mut content: WizardContent) -> Result<Self, WizardCatalogueError> {
        content.realms.sort_by(|a, b| a.id.cmp(&b.id));
        content.wizard_traits.sort_by(|a, b| a.id.cmp(&b.id));
        content.races.sort_by(|a, b| a.id.cmp(&b.id));
        let mut layout: Vec<(String, Slot)> = Vec::new();
        let mut realm_keys = BTreeSet::new();
        let mut wizard_trait_keys = BTreeSet::new();
        for (i, realm) in content.realms.iter().enumerate() {
            let k = name(&realm.id);
            if !is_key(&k) || !realm_keys.insert(k.clone()) {
                return Err(WizardCatalogueError::Key(realm.id.clone()));
            }
            layout.push((format!("books.{k}"), Slot::Books(i)));
        }
        layout.push(("maxBooks".into(), Slot::MaxBooks));
        layout.push(("realmsHeld".into(), Slot::RealmsHeld));
        layout.push(("realmsWithTwo".into(), Slot::RealmsWithTwo));
        for (i, wizard_trait) in content.wizard_traits.iter().enumerate() {
            let k = name(&wizard_trait.id);
            if !is_key(&k) || !wizard_trait_keys.insert(k.clone()) {
                return Err(WizardCatalogueError::Key(wizard_trait.id.clone()));
            }
            layout.push((format!("has.{k}"), Slot::Has(i)));
        }
        let fields: Vec<SchemaField<'_>> = layout
            .iter()
            .map(|(path, slot)| SchemaField {
                path,
                ty: if matches!(slot, Slot::Has(_)) {
                    Ty::Bool
                } else {
                    Ty::Int
                },
            })
            .collect();
        let compile = |id: &str, src: &str| {
            Expr::compile_cond(src, &fields).map_err(|e| WizardCatalogueError::Condition {
                id: id.to_string(),
                reason: format!("{:?} at byte {}", e.kind, e.span.start),
            })
        };
        let wizard_trait_exprs = content
            .wizard_traits
            .iter()
            .map(|r| {
                r.requires
                    .as_deref()
                    .map(|src| compile(&r.id, src))
                    .transpose()
            })
            .collect::<Result<Vec<_>, _>>()?;
        let race_exprs = content
            .races
            .iter()
            .map(|r| {
                r.availability
                    .as_deref()
                    .map(|src| compile(&r.id, src))
                    .transpose()
            })
            .collect::<Result<Vec<_>, _>>()?;
        Ok(WizardCatalogue {
            difficulties: content.difficulties,
            constants: content.constants,
            realms: content.realms,
            wizard_traits: content.wizard_traits,
            races: content.races,
            layout,
            wizard_trait_exprs,
            race_exprs,
        })
    }

    /// Checks a wizard against the rules and returns its plan, or the first refusal found in the
    /// order: name, portrait, difficulty, race, books, wizard_traits, picks, prerequisites.
    pub fn check(&self, w: &WizardSpec) -> Result<WizardPlan, WizardRefusal> {
        let len = w.name.chars().count();
        let max_name = self.constant("maxNameLength")?;
        if len == 0 || i64::try_from(len).unwrap_or(i64::MAX) > max_name {
            return Err(WizardRefusal::Name { len, max: max_name });
        }
        if i64::from(w.portrait) >= self.constant("portraitCount")? {
            return Err(WizardRefusal::Portrait(w.portrait));
        }
        let Some(difficulty) = self.difficulties.iter().position(|d| *d == w.difficulty) else {
            return Err(WizardRefusal::UnknownDifficulty(w.difficulty.clone()));
        };
        if i64::try_from(difficulty).unwrap_or(i64::MAX) < self.constant("customWizardMinIndex")? {
            return Err(WizardRefusal::CustomDifficulty(w.difficulty.clone()));
        }
        self.check_picks(w, self.constant("wizardPicks")?)
    }

    /// Checks an AI wizard (AI-10, T-097b1): the books, wizard_traits, race and prerequisites as for a
    /// custom wizard, with `budget` picks (11, 13 or 15 by difficulty) instead of `wizardPicks`, and
    /// no name, portrait or custom-difficulty rule: AI wizards are not custom wizards.
    pub fn check_ai(&self, w: &WizardSpec, budget: i64) -> Result<WizardPlan, WizardRefusal> {
        self.check_picks(w, budget)
    }

    fn check_picks(&self, w: &WizardSpec, budget: i64) -> Result<WizardPlan, WizardRefusal> {
        let Some(race) = self.races.iter().position(|r| r.id == w.race) else {
            return Err(WizardRefusal::UnknownRace(w.race.clone()));
        };
        let ctx = self.context(w);
        if !holds(self.race_exprs[race].as_ref(), &ctx) {
            return Err(WizardRefusal::RaceUnavailable(w.race.clone()));
        }
        for (id, _) in w.books.iter().filter(|(_, n)| **n > 0) {
            let Some(realm) = self.realms.iter().find(|r| r.id == *id) else {
                return Err(WizardRefusal::UnknownRealm(id.clone()));
            };
            for other in &realm.exclusive_with {
                if w.books.get(other).is_some_and(|n| *n > 0) {
                    let (a, b) = if id <= other {
                        (id, other)
                    } else {
                        (other, id)
                    };
                    return Err(WizardRefusal::Exclusive(a.clone(), b.clone()));
                }
            }
        }
        let mut taken = BTreeSet::new();
        for id in &w.wizard_traits {
            if !self.wizard_traits.iter().any(|r| r.id == *id) {
                return Err(WizardRefusal::UnknownWizardTrait(id.clone()));
            }
            if !taken.insert(id) {
                return Err(WizardRefusal::DuplicateWizardTrait(id.clone()));
            }
        }
        let max_wizard_traits = self.constant("maxWizardTraits")?;
        if i64::try_from(w.wizard_traits.len()).unwrap_or(i64::MAX) > max_wizard_traits {
            return Err(WizardRefusal::TooManyWizardTraits {
                count: w.wizard_traits.len(),
                max: max_wizard_traits,
            });
        }
        let books: u32 = w.books.values().sum();
        let wizard_trait_picks: u32 = w.wizard_traits.iter().map(|id| self.wizard_trait(id).picks).sum();
        let used = books + wizard_trait_picks;
        if i64::from(used) != budget {
            return Err(WizardRefusal::Picks { used, budget });
        }
        for id in &w.wizard_traits {
            if !self.wizard_trait_met(id, &ctx) {
                return Err(WizardRefusal::Prerequisite(id.clone()));
            }
        }
        let skill = self.constant("skillPerBook")? * i64::from(books)
            + w.wizard_traits
                .iter()
                .map(|id| self.wizard_trait(id).skill_bonus)
                .sum::<i64>();
        Ok(WizardPlan {
            picks: used,
            books,
            skill,
        })
    }

    /// The picks a wizard spends: its books and its wizard_traits' picks.
    pub fn picks_used(&self, w: &WizardSpec) -> i64 {
        let books: u32 = w.books.values().sum();
        let wizard_traits: u32 = w
            .wizard_traits
            .iter()
            .filter_map(|id| self.wizard_traits.iter().find(|r| r.id == *id))
            .map(|r| r.picks)
            .sum();
        i64::from(books + wizard_traits)
    }

    /// Fills an AI wizard's picks up to `budget` (AI-10, T-097b1; standard
    /// `core rule`, phase 5). `base` is the wizard as its preset gives it.
    /// Each try draws a trait type 1 to 8 and a value 1 to 4: a type up to the number of
    /// `fill_realms` adds that many books to that realm, the others take a random wizard_trait. A try
    /// that would overspend, break an exclusion or a prerequisite, or hold too many wizard_traits is
    /// dropped, and the fill stops at the budget or after `FILL_TRIES` tries. `draw(sides)` is a die
    /// from 1 to `sides`.
    pub fn fill_ai(
        &self,
        base: &WizardSpec,
        budget: i64,
        fill_realms: &[String],
        draw: &mut dyn FnMut(u32) -> u32,
    ) -> WizardSpec {
        const FILL_TRIES: u32 = 400;
        let mut w = base.clone();
        let max_wizard_traits = self.constant("maxWizardTraits").unwrap_or(0);
        for _ in 0..FILL_TRIES {
            let left = budget - self.picks_used(&w);
            if left <= 0 {
                break;
            }
            let kind = draw(8) as usize;
            let value = draw(4).min(u32::try_from(left).unwrap_or(u32::MAX));
            let mut trial = w.clone();
            if kind <= fill_realms.len() && kind <= 5 {
                *trial
                    .books
                    .entry(fill_realms[kind - 1].clone())
                    .or_insert(0) += value;
            } else if !self.wizard_traits.is_empty() {
                let pick = &self.wizard_traits[draw(self.wizard_traits.len() as u32) as usize - 1];
                if trial.wizard_traits.contains(&pick.id)
                    || i64::from(pick.picks) > left
                    || i64::try_from(trial.wizard_traits.len()).unwrap_or(i64::MAX) >= max_wizard_traits
                {
                    continue;
                }
                trial.wizard_traits.push(pick.id.clone());
            } else {
                continue;
            }
            let used = self.picks_used(&trial);
            if used <= budget && self.check_ai(&trial, used).is_ok() {
                w = trial;
            }
        }
        w
    }

    /// The starting state of a checked wizard (SET-07, ECO-07, ECO-10; design): the books by
    /// realm, the starting skill points (`points_for_skill` of the starting skill), whether the
    /// Alchemy wizard_trait is held, and the explain terms of the starting skill.
    pub fn start(&self, w: &WizardSpec) -> Result<WizardStart, WizardRefusal> {
        let plan = self.check(w)?;
        self.start_of(w, plan)
    }

    /// The starting state of an AI wizard with `budget` picks (AI-10, T-097b1).
    pub fn start_ai(&self, w: &WizardSpec, budget: i64) -> Result<WizardStart, WizardRefusal> {
        let plan = self.check_ai(w, budget)?;
        self.start_of(w, plan)
    }

    fn start_of(&self, w: &WizardSpec, plan: WizardPlan) -> Result<WizardStart, WizardRefusal> {
        let alchemy = w
            .wizard_traits
            .iter()
            .any(|id| id == mysteries_core::magic::ALCHEMY_WIZARD_TRAIT);
        // The Alchemy grade of the starting units is the record's `alchemyWizardTraitWeaponGrade`.
        let grade = if alchemy {
            Some(self.constant("alchemyWizardTraitWeaponGrade")?)
        } else {
            None
        };
        let mut explain = Vec::with_capacity(w.wizard_traits.len() + 1);
        explain.push((
            String::from("books"),
            self.constant("skillPerBook")? * i64::from(plan.books),
        ));
        for id in &w.wizard_traits {
            let bonus = self.wizard_trait(id).skill_bonus;
            if bonus != 0 {
                explain.push((format!("wizard_trait:{id}"), bonus));
            }
        }
        Ok(WizardStart {
            realm_books: w
                .books
                .iter()
                .filter(|(_, n)| **n > 0)
                .map(|(realm, n)| (realm.clone(), i64::from(*n)))
                .collect(),
            skill_points: mysteries_core::magic::points_for_skill(plan.skill),
            alchemy,
            grade,
            picks: Vec::new(),
            wizard_traits: w.wizard_traits.clone(),
            explain,
        })
    }

    /// Whether a wizard_trait is selectable for this wizard's books and wizard_traits (SET-12: greyed out
    /// until its prerequisite holds). A wizard_trait with no prerequisite is always selectable.
    pub fn wizard_trait_open(&self, w: &WizardSpec, wizard_trait: &str) -> Result<bool, WizardRefusal> {
        if !self.wizard_traits.iter().any(|r| r.id == wizard_trait) {
            return Err(WizardRefusal::UnknownWizardTrait(wizard_trait.to_string()));
        }
        Ok(self.wizard_trait_met(wizard_trait, &self.context(w)))
    }

    /// Checks only the race of `w` against the race's availability expression (SET-13, WLD-31):
    /// a Lunarias race needs the Lunarias wizard_trait.
    pub fn check_race(&self, w: &WizardSpec) -> Result<(), WizardRefusal> {
        let Some(race) = self.races.iter().position(|r| r.id == w.race) else {
            return Err(WizardRefusal::UnknownRace(w.race.clone()));
        };
        if holds(self.race_exprs[race].as_ref(), &self.context(w)) {
            Ok(())
        } else {
            Err(WizardRefusal::RaceUnavailable(w.race.clone()))
        }
    }

    /// The race IDs this wizard may pick, in ID order (SET-13).
    pub fn available_races(&self, w: &WizardSpec) -> Vec<String> {
        let ctx = self.context(w);
        self.races
            .iter()
            .enumerate()
            .filter(|(i, _)| holds(self.race_exprs[*i].as_ref(), &ctx))
            .map(|(_, r)| r.id.clone())
            .collect()
    }

    fn constant(&self, name: &str) -> Result<i64, WizardRefusal> {
        self.constants
            .get(name)
            .copied()
            .ok_or_else(|| WizardRefusal::MissingConstant(name.to_string()))
    }

    fn wizard_trait(&self, id: &str) -> &WizardTraitSpec {
        // `check` has already refused unknown wizard_traits, and `wizard_trait_open` checks before it calls.
        self.wizard_traits
            .iter()
            .find(|r| r.id == id)
            .expect("wizard_trait IDs are checked before use")
    }

    fn wizard_trait_met(&self, id: &str, ctx: &[Value<'static>]) -> bool {
        let index = self.wizard_traits.iter().position(|r| r.id == id);
        index.is_none_or(|i| holds(self.wizard_trait_exprs[i].as_ref(), ctx))
    }

    /// The context values in layout order.
    fn context(&self, w: &WizardSpec) -> Vec<Value<'static>> {
        let counts: Vec<i64> = self
            .realms
            .iter()
            .map(|r| i64::from(w.books.get(&r.id).copied().unwrap_or(0)))
            .collect();
        let max_books = counts.iter().copied().max().unwrap_or(0);
        let held = counts.iter().filter(|n| **n >= 1).count() as i64;
        let two = counts.iter().filter(|n| **n >= 2).count() as i64;
        self.layout
            .iter()
            .map(|(_, slot)| match *slot {
                Slot::Books(i) => Value::Int(counts[i]),
                Slot::MaxBooks => Value::Int(max_books),
                Slot::RealmsHeld => Value::Int(held),
                Slot::RealmsWithTwo => Value::Int(two),
                Slot::Has(i) => Value::Bool(w.wizard_traits.contains(&self.wizard_traits[i].id)),
            })
            .collect()
    }
}

/// A condition holds when it is absent or evaluates to true. An expression that cannot be
/// evaluated on this context does not hold.
fn holds(expr: Option<&Expr>, ctx: &[Value<'static>]) -> bool {
    expr.is_none_or(|e| e.eval_cond(ctx).unwrap_or(false))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn realm(id: &str) -> RealmSpec {
        RealmSpec {
            id: id.into(),
            exclusive_with: Vec::new(),
        }
    }

    #[test]
    fn a_condition_that_does_not_compile_is_refused_at_load() {
        let content = WizardContent {
            wizard_traits: alloc::vec![WizardTraitSpec {
                id: "test:wizardTrait/bad".into(),
                picks: 1,
                skill_bonus: 0,
                requires: Some("books.nowhere >= 4".into()),
            }],
            ..WizardContent::default()
        };
        assert!(matches!(
            WizardCatalogue::new(content),
            Err(WizardCatalogueError::Condition { id, .. }) if id == "test:wizardTrait/bad"
        ));
    }

    #[test]
    fn two_records_with_one_key_are_refused() {
        let content = WizardContent {
            realms: alloc::vec![realm("test:realm/alpha"), realm("other:realm/alpha")],
            ..WizardContent::default()
        };
        assert!(matches!(
            WizardCatalogue::new(content),
            Err(WizardCatalogueError::Key(_))
        ));
    }

    fn wizard_trait(id: &str, requires: Option<&str>) -> WizardTraitSpec {
        WizardTraitSpec {
            id: id.into(),
            picks: 1,
            skill_bonus: 0,
            requires: requires.map(Into::into),
        }
    }

    fn wizard(books: &[(&str, u32)], wizard_traits: &[&str]) -> WizardSpec {
        WizardSpec {
            name: "Test".into(),
            portrait: 0,
            difficulty: "normal".into(),
            race: "test:race/human".into(),
            books: books.iter().map(|(id, n)| ((*id).into(), *n)).collect(),
            wizard_traits: wizard_traits.iter().map(|id| (*id).into()).collect(),
        }
    }

    #[test]
    fn a_hyphenated_wizard_trait_is_named_with_underscores() {
        let content = WizardContent {
            wizard_traits: alloc::vec![
                wizard_trait("core:wizardTrait/chaos-mastery", None),
                wizard_trait("core:wizardTrait/mana-focus", Some("has.chaos_mastery")),
            ],
            races: alloc::vec![RaceSpec {
                id: "test:race/seer".into(),
                availability: Some("has.chaos_mastery".into()),
            }],
            ..WizardContent::default()
        };
        let catalogue = WizardCatalogue::new(content).expect("the mapped name compiles");
        let without = wizard(&[], &[]);
        assert_eq!(
            catalogue.wizard_trait_open(&without, "core:wizardTrait/mana-focus"),
            Ok(false)
        );
        assert_eq!(catalogue.available_races(&without), Vec::<String>::new());
        let taken = wizard(&[], &["core:wizardTrait/chaos-mastery"]);
        assert_eq!(
            catalogue.wizard_trait_open(&taken, "core:wizardTrait/mana-focus"),
            Ok(true)
        );
        assert_eq!(
            catalogue.available_races(&taken),
            alloc::vec!["test:race/seer".to_string()]
        );
    }

    #[test]
    fn a_hyphenated_realm_gives_a_books_name_with_underscores() {
        let content = WizardContent {
            realms: alloc::vec![realm("core:realm/death-magic")],
            wizard_traits: alloc::vec![wizard_trait(
                "test:wizardTrait/necromancer",
                Some("books.death_magic >= 2")
            )],
            ..WizardContent::default()
        };
        let catalogue = WizardCatalogue::new(content).expect("the mapped name compiles");
        let one = wizard(&[("core:realm/death-magic", 1)], &[]);
        let two = wizard(&[("core:realm/death-magic", 2)], &[]);
        assert_eq!(
            catalogue.wizard_trait_open(&one, "test:wizardTrait/necromancer"),
            Ok(false)
        );
        assert_eq!(
            catalogue.wizard_trait_open(&two, "test:wizardTrait/necromancer"),
            Ok(true)
        );
    }

    #[test]
    fn a_hyphen_and_an_underscore_with_one_name_are_refused() {
        let realms = WizardContent {
            realms: alloc::vec![realm("test:realm/a-b"), realm("test:realm/a_b")],
            ..WizardContent::default()
        };
        assert!(matches!(
            WizardCatalogue::new(realms),
            Err(WizardCatalogueError::Key(id)) if id == "test:realm/a_b"
        ));
        let wizard_traits = WizardContent {
            wizard_traits: alloc::vec![
                wizard_trait("test:wizardTrait/chaos-mastery", None),
                wizard_trait("core:wizardTrait/chaos_mastery", None),
            ],
            ..WizardContent::default()
        };
        assert!(matches!(
            WizardCatalogue::new(wizard_traits),
            Err(WizardCatalogueError::Key(_))
        ));
    }

    #[test]
    fn a_key_that_is_not_an_identifier_after_mapping_is_refused() {
        let content = WizardContent {
            wizard_traits: alloc::vec![wizard_trait("test:wizardTrait/9-lives", None)],
            ..WizardContent::default()
        };
        assert!(matches!(
            WizardCatalogue::new(content),
            Err(WizardCatalogueError::Key(id)) if id == "test:wizardTrait/9-lives"
        ));
    }
}
