//! Encounter sites on the map (T-063a; WLD-16 to WLD-18, WLD-33 to WLD-37; design to
//! design). The pure mechanics are in `encounter`; this module places the guardians and their
//! treasure record when the map is made, and clears a site when its guardians fall. Every number
//! comes from the caller's `GuardianTables`, which the content loader reads from `site` and `unit`
//! records. Nothing is placed for a site kind with no guardian spec.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::portal::CLEARED;
use mysteries_core::state::{Components, GameState, Site, Unit, WizardWriter};
use mysteries_core::units::PLANE;
use mysteries_core::{EventKind, Reject, Tx, Visibility};
use mysteries_map::TileRef;
use mysteries_std::ids::{SiteId, WizardId};
use mysteries_std::value::Value;

use crate::encounter::{self, Creature, Draw, Formula, Reward};
use crate::heroes::{prisoner_joins, HeroDef};
use crate::mapgen::{GenError, MAPGEN_STREAM};
use crate::setup::UNIT_TYPE;
use crate::site_mapgen::MAPGEN_KEY;
use crate::world_mapgen::plane_of;

/// The raw guardian budget of a site, after the difficulty factor (WLD-33). A component of the
/// site row.
pub const BUDGET_KEY: &str = "core:component/guard-budget";
/// The realm the guardians were drawn from, as a realm ID (WLD-34).
pub const REALM_KEY: &str = "core:component/guard-realm";
/// The treasure record: the rewards drawn when the site was made, as a list of maps (WLD-37).
/// Gold and mana are paid on clearing; the rest waits for the rules that fill it (T-076, T-078,
/// T-081).
pub const TREASURE_KEY: &str = "core:component/treasure";

/// One site kind's guardian spec, read from its `site` record.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct GuardianSpec {
    /// The site kind's ID (`SiteKind::id`).
    pub kind: String,
    /// The budget roll: `base + step × 1dSides` before the difficulty factor.
    pub budget: Formula,
    /// The budget roll on Lunarius, when it differs (WLD-33). `None`: `budget` on every plane.
    pub lunarius_budget: Option<Formula>,
    /// The realm draw, with its weights.
    pub realms: Vec<(String, u32)>,
    /// The d15 treasure table, with its weights.
    pub treasure: Vec<(Draw, u32)>,
    /// The rarity of the spell a site always gives first (towers, WLD-37), if any.
    pub first_spell: Option<u32>,
    /// Sides of the die that draws the first spell's rarity when `first_spell` is `None` (towers
    /// 1d4, WLD-37). `None`: no die.
    pub first_spell_die: Option<u32>,
    /// The realm of a book reward: a realm ID, [`UNIFORM_BOOK_REALM`], or `None` for
    /// the realm the guardians were drawn from.
    pub book_realm: Option<String>,
}

/// A `book_realm` value that draws the book's realm uniformly among the colour realms (caves).
pub const UNIFORM_BOOK_REALM: &str = "uniform";
/// The realm a site's book reward is of, when it is not the guardian realm.
pub const BOOK_REALM_KEY: &str = "core:component/book-realm";
/// The lair type a lair was drawn as, as a type ID. Absent on other sites.
pub const LAIR_TYPE_KEY: &str = "core:component/lair-type";

/// One lair type, as the caller read it from a `site` record: its guardian realm draw
/// and its book realm. A lair's guardians and book come from its drawn type, not the kind.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct LairTypeSpec {
    pub id: String,
    pub realms: Vec<(String, u32)>,
    pub book_realm: Option<String>,
}

/// The lair types whose guardians core always draws from Nature (WLD-34, option
/// `core.lair-guardians-nature`).
pub const NATURE_LAIRS: [&str; 4] = [
    "core:lair/mysterious-cave",
    "core:lair/dungeon",
    "core:lair/abandoned-keep",
    "core:lair/monster-lair",
];

/// The realm draw the intended rules give a [`NATURE_LAIRS`] type: Death, Chaos or Nature, equal
/// weights (WLD-34; provisional, the spec names the realms but not the weights).
pub fn intended_lair_realms() -> Vec<(String, u32)> {
    [
        "core:realm/death",
        "core:realm/chaos",
        "core:realm/nature",
    ]
    .into_iter()
    .map(|r| (String::from(r), 1))
    .collect()
}

/// The guardian realm draw of a site: `listed` (the kind's or the lair type's own), except for a
/// [`NATURE_LAIRS`] type, where it is the intended Death, Chaos or Nature (WLD-34).
pub fn guardian_realms(
    _s: &GameState,
    lair: Option<&LairTypeSpec>,
    listed: &[(String, u32)],
) -> Vec<(String, u32)> {
    let nature = lair.is_some_and(|t| NATURE_LAIRS.contains(&t.id.as_str()));
    if nature {
        intended_lair_realms()
    } else {
        listed.to_vec()
    }
}

/// What guardian placement reads: the difficulty, the creature list from the unit records, and
/// the specs of the site kinds that hold guardians.
#[derive(Clone, Debug, PartialEq, Eq, Default, serde::Serialize, serde::Deserialize)]
pub struct GuardianTables {
    /// The difficulty's index, 0 (Intro) to 4 (Impossible) (WLD-33).
    pub difficulty: u32,
    /// Every unit record with a realm and a cost; guardians are drawn from these.
    pub creatures: Vec<Creature>,
    pub kinds: Vec<GuardianSpec>,
}

/// Places the guardians of one site end at `tile` and writes the site's budget, realm and
/// treasure record. `site` is the row that carries the record. The guardians
/// are owner-less units on `tile`. `lunarius` picks the treasure percent. Writes nothing
/// when the kind has no spec or no creature can be bought.
pub fn place(
    tx: &mut Tx,
    tables: &GuardianTables,
    kind: &str,
    lair: Option<&LairTypeSpec>,
    site: SiteId,
    tile: TileRef,
    lunarius: bool,
) -> Result<(), GenError> {
    place_with(tx, tables, kind, lair, None, site, tile, lunarius)
}

/// Places the guardians of a node at `tile` using the node's own realm and scaled budget
/// `base_power^2 * (4 + 1d11) * node_power_pct / 100 * (d + 1) / 4`.
#[allow(clippy::too_many_arguments)]
pub fn place_node(
    tx: &mut Tx,
    tables: &GuardianTables,
    kind: &str,
    realm: &str,
    base_power: u32,
    node_power_pct: u32,
    site: SiteId,
    tile: TileRef,
    lunarius: bool,
) -> Result<(), GenError> {
    place_with(
        tx,
        tables,
        kind,
        None,
        Some((realm, base_power, node_power_pct)),
        site,
        tile,
        lunarius,
    )
}

#[allow(clippy::too_many_arguments)]
fn place_with(
    tx: &mut Tx,
    tables: &GuardianTables,
    kind: &str,
    lair: Option<&LairTypeSpec>,
    node_spec: Option<(&str, u32, u32)>,
    site: SiteId,
    tile: TileRef,
    lunarius: bool,
) -> Result<(), GenError> {
    let Some(spec) = tables.kinds.iter().find(|k| k.kind == kind) else {
        return Ok(());
    };
    // A lair's type gives its realm draw and book realm.
    let (realms, book) = match lair {
        Some(t) => (&t.realms, t.book_realm.clone()),
        None => (&spec.realms, spec.book_realm.clone()),
    };
    let realms = guardian_realms(tx.state(), lair, realms);
    let realms = &realms;
    let (budget, realm, book, groups, rewards) = {
        let mut die = |sides: u32| tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, sides);
        let formula = match (&spec.lunarius_budget, lunarius) {
            (Some(m), true) => m,
            _ => &spec.budget,
        };
        let base_roll = formula.roll(&mut die);
        let (budget, realm) = if let Some((node_realm, base_power, node_power_pct)) = node_spec {
            let scaled = base_roll
                .saturating_mul(base_power)
                .saturating_mul(base_power)
                .saturating_mul(node_power_pct)
                / 100;
            (
                encounter::budget(scaled, tables.difficulty),
                String::from(node_realm),
            )
        } else {
            let budget = encounter::budget(base_roll, tables.difficulty);
            let Some(realm) = encounter::pick_weighted(realms, &mut die) else {
                return Ok(());
            };
            (budget, realm)
        };
        let pool: Vec<Creature> = tables
            .creatures
            .iter()
            .filter(|c| c.realm == realm)
            .cloned()
            .collect();
        let groups = encounter::guardian_groups(budget, &pool, &mut die);
        let split = groups.len().min(1);
        let main = encounter::group_cost(&groups[..split]);
        let second = encounter::group_cost(&groups[split..]);
        let pct = encounter::plane_treasure_pct(lunarius, &mut die);
        // A site the budget bought nothing for still holds the smallest treasure; the first
        // stack to enter it takes it (`take_unguarded`).
        let value = if groups.is_empty() {
            encounter::MIN_TREASURE
        } else {
            encounter::treasure_value(main, second, tables.difficulty, pct)
        };
        let first_spell = match (spec.first_spell, spec.first_spell_die) {
            (Some(r), _) => Some(r),
            (None, Some(sides)) => Some(die(sides)),
            (None, None) => None,
        };
        let rewards = encounter::draw_rewards(value, &spec.treasure, first_spell, &mut die);
        (budget, realm, book, groups, rewards)
    };
    for group in &groups {
        for _ in 0..group.count {
            let mut c = Components::new();
            c.insert(UNIT_TYPE.into(), Value::Text(group.creature.clone()));
            if tile.plane != 0 {
                c.insert(PLANE.into(), Value::Int(i64::from(tile.plane)));
            }
            tx.create_unit(Unit {
                x: tile.x,
                y: tile.y,
                c,
                owner: None,
                moves_left: 0,
            });
        }
    }
    let budget = i64::try_from(budget).unwrap_or(i64::MAX);
    tx.update::<Site, _>(&site, |row| {
        row.c.insert(BUDGET_KEY.into(), Value::Int(budget));
        row.c.insert(REALM_KEY.into(), Value::Text(realm));
        if let Some(book) = &book {
            row.c
                .insert(BOOK_REALM_KEY.into(), Value::Text(book.clone()));
        }
        row.c.insert(TREASURE_KEY.into(), encode(&rewards));
    });
    Ok(())
}

/// Pays out every site without guardians on which a wizard's stack now stands (WLD-36). The
/// core runs this after each command (`SITE_ENTRY_RULE`).
pub fn take_unguarded(tx: &mut Tx) -> Result<(), Reject> {
    let s = tx.state();
    let mut occupied_wizards: alloc::collections::BTreeMap<TileRef, WizardId> =
        alloc::collections::BTreeMap::new();
    let mut guardian_tiles: alloc::collections::BTreeSet<TileRef> =
        alloc::collections::BTreeSet::new();
    for (_, u) in s.units.iter() {
        let tile = TileRef {
            plane: plane_of(&u.c),
            x: u.x,
            y: u.y,
        };
        match u.owner {
            Some(w) => {
                occupied_wizards.entry(tile).or_insert(w);
            }
            None => {
                guardian_tiles.insert(tile);
            }
        }
    }
    if occupied_wizards.is_empty() {
        return Ok(());
    }
    let mut found: Vec<(TileRef, WizardId)> = Vec::new();
    for (_, site) in s.sites.iter() {
        if site.c.contains_key(CLEARED) {
            continue;
        }
        let tile = TileRef {
            plane: site.plane,
            x: site.x,
            y: site.y,
        };
        let Some(&wizard) = occupied_wizards.get(&tile) else {
            continue;
        };
        if guardian_tiles.contains(&tile) {
            continue;
        }
        // A tower keeps its treasure on one of its two ends.
        let holds_treasure = site.c.contains_key(TREASURE_KEY)
            || s.sites.iter().any(|(_, other)| {
                site.portal_to
                    == Some(TileRef {
                        plane: other.plane,
                        x: other.x,
                        y: other.y,
                    })
                    && other.c.contains_key(TREASURE_KEY)
            });
        if !holds_treasure {
            continue;
        }
        if !found.contains(&(tile, wizard)) {
            found.push((tile, wizard));
        }
    }
    for (tile, wizard) in found {
        clear(tx, tile, wizard)?;
        let (mut gold, mut mana, mut items) = (0u64, 0u64, 0u64);
        for reward in cleared_rewards(tx.state(), tile) {
            match reward {
                Reward::Gold(x) => gold = gold.saturating_add(x),
                Reward::Mana(x) => mana = mana.saturating_add(x),
                Reward::Item(_) => items += 1,
                _ => {}
            }
        }
        let cap = |n: u64| u32::try_from(n).unwrap_or(u32::MAX);
        tx.emit(
            EventKind::SiteLooted {
                wizard: wizard.0,
                gold: cap(gold),
                mana: cap(mana),
                items: cap(items),
            },
            Visibility::Owner(wizard),
        );
    }
    Ok(())
}

/// The RNG stream a freed prisoner's hero record is drawn from, keyed by the wizard (T-076b).
pub const PRISONER_STREAM: &str = "prisonerHero";

/// Clears the encounter sites at `tile` for `wizard` once their guardians have fallen.
/// Each such site gets `core:site/cleared`, and the gold and mana of its record are
/// paid to the wizard. Each prisoner in the record frees a hero (HER-06, WLD-38) that
/// joins the victorious stack on the tile when the stack and hero limits, read from the ruleset,
/// allow it. Each item reward gives the wizard an item (`give_item`). The record stays on the site.
pub fn clear(tx: &mut Tx, tile: TileRef, wizard: WizardId) -> Result<(), Reject> {
    let mut portal_targets: Vec<TileRef> = Vec::new();
    let mut portal_sites: Vec<SiteId> = Vec::new();
    for (id, s) in tx.state().sites.iter() {
        if (s.x, s.y, s.plane) == (tile.x, tile.y, tile.plane) {
            if let Some(other) = s.portal_to {
                portal_sites.push(*id);
                if !portal_targets.contains(&other) {
                    portal_targets.push(other);
                }
            }
        }
    }
    for (id, s) in tx.state().sites.iter() {
        if portal_targets.contains(&TileRef {
            plane: s.plane,
            x: s.x,
            y: s.y,
        }) && s.portal_to == Some(tile)
            && !portal_sites.contains(id)
        {
            portal_sites.push(*id);
        }
    }
    let sites: Vec<(SiteId, (u64, u64), usize)> = tx
        .state()
        .sites
        .iter()
        .filter(|(id, s)| {
            ((s.x, s.y, s.plane) == (tile.x, tile.y, tile.plane) || portal_sites.contains(id))
                && !s.c.contains_key(CLEARED)
        })
        .filter_map(|(id, s)| {
            s.c.get(TREASURE_KEY).map(|v| {
                let rewards = decode(v);
                let prisoners = rewards
                    .iter()
                    .filter(|r| matches!(r, Reward::Prisoner))
                    .count();
                (*id, encounter::paid(&rewards), prisoners)
            })
        })
        .collect();
    for id in &portal_sites {
        tx.update::<Site, _>(id, |row| {
            row.c.insert(CLEARED.into(), Value::Bool(true));
        });
    }
    if sites.is_empty() {
        return Ok(());
    }
    let (gold, mana) = sites
        .iter()
        .fold((0u64, 0u64), |(g, m), (_, (dg, dm), _)| (g + dg, m + dm));
    let prisoners: usize = sites.iter().map(|(_, _, n)| *n).sum();
    let item_worths: Vec<u64> = sites
        .iter()
        .filter_map(|(id, _, _)| tx.state().sites.get(id)?.c.get(TREASURE_KEY).map(decode))
        .flatten()
        .filter_map(|r| match r {
            Reward::Item(worth) => Some(worth),
            _ => None,
        })
        .collect();
    for (id, _, _) in &sites {
        tx.update::<Site, _>(id, |row| {
            row.c.insert(CLEARED.into(), Value::Bool(true));
        });
    }
    let (have_gold, have_mana) = {
        let w = tx
            .state()
            .wizards
            .get(&wizard)
            .ok_or(Reject::UnknownWizard(wizard.0))?;
        (w.gold, w.mana)
    };
    let mut writer = WizardWriter::new(tx, wizard);
    writer.set_gold(have_gold.saturating_add(i64::try_from(gold).unwrap_or(i64::MAX)));
    writer.set_mana(have_mana.saturating_add(i64::try_from(mana).unwrap_or(i64::MAX)));
    for (id, _, _) in &sites {
        give_books(tx, *id, wizard)?;
    }
    // A WizardTrait reward is paid by its rule, when the rule is installed.
    if tx
        .state()
        .phase_rules()
        .get(crate::research::SITE_WIZARD_TRAIT_RULE)
        .is_some()
    {
        let wizard_trait_sites: Vec<SiteId> = sites
            .iter()
            .filter(|(id, _, _)| {
                tx.state()
                    .sites
                    .get(id)
                    .and_then(|s| s.c.get(TREASURE_KEY))
                    .is_some_and(|v| {
                        decode(v)
                            .iter()
                            .any(|r| matches!(r, Reward::WizardTrait(_)))
                    })
            })
            .map(|(id, _, _)| *id)
            .collect();
        for id in wizard_trait_sites {
            tx.update::<Site, _>(&id, |row| {
                row.c.insert(
                    crate::research::WIZARD_TRAIT_CLAIM_KEY.into(),
                    Value::Int(i64::from(wizard.0)),
                );
            });
        }
    }
    for (id, _, _) in &sites {
        tx.update::<Site, _>(id, |row| {
            row.c.insert(
                crate::research::SPELL_CLAIM_KEY.into(),
                Value::Int(i64::from(wizard.0)),
            );
        });
    }
    if let Some(rule) = tx
        .state()
        .phase_rules()
        .get(crate::research::SITE_SPELL_RULE)
    {
        (*rule)(tx)?;
    }
    if let Some(rule) = tx
        .state()
        .phase_rules()
        .get(crate::research::SITE_WIZARD_TRAIT_RULE)
    {
        (*rule)(tx)?;
    }
    for _ in 0..prisoners {
        free_prisoner(tx, tile, wizard)?;
    }
    for worth in item_worths {
        give_item(tx, wizard, worth)?;
    }
    Ok(())
}

/// The RNG stream an item reward's premade item is drawn from, keyed by the wizard (T-078a).
pub const ITEM_REWARD_STREAM: &str = "itemReward";

/// The premade items an item reward of `worth` may give `wizard` (WLD-37, WLD-44): those whose
/// book requirements the wizard meets and whose value lies in `worth / 2 ..= worth`. Empty
/// without item rules.
pub fn prefab_picks(
    s: &GameState,
    wizard: WizardId,
    worth: u64,
) -> Result<Vec<mysteries_core::items::PrefabItem>, Reject> {
    Ok(allowed_prefabs(s, wizard)?
        .into_iter()
        .filter(|p| u64::from(p.value) <= worth && u64::from(p.value) >= worth / 2)
        .collect())
}

/// Every premade item whose book requirements `wizard` meets, with no cost cap (EVT-07, The Gift).
/// Empty without item rules.
pub fn allowed_prefabs(
    s: &GameState,
    wizard: WizardId,
) -> Result<Vec<mysteries_core::items::PrefabItem>, Reject> {
    let Some(rules) = s.ruleset().items.as_ref() else {
        return Ok(Vec::new());
    };
    let books = &s
        .wizards
        .get(&wizard)
        .ok_or(Reject::UnknownWizard(wizard.0))?
        .realm_books;
    Ok(rules
        .prefabs
        .iter()
        .filter(|p| {
            p.books
                .iter()
                .all(|(realm, n)| books.get(realm).copied().unwrap_or(0) >= *n)
        })
        .cloned()
        .collect())
}

/// Gives the wizard one item for an item reward of `worth` (WLD-37, ITM-04; standard `core rule`):
/// a premade item from `Ruleset::items.prefabs` whose value lies in `worth / 2 ..= worth` and
/// whose book requirements the wizard meets, drawn on `ITEM_REWARD_STREAM`. It arrives through
/// `items::grant`: in the vault, or a decision when the vault is full. No fitting item, or no
/// item rules, gives nothing and draws nothing.
fn give_item(tx: &mut Tx, wizard: WizardId, worth: u64) -> Result<(), Reject> {
    let picks = prefab_picks(tx.state(), wizard, worth)?;
    if picks.is_empty() {
        return Ok(());
    }
    let sides = u32::try_from(picks.len()).map_err(|_| Reject::Overflow)?;
    let index = tx.draw_die(ITEM_REWARD_STREAM, u64::from(wizard.0), sides) - 1;
    let pick = &picks[index as usize];
    mysteries_core::items::grant(
        tx,
        wizard,
        mysteries_core::items::NewItem {
            record: pick.record.clone(),
            powers: pick.powers.clone(),
            value: pick.value,
            paid: pick.value,
            name: pick.name.clone(),
            spell: pick.spell.clone(),
            charges: pick.charges,
            pregenerated: true,
            bonuses: pick.bonuses.clone(),
            ..Default::default()
        },
    )?;
    Ok(())
}

/// The hero fame formula (HER-09): a hero needs fame `(cost - 100) / 10`.
const PRISONER_FAME_COST_BASE: i64 = 100;
const PRISONER_FAME_COST_STEP: i64 = 10;

/// Frees one prisoner on `tile` for `wizard` (T-076b; standard). The hero
/// record is drawn from `ruleset.prisoner_heroes` on `PRISONER_STREAM`, keyed by the wizard. It
/// joins the stack if the ruleset's `max_stack` and `max_heroes` allow it, else the reward is
/// lost. The hero gets its record's fixed abilities and random picks, as a hire does (T-076c).
/// Nothing is drawn when the ruleset lists no prisoner heroes. Heroes that are dead, already owned
/// by any wizard, or whose fame/book requirements are unmet are excluded (T-818).
fn free_prisoner(tx: &mut Tx, tile: TileRef, wizard: WizardId) -> Result<(), Reject> {
    let (records, abilities, random, stack_limit, hero_limit) = {
        let r = tx.state().ruleset();
        (
            r.prisoner_heroes.clone(),
            r.unit_abilities.clone(),
            r.hero_random.clone(),
            usize::from(r.max_stack),
            usize::from(r.max_heroes),
        )
    };
    if records.is_empty() {
        return Ok(());
    }
    // Filter out ineligible heroes: dead, already owned, or fame/book requirements unmet (T-818).
    let eligible: Vec<String> = records
        .iter()
        .filter(|id| {
            // Check if hero is dead for this wizard.
            let dead_key = crate::offers::hero_dead_key(wizard, id);
            if tx.state().meta().accumulators.contains_key(&dead_key) {
                return false;
            }
            // Check if hero is already owned by any wizard.
            let owned = tx.state().units.iter().any(|(_, u)| {
                u.c.contains_key(crate::combat::HERO)
                    && matches!(u.c.get(crate::setup::UNIT_TYPE), Some(Value::Text(t)) if t == *id)
            });
            if owned {
                return false;
            }
            // Fame and book needs, as for a hire (HER-09): (cost - 100) / 10 at most the fame.
            let Some(row) = tx.state().wizards.get(&wizard) else {
                return false;
            };
            let Some(need) = tx.state().ruleset().hero_requirements.get(*id).cloned() else {
                return true;
            };
            let fame = row.fame + crate::offers::enchant_fame(tx.state(), wizard);
            need.cost.saturating_sub(PRISONER_FAME_COST_BASE) / PRISONER_FAME_COST_STEP <= fame
                && need
                    .books
                    .iter()
                    .all(|(realm, n)| row.realm_books.get(realm).copied().unwrap_or(0) >= *n)
        })
        .cloned()
        .collect();
    if eligible.is_empty() {
        return Ok(());
    }
    let sides = u32::try_from(eligible.len()).unwrap_or(u32::MAX);
    let index = tx.draw_die(PRISONER_STREAM, u64::from(wizard.0), sides) - 1;
    let id = eligible[index as usize].clone();
    let fixed = abilities.get(&id).cloned().unwrap_or_default();
    let draw = random.get(&id).cloned().unwrap_or_default();
    let def = HeroDef {
        id,
        fame: 0,
        fixed,
        random_table: draw.table,
        random_picks: draw.picks,
    };
    prisoner_joins(tx, &def, wizard, tile, stack_limit, hero_limit);
    Ok(())
}

/// The realm of Life books (WLD-37).
pub const LIFE_REALM: &str = "core:realm/life";
/// The realm of Death books (WLD-37).
pub const DEATH_REALM: &str = "core:realm/death";
/// The colour realms a book can be re-rolled into when the site's realm clashes with the wizard's
/// books, in ID order.
const BOOK_REALMS: [&str; 5] = [
    "core:realm/chaos",
    DEATH_REALM,
    LIFE_REALM,
    "core:realm/nature",
    "core:realm/sorcery",
];
/// The stream a clash re-roll draws from, keyed by the wizard.
pub const BOOK_STREAM: &str = "bookReward";

/// Gives the wizard the books of the site's treasure record (WLD-37, design): each book is of
/// the realm the site's guardians were drawn from. A Life book for a wizard with Death books, or
/// a Death book for one with Life books, is not given; the realm is re-rolled among the colour
/// realms that do not clash. The wizard's `realm_books` and total `books` are written together,
/// then the `core:spellPool` rule, if installed, grows the learnable pool.
fn give_books(tx: &mut Tx, site: SiteId, wizard: WizardId) -> Result<(), Reject> {
    let (count, realm) = {
        let Some(row) = tx.state().sites.get(&site) else {
            return Ok(());
        };
        let count: u32 = row
            .c
            .get(TREASURE_KEY)
            .map(decode)
            .unwrap_or_default()
            .iter()
            .map(|r| match r {
                Reward::Book(n) => *n,
                _ => 0,
            })
            .sum();
        let realm = match (row.c.get(BOOK_REALM_KEY), row.c.get(REALM_KEY)) {
            (Some(Value::Text(t)), _) | (None, Some(Value::Text(t))) => t.clone(),
            _ => return Ok(()),
        };
        (count, realm)
    };
    if count == 0 {
        return Ok(());
    }
    let mut books = tx
        .state()
        .wizards
        .get(&wizard)
        .ok_or(Reject::UnknownWizard(wizard.0))?
        .realm_books
        .clone();
    for _ in 0..count {
        let clash = |realm: &str, books: &BTreeMap<String, i64>| {
            let held = |r: &str| books.get(r).copied().unwrap_or(0) > 0;
            (realm == LIFE_REALM && held(DEATH_REALM)) || (realm == DEATH_REALM && held(LIFE_REALM))
        };
        let mut chosen = realm.clone();
        if chosen == UNIFORM_BOOK_REALM {
            let sides = u32::try_from(BOOK_REALMS.len()).map_err(|_| Reject::Overflow)?;
            let roll = tx.draw_die(BOOK_STREAM, u64::from(wizard.0), sides);
            chosen =
                String::from(BOOK_REALMS[usize::try_from(roll - 1).map_err(|_| Reject::Overflow)?]);
        }
        if clash(&chosen, &books) {
            let open: Vec<&str> = BOOK_REALMS
                .iter()
                .copied()
                .filter(|r| !clash(r, &books))
                .collect();
            let sides = u32::try_from(open.len()).map_err(|_| Reject::Overflow)?;
            let roll = tx.draw_die(BOOK_STREAM, u64::from(wizard.0), sides);
            chosen = String::from(open[usize::try_from(roll - 1).map_err(|_| Reject::Overflow)?]);
        }
        let n = books.entry(chosen).or_insert(0);
        *n = n.saturating_add(1);
    }
    let total: i64 = books.values().sum();
    let mut writer = WizardWriter::new(tx, wizard);
    writer.set_realm_books(books);
    writer.set_books(total);
    if let Some(rule) = tx
        .state()
        .phase_rules()
        .get(mysteries_core::handler::SPELL_POOL_RULE)
    {
        (*rule)(tx)?;
    }
    Ok(())
}

/// The rarities of the spell rewards in a site's treasure record.
pub fn spell_rarities(site: &Site) -> Vec<u32> {
    site.c
        .get(TREASURE_KEY)
        .map(decode)
        .unwrap_or_default()
        .iter()
        .filter_map(|r| match r {
            Reward::Spell(n) => Some(*n),
            _ => None,
        })
        .collect()
}

/// The pick count of the record's WizardTrait reward, or 1 when it has none.
pub fn wizard_trait_picks(v: &Value) -> u32 {
    decode(v)
        .iter()
        .find_map(|r| match r {
            Reward::WizardTrait(picks) => Some(*picks),
            _ => None,
        })
        .unwrap_or(1)
}

/// The rewards of a record as the stored list of maps. `Gold`, `Mana` and `Item` keep
/// their amount, a spell its rarity, a book its count, a wizard_trait its picks when above 1; a prisoner
/// carries no more.
fn encode(rewards: &[Reward]) -> Value {
    Value::List(
        rewards
            .iter()
            .map(|r| {
                let (kind, key, n) = match r {
                    Reward::Gold(n) => ("gold", "amount", *n),
                    Reward::Mana(n) => ("mana", "amount", *n),
                    Reward::Item(n) => ("item", "amount", *n),
                    Reward::Prisoner => ("prisoner", "", 0),
                    Reward::Spell(rarity) => ("spell", "rarity", u64::from(*rarity)),
                    Reward::Book(count) => ("book", "count", u64::from(*count)),
                    Reward::WizardTrait(picks) => ("wizardTrait", "picks", u64::from(*picks)),
                };
                let mut m = BTreeMap::new();
                m.insert(String::from("kind"), Value::Text(String::from(kind)));
                // A 1-pick wizard_trait keeps the record it always had: `picks` is written only above 1.
                if !key.is_empty() && !(kind == "wizardTrait" && n == 1) {
                    m.insert(
                        String::from(key),
                        Value::Int(i64::try_from(n).unwrap_or(i64::MAX)),
                    );
                }
                Value::Map(m)
            })
            .collect(),
    )
}

/// The rewards of the cleared encounter sites at `tile`, in site order (T-111a: the treasure
/// scroll). Empty when no site there is cleared. Reads only.
pub fn cleared_rewards(state: &mysteries_core::GameState, tile: TileRef) -> Vec<Reward> {
    let direct: Vec<Reward> = state
        .sites
        .iter()
        .filter(|(_, s)| (s.x, s.y, s.plane) == (tile.x, tile.y, tile.plane))
        .filter(|(_, s)| s.c.contains_key(CLEARED))
        .filter_map(|(_, s)| s.c.get(TREASURE_KEY).map(decode))
        .flatten()
        .collect();
    if !direct.is_empty() {
        return direct;
    }
    // A tower cleared from Lunarius has its treasure stored on the paired Solarius end.
    state
        .sites
        .iter()
        .filter(|(_, s)| (s.x, s.y, s.plane) == (tile.x, tile.y, tile.plane))
        .filter(|(_, s)| s.c.contains_key(CLEARED))
        .filter_map(|(_, s)| s.portal_to)
        .flat_map(|other| {
            state
                .sites
                .iter()
                .filter(move |(_, s)| {
                    (s.x, s.y, s.plane) == (other.x, other.y, other.plane)
                        && s.portal_to == Some(tile)
                        && s.c.contains_key(CLEARED)
                })
                .filter_map(|(_, s)| s.c.get(TREASURE_KEY).map(decode))
                .flatten()
        })
        .collect()
}

/// Reads a record written by `encode`. Entries it does not know are skipped.
fn decode(v: &Value) -> Vec<Reward> {
    let Value::List(items) = v else {
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| {
            let Value::Map(m) = item else {
                return None;
            };
            let amount = |key: &str| match m.get(key) {
                Some(Value::Int(n)) => u64::try_from(*n).ok(),
                _ => None,
            };
            let kind = match m.get("kind") {
                Some(Value::Text(t)) => t.as_str(),
                _ => return None,
            };
            Some(match kind {
                "gold" => Reward::Gold(amount("amount")?),
                "mana" => Reward::Mana(amount("amount")?),
                "item" => Reward::Item(amount("amount")?),
                "prisoner" => Reward::Prisoner,
                "spell" => Reward::Spell(u32::try_from(amount("rarity")?).ok()?),
                "book" => Reward::Book(u32::try_from(amount("count")?).ok()?),
                // Records without `picks` (all saves before T-280) are 1-pick wizard_traits.
                "wizardTrait" => {
                    Reward::WizardTrait(amount("picks").map_or(Some(1), |p| u32::try_from(p).ok())?)
                }
                _ => return None,
            })
        })
        .collect()
}
