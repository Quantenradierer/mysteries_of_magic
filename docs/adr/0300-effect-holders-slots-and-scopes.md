# ADR-0300: Effect holders, slots and scope matching

Status: proposed (provisional, written by T-016)

## Context

Architecture §5 says providers keep a per-stat index updated from patches, and lists scopes (`self`, `owner`, `allUnits`, `world`, ...). It does not say what an effect is attached to, how a provider names its effects so a patch can replace one, or what each scope means when the subject is a unit or a wizard. `mom-rules` depends only on `mom-std`, so it cannot see core entities; it needs its own identifiers.

## Decision

1. **Holder.** An effect is attached to `Holder::World`, `Holder::Wizard(WizardId)` or `Holder::Unit { id, owner }`. A unit carries its owner so owner-relative scopes need no lookup. Cities, battles and sites get holders when their tickets need them.
2. **Slot.** Each effect sits in a caller-assigned `u32` slot, unique per holder. `insert` refuses a taken slot, `set` replaces, `remove` and `remove_holder` delete. Definition, component and enchantment providers each choose their own slot numbering. The core owns that numbering (T-019 and the state work).
3. **Providers are not types.** A definition, an item-like component, an enchantment, an owner's trait and a world effect are all registered with `insert` on the holder they belong to. The one `modifiers`/`has_tag` path reads them. This is the UNT-06 mechanic.
4. **Scope matching** for subject `S` and holder `H` (provisional):
   - `World`: any subject. `Self_`: `H == S`.
   - `Owner`: `S` is a unit and `H` is its owner wizard.
   - `OwnerUnits`: `S` is a unit and `H` is a unit with the same owner (includes the holder unit).
   - `AllUnits`: `S` is a unit. `AllWizards`: `S` is a wizard. `OtherWizards`: `S` is a wizard other than `H`.
   - `Target`, `OwnerCities`, `Side`, `EnemySide`, `Aura` need battle, city or map data. The index returns `ProviderError::UnsupportedScope` for them instead of silently never applying.
5. **Modifier.entity** is the holder's numeric ID (unit or wizard), `None` for the world, so the total order stays deterministic.
6. **Source rank** is passed at `insert` by the provider, not stored in the effect, so the same content can be mounted at different ranks.

## Consequences

- Index and evaluation are in `mom-rules`; no entity store is needed. Patches map to `insert`, `set`, `remove`, `remove_holder`.
- A scope's meaning is fixed here. If the owner prefers `OwnerUnits` to exclude the holder unit, change one line in `index.rs` (`reaches`).
- Adding city or battle holders means adding holder variants and matching arms; the refusal keeps unfinished scopes loud.
