//! A hook's `changeTerrain` action writes the terrain of the tile its holder names (T-230).
//! Test content only: the terrain IDs and codes are neutral.

use std::collections::BTreeMap;

use mysteries_core::state::{City, GameState, SeatController, Unit};
use mysteries_core::tx::transact;
use mysteries_core::Command;
use mysteries_map::LayerKey;
use mysteries_rules::{
    Action, ContentId, Effect, EffectIndex, Holder, HookId, RaiseError, Rules, Scope, SourceRank,
};
use mysteries_rules_core::enchant_effects::{raise_terrain, TerrainHookError};
use mysteries_std::ids::{CityId, SeatId, WizardId};

const WIZARD: WizardId = WizardId(1);
const HILLS_ID: ContentId = ContentId(6);
const HILLS_CODE: u8 = 3;

fn game() -> GameState {
    let mut s = GameState::new(7, 10, 10);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .expect("a seat");
    s.apply(&Command::CreateWizard { seat: SeatId(0) })
        .expect("a wizard");
    s
}

fn hook() -> (Rules, HookId) {
    let mut rules = Rules::new();
    let hook = rules.define_hook("tile.change").expect("the hook defines");
    (rules, hook)
}

/// An index where `holder` runs one trigger on `hook` with `changeTerrain` to `HILLS_ID`.
fn index_with(hook: HookId, holder: Holder, content: ContentId) -> EffectIndex {
    let mut index = EffectIndex::new();
    index
        .insert(
            holder,
            1,
            SourceRank(0),
            Effect::Trigger {
                key: content,
                on: hook,
                scope: Scope::Self_,
                priority: 0,
                when: None,
                actions: vec![Action::ChangeTerrain(HILLS_ID)],
            },
        )
        .expect("the slot is free");
    index
}

fn terrain() -> BTreeMap<ContentId, u8> {
    BTreeMap::from([(HILLS_ID, HILLS_CODE)])
}

fn terrain_at(s: &GameState, x: u16, y: u16) -> u32 {
    let tile = mysteries_map::TileRef { plane: 0, x, y };
    let index = s.map.index(tile).expect("the tile is on the map");
    s.map.get(LayerKey::Terrain, index).expect("terrain is set")
}

#[test]
fn a_unit_holder_changes_the_terrain_of_its_own_tile() {
    let mut s = game();
    let (unit, _) = transact(&mut s, |tx| {
        Ok(tx.create_unit(Unit {
            x: 2,
            y: 4,
            c: Default::default(),
            owner: Some(WIZARD),
            moves_left: 0,
        }))
    })
    .unwrap();
    let holder = Holder::Unit {
        id: unit,
        owner: WIZARD,
    };
    let (rules, hook) = hook();
    let index = index_with(hook, holder, ContentId(10));
    let before = terrain_at(&s, 2, 4);

    transact(&mut s, |tx| {
        raise_terrain(tx, &index, hook, holder, &terrain())
            .map_err(|_| mysteries_core::Reject::OutOfBounds)
    })
    .unwrap();

    assert_ne!(before, u32::from(HILLS_CODE));
    assert_eq!(terrain_at(&s, 2, 4), u32::from(HILLS_CODE));
    assert_eq!(terrain_at(&s, 2, 5), before, "the neighbour is untouched");
    let _ = rules;
}

#[test]
fn a_city_holder_changes_the_terrain_under_the_city() {
    let mut s = game();
    let city: CityId = transact(&mut s, |tx| {
        Ok(CityId(tx.create_city(City {
            x: 5,
            y: 6,
            c: Default::default(),
        })))
    })
    .unwrap()
    .0;
    let holder = Holder::City {
        id: city,
        owner: WIZARD,
    };
    let (_rules, hook) = hook();
    let index = index_with(hook, holder, ContentId(11));

    transact(&mut s, |tx| {
        raise_terrain(tx, &index, hook, holder, &terrain())
            .map_err(|_| mysteries_core::Reject::OutOfBounds)
    })
    .unwrap();

    assert_eq!(terrain_at(&s, 5, 6), u32::from(HILLS_CODE));
}

#[test]
fn a_wizard_holder_names_no_tile_so_the_command_is_refused_and_nothing_changes() {
    let mut s = game();
    let holder = Holder::Wizard(WIZARD);
    let (_rules, hook) = hook();
    let index = index_with(hook, holder, ContentId(12));
    let before = terrain_at(&s, 0, 0);

    let mut refusal = None;
    let result = transact(&mut s, |tx| {
        if let Err(e) = raise_terrain(tx, &index, hook, holder, &terrain()) {
            refusal = Some(e);
            return Err(mysteries_core::Reject::OutOfBounds);
        }
        Ok(())
    });

    assert!(result.is_err(), "the refused write rolls the command back");
    assert_eq!(
        refusal,
        Some(RaiseError::Sink(TerrainHookError::NoTile)),
        "a wizard names no tile"
    );
    assert_eq!(terrain_at(&s, 0, 0), before);
}

#[test]
fn a_terrain_id_missing_from_the_table_is_refused() {
    let mut s = game();
    let holder = Holder::World;
    let (_rules, hook) = hook();
    let index = index_with(hook, holder, ContentId(13));

    let mut refusal = None;
    let _ = transact(&mut s, |tx| {
        if let Err(e) = raise_terrain(tx, &index, hook, holder, &BTreeMap::new()) {
            refusal = Some(e);
            return Err(mysteries_core::Reject::OutOfBounds);
        }
        Ok(())
    });

    assert_eq!(
        refusal,
        Some(RaiseError::Sink(TerrainHookError::UnknownTerrain(HILLS_ID)))
    );
}
