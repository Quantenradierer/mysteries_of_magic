// Day-Night Influence: reacts to the 18-6 Solarius / 6-18 Lunarius day-night cycle.
// All bonuses are upside-only (0 penalty), so non-Chaos/Death Lunarius factions like Dwarves
// never suffer a weakness at night.

fn on_turn_end() {
    let tod = time_of_day();
    let arc_day = if is_day("solarius") { 1 } else { 0 };
    let myr_day = if is_day("lunarius") { 1 } else { 0 };

    if get("phase") > 0 || turn() > 1 {
        if arc_day != get("was_arc_day") {
            if arc_day == 1 {
                emit("solarius_dawn", tod);
            } else {
                emit("solarius_dusk", tod);
            }
        }
        if myr_day != get("was_myr_day") {
            if myr_day == 1 {
                emit("lunarius_dawn", tod);
            } else {
                emit("lunarius_dusk", tod);
            }
        }
    }

    // Cyclic world events: Solar Zenith on Solarius midday, Astral Bloom peak on Lunarius day,
    // and occasional Deep Night Omen at midnight.
    if tod == 9 {
        emit("solar_zenith", 2);
    }
    if tod == 2 || tod == 3 {
        emit("astral_bloom_peak", 3);
    }
    if tod == 21 || tod == 15 {
        if rng(6) == 6 {
            set("omen_count", get("omen_count") + 1);
            emit("night_omen", tod);
        }
    }

    set("phase", tod);
    set("was_arc_day", arc_day);
    set("was_myr_day", myr_day);
    set("solar_blessing", arc_day);
    if myr_day == 1 {
        set("astral_bloom", 2);
    } else {
        set("astral_bloom", 0);
    }
    if arc_day == 0 || myr_day == 0 {
        set("night_surge", 1);
    } else {
        set("night_surge", 0);
    }
}

// Command: inspect([plane]) -> emits active plane aura bonus (1 on Solarius, 2 on Lunarius day).
fn inspect(args) {
    let plane = args[0];
    let day = is_day(plane);
    let bonus = 1;
    if plane == 1 && day {
        bonus = 2;
    }
    set("last_favor", bonus);
    emit("day_night_bonus", bonus);
}

// Command: race_bonus([plane, race_group])
// race_group: 1 = Dwarves (no night weakness; +1 Lunarius night forge, +2 Lunarius day),
//             2 = Dark Elves (+2 night, +1 Lunarius day),
//             3 = Human / High Elves (+2 Solarius day, +1 Lunarius day),
//             4 = Trolls / Orcs / Reptilians (+1 night).
fn race_bonus(args) {
    let plane = args[0];
    let race = args[1];
    let day = is_day(plane);
    let bonus = 0;

    if race == 1 {
        if plane == 1 && day {
            bonus = 2;
        } else if plane == 1 {
            bonus = 1;
        }
    } else if race == 2 {
        if !day {
            bonus = 2;
        } else if plane == 1 {
            bonus = 1;
        }
    } else if race == 3 {
        if plane == 0 && day {
            bonus = 2;
        } else if plane == 1 && day {
            bonus = 1;
        }
    } else if race == 4 {
        if !day {
            bonus = 1;
        }
    }

    set("last_favor", bonus);
    emit("race_favor", bonus);
}

// Command: unit_favor([plane, unit_group])
// unit_group: 1 = Solar/Life (Paladins, Seraph, Unicorns),
//             2 = Shadow/Death (Shadow Demons, Shadowfiends, Wraiths),
//             3 = Dwarven/Construct (Ironfists, Golem, Mortar).
fn unit_favor(args) {
    let plane = args[0];
    let group = args[1];
    let day = is_day(plane);
    let favor = 0;

    if group == 1 {
        if plane == 0 && day {
            favor = 2;
        } else if plane == 1 && day {
            favor = 1;
        }
    } else if group == 2 {
        if !day {
            favor = 2;
        } else if plane == 1 {
            favor = 1;
        }
    } else if group == 3 {
        if plane == 1 {
            favor = 1;
        }
    }

    set("last_favor", favor);
    emit("unit_favor", favor);
}

// Command: spell_favor([plane, spell_group])
// spell_group: 1 = Solar/Life (True Light, Healing),
//              2 = Shadow/Death (Darkness, Eternal Night),
//              3 = Astral/Sorcery (Spell Binding, Nexus Mastery).
fn spell_favor(args) {
    let plane = args[0];
    let group = args[1];
    let day = is_day(plane);
    let favor = 0;

    if group == 1 && day {
        favor = if plane == 0 { 2 } else { 1 };
    } else if group == 2 && !day {
        favor = 2;
    } else if group == 3 && plane == 1 && day {
        favor = 3;
    }

    set("last_favor", favor);
    emit("spell_favor", favor);
}

// AI scoring hook: args[0] = plane (0/1), args[1] = affinity (0 = neutral/dwarves, 1 = solar, 2 = night).
fn score(args) {
    let plane = args[0];
    let affinity = args[1];
    let day = is_day(plane);

    if plane == 1 && day {
        return 20;
    }
    if affinity == 1 && day {
        return 10;
    }
    if affinity == 2 && !day {
        return 10;
    }
    0
}

// Rule wrap: day_night.combatBonus(base, [plane, realm, race])
// Adds +1/+2 attack, defence, and resistance in battle; never subtracts (0 penalty for Dwarves).
fn combat_bonus(base, args) {
    let plane = args[0];
    let realm = args[1];
    let race = args[2];
    let day = is_day(plane);
    let delta = 0;

    if realm == 1 && day {
        delta = delta + 1;
    } else if realm == 2 && !day {
        delta = delta + 1;
    } else if realm == 5 && plane == 1 && day {
        delta = delta + 2;
    }

    if race == 1 && plane == 1 {
        delta = delta + 1;
    } else if race == 2 && !day {
        delta = delta + 1;
    } else if race == 3 && day {
        delta = delta + 1;
    } else if race == 4 && !day {
        delta = delta + 1;
    }

    base + delta
}

// Rule wrap: day_night.cityPower(base, [plane, race])
// Adds magic power per city: +2 on Lunarius's 6-turn Astral Bloom day, +1 for aligned races.
fn city_power(base, args) {
    let plane = args[0];
    let race = args[1];
    let day = is_day(plane);
    let delta = 0;

    if plane == 1 && day {
        delta = delta + 2;
    }
    if race == 1 && plane == 1 && !day {
        delta = delta + 1;
    } else if race == 2 && !day {
        delta = delta + 1;
    } else if race == 3 && plane == 0 && day {
        delta = delta + 1;
    }

    base + delta
}
