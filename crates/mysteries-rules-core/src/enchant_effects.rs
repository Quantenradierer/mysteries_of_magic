//! Enchantment effect families (MAG-14, WLD-08, WLD-15, CMB-17, T-084a).
//!
//! An enchantment row (`GameState::enchantments`) names a record. The record's effects come from a
//! `Catalogue` the caller builds, and `index` turns every live row into `EffectIndex` entries on
//! the holder its target maps to. Stats then read them through `Rules::stat` like any other
//! effect. Families: city buff and curse, unit buff, global modifier, node drain, and terrain
//! change. A site holder (T-084d) is a node, tower or lair; a node drain reaches it through
//! `Scope::Self_`, so no new scope is needed for it.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::cities;
use mysteries_core::state::{GameState, TargetRef};
use mysteries_core::tx::Tx;
use mysteries_core::units;
use mysteries_core::Reject;
use mysteries_map::{LayerKey, TileRef};
use mysteries_rules::{
    ActionSink, Applied, ContentId, Effect, EffectIndex, Holder, HookId, Op, Phase, RaiseError,
    Scope, SourceRank, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::WizardId;
use mysteries_std::value::Value as Field;

/// Slots per enchantment row in the index: a record may carry up to this many effects.
const SLOTS_PER_ROW: u32 = 64;

/// One modifier effect of a family: `op` `operand` on `stat` for the subjects `scope` reaches.
/// A `Pct` operand is a percentage (`Fx::from_int(50)` is +50%).
pub fn modifier(key: ContentId, stat: StatId, scope: Scope, op: Op, operand: Fx) -> Effect {
    Effect::Modifier {
        key,
        stat,
        scope,
        when: None,
        phase: Phase::Flat,
        priority: 0,
        op,
        operand,
        group: None,
        round: Some(Rounding::Trunc),
    }
}

/// City buff: a percentage on one of the enchanted city's own stats.
pub fn city_buff(key: ContentId, stat: StatId, pct: i64) -> Effect {
    modifier(key, stat, Scope::Self_, Op::Pct, Fx::from_int(pct))
}

/// City curse: a flat penalty on one of the enchanted city's own stats (`amount` is positive).
pub fn city_curse(key: ContentId, stat: StatId, amount: i64) -> Effect {
    modifier(key, stat, Scope::Self_, Op::Add, Fx::from_int(-amount))
}

/// Unit buff: a flat bonus on the enchanted unit's own stat.
pub fn unit_buff(key: ContentId, stat: StatId, amount: i64) -> Effect {
    modifier(key, stat, Scope::Self_, Op::Add, Fx::from_int(amount))
}

/// Global modifier: a flat change on `stat` for every subject, from an enchantment on the world.
pub fn global_modifier(key: ContentId, stat: StatId, amount: i64) -> Effect {
    modifier(key, stat, Scope::World, Op::Add, Fx::from_int(amount))
}

/// Node drain: a flat penalty on one of the drained site's own stats (`amount` is positive).
pub fn node_drain(key: ContentId, stat: StatId, amount: i64) -> Effect {
    modifier(key, stat, Scope::Self_, Op::Add, Fx::from_int(-amount))
}

/// The overland rule keys a spell record's `effects` may carry (T-812, T-812a, T-812b), as
/// `city:<key>[=<n>]`, `node:<key>`, `global:<key>[=<n>]` and `unit:<key>[=<n>]` (T-820, on a unit enchantment). A missing `=<n>` is 1. The keys that
/// have wiring read them with `mysteries_core::enchant::sum_on` and `world_sum`; the tag keys at the end
/// name behaviour another rule reads by key (battle, travel) and have no number.
pub const RULE_KEYS: &[&str] = &[
    "city:goldPct",
    "city:productionPct",
    "city:productionHalve",
    "city:growthMulPct",
    "city:growthModPct",
    "city:terrainFoodPct",
    "city:terrainFoodMulPct",
    "city:farmerFoodMulPct",
    "city:rebelPct",
    "city:rebels",
    "city:noUnrest",
    "city:noRelief",
    "city:religionPowerPct",
    "city:heal",
    "city:popLoss",
    "city:cleanse",
    "city:immuneMask",
    "city:lightning",
    "city:buildingLossPct",
    "city:outpostStream",
    "city:outpostGaia",
    "city:outpostFamine",
    "city:outpostPestilence",
    "city:outpostChaosRift",
    "city:outpostEvilPresence",
    "city:vision",
    "city:trueLight",
    "city:darkness",
    "city:fireWall",
    "city:darkWall",
    "city:altarOfBattle",
    "city:astralGate",
    "city:earthGate",
    "city:flying",
    "node:warp",
    "global:fame",
    "global:rebelsOwn",
    "global:rebelsRival",
    "global:healAll",
    "global:relation",
    "global:planarSeal",
    "global:revealMap",
    "global:holyArms",
    "global:charmOfLife",
    "global:chaosSurge",
    "global:eternalNight",
    "global:doomMastery",
    "global:windMastery",
    "global:meteorStorms",
    "global:greatWasting",
    "global:armageddon",
    "global:natureWrath",
    "global:lifeForce",
    "global:tranquility",
    "unit:movePoints",
    "unit:flying",
    "unit:swimming",
    "unit:pathfinding",
    "unit:windWalking",
    "unit:planarTravel",
    "unit:spellLock",
    "unit:healHits",
];

/// A `city:`, `node:` or `global:` effect string that is not in [`RULE_KEYS`] or has a bad number.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RuleError {
    pub record: String,
    pub effect: String,
}

/// Reads one effect string. `Ok(None)` for a string of another family (`combat:`, `overland:`).
pub fn parse_rule(effect: &str) -> Result<Option<(String, i64)>, RuleError> {
    if !["city:", "node:", "global:", "unit:"]
        .iter()
        .any(|p| effect.starts_with(p))
    {
        return Ok(None);
    }
    let bad = || RuleError {
        record: String::new(),
        effect: effect.into(),
    };
    let (key, value) = match effect.split_once('=') {
        Some((k, v)) => (k, v.parse::<i64>().map_err(|_| bad())?),
        None => (effect, 1),
    };
    if !RULE_KEYS.contains(&key) {
        return Err(bad());
    }
    Ok(Some((key.into(), value)))
}

/// Records and the effects each one carries.
#[derive(Clone, Debug, Default)]
pub struct Catalogue {
    by_record: BTreeMap<String, Vec<Effect>>,
    rules: BTreeMap<String, Vec<(String, i64)>>,
}

impl Catalogue {
    pub fn new() -> Catalogue {
        Catalogue::default()
    }

    /// Adds the effects of `record`. Panics past `SLOTS_PER_ROW` effects: a record that large is
    /// a content bug.
    pub fn insert(&mut self, record: &str, effects: Vec<Effect>) {
        assert!(
            effects.len() <= SLOTS_PER_ROW as usize,
            "record {record} has too many effects"
        );
        self.by_record.insert(record.into(), effects);
    }

    /// The catalogue of the overland rule strings of `records` (spell ID to its `effects`). A
    /// `city:`, `node:` or `global:` string outside [`RULE_KEYS`] is an error naming it.
    pub fn from_effects(records: &BTreeMap<String, Vec<String>>) -> Result<Catalogue, RuleError> {
        let mut c = Catalogue::new();
        for (record, list) in records {
            let mut rules = Vec::new();
            for effect in list {
                match parse_rule(effect) {
                    Ok(Some(rule)) => rules.push(rule),
                    Ok(None) => {}
                    Err(e) => {
                        return Err(RuleError {
                            record: record.clone(),
                            ..e
                        })
                    }
                }
            }
            if !rules.is_empty() {
                c.rules.insert(record.clone(), rules);
            }
        }
        Ok(c)
    }

    /// The overland rules by record, as `Ruleset::enchant_rules` keeps them.
    pub fn into_rules(self) -> BTreeMap<String, Vec<(String, i64)>> {
        self.rules
    }

    fn get(&self, record: &str) -> Option<&Vec<Effect>> {
        self.by_record.get(record)
    }
}

/// The holder an enchantment's target gives its effects, or `None` for targets that have no
/// holder yet (tiles) or a site, city or unit that is gone.
pub fn holder_of(s: &GameState, target: TargetRef) -> Option<Holder> {
    match target {
        TargetRef::World => Some(Holder::World),
        TargetRef::Wizard(w) => Some(Holder::Wizard(w)),
        TargetRef::City(id) => {
            if !s.cities.contains(&id) {
                return None;
            }
            let owner = cities::owner_of(s, id.0).unwrap_or(WizardId(0));
            Some(Holder::City { id, owner })
        }
        TargetRef::Unit(id) => {
            let owner = s.units.get(&id)?.owner.unwrap_or(WizardId(0));
            Some(Holder::Unit { id, owner })
        }
        TargetRef::Site(id) => s.sites.contains(&id).then_some(Holder::Site(id)),
        TargetRef::Tile(_) => None,
    }
}

/// The effect index of every enchantment row in `s` whose record the catalogue knows. A row
/// whose target has no holder grants nothing. Slots are `row ID * SLOTS_PER_ROW + effect`, so a
/// row's effects never collide with another row's.
pub fn index(s: &GameState, catalogue: &Catalogue) -> EffectIndex {
    let mut out = EffectIndex::new();
    for (id, row) in s.enchantments.iter() {
        let (Some(effects), Some(holder)) = (catalogue.get(&row.record), holder_of(s, row.target))
        else {
            continue;
        };
        let base = id.0 * SLOTS_PER_ROW;
        for (i, effect) in effects.iter().enumerate() {
            out.insert(holder, base + i as u32, SourceRank(0), effect.clone())
                .expect("slots are unique per enchantment row");
        }
    }
    out
}

/// Terrain change (WLD-08): writes the tile's terrain. Movement costs follow the configured
/// policy on their own: with the terrain-change option off nothing is stored, so `move_costs::
/// layer_for` rebuilds from the new terrain; with it on, a stored layer stays as it was until
/// something refreshes it.
pub fn change_terrain(tx: &mut Tx, tile: TileRef, terrain: u8) -> Result<(), Reject> {
    tx.set_tile(tile, LayerKey::Terrain, u32::from(terrain))
}

/// The tile a hook's holder names for `changeTerrain` (T-230). A city is its position on its
/// plane; a unit is its tile. A wizard or the world names no tile.
pub fn holder_tile(s: &GameState, holder: Holder) -> Option<TileRef> {
    match holder {
        Holder::City { id, .. } => {
            let city = s.cities.get(&id)?;
            let plane = match city.c.get(units::PLANE) {
                Some(Field::Int(p)) => u8::try_from(*p).unwrap_or(0),
                _ => 0,
            };
            Some(TileRef {
                plane,
                x: city.x,
                y: city.y,
            })
        }
        Holder::Unit { id, .. } => s.units.get(&id).map(units::tile_of),
        Holder::Site(id) => {
            let site = s.sites.get(&id)?;
            Some(TileRef {
                plane: site.plane,
                x: site.x,
                y: site.y,
            })
        }
        Holder::Wizard(_) | Holder::World => None,
    }
}

/// Why a hook's action was refused by `TerrainSink`.
#[derive(Debug, PartialEq, Eq)]
pub enum TerrainHookError {
    /// The holder names no tile (a wizard or the world).
    NoTile,
    /// The terrain content ID has no terrain code in the caller's table.
    UnknownTerrain(ContentId),
    /// The hook asked for an action this sink does not perform.
    Unsupported,
    /// The state refused the write.
    Reject(Reject),
}

/// Performs `changeTerrain` actions for hooks: the holder's tile takes the terrain code the
/// caller maps the action's content ID to. Other actions, decisions and rolls are refused.
pub struct TerrainSink<'t, 'a, 'm> {
    pub tx: &'t mut Tx<'a>,
    pub terrain: &'m BTreeMap<ContentId, u8>,
}

impl ActionSink for TerrainSink<'_, '_, '_> {
    type Error = TerrainHookError;

    fn apply(&mut self, holder: Holder, act: Applied<'_>) -> Result<(), TerrainHookError> {
        let Applied::ChangeTerrain(id) = act else {
            return Err(TerrainHookError::Unsupported);
        };
        let code = *self
            .terrain
            .get(&id)
            .ok_or(TerrainHookError::UnknownTerrain(id))?;
        let tile = holder_tile(self.tx.state(), holder).ok_or(TerrainHookError::NoTile)?;
        change_terrain(self.tx, tile, code).map_err(TerrainHookError::Reject)
    }

    fn roll(&mut self, _stream: &str, _percent: i64) -> Result<bool, TerrainHookError> {
        Err(TerrainHookError::Unsupported)
    }

    fn open_decision(
        &mut self,
        _holder: Holder,
        _kind: &str,
        _options: &[String],
        _default: &str,
    ) -> Result<(), TerrainHookError> {
        Err(TerrainHookError::Unsupported)
    }
}

/// Runs the `hook` triggers that reach `holder`, with `changeTerrain` actions writing through
/// `tx`. The caller wraps this in `transact`, so a refusal rolls the whole command back.
pub fn raise_terrain(
    tx: &mut Tx<'_>,
    index: &EffectIndex,
    hook: HookId,
    holder: Holder,
    terrain: &BTreeMap<ContentId, u8>,
) -> Result<(), RaiseError<TerrainHookError>> {
    let mut sink = TerrainSink { tx, terrain };
    index.raise(hook, holder, &[], &mut sink)
}
