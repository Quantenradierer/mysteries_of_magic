//! Dispelling an enchantment (MAG-15, T-086).
//!
//! The chance that a dispel removes an enchantment is `D / (D + I x C)`, where `D` is the dispel
//! strength, `C` the enchantment's cost (`Enchantment::cost`) and `I` the cost factor that the
//! target's wizard_traits raise (Grand Magus and each Mastery add one each). Integers only, rounded half
//! up to a whole percent. The caller sends `D` and `I` already worked out from content; the
//! chance and the one die roll are the core's.

use alloc::vec::Vec;

use crate::handler::{wizard_of, CommandHandler};
use crate::state::{GameState, WizardWriter};
use crate::tx::Tx;
use crate::{enchant, Command, EventKind, Reject, Visibility};
use mysteries_std::ids::{EnchId, SeatId};

/// The largest cost factor a dispel may carry: base 1, Grand Magus 1 and one per realm Mastery.
/// Anything above this is refused, so a bad command cannot inflate the chance denominator.
pub const MAX_COST_FACTOR: i64 = 16;

/// The dispel's success chance in whole percent: `D / (D + I x C)`, rounded half up, clamped to
/// 0..=100. `None` when the denominator is not positive (nothing to dispel against).
pub fn chance_percent(strength: i64, cost: i64, factor: i64) -> Option<u32> {
    let denominator = strength.checked_add(cost.checked_mul(factor)?)?;
    if denominator <= 0 || strength < 0 {
        return None;
    }
    let scaled = strength.checked_mul(100)?;
    let pct = scaled.checked_add(denominator / 2)? / denominator;
    Some(pct.clamp(0, 100) as u32)
}

/// The RNG stream a dispel draws from. Keyed by the target enchantment, so each target has its
/// own stream and the draws stay in order.
pub const DISPEL_STREAM: &str = "dispel";

/// Attempts to dispel an enchantment (MAG-15, T-086). The seat's wizard pays the `mana` invested
/// (T-250), in the same transaction as the roll, so a dispel that fails still costs it. Rolls one
/// d100 on the target's stream; the enchantment goes when the roll is within the chance. A failed
/// attempt writes the RNG draw and a public `DispelFailed` event (T-210).
pub struct DispelCmd;

impl CommandHandler for DispelCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Dispel {
            enchantment,
            strength,
            factor,
            mana,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        if !s.enchantments.contains(&EnchId(*enchantment)) {
            return Err(Reject::UnknownEnchantment(*enchantment));
        }
        if *strength < 0 || *factor < 1 || *factor > MAX_COST_FACTOR || *mana < 0 {
            return Err(Reject::Unsupported);
        }
        let caster = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
        let have = s.wizards.get(&caster).map_or(0, |w| w.mana);
        if have < *mana {
            return Err(Reject::InsufficientMana {
                price: *mana,
                mana: have,
            });
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Dispel {
            enchantment,
            strength,
            factor,
            mana,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let id = EnchId(*enchantment);
        let (cost, enchant_caster) = tx
            .state()
            .enchantments
            .get(&id)
            .map(|row| (row.cost, row.caster.0))
            .ok_or(Reject::UnknownEnchantment(*enchantment))?;
        let caster = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        let have = tx.state().wizards.get(&caster).map_or(0, |w| w.mana);
        let left =
            have.checked_sub(*mana)
                .filter(|left| *left >= 0)
                .ok_or(Reject::InsufficientMana {
                    price: *mana,
                    mana: have,
                })?;
        let mut w = WizardWriter::new(tx, caster);
        w.set_mana(left);
        // Spell Lock keeps the other enchantments of its unit from being dispelled (T-820).
        if enchant::spell_locked(tx.state(), id) {
            return Ok(failed(*enchantment, enchant_caster));
        }
        let Some(pct) = chance_percent(*strength, cost, *factor) else {
            return Ok(failed(*enchantment, enchant_caster));
        };
        let roll = tx.draw_die(DISPEL_STREAM, u64::from(*enchantment), 100);
        if roll > pct {
            return Ok(failed(*enchantment, enchant_caster));
        }
        Ok(enchant::remove_with_events(tx, id, false))
    }
}

/// The event of a dispel that did not remove the enchantment. Public, so every seat sees it.
fn failed(enchantment: u32, wizard: u32) -> Vec<(EventKind, Visibility)> {
    alloc::vec![(
        EventKind::DispelFailed {
            enchantment,
            wizard,
        },
        Visibility::All,
    )]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn worked_examples_match_the_spec() {
        // AT-MAG-15: strength 100 against cost 100 is 50%; with one factor of Grand Magus, 33%.
        assert_eq!(chance_percent(100, 100, 1), Some(50));
        assert_eq!(chance_percent(100, 100, 2), Some(33));
        assert_eq!(chance_percent(0, 100, 1), Some(0));
        assert_eq!(chance_percent(100, 0, 1), Some(100));
        assert_eq!(chance_percent(100, 0, 0), Some(100));
        assert_eq!(chance_percent(-1, 100, 1), None);
    }
}
