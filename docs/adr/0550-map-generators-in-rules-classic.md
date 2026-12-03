# ADR-0550: Map generators live in mom-rules-classic and write through `transact`

Status: proposed (provisional, written by T-029; owner to accept)

## Context
Architecture §9 gives `MapGenerator::generate(params, rng, rules, tx, progress)` and says generation
runs on the `mapgen` stream only. Three things in the codebase stop that signature as written:

- `Tx` has no public constructor (`Tx::new` is `pub(crate)` in `mom-core`), so a crate above
  `mom-core` cannot open a transaction. Commands are the only public write path.
- A `&mut dyn Rng` next to `&mut Tx` would draw outside the recorded writes: a draw has to be
  a patch op, or undo and replay disagree. `Tx::draw_die` already records the stream.
- `mom-core` cannot depend on the rules crate that holds the generator (no cycle).

## Decision
- The `MapGenerator` trait and the slice generator live in `crates/mom-rules-classic` (architecture §15).
- The `rng` argument is dropped. Generators draw with `tx.draw_die("mapgen", 0, sides)`, so every
  draw is a recorded write and the stream is stored in state like any other.
- `mom_core::tx::transact` opens one transaction for a rule function that is not a command. An error
  rolls back all of its writes; success returns the patch. Command handlers keep writing through
  `apply`. A setup command (T-030) will be the caller in the game; this ticket's tests call it directly.
- `params` is `serde_json::Value`, checked against `params_schema` (a `schemars` schema).

## Consequences
- Generation is a patch: a setup step can be replayed and undone exactly.
- `mom-core` gains one public function with no new state.
- The generator is not linked into the shipped browser core (it is only in this crate's graph).
- If the owner prefers a command-only path, `transact` moves behind a `SetupGenerate` command in T-030.
