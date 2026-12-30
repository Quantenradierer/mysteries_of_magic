//! The Core two-plane world generator's tables, read from a content load (T-804, WLD-01,
//! WLD-16, WLD-19 to WLD-32). A game's save holds no content, so the tables are a serialisable
//! copy kept in the new-game setup (`NewGameSetup::core_world`), like the unit profiles.

use mysteries_map::PlaneDef;
use mysteries_modhost::content::RangedKind;
use mysteries_modhost::{Content, Record};
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables};
use mysteries_rules_core::core_mapgen::CoreGenerator;
use mysteries_rules_core::encounter_sites::GuardianTables;
use mysteries_rules_core::mapgen::GenError;
use mysteries_rules_core::site_mapgen::{SiteGenerator, SiteTables};
use mysteries_rules_core::world_mapgen::{
    CapitalRules, NeutralTables, NeutralUnit, SpecialPlane, SpecialTables, WorldTables,
};
use serde::{Deserialize, Serialize};

use super::{content_rule_constants, terrain_code_of, SetupError};

/// The plane keys of the Core world: Solarius is plane 0, Lunarius plane 1.
pub const PLANE_KEYS: [&str; 2] = ["core:plane/solarius", "core:plane/lunarius"];

/// Everything the Core generator reads, as one value a setup can carry.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CoreWorld {
    pub base: BaseTables,
    pub sites: SiteTables,
    pub guardians: GuardianTables,
    pub world: WorldTables,
}

impl CoreWorld {
    /// The generator these tables make: base steps, sites with guardians and treasure, then the
    /// world steps after the capitals (neutral cities, specials, rivers).
    pub fn generator(&self) -> Result<CoreGenerator, GenError> {
        let base = BaseGenerator::new(self.base.clone())?;
        let sites = SiteGenerator::new(self.sites.clone())?.with_guardians(self.guardians.clone());
        Ok(CoreGenerator::new(base, sites).with_world(self.world.clone()))
    }

    /// The two planes of a `width` by `height` map (wraps east to west, WLD-01).
    pub fn planes(width: u16, height: u16) -> Vec<PlaneDef> {
        PLANE_KEYS
            .iter()
            .enumerate()
            .map(|(i, key)| PlaneDef {
                id: i as u8,
                key: (*key).into(),
                width,
                height,
                wrap_x: true,
                wrap_y: false,
                temporary: false,
            })
            .collect()
    }
}

/// Special draws of one plane, by terrain ID then special ID and weight (spec 05, "Terrain
/// specials", LP 75; the rare grassland coal or gold square is left out: the spec gives no odds).
type SpecialRows = [(&'static str, &'static [(&'static str, u32)])];

const SOLARIUS_SPECIALS: &SpecialRows = &[
    (
        "core:terrain/desert",
        &[
            ("core:special/gems", 2),
            ("core:special/moonstone", 1),
        ],
    ),
    (
        "core:terrain/hills",
        &[
            ("core:special/iron-ore", 6),
            ("core:special/coal", 3),
            ("core:special/silver", 4),
            ("core:special/gold", 4),
            ("core:special/mithril", 1),
        ],
    ),
    (
        "core:terrain/mountains",
        &[
            ("core:special/iron-ore", 4),
            ("core:special/coal", 5),
            ("core:special/silver", 3),
            ("core:special/gold", 3),
            ("core:special/mithril", 3),
        ],
    ),
    (
        "core:terrain/forest",
        &[("core:special/wild-game", 1)],
    ),
    (
        "core:terrain/swamp",
        &[("core:special/nightshade", 1)],
    ),
];

const LUNARIUS_SPECIALS: &SpecialRows = &[
    (
        "core:terrain/desert",
        &[
            ("core:special/gems", 1),
            ("core:special/moonstone", 3),
            ("core:special/starquartz", 1),
        ],
    ),
    (
        "core:terrain/hills",
        &[
            ("core:special/iron-ore", 1),
            ("core:special/coal", 1),
            ("core:special/silver", 1),
            ("core:special/adamantium", 1),
            ("core:special/gold", 4),
            ("core:special/mithril", 2),
        ],
    ),
    (
        "core:terrain/mountains",
        &[
            ("core:special/iron-ore", 1),
            ("core:special/coal", 1),
            ("core:special/silver", 1),
            ("core:special/gold", 2),
            ("core:special/adamantium", 2),
            ("core:special/mithril", 3),
        ],
    ),
    (
        "core:terrain/forest",
        &[("core:special/wild-game", 1)],
    ),
    (
        "core:terrain/swamp",
        &[("core:special/nightshade", 1)],
    ),
];

/// Base terrain weights (grassland, forest, hills, desert, mountains, swamp). The spec gives no
/// weights; these are the engine's, the ones the AT-WLD-15 world fixture uses. Deserts and swamps
/// are capped per plane at `majorDesertMax` / `majorSwampMax` in `climate_terrain`.
const BASE_WEIGHTS: [(&str, u32); 6] = [
    ("core:terrain/grassland", 3),
    ("core:terrain/forest", 1),
    ("core:terrain/hills", 2),
    ("core:terrain/desert", 1),
    ("core:terrain/mountains", 1),
    ("core:terrain/swamp", 1),
];

/// Neutral city buildings by population (WLD-29), in the spec's order.
const NEUTRAL_BUILDINGS: [(u32, &str); 10] = [
    (2, "core:building/barracks"),
    (3, "core:building/smithy"),
    (4, "core:building/masons-hall"),
    (5, "core:building/armory"),
    (7, "core:building/granary"),
    (8, "core:building/stables"),
    (10, "core:building/city-walls"),
    (12, "core:building/fighters-guild"),
    (13, "core:building/armorers-guild"),
    (14, "core:building/shrine"),
];

/// Reads the Core generator tables from `content` for a game at `difficulty` (0 to 4) and node
/// power `node_power_pct` (SET-05: 50, 100 or 150). Fails when a terrain, a special or a
/// ruleConstant it names is not in the content.
pub fn core_world(
    content: &Content,
    difficulty: u32,
    node_power_pct: u32,
) -> Result<CoreWorld, SetupError> {
    let values = content_rule_constants(content);
    let get = |key: &str| {
        values
            .get(key)
            .copied()
            .ok_or_else(|| SetupError::MissingConstant(key.into()))
    };
    let narrow = |key: &str| -> Result<u32, SetupError> {
        u32::try_from(get(key)?).map_err(|_| SetupError::OutOfRange(key.into()))
    };
    let code = |id: &str| {
        terrain_code_of(content, id)
            .ok_or_else(|| SetupError::Terrain(format!("{id} is not in the content")))
    };
    let ocean = code("core:terrain/ocean")?;
    let mut base = Vec::new();
    for (id, weight) in BASE_WEIGHTS {
        base.push((code(id)?, weight));
    }
    let base = BaseTables {
        ocean,
        base,
        polar: vec![(code("core:terrain/tundra")?, 1)],
        polar_pct: u8::try_from(get("polarPct")?)
            .map_err(|_| SetupError::OutOfRange("polarPct".into()))?,
        polar_rows: u16::try_from(get("polarRows")?)
            .map_err(|_| SetupError::OutOfRange("polarRows".into()))?,
        caps: vec![
            (code("core:terrain/desert")?, narrow("majorDesertMax")?),
            (code("core:terrain/swamp")?, narrow("majorSwampMax")?),
        ],
    };
    let mut sites = mysteries_persist_site_tables(content, ocean)?;
    sites.node_power_pct = node_power_pct;
    let guardians = super::guardian_tables(content, difficulty);

    // A special's code is its place among the special records plus one, so 0 is none.
    let special_ids: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Special(s) => Some(s.id.as_str()),
            _ => None,
        })
        .collect();
    let special = |id: &str| {
        special_ids
            .iter()
            .position(|s| *s == id)
            .and_then(|i| u8::try_from(i + 1).ok())
            .ok_or_else(|| SetupError::Table(format!("special {id} is not in the content")))
    };
    let plane = |rows: &SpecialRows, one_in: u32| -> Result<SpecialPlane, SetupError> {
        let mut table = Vec::new();
        for (terrain, specials) in rows {
            let mut draws = Vec::new();
            for (id, weight) in *specials {
                draws.push((special(id)?, *weight));
            }
            table.push((code(terrain)?, draws));
        }
        Ok(SpecialPlane { one_in, table })
    };
    // WLD-30: about 1 in 17 eligible squares on Solarius, 1 in 10 on Lunarius.
    let specials = SpecialTables {
        planes: vec![plane(SOLARIUS_SPECIALS, 17)?, plane(LUNARIUS_SPECIALS, 10)?],
    };
    // Neutral city races: every race a wizard can take (a race record that is not a holder),
    // split by plane (Solarius vs Lunarius).
    let mut races = Vec::new();
    let mut solarius_races = Vec::new();
    let mut lunarius_races = Vec::new();
    for e in content.entries() {
        if let Record::Race(r) = &e.record {
            if r.availability.as_deref() != Some("false") {
                races.push(r.id.clone());
                if r.lunarias {
                    lunarius_races.push(r.id.clone());
                } else {
                    solarius_races.push(r.id.clone());
                }
            }
        }
    }
    let buildings: Vec<(u32, String)> = NEUTRAL_BUILDINGS
        .iter()
        .filter(|(_, id)| content.get(id).is_some())
        .map(|(pop, id)| (*pop, (*id).into()))
        .collect();
    let mut denied_buildings = Vec::new();
    let mut units = Vec::new();
    for e in content.entries() {
        match &e.record {
            Record::Building(b) => {
                for race in &b.deny_races {
                    denied_buildings.push((race.clone(), b.id.clone()));
                }
            }
            // Settlers, engineers and ships never stand guard.
            Record::Unit(u)
                if !u.founds_city
                    && u.transport == 0
                    && !u
                        .abilities
                        .iter()
                        .any(|a| a == "core:ability/construction") =>
            {
                units.push(NeutralUnit {
                    id: u.id.clone(),
                    race: u.race.clone(),
                    requires: u.requires.clone(),
                    ranged: u.ranged.as_ref().is_some_and(|r| {
                        !matches!(r.kind, RangedKind::Thrown | RangedKind::Breath)
                    }),
                });
            }
            _ => {}
        }
    }
    let neutral = NeutralTables {
        per_plane: narrow("neutralCitiesPerPlane")?,
        city_gap: narrow("neutralCitySpacing")?,
        fortress_gap: narrow("neutralFortressSpacing")?,
        landmass_pct: narrow("neutralLandmassRacePct")?,
        difficulty: u8::try_from(difficulty)
            .map_err(|_| SetupError::OutOfRange("difficulty".into()))?,
        races,
        solarius_races,
        lunarius_races,
        buildings,
        denied_buildings,
        units,
    };
    let mut food_tenths = std::collections::BTreeMap::new();
    let mut terrain_elevation = std::collections::BTreeMap::new();
    for entry in content.entries() {
        if let Record::Terrain(t) = &entry.record {
            if let Some(code) = terrain_code_of(content, &t.id) {
                food_tenths.insert(code, i64::from(t.food_tenths));
                let elev = match t.id.as_str() {
                    "core:terrain/mountains" | "core:terrain/volcano" => 3,
                    "core:terrain/hills" => 2,
                    "core:terrain/swamp" => 0,
                    _ => 1,
                };
                terrain_elevation.insert(code, elev);
            }
        }
    }
    let world = WorldTables {
        ocean,
        capital: CapitalRules {
            edge_min: u16::try_from(get("capitalEdgeMin")?)
                .map_err(|_| SetupError::OutOfRange("capitalEdgeMin".into()))?,
            away_from_sites: 2,
            site_min: u8::try_from(get("capitalMaxSize")?)
                .map_err(|_| SetupError::OutOfRange("capitalMaxSize".into()))?,
        },
        neutral,
        specials,
        rivers_per_plane: narrow("rivers")?,
        food_tenths,
        terrain_elevation,
    };
    Ok(CoreWorld {
        base,
        sites,
        guardians,
        world,
    })
}

fn mysteries_persist_site_tables(content: &Content, ocean: u8) -> Result<SiteTables, SetupError> {
    super::site_tables(content, ocean, &|id| terrain_code_of(content, id))
        .map_err(SetupError::Table)
}
