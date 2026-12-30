//! The ability registry (T-073; UNT-06; design).
//!
//! An ability is a tag and the grant that gives it. A unit's `abilities` list, an item's and an
//! enchantment's name entries of this one registry, and each becomes an `Effect::Grant` on the
//! holder it belongs to. `EffectIndex::has_tag` then answers the same way whichever holder the
//! grant came from. The registry itself stores no state and draws no dice.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{GameState, TargetRef};
use mysteries_rules::{ContentId, Effect, EffectIndex, Holder, Scope, SourceRank, StatId, TagId};
use mysteries_std::ids::{BattleId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::combat::{TO_BLOCK, TO_HIT, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED};
use crate::enchant_effects;

/// Why the registry refuses a name.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AbilityError {
    /// Two entries share one ability ID.
    Duplicate(String),
    /// No entry has this ability ID. A content record named an ability the registry lacks.
    Unknown(String),
}

/// One registered ability: the tag it grants and the content ID its grants are keyed by.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Ability {
    pub tag: TagId,
    pub content: ContentId,
}

/// Ability IDs (`namespace:ability/name`) to their tags, keyed in sorted order.
#[derive(Clone, Debug, Eq)]
pub struct AbilityRegistry {
    inner: RegistryInner,
}

#[derive(Clone, Debug, Eq)]
enum RegistryInner {
    Static(&'static [(&'static str, Ability)]),
    Dynamic(BTreeMap<String, Ability>),
}

impl Default for AbilityRegistry {
    fn default() -> Self {
        Self {
            inner: RegistryInner::Dynamic(BTreeMap::new()),
        }
    }
}

impl PartialEq for AbilityRegistry {
    fn eq(&self, other: &Self) -> bool {
        self.len() == other.len() && self.iter().zip(other.iter()).all(|(a, b)| a == b)
    }
}

impl PartialEq for RegistryInner {
    fn eq(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Static(a), Self::Static(b)) => a == b,
            (Self::Dynamic(a), Self::Dynamic(b)) => a == b,
            _ => false,
        }
    }
}

impl AbilityRegistry {
    /// Builds the registry from `(ability ID, tag, content ID)` triples. A repeated ID is refused.
    pub fn new<'a>(
        entries: impl IntoIterator<Item = (&'a str, TagId, ContentId)>,
    ) -> Result<AbilityRegistry, AbilityError> {
        let mut map = BTreeMap::new();
        for (id, tag, content) in entries {
            if map
                .insert(String::from(id), Ability { tag, content })
                .is_some()
            {
                return Err(AbilityError::Duplicate(String::from(id)));
            }
        }
        Ok(AbilityRegistry {
            inner: RegistryInner::Dynamic(map),
        })
    }

    fn len(&self) -> usize {
        match &self.inner {
            RegistryInner::Static(entries) => entries.len(),
            RegistryInner::Dynamic(map) => map.len(),
        }
    }

    fn iter(&self) -> alloc::boxed::Box<dyn Iterator<Item = (&str, Ability)> + '_> {
        match &self.inner {
            RegistryInner::Static(entries) => {
                alloc::boxed::Box::new(entries.iter().map(|&(k, v)| (k, v)))
            }
            RegistryInner::Dynamic(map) => {
                alloc::boxed::Box::new(map.iter().map(|(k, &v)| (k.as_str(), v)))
            }
        }
    }

    /// The ability a name stands for.
    pub fn get(&self, id: &str) -> Result<Ability, AbilityError> {
        let found = match &self.inner {
            RegistryInner::Static(entries) => entries
                .binary_search_by_key(&id, |&(k, _)| k)
                .ok()
                .map(|i| entries[i].1),
            RegistryInner::Dynamic(map) => map.get(id).copied(),
        };
        found.ok_or_else(|| AbilityError::Unknown(String::from(id)))
    }

    /// One grant per ability named by `names`, in the order given. Each grant reaches the subjects
    /// `scope` picks from its holder and has no condition, so it is live while its holder is
    /// registered. The caller inserts the grants on the holder, one slot each.
    pub fn grants(&self, names: &[String], scope: Scope) -> Result<Vec<Effect>, AbilityError> {
        names
            .iter()
            .map(|name| {
                let ability = self.get(name)?;
                Ok(Effect::Grant {
                    key: ability.content,
                    tag: ability.tag,
                    scope,
                    when: None,
                })
            })
            .collect()
    }
}

/// The First Strike ability ID (UNT-06, design, design).
pub const FIRST_STRIKE_ID: &str = "core:ability/first-strike";
/// The Negate First Strike ability ID (CMB-08, design). It is its own ability, not a flag.
pub const NEGATE_FIRST_STRIKE_ID: &str = "core:ability/negate-first-strike";
/// The tag First Strike grants (`EffectIndex::has_tag`).
pub const FIRST_STRIKE: TagId = TagId(1);
/// The tag Negate First Strike grants.
pub const NEGATE_FIRST_STRIKE: TagId = TagId(2);
/// The Tactician ability ID: every unit of its holder gains one experience level (T-074, UNT-04).
pub const COMMANDER_ID: &str = "core:ability/commander";
/// The Crusade ability ID: the holder's normal units gain one experience level (T-074, UNT-04).
pub const CRUSADE_ID: &str = "core:ability/crusade";
/// The Wall Crusher ability ID: the holder can breach a city wall (CMB-12, T-088).
pub const WALL_CRUSHER_ID: &str = "core:ability/wall-crusher";
/// The tag Wall Crusher grants.
pub const WALL_CRUSHER: TagId = TagId(5);
/// The Long Range ability ID: the holder's ranged penalty is capped at −10% (CMB-09, T-089).
pub const LONG_RANGE_ID: &str = "core:ability/long-range";
/// The tag Long Range grants.
pub const LONG_RANGE: TagId = TagId(6);
/// The Doom Gaze ability ID: a pre-melee step of damage that ignores defence (CMB-10, T-090).
pub const DOOM_GAZE_ID: &str = "core:ability/doom-gaze";
/// The tag Doom Gaze grants.
pub const DOOM_GAZE: TagId = TagId(7);
/// The Thrown ability ID: the holder's ranged attack is a thrown shot, which takes the weapon
/// grade's ranged bonuses like a missile (T-089c, design).
pub const THROWN_ID: &str = "core:ability/thrown";
/// The tag Thrown grants.
pub const THROWN: TagId = TagId(8);
/// The Fire Breath ability ID (the record's `fire-breath-lightning-breath` entry, read as fire):
/// before melee, each figure breathes the record value `n` (CMB-10, T-270c). No counter-attack.
pub const BREATH_ID: &str = "core:ability/fire-breath-lightning-breath";
/// The tag Fire Breath grants.
pub const BREATH: TagId = TagId(15);
/// The Lightning Breath ability ID: the breath step of Fire Breath, whose hits are armour piercing
/// (CMB-10, T-270c, design).
pub const LIGHTNING_BREATH_ID: &str = "core:ability/lightning-breath";
/// The tag Lightning Breath grants.
pub const LIGHTNING_BREATH: TagId = TagId(16);
/// The Death Gaze ability ID: before melee, each figure of the target rolls a resistance at −n and
/// dies on a failure (CMB-10, T-203). `n` is the record's value (`unit_ability_values`).
pub const DEATH_GAZE_ID: &str = "core:ability/death-gaze";
/// The tag Death Gaze grants.
pub const DEATH_GAZE: TagId = TagId(9);
/// The Stoning Gaze ability ID: before melee, each figure of the target rolls a resistance at −n and
/// is turned to stone on a failure (CMB-10, T-203). `n` is the record's value.
pub const STONING_GAZE_ID: &str = "core:ability/stoning-gaze-touch";
/// The tag Stoning Gaze grants.
pub const STONING_GAZE: TagId = TagId(10);
/// The Poison ability ID: after the melee strike, the target takes one hit per failed resistance
/// roll, `n` rolls for the record value `n` (CMB-10, T-270a). Resisted per point.
pub const POISON_ID: &str = "core:ability/poison";
/// The tag Poison grants.
pub const POISON: TagId = TagId(11);
/// The Life Steal ability ID: after the melee strike, each figure of the target rolls a resistance
/// at −n; each failed roll drains a hit from the target and heals the attacker (CMB-10, T-270a).
pub const LIFE_STEAL_ID: &str = "core:ability/life-steal";
/// The tag Life Steal grants.
pub const LIFE_STEAL: TagId = TagId(12);
/// The Death Immunity ability ID: the holder is exempt from Death Gaze (CMB-10, T-270b).
pub const DEATH_IMMUNITY_ID: &str = "core:ability/death-immunity";
/// The tag Death Immunity grants.
pub const DEATH_IMMUNITY: TagId = TagId(13);
/// The Stoning Immunity ability ID: the holder is exempt from Stoning Gaze (CMB-10, T-270b).
pub const STONING_IMMUNITY_ID: &str = "core:ability/stoning-immunity";
/// The tag Stoning Immunity grants.
pub const STONING_IMMUNITY: TagId = TagId(14);
/// The Regeneration ability ID (T-720, design): the holder heals each turn.
pub const REGENERATION_ID: &str = "core:ability/regeneration";
/// The tag Regeneration grants.
pub const REGENERATION: TagId = TagId(17);
/// The Weapon Immunity ability ID (T-720, design).
pub const WEAPON_IMMUNITY_ID: &str = "core:ability/weapon-immunity";
/// The tag Weapon Immunity grants.
pub const WEAPON_IMMUNITY: TagId = TagId(18);
/// The Missile Immunity ability ID (T-720, design).
pub const MISSILE_IMMUNITY_ID: &str = "core:ability/missile-immunity";
/// The tag Missile Immunity grants.
pub const MISSILE_IMMUNITY: TagId = TagId(19);
/// The Non-corporeal ability ID (T-720, design).
pub const NON_CORPOREAL_ID: &str = "core:ability/non-corporeal";
/// The tag Non-corporeal grants.
pub const NON_CORPOREAL: TagId = TagId(20);
/// The magic-immunity ability ID (T-817a).
pub const MAGIC_IMMUNITY_ID: &str = "core:ability/magic-immunity";
/// The tag magic-immunity grants.
pub const MAGIC_IMMUNITY: TagId = TagId(21);
/// The illusion ability ID (T-817a).
pub const ILLUSION_ID: &str = "core:ability/illusion";
/// The tag illusion grants.
pub const ILLUSION: TagId = TagId(22);
/// The invisibility ability ID (T-817a).
pub const INVISIBILITY_ID: &str = "core:ability/invisibility";
/// The tag invisibility grants.
pub const INVISIBILITY: TagId = TagId(23);
/// The true-sight ability ID (T-817a).
pub const TRUE_SIGHT_ID: &str = "core:ability/true-sight";
/// The tag true-sight grants.
pub const TRUE_SIGHT: TagId = TagId(24);
/// The cause-fear ability ID (T-817a).
pub const CAUSE_FEAR_ID: &str = "core:ability/cause-fear";
/// The tag cause-fear grants.
pub const CAUSE_FEAR: TagId = TagId(25);
/// The immolation ability ID (T-817a).
pub const IMMOLATION_ID: &str = "core:ability/immolation";
/// The tag immolation grants.
pub const IMMOLATION: TagId = TagId(26);
/// The death-touch ability ID (T-817a).
pub const DEATH_TOUCH_ID: &str = "core:ability/death-touch";
/// The tag death-touch grants.
pub const DEATH_TOUCH: TagId = TagId(27);
/// The teleporting ability ID (T-817a).
pub const TELEPORTING_ID: &str = "core:ability/teleporting";
/// The tag teleporting grants.
pub const TELEPORTING: TagId = TagId(28);
/// The merging ability ID (T-817a).
pub const MERGING_ID: &str = "core:ability/merging";
/// The tag merging grants.
pub const MERGING: TagId = TagId(29);
/// The swimming-sailing-flying ability ID (T-817a).
pub const FLYING_ID: &str = "core:ability/swimming-sailing-flying";
/// The tag swimming-sailing-flying grants.
pub const FLYING: TagId = TagId(30);
/// The fire-immunity ability ID (T-817a).
pub const FIRE_IMMUNITY_ID: &str = "core:ability/fire-immunity";
/// The tag fire-immunity grants.
pub const FIRE_IMMUNITY: TagId = TagId(31);
/// The cold-immunity ability ID (T-817a).
pub const COLD_IMMUNITY_ID: &str = "core:ability/cold-immunity";
/// The tag cold-immunity grants.
pub const COLD_IMMUNITY: TagId = TagId(32);
/// The poison-immunity ability ID (T-817a).
pub const POISON_IMMUNITY_ID: &str = "core:ability/poison-immunity";
/// The tag poison-immunity grants.
pub const POISON_IMMUNITY: TagId = TagId(33);
/// The illusion-immunity ability ID (T-817a).
pub const ILLUSION_IMMUNITY_ID: &str = "core:ability/illusion-immunity";
/// The tag illusion-immunity grants.
pub const ILLUSION_IMMUNITY: TagId = TagId(34);
/// The armour-piercing ability ID (T-817b).
pub const ARMOUR_PIERCING_ID: &str = "core:ability/armour-piercing";
/// The tag armour-piercing grants.
pub const ARMOUR_PIERCING: TagId = TagId(35);
/// The large-shield ability ID (T-817b).
pub const LARGE_SHIELD_ID: &str = "core:ability/large-shield";
/// The tag large-shield grants.
pub const LARGE_SHIELD: TagId = TagId(36);
/// The lucky ability ID (T-817b).
pub const LUCKY_ID: &str = "core:ability/lucky";
/// The tag lucky grants.
pub const LUCKY: TagId = TagId(37);
/// The holy-bonus ability ID (T-817b).
pub const HOLY_BONUS_ID: &str = "core:ability/holy-bonus";
/// The tag holy-bonus grants.
pub const HOLY_BONUS: TagId = TagId(38);
/// The leadership ability ID (T-817b).
pub const LEADERSHIP_ID: &str = "core:ability/leadership";
/// The tag leadership grants.
pub const LEADERSHIP: TagId = TagId(39);
/// The resistance-to-all ability ID (T-817b).
pub const RESISTANCE_TO_ALL_ID: &str = "core:ability/resistance-to-all";
/// The tag resistance-to-all grants.
pub const RESISTANCE_TO_ALL: TagId = TagId(40);
/// The Create Undead ability ID (CMB-18, T-816a): a unit with this raises undead after lethal kills.
pub const CREATE_UNDEAD_ID: &str = "core:ability/create-undead";
/// The tag Create Undead grants.
pub const CREATE_UNDEAD: TagId = TagId(41);
/// The Web ability ID: holds a melee target in a web (`WEB_HP`, `WEB_STRENGTH`).
pub const WEB_ID: &str = "core:ability/web";
/// The tag Web grants.
pub const WEB: TagId = TagId(42);
/// The Creature Summoning ability ID: summons a creature in battle instead of attacking.
pub const CREATURE_SUMMONING_ID: &str = "core:ability/creature-summoning";
/// The tag Creature Summoning grants.
pub const CREATURE_SUMMONING: TagId = TagId(43);
/// The tag Tactician grants.
pub const COMMANDER: TagId = TagId(3);
/// The tag Crusade grants.
pub const CRUSADE: TagId = TagId(4);

// Hero abilities (T-818a; HER-04): each has a normal and a Super form (`-super`, 1.5x per level).
// hero tags start at 48 so they cannot collide with the combat abilities (1..=41).
pub const AGILITY_ID: &str = "core:ability/agility";
pub const AGILITY: TagId = TagId(48);
pub const AGILITY_SUPER_ID: &str = "core:ability/agility-super";
pub const AGILITY_SUPER: TagId = TagId(49);
pub const SPELLCRAFT_ID: &str = "core:ability/spellcraft";
pub const SPELLCRAFT: TagId = TagId(50);
pub const SPELLCRAFT_SUPER_ID: &str = "core:ability/spellcraft-super";
pub const SPELLCRAFT_SUPER: TagId = TagId(51);
pub const SWORDMASTER_ID: &str = "core:ability/swordmaster";
pub const SWORDMASTER: TagId = TagId(52);
pub const SWORDMASTER_SUPER_ID: &str = "core:ability/swordmaster-super";
pub const SWORDMASTER_SUPER: TagId = TagId(53);
pub const CASTER_ID: &str = "core:ability/caster-spell-caster";
pub const CASTER: TagId = TagId(54);
pub const CASTER_SUPER_ID: &str = "core:ability/caster-spell-caster-super";
pub const CASTER_SUPER: TagId = TagId(55);
pub const CONSTITUTION_ID: &str = "core:ability/constitution";
pub const CONSTITUTION: TagId = TagId(56);
pub const CONSTITUTION_SUPER_ID: &str = "core:ability/constitution-super";
pub const CONSTITUTION_SUPER: TagId = TagId(57);
pub const LEGENDARY_ID: &str = "core:ability/legendary";
pub const LEGENDARY: TagId = TagId(58);
pub const LEGENDARY_SUPER_ID: &str = "core:ability/legendary-super";
pub const LEGENDARY_SUPER: TagId = TagId(59);
pub const MIGHT_ID: &str = "core:ability/might";
pub const MIGHT: TagId = TagId(60);
pub const MIGHT_SUPER_ID: &str = "core:ability/might-super";
pub const MIGHT_SUPER: TagId = TagId(61);
pub const NOBLE_ID: &str = "core:ability/noble";
pub const NOBLE: TagId = TagId(62);
pub const NOBLE_SUPER_ID: &str = "core:ability/noble-super";
pub const NOBLE_SUPER: TagId = TagId(63);
pub const DEVOUT_ID: &str = "core:ability/devout";
pub const DEVOUT: TagId = TagId(64);
pub const DEVOUT_SUPER_ID: &str = "core:ability/devout-super";
pub const DEVOUT_SUPER: TagId = TagId(65);
pub const SAGE_ID: &str = "core:ability/sage";
pub const SAGE: TagId = TagId(66);
pub const SAGE_SUPER_ID: &str = "core:ability/sage-super";
pub const SAGE_SUPER: TagId = TagId(67);
pub const LEADERSHIP_SUPER_ID: &str = "core:ability/leadership-super";
pub const LEADERSHIP_SUPER: TagId = TagId(68);

/// The per-level hero abilities with a Super form, normal then Super (`None` for none):
/// `(id, super id)`. Leadership and Lucky are tagged separately: Leadership's normal form predates
/// the Super forms (its Super ID is registered here too), and Lucky is a flat bonus, not per level.
/// The 12 hero abilities of HER-04 are the ten here plus Leadership and Lucky.
pub const HERO_ABILITY_IDS: [(&str, &str); 10] = [
    (AGILITY_ID, AGILITY_SUPER_ID),
    (SPELLCRAFT_ID, SPELLCRAFT_SUPER_ID),
    (SWORDMASTER_ID, SWORDMASTER_SUPER_ID),
    (CASTER_ID, CASTER_SUPER_ID),
    (CONSTITUTION_ID, CONSTITUTION_SUPER_ID),
    (LEGENDARY_ID, LEGENDARY_SUPER_ID),
    (MIGHT_ID, MIGHT_SUPER_ID),
    (NOBLE_ID, NOBLE_SUPER_ID),
    (DEVOUT_ID, DEVOUT_SUPER_ID),
    (SAGE_ID, SAGE_SUPER_ID),
];

const fn cmp_str(a: &str, b: &str) -> core::cmp::Ordering {
    let a = a.as_bytes();
    let b = b.as_bytes();
    let len = if a.len() < b.len() { a.len() } else { b.len() };
    let mut i = 0;
    while i < len {
        if a[i] < b[i] {
            return core::cmp::Ordering::Less;
        }
        if a[i] > b[i] {
            return core::cmp::Ordering::Greater;
        }
        i += 1;
    }
    if a.len() < b.len() {
        core::cmp::Ordering::Less
    } else if a.len() > b.len() {
        core::cmp::Ordering::Greater
    } else {
        core::cmp::Ordering::Equal
    }
}

const fn sort_core_entries<const N: usize>(
    raw: [(&'static str, TagId, ContentId); N],
) -> [(&'static str, Ability); N] {
    let mut out = [(
        "",
        Ability {
            tag: TagId(0),
            content: ContentId(0),
        },
    ); N];
    let mut i = 0;
    while i < N {
        out[i] = (
            raw[i].0,
            Ability {
                tag: raw[i].1,
                content: raw[i].2,
            },
        );
        i += 1;
    }
    let mut i = 1;
    while i < N {
        let mut j = i;
        while j > 0 {
            match cmp_str(out[j - 1].0, out[j].0) {
                core::cmp::Ordering::Greater => {
                    out.swap(j - 1, j);
                    j -= 1;
                }
                core::cmp::Ordering::Equal => panic!("duplicate core ability ID"),
                core::cmp::Ordering::Less => break,
            }
        }
        i += 1;
    }
    out
}

const CORE_ENTRIES: [(&str, Ability); 64] = sort_core_entries([
    (FIRST_STRIKE_ID, FIRST_STRIKE, ContentId(1001)),
    (NEGATE_FIRST_STRIKE_ID, NEGATE_FIRST_STRIKE, ContentId(1002)),
    (COMMANDER_ID, COMMANDER, ContentId(1003)),
    (CRUSADE_ID, CRUSADE, ContentId(1004)),
    (WALL_CRUSHER_ID, WALL_CRUSHER, ContentId(1005)),
    (LONG_RANGE_ID, LONG_RANGE, ContentId(1006)),
    (DOOM_GAZE_ID, DOOM_GAZE, ContentId(1007)),
    (THROWN_ID, THROWN, ContentId(1008)),
    (DEATH_GAZE_ID, DEATH_GAZE, ContentId(1009)),
    (STONING_GAZE_ID, STONING_GAZE, ContentId(1011)),
    (POISON_ID, POISON, ContentId(1012)),
    (LIFE_STEAL_ID, LIFE_STEAL, ContentId(1013)),
    (DEATH_IMMUNITY_ID, DEATH_IMMUNITY, ContentId(1014)),
    (STONING_IMMUNITY_ID, STONING_IMMUNITY, ContentId(1015)),
    (BREATH_ID, BREATH, ContentId(1016)),
    (LIGHTNING_BREATH_ID, LIGHTNING_BREATH, ContentId(1017)),
    (REGENERATION_ID, REGENERATION, ContentId(1018)),
    (WEAPON_IMMUNITY_ID, WEAPON_IMMUNITY, ContentId(1019)),
    (MISSILE_IMMUNITY_ID, MISSILE_IMMUNITY, ContentId(1020)),
    (NON_CORPOREAL_ID, NON_CORPOREAL, ContentId(1021)),
    (MAGIC_IMMUNITY_ID, MAGIC_IMMUNITY, ContentId(1022)),
    (ILLUSION_ID, ILLUSION, ContentId(1023)),
    (INVISIBILITY_ID, INVISIBILITY, ContentId(1024)),
    (TRUE_SIGHT_ID, TRUE_SIGHT, ContentId(1025)),
    (CAUSE_FEAR_ID, CAUSE_FEAR, ContentId(1026)),
    (IMMOLATION_ID, IMMOLATION, ContentId(1027)),
    (DEATH_TOUCH_ID, DEATH_TOUCH, ContentId(1028)),
    (TELEPORTING_ID, TELEPORTING, ContentId(1029)),
    (MERGING_ID, MERGING, ContentId(1030)),
    (FLYING_ID, FLYING, ContentId(1031)),
    (FIRE_IMMUNITY_ID, FIRE_IMMUNITY, ContentId(1032)),
    (COLD_IMMUNITY_ID, COLD_IMMUNITY, ContentId(1033)),
    (POISON_IMMUNITY_ID, POISON_IMMUNITY, ContentId(1034)),
    (ILLUSION_IMMUNITY_ID, ILLUSION_IMMUNITY, ContentId(1035)),
    (ARMOUR_PIERCING_ID, ARMOUR_PIERCING, ContentId(1036)),
    (LARGE_SHIELD_ID, LARGE_SHIELD, ContentId(1037)),
    (LUCKY_ID, LUCKY, ContentId(1038)),
    (HOLY_BONUS_ID, HOLY_BONUS, ContentId(1039)),
    (LEADERSHIP_ID, LEADERSHIP, ContentId(1040)),
    (RESISTANCE_TO_ALL_ID, RESISTANCE_TO_ALL, ContentId(1041)),
    (CREATE_UNDEAD_ID, CREATE_UNDEAD, ContentId(1042)),
    (WEB_ID, WEB, ContentId(1043)),
    (CREATURE_SUMMONING_ID, CREATURE_SUMMONING, ContentId(1044)),
    (AGILITY_ID, AGILITY, ContentId(1100)),
    (AGILITY_SUPER_ID, AGILITY_SUPER, ContentId(1101)),
    (SPELLCRAFT_ID, SPELLCRAFT, ContentId(1102)),
    (SPELLCRAFT_SUPER_ID, SPELLCRAFT_SUPER, ContentId(1103)),
    (SWORDMASTER_ID, SWORDMASTER, ContentId(1104)),
    (SWORDMASTER_SUPER_ID, SWORDMASTER_SUPER, ContentId(1105)),
    (CASTER_ID, CASTER, ContentId(1106)),
    (CASTER_SUPER_ID, CASTER_SUPER, ContentId(1107)),
    (CONSTITUTION_ID, CONSTITUTION, ContentId(1108)),
    (CONSTITUTION_SUPER_ID, CONSTITUTION_SUPER, ContentId(1109)),
    (LEGENDARY_ID, LEGENDARY, ContentId(1110)),
    (LEGENDARY_SUPER_ID, LEGENDARY_SUPER, ContentId(1111)),
    (MIGHT_ID, MIGHT, ContentId(1112)),
    (MIGHT_SUPER_ID, MIGHT_SUPER, ContentId(1113)),
    (NOBLE_ID, NOBLE, ContentId(1114)),
    (NOBLE_SUPER_ID, NOBLE_SUPER, ContentId(1115)),
    (DEVOUT_ID, DEVOUT, ContentId(1116)),
    (DEVOUT_SUPER_ID, DEVOUT_SUPER, ContentId(1117)),
    (SAGE_ID, SAGE, ContentId(1118)),
    (SAGE_SUPER_ID, SAGE_SUPER, ContentId(1119)),
    (LEADERSHIP_SUPER_ID, LEADERSHIP_SUPER, ContentId(1120)),
]);

/// The core abilities the rules read, keyed by ID. A unit record that names an ID missing here
/// is refused when a setup is built (design, the registry is the reference check).
pub fn core_registry() -> AbilityRegistry {
    AbilityRegistry {
        inner: RegistryInner::Static(&CORE_ENTRIES),
    }
}

/// The combat stat a `Ruleset::enchant_modifiers` name stands for (T-654). Unknown names give
/// nothing, so a bad record changes no battle.
fn enchant_stat(name: &str) -> Option<StatId> {
    match name {
        "unitMelee" => Some(UNIT_MELEE),
        "unitRanged" => Some(UNIT_RANGED),
        "unitDefence" => Some(UNIT_DEFENCE),
        "toHit" => Some(TO_HIT),
        "toBlock" => Some(TO_BLOCK),
        _ => None,
    }
}

/// Slots reserved for passive abilities granted by equipped hero items, below `RETAINED_SLOT_BASE`.
const ITEM_ABILITY_SLOT_BASE: u32 = 1 << 18;
/// Slots reserved for battle-dispelled retained abilities (, T-132), below `ENCHANT_SLOT_BASE`.
const RETAINED_SLOT_BASE: u32 = 1 << 19;
/// The first effect slot of a unit enchantment's grants in a battle index (CMB-17). Unit record
/// abilities use slots below it; each enchantment row takes `ENCHANT_SLOTS` slots from its ID.
const ENCHANT_SLOT_BASE: u32 = 1 << 20;
/// Slots per enchantment row in a battle index, as `enchant_effects` uses per row.
const ENCHANT_SLOTS: u32 = 64;

/// The effect index of one battle: each combatant's record abilities, granted on the unit itself
/// (`Scope::Self_`, design). A unit with no owner (a guardian) uses wizard 0, which no wizard
/// has, so only its own grants reach it. An enchantment row on a combatant grants the abilities
/// its record names in `Ruleset::enchant_abilities` (CMB-17), on the same unit holder. A record's
/// name the registry lacks grants nothing; `mysteries-persist` refuses such a setup.
pub fn battle_index(state: &GameState, battle: BattleId) -> EffectIndex {
    let registry = core_registry();
    let mut index = EffectIndex::new();
    let Some(b) = state.battles.get(&battle) else {
        return index;
    };
    let ruleset = state.ruleset();
    for unit in b.combatants.keys() {
        let row = state.units.get(unit);
        let owner = row.and_then(|u| u.owner).unwrap_or(WizardId(0));
        let holder = Holder::Unit { id: *unit, owner };
        if let Some(Value::List(retained)) =
            row.and_then(|u| u.c.get(crate::combat_effects::RETAINED_BATTLE_ABILITIES))
        {
            let names: Vec<String> = retained
                .iter()
                .filter_map(|v| match v {
                    Value::Text(s) => Some(s.clone()),
                    _ => None,
                })
                .collect();
            if let Ok(effects) = registry.grants(&names, Scope::Self_) {
                for (slot, effect) in effects.into_iter().enumerate() {
                    index
                        .insert(
                            holder,
                            RETAINED_SLOT_BASE + slot as u32,
                            SourceRank(0),
                            effect,
                        )
                        .expect("one slot per retained grant on a fresh index");
                }
            }
        }
        let item_names: Vec<String> = crate::items::held_item_abilities(state, *unit)
            .into_iter()
            .filter(|n| registry.get(n).is_ok())
            .map(String::from)
            .collect();
        if let Ok(effects) = registry.grants(&item_names, Scope::Self_) {
            for (slot, effect) in effects.into_iter().enumerate() {
                index
                    .insert(
                        holder,
                        ITEM_ABILITY_SLOT_BASE + slot as u32,
                        SourceRank(0),
                        effect,
                    )
                    .expect("one slot per item grant on a fresh index");
            }
        }
        let record = match row.and_then(|u| u.c.get(ruleset.unit_type_key.as_str())) {
            Some(Value::Text(id)) => id.as_str(),
            _ => continue,
        };
        let mut names: Vec<String> = Vec::new();
        if let Some(own) = ruleset.unit_abilities.get(record) {
            for id in own {
                if !names.contains(id) {
                    names.push(id.clone());
                }
            }
        }
        // A hero's random picks (HER-04) are in the abilities component; old saves may repeat fixed ones.
        if let Some(Value::List(granted)) = row.and_then(|u| u.c.get(crate::experience::ABILITIES))
        {
            for g in granted {
                if let Value::Text(id) = g {
                    if !names.contains(id) {
                        names.push(id.clone());
                    }
                }
            }
        }
        if row.is_some_and(|u| crate::battle_enchant::stationed_in_flying_fortress(state, u)) {
            let id = String::from(FLYING_ID);
            if !names.contains(&id) {
                names.push(id);
            }
        }
        if names.is_empty() {
            continue;
        }
        // An ability the registry has no tag for yet (most Core abilities, T-126e6) grants
        // nothing, and must not take the unit's wired abilities with it.
        let wired: Vec<String> = names
            .iter()
            .filter(|n| registry.get(n).is_ok())
            .cloned()
            .collect();
        let Ok(effects) = registry.grants(&wired, Scope::Self_) else {
            continue;
        };
        for (slot, effect) in effects.into_iter().enumerate() {
            index
                .insert(holder, slot as u32, SourceRank(0), effect)
                .expect("one slot per grant on a fresh index");
        }
    }
    for (id, row) in state.enchantments.iter() {
        let TargetRef::Unit(unit) = row.target else {
            continue;
        };
        if !b.combatants.contains_key(&unit) {
            continue;
        }
        // The row's grants (CMB-17) then its Modifier effects (T-654), in one slot run.
        let mut effects = Vec::new();
        if let Some(names) = ruleset.enchant_abilities.get(&row.record) {
            if let Ok(grants) = registry.grants(names, Scope::Self_) {
                effects.extend(grants);
            }
        }
        if let Some(bonuses) = ruleset.enchant_modifiers.get(&row.record) {
            effects.extend(bonuses.iter().filter_map(|bonus| {
                let stat = enchant_stat(&bonus.stat)?;
                // A `combat:modifier=toHit` bonus is in core points (+1 = +10% to-hit), so it
                // scales by 10 (-p2).
                let amount = if stat == TO_HIT {
                    bonus.amount * 10
                } else {
                    bonus.amount
                };
                // The explain label is the enchantment's, which the battle index does not hold.
                Some(enchant_effects::unit_buff(ContentId(0), stat, amount))
            }));
        }
        if effects.is_empty() {
            continue;
        }
        let Some(base) =
            id.0.checked_mul(ENCHANT_SLOTS)
                .and_then(|s| s.checked_add(ENCHANT_SLOT_BASE))
        else {
            continue;
        };
        if effects.len() > ENCHANT_SLOTS as usize {
            continue;
        }
        let owner = state
            .units
            .get(&unit)
            .and_then(|u| u.owner)
            .unwrap_or(WizardId(0));
        let holder = Holder::Unit { id: unit, owner };
        for (slot, effect) in effects.into_iter().enumerate() {
            index
                .insert(holder, base + slot as u32, SourceRank(0), effect)
                .expect("enchantment slots are unique per row");
        }
    }
    index
}

/// The hero level number of `unit` (HER-04): 1 for a Hero up to 9 for a Demigod, the level index
/// plus one. 0 for a unit that is not a hero. Without an installed level table every hero is
/// level 1.
pub fn hero_level_number(s: &GameState, unit: UnitId) -> i64 {
    let Some(row) = s.units.get(&unit) else {
        return 0;
    };
    if !row.c.contains_key(crate::combat::HERO) {
        return 0;
    }
    let index = s
        .battle_rules()
        .levels()
        .map_or(0, |levels| crate::experience::combat_level(levels, s, unit));
    i64::try_from(index).unwrap_or(0) + 1
}

/// Scales a per-level hero ability amount (HER-04): `level * per_level_num / per_level_den`, times
/// 1.5 (`superFormBonusPct` 50) for the Super form. Integer maths, truncating once at the end.
pub fn hero_scaled(level: i64, per_level_num: i64, per_level_den: i64, is_super: bool) -> i64 {
    let base = level * per_level_num;
    if is_super {
        base * 3 / (2 * per_level_den)
    } else {
        base / per_level_den
    }
}

/// How `unit` holds a hero ability: `Some(false)` for the normal form, `Some(true)` for the Super
/// form (which wins when both are held), `None` when it holds neither. It reads the record's
/// abilities and the hero's random picks.
pub fn hero_form(s: &GameState, unit: UnitId, normal_id: &str, super_id: &str) -> Option<bool> {
    let row = s.units.get(&unit)?;
    let names = crate::experience::held_abilities(s, row);
    if names.iter().any(|n| n == super_id) {
        Some(true)
    } else if names.iter().any(|n| n == normal_id) {
        Some(false)
    } else {
        None
    }
}

/// The amount of a per-level hero ability on `unit`: 0 unless it is a hero holding the ability.
pub fn hero_amount(
    s: &GameState,
    unit: UnitId,
    normal_id: &str,
    super_id: &str,
    per_level_num: i64,
    per_level_den: i64,
) -> i64 {
    match hero_form(s, unit, normal_id, super_id) {
        Some(is_super) => hero_scaled(
            hero_level_number(s, unit),
            per_level_num,
            per_level_den,
            is_super,
        ),
        None => 0,
    }
}

fn constant(s: &GameState, key: &str, default: i64) -> i64 {
    s.ruleset()
        .cast_constants
        .get(key)
        .copied()
        .unwrap_or(default)
}

/// The wizard's hero units, in ID order.
fn heroes_of(s: &GameState, wizard: WizardId) -> impl Iterator<Item = UnitId> + '_ {
    s.units
        .iter()
        .filter(move |(_, u)| u.owner == Some(wizard) && u.c.contains_key(crate::combat::HERO))
        .map(|(id, _)| *id)
}

/// Research the wizard's Sage heroes add per turn (ECO-11): `researchSageBonusPerLevel` (3) per
/// hero level, one and a half times for Super Sage.
pub fn hero_research(s: &GameState, wizard: WizardId) -> i64 {
    let per = constant(s, "researchSageBonusPerLevel", 3);
    heroes_of(s, wizard)
        .map(|u| hero_amount(s, u, SAGE_ID, SAGE_SUPER_ID, per, 1))
        .fold(0i64, i64::saturating_add)
}

/// Whether the hero is a Noble (normal or Super).
pub fn is_noble(s: &GameState, unit: UnitId) -> bool {
    hero_form(s, unit, NOBLE_ID, NOBLE_SUPER_ID).is_some()
}

/// Gold the wizard's Noble heroes add per turn (`nobleGoldPerTurn`, 10; Super one and a half times).
pub fn hero_noble_gold(s: &GameState, wizard: WizardId) -> i64 {
    let per = constant(s, "nobleGoldPerTurn", 10);
    heroes_of(s, wizard)
        .filter_map(|u| hero_form(s, u, NOBLE_ID, NOBLE_SUPER_ID))
        .map(|sup| if sup { per * 3 / 2 } else { per })
        .fold(0i64, i64::saturating_add)
}

/// Fame the wizard's Legendary heroes add (`fameLegendaryPerHeroLevel`, 3 per level; Super ×1.5).
pub fn hero_fame(s: &GameState, wizard: WizardId) -> i64 {
    let per = constant(s, "fameLegendaryPerHeroLevel", 3);
    heroes_of(s, wizard)
        .map(|u| hero_amount(s, u, LEGENDARY_ID, LEGENDARY_SUPER_ID, per, 1))
        .fold(0i64, i64::saturating_add)
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::collections::BTreeSet;

    /// every ability in the core registry carries a distinct `TagId`. Combat abilities
    /// stop at 41 and hero abilities start at 48; a collision here once made a hero with Agility
    /// trigger Death Touch.
    #[test]
    fn registry_tags_are_unique() {
        let mut seen = BTreeSet::new();
        for (id, ability) in core_registry().iter() {
            assert!(
                seen.insert(ability.tag),
                "duplicate TagId {:?} for {id}",
                ability.tag
            );
        }
    }
}
