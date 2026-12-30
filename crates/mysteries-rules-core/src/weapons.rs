//! The weapon grade of the units a city completes (T-073a; UNT-03; design, design).
//!
//! A grade is an integer component on the unit, written once when the unit is made: 1 Magic, 2
//! Mithril, 3 Adamantium. Absent means Normal. A city gives the grade: its Alchemists' Guild (a
//! building with a grade) gives Magic, upgraded by mithril or adamantium squares in its catchment.
//! Without such a building, the owner's Alchemy wizard_trait gives the wizard_trait grade. The bonuses come
//! from the ruleset (`ruleConstants`), applied at the strike (`combat::roll_strike`).

use alloc::collections::BTreeMap;
use alloc::string::String;

use mysteries_core::magic::has_alchemy_wizard_trait;
use mysteries_core::ruleset::{WeaponBonus, WeaponRules};
use mysteries_core::state::GameState;
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::catchment;
use crate::city::MissingConstant;
use crate::phase::CityContent;
use crate::setup::BUILDINGS;

/// The weapon grade of a unit, core-namespaced. Absent: Normal.
pub const WEAPON_GRADE: &str = "core:component/weapon-grade";

/// The grade an Alchemists' Guild gives and a wizard_trait gives: Magic.
pub const MAGIC: u8 = 1;
/// The grade a mithril square gives a city that has a grade building.
pub const MITHRIL: u8 = 2;
/// The grade an adamantium square gives a city that has a grade building.
pub const ADAMANTIUM: u8 = 3;

/// The to-hit keys of grades 1 to 3, in percent.
const TO_HIT_KEYS: [&str; 3] = [
    "weaponGradeToHit1",
    "weaponGradeToHit2",
    "weaponGradeToHit3",
];
/// The attack keys of grades 1 to 3, in points per figure.
const ATTACK_KEYS: [&str; 3] = [
    "weaponGradeAttack1",
    "weaponGradeAttack2",
    "weaponGradeAttack3",
];
/// The defence keys of grades 1 to 3, in points per figure.
const DEFENCE_KEYS: [&str; 3] = [
    "weaponGradeDefence1",
    "weaponGradeDefence2",
    "weaponGradeDefence3",
];
/// The grade the Alchemy wizard_trait gives.
const WIZARD_TRAIT_KEY: &str = "alchemyWizardTraitWeaponGrade";

/// Reads the grade numbers from `ruleConstants`. A missing or out-of-range key is refused by name.
pub fn rules_from_values(values: &BTreeMap<String, i64>) -> Result<WeaponRules, MissingConstant> {
    let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
    let mut bonuses = [WeaponBonus::default(); 3];
    for (i, bonus) in bonuses.iter_mut().enumerate() {
        bonus.to_hit = get(TO_HIT_KEYS[i])?;
        bonus.attack = get(ATTACK_KEYS[i])?;
        bonus.defence = get(DEFENCE_KEYS[i])?;
    }
    let wizard_trait = get(WIZARD_TRAIT_KEY)?;
    Ok(WeaponRules {
        wizard_trait_grade: u8::try_from(wizard_trait).map_err(|_| MissingConstant(WIZARD_TRAIT_KEY))?,
        bonuses,
    })
}

/// The grade of a unit: its component, or 0 (Normal) when absent or not a whole number.
pub fn grade_of(s: &GameState, unit: UnitId) -> u8 {
    match s.units.get(&unit).and_then(|u| u.c.get(WEAPON_GRADE)) {
        Some(Value::Int(n)) => u8::try_from(*n).unwrap_or(0),
        _ => 0,
    }
}

/// The bonus of a grade under the ruleset. Grade 0, or no weapon rules, gives nothing.
pub fn bonus_of(rules: Option<&WeaponRules>, grade: u8) -> WeaponBonus {
    match (rules, grade) {
        (Some(r), 1..=3) => r.bonuses[usize::from(grade - 1)],
        _ => WeaponBonus::default(),
    }
}

/// The grade a unit completed in `city` gets (design (a) and (b)). A grade building in the city
/// gives its grade, raised by the highest weapon square in the catchment. With no grade building,
/// the owner's Alchemy wizard_trait gives the wizard_trait grade. Otherwise Normal (0).
pub fn city_grade(
    state: &GameState,
    city: CityId,
    owner: Option<WizardId>,
    content: &CityContent,
) -> u8 {
    let Some(row) = state.cities.get(&city) else {
        return 0;
    };
    let mut grade = 0u8;
    if let Some(Value::List(list)) = row.c.get(BUILDINGS) {
        for item in list {
            if let Value::Text(id) = item {
                if let Some(b) = content.buildings.get(id) {
                    grade = grade.max(b.weapon_grade);
                }
            }
        }
    }
    if grade > 0 {
        if let Some(reading) = catchment::read(state, city, &content.catchment, &content.land) {
            grade = grade.max(reading.weapon_grade);
        }
        return grade;
    }
    let wizard_trait = owner
        .and_then(|w| state.wizards.get(&w))
        .is_some_and(|w| has_alchemy_wizard_trait(&w.options));
    match (wizard_trait, state.ruleset().weapon.as_ref()) {
        (true, Some(rules)) => rules.wizard_trait_grade,
        _ => 0,
    }
}
