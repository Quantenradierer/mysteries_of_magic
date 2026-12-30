//! Per-turn effects of overland enchantments (T-812a, T-812b; MAG-13, WLD-08, CTY-07). Run at the
//! end of the cities phase from the live enchantment rows: Pestilence's population loss,
//! Consecration's cleansing, Chaos Rift's lightning and building loss, and the world-wide
//! Armageddon, Great Wasting and Meteor Storms. Each draws only from the `enchantTurn` stream and
//! only while such an enchantment exists, so a game without them keeps its bytes. Numbers are the
//! record values (`city:popLoss=10`, `city:lightning=5`, `city:buildingLossPct=5`,
//! `global:armageddon=3`: that many attempts plus 0 to 2, standard).

use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::enchant::{sum_on, world_sum_by};
use mysteries_core::state::{CityWriter, GameState, TargetRef};
use mysteries_core::tx::Tx;
use mysteries_core::units::tile_of;
use mysteries_core::Reject;
use mysteries_map::{flag, LayerKey, TileRef};
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::overland_spells::damage;
use crate::phase::{city_owner, CityContent};
use crate::setup::{BUILDINGS, FARMERS, POPULATION};

/// The stream of every roll here, keyed by the city or the casting wizard.
pub const STREAM: &str = "enchantTurn";
/// Hits of one Chaos Rift lightning strike (standard: strength 8).
const LIGHTNING_HITS: i64 = 8;
/// Tries one Armageddon or Great Wasting attempt makes to find a square (standard: 50).
const TRIES: u32 = 50;

fn roll(tx: &mut Tx, key: u32, sides: usize) -> usize {
    let sides = u32::try_from(sides).unwrap_or(u32::MAX).max(1);
    tx.draw_die(STREAM, u64::from(key), sides) as usize - 1
}

/// Runs every enchantment's turn effect.
pub fn run(tx: &mut Tx, c: &CityContent) -> Result<(), Reject> {
    if tx.state().enchantments.is_empty() || tx.state().ruleset().enchant_rules.is_empty() {
        return Ok(());
    }
    let cities: Vec<CityId> = tx.state().cities.iter().map(|(id, _)| *id).collect();
    for id in cities {
        city_effects(tx, id)?;
    }
    let casters: Vec<WizardId> = tx.state().wizards.iter().map(|(id, _)| *id).collect();
    for w in casters {
        for (key, volcano) in [("global:greatWasting", false), ("global:armageddon", true)] {
            let n = world_sum_by(tx.state(), w, key);
            if n > 0 {
                spread(tx, c, w, n, volcano)?;
            }
        }
        let hits = world_sum_by(tx.state(), w, "global:meteorStorms");
        if hits > 0 {
            meteors(tx, w, hits);
        }
    }
    Ok(())
}

fn city_effects(tx: &mut Tx, id: CityId) -> Result<(), Reject> {
    let on = |s: &GameState, key: &str| sum_on(s, TargetRef::City(id), key);
    if on(tx.state(), "city:cleanse") != 0 {
        mysteries_core::enchant::cleanse_city(tx, id);
    }
    let sides = on(tx.state(), "city:popLoss");
    if sides > 0 {
        let pop = match tx.state().cities.get(&id).and_then(|r| r.c.get(POPULATION)) {
            Some(Value::Int(p)) => *p,
            _ => 0,
        };
        let die =
            i64::try_from(roll(tx, id.0, usize::try_from(sides).unwrap_or(1)) + 1).unwrap_or(1);
        if pop > die {
            set_population(tx, id, pop - 1);
        }
    }
    let strikes = on(tx.state(), "city:lightning");
    if strikes > 0 {
        let Some(tile) = mysteries_core::cities::city_tile(tx.state(), id.0) else {
            return Ok(());
        };
        let owner = mysteries_core::cities::owner_of(tx.state(), id.0);
        for _ in 0..strikes {
            let here: Vec<UnitId> = tx
                .state()
                .units
                .iter()
                .filter(|(_, u)| tile_of(u) == tile && u.owner == owner)
                .map(|(uid, _)| *uid)
                .collect();
            if here.is_empty() {
                break;
            }
            let pick = here[roll(tx, id.0, here.len())];
            damage(tx, pick, LIGHTNING_HITS);
        }
        let pct = on(tx.state(), "city:buildingLossPct");
        let built: Vec<String> = match tx.state().cities.get(&id).and_then(|r| r.c.get(BUILDINGS)) {
            Some(Value::List(l)) => l
                .iter()
                .filter_map(|v| match v {
                    Value::Text(t) => Some(t.clone()),
                    _ => None,
                })
                .collect(),
            _ => Vec::new(),
        };
        let mut fallen = Vec::new();
        for b in built {
            let special = tx
                .state()
                .ruleset()
                .builds
                .get(&b)
                .is_some_and(|x| x.special);
            if !special && pct > 0 && i64::from(roll(tx, id.0, 100) as u32 + 1) <= pct {
                fallen.push(b);
            }
        }
        crate::overland_effects::apply_collateral_damage(tx, id, &fallen)?;
    }
    Ok(())
}

fn set_population(tx: &mut Tx, id: CityId, pop: i64) {
    let farmers = match tx.state().cities.get(&id).and_then(|r| r.c.get(FARMERS)) {
        Some(Value::Int(f)) => *f,
        _ => 0,
    };
    let mut w = CityWriter::new(tx, id);
    w.set_component(POPULATION.to_string(), Value::Int(pop));
    if farmers > pop {
        w.set_component(FARMERS.to_string(), Value::Int(pop));
    }
}

/// Armageddon (a volcano) or Great Wasting (corruption): `n` plus 0 to 2 attempts, each up to
/// 50 random land squares outside 2 squares of the caster's cities that are not yet changed.
fn spread(tx: &mut Tx, c: &CityContent, w: WizardId, n: i64, volcano: bool) -> Result<(), Reject> {
    let attempts = n + i64::try_from(roll(tx, w.0, 3)).unwrap_or(0);
    let total = tx.state().map.total_tiles() as usize;
    let near: Vec<TileRef> = tx
        .state()
        .cities
        .iter()
        .filter(|(_, r)| city_owner(r) == Some(w))
        .filter_map(|(id, _)| mysteries_core::cities::city_tile(tx.state(), id.0))
        .flat_map(|t| tx.state().map.disc(t, 2))
        .collect();
    for _ in 0..attempts {
        for _ in 0..TRIES {
            let pick = roll(tx, w.0, total) as u32;
            let Some(tile) = tx.state().map.tile_at(pick) else {
                continue;
            };
            let s = tx.state();
            let Ok(i) = s.map.index(tile) else { continue };
            let terrain = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
            let flags = s.map.get(LayerKey::Flags, i).unwrap_or(0);
            let water = c.land.sailable.iter().any(|t| u32::from(*t) == terrain);
            let is_volcano = c.land.volcano.is_some_and(|v| u32::from(v) == terrain);
            let node = s.sites.iter().any(|(_, site)| {
                site.plane == tile.plane
                    && site.x == tile.x
                    && site.y == tile.y
                    && site.c.contains_key(&s.ruleset().nodes.kind_key)
            });
            let corrupted = flags & u32::from(flag::CORRUPTED) != 0;
            if water
                || near.contains(&tile)
                || node
                || (volcano && is_volcano)
                || (!volcano && corrupted)
            {
                continue;
            }
            match (volcano, c.land.volcano) {
                (true, Some(code)) => crate::volcano::raise_volcano(tx, w, tile, code)?,
                (true, None) => {}
                (false, _) => {
                    crate::volcano::corrupt_square(tx, w, tile, c.land.volcano.unwrap_or(0))?
                }
            }
            break;
        }
    }
    Ok(())
}

/// Meteor Storms: every unit outside a city takes `hits`, and each rival city loses one random
/// ordinary building (provisional figures: the record value and one building).
fn meteors(tx: &mut Tx, w: WizardId, hits: i64) {
    let cities: Vec<CityId> = tx.state().cities.iter().map(|(id, _)| *id).collect();
    let tiles: Vec<TileRef> = cities
        .iter()
        .filter_map(|id| mysteries_core::cities::city_tile(tx.state(), id.0))
        .collect();
    let out: Vec<UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u)| !tiles.contains(&tile_of(u)))
        .map(|(id, _)| *id)
        .collect();
    for id in out {
        damage(tx, id, hits);
    }
    for id in cities {
        if tx.state().cities.get(&id).and_then(city_owner) == Some(w) {
            continue;
        }
        let list: Vec<String> = match tx.state().cities.get(&id).and_then(|r| r.c.get(BUILDINGS)) {
            Some(Value::List(l)) => l
                .iter()
                .filter_map(|v| match v {
                    Value::Text(t)
                        if !tx
                            .state()
                            .ruleset()
                            .builds
                            .get(t)
                            .is_some_and(|b| b.special) =>
                    {
                        Some(t.clone())
                    }
                    _ => None,
                })
                .collect(),
            _ => Vec::new(),
        };
        if list.is_empty() {
            continue;
        }
        let pick = list[roll(tx, id.0, list.len())].clone();
        let _ = crate::overland_effects::apply_collateral_damage(tx, id, &[pick]);
    }
}
