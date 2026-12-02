# T-065: Tax rate, unrest and rebels
Status: ready
Epic: Economy and cities
Depends on: T-033
Architecture: §5 Rules engine, §11 Presentation ("Tooltips that show the maths")
Requirements: ECO-02, CTY-07, CTY-08
Tests: AT-ECO-02, AT-CTY-07, AT-CTY-08 (mechanic forms)

## Goal
Tax steps add unrest; rebels follow from tax, racial tension, buildings and garrison, with a readable trace.

## Scope
- `WizardSetTax` command with steps from data; `ruleConstants.taxUnrest` table.
- Stat `city.rebels` with parts: tax, racial tension table (race vs capital race), enchantment modifiers, religious buildings, garrison of normal units (1 per 2), rounding from data.
- Rebels reduce workers; gold from taxes uses non-rebel citizens.

## Acceptance criteria
- [ ] AT-ECO-02: tax steps of 0.5 from 0 to 3 give the table's unrest.
- [ ] AT-CTY-07 mechanic: tax 30% plus 20% racial tension ⇒ 50% rebels.
- [ ] AT-CTY-08 mechanic: a religious building and 2 garrison units each remove one rebel; explain shows both.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
