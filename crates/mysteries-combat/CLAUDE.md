# mysteries-combat

The battle model (architecture §10; T-036, design): the battlefield, cells, combatants, the `Act` enum, and pure mechanics (geometry, deployment slots, the walk check, side order). No state, no commands, no clock.

- `no_std` + `alloc`. Depends on `mysteries-map` (terrain cost table) and `serde` only. `mysteries-core` depends on this crate and holds the `Battle` row, the `BattleAct` command and the `BattleRules` registry.
- Never depend on `mysteries-rules`, `mysteries-core` or content. Never read a stat or draw a die: a function that needs a roll or a stat value takes it as an argument. Combat formulas, hooks and write-back are rule functions in `mysteries-rules-core`, registered in `BattleRules`.
- Add here: new `Act` kinds, `ActError` variants, field layers and the per-combatant fields every unit has in battle. Rare per-ability state goes as components on the battle row in `mysteries-core`, not as new `Combatant` fields.
- Cells are `Cell { x, y }` with `u8` coordinates. Units in a battle are identified by their `u32` ID, as in every command.
- Move costs are half points from the walking cost table; a closed terrain (cost `IMPASSABLE`) cannot be entered. Moves go to the eight neighbours.
- Deployment slots are fixed rows per side, front row first. Nothing here reads unit types yet.
- Only the `ts` feature may pull `ts-rs`; the shipped core stays `no_std`.
- `Act::Auto { side }` (T-094a) and `Act::Quick { side }` (T-093a) are side-wide acts with no unit (`Act::unit` is `None`); the core handles them before the unit checks.
