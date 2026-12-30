//! The core map generator (T-059, design): the `base` steps (WLD-23 landmasses, base and
//! climate terrain), then the site steps (nodes, towers, lairs). One generator, one step log.

use alloc::vec::Vec;

use mysteries_core::Tx;
use mysteries_rules::Rules;
use serde_json::Value;

use crate::base_mapgen::{BaseGenerator, BaseParams};
use crate::mapgen::{GenError, MapGenerator};
use crate::site_mapgen::SiteGenerator;
use crate::world_mapgen::{self, CapitalRules, WorldTables};

/// Base steps then site steps. Progress: the base steps report 0 to 66, the site steps 66 to 100.
/// With `world` set, the steps after the capitals (neutral cities, specials, rivers) run too
/// (T-060); without it the generator makes the map and the sites only.
pub struct CoreGenerator {
    base: BaseGenerator,
    sites: SiteGenerator,
    world: Option<WorldTables>,
}

impl CoreGenerator {
    pub fn new(base: BaseGenerator, sites: SiteGenerator) -> Self {
        Self {
            base,
            sites,
            world: None,
        }
    }

    /// Adds the world steps (T-060). The tables are checked against the plane count when the
    /// steps run.
    pub fn with_world(mut self, world: WorldTables) -> Self {
        self.world = Some(world);
        self
    }
}

impl MapGenerator for CoreGenerator {
    fn id(&self) -> &'static str {
        "core"
    }

    fn params_schema(&self) -> schemars::Schema {
        schemars::schema_for!(BaseParams)
    }

    fn generate(
        &self,
        params: &Value,
        rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<(), GenError> {
        self.generate_steps(params, rules, tx, progress).map(|_| ())
    }

    fn generate_steps(
        &self,
        params: &Value,
        _rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<Vec<&'static str>, GenError> {
        let mut scaled = |p: u8| progress((u16::from(p) * 2 / 3) as u8);
        let mut steps = self.base.steps(params, tx, &mut scaled)?;
        progress(66);
        steps.extend(self.sites.steps(tx)?);
        progress(100);
        Ok(steps)
    }

    fn capital_rules(&self) -> CapitalRules {
        self.world
            .as_ref()
            .map_or(CapitalRules::default(), |w| w.capital)
    }

    fn terrain_food(&self) -> alloc::collections::BTreeMap<u8, i64> {
        self.world
            .as_ref()
            .map(|w| w.food_tenths.clone())
            .unwrap_or_default()
    }

    fn generate_after_capitals(
        &self,
        _rules: &Rules,
        tx: &mut Tx,
    ) -> Result<Vec<&'static str>, GenError> {
        let Some(world) = &self.world else {
            return Ok(Vec::new());
        };
        let planes = tx.state().map.planes.len();
        world_mapgen::check(world, planes)?;
        world_mapgen::neutral_cities(tx, world)?;
        world_mapgen::specials(tx, world)?;
        world_mapgen::rivers(tx, world)?;
        Ok(world_mapgen::WORLD_STEPS.to_vec())
    }
}
