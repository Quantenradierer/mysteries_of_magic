# Tickets

The work queue for builder agents. Each ticket is one file, `T-NNN-short-title.md`, sized for one agent session. This README explains the rules and holds the index; the ticket files hold the details. Tickets replace the old `docs/backlog.md`.

## Picking a ticket

Take the **lowest-numbered ticket with `Status: ready` whose dependencies are all `done`** and that is not already in flight. Numbers follow the roadmap (architecture §16), so this rule gives a sensible build order. The orchestrator agent picks tickets and tracks which are in flight in `.orchestrator/handover.md` (not committed); see CLAUDE.md, Workflow.

Read only what the ticket names: its architecture sections, its requirement IDs in `docs/spec/00-requirements.md` and its AT tests in `docs/spec/09-acceptance-tests.md`.

## Statuses

| Status | Meaning |
| --- | --- |
| `ready` | Can be built once its dependencies are `done`. A ticket waiting only on dependencies is still `ready`, not `blocked`. |
| `blocked (reason)` | Waiting on something outside the ticket graph: an owner decision (for example ADR-0004) or a later phase. Only the owner removes a block. |
| `waiting for owner` | Built as far as possible; needs the owner (a phase gate such as the play-test in T-047 or the version 1 gate T-127). |
| `done` | Merged to `main`. |

## Building and finishing

There are no pull requests and no reviews (CLAUDE.md, Workflow).

1. Create the local branch `t-NNN-short-name` from the current `main`. Commit freely on it; do not push it and do not touch `main`.
2. Build the ticket test-first. Tick each acceptance criterion in the ticket file as it passes.
3. When it is finished, set `Status: done` in the ticket file and in the index row below, on the same branch, and run `pnpm check` and `cargo deny check`.
4. The orchestrator merges the branch into `main` with the merge commit `T-NNN: title` and pushes. Merging makes `done` true; a branch that is never merged changes nothing on `main`.
5. Turn the ticket's `pending` entries in `crates/mom-scenarios/excluded.toml` into real scenarios (once T-027 exists).

## Dependencies

- `Depends on` lists tickets that must be `done` first. A few tickets depend on a higher-numbered one; they simply wait.
- Never start a ticket whose dependencies are not merged, even if the code looks independent.
- If you find a missing dependency, add it to the ticket file on your branch and mention it in your report to the orchestrator.

## Size and splitting

- One ticket = one agent session = one branch, roughly **≤ 400 changed lines** of hand-written code and tests (generated types, schemas, fixtures and lockfiles do not count).
- If a ticket turns out too big, stop at a coherent, green point. Finish the branch with what is done and split the rest:
  - narrow the original ticket's Scope and Acceptance criteria to what the branch delivers;
  - add follow-up tickets `T-NNNa`, `T-NNNb` (same epic, listed right after the original in the index) with the remaining scope;
  - point every ticket that depended on the original at the follow-up that delivers what it needs.
- New work found along the way that does not belong to an existing ticket gets a suffixed ID next to the ticket it relates to, or the next free number if it belongs to no phase; mention it in your report to the orchestrator.
- Anything the docs do not decide becomes a short proposed ADR in `docs/adr/` for the owner (CLAUDE.md, Workflow).

## Ticket format

```
# T-NNN: Title
Status: ready | blocked (reason) | in progress (branch …) | done
Epic: <epic name>
Depends on: T-xxx, T-yyy (or —)
Architecture: §n (section names)
Requirements: IDs or —
Tests: AT-xxx and/or new tests

## Goal
## Scope
## Out of scope
## Acceptance criteria
## Notes
```

Every ticket that touches the simulation ends with the golden-hash rule: hashes in `fixtures/golden-replay.json` stay the same, or are re-recorded on purpose on the same branch with the reason in the commit message. Every ticket needs CI green (`pnpm check`, `cargo deny check`).

## Content rule

Until [ADR-0004](../adr/0004-base-content.md) is accepted, use only neutral test content in `data/test-content` with generic IDs such as `test:unit/spearman`. Never copy names, values, screens or art from the spec's reference tabs. Where an AT test names original content, the ticket states the **mechanic form**: the same rule and numbers, exercised with test content. Tickets marked `(mechanic form)` follow this.

## Epics

| Epic | Tickets | Notes |
| --- | --- | --- |
| Phase 0: toolchain spike | T-001 – T-004 | T-001 is done; the rest completes the build-first item 1 of §16. |
| Core foundations | T-005 – T-028 | The "Build first" list of §16: state and patches, commands, seats vs wizards, RNG streams, map layers and fog, stats with explain, mods through the public loader, session host and pipeline as data, view filter, saves, scenario runner. |
| Vertical slice | T-029 – T-047 | The 21 tests of the §16 "Vertical slice gate", in mechanic form on test content. The gate closes with the owner's online play-test (T-047). |
| Multiplayer v1 | T-048 – T-053 | NFR-01: hotseat, online sequential and simultaneous turns with battle policies, reconnect and AI takeover, lobby. 14 wizards and large maps are in T-056, T-060, T-118. |
| Persistence | T-054 – T-055 | Save slots, autosave, browser storage, migrations. |
| World and setup | T-056 – T-064 | Setup options, wizard creation rules, map generator, nodes, sites, neutral player. |
| Economy and cities | T-065 – T-072 | Tax and unrest, upkeep, catchment, founding, build lists, buying and selling, power and research, conquest. |
| Units, heroes and items | T-073 – T-079 | Unit model and abilities, experience, transport, heroes, items, offers. |
| Magic | T-080 – T-087 | Spell model, research, casting cost and casting, enchantments, summoning, dispel, banishment and the ultimate spell. |
| Tactical and strategic combat | T-088 – T-094 | Battlefields, ranged, attack sequence, combat spells, battle end, strategic formula, combat AI. |
| Diplomacy and AI | T-095 – T-101 | Relations and treaties as rules; AI harness and planners. |
| Events and victory | T-102 – T-104 | Random events, victory, score, history. |
| User interface | T-105 – T-115 | Every screen as a mechanic, on placeholder art. |
| Performance | T-116 – T-118 | Benchmarks with budgets, large maps, parallel AI and the NFR-04 budget. |
| Mod tooling | T-119 – T-123 | `momod`, Rhai script mods, schema migrations, mods in setup, data editor. |
| Base content pack | T-124 – T-127 | **Blocked on ADR-0004.** Original content designed with the owner, and the version 1 gate that needs it. |
| Later planned (after v1) | T-128 – T-130 | LP items outside the v1 scope, one placeholder per group, blocked until the version 1 gate. |

**Not ticketed, blocked on ADR-0004.** The quirk registry rows that reproduce specific 1.31 bugs (BUG-01 – BUG-18, the `classic.*` rows in architecture §6, and the "1.31 bug" clauses inside other requirements) and the "Classic parity gate" (§16). The generic option and deviation registry they would use is built in T-009b, so they can be added later as data if the owner decides so.

## Index

| ID | Title | Epic | Depends on | Status |
| --- | --- | --- | --- | --- |
| [T-001](T-001-toolchain-spike.md) | Toolchain spike: native + WASM, Worker, MessagePack, golden hashes in 3 browsers | Phase 0: toolchain spike | — | done |
| [T-002](T-002-generated-ts-types.md) | Generated TS types (ts-rs) for boundary types + CI drift check | Phase 0: toolchain spike | T-001 | done |
| [T-003](T-003-rhai-hook-spike.md) | Rhai hook in the spike: integer-only engine, op limit, same hash native and WASM | Phase 0: toolchain spike | T-001 | done |
| [T-004](T-004-ci-determinism-matrix.md) | CI determinism matrix: WASM under Node, macOS aarch64 native, WASM size budget | Phase 0: toolchain spike | T-001 | done |
| [T-005](T-005-mom-std-fixed-point.md) | mom-std: Fx fixed-point, mul_div with named rounding, rationals, wrap helpers | Core foundations | T-001 | done |
| [T-005a](T-005a-mom-std-ids-tables-value.md) | mom-std: ID newtypes, ordered tables, Value; WASM test in CI | Core foundations | T-005 | done |
| [T-006](T-006-mom-core-state-tx-patches.md) | mom-core: entity tables, Tx with recorded patch ops, inverse, RNG streams in state | Core foundations | T-005a | done |
| [T-007](T-007-derive-tracked.md) | mom-derive: #[derive(Tracked)] generates recording setters | Core foundations | T-006 | done |
| [T-007a](T-007a-component-map-writes.md) | mom-core: component map on entity rows, set_component(key, Value) | Core foundations | T-007, T-005a | done |
| [T-008](T-008-commands-seats-rule-profile.md) | mom-core: commands, events, envelope, handler registry | Core foundations | T-002, T-006 | done |
| [T-008a](T-008a-seats-rule-profile.md) | mom-core: seats vs wizards, rule_profile, setup window, is_human grep check | Core foundations | T-008 | done |
| [T-009](T-009-decisions-debug-options.md) | mom-core: decisions with deadlines (prompts that pause a rule) | Core foundations | T-008, T-008a | done |
| [T-009a](T-009a-debug-commands.md) | mom-core: Debug command family behind the debug flag | Core foundations | T-009 | done |
| [T-009b](T-009b-option-registry-setoption.md) | mom-core: option registry and SetOption | Core foundations | T-009, T-013 | done |
| [T-010](T-010-map-layers-planes-wrap.md) | mom-map: N planes × W × H layers, wrap, indexing, size limits | Core foundations | T-006 | done |
| [T-010a](T-010a-map-mod-layers.md) | mom-map: mod layers with fixed-width elements, sized to the map | Core foundations | T-010 | done |
| [T-011](T-011-map-portals-fog-vision.md) | mom-map: per-seat explored and visible masks, remembered terrain, fog patches | Core foundations | T-010 | done |
| [T-011a](T-011a-map-vision-stamping.md) | mom-core: stamp_vision for one seat, written through Tx | Core foundations | T-011 | done |
| [T-011b](T-011b-map-portals.md) | mom-core: portal ends as site entities, portals_at | Core foundations | T-011 | done |
| [T-012](T-012-map-movement-pathfinding.md) | mom-map: movement profiles, cost layers in half points, A* with wrap | Core foundations | T-011, T-011b | done |
| [T-012a](T-012a-map-portal-edges-in-search.md) | mom-map: portal edges in A* and path_cost | Core foundations | T-012 | done |
| [T-012b](T-012b-map-cost-layers-as-state.md) | mom-core: cost layers as state (storage and Tx writes) | Core foundations | T-012, T-009b | done |
| [T-012c](T-012c-map-terrain-quirk-switch.md) | mom-core: terrain-change quirk switch and cost-layer refresh rules | Core foundations | T-012b, T-009b | done |
| [T-013](T-013-rules-stats-modifiers.md) | mom-rules: stat registry, modifier phases, total order, clamp, rounding | Core foundations | T-008 | done |
| [T-013a](T-013a-rules-modifier-groups.md) | mom-rules: modifier groups, sum and max aggregation | Core foundations | T-013 | done |
| [T-014](T-014-rules-expression-language.md) | mom-rules: expression language: grammar, types, load errors | Core foundations | T-013 | done |
| [T-014a](T-014a-rules-expression-evaluation.md) | mom-rules: expression evaluation | Core foundations | T-014 | done |
| [T-014b](T-014b-rules-expression-lists.md) | mom-rules: expression list values and membership | Core foundations | T-014a | done |
| [T-015](T-015-rules-explain-traces.md) | mom-rules: explain mode and Explanation boundary types | Core foundations | T-013 | done |
| [T-016](T-016-rules-providers-grants-aggregates.md) | mom-rules: effect providers, per-stat index, grants | Core foundations | T-014a, T-014b | done |
| [T-016a](T-016a-rules-aggregate-stats.md) | mom-rules: aggregate stats (sum over a scope, then phases) | Core foundations | T-016 | done |
| [T-017](T-017-rules-hooks-triggers-actions.md) | mom-rules: hooks, triggers, declarative actions | Core foundations | T-016, T-009 | done |
| [T-017a](T-017a-rules-restrictions-hook-decisions.md) | mom-rules: restrictions and hook-opened decisions | Core foundations | T-017, T-009 | done |
| [T-018](T-018-modhost-manifest-resolver-lock.md) | mom-modhost: manifests, load order, ruleset lock | Core foundations | T-005a | done |
| [T-018a](T-018a-modhost-loading-pipeline.md) | mom-modhost: loading pipeline skeleton (discovery, globs, JSON hand-off) | Core foundations | T-018 | done |
| [T-019](T-019-modhost-schemas-validation.md) | mom-modhost: content schemas, typed records, interning | Core foundations | T-018a, T-016 | done |
| [T-019a](T-019a-modhost-reference-checks-freeze.md) | mom-modhost: reference checks, building cycles, expressions, freeze into Rules | Core foundations | T-019, T-014b, T-016 | done |
| [T-020](T-020-modhost-patches-conflicts.md) | mom-modhost: merge and JSON Patch with key selectors | Core foundations | T-019 | done |
| [T-020a](T-020a-modhost-patch-files-conflicts.md) | mom-modhost: patch files and add | Core foundations | T-020, T-019 | done |
| [T-020c](T-020c-modhost-conflict-report.md) | mom-modhost: conflict report (who wrote which path, warnings and winner) | Core foundations | T-020a | done |
| [T-020b](T-020b-modhost-patch-delete-unreferenced.md) | mom-modhost: delete records only when unreferenced | Core foundations | T-020a, T-019a | done |
| [T-021](T-021-test-content-mod.md) | data/test-content: neutral test data mod through the public loader | Core foundations | T-019a | done |
| [T-022](T-022-session-host-sequential.md) | mom-session: game host, command log, controllers, sequential scheduler | Core foundations | T-008a, T-009 | done |
| [T-022a](T-022a-session-timeouts.md) | mom-session: decision timeouts and the Timeout input | Core foundations | T-022, T-009 | done |
| [T-022b](T-022b-session-ts-boundary-types.md) | mom-session: ts-rs export of session boundary types | Core foundations | T-022, T-002 | done |
| [T-023](T-023-turn-pipeline-data.md) | mom-session: turn pipeline as data, SysPhase commands, phase hooks | Core foundations | T-022, T-017 | done |
| [T-023a](T-023a-turn-pipeline-window-phases.md) | mom-session: window phases in the turn pipeline (AI turn) | Core foundations | T-023 | done |
| [T-023b](T-023b-turn-pipeline-content.md) | mom-modhost: turn pipeline as a content record | Core foundations | T-023, T-019 | done |
| [T-023c](T-023c-end-of-turn-logged-without-phases.md) | mom-session: log the end of turn when the pipeline has no phases | Core foundations | T-023 | done |
| [T-024](T-024-session-view-filter.md) | mom-session: seat view projection (state, visibility, redaction) | Core foundations | T-022, T-011, T-011a | done |
| [T-024a](T-024a-session-view-patches.md) | mom-session: filtered patches per seat view | Core foundations | T-024 | done |
| [T-024b](T-024b-session-event-filter.md) | mom-session: event filter per seat view | Core foundations | T-024a | done |
| [T-025](T-025-persist-save-format.md) | mom-persist: save = setup + lock + log, MessagePack + deflate | Core foundations | T-022 | done |
| [T-025a](T-025a-persist-snapshots-compact.md) | mom-persist: snapshots and compact saves | Core foundations | T-025 | done |
| [T-025b](T-025b-persist-wasm-byte-identity.md) | mom-persist in the browser build: byte-identical saves in WASM | Core foundations | T-025 | done |
| [T-025c](T-025c-persist-wasm-in-shipped-build.md) | mom-persist in the shipped browser build within the size budget | Core foundations | T-025b | blocked (owner: ADR-0480) |
| [T-026](T-026-determinism-properties.md) | proptest determinism properties | Core foundations | T-025 | done |
| [T-027](T-027-scenario-runner.md) | mom-scenarios: scenario runner and AT coverage report | Core foundations | T-022, T-021 | done |
| [T-027a](T-027a-scenario-stats-and-seeded-loops.md) | mom-scenarios: stat assertions, explain checks and seeded statistical loops | Core foundations | T-027, T-029 | ready |
| [T-028](T-028-wasm-gamehandle-client-sdk.md) | mom-wasm GameHandle, client-sdk CoreClient and core Worker | Core foundations | T-022, T-022b, T-002 | done |
| [T-028a](T-028a-session-explain.md) | GameHandle explain and CoreClient.explain | Core foundations | T-028, T-015 | blocked (owner: explain query shape, ADR-0531) |
| [T-028b](T-028b-command-builders-panic-hook.md) | typed command builders and core panic hook | Core foundations | T-028 | done |
| [T-029](T-029-base-rules-crate-slice-mapgen.md) | mom-rules-classic skeleton and slice map generator | Vertical slice | T-021, T-023, T-012 | done |
| [T-029a](T-029a-slice-mapgen-wasm-check.md) | Slice map hash in WASM, in its own build | Vertical slice | T-029 | ready |
| [T-029b](T-029b-rule-function-registration.md) | mom-rules-classic: register stats, rule functions and phase bodies by name | Vertical slice | T-029 | ready |
| [T-030](T-030-new-game-capital-calendar.md) | Calendar and turn start: the turn-start phase and the date | Vertical slice | T-029 | done |
| [T-030a](T-030a-new-game-setup-capitals.md) | New game: GameSetup, seats, capital from data | Vertical slice | T-030, T-029b | ready |
| [T-031](T-031-unit-move-commands.md) | Unit commands: Move, Go To, Wait, Done, Sentry, unit cycle, vision on move | Vertical slice | T-030, T-012a, T-011a | ready |
| [T-032](T-032-city-stats-food-growth.md) | City stats I: food, maximum size and growth with explain | Vertical slice | T-030a, T-015, T-016 | ready |
| [T-033](T-033-city-stats-production-gold.md) | City stats II: production and tax income with explain | Vertical slice | T-032 | ready |
| [T-034](T-034-cities-gold-phases.md) | City build orders and the cities and gold phases | Vertical slice | T-033, T-023 | ready |
| [T-035](T-035-attack-starts-battle.md) | Attack command and battle table | Vertical slice | T-031 | ready |
| [T-036](T-036-combat-grid-deploy-turns.md) | mom-combat: battlefield grid, deployment, movement and turn order | Vertical slice | T-035 | ready |
| [T-037](T-037-combat-melee-rolls.md) | mom-combat: melee with seeded to-hit and to-block rolls | Vertical slice | T-036 | ready |
| [T-038](T-038-combat-end-xp-results.md) | mom-combat: battle end, write-back, experience and results | Vertical slice | T-037 | ready |
| [T-039](T-039-server-websocket-host.md) | mom-server: axum WebSocket host, game actor, seat tokens | Vertical slice | T-024a, T-024b, T-025 | done |
| [T-040](T-040-online-sequential-no-leaks.md) | Online sequential turns and hidden-information tests | Vertical slice | T-039, T-031 | ready |
| [T-041](T-041-online-replay-cross-check.md) | AT-MP-10: online game log replayed natively and in the browser | Vertical slice | T-040, T-028 | ready |
| [T-042](T-042-client-store-i18n-skin-keys.md) | client-sdk store, i18n keys and skin asset-key layer | Vertical slice | T-028 | ready |
| [T-043](T-043-renderer-map.md) | renderer: PixiJS map with chunks, fog, units and path preview | Vertical slice | T-042 | ready |
| [T-044](T-044-ui-main-screen-slice.md) | ui: main screen for the slice | Vertical slice | T-043, T-034 | ready |
| [T-045](T-045-battle-screen-slice.md) | Battle screen for the slice | Vertical slice | T-044, T-038 | ready |
| [T-046](T-046-online-client-two-browsers.md) | Online client and two-browser end-to-end test | Vertical slice | T-045, T-040 | ready |
| [T-047](T-047-slice-system-ats-gate.md) | Slice system tests and vertical slice gate report | Vertical slice | T-046, T-041, T-027a, T-034, T-038 | ready |
| [T-048](T-048-hotseat.md) | Hotseat: several local seats with handover | Multiplayer v1 | T-047 | ready |
| [T-049](T-049-simultaneous-scheduler.md) | Simultaneous turns: scheduler, ready, turn timer | Multiplayer v1 | T-047 | ready |
| [T-050](T-050-simultaneous-conflict-rules.md) | Simultaneous turns: conflict rules and until-contact mode | Multiplayer v1 | T-049 | ready |
| [T-051](T-051-simultaneous-battles.md) | Battles during simultaneous turns and human-vs-human combat | Multiplayer v1 | T-050 | ready |
| [T-052](T-052-reconnect-ai-takeover.md) | Reconnect and AI takeover | Multiplayer v1 | T-047 | ready |
| [T-053](T-053-lobby-online-setup.md) | Lobby and online game setup | Multiplayer v1 | T-047, T-049 | ready |
| [T-054](T-054-save-slots-autosave-storage.md) | Save slots, autosave and browser storage | Persistence | T-047 | ready |
| [T-055](T-055-save-migrations-corpus.md) | Save migrations and golden save corpus | Persistence | T-054 | ready |
| [T-056](T-056-game-setup-options.md) | Game setup options: difficulty, opponents, land, magic, map size, banners | World and setup | T-030a | ready |
| [T-057](T-057-wizard-creation-rules.md) | Wizard creation: picks, books, retorts, starting skill, race availability | World and setup | T-056 | ready |
| [T-058](T-058-mapgen-land-terrain.md) | Map generator I: landmasses, terrain, climate, both planes | World and setup | T-056, T-029 | ready |
| [T-059](T-059-mapgen-nodes-towers-sites.md) | Map generator II: nodes, plane links, encounter sites | World and setup | T-058, T-011b | ready |
| [T-060](T-060-mapgen-cities-specials-rivers.md) | Map generator III: capitals, neutral cities, specials, roads, rivers | World and setup | T-059 | ready |
| [T-061](T-061-roads-planes-long-orders.md) | Roads, plane crossing and long-running unit orders | World and setup | T-031, T-059 | ready |
| [T-062](T-062-nodes-meld-power.md) | Magic nodes: power, melding, auras | World and setup | T-059, T-035 | ready |
| [T-063](T-063-encounter-sites-guardians-treasure.md) | Encounter sites: guardians, confirmation, treasure | World and setup | T-059, T-038 | ready |
| [T-064](T-064-neutral-player.md) | Neutral player: neutral cities, raiders, rampaging monsters | World and setup | T-060, T-063, T-034, T-023a | ready |
| [T-065](T-065-tax-unrest-rebels.md) | Tax rate, unrest and rebels | Economy and cities | T-033 | ready |
| [T-066](T-066-upkeep-shortfalls-caps.md) | Upkeep, food deficit, shortfalls and reserve caps | Economy and cities | T-034, T-016a | ready |
| [T-067](T-067-catchment-specials-farmers.md) | City catchment, terrain specials and farmer minimum | Economy and cities | T-033, T-060 | ready |
| [T-068](T-068-founding-outposts.md) | Founding cities and outposts | Economy and cities | T-067 | ready |
| [T-069](T-069-build-list-races.md) | Build list filtering and races as data | Economy and cities | T-034 | ready |
| [T-070](T-070-housing-tradegoods-buy-sell.md) | Housing, trade goods, buying and selling | Economy and cities | T-034, T-066 | ready |
| [T-071](T-071-power-mana-skill-research.md) | Power, mana, casting skill, research points and alchemy | Economy and cities | T-034, T-057 | ready |
| [T-072](T-072-conquest-fame.md) | Conquest: occupy or raze, empty cities, fame | Economy and cities | T-038, T-009 | ready |
| [T-073](T-073-unit-model-abilities.md) | Unit model, abilities as reusable rules, weapon quality, capacities | Units, heroes and items | T-037, T-016 | ready |
| [T-074](T-074-experience-healing.md) | Experience levels and healing | Units, heroes and items | T-073, T-023 | ready |
| [T-075](T-075-transport-ships.md) | Transport ships and water movement | Units, heroes and items | T-061 | ready |
| [T-076](T-076-heroes.md) | Heroes: levels, abilities, pools, prisoners, death | Units, heroes and items | T-074 | ready |
| [T-077](T-077-items-forge.md) | Items: slots, powers and the forge | Units, heroes and items | T-076 | ready |
| [T-078](T-078-vault-anvil-item-rewards.md) | Item vault, anvil, overflow decision, item rewards | Units, heroes and items | T-077, T-063 | ready |
| [T-079](T-079-offers-merchant-mercenaries-heroes.md) | Offers phase: merchant, mercenaries, hero offers | Units, heroes and items | T-078, T-072 | ready |
| [T-080](T-080-spell-model-ranks.md) | Spell model, learnable pools and starting spells | Magic | T-057 | ready |
| [T-081](T-081-research.md) | Research: choices, progress, completion, other sources | Magic | T-080, T-071, T-063 | ready |
| [T-082](T-082-casting-cost-stat.md) | Casting cost: reductions and combat distance multiplier | Magic | T-080 | ready |
| [T-083](T-083-overland-casting-targeting.md) | Overland casting, skill limit and targeting | Magic | T-082, T-071 | ready |
| [T-084](T-084-enchantments-overland-effects.md) | Enchantment entities, upkeep and overland effect families | Magic | T-083, T-066 | ready |
| [T-085](T-085-summoning.md) | Summoned units and the summoning circle | Magic | T-084, T-074 | ready |
| [T-086](T-086-dispel-defensive-globals.md) | Dispelling and defensive enchantments | Magic | T-084 | ready |
| [T-087](T-087-banishment-return-ultimate-spell.md) | Banishment, return, elimination and the ultimate spell | Magic | T-072, T-083 | ready |
| [T-088](T-088-battlefields-walls-deployment.md) | Battlefields: terrain, city walls, structures, deployment | Tactical and strategic combat | T-072, T-036 | ready |
| [T-089](T-089-ranged-action-costs.md) | Ranged attacks, ammunition and action costs | Tactical and strategic combat | T-088, T-073 | ready |
| [T-090](T-090-attack-sequence-resistance.md) | Attack sequence: first strike, special attacks, resistance rolls | Tactical and strategic combat | T-089 | ready |
| [T-091](T-091-combat-spells.md) | Combat spells, casters and node fizzle | Tactical and strategic combat | T-090, T-082, T-062, T-077 | ready |
| [T-092](T-092-battle-end-rules.md) | Battle end rules: turn limit, flee, undead, fame, losses | Tactical and strategic combat | T-091 | ready |
| [T-093](T-093-strategic-combat.md) | Strategic combat and resolution paths | Tactical and strategic combat | T-092, T-051 | ready |
| [T-094](T-094-combat-ai-auto.md) | Combat AI and the Auto toggle | Tactical and strategic combat | T-093 | ready |
| [T-095](T-095-contact-relations.md) | Contact, relations and diplomacy points | Diplomacy and AI | T-047, T-024 | ready |
| [T-096](T-096-treaties-war.md) | Treaties, exchanges, threats and war | Diplomacy and AI | T-095, T-081 | ready |
| [T-097](T-097-ai-profiles-difficulty.md) | AI profiles, hostility and difficulty rules | Diplomacy and AI | T-096, T-057 | ready |
| [T-098](T-098-ai-harness.md) | mom-ai: AiPlayer trait, budgets, what-if views, AI-only runner | Diplomacy and AI | T-047, T-023a | ready |
| [T-099](T-099-ai-economy-planner.md) | AI economy planner and auto city production | Diplomacy and AI | T-098, T-097, T-068, T-070 | ready |
| [T-100](T-100-ai-military-planner.md) | AI military planner | Diplomacy and AI | T-099, T-094, T-063 | ready |
| [T-101](T-101-ai-magic-diplomacy.md) | AI magic, research and diplomacy initiative; AI-only game test | Diplomacy and AI | T-100, T-086, T-096, T-079 | ready |
| [T-102](T-102-random-event-framework.md) | Random event framework | Events and victory | T-084, T-023 | ready |
| [T-103](T-103-event-effects.md) | Event effects with test events | Events and victory | T-102, T-065 | ready |
| [T-104](T-104-victory-score-history.md) | Victory, defeat, score and history | Events and victory | T-087 | ready |
| [T-105](T-105-ui-main-menu-new-game.md) | Main menu and new-game flow | User interface | T-057, T-080, T-054, T-053 | ready |
| [T-106](T-106-ui-main-screen.md) | Main screen: top bar, minimap, planes, unit panel, hotkeys | User interface | T-061, T-068, T-009a | ready |
| [T-107](T-107-ui-help-tooltips.md) | Context help and explain tooltips everywhere | User interface | T-106 | ready |
| [T-108](T-108-ui-city-screen.md) | City screen and production list | User interface | T-107, T-070, T-065, T-067 | ready |
| [T-109](T-109-ui-magic-research-spellbook.md) | Magic, research and spellbook screens | User interface | T-107, T-083, T-081, T-095 | ready |
| [T-110](T-110-ui-armies-heroes-items.md) | Armies, hero, vault and item designer screens | User interface | T-107, T-078 | ready |
| [T-111](T-111-ui-diplomacy-dialogs.md) | Diplomacy screen, offer and site dialogs, level-ups | User interface | T-107, T-096, T-079, T-063 | ready |
| [T-112](T-112-ui-advisors-turn-report.md) | Advisors and turn report | User interface | T-107, T-104, T-097 | ready |
| [T-113](T-113-ui-battle-screen.md) | Battle screen complete | User interface | T-045, T-091, T-092, T-094 | ready |
| [T-114](T-114-ui-announcements-endings.md) | Announcements, animations and ending sequences | User interface | T-107, T-086, T-104 | ready |
| [T-115](T-115-ui-settings-hof-accessibility.md) | Settings, Hall of Fame, accessibility and UI inventory check | User interface | T-105, T-104, T-009b | ready |
| [T-116](T-116-benchmarks-memo-cache.md) | Benchmarks with budgets and the stat memo cache | Performance | T-047 | ready |
| [T-117](T-117-large-maps-pathfinding-rendering.md) | Large maps: HPA*, Dijkstra maps, rendering at 240 × 160 | Performance | T-116, T-060 | ready |
| [T-118](T-118-parallel-ai-budgets-soak.md) | Parallel AI Workers, 14-wizard budgets and nightly soak | Performance | T-101, T-117 | ready |
| [T-119](T-119-momod-cli.md) | momod CLI: validate, pack, schema, test | Mod tooling | T-047 | ready |
| [T-120](T-120-rhai-script-mods.md) | Rhai script mods: ModApi, hooks, wraps, budgets | Mod tooling | T-003, T-119 | ready |
| [T-121](T-121-content-schema-migrations.md) | Content schema versions and migrations | Mod tooling | T-119 | ready |
| [T-122](T-122-mods-in-setup-bundles.md) | Mods in game setup and online bundle fetch | Mod tooling | T-119, T-053 | ready |
| [T-123](T-123-data-editor.md) | In-browser data editor | Mod tooling | T-122 | ready |
| [T-124](T-124-base-content-world-races-units.md) | Base content pack: world, races, normal units, buildings | Base content pack | T-069, T-073 | blocked (owner decision ADR-0004) |
| [T-125](T-125-base-content-magic.md) | Base content pack: realms, spells, retorts, wizard presets | Base content pack | T-124, T-091 | blocked (owner decision ADR-0004) |
| [T-126](T-126-base-content-heroes-items-ai-events.md) | Base content pack: heroes, items, creatures, AI profiles, events | Base content pack | T-125, T-101, T-103 | blocked (owner decision ADR-0004) |
| [T-127](T-127-version-1-gate.md) | Version 1 gate report | Base content pack | T-126, T-115, T-118, T-052, T-055 | blocked (owner decision ADR-0004; needs the base content pack) |
| [T-128](T-128-later-multiplayer-extras.md) | Later: async play-by-cloud, spectators, replays, teams | Later planned (after v1) | T-127 | blocked (after version 1) |
| [T-129](T-129-later-qol-ui-worlds.md) | Later: quality of life, UI extras, larger worlds | Later planned (after v1) | T-127 | blocked (after version 1) |
| [T-130](T-130-later-content-tactics-longevity.md) | Later: new content, tactical extensions, longevity | Later planned (after v1) | T-127 | blocked (after version 1) |

## Coverage note

Every requirement group (SET, WLD, TRN, ECO, CTY, UNT, HER, ITM, MAG, CMB, DIP, AI, EVT, WIN, UI, SYS, NFR) and every one of the 196 AT tests is named by at least one ticket. Deliberate gaps and reframings:

**Not covered (blocked on ADR-0004 or excluded by it)**

- BUG-01 – BUG-18, WLD-44, and the 1.31-bug and quirk clauses inside SET-08, WLD-08, WLD-10, WLD-14, WLD-34, WLD-40, CTY-02, CTY-18, UNT-13, UNT-14, HER-10, HER-11, ITM-05, ECO-15 (the load-time upkeep patch), MAG-12, MAG-15, MAG-18, CMB-06, CMB-07, CMB-12, CMB-30, DIP-10, DIP-14, DIP-15, AI-03, AI-09, EVT-07, WIN-05 and SYS-04 (Continue save keeps moves): quirk rows, see the epic note above. The tickets build the intended rule. NFR-07 is covered only by the option and deviation registry (T-009b).
- The "Classic parity gate" (§16) and data provenance checks against original data (§6).
- Classic-look skin and the original-asset importer (§11 Skins), `momod import-lbx` (§6), `momod spec-sync` (§15), original save import (§12) and DOSBox differential testing (§13).
- The original's named content and look: premade wizards and the 14 portraits (SET-07, AT-SET-08 portrait count), named races (SET-13), the 35 named heroes (HER-03), exact spell counts and names (MAG-01), the original screen inventory (UI-06), original cinematics (UI-10), the exact 19 settings toggles (SYS-02), the file names SAVE1–SAVE9 and MAGIC.SET (SYS-04, SYS-05). Tickets build the mechanics; the content comes from the base content pack (T-124 – T-126, blocked).

**Reframed AT tests**

- Compared against the original's tables, rewritten against the base content pack when it exists (blocked): AT-UNT-01, AT-MAG-01, AT-MAG-03, AT-HER-04, AT-CTY-14. Until then the tickets test the mechanic (for example "every loaded unit equals its data record").
- AT-UI-05 walks our own screen inventory (`packages/ui/inventory.json`, T-115). AT-UI-07 checks our own advisor views in F1–F9 order (T-112). AT-UI-09 and AT-WIN-03 check skippable placeholder sequences (T-114).
- All other AT tests that name original units, spells, races or buildings keep their rule and numbers and use test content (marked "mechanic form" in the ticket).

**Later planned items**

- In version 1 (NFR-01): LP-09 hotseat and live online, LP-10, LP-11, LP-12, LP-15, LP-21 map size (Multiplayer v1, T-056, T-060, T-117, T-118); LP-05 tooltips (T-107); the version 1 part of LP-08 (T-115); LP-03 (T-028). LP-04's modern UI is simply the v1 UI; its classic-look skin is excluded.
- After version 1, as blocked placeholders: LP-09 async, LP-13, LP-14 (T-128); LP-06, LP-07, LP-16 – LP-20, LP-21 extra planes, LP-22 (T-129); LP-23 – LP-34 (T-130).
- LP-01 ("Classic 1.31 stays the default ruleset") and LP-02 are reframed by ADR-0004: the base content pack is the default ruleset, and every mod goes through the public loader (T-018 – T-021, T-119 – T-122).

**Open decisions not ticketed:** peer-hosted games over WebRTC (§7, §17) are not part of NFR-01 and have no ticket yet; the second script language stays Rhai-only (§17).
