//! Volcano ownership (T-204a, design; standard `core rule`).
//!
//! A volcano square carries its maker's wizard ID plus one in the owner field of the Flags layer
//! (`mysteries_map::flag::OWNER_SHIFT`). The volcano power term in `magic` counts the squares a wizard
//! owns. Raise Volcano makes a volcano for its caster; Corruption claims a volcano it spreads
//! over. Both write through `Tx`, keep the other flag bits, and add no state field.

use alloc::string::String;

use mysteries_core::state::GameState;
use mysteries_core::tx::Tx;
use mysteries_core::Reject;
use mysteries_map::{flag, LayerKey, TileRef};
use mysteries_std::ids::WizardId;

fn owner_bits(wizard: WizardId) -> Result<u32, Reject> {
    let field = wizard.0.checked_add(1).ok_or(Reject::Overflow)?;
    let bits = field << u32::from(flag::OWNER_SHIFT);
    if bits & !u32::from(flag::OWNER_MASK) != 0 {
        return Err(Reject::Overflow);
    }
    Ok(bits)
}

fn set_owner(tx: &mut Tx, tile: TileRef, wizard: WizardId) -> Result<(), Reject> {
    let bits = owner_bits(wizard)?;
    let index = tx
        .state()
        .map
        .index(tile)
        .map_err(|_| Reject::OutOfBounds)?;
    let flags = tx.state().map.get(LayerKey::Flags, index).unwrap_or(0);
    let kept = flags & !u32::from(flag::OWNER_MASK);
    tx.set_tile(tile, LayerKey::Flags, kept | bits)
}

/// The wizard that owns the volcano on `tile`: `None` for a square with no owner or no volcano.
pub fn volcano_owner(s: &GameState, tile: TileRef, volcano: u8) -> Option<WizardId> {
    let index = s.map.index(tile).ok()?;
    if s.map.get(LayerKey::Terrain, index)? != u32::from(volcano) {
        return None;
    }
    let field = s.map.get(LayerKey::Flags, index)? & u32::from(flag::OWNER_MASK);
    (field >> u32::from(flag::OWNER_SHIFT))
        .checked_sub(1)
        .map(WizardId)
}

/// Raise Volcano: the tile becomes a volcano (terrain code `volcano`) owned by `wizard`.
pub fn raise_volcano(
    tx: &mut Tx,
    wizard: WizardId,
    tile: TileRef,
    volcano: u8,
) -> Result<(), Reject> {
    owner_bits(wizard)?;
    tx.set_tile(tile, LayerKey::Terrain, u32::from(volcano))?;
    set_owner(tx, tile, wizard)
}

/// Corruption: when the corrupted square is a volcano, `wizard` takes it over (the owner field
/// changes). Any other square is left alone. Returns whether a volcano changed hands.
pub fn corrupt_volcano(
    tx: &mut Tx,
    wizard: WizardId,
    tile: TileRef,
    volcano: u8,
) -> Result<bool, Reject> {
    if volcano_owner_or_free(tx.state(), tile, volcano).is_none() {
        return Ok(false);
    }
    set_owner(tx, tile, wizard)?;
    Ok(true)
}

/// `Some(())` when the tile's terrain is the volcano code, whoever owns it.
fn volcano_owner_or_free(s: &GameState, tile: TileRef, volcano: u8) -> Option<()> {
    let index = s.map.index(tile).ok()?;
    (s.map.get(LayerKey::Terrain, index)? == u32::from(volcano)).then_some(())
}

pub(crate) fn parse_tile(option: &str) -> Result<TileRef, Reject> {
    let bad = || Reject::InvalidOption(String::from(option));
    let rest = option.strip_prefix("tile:").ok_or_else(bad)?;
    let mut parts = rest.split(',');
    let plane = parts.next().and_then(|p| p.parse::<u8>().ok());
    let x = parts.next().and_then(|p| p.parse::<u16>().ok());
    let y = parts.next().and_then(|p| p.parse::<u16>().ok());
    match (plane, x, y, parts.next()) {
        (Some(plane), Some(x), Some(y), None) => Ok(TileRef { plane, x, y }),
        _ => Err(bad()),
    }
}

/// Corruption on a square (WLD-10): the square produces nothing until purified, and a volcano on
/// it changes hands to `wizard`. The other flag bits stay.
pub fn corrupt_square(
    tx: &mut Tx,
    wizard: WizardId,
    tile: TileRef,
    volcano: u8,
) -> Result<(), Reject> {
    let index = tx
        .state()
        .map
        .index(tile)
        .map_err(|_| Reject::OutOfBounds)?;
    let flags = tx.state().map.get(LayerKey::Flags, index).unwrap_or(0);
    tx.set_tile(tile, LayerKey::Flags, flags | u32::from(flag::CORRUPTED))?;
    corrupt_volcano(tx, wizard, tile, volcano).map(|_| ())
}

/// Registers the effects of Raise Volcano (`raise`) and Corruption (`corrupt`) on `state`: the
/// answered `tile:<plane>,<x>,<y>` becomes the caster's volcano, or the square is corrupted and a
/// volcano on it changes hands. `volcano` is the volcano terrain's code from content.
pub fn install_casts(state: &mut GameState, raise: &str, corrupt: &str, volcano: u8) {
    install_casts_on_land(state, raise, corrupt, volcano, &[]);
}

fn tile_occupied_by_city_or_site(s: &GameState, tile: TileRef) -> bool {
    s.cities
        .iter()
        .any(|(id, _)| mysteries_core::cities::city_tile(s, id.0) == Some(tile))
        || s.sites
            .iter()
            .any(|(_, site)| site.plane == tile.plane && site.x == tile.x && site.y == tile.y)
}

/// As [`install_casts`], and a square whose terrain code is in `water` takes neither spell: the
/// answer is refused, so the seat can pick another square. `Raise Volcano` also refuses tiles
/// occupied by a city, outpost, node, lair, or other site.
pub fn install_casts_on_land(
    state: &mut GameState,
    raise: &str,
    corrupt: &str,
    volcano: u8,
    water: &[u8],
) {
    let water: alloc::vec::Vec<u8> = water.to_vec();
    let on_water = move |s: &GameState, tile: TileRef| -> bool {
        s.map
            .index(tile)
            .ok()
            .and_then(|i| s.map.get(LayerKey::Terrain, i))
            .is_some_and(|t| water.iter().any(|w| u32::from(*w) == t))
    };
    let raise_water = on_water.clone();
    let raise_water_check = on_water.clone();
    let corrupt_water_check = on_water.clone();
    let rules = state.phase_rules_mut();
    rules.register_spell_effect(raise, move |tx, wizard, option| match option {
        Some(option) => {
            let tile = parse_tile(option)?;
            if raise_water(tx.state(), tile) || tile_occupied_by_city_or_site(tx.state(), tile) {
                return Err(Reject::InvalidOption(String::from(option)));
            }
            raise_volcano(tx, wizard, tile, volcano)
        }
        None => Ok(()),
    });
    rules.register_spell_target_check(raise, move |s, _, option| {
        parse_tile(option).is_ok_and(|tile| {
            !raise_water_check(s, tile) && !tile_occupied_by_city_or_site(s, tile)
        })
    });
    rules.register_spell_effect(corrupt, move |tx, wizard, option| match option {
        Some(option) => {
            let tile = parse_tile(option)?;
            if on_water(tx.state(), tile) {
                return Err(Reject::InvalidOption(String::from(option)));
            }
            corrupt_square(tx, wizard, tile, volcano)
        }
        None => Ok(()),
    });
    rules.register_spell_target_check(corrupt, move |s, _, option| {
        parse_tile(option).is_ok_and(|tile| !corrupt_water_check(s, tile))
    });
}
