// The made-up scenes of ui-shots.mjs: runs in the page of a real game and answers the core's view queries with a rich late
// game (heroes, items, treaties, offers, a battle, the endings). Only the pictures use it; it changes nothing in the core.
export function installStage() {
  const core = window.mystBench.core;
  const own = {};
  const seat = 0;
  let scene;
  let field;
  const c = (kind, id) => `core:${kind}/${id}`;
  const spell = (id) => c("spell", id);
  const unit = (id) => c("unit", id);
  const ability = (id, value = null) => ({ id: c("ability", id), value });
  const card = (id, record, more = {}) => ({
    id, record: unit(record), hero: false, figures: 6, max_figures: 6, hits: 2, hp: 12, max_hp: 12, melee: 4, ranged: 0, magic_ranged: false, ammo: 0, max_ammo: 0, defence: 3, resistance: 6,
    moves_left: 2, moves: 4, upkeep: { gold: 2, food: 1, mana: 0 }, xp: 45, next_xp: 60, level: 2, level_label: "core/experience/veteran", abilities: [], ...more,
  });
  let ranks;
  const rank = (i) => ranks?.[i] ?? null;
  const cards = () => [
    card(9001, "paladins", { figures: 4, max_figures: 4, hits: 4, hp: 13, max_hp: 16, melee: 6, defence: 5, resistance: 8, moves: 4, abilities: [ability("first-strike"), ability("armour-piercing"), ability("magic-immunity"), ability("holy-bonus", 1)], upkeep: { gold: 4, food: 1, mana: 0 } }),
    card(9002, "longbowmen", { ranged: 3, ammo: 5, max_ammo: 8, melee: 2, abilities: [ability("forester"), ability("long-range")] }),
    card(9003, "gabriel", { hero: true, figures: 1, max_figures: 1, hits: 15, hp: 11, max_hp: 15, melee: 17, defence: 12, resistance: 14, moves: 6, xp: 640, next_xp: 1000, level: 7, abilities: [ability("might", 4), ability("constitution", 6), ability("missile-immunity"), ability("devout", 3), ability("magic-immunity"), ability("healer"), ability("legendary")], upkeep: { gold: 6, food: 0, mana: 0 } }),
    card(9004, "angel", { figures: 1, max_figures: 1, hits: 15, hp: 15, max_hp: 15, melee: 13, defence: 7, resistance: 8, moves: 4, xp: 0, next_xp: null, level: 0, level_label: null, abilities: [ability("holy-bonus", 1), ability("true-sight")], upkeep: { gold: 0, food: 0, mana: 15 } }),
    card(9005, "human-magicians", { figures: 4, max_figures: 6, hits: 1, hp: 4, max_hp: 6, ranged: 5, magic_ranged: true, ammo: 4, max_ammo: 4, melee: 1, abilities: [ability("missile-immunity")] }),
  ].map((k, i) => ({ ...k, level_label: k.level_label === null ? null : (rank([2, 1, 5, 0, 1][i]) ?? k.level_label) }));
  const items = [
    { id: 71, record: c("prefab-item", "longsword-of-sparks"), powers: [c("item-power", "haste"), c("item-power", "death")], value: 2750, kind: c("slot", "weapon"), holder: 9003, anvil: 1375, icon: 3, name: null, spell: null, charges: 0, bonuses: { attack: 1, defence: 3 } },
    { id: 72, record: c("item-type", "jewelry"), powers: [c("item-power", "invisibility"), c("item-power", "true-sight"), c("item-power", "regeneration")], value: 1900, kind: c("slot", "jewelry"), holder: null, anvil: 950, icon: 1, name: "Ring of the Patient Moon", spell: null, charges: 0, bonuses: { resistance: 4, movement: 2 } },
    { id: 73, record: c("item-type", "wand"), powers: [], value: 480, kind: c("slot", "weapon"), holder: null, anvil: 240, icon: 0, name: "Emberwand", spell: spell("fire-bolt"), charges: 3, bonuses: { attack: 2 } },
    { id: 74, record: c("item-type", "plate-mail"), powers: [c("item-power", "endurance")], value: 900, kind: c("slot", "armour"), holder: null, anvil: 450, icon: 2, name: null, spell: null, charges: 0, bonuses: { defence: 4 } },
  ];
  const slots = (ids) => [["weapon", ids[0]], ["armour", ids[1]], ["jewelry", ids[2]]].map(([k, item]) => ({ kind: c("slot", k), item: item ?? null }));
  const army = (real) => {
    const at = window.mystMap.pieces().cities.find((p) => p.mine);
    const row = (k, i) => ({ id: k.id, record: k.record, plane: 0, x: at.x + (i > 2 ? 6 : 0), y: at.y, city: null, hero: k.hero, hp: k.hp, max_hp: k.max_hp, moves_left: i % 3, status: i % 2 ? "patrol" : "ready", upkeep: k.upkeep.gold, food_upkeep: k.upkeep.food, mana_upkeep: k.upkeep.mana, xp: k.xp, level: k.level, level_label: k.level_label, card: k, enchantments: [] });
    return { ...real, overflow: null, units: cards().map(row), upkeep: 26, vault_cap: 4, hero_limit: 6, items, heroes: [
      { id: 9003, record: unit("gabriel"), xp: 640, level_label: rank(5), slots: slots([71, null, null]), abilities: ["might", "constitution", "missile-immunity", "devout", "healer"].map((a) => c("ability", a)) },
      { id: 9006, record: unit("aurea"), xp: 60, level_label: rank(1), slots: slots([]), abilities: ["healer", "caster-spell-caster"].map((a) => c("ability", a)) },
      { id: 9007, record: unit("enigma"), xp: 0, level_label: rank(0), slots: slots([]), abilities: ["charmed"].map((a) => c("ability", a)) },
    ] };
  };
  const enchant = (id, record, upkeep, cancel, parameter) => ({ id, record: spell(record), upkeep, cancel, ...(parameter ? { parameter } : {}) });
  const rivals = (real) => {
    const known = real?.rivals ?? [];
    const row = (id, more) => ({ id, treaty: 0, dp: 0, mood: 3, casting: null, books: [[c("realm", "chaos"), 7], [c("realm", "death"), 3]], wizardTraits: [c("wizardTrait", "tactician"), c("wizardTrait", "chaos-mastery")], banner: id % 5, gold: 1240, mana: 866, fame: 14, heroes: [unit("dain"), unit("lilith")], personality: "core:personality/ruthless", objective: 1, exchangeable: [spell("fire-bolt"), spell("hell-hounds")], receivable: [spell("bless")], defeated: false, banished: false, ...more });
    const ids = known.length > 0 ? known.map((r) => r.id) : [real.wizard + 1, real.wizard + 2, real.wizard + 3];
    return [
      row(ids[0] ?? 2, { treaty: 1, dp: 60, mood: 1 }),
      row(ids[1] ?? real.wizard + 2, { treaty: 3, dp: -90, mood: 5, casting: spell("armageddon"), books: [[c("realm", "nature"), 9]], wizardTraits: [c("wizardTrait", "nature-mastery")] }),
      row(ids[2] ?? real.wizard + 3, { banished: true, books: [[c("realm", "sorcery"), 5], [c("realm", "life"), 5]], heroes: [], wizardTraits: [] }),
    ];
  };
  const magic = (real) => ({ ...real, gold: 4210, mana: 12840, fame: 37, skill: 86, power: 214, casting: spell("crusade"), researching: spell("seraph"), detect: true, mana_upkeep: 48, upkeep_breakdown: { unit: 9, city: 12, global: 20, summons: 7, total: 48 },
    books: [[c("realm", "life"), 8], [c("realm", "sorcery"), 3]], wizardTraits: [c("wizardTrait", "grand-magus"), c("wizardTrait", "artificer"), c("wizardTrait", "sacred-boon")],
    enchantments: [enchant(1, "noble-cause", 3, true), enchant(2, "crusade", 10, true), enchant(3, "chaos-surge", 40, false), enchant(4, "armageddon", 40, false)],
    rivals: rivals(real) });
  const lifeSpells = ["bless", "endurance", "guardian-spirit", "healing", "heroism", "holy-armor", "holy-weapon", "noble-cause", "star-fires", "true-light", "dispel-evil", "heavenly-light", "planar-seal", "prayer", "raise-dead", "resurrection", "unicorns", "altar-of-battle", "angel", "invulnerability", "lion-heart", "prosperity"];
  const rowOf = (id, realm, i) => ({ id: spell(id), realm: c("realm", realm), rarity: Math.min(3, Math.floor(i / 6)), category: ["unit enchantment", "city enchantment", "global enchantment", "summoning", "combat instant"][i % 5], cost: i % 5 === 4 ? null : 30 + i * 35, turns: i % 5 === 4 ? null : 1 + (i >> 2), combat_cost: i % 3 ? null : 8 + i * 2, has_target: i % 2 === 0, target_available: true });
  const spells = (real) => ({ ...real, target: null, mana: 12840, skill: 86, casting: spell("crusade"), cast_spent: 430, cast_cost: 1000, cast_turns: 7, researching: spell("seraph"), research_cost: 1640, research_spent: 620, research_turns: 12, research_income: 84,
    known: [...lifeSpells.map((id, i) => rowOf(id, "life", i)), ...["enchant-item", "forge-relic", "dispel-magic", "magic-spirit"].map((id, i) => rowOf(id, "arcane", i)), ...["counter-magic", "guardian-wind", "phantom-warriors"].map((id, i) => rowOf(id, "sorcery", i))],
    offered: ["seraph", "astral-gate", "charm-of-life", "consecration", "high-prayer", "holy-arms", "life-force", "tranquility"].map((id, i) => ({ id: spell(id), realm: c("realm", "life"), rarity: 3, category: "global enchantment", cost: 1640 + i * 300, turns: 12 + i * 3, overland_cost: 600 + i * 50, combat_cost: i % 3 ? null : 60 })) });
  const history = (real) => ({ turn: 160, series: [real.series?.[0]?.wizard ?? 1, 2, 3, 4].map((wizard, w) => ({ wizard: real.series?.[w]?.wizard ?? wizard, mine: w === 0, points: Array.from({ length: 41 }, (_, i) => [1 + i * 4, Math.round(8 + i * (3 + w * 1.4) + 12 * Math.sin(i / (3 + w)))]) })) });
  const names = ["Oakhaven", "Aldermarshes", "Whitecliff", "Thornwick", "Goldenfields", "Ravenhold", "Lakeside", "Norwick", "Highgate"];
  const cities = (real) => {
    const base = real.cities.find((k) => k.mine);
    return { cities: names.map((name, i) => ({ ...base, id: i === 0 ? base.id : 800 + i, name, race: c("race", ["human", "high-elves", "mantids", "halflings"][i % 4]), outpost: i === 8, population: 18 - i * 2, max_pop: 22 - i, food: 6 - i * 2, production: 34 - i * 3, gold: 21 - i * 4, build: i % 4 === 3 ? null : [c("building", "cathedral"), unit("paladins"), c("building", "trade-goods")][i % 4], turns: i % 4 === 2 ? null : 3 + i, ongoing: i % 4 === 2, queued: i % 3, garrison: 9 - i, garrison_limit: 9, rebels: i % 5 })) };
  };
  const city = (real, more = {}) => ({ ...real, name: "Aldermarshes", population: 18, max_pop: 22, farmers: 7, farmers_min: 5, rebels: 4, food: 9, production: 46, gold: 38, power: 14, research: 22, growth: 60, growth_stock: 640, growth_threshold: 1000, growth_turns: 6,
    build: c("building", "cathedral"), build_cost: 800, reserve: 320, turns: 11, buy: 1440, treasury: 4210,
    queue: [["bank", "building"], ["paladins", "unit"], ["wizards-guild", "building"], ["trade-goods", "building"]].map(([id, k], i) => ({ id: c(k, id), cost: 300 + i * 100, turns: i === 3 ? null : 8 + i, ongoing: i === 3 })),
    buildings: ["barracks", "smithy", "masons-hall", "armory", "fighters-guild", "stables", "sawmill", "foresters-guild", "granary", "farmers-market", "marketplace", "library", "scholars-guild", "university", "shrine", "temple", "parthenon", "city-walls", "alchemists-guild"].map((id, i) => ({ id: c("building", id), sell: i === 2 ? null : 30 + i * 12 })),
    enchantments: [enchant(11, "prosperity", 2, true), enchant(12, "heavenly-light", 2, true), enchant(13, "altar-of-battle", 5, true), enchant(14, "chaos-rift", 10, false)],
    garrison: cards().map((k) => ({ id: k.id, record: k.record })), garrison_limit: 9, ...more });
  const decision = (id, kind, options, parts, more = {}) => ({ id, kind, options, default: kind === "conquest.razeOrOccupy" ? options[0] : options[1], deadline: 0, turn: 40, parts, ...more });
  const offer = (more) => ({ unit: null, count: 1, random_abilities: 0, item: null, price: 300, upkeep: { gold: 6, food: 0, mana: 0 }, treasury: 420, ...more });
  const answers = ["accept", "decline"];
  const decisions = {
    hero: () => [decision(501, "core:decision/hero", answers, [], { deadline: 42, offer: offer({ unit: { ...cards()[2], id: 0 }, random_abilities: 2 }) })],
    mercenary: () => [decision(502, "core:decision/mercenary", answers, [], { deadline: 41, offer: offer({ unit: { ...cards()[0], id: 0 }, count: 4, price: 380, upkeep: { gold: 16, food: 4, mana: 0 } }) })],
    merchant: () => [decision(503, "core:decision/merchant", answers, [], { deadline: 41, offer: offer({ item: { record: items[1].record, name: items[1].name, kind: items[1].kind, powers: items[1].powers, bonuses: items[1].bonuses, spell: null, charges: 0 }, upkeep: null }) })],
    short: () => [decision(504, "core:decision/hero", answers, [], { deadline: 42, offer: offer({ unit: { ...cards()[2], id: 0 }, price: 1200, upkeep: { gold: 60, food: 0, mana: 0 } }) })],
    encounter: () => [decision(505, "encounter.enter", ["yes", "no"], [["core:encounter/guardians", ["angel", "hydra", "elder-wyrm", "hydra", "hell-hounds"].map(unit)], ["core:encounter/site", ["0", "7", "2"]]])],
    conquest: () => [decision(506, "conquest.razeOrOccupy", ["occupy", "raze"], [["core:conquest/city", [String(window.mystMap.pieces().cities[0].id)]]])],
    treaty: () => [decision(507, "core:decision/treaty", answers, [["core:treaty/from", ["2"]], ["core:treaty/offer", ["0"]]])],
  };
  // Every answer the page asks for, by scene; what a scene does not name comes from the game itself.
  const late = { armiesView: army, magicView: magic, spellsView: spells, history, citiesOverview: cities,
    unitCards: (real, _s, ids) => ids.map((id) => cards().find((k) => k.id === id) ?? real?.find((k) => k.id === id)).filter(Boolean),
    astrologer: (real) => real?.length > 2 ? real : [1, 2, 3, 4].map((w, i) => ({ wizard: real?.[i]?.wizard ?? w, mine: i === 0, army: 60 + i * 25, power: 214 - i * 40, research: 84 + i * 12 })),
    taxView: (real) => ({ ...real, gold: 154, food: 12, upkeep: 91, unit_upkeep: 58, building_upkeep: 33, cities: names.map((name, i) => ({ id: 800 + i, name, gold: 38 - i * 5, food: 9 - i * 2, production: 46 - i * 4 })) }),
    designerView: () => ({ open: true, mana: 12840, max_powers: 4, icons: 6, name_max: 30, max_charges: 4,
      types: ["sword", "mace", "axe", "bow", "staff", "wand", "shield", "chain-mail", "plate-mail", "jewelry"].map((id) => ({ id: c("item-type", id), base: 100, bonus_cost: 50, kind: c("slot", "weapon") })),
      powers: ["bless", "endurance", "sunforged", "haste", "death", "lightning", "resist-elements", "invisibility", "true-sight", "regeneration", "flight", "guardian-wind", "mirage", "vampiric", "flaming", "stoning"].map((id, i) => ({ id: c("item-power", id), cost: 200 + i * 50 })),
      spells: ["bless", "healing", "star-fires", "prayer"].map((id, i) => ({ id: spell(id), cost: 60 + i * 40 })) }),
    itemQuote: (_r, _s, design) => ({ ok: true, base: 100, bonus: 150, powers: (design.powers ?? []).map((p) => [p, 200]), reduction_pct: 25, value: 650, paid: 487, spell: 0, error: null }) };
  const ask = (kind) => ({ ...late, decisions: () => decisions[kind]() });
  const scenes = {
    late, ...Object.fromEntries(Object.keys(decisions).map((k) => [k, ask(k)])),
    vault: { ...late, armiesView: (real) => ({ ...army(real), overflow: { decision: 509, record: items[1].record, powers: items[1].powers, options: ["discard", ...items.filter((i) => i.holder === null).map((i) => `item:${i.id}`)], icon: 1, name: items[1].name, spell: null, charges: 0 } }), decisions: () => [decision(509, "core:decision/item-vault", ["discard"], [])] },
    research: { ...late, spellsView: (real) => ({ ...spells(real), researching: null }) },
    treasure: { ...late, treasure: (_r, _s, plane) => plane ? [] : [{ kind: "gold", amount: 250 }, { kind: "mana", amount: 180 }, { kind: `item:${items[1].record}`, amount: 1 }, { kind: `spell:${spell("resurrection")}`, amount: 1 }, { kind: "book", amount: 1 }, { kind: `prisoner:${unit("aurea")}`, amount: 1 }] },
    news: late, unit: { ...late, unitView: (real) => real && ({ ...real, record: unit("gabriel"), xp: 640, level: 7, level_label: rank(5), card: { ...cards()[2], id: real.id }, abilities: cards()[2].abilities.map((a) => a.id), enchantments: [enchant(31, "bless", 1, true), enchant(32, "heroism", 2, true), enchant(33, "warp-creature", 0, false)] }) },
    aim: { ...late, spellsView: (real) => ({ ...spells(real), casting: null, target: { decision: 508, spell: spell("prosperity"), rule: "own-city" } }) },
    city: { ...late, cityView: (real) => real && city(real) },
    outpost: { ...late, cityView: (real) => real && ({ ...real, outpost: true, houses: 4, buildings: [], enchantments: [], queue: [], builds: [], population: 0 }) },
    "enemy-city": { ...late, cityView: (real) => real && ({ ...city(real), mine: false, owner: 2, builds: [], queue: [], treasury: undefined, buy: null }) },
    battle: { ...late, battleView: () => field, battleInfo: () => info() },
  };
  const side = [["human-spearmen", "longbowmen", "paladins", "gabriel", "angel"], ["hell-hounds", "hell-hounds", "gargoyles", "chimeras", "berserkers", "efreet"]];
  const info = () => ({ battle: 77, is_city: false, city_block: null, city_buildings: [], auto: [false, false], wizard_cast_used: [false, false], wizard_mana: [12840, 866], wizard_skill: [86, 44], wizards: [window.mystMap.wizard(), 2], wall_cells: 0, field_size: [field.field.width, field.field.height], node_type: null, node_realm: null, terrain: 2,
    enchantments: [{ id: 1, record: spell("prayer"), caster: 1, side: 0 }, { id: 2, record: spell("chaos-surge"), caster: 2, side: 1 }],
    combatants: field.combatants.map((k) => { const record = unit(side[k.side][k.unit % 100]); const base = cards().find((x) => x.record === record) ?? cards()[1]; return { unit: k.unit, record, ammo: k.ammo, ranged: base.ranged, magic_ranged: false, hero: base.hero, hero_mana: base.hero ? 20 : 0, card: { ...base, id: k.unit, record } }; }),
    spells: ["bless", "healing", "holy-armor", "holy-weapon", "star-fires", "prayer", "raise-dead", "dispel-evil", "invulnerability", "lion-heart", "mass-healing", "true-light"].map((id, i) => ({ id: spell(id), base_cost: 8 + i * 4, cost: 12 + i * 6, needs_target: i % 3 !== 2, target_friendly: true, affordable: i < 9, realm: c("realm", "life") })) });
  const newField = () => {
    const [width, height] = [12, 10];
    const line = (s, x) => side[s].map((r, i) => { const k = cards().find((q) => q.record === unit(r)) ?? cards()[1]; return { unit: 700 + s * 100 + i, side: s, at: { x: x + (i % 2 ? (s ? 1 : -1) : 0), y: 2 + i }, moves: 2, waiting: false, done: false, figures: k.figures, wounds: 0, hits: k.hits, melee: k.melee, defence: k.defence, struck: false, ammo: k.ammo, enchantments: i === 2 ? [spell("bless")] : [] }; });
    const combatants = [...line(0, 3), ...line(1, 8)];
    return { battle: 77, x: 4, y: 4, field: { width, height, terrain: Array(width * height).fill(2), walls: Array(width * height).fill(0), gates: Array(width * height).fill(0) }, sides: [0, 1].map((s) => ({ seat: s, units: combatants.filter((k) => k.side === s).map((k) => k.unit) })), active: 0, turn: 3, combatants };
  };
  const event = (kind) => ({ kind, turn: 40, seq: "0", vis: "Public" });
  const emit = (kinds) => { for (const listen of core.replyListeners) listen({ t: "Ok", events: kinds.map(event), patches: [], seq: "0" }); };
  for (const name of ["decisions", "unitView", "cityView", "battleView", "battleInfo", "treasure", ...Object.keys(late)]) {
    if (own[name]) continue;
    own[name] = core[name].bind(core);
    core[name] = async (...args) => {
      const real = await own[name](...args).catch((e) => { if (scene?.[name]) return null; throw e; });
      return scene?.[name] ? scene[name](real, ...args) : real;
    };
  }
  // The core refuses what the scene only pretends: these get a made-up yes.
  const submit = core.submit.bind(core);
  let answer;
  core.submit = async (who, cmd) => {
    if (scene && cmd.t === "Parley") return { t: "Ok", events: [], patches: [], seq: "0" };
    if (!answer) return submit(who, cmd);
    const events = answer.map(event);
    answer = undefined;
    return { t: "Ok", events, patches: [], seq: "0" };
  };
  const me = () => window.mystMap.wizard();
  const report = [
    { t: "TurnStarted", turn: 40 }, { t: "PhaseRaised", phase: "core:phase/turnStart" },
  ];
  const tales = {
    global: () => [{ t: "GlobalCast", wizard: me(), spell: spell("noble-cause") }], ultimate: () => [{ t: "UltimateCastStarted", wizard: 2, spell: spell("spell-of-dominion") }],
    summon: () => [{ t: "SpellCastDone", wizard: me(), spell: c("spell", "call-champion") }], return: () => [{ t: "SpellCastDone", wizard: me(), spell: spell("rite-of-recall") }],
    conquest: () => [{ t: "CityCaptured", city: window.mystMap.pieces().cities[0].id, wizard: me(), razed: false, gold: 240n }, { t: "HookRaised", hook: "core:hook/fortressLost" }],
    win: () => [{ t: "GameEnded", wizard: me(), victory: true, score: 6420n, percent: 80n }], loss: () => [{ t: "GameEnded", wizard: me(), victory: false, score: 480n, percent: 6n }],
    "mastery-win": () => [{ t: "VictoryMagic", wizard: me() }, { t: "GameEnded", wizard: me(), victory: true, score: 7100n, percent: 88n }], "mastery-loss": () => [{ t: "VictoryMagic", wizard: 2 }, { t: "GameEnded", wizard: me(), victory: false, score: 900n, percent: 11n }],
  };
  window.mystStage = {
    ready: own.unitCards(seat, window.mystMap.pieces().units.filter((u) => u.mine).map((u) => u.id)).catch(() => []),
    labels: (list) => { ranks = list; },
    on(name) {
      scene = scenes[name];
      if (name === "battle") field = newField();
      const home = window.mystMap.pieces().cities.find((k) => k.mine);
      if (name === "research") emit([{ t: "ResearchPickRequired", wizard: me() }]);
      else if (name === "treasure") emit([{ t: "BattleStarted", battle: 5, x: 3, y: 3 }, { t: "BattleEnded", battle: 5, winner: me(), losses: [0, 3], casualties: [[], []], experience: [], fame: 1, gold: 0, mana: 0, items: 1 }]);
      else if (name === "news") emit([...report, { t: "BuildCompleted", city: home.id, item: c("building", "marketplace") }, { t: "CityGrew", city: home.id, population: 9 }, { t: "SpellCastDone", wizard: me(), spell: spell("prosperity") }, { t: "GlobalCast", wizard: 2, spell: spell("chaos-surge") }, { t: "WarDeclared", by: 2, on: me() }, { t: "EventChosen", turn: 40, event: c("event", "starfall"), victim: me() }, { t: "EnchantmentRemoved", enchantment: 3, wizard: me(), shortfall: true }]);
      else emit([]);
    },
    off() { scene = undefined; answer = undefined; },
    tell(name) { scene = late; emit(tales[name]()); },
    finish(name) {
      const won = name === "won";
      const last = field;
      scene = { ...scenes.battle, battleView: () => null, treasure: (_r, _s, plane) => (plane ? [] : [{ kind: "gold", amount: 250 }, { kind: "mana", amount: 180 }, { kind: `item:${items[1].record}`, amount: 1 }]) };
      const ended = { t: "BattleEnded", battle: last.battle, winner: won ? me() : 2, losses: won ? [2, 6] : [5, 2], casualties: [won ? ["human-spearmen", "longbowmen"].map(unit) : side[0].map(unit), side[1].slice(0, won ? 6 : 2).map(unit)], experience: won ? [[702, 12], [703, 12]] : [], fame: won ? 3 : -2, gold: won ? 120 : 0, mana: 0, items: won ? 1 : 0 };
      answer = [ended];
      return window.mystBattle.command({ t: "BattleAct", battle: last.battle, unit: 700, act: { k: "Done" } });
    },
  };
}
