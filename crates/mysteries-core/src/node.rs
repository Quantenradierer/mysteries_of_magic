//! Magic nodes (T-062; WLD-12 to WLD-15, WLD-11 aura; design to design).
//!
//! A node is a `Site` whose kind component names the node kind (`Ruleset::nodes`). Its power is
//! the whole number in `power_key`, fixed at generation. A spirit with the Meld grant
//! that stands on a cleared node melds with it: the node gains an owner and the spirit is used
//! up (`Command::Meld`). Each turn start, the power of every owned node is added to its owner's
//! stock, and a warped node drains instead (`turn_start`).

use alloc::collections::BTreeMap;
use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{SeatId, SiteId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::handler::{wizard_of, CommandHandler};
use crate::portal::CLEARED;
use crate::state::{GameState, Site, Wizard, OWNER};
use crate::tx::Tx;
use crate::units::{check_units, stamp_wizard, tile_of};
use crate::{Command, EventKind, Reject, Visibility};

/// The unit record that melded the node: the spirit whose meld holds it. Read when a
/// rival melds, to see whether the holder is a guardian.
pub const MELDER: &str = "core:site/melder";

/// Present on a warped node (WLD-13, WLD-15). Nothing sets it yet; the curse that does comes with
/// the spell rules.
pub const WARP: &str = "core:site/warp";

/// The random stream of a meld contest against a guardian, keyed by the spirit's ID.
pub const MELD_STREAM: &str = "meld";

/// The node a unit stands on: the site on its tile whose kind is the node kind, if any.
pub fn node_at(s: &GameState, tile: TileRef) -> Option<SiteId> {
    let rules = &s.ruleset().nodes;
    s.sites
        .iter()
        .find(|(_, site)| {
            site_tile(site) == tile
                && matches!(site.c.get(&rules.kind_key), Some(Value::Text(k)) if *k == rules.kind)
        })
        .map(|(id, _)| *id)
}

fn site_tile(site: &Site) -> TileRef {
    TileRef {
        plane: site.plane,
        x: site.x,
        y: site.y,
    }
}

/// The owner of a site, from its owner component.
fn owner_of(site: &Site) -> Option<WizardId> {
    match site.c.get(OWNER) {
        Some(Value::Int(w)) => u32::try_from(*w).ok().map(WizardId),
        _ => None,
    }
}

/// Breaks the meld on any node at `tile` owned by a wizard other than `entrant` (or any owner
/// when `entrant` is `None`). Clears both `OWNER` and `MELDER` on the `Site`.
pub fn break_meld_at(tx: &mut Tx, tile: TileRef, entrant: Option<WizardId>) {
    let Some(site_id) = node_at(tx.state(), tile) else {
        return;
    };
    let should_break = tx
        .state()
        .sites
        .get(&site_id)
        .and_then(owner_of)
        .is_some_and(|owner| Some(owner) != entrant);
    if should_break {
        tx.update::<Site, _>(&site_id, |site| {
            site.c.remove(OWNER);
            site.c.remove(MELDER);
        });
    }
}

/// What a meld does, checked against the state it reads.
struct Plan {
    wizard: WizardId,
    site: SiteId,
    /// The melding unit's record.
    record: alloc::string::String,
    /// Whether the node's holder is a guardian, so a rival meld is a contest (WLD-13).
    contest: bool,
}

/// Whether a node is warped (WLD-15): the `WARP` component, or a live Warp Node enchantment (a
/// `node:warp` rule, T-812a) on it. Dispelling the enchantment lifts the warp.
pub fn is_warped(s: &GameState, id: SiteId, node: &crate::state::Site) -> bool {
    node.c.contains_key(WARP)
        || crate::enchant::sum_on(s, crate::state::TargetRef::Site(id), "node:warp") != 0
}

fn plan(s: &GameState, seat: SeatId, unit: u32) -> Result<Plan, Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    check_units(s, wizard, &[unit])?;
    let rules = &s.ruleset().nodes;
    let row = s
        .units
        .get(&UnitId(unit))
        .ok_or(Reject::UnknownUnit(unit))?;
    let record = match row.c.get(s.ruleset().unit_type_key.as_str()) {
        Some(Value::Text(record)) if rules.melders.contains(record.as_str()) => record.clone(),
        _ => return Err(Reject::Incapable(unit)),
    };
    let site = node_at(s, tile_of(row)).ok_or(Reject::NoNode(unit))?;
    let node = s.sites.get(&site).ok_or(Reject::NoNode(unit))?;
    if !node.c.contains_key(CLEARED) {
        return Err(Reject::NodeGuarded(unit));
    }
    if is_warped(s, site, node) {
        return Err(Reject::NodeWarped(unit));
    }
    let owner = owner_of(node);
    if owner == Some(wizard) {
        return Err(Reject::OwnNode(unit));
    }
    let contest = match node.c.get(MELDER) {
        Some(Value::Text(holder)) => rules.guardians.contains(holder.as_str()),
        _ => false,
    };
    Ok(Plan {
        wizard,
        site,
        record,
        contest: contest && owner.is_some(),
    })
}

pub(crate) struct MeldCmd;

impl CommandHandler for MeldCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Meld { unit } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan(s, seat, *unit).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Meld { unit } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let plan = plan(tx.state(), seat, *unit)?;
        // A contest against a guardian (WLD-13): the spirit wins on a 1 in `guardian_sides`,
        // otherwise it dies and the node stays as it was.
        let sides = tx.state().ruleset().nodes.guardian_sides.max(1);
        let won = !plan.contest || tx.draw_die(MELD_STREAM, u64::from(*unit), sides) == 1;
        crate::encounter::close_for_units(tx, &[UnitId(*unit)]);
        crate::transport::lose(tx, UnitId(*unit));
        if won {
            tx.update::<Site, _>(&plan.site, |site| {
                site.c
                    .insert(OWNER.into(), Value::Int(i64::from(plan.wizard.0)));
                site.c
                    .insert(MELDER.into(), Value::Text(plan.record.clone()));
            })
            .ok_or(Reject::NoNode(*unit))?;
        }
        stamp_wizard(tx, plan.wizard)?;
        Ok(alloc::vec![(
            EventKind::NodeMelded {
                site: plan.site.0,
                wizard: plan.wizard.0,
                won,
            },
            Visibility::Owner(plan.wizard),
        )])
    }
}

/// Not used by the core rules since design: node power is a `WIZARD_POWER` term.
///
/// Turn start for nodes (T-062, design): each owned node adds its power to its owner's stock,
/// and a warped node drains `warp_drain` instead. A node melded this turn counts from the next
/// turn start. Empty node rules mean the world has no nodes and nothing happens.
pub fn turn_start(tx: &mut Tx) -> Result<(), Reject> {
    let gains = {
        let s = tx.state();
        let rules = &s.ruleset().nodes;
        let mut gains: BTreeMap<u32, i64> = BTreeMap::new();
        if rules.kind.is_empty() {
            return Ok(());
        }
        for (site_id, site) in s.sites.iter() {
            if !matches!(site.c.get(&rules.kind_key), Some(Value::Text(k)) if *k == rules.kind) {
                continue;
            }
            let Some(owner) = owner_of(site) else {
                continue;
            };
            let gain = if is_warped(s, *site_id, site) {
                -rules.warp_drain
            } else {
                match site.c.get(&rules.power_key) {
                    Some(Value::Int(p)) => *p,
                    _ => 0,
                }
            };
            let entry = gains.entry(owner.0).or_insert(0);
            *entry = entry.checked_add(gain).ok_or(Reject::Overflow)?;
        }
        gains
    };
    for (wizard, gain) in gains {
        if gain == 0 {
            continue;
        }
        let id = WizardId(wizard);
        let stock = tx
            .state()
            .wizards
            .get(&id)
            .map(|w: &Wizard| w.power)
            .ok_or(Reject::NoWizard(wizard))?;
        let total = stock.checked_add(gain).ok_or(Reject::Overflow)?;
        tx.update::<Wizard, _>(&id, |w| w.power = total);
    }
    Ok(())
}

/// The tiles a node's aura covers (WLD-11, WLD-14): the `power` squares nearest the node on its
/// plane, the node's own square first, then rings outward. East–west wraps. Ties in a ring go
/// in row order, so the set is the same on every run. A node with no power covers nothing.
/// Realm modifiers (the stat bonus) are not applied here; combat reads this set.
pub fn aura_tiles(s: &GameState, site: &Site) -> Vec<TileRef> {
    let rules = &s.ruleset().nodes;
    let power = match site.c.get(&rules.power_key) {
        Some(Value::Int(p)) if *p > 0 => usize::try_from(*p).unwrap_or(0),
        _ => return Vec::new(),
    };
    let Some(plane) = s.map.planes.get(usize::from(site.plane)) else {
        return Vec::new();
    };
    let (w, h) = (i32::from(plane.width), i32::from(plane.height));
    let (cx, cy) = (i32::from(site.x), i32::from(site.y));
    let mut out: Vec<TileRef> = Vec::new();
    'rings: for r in 0..=w.max(h) {
        for dy in -r..=r {
            for dx in -r..=r {
                if dx.abs().max(dy.abs()) != r {
                    continue;
                }
                let y = cy + dy;
                if y < 0 || y >= h {
                    continue;
                }
                let tile = TileRef {
                    plane: site.plane,
                    x: (cx + dx).rem_euclid(w) as u16,
                    y: y as u16,
                };
                if !out.contains(&tile) {
                    out.push(tile);
                }
                if out.len() >= power {
                    break 'rings;
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::Components;

    #[test]
    fn aura_covers_power_squares_from_the_node_outward() {
        let mut s = GameState::new(1, 20, 20);
        let mut c = Components::new();
        c.insert("p".into(), Value::Int(5));
        s.ruleset_mut().nodes.power_key = "p".into();
        let site = Site {
            x: 10,
            y: 10,
            plane: 0,
            portal_to: None,
            c,
        };
        let aura = aura_tiles(&s, &site);
        assert_eq!(aura.len(), 5);
        assert_eq!(
            aura[0],
            TileRef {
                plane: 0,
                x: 10,
                y: 10
            }
        );
        assert!(aura[1..]
            .iter()
            .all(|t| { t.x.abs_diff(10) <= 1 && t.y.abs_diff(10) <= 1 }));
    }
}
