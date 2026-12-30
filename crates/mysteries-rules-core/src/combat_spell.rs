//! The combat spell effect vocabulary (T-710, design, MAG-16, CMB-16).
//!
//! A spell record lists its effects as strings in `effects`, each `combat:<kind>` with an optional
//! `=<argument>`. This module reads them; `combat::cast` applies them on a resolved cast.
//!
//! - `combat:damage=<n>`: `n` hits to the target combatant.
//! - `combat:modifier=<stat>,<n>`: a unit enchantment adding `n` to a battle stat (`unitMelee`,
//!   `unitDefence`, `toHit`, `toBlock`) on the target combatant.
//! - `combat:enchant`: a plain unit enchantment on one of the caster's combatants (its record's
//!   resistance bonuses and the like apply).
//! - `combat:enchant=enemy`: a curse, the same enchantment on one of the enemy's combatants (Black
//!   Sleep, AT-CMB-16).
//! - `combat:ability=<ability id>`: a unit enchantment granting the ability to the target.
//! - `combat:battlefield`: a combat enchantment on the battle's tile (Counter Magic).
//! - `combat:summon=<unit record id>`: a unit that fights for the caster until the battle ends.

//! - `combat:attack=<strength>,<shape>[,mana=<n>][,only=<realm>|<realm>][,fantastic]`: a spell
//!   attack rolled against the target's defence (T-814, design). Shapes: `single`, `pierce`
//!   (half defence), `area` (every figure rolls, each kept to its own hits), `all` (area on every
//!   foe), `series` (falling strengths), `fixed` (no defence), `illusion` (no defence unless
//!   immune), `nearest` (the foe nearest the caster's side). `mana=<n>`: one more strength per
//!   `n` extra mana.
//! - `combat:resist=kill,<save>[,all][,fantastic][,only=<realm>|<realm>][,mana=<n>][,undead=<n>]`
//!   `[,immune=death|stoning][,no-flying]`: each figure rolls a resistance with `save` added and
//!   dies when it fails (T-814a).
//! - `combat:disintegrate`, `combat:heal=<n>`, `combat:raise=dead|animate`, `combat:recall`,
//!   `combat:breach`, `combat:drain-ammo`, `combat:chaos`, `combat:special=<name>` (T-814a).
//! - `combat:curse=<save>|none`: the curse rolls a resistance with `save` added (none: no roll),
//!   and the record's `modifier`, `ability`, `enchant` and `status` effects apply when it fails
//!   (T-814b). `combat:status=<sleep|hold|frozen|confused|bound|shatter>` names the tactical
//!   effect the enchantment has while it lasts.
//! - `dispel:<unit|area|global>[,true]` is a dispel spell (T-815): `unit` and `area` resolve in
//!   battle through `combat_spells::combat_dispel_spell`; `global` is Sever Magic.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::ruleset::EnchantBonus;

/// How a spell attack is rolled (T-814).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AttackShape {
    Single,
    Pierce,
    Area,
    All,
    Series,
    Fixed,
    Illusion,
    Nearest,
}

/// A spell attack (T-814): `strength` dice per attack at the base chance, `per_mana` extra mana
/// for each added point of strength (0: the spell takes no extra mana).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SpellAttack {
    pub strength: u32,
    pub shape: AttackShape,
    pub per_mana: u32,
    /// The realm record IDs the target creature must belong to (empty: any unit).
    pub only: Vec<String>,
    pub fantastic: bool,
}

/// A resist-or-die spell (T-814a): each figure rolls a resistance with `save` added.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResistKill {
    pub save: i64,
    pub all: bool,
    pub fantastic: bool,
    pub only: Vec<String>,
    /// Extra mana per further point of save penalty (Banish); 0: none.
    pub per_mana: u32,
    /// An added penalty against undead (Dispel Evil).
    pub undead: i64,
    pub immune: Option<String>,
    pub no_flying: bool,
}

/// How far a dispel spell reaches (T-815).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DispelKind {
    /// The enchantments on one unit (Dispel Magic): combat or overland.
    Unit,
    /// Every enchantment in an area: a battle, or a city's tile (Disenchant Area).
    Area,
    /// The rivals' global enchantments (Sever Magic).
    Global,
}

/// One parsed combat effect.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CombatEffect {
    /// A dispel spell (`dispel:<kind>[,true]`, T-815).
    Dispel { kind: DispelKind, true_spell: bool },
    /// Direct damage: a spell attack of strength `n` against the target's defence.
    Damage(u32),
    /// A spell attack (T-814).
    Attack(SpellAttack),
    /// A resist-or-die spell (T-814a).
    Resist(ResistKill),
    /// Destroys a unit whose resistance is below 10 (Disintegrate, T-814a).
    Disintegrate,
    /// Heals `n` hits of one friendly unit (T-814a).
    Heal(u32),
    /// Returns a fallen unit to the battle: `animate` takes an enemy's as an undead (T-814a).
    Raise { animate: bool },
    /// Withdraws a friendly hero to the fortress (T-814a).
    Recall,
    /// Breaches an intact wall cell (Disrupt, T-814a).
    Breach,
    /// Takes all ammunition from the target (Warp Wood, T-814a).
    DrainAmmo,
    /// Call Chaos: a random chaos effect on every enemy unit (T-814a).
    Chaos,
    /// Earth to Mud: drains remaining movement of non-flying enemies in the target area.
    Mud,
    /// A spell with its own handler in `combat_effects` (`warp-creature`, `life-drain`, ...).
    Special(String),
    /// A flat battle stat bonus on the target unit while the enchantment lasts.
    Modifier { stat: String, amount: i64 },
    /// An ability the target unit holds while the enchantment lasts.
    Ability(String),
    /// A unit enchantment with no battle stat of its own.
    Enchant,
    /// A unit enchantment on an enemy combatant (a unit curse). `save` is added to the target's
    /// resistance for the roll; `None`: no roll (T-814b).
    Curse { save: Option<i64> },
    /// The spell takes only fantastic creatures, or only normal units (Creature Binding, Possession).
    Only { fantastic: bool },
    /// The tactical status the enchantment gives its unit (T-814b).
    Status(String),
    /// A combat enchantment on the battle's tile.
    Battlefield,
    /// A unit summoned into the battle.
    Summon(String),
}

impl CombatEffect {
    /// Reads one effect string. `None` for a string that is not a combat effect or is malformed.
    pub fn parse(effect: &str) -> Option<Self> {
        if let Some(d) = effect.strip_prefix("dispel:") {
            let (kind, flag) = match d.split_once(',') {
                Some((k, f)) => (k, Some(f)),
                None => (d, None),
            };
            let kind = match kind {
                "unit" => DispelKind::Unit,
                "area" => DispelKind::Area,
                "global" => DispelKind::Global,
                _ => return None,
            };
            return match flag {
                None => Some(Self::Dispel {
                    kind,
                    true_spell: false,
                }),
                Some("true") => Some(Self::Dispel {
                    kind,
                    true_spell: true,
                }),
                Some(_) => None,
            };
        }
        let rest = effect.strip_prefix("combat:")?;
        let (kind, arg) = match rest.split_once('=') {
            Some((k, a)) => (k, Some(a)),
            None => (rest, None),
        };
        match (kind, arg) {
            ("damage", Some(n)) => n.parse().ok().map(Self::Damage),
            ("attack", Some(a)) => parse_attack(a).map(Self::Attack),
            ("resist", Some(a)) => parse_resist(a).map(Self::Resist),
            ("disintegrate", None) => Some(Self::Disintegrate),
            ("heal", Some(n)) => n.parse().ok().map(Self::Heal),
            ("raise", Some("dead")) => Some(Self::Raise { animate: false }),
            ("raise", Some("animate")) => Some(Self::Raise { animate: true }),
            ("recall", None) => Some(Self::Recall),
            ("breach", None) => Some(Self::Breach),
            ("drain-ammo", None) => Some(Self::DrainAmmo),
            ("chaos", None) => Some(Self::Chaos),
            ("mud", None) => Some(Self::Mud),
            ("special", Some(n)) => Some(Self::Special(n.to_string())),
            ("modifier", Some(a)) => {
                let (stat, n) = a.split_once(',')?;
                Some(Self::Modifier {
                    stat: stat.to_string(),
                    amount: n.parse().ok()?,
                })
            }
            ("ability", Some(a)) => Some(Self::Ability(a.to_string())),
            ("enchant", None) => Some(Self::Enchant),
            ("enchant", Some("enemy")) => Some(Self::Curse { save: Some(0) }),
            ("curse", Some("none")) => Some(Self::Curse { save: None }),
            ("curse", Some(n)) => n.parse().ok().map(|save| Self::Curse { save: Some(save) }),
            ("target", Some("fantastic")) => Some(Self::Only { fantastic: true }),
            ("target", Some("normal")) => Some(Self::Only { fantastic: false }),
            ("status", Some(k)) => Some(Self::Status(k.to_string())),
            ("battlefield", None) => Some(Self::Battlefield),
            ("summon", Some(u)) => Some(Self::Summon(u.to_string())),
            _ => None,
        }
    }

    /// Whether the effect needs a target combatant.
    pub fn needs_target(&self) -> bool {
        match self {
            Self::Damage(_)
            | Self::Modifier { .. }
            | Self::Ability(_)
            | Self::Enchant
            | Self::Curse { .. }
            | Self::Disintegrate
            | Self::Heal(_)
            | Self::Recall
            | Self::DrainAmmo
            | Self::Mud => true,
            Self::Attack(a) => !matches!(a.shape, AttackShape::All | AttackShape::Nearest),
            Self::Resist(r) => !r.all,
            Self::Special(n) => matches!(n.as_str(), "warp-creature" | "life-drain"),
            Self::Dispel { kind, .. } => matches!(kind, DispelKind::Unit),
            _ => false,
        }
    }

    /// Whether the target must be one of the caster's own combatants.
    pub fn own_target(&self) -> bool {
        matches!(self, Self::Heal(_) | Self::Recall)
            || matches!(self, Self::Ability(_) | Self::Enchant)
            || matches!(self, Self::Modifier { amount, .. } if *amount >= 0)
    }
}

fn split_flags(a: &str) -> (Vec<&str>, Option<&str>) {
    let mut it = a.split(',');
    let first = it.next();
    (it.collect(), first)
}

fn parse_attack(a: &str) -> Option<SpellAttack> {
    let (flags, first) = split_flags(a);
    let strength = first?.parse().ok()?;
    let mut out = SpellAttack {
        strength,
        shape: AttackShape::Single,
        per_mana: 0,
        only: Vec::new(),
        fantastic: false,
    };
    for f in flags {
        match f {
            "single" => out.shape = AttackShape::Single,
            "pierce" => out.shape = AttackShape::Pierce,
            "area" => out.shape = AttackShape::Area,
            "all" => out.shape = AttackShape::All,
            "series" => out.shape = AttackShape::Series,
            "fixed" => out.shape = AttackShape::Fixed,
            "illusion" => out.shape = AttackShape::Illusion,
            "nearest" => out.shape = AttackShape::Nearest,
            "fantastic" => out.fantastic = true,
            _ => {
                if let Some(n) = f.strip_prefix("mana=") {
                    out.per_mana = n.parse().ok()?;
                } else {
                    let r = f.strip_prefix("only=")?;
                    out.only = r.split('|').map(ToString::to_string).collect();
                }
            }
        }
    }
    Some(out)
}

fn parse_resist(a: &str) -> Option<ResistKill> {
    let mut it = a.split(',');
    if it.next()? != "kill" {
        return None;
    }
    let mut out = ResistKill {
        save: it.next()?.parse().ok()?,
        all: false,
        fantastic: false,
        only: Vec::new(),
        per_mana: 0,
        undead: 0,
        immune: None,
        no_flying: false,
    };
    for f in it {
        match f {
            "all" => out.all = true,
            "fantastic" => out.fantastic = true,
            "no-flying" => out.no_flying = true,
            _ => {
                if let Some(n) = f.strip_prefix("mana=") {
                    out.per_mana = n.parse().ok()?;
                } else if let Some(n) = f.strip_prefix("undead=") {
                    out.undead = n.parse().ok()?;
                } else if let Some(r) = f.strip_prefix("only=") {
                    out.only = r.split('|').map(ToString::to_string).collect();
                } else {
                    let i = f.strip_prefix("immune=")?;
                    out.immune = Some(i.to_string());
                }
            }
        }
    }
    Some(out)
}

/// The status kinds a record's `combat:status` effects name, in order (T-814b).
pub fn statuses(effects: &[String]) -> Vec<String> {
    effects
        .iter()
        .filter_map(|e| match CombatEffect::parse(e) {
            Some(CombatEffect::Status(k)) => Some(k),
            _ => None,
        })
        .collect()
}

/// The flat battle stat bonuses the `combat:modifier` effects of each record give (T-710,
/// `Ruleset::enchant_modifiers`). A record with none is left out.
pub fn enchant_modifiers(
    effects: &BTreeMap<String, Vec<String>>,
) -> BTreeMap<String, Vec<EnchantBonus>> {
    let mut out = BTreeMap::new();
    for (id, list) in effects {
        let bonuses: Vec<EnchantBonus> = list
            .iter()
            .filter_map(|e| match CombatEffect::parse(e) {
                Some(CombatEffect::Modifier { stat, amount }) => {
                    Some(EnchantBonus { stat, amount })
                }
                _ => None,
            })
            .collect();
        if !bonuses.is_empty() {
            out.insert(id.clone(), bonuses);
        }
    }
    out
}

/// The abilities the `combat:ability` effects of each record grant (T-710,
/// `Ruleset::enchant_abilities`). A record with none is left out.
pub fn enchant_abilities(effects: &BTreeMap<String, Vec<String>>) -> BTreeMap<String, Vec<String>> {
    let mut out = BTreeMap::new();
    for (id, list) in effects {
        let names: Vec<String> = list
            .iter()
            .filter_map(|e| match CombatEffect::parse(e) {
                Some(CombatEffect::Ability(a)) => Some(a),
                _ => None,
            })
            .collect();
        if !names.is_empty() {
            out.insert(id.clone(), names);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn effects_parse() {
        assert_eq!(
            CombatEffect::parse("combat:enchant=enemy"),
            Some(CombatEffect::Curse { save: Some(0) })
        );
        assert_eq!(
            CombatEffect::parse("combat:damage=5"),
            Some(CombatEffect::Damage(5))
        );
        assert_eq!(
            CombatEffect::parse("combat:modifier=unitDefence,-1"),
            Some(CombatEffect::Modifier {
                stat: "unitDefence".into(),
                amount: -1
            })
        );
        assert_eq!(
            CombatEffect::parse("combat:battlefield"),
            Some(CombatEffect::Battlefield)
        );
        assert_eq!(
            CombatEffect::parse("combat:curse=-2"),
            Some(CombatEffect::Curse { save: Some(-2) })
        );
        assert_eq!(
            CombatEffect::parse("combat:curse=none"),
            Some(CombatEffect::Curse { save: None })
        );
        assert_eq!(
            CombatEffect::parse("combat:attack=5,area,mana=3"),
            Some(CombatEffect::Attack(SpellAttack {
                strength: 5,
                shape: AttackShape::Area,
                per_mana: 3,
                only: Vec::new(),
                fantastic: false
            }))
        );
        assert!(matches!(
            CombatEffect::parse("combat:resist=kill,-4,only=a|b,undead=-5"),
            Some(CombatEffect::Resist(r)) if r.save == -4 && r.only.len() == 2 && r.undead == -5
        ));
        assert_eq!(
            CombatEffect::parse("combat:target=normal"),
            Some(CombatEffect::Only { fantastic: false })
        );
        assert_eq!(CombatEffect::parse("combat:damage"), None);
        assert_eq!(CombatEffect::parse("other"), None);
    }
}
