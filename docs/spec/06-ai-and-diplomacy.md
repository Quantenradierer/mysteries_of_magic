# AI & diplomacy

AI wizards act from a personality, an objective, a diplomacy-point (DP) score toward each wizard and a hostility level; difficulty multiplies their economy. Sources: LP mechanics notes on [personalities and objectives](https://lparchive.org/Master-of-Magic/Update%2077/) and [attitudes and diplomacy](https://lparchive.org/Master-of-Magic/Update%2079/), ReMoM ([MOM\_DAT.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoX/src/MOM_DAT.c), [CITYCALC.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/CITYCALC.c), [INITGAME.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/INITGAME.c), [DIPLOMAC.c](https://raw.githubusercontent.com/jbalcomb/ReMoM/main/MoM/src/DIPLOMAC.c)), [MOMFAQ §10.8](https://discmaster.textfiles.com/view/33877/PCP%20-%20Special%20-%201997-01%20-%20Strategiespiele.bin/PATCHES/MASTER/MOMFAQ.TXT).

## Personalities

| Personality | PM | Special rules | Typical realm |
| --- | --- | --- | --- |
| Peaceful | +20 | — | Life |
| Lawful | +10 | Oath-breaking penalties and DP losses doubled; formally breaks a treaty before attacking | Nature |
| Chaotic | −40 to +40, rerolled each turn | d / 300 per turn (0% Intro … about 1.3% Impossible): unprovoked war on a contacted wizard (ReMoM DIPLOMAC.c); Jihad check 10% | Chaos |
| Aggressive | −10 | Settlers twice as likely | Sorcery |
| Ruthless | −30 | Jihad check 20% | Death |
| Maniacal | −50 | DP gains halved, losses doubled; Jihad check 40% | Death (rare for Sss'ra) |

## Objectives

| Objective | Behaviour |
| --- | --- |
| Expansionist | Settlers twice as likely; settles poor sites too |
| Militarist | Builds or summons units twice as often |
| Perfectionist | Self-enchantments twice as likely; improvements over units twice as often |
| Theurgist | Mana buildings and node capture before other offence |
| Pragmatist | No special bias (manual name; not described in LP 77) |

Personality and objective are rolled at game start, weighted by books and retorts; Alt+P on the map re-rolls them for every AI.

## Hostility

| Level | Behaviour toward the target |
| --- | --- |
| None | No deliberate attacks; still takes unguarded nodes and towers |
| Annoyed | Attacks units when stronger; cities only with ≥ 2× the garrison; casts offensive spells |
| Warlike | Attacks at even odds or better; offensive spells more often |
| Jihad | Attacks relentlessly, ignores other wars, never below even odds; draws on garrisons |

Re-evaluated every 3–25 turns per target. Treaty in force: None. At war: Warlike, then Jihad check. Otherwise chance per step: DP < 0 → |DP| / 2 + 25 ± PM; DP ≥ 0 → (100 − DP) / 4 ± PM − 5 per violation (−10 if Lawful); roll d100 ≤ chance to climb one level and roll again.

## Diplomacy points

| Event | DP effect |
| --- | --- |
| Drift | 1 per turn toward the AI's base value |
| Favourable exchange for the AI | +5 |
| Sign Wizard Pact (needs DP ≥ 11) | +20, then +1d3 per turn |
| Sign Alliance (needs DP ≥ 51) | +20, then +1d6 per turn; exchange thresholds halved |
| Sign Peace Treaty (only if AI is losing) | +40 (1.31 bug: an 8-bit add, so a relation of 88+ wraps to about −120); lasts 1d6 + 7 turns (8–13; an AI's own truce counter runs down twice a turn, 1.31 bug); cancels both sides' city enchantments on each other (ReMoM Declare\_Peace) |
| Break any agreement | −40 and −5 core reaction (permanent); unilateral pact or alliance break also −12 and oath-breaker mark |
| Unit within 2 squares of an AI city at end of turn | 10% chance of −1d10 / 2 (always on first turn under a treaty; treaty breaks after 3 turns) |
| Military strength (gold upkeep + 2 × mana upkeep) ≥ 2× the AI's | 1 in 20 per turn: −10 (scaled down below 2×) |
| Paranoia (Normal, medium land) | 1 in 4 per turn: −2 at 11–15 cities, −5 at 16–20, −10 at 21+ |
| Threaten | −50 on all temporary modifiers, −30 core reaction |
| Each exchange / failed exchange | −10 on all temporary modifiers / −20 on the relevant one |
| Capture an AI city or attack its fortress | Automatic war |

Temporary modifiers (Treaty, Peace, Exchange, Cold Shoulder) recover 10 per turn toward 0; the AI will not talk when Cold Shoulder + core reaction < −100. War is declared when visible relation + hidden relation (paranoia, oath-breaker penalties) + army-superiority term + personality term (Maniacal 0 … Peaceful 50) ≤ −150, checked 1 in 20 per turn; never against the human by the AI's own choice before turn 100 (ReMoM DIPLOMAC.c).

## Difficulty multipliers (AI wizards' cities)

| Difficulty | Pop growth | Outpost growth | Production | Gold | Mana | Research | Food | Building upkeep | Unit gold upkeep | Picks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Intro | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 11 |
| Easy | 100% | 100% | 125% | 125% | 125% | 100% | 125% | 90% | 100% | 11 |
| Normal | 150% | 150% | 150% | 150% | 150% | 100% | 150% | 75% | 100% | 11 |
| Hard | 200% | 200% | 200% | 200% | 200% | 110% | 200% | 60% | 75% | 13 |
| Impossible | 400% | 400% | 400% | 400% | 400% | 150% | 400% | 30% | 50% | 15 |

Source: ReMoM difficulty\_modifiers\_table, Unit gold upkeep and Init\_Computer\_Players\_Wizard\_Profile. MOMFAQ §10.8 also reports that AIs know the human fortress location and get a mana base of about 20–30 on Impossible. Neutral cities never get these multipliers.

## Other AI advantages and rules

- Hard and Impossible: AI wizards start with extra known spells of their main realm, and add +5 (Hard) or +10 (Impossible) to the target value of human cities.
- Hard and Impossible: 20% of AIs consolidate their books into fewer realms; non-Myrran AIs start as Klackons, High Elves, Halflings, High Men or Nomads.
- AI hero hire: pays base cost only, hires when it is ≤ 90% of its gold; AI offer chances are +10 points over the human's (and use the human's fame: 1.31 bug).
- AI combat spells are scored per spell against the battle (see Combat details).
