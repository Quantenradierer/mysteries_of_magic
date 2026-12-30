//! Dispel inputs (MAG-15, T-086c): the caller's strength `D` and cost factor `I` for
//! `Command::Dispel`, worked out from the casters' wizard_traits instead of trusted from the caller.
//!
//! `D` is the mana invested, doubled by Runemaster on the caster and multiplied by the True spell
//! percentage. `I` is 1, plus one for Grand Magus on the target and one for the Mastery of the spell's
//! realm on the target (standard `core rule`, which reads the enchantment owner's
//! masteries for the spell's realm). The chance itself is the core's (`mysteries_core::dispel`).
//!
//! The core option `core.dispel-core` applies to the human's Sever Magic and
//! Spell Binding (`wrong_sign`): Runemaster is ignored and the target's Grand Magus and Mastery lower
//! the cost factor instead of raising it. The factor never drops below the base factor, so the
//! command's `factor >= 1` holds (a choice of this ticket; provisional, T-210).
//!
//! Numbers come from the `dispel` `ruleConstants` record through [`DispelConstants::from_values`];
//! nothing is stored in state. The mana charged is the mana invested, not `D`: Runemaster and True
//! spells make the dispel stronger, not dearer.

use alloc::collections::BTreeMap;
use alloc::string::String;

use mysteries_core::magic::scale_pct;

use crate::city::MissingConstant;

/// The wizard_trait that doubles the dispel strength of its holder's dispels (MAG-15).
pub const RUNEMASTER: &str = "core:wizardTrait/runemaster";
/// The wizard_trait that adds one to the cost factor of dispels against its holder (MAG-15).
pub const GRAND_MAGUS: &str = "core:wizardTrait/grand-magus";

/// The dispel numbers from `ruleConstants` (`core:ruleConstants/dispel`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DispelConstants {
    /// Dispel strength percentage with Runemaster (200 in core).
    pub runemaster_pct: i64,
    /// Dispel strength percentage for True spells (300 in core).
    pub true_spell_pct: i64,
    /// The base cost factor (1).
    pub factor_base: i64,
    /// Added to the cost factor for Grand Magus (1).
    pub factor_grand_magus: i64,
    /// Added to the cost factor for the spell realm's Mastery (1).
    pub factor_mastery: i64,
}

impl DispelConstants {
    /// Reads the dispel constants from a `ruleConstants` table.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<Self, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        Ok(Self {
            runemaster_pct: get("dispelRunemasterPct")?,
            true_spell_pct: get("dispelTrueSpellPct")?,
            factor_base: get("dispelCostFactorBase")?,
            factor_grand_magus: get("dispelCostFactorGrandMagus")?,
            factor_mastery: get("dispelCostFactorMastery")?,
        })
    }
}

/// The Mastery wizard_trait of a realm, for the realms that have one (Life, Death and Arcane have none
/// in the core dispel rule). `None` for any other realm.
pub fn mastery_wizard_trait(realm: &str) -> Option<&'static str> {
    match realm {
        "core:realm/chaos" => Some("core:wizardTrait/chaos-mastery"),
        "core:realm/nature" => Some("core:wizardTrait/nature-mastery"),
        "core:realm/sorcery" => Some("core:wizardTrait/sorcery-mastery"),
        _ => None,
    }
}

/// The dispel strength `D` for `mana` invested by a caster holding `caster_wizard_traits`. `None` when
/// the mana is negative or the product overflows. Under `wrong_sign` Runemaster is
/// ignored.
pub fn strength(
    mana: i64,
    caster_wizard_traits: &[String],
    true_spell: bool,
    wrong_sign: bool,
    c: &DispelConstants,
) -> Option<i64> {
    if mana < 0 {
        return None;
    }
    let mut d = mana;
    if !wrong_sign && caster_wizard_traits.iter().any(|r| r == RUNEMASTER) {
        d = scale_pct(d, c.runemaster_pct)?;
    }
    if true_spell {
        d = scale_pct(d, c.true_spell_pct)?;
    }
    Some(d)
}

/// The cost factor `I` against a target holding `target_wizard_traits`, for a spell of `realm`. Under
/// `wrong_sign` the target's Grand Magus and Mastery subtract instead of add, and the
/// result is clamped to the base factor.
pub fn cost_factor(
    target_wizard_traits: &[String],
    realm: &str,
    wrong_sign: bool,
    c: &DispelConstants,
) -> i64 {
    let held = |r: &str| target_wizard_traits.iter().any(|x| x == r);
    let mut i = c.factor_base;
    let mut add = |n: i64| {
        i = if wrong_sign { i - n } else { i + n };
    };
    if held(GRAND_MAGUS) {
        add(c.factor_grand_magus);
    }
    if mastery_wizard_trait(realm).is_some_and(held) {
        add(c.factor_mastery);
    }
    if wrong_sign {
        i.max(c.factor_base)
    } else {
        i
    }
}

/// The values a `Command::Dispel` carries, with the mana the caster pays.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DispelInputs {
    /// The mana invested and charged to the caster.
    pub mana: i64,
    /// `D`, the command's `strength`.
    pub strength: i64,
    /// `I`, the command's `factor`.
    pub factor: i64,
}

/// The command values for a dispel of an enchantment of `realm` owned by a target. `None` when the
/// mana is negative or the strength overflows. `wrong_sign` is this option `core.dispel-core` for
/// the human's Sever Magic and Spell Binding; pass it only for those spells.
pub fn inputs(
    mana: i64,
    caster_wizard_traits: &[String],
    true_spell: bool,
    target_wizard_traits: &[String],
    realm: &str,
    wrong_sign: bool,
    c: &DispelConstants,
) -> Option<DispelInputs> {
    Some(DispelInputs {
        mana,
        strength: strength(mana, caster_wizard_traits, true_spell, wrong_sign, c)?,
        factor: cost_factor(target_wizard_traits, realm, wrong_sign, c),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn constants() -> DispelConstants {
        DispelConstants {
            runemaster_pct: 200,
            true_spell_pct: 300,
            factor_base: 1,
            factor_grand_magus: 1,
            factor_mastery: 1,
        }
    }

    fn held(ids: &[&str]) -> alloc::vec::Vec<String> {
        ids.iter().map(|s| String::from(*s)).collect()
    }

    #[test]
    fn strength_doubles_for_runemaster_and_triples_for_true_spells() {
        let c = constants();
        assert_eq!(strength(10, &[], false, false, &c), Some(10));
        assert_eq!(
            strength(10, &held(&[RUNEMASTER]), false, false, &c),
            Some(20)
        );
        assert_eq!(strength(10, &[], true, false, &c), Some(30));
        assert_eq!(
            strength(10, &held(&[RUNEMASTER]), true, false, &c),
            Some(60)
        );
        // Another caster's wizard_trait does not count.
        assert_eq!(strength(10, &held(&[GRAND_MAGUS]), false, false, &c), Some(10));
    }

    #[test]
    fn strength_refuses_negative_mana_and_overflow() {
        let c = constants();
        assert_eq!(strength(-1, &[], false, false, &c), None);
        assert_eq!(
            strength(i64::MAX, &held(&[RUNEMASTER]), false, false, &c),
            None
        );
    }

    #[test]
    fn cost_factor_adds_grand_magus_and_the_spell_realms_mastery_on_the_target() {
        let c = constants();
        assert_eq!(cost_factor(&[], "core:realm/chaos", false, &c), 1);
        assert_eq!(
            cost_factor(&held(&[GRAND_MAGUS]), "core:realm/chaos", false, &c),
            2
        );
        assert_eq!(
            cost_factor(
                &held(&["core:wizardTrait/chaos-mastery"]),
                "core:realm/chaos",
                false,
                &c
            ),
            2
        );
        // A Mastery counts only for spells of its own realm.
        assert_eq!(
            cost_factor(
                &held(&["core:wizardTrait/chaos-mastery"]),
                "core:realm/nature",
                false,
                &c
            ),
            1
        );
        assert_eq!(
            cost_factor(
                &held(&[GRAND_MAGUS, "core:wizardTrait/chaos-mastery"]),
                "core:realm/chaos",
                false,
                &c
            ),
            3
        );
        // Under this option, Grand Magus and Mastery lower the factor, never below the base.
        assert_eq!(
            cost_factor(&held(&[GRAND_MAGUS]), "core:realm/chaos", true, &c),
            1
        );
        assert_eq!(
            cost_factor(
                &held(&[GRAND_MAGUS, "core:wizardTrait/chaos-mastery"]),
                "core:realm/chaos",
                true,
                &c
            ),
            1
        );
        // Life and Death have no Mastery in this rule.
        assert_eq!(mastery_wizard_trait("core:realm/life"), None);
    }

    #[test]
    fn inputs_pair_with_the_core_chance() {
        let c = constants();
        // Runemaster caster, 10 mana, Grand Magus target: D = 20, I = 2, so the chance is 20 / (20 + 2 x 20).
        let got = inputs(
            10,
            &held(&[RUNEMASTER]),
            false,
            &held(&[GRAND_MAGUS]),
            "core:realm/life",
            false,
            &c,
        )
        .expect("inputs");
        assert_eq!(
            got,
            DispelInputs {
                mana: 10,
                strength: 20,
                factor: 2
            }
        );
        assert_eq!(
            mysteries_core::dispel::chance_percent(got.strength, 20, got.factor),
            Some(33)
        );
    }

    #[test]
    fn disjunction_alt_ignores_runemaster_and_flips_the_wizard_trait_signs() {
        let mut c = constants();
        c.factor_base = 2;
        // Runemaster is ignored under this option: D stays at the mana.
        assert_eq!(
            strength(10, &held(&[RUNEMASTER]), false, true, &c),
            Some(10)
        );
        // The option does not touch True spells.
        assert_eq!(strength(10, &[], true, true, &c), Some(30));
        // Grand Magus would lower the factor from 2 to 1, but it never drops below the base of 2.
        assert_eq!(
            cost_factor(&held(&[GRAND_MAGUS]), "core:realm/chaos", true, &c),
            2
        );
        assert_eq!(
            cost_factor(
                &held(&[GRAND_MAGUS, "core:wizardTrait/chaos-mastery"]),
                "core:realm/chaos",
                true,
                &c
            ),
            2
        );
    }

    #[test]
    fn constants_read_the_record_keys() {
        let mut values = BTreeMap::new();
        for (k, v) in [
            ("dispelRunemasterPct", 200),
            ("dispelTrueSpellPct", 300),
            ("dispelCostFactorBase", 1),
            ("dispelCostFactorGrandMagus", 1),
            ("dispelCostFactorMastery", 1),
        ] {
            values.insert(String::from(k), v);
        }
        assert_eq!(DispelConstants::from_values(&values), Ok(constants()));
        values.remove("dispelTrueSpellPct");
        assert_eq!(
            DispelConstants::from_values(&values),
            Err(MissingConstant("dispelTrueSpellPct"))
        );
    }
}
