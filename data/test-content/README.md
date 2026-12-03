# test-content

Neutral test data mod. Every ID and value here is invented for tests and the vertical slice
(docs/tickets/README.md, Content rule). Nothing is copied from the spec's reference tabs.
It loads through the public loader like any other mod (`crates/mom-modhost/tests/test_content_mod.rs`).

| Record | ID | What it is for |
| --- | --- | --- |
| race | `test:race/plainsfolk` | The only race; units name it, hire cost tests use it. |
| unit | `test:unit/spearman` | Cheap melee unit for hire, upkeep and combat-order tests. |
| unit | `test:unit/swordsman` | Costlier melee unit for comparing two units of one race. |
| building | `test:building/barracks` | Prerequisite-free building with a site condition (`site.level > 1 and site.ready`). |
| building | `test:building/granary` | Prerequisite-free building, the prerequisite for the market. |
| building | `test:building/market` | Requires the granary; condition `site.level >= 2`. Exercises prerequisite chains. |
| terrain | `test:terrain/plain` | Move cost 1. |
| terrain | `test:terrain/forest` | Move cost 2. |
| terrain | `test:terrain/mountain` | Move cost 3. |
| terrain | `test:terrain/ocean` | Move cost 0. Placeholder: means "no land movement". Sea rules come with their own ticket. |
| turnPipeline | `test:turnPipeline/classic` | The base end-of-turn phases (`test:phase/noop`, `test:phase/counter`), in order. Loaded into `mom-session` by the pipeline tests. |
| ruleConstants | `test:ruleConstants/core` | Named integers the slice reads: `startingCapital`, `maxSiteLevel`, `researchStep`, `calendarStartYear` (the year of turn 1). |

Every record carries `"provenance": {"source": "test"}`. The loader test checks this on all 12 records.
The ID kind segment must match the record kind (`test:unit/…` for `unit`, and so on).
