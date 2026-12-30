//! Battle effects of city and global enchantments (T-812c; MAG-13, MAG-16, CMB-17, WLD-03).
//!
//! T-812 and T-812b put a tag on every enchantment whose effect lives in combat; the rules here
//! read those tags (`mysteries_core::enchant::sum_on`, `world_sum_by`) from the live rows, so cancelling
//! or dispelling the enchantment stops the effect at once. Nothing is stored. Figures that are
//! not in the spec tabs are `ruleConstants` keys `enchantBattle*` (design, provisional).
//!
//! - Light (`city:trueLight`, `city:darkness`, `global:eternalNight`, and the battlefield spells
//!   True Light and Darkness): Life creatures +1 attack, defence and resistance and Death
//!   creatures -1 under True Light; the reverse under Darkness. A city's True Light exempts it
//!   from Eternal Night.
//! - `global:holyArms`: the owner's normal units and heroes carry Holy Weapon (its to-hit bonus,
//!   and a magical weapon against Weapon Immunity).
//! - `city:fireWall`: a unit that walks into the city block, or strikes into it from outside, is
//!   burned (standard `core rule`).
//! - `city:darkWall`: attackers outside the city block cannot shoot into it.
//! - `city:flying`: the city block is walled all round; only units that fly, teleport, merge or
//!   are non-corporeal step into or out of it.
//! - `core:spell/warp-reality`: all non-Chaos units suffer -2 (-20%) to-hit.

use alloc::vec::Vec;

use mysteries_combat::{figure_strike, wound, Cell};
use mysteries_core::battle::COMBAT_STREAM;
use mysteries_core::state::{Battle, BattleKind, BattleWriter, GameState, TargetRef};
use mysteries_core::tx::Tx;
use mysteries_core::{conquest, enchant, Reject};
use mysteries_rules::{ContentId, Modifier};
use mysteries_std::ids::{BattleId, CityId, UnitId};
use mysteries_std::value::Value;

use crate::city::flat;
use crate::combat::{Element, TO_BLOCK, TO_HIT, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED};

/// The True Light battlefield spell (Life).
pub const TRUE_LIGHT_SPELL: &str = "core:spell/true-light";
/// The Darkness battlefield spell (Death).
pub const DARKNESS_SPELL: &str = "core:spell/darkness";
/// The Warp Reality battlefield spell (Chaos).
pub const WARP_REALITY_SPELL: &str = "core:spell/warp-reality";
/// The Holy Weapon unit enchantment, whose to-hit bonus Holy Arms gives (CMB-17).
pub const HOLY_WEAPON_SPELL: &str = "core:spell/holy-weapon";
/// The Eldritch Weapon unit enchantment (magic weapons + defender -1 to-block).
pub const ELDRITCH_WEAPON_SPELL: &str = "core:spell/eldritch-weapon";
/// The Bless unit enchantment (+3 defence and resistance vs Death and Chaos).
pub const BLESS_SPELL: &str = "core:spell/bless";
/// The Resist Elements unit enchantment (+3 defence and resistance vs Chaos and Nature).
pub const RESIST_ELEMENTS_SPELL: &str = "core:spell/resist-elements";
/// The Elemental Armor unit enchantment (+10 defence and resistance vs Chaos and Nature).
pub const ELEMENTAL_ARMOR_SPELL: &str = "core:spell/elemental-armor";
/// The Flame Blade unit enchantment (+2 melee/ranged and magical weapons).
pub const FLAME_BLADE_SPELL: &str = "core:spell/flame-blade";
/// The Lion Heart unit enchantment (+3 melee/ranged/resistance, +3 hits/figure, fear immunity).
pub const LION_HEART_SPELL: &str = "core:spell/lion-heart";
/// The Righteousness unit enchantment (50 defence vs Chaos and Death ranged magic).
pub const RIGHTEOUSNESS_SPELL: &str = "core:spell/righteousness";
/// Battlefield enchantments.
pub const PRAYER_SPELL: &str = "core:spell/prayer";
pub const HIGH_PRAYER_SPELL: &str = "core:spell/high-prayer";
pub const BLACK_PRAYER_SPELL: &str = "core:spell/black-prayer";
pub const METAL_FIRES_SPELL: &str = "core:spell/metal-fires";
pub const MASS_INVISIBILITY_SPELL: &str = "core:spell/mass-invisibility";
pub const BLUR_SPELL: &str = "core:spell/blur";
pub const ENTANGLE_SPELL: &str = "core:spell/entangle";
pub const MANA_LEAK_SPELL: &str = "core:spell/mana-leak";
pub const TERROR_SPELL: &str = "core:spell/terror";

const LIFE_REALM: &str = "core:realm/life";
const DEATH_REALM: &str = "core:realm/death";
const CHAOS_REALM: &str = "core:realm/chaos";
const NATURE_REALM: &str = "core:realm/nature";
const SORCERY_REALM: &str = "core:realm/sorcery";
/// The explain label of the light bonus (T-812c).
pub const LIGHT_LABEL: ContentId = ContentId(1070);
/// The explain label of Holy Arms' to-hit bonus (T-812c).
pub const HOLY_ARMS_LABEL: ContentId = ContentId(1071);
/// The explain label of Warp Reality's to-hit penalty.
pub const WARP_REALITY_LABEL: ContentId = ContentId(1072);
/// Warp Reality's to-hit penalty for non-Chaos units, in percent points (-2 core to-hit).
pub const WARP_REALITY_PENALTY: i64 = -20;
/// The explain label of Prayer / High Prayer / Black Prayer / Metal Fires.
pub const BATTLE_ENCHANT_LABEL: ContentId = ContentId(1073);

/// The light a battle is fought in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Light {
    Normal,
    TrueLight,
    Darkness,
}

/// The city a city battle is fought at.
pub fn city_of(s: &GameState, battle: BattleId) -> Option<CityId> {
    let b = s.battles.get(&battle)?;
    if b.kind != BattleKind::City {
        return None;
    }
    conquest::city_at(s, b.site)
}

/// The sum of a city rule at the battle's city (0 for a field battle).
fn city_rule(s: &GameState, battle: BattleId, key: &str) -> i64 {
    city_of(s, battle).map_or(0, |c| enchant::sum_on(s, TargetRef::City(c), key))
}

fn tile_spell(s: &GameState, battle: BattleId, spell: &str) -> bool {
    s.battles.get(&battle).is_some_and(|b| {
        s.enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Tile(b.site) && e.record == spell)
    })
}

/// The light of a battle (T-812c). True Light is `city:trueLight` at the city or the True Light
/// battlefield spell; Darkness is `city:darkness`, the Darkness spell, or `global:eternalNight`,
/// which a city with True Light is exempt from. Both at once cancel out.
pub fn light(s: &GameState, battle: BattleId) -> Light {
    let city_light = city_rule(s, battle, "city:trueLight") > 0;
    let bright = city_light || tile_spell(s, battle, TRUE_LIGHT_SPELL);
    let night = enchant::world_sum(s, "global:eternalNight") > 0 && !city_light;
    let dark =
        city_rule(s, battle, "city:darkness") > 0 || tile_spell(s, battle, DARKNESS_SPELL) || night;
    match (bright, dark) {
        (true, false) => Light::TrueLight,
        (false, true) => Light::Darkness,
        _ => Light::Normal,
    }
}

/// The realm record of a creature, `None` for a normal unit.
pub fn realm_of(s: &GameState, unit: UnitId) -> Option<&str> {
    let row = s.units.get(&unit)?;
    match row.c.get(&s.ruleset().unit_type_key)? {
        Value::Text(record) => s.ruleset().unit_realms.get(record).map(|r| r.as_str()),
        _ => None,
    }
}

/// The battle of `unit`, if it stands in one.
pub fn battle_of(s: &GameState, unit: UnitId) -> Option<BattleId> {
    s.battles
        .iter()
        .find(|(_, b)| b.combatants.contains_key(&unit))
        .map(|(id, _)| *id)
}

/// The light's bonus to a Life or Death creature's attack, defence and resistance: +1 or -1 by
/// the battle's light, 0 for anything else (T-812c). Mod rule wraps (`day_night.combatBonus`) may
/// also adjust it based on plane, realm, and race.
pub fn light_bonus(s: &GameState, battle: BattleId, unit: UnitId) -> i64 {
    let base = match (light(s, battle), realm_of(s, unit)) {
        (Light::TrueLight, Some(LIFE_REALM)) | (Light::Darkness, Some(DEATH_REALM)) => 1,
        (Light::TrueLight, Some(DEATH_REALM)) | (Light::Darkness, Some(LIFE_REALM)) => -1,
        _ => 0,
    };
    let base = if base == 0 {
        0
    } else {
        let key = if base > 0 {
            "enchantBattleLightBonus"
        } else {
            "enchantBattleLightPenalty"
        };
        let amount = s.ruleset().cast_constants.get(key).copied().unwrap_or(1);
        base * amount
    };
    let Some(host) = s.mod_rules().host() else {
        return base;
    };
    let plane = s
        .battles
        .get(&battle)
        .map_or(0, |b| i64::from(b.site.plane));
    let realm = match realm_of(s, unit) {
        Some(LIFE_REALM) => 1,
        Some(DEATH_REALM) => 2,
        Some(CHAOS_REALM) => 3,
        Some(NATURE_REALM) => 4,
        Some(SORCERY_REALM) => 5,
        _ => 0,
    };
    let race = s
        .units
        .get(&unit)
        .and_then(|u| match u.c.get(crate::world_mapgen::RACE_KEY) {
            Some(Value::Text(r)) => Some(crate::world_mapgen::day_night_race_code(r)),
            _ => None,
        })
        .unwrap_or(0);
    host.eval_rule(s, "day_night.combatBonus", base, &[plane, realm, race])
}

/// The to-hit modifier Holy Arms gives `unit` (+10% = +1 core to-hit), or `None` when
/// Holy Arms is not in effect for `unit`.
pub fn holy_arms_modifier(s: &GameState, unit: UnitId) -> Option<Modifier> {
    if !holy_arms(s, unit) {
        return None;
    }
    // The enchantment's `toHit` bonus is in core points (+1 = +10%), so it scales by 10
    // (-p2).
    let bonus = s
        .ruleset()
        .enchant_modifiers
        .get(HOLY_WEAPON_SPELL)
        .into_iter()
        .flatten()
        .filter(|b| b.stat == "toHit")
        .map(|b| b.amount * 10)
        .sum::<i64>();
    (bonus != 0).then(|| flat(TO_HIT, HOLY_ARMS_LABEL, bonus))
}

/// Whether `unit` is a normal unit or hero of an owner whose Holy Arms is in effect.
pub fn holy_arms(s: &GameState, unit: UnitId) -> bool {
    let Some(owner) = s.units.get(&unit).and_then(|u| u.owner) else {
        return false;
    };
    realm_of(s, unit).is_none() && enchant::world_sum_by(s, owner, "global:holyArms") > 0
}

/// Warp Reality's to-hit penalty for `unit` in `battle`: -20 (-2 core to-hit) for every
/// non-Chaos unit while `core:spell/warp-reality` is active on the battle's tile, 0 for Chaos
/// creatures or when the spell is absent.
pub fn warp_reality_to_hit(s: &GameState, battle: BattleId, unit: UnitId) -> i64 {
    if tile_spell(s, battle, WARP_REALITY_SPELL) && realm_of(s, unit) != Some(CHAOS_REALM) {
        WARP_REALITY_PENALTY
    } else {
        0
    }
}

/// Whether `unit` currently holds the unit enchantment `spell`.
pub fn has_unit_enchant(s: &GameState, unit: UnitId, spell: &str) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == spell)
}

/// Whether `spell` is active on `battle`'s tile, cast by `unit`'s owner (`own == true`) or by
/// an opposing wizard (`own == false`).
pub fn tile_spell_for(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    spell: &str,
    own: bool,
) -> bool {
    let Some(owner) = s.units.get(&unit).and_then(|u| u.owner) else {
        return false;
    };
    s.battles.get(&battle).is_some_and(|b| {
        s.enchantments.iter().any(|(_, e)| {
            e.target == TargetRef::Tile(b.site)
                && e.record == spell
                && if own {
                    e.caster == owner
                } else {
                    e.caster != owner
                }
        })
    })
}

/// Whether `unit` is a normal unit in a battle where its owner has Metal Fires active.
pub fn metal_fires_weapon(s: &GameState, unit: UnitId) -> bool {
    realm_of(s, unit).is_none()
        && battle_of(s, unit).is_some_and(|b| tile_spell_for(s, b, unit, METAL_FIRES_SPELL, true))
}

/// Whether `unit` is in a battle where its owner has Mass Invisibility active.
pub fn mass_invisibility(s: &GameState, unit: UnitId) -> bool {
    battle_of(s, unit).is_some_and(|b| tile_spell_for(s, b, unit, MASS_INVISIBILITY_SPELL, true))
}

/// Whether `target` is protected by Blur in `battle`.
pub fn blur_active(s: &GameState, battle: BattleId, target: UnitId) -> bool {
    tile_spell_for(s, battle, target, BLUR_SPELL, true)
}

/// Extra resistance from battlefield enchantments and conditional unit enchantments (`bless`,
/// `resist-elements`, `elemental-armor`) against a spell of `realm`.
pub fn resistance_bonus(s: &GameState, unit: UnitId, realm: &str) -> i64 {
    let mut bonus = 0i64;
    if let Some(battle) = battle_of(s, unit) {
        if tile_spell_for(s, battle, unit, PRAYER_SPELL, true) {
            bonus += 1;
        }
        if tile_spell_for(s, battle, unit, HIGH_PRAYER_SPELL, true) {
            bonus += 2;
        }
        if tile_spell_for(s, battle, unit, BLACK_PRAYER_SPELL, false) {
            bonus -= 2;
        }
    }
    if (realm == DEATH_REALM || realm == CHAOS_REALM)
        && (has_unit_enchant(s, unit, BLESS_SPELL)
            || mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/bless"))
    {
        bonus += 3;
    }
    if realm == CHAOS_REALM || realm == NATURE_REALM {
        if has_unit_enchant(s, unit, RESIST_ELEMENTS_SPELL)
            || mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/resist-elements")
        {
            bonus += 3;
        }
        if has_unit_enchant(s, unit, ELEMENTAL_ARMOR_SPELL)
            || mysteries_core::items::unit_holds_power(
                s,
                unit,
                "core:itemPower/elemental-armour",
            )
        {
            bonus += 10;
        }
    }
    bonus
}

/// Extra defence `target` gains from `bless`, `resist-elements`, and `elemental-armor` against
/// an attack from `attacker_realm` with `element`.
pub fn defense_bonus_vs(
    s: &GameState,
    target: UnitId,
    attacker_realm: Option<&str>,
    element: Option<Element>,
) -> u8 {
    let mut bonus = 0u8;
    if matches!(attacker_realm, Some(DEATH_REALM | CHAOS_REALM))
        && (has_unit_enchant(s, target, BLESS_SPELL)
            || mysteries_core::items::unit_holds_power(s, target, "core:itemPower/bless"))
    {
        bonus = bonus.saturating_add(3);
    }
    let elemental = matches!(attacker_realm, Some(CHAOS_REALM | NATURE_REALM))
        || matches!(
            element,
            Some(Element::Fire | Element::Cold | Element::Poison)
        );
    if elemental {
        if has_unit_enchant(s, target, RESIST_ELEMENTS_SPELL)
            || mysteries_core::items::unit_holds_power(
                s,
                target,
                "core:itemPower/resist-elements",
            )
        {
            bonus = bonus.saturating_add(3);
        }
        if has_unit_enchant(s, target, ELEMENTAL_ARMOR_SPELL)
            || mysteries_core::items::unit_holds_power(
                s,
                target,
                "core:itemPower/elemental-armour",
            )
        {
            bonus = bonus.saturating_add(10);
        }
    }
    bonus
}

/// Extra defence `target` gains from `righteousness` (+50) against Chaos or Death ranged magic.
pub fn ranged_magic_defense_bonus_vs(
    s: &GameState,
    target: UnitId,
    attacker_realm: Option<&str>,
    attack_is_magical: bool,
) -> u8 {
    if attack_is_magical
        && matches!(attacker_realm, Some(CHAOS_REALM | DEATH_REALM))
        && (has_unit_enchant(s, target, RIGHTEOUSNESS_SPELL)
            || mysteries_core::items::unit_holds_power(
                s,
                target,
                "core:itemPower/righteousness",
            ))
    {
        50
    } else {
        0
    }
}

/// The modifiers the battle's enchantments give `unit` on the stats the strike reads (T-812c):
/// the light's attack and defence bonus, Holy Arms' to-hit bonus, Warp Reality's to-hit penalty,
/// and battlefield enchantments (Prayer, High Prayer, Black Prayer, Metal Fires).
pub fn modifiers(s: &GameState, battle: BattleId, unit: UnitId) -> Vec<Modifier> {
    let mut out = Vec::new();
    let melee = s
        .battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&unit))
        .map_or(0, |c| c.melee);
    let light = light_bonus(s, battle, unit);
    if light != 0 {
        if melee > 0 {
            out.push(flat(UNIT_MELEE, LIGHT_LABEL, light));
        }
        out.push(flat(UNIT_DEFENCE, LIGHT_LABEL, light));
    }
    if let Some(m) = holy_arms_modifier(s, unit) {
        out.push(m);
    }
    let warp = warp_reality_to_hit(s, battle, unit);
    if warp != 0 {
        out.push(flat(TO_HIT, WARP_REALITY_LABEL, warp));
    }
    if tile_spell_for(s, battle, unit, PRAYER_SPELL, true) {
        out.push(flat(TO_HIT, BATTLE_ENCHANT_LABEL, 10));
        out.push(flat(TO_BLOCK, BATTLE_ENCHANT_LABEL, 10));
    }
    if tile_spell_for(s, battle, unit, HIGH_PRAYER_SPELL, true) {
        out.push(flat(TO_HIT, BATTLE_ENCHANT_LABEL, 20));
        out.push(flat(TO_BLOCK, BATTLE_ENCHANT_LABEL, 20));
        out.push(flat(UNIT_DEFENCE, BATTLE_ENCHANT_LABEL, 2));
    }
    if tile_spell_for(s, battle, unit, BLACK_PRAYER_SPELL, false) {
        if melee > 0 {
            out.push(flat(UNIT_MELEE, BATTLE_ENCHANT_LABEL, -2));
        }
        out.push(flat(UNIT_RANGED, BATTLE_ENCHANT_LABEL, -2));
        out.push(flat(UNIT_DEFENCE, BATTLE_ENCHANT_LABEL, -2));
    }
    if metal_fires_weapon(s, unit) {
        if melee > 0 {
            out.push(flat(UNIT_MELEE, BATTLE_ENCHANT_LABEL, 1));
        }
        out.push(flat(UNIT_RANGED, BATTLE_ENCHANT_LABEL, 1));
    }
    out
}

/// Whether `unit` is stationed in a city owned by its wizard that holds `city:flying`
/// (Flying Fortress).
pub(crate) fn stationed_in_flying_fortress(
    s: &GameState,
    unit: &mysteries_core::state::Unit,
) -> bool {
    unit.owner.is_some_and(|owner| {
        let tile = mysteries_core::units::tile_of(unit);
        conquest::city_at(s, tile).is_some_and(|city| {
            mysteries_core::cities::owner_of(s, city.0) == Some(owner)
                && enchant::sum_on(s, TargetRef::City(city), "city:flying") > 0
        })
    })
}

/// Whether `unit` is a flyer: its record's movement profile is flying, it holds `unit:flying`,
/// or it is stationed in a city protected by Flying Fortress (`city:flying`).
pub fn flies(s: &GameState, unit: UnitId) -> bool {
    s.units.get(&unit).is_some_and(|u| {
        let by_record = match u.c.get(&s.ruleset().unit_type_key) {
            Some(Value::Text(record)) => s
                .ruleset()
                .unit_movement
                .get(record)
                .is_some_and(|m| m.profile == "flying"),
            _ => false,
        };
        by_record || stationed_in_flying_fortress(s, u)
    }) || enchant::sum_on(s, TargetRef::Unit(unit), "unit:flying") > 0
}

/// The city block's cell range on the field, when the battle has one.
fn in_block(s: &GameState, cell: Cell) -> bool {
    let Some(city) = s.battle_rules().city() else {
        return false;
    };
    let (x0, y0) = (u16::from(city.block_x), u16::from(city.block_y));
    let size = u16::from(city.block_size);
    (x0..x0 + size).contains(&u16::from(cell.x)) && (y0..y0 + size).contains(&u16::from(cell.y))
}

fn side_of(b: &Battle, unit: UnitId) -> Option<usize> {
    b.sides.iter().position(|side| side.units.contains(&unit))
}

/// Whether a Wall of Darkness stops `attacker` shooting at `target` (T-812c): the city has the
/// wall, the attacker is on the attacking side and not inside the city block.
pub fn dark_wall_blocks(s: &GameState, battle: BattleId, attacker: UnitId, target: UnitId) -> bool {
    if city_rule(s, battle, "city:darkWall") <= 0
        && !tile_spell(s, battle, crate::combat_effects::WALL_OF_DARKNESS_SPELL)
    {
        return false;
    }
    let Some(b) = s.battles.get(&battle) else {
        return false;
    };
    let (Some(a_side), Some(t_side), Some(a)) = (
        side_of(b, attacker),
        side_of(b, target),
        b.combatants.get(&attacker),
    ) else {
        return false;
    };
    a_side == 1 && t_side == 0 && !in_block(s, a.at)
}

/// Whether `unit` crosses a city barrier (Flying Fortress) without stopping: it flies,
/// teleports, merges or is non-corporeal (standard `core rule`).
fn crosses_barriers(s: &GameState, unit: UnitId) -> bool {
    flies(s, unit)
        || s.units.get(&unit).is_some_and(|row| {
            crate::experience::held_abilities(s, row).iter().any(|a| {
                a == crate::abilities::TELEPORTING_ID
                    || a == crate::abilities::MERGING_ID
                    || a == crate::abilities::NON_CORPOREAL_ID
            })
        })
}

/// The Flying Fortress move check (`combat.moveCheck`, design): the
/// floating city is walled all round with no gate, so a unit that does not fly, teleport, merge or
/// pass through walls may not step into or out of the city block. Shots and melee across the edge
/// are not stopped.
pub fn move_check(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    path: &[Cell],
) -> Result<(), Reject> {
    if city_rule(s, battle, "city:flying") <= 0 || crosses_barriers(s, unit) {
        return Ok(());
    }
    for (index, step) in path.windows(2).enumerate() {
        if in_block(s, step[0]) != in_block(s, step[1]) {
            return Err(Reject::PathBlocked(
                u32::try_from(index + 1).unwrap_or(u32::MAX),
            ));
        }
    }
    Ok(())
}

/// The Wall of Fire move rule (`combat.moved`, design
/// `core rule`): a unit that walks from outside into the city block is burned once
/// for each such step. Flyers, teleporters and mergers pass over the flames.
pub fn moved(tx: &mut Tx, battle: BattleId, unit: UnitId, path: &[Cell]) -> Result<(), Reject> {
    let entries = path
        .windows(2)
        .filter(|step| !in_block(tx.state(), step[0]) && in_block(tx.state(), step[1]))
        .count();
    for _ in 0..entries {
        fire_wall(tx, battle, unit)?;
    }
    Ok(())
}

/// The Wall of Fire on a melee across the wall (standard `core rule`): an attacker
/// outside the city block that strikes a unit inside it is burned after the strike.
pub fn melee_across(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target_cell: Cell,
) -> Result<(), Reject> {
    let outside = tx
        .state()
        .battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&attacker))
        .is_some_and(|c| !in_block(tx.state(), c.at));
    if outside && in_block(tx.state(), target_cell) {
        fire_wall(tx, battle, attacker)?;
    }
    Ok(())
}

/// The Wall of Fire's burn of `unit` (T-812c; design): with the wall
/// up, a standing unit that does not fly, teleport or merge takes the Fireball attack,
/// `enchantBattleFireWallStrength` (5) dice for each of its figures at the base chance, blocked by
/// its defence. Fire Immunity and Magic Immunity are not hurt. Does nothing without the wall or
/// without the constant.
pub fn fire_wall(tx: &mut Tx, battle: BattleId, unit: UnitId) -> Result<(), Reject> {
    let s = tx.state();
    if city_rule(s, battle, "city:fireWall") <= 0
        && !tile_spell(s, battle, crate::combat_effects::WALL_OF_FIRE_SPELL)
    {
        return Ok(());
    }
    let strength = s
        .ruleset()
        .cast_constants
        .get("enchantBattleFireWallStrength")
        .copied()
        .unwrap_or(0);
    let Ok(strength) = u8::try_from(strength) else {
        return Ok(());
    };
    if strength == 0 {
        return Ok(());
    }
    let exempt = flies(s, unit)
        || s.units.get(&unit).is_some_and(|row| {
            crate::experience::held_abilities(s, row).iter().any(|a| {
                a == "core:ability/fire-immunity"
                    || a == "core:ability/magic-immunity"
                    || a == crate::abilities::TELEPORTING_ID
                    || a == crate::abilities::MERGING_ID
            })
        });
    if exempt {
        return Ok(());
    }
    let base = u32::from(s.ruleset().combat_base_chance);
    let Some(b) = s.battles.get(&battle) else {
        return Ok(());
    };
    let mut combatants = b.combatants.clone();
    let key = u64::from(battle.0);
    let Some(c) = combatants.get_mut(&unit).filter(|c| c.figures > 0) else {
        return Ok(());
    };
    let mut damage = 0u32;
    let mut die = || tx.draw_die(COMBAT_STREAM, key, 10);
    for _ in 0..c.figures {
        damage += figure_strike(strength, c.defence, base, base, &mut die).damage();
    }
    wound(&mut c.figures, &mut c.wounds, c.hits, damage);
    combatants.retain(|_, c| c.figures > 0);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}
