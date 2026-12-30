// The high-detail set of unit models (docs/art/high-detail.md). A unit that is not here has only its ordinary model.
// A high model takes the place of the ordinary one at any moment, so it has the same joints and the same gait.
import { type ModelGeometry, Kit } from "../../kit";
import type { Finished } from "../finished";
import { highMenFine, swordsmenFine } from "../human-fine";
import { soldier } from "../soldier";
import { celestia } from "./celestia";
import { airElemental } from "./air-elemental";
import { airShip } from "./air-ship";
import { thalindra } from "./thalindra";
import { angel } from "./angel";
import { seraph } from "./seraph";
import { gideon } from "./gideon";
import { urgok } from "./urgok";
import { basilisk } from "./basilisk";
import { behemoth } from "./behemoth";
import { berserkers } from "./berserkers";
import { dain } from "./dain";
import { riven } from "./riven";
import { catapult } from "./catapult";
import { centaurs } from "./centaurs";
import { riftFiend } from "./rift-fiend";
import { chimeras } from "./chimeras";
import { cockatrices } from "./cockatrices";
import { colossus } from "./colossus";
import { deathKnights } from "./death-knights";
import { demon } from "./demon";
import { demonLord } from "./demon-lord";
import { shadowfang } from "./shadowfang";
import { djinn } from "./djinn";
import { dreadBat } from "./dread-bat";
import { emberWyverns } from "./ember-wyverns";
import { seaLeviathan } from "./sea-leviathan";
import { earthElemental } from "./earth-elemental";
import { efreet } from "./efreet";
import { seraphina } from "./seraphina";
import { starwardens } from "./starwardens";
import { claw } from "./claw";
import { fireElemental } from "./fire-elemental";
import { fireGiant } from "./fire-giant";
import { skyIsle } from "./sky-isle";
import { galley } from "./galley";
import { gargoyles } from "./gargoyles";
import { ghouls } from "./ghouls";
import { giantSpiders } from "./giant-spiders";
import { golem } from "./golem";
import { gorgons } from "./gorgons";
import { elderWyrm } from "./elder-wyrm";
import { earthWyrm } from "./earth-wyrm";
import { thorne } from "./thorne";
import { griffins } from "./griffins";
import { guardianSpirit } from "./guardian-spirit";
import { torvald } from "./torvald";
import { ironfists } from "./ironfists";
import { hellHounds } from "./hell-hounds";
import { horsebowmen } from "./horsebowmen";
import { hydra } from "./hydra";
import { pip } from "./pip";
import { javelineers } from "./javelineers";
import { longbowmen } from "./longbowmen";
import { magicSpirit } from "./magic-spirit";
import { cinder } from "./cinder";
import { manticores } from "./manticores";
import { titus } from "./titus";
import { minotaurs } from "./minotaurs";
import { lilith } from "./lilith";
import { morte } from "./morte";
import { enigma } from "./enigma";
import { nagas } from "./nagas";
import { shadowStalker } from "./shadow-stalker";
import { shadowblades } from "./shadowblades";
import { nightmares } from "./nightmares";
import { paladins } from "./paladins";
import { pegasai } from "./pegasai";
import { phantomBeast } from "./phantom-beast";
import { phantomWarriors } from "./phantom-warriors";
import { fenris } from "./fenris";
import { rangers } from "./rangers";
import { mordecai } from "./mordecai";
import { zephyr } from "./zephyr";
import { godfrey } from "./godfrey";
import { aurea } from "./aurea";
import { shadowDemons } from "./shadow-demons";
import { astrid } from "./astrid";
import { jin } from "./jin";
import { kiri } from "./kiri";
import { sirGawain } from "./sir-gawain";
import { skeletons } from "./skeletons";
import { stormDrake } from "./storm-drake";
import { slingers } from "./slingers";
import { sprites } from "./sprites";
import { shade } from "./shade";
import { ironBeetle } from "./iron-beetle";
import { mortar } from "./mortar";
import { stoneGiant } from "./stone-giant";
import { stormGiant } from "./storm-giant";
import { ren } from "./ren";
import { sylvi } from "./sylvi";
import { gabriel } from "./gabriel";
import { trireme } from "./trireme";
import { taro } from "./taro";
import { unicorns } from "./unicorns";
import { elara } from "./elara";
import { battleBears } from "./battle-bears";
import { warMammoths } from "./war-mammoths";
import { warTrolls } from "./war-trolls";
import { warlocks } from "./warlocks";
import { grom } from "./grom";
import { warship } from "./warship";
import { werewolves } from "./werewolves";
import { direRiders } from "./dire-riders";
import { wraiths } from "./wraiths";
import { wyvernRiders } from "./wyvern-riders";
import { vane } from "./vane";
import { vaelen } from "./vaelen";
import { zombies } from "./zombies";

const SWORDSMEN = swordsmenFine(2);
export const HIGH: Readonly<Record<string, Finished>> = {
  "human-swordsmen": { gait: SWORDSMEN.gait, build: (k, banner) => soldier(k, highMenFine(2), SWORDSMEN, banner) },
  "celestia": celestia,
  "air-elemental": airElemental,
  "air-ship": airShip,
  "thalindra": thalindra,
  angel,
  "seraph": seraph,
  "gideon": gideon,
  "urgok": urgok,
  basilisk,
  behemoth,
  berserkers,
  "dain": dain,
  "riven": riven,
  catapult,
  centaurs,
  "rift-fiend": riftFiend,
  chimeras,
  cockatrices,
  colossus,
  "death-knights": deathKnights,
  demon,
  "demon-lord": demonLord,
  "shadowfang": shadowfang,
  djinn,
  "dread-bat": dreadBat,
  "ember-wyverns": emberWyverns,
  "sea-leviathan": seaLeviathan,
  "earth-elemental": earthElemental,
  efreet,
  "seraphina": seraphina,
  "starwardens": starwardens,
  "claw": claw,
  "fire-elemental": fireElemental,
  "fire-giant": fireGiant,
  "sky-isle": skyIsle,
  galley,
  gargoyles,
  ghouls,
  "giant-spiders": giantSpiders,
  golem,
  gorgons,
  "elder-wyrm": elderWyrm,
  "earth-wyrm": earthWyrm,
  "thorne": thorne,
  griffins,
  "guardian-spirit": guardianSpirit,
  "torvald": torvald,
  "ironfists": ironfists,
  "hell-hounds": hellHounds,
  horsebowmen,
  hydra,
  "pip": pip,
  javelineers,
  longbowmen,
  "magic-spirit": magicSpirit,
  "cinder": cinder,
  manticores,
  "titus": titus,
  minotaurs,
  "lilith": lilith,
  "morte": morte,
  "enigma": enigma,
  nagas,
  "shadow-stalker": shadowStalker,
  "shadowblades": shadowblades,
  nightmares,
  paladins,
  pegasai,
  "phantom-beast": phantomBeast,
  "phantom-warriors": phantomWarriors,
  "fenris": fenris,
  rangers,
  "mordecai": mordecai,
  "zephyr": zephyr,
  "godfrey": godfrey,
  "aurea": aurea,
  "shadow-demons": shadowDemons,
  "astrid": astrid,
  "jin": jin,
  "kiri": kiri,
  "sir-gawain": sirGawain,
  skeletons,
  "storm-drake": stormDrake,
  slingers,
  sprites,
  "shade": shade,
  "iron-beetle": ironBeetle,
  "mortar": mortar,
  "stone-giant": stoneGiant,
  "storm-giant": stormGiant,
  "ren": ren,
  "sylvi": sylvi,
  "gabriel": gabriel,
  trireme,
  "taro": taro,
  unicorns,
  "elara": elara,
  "battle-bears": battleBears,
  "war-mammoths": warMammoths,
  "war-trolls": warTrolls,
  warlocks,
  "grom": grom,
  warship,
  werewolves,
  "dire-riders": direRiders,
  wraiths,
  "wyvern-riders": wyvernRiders,
  "vane": vane,
  "vaelen": vaelen,
  zombies,
};

/** The high model of a unit by its name (`skeletons`), or undefined if there is none yet. */
export function highModel(name: string, banner: number): ModelGeometry | undefined {
  const made = HIGH[name];
  if (!made) return undefined;
  const k = new Kit(made.gait, made.ghost);
  made.build(k, banner);
  return k.build();
}
