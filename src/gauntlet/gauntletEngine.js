import { clamp, isResourceGain } from "../gameConstants.js";
import { objectParticle } from "../playerLanguage.js";
import { advanceLogic, getHeatTier, getLogicBonus, getLogicDirection, LOGIC_DIRECTIONS, LOGIC_INITIAL, normalizeLogic } from "./logicStreak.js";
import { DEFAULT_RELIC_POOL, getSofteningRelic, HANDED_RELICS, handedSideOf, hasRelic, normalizeRelicIds, normalizeRelicWork, RELIC_EXTRA_COST, RELIC_OFFER_SIZE, RELIC_REROLL_COST, RELIC_SLOTS } from "./relics.js";
import {
  AFTERSHOCK_START,
  BLACKOUT_WALL_SHIFT,
  BREATHER_SECONDS,
  BREATHER_WALL,
  CARBON_COPY_HOLD,
  COLD_BLOOD_START,
  COLD_FEET_CHIPS,
  FRACTURE_RATE,
  HEAT_DEBT_GAUGE,
  HEAT_DEBT_SECONDS,
  HEAT_DEBT_SHARE,
  HEAT_SINK_SECONDS,
  HEAT_SINK_SHARE,
  INSURANCE_SHARE,
  KINETIC_GRIP_CHIPS,
  LOCK_DRAG,
  LOCK_DRAG_RULES,
  LOCK_PRESS_SECONDS,
  LOGIC_CAP,
  LOGIC_HOLD,
  OVERCLOCK_CHIPS,
  OVERCLOCK_STEP,
  OVERCLOCK_STREAK,
  PEAK_CASES,
  PEAK_CHIPS,
  PEAK_WALL,
  SCOUT_NARROW_REACH,
  SCOUT_NARROW_TRUST,
  SCOUT_REACH,
  SCOUT_SECONDS,
  SCOUT_TRUST,
  SEAL_BREAK_GAUGE,
  SILENCE_SECONDS,
  STEADY_LINE_COOL,
  TESTIMONY_SHARE,
  STEADY_LINE_SECONDS,
  STEADY_LINE_WALL,
  STAKE_LAYER_GAUGES,
  STRIKE_WAKE_CHIPS,
  WINDOW_SECONDS,
} from "./tableRules.js";
import { decisionWindowSeconds } from "./stakeClock.js";
import { IDLE_EROSION_PERCENT, isWallWeekRule, MARKET_SHOCK_BOARD, MARKET_SHOCK_WALL, MARKET_SHOCK_WOBBLE, normalizeWeekEdition, normalizeWeekRuleId, playsWallWeek, WALL_WEEK_FIRST, weekRuleHasDevice, weekRuleOverlay } from "./weeklyRules.js";
import { settleAudit } from "./auditRisk.js";
import { actOfCase, addRelicWork } from "./relicWork.js";
import { getStoryTilt } from "./storyTilt.js";
import { normalizePaid } from "./settlementPay.js";
import { normalizeRecordBuy } from "./recordBuy.js";
import { normalizeSideCarry } from "./sideCarry.js";
import { CASE_RULES_ON, caseRuleFor } from "./caseRules.js";
import { FINAL_ACT_CASES, FINAL_ACT_CHIPS, getClimbMoves, HEARING_STAKE_CUT, LATE_BILL_CHIPS, LATE_BILL_KEEP, MERGER_EIGHT, PASSED_DOWN_HARM, readSignWay, SIGN_LAST_CASE, SIGN_NAME_CHIPS, SIGN_NAME_WALL, SIGN_NAME_WALL_HIGH, SIGN_NAME_WALL_LOW, SIGN_TERMS_WALL_TWENTY_FOUR, SIGN_WAYS, TRAINED_ABOVE, TRAINED_BELOW, TRAINED_MIN_WIDTH, twistHasDevice } from "./actTwists.js";
import { COLD_BLOOD_WALL, listRefinable, NEXT_REROLL_COST, readRelicBoost, REFINE_COST, RELIC_BOOST_CAP } from "./relicsNext.js";
import { BEFORE_EIGHT_RULE, BEFORE_SEVEN_RULE, COIN_GAIN_KEYS, COIN_GAIN_WEIGHT, getHotCashMultiplier, HOT_CASH_BPM, isHotCash, isMarkNineOn, isMarkTwelveOn, readEdgeCash, withEdgeBonus, BREATH_GAUGE, BREATH_HOT_FROM, BREATH_HOT_GAUGE, BREATH_HOT_WALL, BREATH_SECONDS, BREATH_WALL, CHARGE_LEAK_GRACE, CHARGE_LEAK_STEP, EIGHT_RULE, isMarkEightOn, isRefineOn, isOpeningCase, METRONOME_HOLD, OPEN_BIG_CHIPS, OPEN_BIG_WALL, OPEN_WAYS, trialByDefault, EXPOSURE_HEAT, getCatchChance, getExposure, isMarkSevenOn, isNextOn, narrowTrustAt, NEXT_RULE, OLD_RULE, SEVEN_RULE, SIGN_CHIPS, SIGN_MARK, STEADY_NEXT } from "./nextTableRules.js";
import { countSkilledCashes } from "./skilledCashes.js";
import { getExposeCarry, getSteadyLine, getStrikeHotCap, getStrikeHotGauge, isMarkSixteenOn, STEADY_LINE_SIXTEEN } from "./nextTableRules.js";
import { getFrontPageStep, RULES_SEVENTEEN_MARK, runPlaysSeventeen, scoutPriceUnder, START_HEAT_DRAW } from "./nextTableRules.js";
import { runPlaysTwentyFour } from "./nextTableRules.js";
import { isMarkTwentyThreeOn, SHALLOW_BLACKOUT_CASES, SHALLOW_BLACKOUT_WALL } from "./nextTableRules.js";
import { getLogicCapFor, isMarkTwentyOn } from "./nextTableRules.js";
import { runPlaysThirtyFour, runPlaysThirtyThree, runPlaysThirtyTwo, runPlaysTwentyOne, runPlaysTwentySix } from "./nextTableRules.js";
import { blackoutWallAt, carbonHoldAt } from "./nextTableRules.js";
import { RULES_THIRTY_NINE_MARK } from "./nextTableRules.js";
import { CASCADE_MUTATION, CASCADE_MUTATION_TOP, describeLinkMade, getLinkShift, normalizeLinks } from "./cascadeRisk.js";
import mutationsCopy from "../copy/mutations.js";
import runLines from "../copy/runLines.js";
import { fill } from "../locale.js";

export { HOT_CASH_MULTIPLIER, PEAK_CASES, PEAK_CHIPS, PEAK_WALL, SEAL_BREAK_GAUGE } from "./tableRules.js";
export { decisionWindowSeconds, stakeTier } from "./stakeClock.js";

/**
 * The rules a window is played under when none are named: all of them. The
 * callers that know the case pass the case's own (`tableUnlocks.js`, a Set of
 * rule ids), and everything here only ever asks a set whether it `has` one.
 * The list itself is not imported: this module is in the chunk the start
 * screen loads to repair a save, and the list brings the prologues' copy.
 */
// The next rules (G1~G7, nextTableRules.js): this stand-in names neither mark, so it plays what the page plays.
const ALL_RULES = Object.freeze({ has: (id) => id !== NEXT_RULE && id !== OLD_RULE && id !== SEVEN_RULE && id !== BEFORE_SEVEN_RULE && id !== EIGHT_RULE && id !== BEFORE_EIGHT_RULE });

/**
 * The gauntlet: one hand of cards, one gauge, one wall you cannot see.
 *
 * A decision window is a bet. The player stakes a card, then either CASHES it
 * at the current multiplier or PUSHES for a bigger one. Every push adds a drawn
 * step of heat; the clock creeps heat in on its own. The wall sits somewhere in
 * a drawn band -- the band is on screen, the wall is not -- and the heartbeat is
 * the only honest instrument pointed at it. Reach the wall and the window busts:
 * the card resolves with none of its gains, the case pot is wiped, and the next
 * board is broken in the way this one went wrong.
 *
 * Everything here is pure and seeded. The live window and the balance script
 * draw the same walls and the same steps from the same seeds.
 */

/** Seconds of reading before the clock starts creeping heat into the gauge. */
export const READ_GRACE_SECONDS = 4;
export const GAUGE_MAX = 100;
const WALL_FLOOR = 38;
/**
 * The briefing before the table has a clock of its own. It is sized to what
 * the scene asks the player to read -- lead, body, case facts and question --
 * at an unhurried Korean reading pace, with a floor so a short scene still
 * lands. When it runs out the table opens on its own; the player can open it,
 * stake a card, or hold the clock, any time before that.
 *
 * The pace is ten characters a second and the ceiling 94 seconds (95 from
 * 2026-10-13 until 10-23, when the longest scene, c45_stories, lost its
 * opening time stamp and the twenty seconds above it moved down with it): the owner asked for ample reading time, and sixteen characters a
 * second was fast. Before that the pace was sixteen under a ceiling of 50, and
 * before that under one of 35, which cut 86 scenes short.
 *
 * At ten the season's scenes run from 22 seconds to 74 (160 to 686
 * characters; half are under 41 seconds, nine in ten under 54), so no scene
 * sits on the floor and none reaches the ceiling by itself. The twenty seconds
 * above the longest scene are what the changed rules of a bust add to its
 * page: two rules (97 characters) make it 84 seconds, and a bust by timeout
 * with a fractured axis (196) makes it 94. Only a page with more rules than
 * that on one of the longest scenes is cut -- eight rules there ask for 122.
 */
export const READING_MIN_SECONDS = 12;
export const READING_MAX_SECONDS = 94;
const READING_CHARS_PER_SECOND = 10;
const READING_SETTLE_SECONDS = 6;

/**
 * `breach` is every rule the page prints under the scene -- the PROTOCOL
 * BREACH panel, the rules the board carries and a case's introduction of its
 * new ones -- each printed as a label, a title and a sentence. They
 * are read on the same page against the same clock, and until 2026-10-08 they
 * were not counted -- the page that follows a bust carried the most text and
 * the clock of the scene alone. The ceiling is the same.
 */
export function getReadingSeconds(node = {}, breach = []) {
  const rules = breach.flatMap((rule) => [rule?.label, rule?.title, rule?.text]);
  const page = [node.lead, node.text, node.question, ...(node.memo ?? []), ...rules].filter(Boolean).join("");
  const seconds = Math.round(READING_SETTLE_SECONDS + readingUnits(page) / READING_CHARS_PER_SECOND);
  return Math.max(READING_MIN_SECONDS, Math.min(READING_MAX_SECONDS, seconds));
}

/**
 * A page in Korean characters, the unit the clock was set in (10 a second). A
 * page with Hangul is counted as it always was. A page in another language
 * is counted by what carries the same sentence there, measured over all 1,129
 * scenes on 2026-10-28: an English word is about two Korean characters
 * (404,156 characters to 202,791 words), a Japanese character about 0.89
 * (112,090 to 126,138 over the 326 it had). Counted by characters, an English
 * page took 2.4 times the Korean clock and 27 of 56 scenes hit the ceiling.
 */
const HANGUL = /[가-힣]/;
const KANA = /\p{Script=Hiragana}|\p{Script=Katakana}/u;
const WORD = /[A-Za-z0-9][A-Za-z0-9’'.,:%-]*/g;
const KOREAN_PER_WORD = 2;
const KOREAN_PER_JAPANESE = 0.89;

export function readingUnits(page) {
  const chars = page.replace(/\s+/g, "").length;
  if (!page || HANGUL.test(page)) return chars;
  if (KANA.test(page)) return chars * KOREAN_PER_JAPANESE;
  return (page.match(WORD)?.length ?? 0) * KOREAN_PER_WORD;
}

export const BASE_SCHEMA = Object.freeze({
  seconds: WINDOW_SECONDS,
  wallMin: 56,
  wallMax: 92,
  stepMin: 7,
  stepMax: 15,
  creep: 0.5,
  startGauge: 0,
  chipsScale: 1,
  faceDown: false,
  sedated: false,
  sealHighest: false,
  fracturedAxis: null,
  fractureRate: FRACTURE_RATE,
  sealBreak: SEAL_BREAK_GAUGE,
  mutations: [],
  // The relics this board was dealt with. Kept on the board, not only on the
  // run, so equipping one re-deals the rules once and never twice.
  relics: [],
  // The stake clock (stakeClock.js): `seconds` is the clock under the second
  // stake layer, and each layer above it takes STAKE_CLOCK_CUT. On the board
  // so a run saved, and a window recorded, before 2026-11-05 -- which has no
  // such key -- keeps the flat clock it was played under (`normalizeSchema`).
  stakeClock: true,
});

const round2 = (value) => Math.round(value * 100) / 100;
/**
 * Halves round away from zero on both sides. `Math.round` sends -7.5 to -7 and
 * 7.5 to 8, so a fractured trust -5 was billed -7 while a fatigue +5 was billed
 * 8, and a falling 사람 피해 rode the heat one point short of a rising 믿음.
 */
const roundAway = (value) => Math.sign(value) * Math.round(Math.abs(value));

export function hashSeed(seed) {
  let hash = 2166136261;
  for (const character of String(seed)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A uniform [0, 1) from a string seed. */
export function seededUnit(seed) {
  let value = hashSeed(seed) || 1;
  value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
  value ^= value >>> 15;
  value = Math.imul(value, 2246822519) >>> 0;
  value ^= value >>> 13;
  return (value >>> 0) / 4294967296;
}

export function drawWall(schema, seed) {
  const { wallMin, wallMax } = normalizeSchema(schema);
  return wallMin + Math.floor(seededUnit(`wall:${seed}`) * (wallMax - wallMin + 1));
}

export function drawStep(schema, seed, pushIndex) {
  const { stepMin, stepMax } = normalizeSchema(schema);
  return stepMin + Math.floor(seededUnit(`step:${seed}:${pushIndex}`) * (stepMax - stepMin + 1));
}

/**
 * The pot multiplier doubles every 11 points of heat: x1 cold, x44 at 60, x199
 * at 84. The smallest push (7) is worth x1.55 on its own, so every press
 * visibly buys something -- and every press is visibly more to lose.
 */
const DOUBLING_HEAT = 11;

export function getMultiplier(gauge) {
  const raw = Math.pow(2, clamp(Number(gauge) || 0, 0, GAUGE_MAX) / DOUBLING_HEAT);
  if (raw >= 100) return Math.round(raw);
  return raw >= 10 ? Math.round(raw * 10) / 10 : Math.round(raw * 100) / 100;
}

/**
 * What heat does to the card's own resource gains. Damped on purpose: the pot is
 * the exponential reward, the resources are the story, and a x26 trust swing
 * would end the story in one card.
 */
export function getResourceMultiplier(gauge) {
  return round2(1 + (clamp(Number(gauge) || 0, 0, GAUGE_MAX) / GAUGE_MAX) * 1.5);
}

/**
 * 0 far from the wall, 1 touching it. The stage feeds it the window's *tell*
 * wall -- the real wall plus a seeded error of up to TELL_ERROR -- so the
 * heartbeat is an instrument, not an answer key. `npm run check:pressure`
 * measures it: at 8 the best heartbeat policy banked 80% of what a player who
 * could see the wall banks, at 18 it banks 57% and still beats every blind
 * policy by half again.
 */
/** How far from the wall the heartbeat starts to hear it. */
const TELL_SPAN = 44;

export function getCloseness(gauge, wall) {
  return clamp(1 - ((Number(wall) || GAUGE_MAX) - (Number(gauge) || 0)) / TELL_SPAN, 0, 1);
}

/**
 * The pulse. Two things raise it and only one of them is secret.
 *
 * The tell reads the (noisy) wall. Under it sits a floor built from what the
 * player can already see -- the heat on the gauge and the time gone from the
 * clock -- so a hot gauge or a late window always races, whatever the tell
 * says, and an idle window no longer sits at a resting 60 while it runs out.
 * The floor carries no information about the wall, so it cannot turn the
 * heartbeat into an answer key; `check:pressure` holds that.
 */
export function getHeartbeatBpm(gauge, wall, sedated = false, urgency = 0) {
  const heat = clamp(Number(gauge) || 0, 0, GAUGE_MAX) / GAUGE_MAX;
  const late = clamp(Number(urgency) || 0, 0, 1);
  const floor = 60 + heat * heat * 94 + late * late * 50;
  const tell = sedated ? 88 : 60 + Math.pow(getCloseness(gauge, wall), 1.35) * 124;
  return Math.round(Math.min(190, Math.max(tell, floor)));
}

export function normalizeSchema(value) {
  const source = value && typeof value === "object" ? value : {};
  const schema = { ...BASE_SCHEMA };
  for (const key of ["seconds", "wallMin", "wallMax", "stepMin", "stepMax", "creep", "startGauge", "chipsScale", "fractureRate", "sealBreak"]) {
    // A rule the save holds as null takes the default: `Number(null)` is 0,
    // and a 0-second board clamped to the shortest clock is not what was saved.
    if (source[key] === null || source[key] === undefined) continue;
    const numeric = Number(source[key]);
    if (Number.isFinite(numeric)) schema[key] = numeric;
  }
  for (const key of ["faceDown", "sedated", "sealHighest"]) {
    if (typeof source[key] === "boolean") schema[key] = source[key];
  }
  // Absent, not defaulted: a board that does not say it has the stake clock
  // was dealt before it (a save, a replay record), and runs the flat clock.
  schema.stakeClock = source.stakeClock === true;
  schema.fracturedAxis = typeof source.fracturedAxis === "string" ? source.fracturedAxis : null;
  schema.mutations = Array.isArray(source.mutations)
    ? source.mutations.filter((id) => typeof id === "string").slice(0, 8)
    : [];
  schema.seconds = clamp(Math.round(schema.seconds), 12, 60);
  schema.wallMin = clamp(Math.round(schema.wallMin), WALL_FLOOR, 96);
  schema.wallMax = clamp(Math.round(schema.wallMax), schema.wallMin, 98);
  schema.stepMin = clamp(Math.round(schema.stepMin), 1, 30);
  schema.stepMax = clamp(Math.round(schema.stepMax), schema.stepMin, 40);
  schema.creep = clamp(schema.creep, 0, 4);
  schema.startGauge = clamp(Math.round(schema.startGauge), 0, schema.wallMin - 8);
  schema.chipsScale = clamp(schema.chipsScale, 0.25, 4);
  schema.fractureRate = clamp(schema.fractureRate, 1, 2);
  // Priority 33, held here because every board ends here: one push from just
  // under the seal must not be able to reach the lowest wall. It used to hold
  // only by the modifiers happening to leave room, and HIGH ROLLER's closer wall
  // under OVERCLOCK and STRIKE WAKE's wider push left none (29 + 24 against a
  // wall that can sit at 52). The seal opens earlier on such a board; the push
  // and the wall stay what their rules made them.
  schema.sealBreak = clamp(Math.round(schema.sealBreak), 0, Math.min(SEAL_BREAK_GAUGE, Math.max(0, schema.wallMin - schema.stepMax)));
  schema.relics = normalizeRelicIds(source.relics);
  // G3: LOCK shut on this board (the streak carried in already fills its cap); only ever written when true.
  if (source.lockShut === true) schema.lockShut = true;
  // G5 2막 뒤늦은 청구서 (actTwists.js): HEAT DEBT took LATE_BILL_KEEP of the heat; only ever written when true.
  if (source.lateBill === true) schema.lateBill = true;
  // G15: the heat the BUST before this board went at, under the next rules; only ever written when set.
  if (Number.isFinite(source.bustHeat) && source.bustHeat > 0) schema.bustHeat = clamp(Math.round(source.bustHeat), 0, GAUGE_MAX);
  // G22 (RULES_MARK 8): the BUST before this board went at BREATH_HOT_FROM or over, so 숨 고르기 moves the wall BREATH_HOT_WALL; only ever written when true.
  if (source.breathHot === true) schema.breathHot = true;
  // G23 (RULES_MARK 8): the case was opened big; only ever written when true.
  if (source.openBig === true) schema.openBig = true;
  // G27 (trial only): a full charge leaks on this board; only ever written when true.
  if (source.chargeLeak === true) schema.chargeLeak = true;
  // G18 (RULES_MARK 7): a short clock's board, where a LOCK press takes LOCK_DRAG of its clock; only ever written when true.
  if (source.lockDrag === true) schema.lockDrag = true;
  // 11-f (RULES_MARK 21): the hearing's cut a stake tier (stakeClock.js); only ever written when set.
  if (Number.isFinite(source.stakeCut) && source.stakeCut >= 0) schema.stakeCut = clamp(Math.round(source.stakeCut), 0, 10);
  // 12-a (RULES_MARK 23): a shallow BLACKOUT's board, the wall only (`SHALLOW_BLACKOUT_WALL`); only ever written when true.
  if (source.shallowBlackout === true) schema.shallowBlackout = true;
  // 20-a (RULES_MARK 37): how much closer a BLACKOUT board's wall came when not BLACKOUT_WALL_SHIFT; only ever written then.
  if (Number.isFinite(source.blackoutWall) && source.blackoutWall > 0 && source.blackoutWall !== BLACKOUT_WALL_SHIFT) schema.blackoutWall = clamp(Math.round(source.blackoutWall), 1, 20);
  // G5 4막 학습된 벽: the band stood around the last cash's heat (`getTrainedBand`); only ever written when true.
  if (source.trained === true) schema.trained = true;
  // G5 6막 진술 고정: the stance the case's first cash put on record; only ever written when set.
  if (FOCUS_MODES.includes(source.stanceLocked)) schema.stanceLocked = source.stanceLocked;
  // G31 (RULES_MARK 9): the heartbeat's error the case's 피로 dealt (storyTilt.js); only ever written when set.
  if (Number.isFinite(source.tellError) && source.tellError > 0) schema.tellError = clamp(Math.round(source.tellError), 1, 30);
  // 9-a (RULES_MARK 17): the most a window's own start heat may add (`getStartHeat`); only ever written when set.
  if (Number.isFinite(source.startDraw) && source.startDraw > 0) schema.startDraw = clamp(Math.round(source.startDraw), 1, START_HEAT_DRAW);
  return schema;
}

/**
 * 9-a (RULES_MARK 17): the heat a window's own start adds to its board's
 * `startGauge`, 0 to the board's `startDraw` from the seed, as far as the
 * board's lowest wall less 8 lets it (`normalizeSchema`'s cap on the start).
 * 0 on a board dealt without it (before 17, a story case). The replay and the
 * server's recheck deal it again from the record's board and seed.
 */
export function getStartHeat(schema, seed) {
  const board = normalizeSchema(schema);
  if (!board.startDraw) return 0;
  const drawn = Math.floor(seededUnit(`start:${seed}`) * (board.startDraw + 1));
  return Math.max(0, Math.min(drawn, board.wallMin - 8 - board.startGauge));
}

/** The heat a window opens at: its board's start and the window's own (`getStartHeat`). */
export const getOpeningGauge = (schema, seed) => normalizeSchema(schema).startGauge + getStartHeat(schema, seed);

/* ------------------------------------------------------------------ cards */

/**
 * The id the table gives 판을 다시 짠다, and what it is worth before heat.
 *
 * The card is not dealt from the scene's hand -- it is the one card every scene
 * has -- so it needs an id the hand cannot collide with. It was the bare string
 * "__wild__" spelled out in four places in the stage and one in the briefing.
 */
export const REFRAME_CARD_ID = "__reframe__";
const WILD_CARD_CHIPS = 24;

/** Chips: what a card is worth before heat. The sum of what it gains. */
export function getCardChips(choice, schema = BASE_SCHEMA, rules = undefined) {
  if (choice?.type === "reframe") return Math.round(WILD_CARD_CHIPS * normalizeSchema(schema).chipsScale);
  const effect = choice?.effect ?? {};
  // G29 (RULES_MARK 9): 자본 and 시간 gains weigh COIN_GAIN_WEIGHT, the rest ×2.
  const coin = isMarkNineOn(rules) ? COIN_GAIN_WEIGHT : 2;
  const gains = Object.entries(effect)
    .filter(([key, value]) => isResourceGain(key, value))
    .reduce((sum, [key, value]) => sum + Math.abs(value) * (COIN_GAIN_KEYS.includes(key) ? coin : 2), 0);
  if (schema === BASE_SCHEMA_RAW) return 10 + gains;
  return Math.max(5, Math.round((10 + gains) * normalizeSchema(schema).chipsScale));
}
/** `getCardChips` on this board returns the chips before scale and rounding (`getSealedCardId`). */
const BASE_SCHEMA_RAW = Object.freeze({ raw: true });

/** What the card burns, with the fractured axis billed half again. */
export function getCardBurn(choice, schema = BASE_SCHEMA) {
  const { fracturedAxis, fractureRate } = normalizeSchema(schema);
  const costs = Object.entries(applyFracture(choice?.effect ?? {}, fracturedAxis, fractureRate))
    .filter(([key, value]) => value !== 0 && !isResourceGain(key, value))
    .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a));
  if (!costs.length) return null;
  const [key, value] = costs[0];
  return { key, value, fractured: key === fracturedAxis };
}

function applyFracture(effect, fracturedAxis, rate = FRACTURE_RATE) {
  if (!fracturedAxis) return { ...effect };
  return Object.fromEntries(
    Object.entries(effect).map(([key, value]) =>
      key === fracturedAxis && value !== 0 && !isResourceGain(key, value) ? [key, roundAway(value * rate)] : [key, value],
    ),
  );
}

/** The card a sealed hand locks: the richest one. Ties go to the earlier card. */
export function getSealedCardId(choices = [], schema = BASE_SCHEMA, rules = undefined) {
  const normalized = normalizeSchema(schema);
  if (!normalized.sealHighest) return null;
  const playable = choices.filter((choice) => choice && choice.type !== "reframe");
  if (playable.length < 2) return null;
  // G29 (RULES_MARK 9): the coin weight's quarter points round differently on boards of another chipsScale (the run's
  // board and the window's, under 8막's signature), so the richest card is read off the chips before scale and rounding.
  const worth = isMarkNineOn(rules) ? (choice) => getCardChips(choice, BASE_SCHEMA_RAW, rules) : (choice) => getCardChips(choice, normalized, rules);
  let best = playable[0];
  for (const choice of playable) {
    if (worth(choice) > worth(best)) best = choice;
  }
  return best.id;
}

/**
 * The effect a resolved card actually applies. Gains ride the heat; costs on
 * the fractured axis are billed half again; a bust strips every gain and keeps
 * every cost, which is the entire shape of losing. `scouted` is whether the
 * window spent its look (B1): SCOUT_TRUST of 믿음 comes off after everything
 * else -- unmultiplied, unfractured, and on a bust like any other cost.
 * `narrowed` is the second look (B1, 11-18): SCOUT_NARROW_TRUST more, billed the same way.
 * `scoutTrust` is the first look's price, SCOUT_TRUST but under RULES_MARK 7 (G13, `scoutTrustAt`).
 */
export function applyGauntletEffect(effect = {}, { outcome = "cash", gauge = 0, fracturedAxis = null, fractureRate = FRACTURE_RATE, focusMultiplier = 1, scouted = false, narrowed = false, narrowTrust = SCOUT_NARROW_TRUST, scoutTrust = SCOUT_TRUST } = {}) {
  const fractured = applyFracture(effect, fracturedAxis, fractureRate);
  const multiplier = getResourceMultiplier(gauge) * Math.max(1, Number(focusMultiplier) || 1);
  const priced = Object.fromEntries(
    Object.entries(fractured).map(([key, value]) => [key, isResourceGain(key, value) ? (outcome === "bust" ? 0 : roundAway(value * multiplier)) : value]),
  );
  // G2: under the next rules the second look's price climbs within a case (`narrowTrustAt`), and the verdict carries it.
  // G13 (RULES_MARK 7): so does the first look's (`scoutTrustAt`).
  const looks = scouted ? Math.max(0, Number(scoutTrust) || 0) + (narrowed ? Math.max(0, Number(narrowTrust) || 0) : 0) : 0;
  return looks ? { ...priced, trust: (priced.trust ?? 0) - looks } : priced;
}

export const BUST_EFFECT = Object.freeze({ trust: -6, legitimacy: -6, fatigue: 8, time: -4 });
const PASSED_DOWN_EFFECT = Object.freeze({ ...BUST_EFFECT, humanCost: PASSED_DOWN_HARM });

/**
 * What a BUST costs, read off its verdict or its log entry's `threshold`:
 * `BUST_EFFECT`, and under G5 1막 떠넘겨진 손실 (`passedDown`, the case's twist
 * kept part of the pot) 사람 피해 `PASSED_DOWN_HARM` on top.
 */
export const getBustEffect = (bust) => (bust?.passedDown === true ? PASSED_DOWN_EFFECT : BUST_EFFECT);

/* ----------------------------------------------------------------- hand */

/**
 * What the hand adds to a pot: the logic streak (logicStreak.js) and LOCK.
 *
 * Neither moves the wall or the step. The odds stay the heartbeat's business
 * and `check:pressure` holds that a hand that plays for the streak busts
 * exactly as often as one that does not.
 *
 * No press is graded. The one number left from the table that graded them
 * (until 2026-10-10) is the `groove` a window put down in that build still
 * holds: it is paid as it was shown (`getHandBonus`), each of its points
 * adding this much, up to x1.5 (the hand's cap when it was shown, kept when
 * the streak's cap rose on 2026-10-16). No window earns one now.
 */
const GROOVE_RATE = 0.03;
const GROOVE_CEILING = 0.5;
export const FOCUS_MAX = 100;
const FOCUS_GAIN = 13;
export const FOCUS_MODES = Object.freeze(["strike", "steady", "expose"]);

const FOCUS_MODE_PROFILES = Object.freeze({
  strike: { label: "STRIKE", gainScale: 1.15, potRate: 1.15, resourceRate: 0.32, relief: 0 },
  steady: { label: "STEADY", gainScale: 0.9, potRate: 0.62, resourceRate: 0.34, relief: 2 },
  expose: { label: "EXPOSE", gainScale: 1, potRate: 0.78, resourceRate: 0.72, relief: 0 },
});

function getGrooveBonus(groove) {
  return round2(1 + Math.min(GROOVE_CEILING, Math.max(0, Number(groove) || 0) * GROOVE_RATE));
}

function normalizeFocusMode(value) {
  return FOCUS_MODES.includes(value) ? value : "strike";
}

export function getFocusModeProfile(mode, next = false) {
  const profile = FOCUS_MODE_PROFILES[normalizeFocusMode(mode)];
  // G3: STEADY a little weaker under the next rules.
  return next && profile === FOCUS_MODE_PROFILES.steady ? STEADY_PROFILE_NEXT : profile;
}
const STEADY_PROFILE_NEXT = Object.freeze({ ...FOCUS_MODE_PROFILES.steady, ...STEADY_NEXT });

/**
 * One LOCK press: the charge it leaves and how far it cools the gauge: the
 * same for every press, and a little more for each press before it in the
 * window.
 */
export function scoreFocus({ focus = 0, focusCombo = 0, focusMode = "strike" } = {}, next = false) {
  const profile = getFocusModeProfile(focusMode, next);
  const presses = Math.max(0, Math.trunc(Number(focusCombo) || 0)) + 1;
  const gained = Math.round((FOCUS_GAIN + Math.min(12, presses * 2)) * profile.gainScale);
  return { focus: clamp(Math.round(Number(focus) || 0) + gained, 0, FOCUS_MAX), focusCombo: presses, focusRelief: profile.relief };
}

/**
 * What the hand can add to a pot, the streak and LOCK together: the streak's
 * own cap. LOCK used to multiply on top with no ceiling of its own -- STRIKE
 * at full charge was x2.15 -- and `check:pressure`, which had only ever played
 * hands that never locked, measured a hand that locked at 3.5 times the best
 * listening policy and nearly twice a player who could see the wall. The
 * stances still differ in how fast they reach the cap, in what they do to the
 * card's resources, and in the board they carry forward.
 *
 * On 2026-10-16 the streak's cap rose past one push (x1.5 was 6.4 points of
 * heat, the smallest push 7) and LOCK's did not: LOCK lifts the pot to
 * `LOCK_CAP` and no further, so a streak at or past it is paid the streak and
 * LOCK adds nothing. Measured with LOCK under the streak's cap, a hand that
 * locked with no streak banked more than a player who sees the wall.
 */
export const HAND_CAP = 1 + LOGIC_CAP;
export const LOCK_CAP = 1.5;

/**
 * `streak` is the logic streak the pot is paid on: the streak after this
 * window's card. `groove` is what a window put down before 2026-10-10 can
 * still hold (`SUSPENDED_WINDOW_NUMBERS`). The larger of the two is paid, so
 * the pot that window's player saw does not shrink; every other window holds
 * none.
 */
export function getHandBonus(groove, focus, mode = "strike", streak = 0, { next = false, gauge = 0, rules = undefined, logicCap = LOGIC_CAP } = {}) {
  // 11-a (RULES_MARK 20): `logicCap`, where the streak stops (nextTableRules.js `getLogicCapFor`); LOCK still lifts it to its own cap.
  const logic = Math.max(getLogicBonus(streak, { cap: logicCap }), getGrooveBonus(groove));
  return round2(Math.min(HAND_CAP, Math.max(logic, Math.min(getLockCap(mode, gauge, next, rules), logic * getFocusBonus(focus, mode, next).pot))));
}

/**
 * How far LOCK may lift a pot: LOCK_CAP, and under the next rules (G3) STRIKE
 * cashed at STRIKE_HOT_GAUGE or hotter may lift it to STRIKE_HOT_CAP
 * (×1.6 from RULES_MARK 16, G53: nextTableRules.js `getStrikeHotCap` under `rules`;
 * from RULES_MARK 22, 12-c, at heat 56: `getStrikeHotGauge`).
 */
export function getLockCap(mode, gauge = 0, next = false, rules = undefined) {
  return next && normalizeFocusMode(mode) === "strike" && (Number(gauge) || 0) >= getStrikeHotGauge(rules) ? getStrikeHotCap(rules) : LOCK_CAP;
}

/** G3: the streak a board is dealt with already fills LOCK's cap, so LOCK is shut on it (a rule, not a display). */
// 11-a (RULES_MARK 20): read on the streak's count against the full cap, as before 20: a streak of 8 or more
// shuts LOCK whether it was held or switched, so a held streak at x1.3 is not lifted back by LOCK (check:pressure 12-02).
function isLockShutBy(streak) {
  return getLogicBonus(streak) >= LOCK_CAP;
}

export function getFocusBonus(focus, mode = "strike", next = false) {
  const charge = clamp(Number(focus) || 0, 0, FOCUS_MAX) / FOCUS_MAX;
  const profile = getFocusModeProfile(mode, next);
  return {
    mode: normalizeFocusMode(mode),
    label: profile.label,
    resource: round2(1 + charge * profile.resourceRate),
    pot: round2(1 + charge * profile.potRate),
    tier: charge >= 1 ? "deadeye" : charge >= 0.7 ? "locked" : charge >= 0.35 ? "traced" : "loose",
  };
}

export const STANCE_MASTERY_GOAL = 3;
const EMPTY_STANCE_MASTERY = Object.freeze({ strike: 0, steady: 0, expose: 0 });

function normalizeStanceMastery(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return FOCUS_MODES.reduce((mastery, mode) => {
    mastery[mode] = clamp(Math.trunc(Number(source[mode]) || 0), 0, 99);
    return mastery;
  }, {});
}

/** The charge a cash has to hold for its stance to count: toward mastery, and into the next board. */
export const STANCE_CHARGE = 70;

function earnedStance(mode, charge, hits, outcome) {
  return outcome === "cash" && FOCUS_MODES.includes(mode) && charge >= STANCE_CHARGE && hits > 0;
}

function advanceStanceMastery(mastery, { outcome, focusMode = "strike", focusCharge = 0, focusHits = 0 } = {}) {
  const next = normalizeStanceMastery(mastery);
  const mode = normalizeFocusMode(focusMode);
  if (earnedStance(mode, focusCharge, focusHits, outcome)) next[mode] += 1;
  return next;
}

export function getStanceMasteryProfile(mastery) {
  const state = normalizeStanceMastery(mastery);
  const leader = FOCUS_MODES.reduce((best, mode) => (state[mode] > state[best] ? mode : best), "strike");
  return {
    ...state,
    leader,
    total: FOCUS_MODES.reduce((sum, mode) => sum + state[mode], 0),
    mastered: FOCUS_MODES.filter((mode) => state[mode] >= STANCE_MASTERY_GOAL),
  };
}

/* --------------------------------------------------------------- window */

export const TELL_ERROR = 18;

/** The heartbeat's lie for a board dealt from `seed`: up to `error` (TELL_ERROR, or the board's own under G31's tilt) either way. */
export function drawTellOffset(seed, error = TELL_ERROR) {
  return Math.round((seededUnit(`tell:${seed}`) * 2 - 1) * error);
}

/** A clock scale as a window keeps it: 1 (the board's own clock) to 4 times slower. */
function normalizeTimeScale(value) {
  const scale = Number(value);
  return Number.isFinite(scale) ? clamp(scale, 1, 4) : 1;
}

/** The ways a window can bust on the table, as a hold written at closure records them. */
const CLOSED_CAUSES = new Set(["push", "creep", "timeout"]);
/**
 * Every way a window closes, as a verdict names it: the cash, the busts the
 * table deals -- a push into the wall, the clock's heat reaching it, the clock
 * running out -- and a bet walked away from. Whatever tells the player why
 * reads this list, so a cause added here without a sentence fails a test
 * instead of borrowing another's. (A log written before 2026-10-10 can name
 * one more, "focus"; the readout keeps its sentence and nothing deals it.)
 */
export const VERDICT_CAUSES = Object.freeze(["cash", ...CLOSED_CAUSES, "abandon"]);

export function createWindow({ schema = BASE_SCHEMA, seed = "0", abandoned = false, closedAs = null, resume = null } = {}) {
  const normalized = normalizeSchema(schema);
  const window = {
    seed: String(seed),
    schema: normalized,
    wall: drawWall(normalized, seed),
    tellOffset: drawTellOffset(seed, normalized.tellError ?? TELL_ERROR),
    // 9-a (RULES_MARK 17): and the window's own start heat, shown before the first push (`startHeat`).
    gauge: normalized.startGauge + getStartHeat(normalized, seed),
    startHeat: getStartHeat(normalized, seed),
    pushes: 0,
    lastStep: 0,
    elapsed: 0,
    selectedId: null,
    status: "live",
    cause: null,
    focus: 0,
    // G5 6막 진술 고정: a board dealt on record opens in the recorded stance.
    focusMode: normalized.stanceLocked ?? "strike",
    focusCombo: 0,
    maxFocusCombo: 0,
    focusHits: 0,
    // How many times slower than the board's clock this window has been run,
    // at its slowest (the table-time comfort setting). It is the window's, and
    // it is saved with a window put down: the setting itself can be changed on
    // the intro between leaving a window and cashing it, and the ranking's
    // "played with a slower clock" mark used to read the setting at the cash.
    timeScale: 1,
    // SCOUT has been spent on this window (`getWindowBand`): once a window,
    // and `narrowed` the second look that halves the band (B1, 11-18).
    scouted: false,
    narrowed: false,
  };
  // A window the player put down on purpose -- saved and left, or hid the tab --
  // picks up exactly where it stood. The wall and the tell are dealt from the
  // seed again, never read from the save, so a suspended window cannot carry a
  // different wall in with it; only the player's own progress is restored.
  if (resume) return resumeWindow(window, resume);
  // A window the player touched and then walked away from -- a reload, a tab
  // closed mid-bet -- is settled as a bust. Otherwise F5 undoes the wall.
  // The gauge stays where the window opened: an abandoned window must not
  // print the wall it was hiding, or a second tab becomes a way to read it.
  // A window that had already bust when the page went away (`closedAs`) comes
  // back the same way, and keeps what it bust on: running out the clock still
  // deals SILENCE, whether or not the page was reloaded under the slam.
  return abandoned ? { ...window, status: "bust", cause: "abandon", closedAs: CLOSED_CAUSES.has(closedAs) ? closedAs : null } : window;
}

/**
 * `groove` is not earned by any window now. One put down before 2026-10-10
 * can hold it, and it is still read when that window is paid (`getHandBonus`).
 */
const SUSPENDED_WINDOW_NUMBERS = ["gauge", "pushes", "lastStep", "elapsed", "groove", "focus", "focusCombo", "maxFocusCombo", "focusHits", "timeScale", "chargedAt", "chargedFocus", "leakFocus"];

/**
 * The part of a live window worth keeping when the player puts it down: their
 * progress, never the wall. Tied to the run's window index, so a suspension
 * left in a save stops meaning anything the moment that window settles.
 */
function normalizeSuspendedWindow(value, windowIndex) {
  if (!value || typeof value !== "object" || typeof value.seed !== "string" || !value.seed) return null;
  if (Number(value.windowIndex) !== windowIndex) return null;
  const source = value.window && typeof value.window === "object" ? value.window : {};
  const window = {};
  for (const key of SUSPENDED_WINDOW_NUMBERS) {
    const numeric = Number(source[key]);
    if (Number.isFinite(numeric)) window[key] = numeric;
  }
  window.selectedId = typeof source.selectedId === "string" ? source.selectedId.slice(0, 200) : null;
  window.focusMode = normalizeFocusMode(source.focusMode);
  // The look is kept, never the band it drew: that is dealt from the seed again.
  window.scouted = source.scouted === true;
  // The second look (B1, 11-18), kept only when spent: a save's shape is as it was otherwise.
  if (window.scouted && source.narrowed === true) window.narrowed = true;
  // G7, only when pressed.
  if (source.breathed === true) window.breathed = true;
  // The presses so far, so the trail goes on after the resume (windowTrail.js);
  // without them the window leaves no replay record. A trail edited in the
  // save is the server checker's to find, not this one's.
  if (Array.isArray(source.trail) && source.trail.length <= 200) window.trail = source.trail;
  return { seed: value.seed.slice(0, 200), windowIndex, window };
}

/** What `normalizeSuspendedWindow` keeps of a live window, ready to save. */
export function suspendWindow(window, windowIndex) {
  if (!window || window.status !== "live") return null;
  return normalizeSuspendedWindow({ seed: window.seed, windowIndex, window }, windowIndex);
}

function resumeWindow(window, resume) {
  const restored = { ...window };
  for (const key of SUSPENDED_WINDOW_NUMBERS) {
    if (Number.isFinite(resume[key])) restored[key] = Math.max(0, resume[key]);
  }
  restored.pushes = Math.trunc(restored.pushes);
  // Progress is clamped under the wall and the clock: a resumed window is always
  // still live, and the first tick or push decides it the way it would have.
  restored.gauge = clamp(restored.gauge, 0, Math.max(0, window.wall - 0.01));
  restored.elapsed = clamp(restored.elapsed, 0, Math.max(0, decisionWindowSeconds(restored.gauge, window.schema) - 0.1));
  restored.timeScale = normalizeTimeScale(restored.timeScale);
  restored.selectedId = typeof resume.selectedId === "string" ? resume.selectedId : null;
  restored.focusMode = normalizeFocusMode(resume.focusMode);
  restored.scouted = resume.scouted === true;
  restored.narrowed = restored.scouted && resume.narrowed === true;
  // G7: a window put down after 숨 고르기 keeps it, and the wall it moved back (the seed deals the wall again).
  if (resume.breathed === true) {
    restored.breathed = true;
    restored.wall = Math.min(GAUGE_MAX, window.wall + getBreathWall(window.schema));
    restored.gauge = clamp(restored.gauge, 0, Math.max(0, restored.wall - 0.01));
  }
  return restored;
}

/** Where a story run's wall stands: the last tenth of the gauge. */
export const STORY_WALL_MIN = 88;
export const STORY_WALL_MAX = 98;
const storyBoards = new WeakMap();

/**
 * The board a window is dealt from: the run's own, and in a story run the same
 * board with its wall moved to the far end of the gauge.
 *
 * The far wall is laid over the board here and never written into it. The
 * board the run holds is made when the window before it settles, and a case's
 * first one when the case before it closes -- under whatever that case was. A
 * wall baked in there would follow the board into a case opened with the
 * setting off, and every relic and stance that moves a wall would move it
 * again. Read at the deal, it is the case's and nothing has to undo it; what
 * settles the window reads the wall the window drew.
 *
 * One board per saved board, so a stage that keys its memos on the board is
 * handed the same object from one render to the next.
 */
export function getTableSchema(run) {
  const board = liftFinalAct(readTableBoard(run), run);
  const big = run?.story !== true && run?.open?.opening === "big" && isOpeningCase(run.open.caseId);
  const leak = run?.story !== true && trialByDefault();
  // G31 (RULES_MARK 9): what the case opened on tilts the heartbeat and the clock (storyTilt.js).
  const tilt = getStoryTilt(run);
  const tell = tilt?.tellError ?? 0;
  const clock = tilt?.clock ?? 0;
  // 9-a (RULES_MARK 17): a season begun under 17 deals each window a start heat of its own (not a story case).
  const draw = isRecord(run) && run.story !== true && runPlaysSeventeen(run) ? START_HEAT_DRAW : 0;
  return big || leak || tell || clock || draw ? getOpenedBoard(board, big, leak, tell, clock, draw) : board;
}

/** 15-c (RULES_MARK 32): an 8막 board (not a story case's) deals its chips FINAL_ACT_CHIPS times; one object per board. */
const finalActBoards = new WeakMap();
function liftFinalAct(board, run) {
  if (run?.story === true || !FINAL_ACT_CASES.includes(run?.open?.caseId) || !runPlaysThirtyTwo(run)) return board;
  if (!finalActBoards.has(board)) finalActBoards.set(board, { ...board, chipsScale: normalizeSchema({ ...board, chipsScale: board.chipsScale * FINAL_ACT_CHIPS }).chipsScale });
  return finalActBoards.get(board);
}

/** G23 크게 연다, G27's trial and G31's tilt, laid over the case's board; one object per board, as the other overlays keep. */
const openedBoards = new Map();
function getOpenedBoard(board, big, leak, tell = 0, clock = 0, draw = 0) {
  const key = `${big}:${leak}:${tell}:${clock}:${draw}`;
  if (!openedBoards.has(key)) openedBoards.set(key, new WeakMap());
  const boards = openedBoards.get(key);
  if (!boards.has(board)) {
    boards.set(board, {
      ...board,
      ...(big ? { openBig: true, chipsScale: board.chipsScale * OPEN_BIG_CHIPS, wallMin: Math.min(board.wallMin, OPEN_BIG_WALL) } : null),
      ...(leak ? { chargeLeak: true } : null),
      ...(tell ? { tellError: tell } : null),
      ...(clock ? { seconds: board.seconds + clock } : null),
      ...(draw ? { startDraw: draw } : null),
    });
  }
  return boards.get(board);
}

function readTableBoard(run) {
  const schema = run?.schema ?? BASE_SCHEMA;
  // A case with a rule of its own (caseRules.js, N26) is dealt it the way a
  // week's is, and only in a season without one: never two rules on a board.
  if (run?.story !== true) {
    const rule = run?.weekRule || caseRuleFor(run?.open?.caseId, run);
    // G5 8막 실명 서명: the board moves the way the case was signed (G16: by name, as far as the case drew).
    // 11-f (RULES_MARK 21): a season begun at 21 or later deals the hearing's board with its own stake cut.
    // 13-e (RULES_MARK 26): one begun at 26 or later deals 6막·7막·8막's twists with their climbing chips.
    const climb = runPlaysTwentySix(run);
    // 17-a: NEAR WALL and CRISIS WEEK deal their first numbers to 사건 11 and 16 and to a season without the second edition's stamp (`weekEdition`).
    if (!twistHasDevice(rule, "signedByName")) return getWeekBoard(schema, rule, null, null, rule === "hearing" && runPlaysTwentyOne(run), false, climb, isWallWeekRule(rule) && !playsWallWeek(run));
    const way = readSignWay(run?.open?.signed);
    // 12-b (RULES_MARK 24): 「조건을 단다」 stands the band SIGN_TERMS_WALL_TWENTY_FOUR further in a season begun at 24.
    return getWeekBoard(schema, rule, way, way === "name" ? getNameWall(run) : null, false, way === "terms" && runPlaysTwentyFour(run), climb);
  }
  if (!storyBoards.has(schema)) storyBoards.set(schema, { ...schema, wallMin: Math.max(Number(schema.wallMin) || 0, STORY_WALL_MIN), wallMax: STORY_WALL_MAX });
  return storyBoards.get(schema);
}

/**
 * The act twist (actTwists.js, G5) the case open on `run` plays, or null: the
 * id `caseRuleFor` deals, read under the case's `rules` so the replay and the
 * server's recheck ask the same. What the settle and the next board ask a
 * twist's device of (`twistHasDevice`).
 */
export function getCaseTwist(run, rules = ALL_RULES) {
  return run?.story === true ? null : caseRuleFor(run?.open?.caseId, run, CASE_RULES_ON, isNextOn(rules), isMarkNineOn(rules));
}

/**
 * G5 4막 학습된 벽 (actTwists.js): the band a board stands at after a cash at
 * heat `heat`, [heat - TRAINED_BELOW, heat + TRAINED_ABOVE] within the board's
 * own; never narrower than TRAINED_MIN_WIDTH, widened up first, then down.
 */
export function getTrainedBand(heat, { wallMin, wallMax }) {
  const at = clamp(Math.round(Number(heat) || 0), 0, GAUGE_MAX);
  let low = Math.max(wallMin, at - TRAINED_BELOW);
  let high = Math.min(wallMax, at + TRAINED_ABOVE);
  if (high < low) [low, high] = at > wallMax ? [wallMax, wallMax] : [wallMin, wallMin];
  if (high - low < TRAINED_MIN_WIDTH) high = Math.min(wallMax, low + TRAINED_MIN_WIDTH);
  if (high - low < TRAINED_MIN_WIDTH) low = Math.max(wallMin, high - TRAINED_MIN_WIDTH);
  // Never centred under the board's own band: a low cash narrowed the next board
  // down, the next cash was lower again, and a careful hand banked 60% less (11-20).
  const lift = Math.max(0, Math.min(wallMax - high, Math.round((wallMin + wallMax) / 2 - (low + high) / 2)));
  return { wallMin: low + lift, wallMax: high + lift };
}

/**
 * The chips a cash at `gauge` pays for `card` on `board` under the case's
 * `twist`: the board's, except under G5 2막 뒤늦은 청구서, whose ×LATE_BILL_CHIPS
 * pays only a cash under HEAT DEBT's line (11-20, the user's 「1」).
 */
export function getPaidChips(card, board, gauge, twist = null, rules = undefined) {
  if (!twistHasDevice(twist, "lateBill") || gauge < HEAT_DEBT_GAUGE) return getCardChips(card, board, rules);
  const schema = normalizeSchema(board);
  return getCardChips(card, { ...schema, chipsScale: schema.chipsScale / LATE_BILL_CHIPS }, rules);
}

/** Whether the case open on `run` switches on the act twist's `device` (actTwists.js `ACT_DEVICES`). */
export const tableDeviceOn = (run, device, rules = ALL_RULES) => twistHasDevice(getCaseTwist(run, rules), device);

/**
 * G5 8막 실명 서명: whether the case open on `run` still asks how to sign: its
 * twist asks, and no window of the case has been played yet.
 */
export function asksToSign(run) {
  const state = run && typeof run === "object" ? run : null;
  return Boolean(state?.open) && tableDeviceOn(state, "signedByName") && Number(state.windowIndex) === Number(state.open.windowIndex);
}

/**
 * G16 (RULES_MARK 7): how much closer 「이름만」 stands the wall in the case
 * open on `run`: drawn from SIGN_NAME_WALL_LOW to SIGN_NAME_WALL_HIGH off the
 * case and the window it opened on (the same draw on a reload, the replay and
 * the server's), SIGN_NAME_WALL_HIGH in SIGN_LAST_CASE; SIGN_NAME_WALL before 7.
 * The sign panel prints it before the choice (WeekRulePanel.jsx `SignAsk`).
 */
export function getNameWall(run, rules = undefined) {
  if (!isMarkSevenOn(rules)) return SIGN_NAME_WALL;
  const caseId = run?.open?.caseId;
  if (caseId === SIGN_LAST_CASE) return SIGN_NAME_WALL_HIGH;
  const span = SIGN_NAME_WALL_HIGH - SIGN_NAME_WALL_LOW + 1;
  return SIGN_NAME_WALL_LOW + Math.floor(seededUnit(`signName:${caseId}:${Number(run?.open?.windowIndex) || 0}`) * span);
}

/** G23 (RULES_MARK 8): whether the case open on `run` still asks how to open: 사건 08 to 42, before its first board, not in story mode or a replay. */
export function asksOpening(run) {
  const state = run && typeof run === "object" ? run : null;
  return isMarkEightOn() && Boolean(state?.open) && state.story !== true && !state.practice && isOpeningCase(state.open.caseId) && Number(state.windowIndex) === Number(state.open.windowIndex);
}

/** `run` with its case signed `way` (`name` or `terms`), written on the case's open snapshot; the same run when it does not ask. */
export function signCase(run, way) {
  // G23: the same place asks how to open a case (`asksOpening`), by its own two words.
  if (OPEN_WAYS.includes(way)) return asksOpening(run) ? { ...run, open: { ...run.open, opening: way } } : run;
  if (!asksToSign(run) || !Object.hasOwn(SIGN_WAYS, way)) return run;
  return { ...run, open: { ...run.open, signed: way } };
}

/**
 * The week's rule, laid over the board at the deal as the story wall is and
 * for the same reasons. A story case deals the story wall and no week's rule.
 * Only the numbers `normalizeSchema` clamps move, and they are clamped here,
 * so the rule cannot push a board past its ends.
 */
const weekBoards = new Map();
function getWeekBoard(schema, weekRule, way = null, nameWall = null, hearingCut = false, termsNear = false, climb = false, first = false) {
  // G20 (RULES_MARK 8): 합병 moves only the top of the band.
  const eightMerger = weekRule === "merger" && isMarkEightOn();
  // G16: 「이름만」 with the wall its case drew, when that is not the fixed one.
  const drawn = way === "name" && nameWall !== null && nameWall !== SIGN_NAME_WALL;
  const signWay = termsNear ? { ...SIGN_WAYS.terms, wallShift: SIGN_TERMS_WALL_TWENTY_FOUR } : SIGN_WAYS[way];
  const moves = way ? (drawn ? { wallShift: -nameWall, chipsFactor: SIGN_NAME_CHIPS } : signWay) : eightMerger ? MERGER_EIGHT : first ? WALL_WEEK_FIRST[weekRule] : null;
  // 13-e (RULES_MARK 26): 6막·7막·8막's twists climb (actTwists.js `CLIMB_CHIPS`).
  const overlay = weekRuleOverlay(weekRule, schema, climb ? getClimbMoves(weekRule, moves) : moves);
  if (!overlay) return schema;
  const key = `${way ? `${weekRule}:${way}${drawn ? nameWall : ""}` : eightMerger ? `${weekRule}:eight` : weekRule}${hearingCut ? ":cut" : ""}${termsNear ? ":near" : ""}${climb ? ":climb" : ""}${first ? ":first" : ""}`;
  if (!weekBoards.has(key)) weekBoards.set(key, new WeakMap());
  const boards = weekBoards.get(key);
  if (!boards.has(schema)) {
    const clamped = normalizeSchema({ ...schema, ...overlay });
    const moved = { ...schema };
    for (const key of ["seconds", "wallMin", "wallMax", "startGauge", "chipsScale", "fractureRate", "sealBreak"]) moved[key] = clamped[key];
    // G18: a short clock's board carries the LOCK drag (`getLockPressSeconds`, LOCK_DRAG_RULES).
    if (LOCK_DRAG_RULES.includes(weekRule)) moved.lockDrag = true;
    // 11-f (RULES_MARK 21): the hearing's stake clock takes HEARING_STAKE_CUT a tier.
    if (hearingCut) moved.stakeCut = HEARING_STAKE_CUT;
    boards.set(schema, moved);
  }
  return boards.get(schema);
}

/** A story run's table clock runs at least this many times slower. */
export const STORY_CLOCK_SCALE = 2;

/**
 * How many times slower the table clock runs for this run: the table-time
 * setting, and in a story run never less than `STORY_CLOCK_SCALE`. The two do
 * not multiply -- a player who already asked for twice the time has it.
 */
export function getTableClockScale(run, tableTime = 1) {
  return Math.max(Number(tableTime) || 1, run?.story === true ? STORY_CLOCK_SCALE : 1);
}

/**
 * The clock this window has now: its board's, less what its stake takes
 * (stakeClock.js). It is what the HUD counts down from and what `advanceClock`
 * runs out at, so the number on screen is the number that busts.
 */
export function getWindowSeconds(window) {
  return decisionWindowSeconds(window.gauge, window.schema);
}

/**
 * The clock a LOCK press takes on `window`: LOCK_PRESS_SECONDS, and under
 * RULES_MARK 7 on a short clock's board (`lockDrag`: SHORT CLOCK, 7막 청문회)
 * LOCK_DRAG times that (G18), so charging there is a choice and not a habit.
 */
export function getLockPressSeconds(window, rules = ALL_RULES) {
  return window?.schema?.lockDrag === true && isMarkSevenOn(rules) ? LOCK_PRESS_SECONDS * LOCK_DRAG : LOCK_PRESS_SECONDS;
}

export function getRemainingSeconds(window) {
  return Math.max(0, getWindowSeconds(window) - window.elapsed);
}

/**
 * How much faster the clock heats the gauge with every push: 1 + pushes x 0.12.
 * The seconds run as they always do; it is the heat each second adds that
 * grows. The table prints it beside the bank (`describeClockHeat`).
 */
const CLOCK_HEAT_PER_PUSH = 0.12;

export function getClockHeatRate(pushes) {
  return 1 + Math.max(0, Number(pushes) || 0) * CLOCK_HEAT_PER_PUSH;
}

/**
 * The live window. `TICK` carries elapsed seconds since the last tick; the
 * reducer owns the arithmetic so a slow frame and a fast one land the same.
 *
 * `rules` is what the case plays under (`tableUnlocks`), and an event for a
 * rule the case does not have yet is ignored here, whatever the stage draws:
 * without `lock` a FOCUS leaves the window as it was; without `stance` so does
 * SET_FOCUS_MODE, and the window stays in the stance it opened in (STRIKE). A
 * window resumed from a save keeps what it held -- that is the player's, and
 * `resolveWindow` decides what it is worth.
 *
 * No press is graded. A push is a push whenever it lands, and a FOCUS charges
 * (`scoreFocus`) and costs `LOCK_PRESS_SECONDS` of clock -- no heat, and no
 * bust of its own.
 */
function advanceClock(window, delta) {
  const start = window.elapsed;
  const elapsed = start + delta;
  const creepFrom = Math.max(start, READ_GRACE_SECONDS);
  const rate = window.schema.creep * getClockHeatRate(window.pushes);
  const gaugeAt = (at) => clamp(window.gauge + Math.max(0, at - creepFrom) * rate, 0, GAUGE_MAX);
  const gauge = gaugeAt(elapsed);
  /** When the creep reaches `heat` inside this tick, or null. */
  const reaches = (heat) => (window.gauge < heat && heat <= gauge ? creepFrom + (heat - window.gauge) / rate : null);
  const wallAt = gauge >= window.wall ? (reaches(window.wall) ?? start) : Infinity;
  // The moment the clock runs out, if it lies inside this tick. The window's
  // clock shortens as its heat climbs the stake's tiers (stakeClock.js), so
  // the tick is read tier by tier -- from its start, then from each tier the
  // creep reaches, in order -- and the first point at which the clock stands
  // at or past that tier's bell is the bust, with the heat of that moment.
  // Found this way rather than at the tick's end, a slow frame and a fast one
  // land on the same clock and the same heat, and so does the replay's whole
  // second (windowReplay.js's advanceTo), whatever the page's ticks were. A
  // wall the creep reaches first, or at the same moment, is the bust instead.
  const edges = [{ at: start, gauge: window.gauge }, ...STAKE_LAYER_GAUGES.filter((tier) => reaches(tier) !== null).map((tier) => ({ at: reaches(tier), gauge: tier }))];
  for (const [index, edge] of edges.entries()) {
    const bell = Math.max(edge.at, decisionWindowSeconds(edge.gauge, window.schema));
    if (bell > (edges[index + 1]?.at ?? elapsed)) continue;
    if (bell < wallAt) return { ...window, elapsed: bell, gauge: Math.max(edge.gauge, gaugeAt(bell)), status: "bust", cause: "timeout" };
    break;
  }
  if (gauge >= window.wall) return { ...window, elapsed, gauge: window.wall, status: "bust", cause: "creep" };
  return { ...window, elapsed, gauge };
}

/**
 * The band a window draws: the board's, and once SCOUT has been spent on it a
 * band `2 * SCOUT_REACH` wide that holds the wall, cut to the board's. Where
 * the wall sits inside it is dealt from the seed, so the look narrows the risk
 * without printing the wall: the middle of the band is not the wall.
 * A second look (`narrowed`, B1 11-18) draws a band `2 * SCOUT_NARROW_REACH`
 * wide the same way, inside the first, so the first band never turns out wrong.
 */
export function getWindowBand(window, reach = SCOUT_REACH) {
  const band = readWindowBand(window, reach);
  const shown = getSignCell(window);
  // G6: the 결재 판 shows one cell of the wall's band, the nearest the wall can be.
  return shown === null || shown <= band.wallMin ? (shown === null ? band : { ...band, shown }) : { ...band, wallMin: Math.min(shown, band.wallMax), shown };
}

/**
 * G6 결재 판: the cell the board shows, drawn from the seed between the band's
 * near end and the wall: the wall is at it or past it. Null on any other board.
 */
function getSignCell(window) {
  if (!window?.schema?.mutations?.includes?.(SIGN_MARK)) return null;
  const { wallMin } = window.schema;
  const wall = Number(window.wall) || wallMin;
  return Math.max(wallMin, wall - Math.floor(seededUnit(`sign:${window.seed}`) * (Math.max(0, wall - wallMin) + 1)));
}

function readWindowBand(window, reach) {
  const { wallMin, wallMax } = window.schema;
  if (window.scouted !== true) return { wallMin, wallMax, scouted: false };
  // `reach` is the constant everywhere but the balance scripts' sweeps. G5 4막
  // 학습된 벽: the board already stands near the wall, so its one look is the narrow one.
  const span = (window.schema.trained === true ? SCOUT_NARROW_REACH : reach) * 2;
  const low = window.wall - Math.floor(seededUnit(`scout:${window.seed}`) * (span + 1));
  const first = { wallMin: clamp(low, wallMin, wallMax), wallMax: clamp(low + span, wallMin, wallMax), scouted: true };
  if (window.narrowed !== true) return first;
  // G24 (RULES_MARK 8): what the page shows; the wall is the seed's either way, so no replay reads this width.
  const narrow = SCOUT_NARROW_REACH * 2;
  const from = Math.max(first.wallMin, window.wall - narrow);
  const to = Math.max(from, Math.min(window.wall, first.wallMax - narrow));
  const near = from + Math.floor(seededUnit(`narrow:${window.seed}`) * (to - from + 1));
  return { wallMin: near, wallMax: Math.min(near + narrow, first.wallMax), scouted: true, narrowed: true };
}

/** G7·G15: how far 숨 고르기 cools a board: BREATH_HOT_GAUGE after a BUST at BREATH_HOT_FROM or over, BREATH_GAUGE otherwise. */
export const getBreathGauge = (schema) => (Number(schema?.bustHeat) >= BREATH_HOT_FROM ? BREATH_HOT_GAUGE : BREATH_GAUGE);

/** G7·G22: how far 숨 고르기 moves the wall back: BREATH_HOT_WALL on a board dealt `breathHot` (RULES_MARK 8), BREATH_WALL otherwise. */
export const getBreathWall = (schema) => (schema?.breathHot === true ? BREATH_HOT_WALL : BREATH_WALL);

/** G7: whether 숨 고르기 can still be pressed on this window. */
export function canBreathe(window, rules = ALL_RULES) {
  return Boolean(window) && window.status === "live" && isNextOn(rules) && window.breathed !== true && !(window.pushes > 0) && window.scouted !== true
    && Array.isArray(window.schema?.mutations) && window.schema.mutations.includes("aftershock");
}

/**
 * G27 (trial only): a charge at STANCE_CHARGE or over holds CHARGE_LEAK_GRACE seconds of table clock, then loses
 * CHARGE_LEAK_STEP a second. Read off `elapsed`, so a slow frame, a fast one and the replay land the same, and a
 * stopped clock (the comfort dialog, a hidden tab) leaks nothing. A press past what is left starts it again.
 */
function leakCharge(window) {
  const focus = Number(window.focus) || 0;
  const pressed = focus > (window.leakFocus ?? -1);
  if (pressed && focus < STANCE_CHARGE) return window;
  const chargedAt = pressed ? window.elapsed : window.chargedAt;
  const chargedFocus = pressed ? focus : window.chargedFocus;
  if (!Number.isFinite(chargedAt)) return window;
  const steps = Math.max(0, Math.floor(window.elapsed - chargedAt - CHARGE_LEAK_GRACE));
  const left = Math.max(0, chargedFocus - steps * CHARGE_LEAK_STEP);
  return { ...window, focus: left, chargedAt, chargedFocus, leakFocus: left };
}

export function reduceWindow(window, event = {}, rules = ALL_RULES) {
  const next = reduceLiveWindow(window, event, rules);
  return next?.status === "live" && next.schema?.chargeLeak === true ? leakCharge(next) : next;
}

function reduceLiveWindow(window, event = {}, rules = ALL_RULES) {
  if (!window || window.status !== "live") return window;
  switch (event.type) {
    case "TICK": {
      const advanced = advanceClock(window, clamp(Number(event.delta) || 0, 0, 1));
      // The slowest the clock has run in this window (the table-time setting).
      const scale = normalizeTimeScale(event.scale);
      return scale > advanced.timeScale ? { ...advanced, timeScale: scale } : advanced;
    }
    case "PUSH": {
      const pushes = window.pushes + 1;
      const step = drawStep(window.schema, window.seed, pushes);
      const gauge = clamp(window.gauge + step, 0, GAUGE_MAX);
      const pushed = { ...window, pushes, lastStep: step, gauge };
      if (gauge >= window.wall) return { ...pushed, status: "bust", cause: "push" };
      // A push that lifts the stake into a tier whose clock is already behind
      // the window runs it out here, not on the next tick: the press is the
      // record's last line, so the replay closes where the page did.
      return window.elapsed >= decisionWindowSeconds(gauge, window.schema) ? { ...pushed, status: "bust", cause: "timeout" } : pushed;
    }
    case "FOCUS": {
      if (!window.selectedId || !rules.has("lock")) return window;
      const next = isNextOn(rules);
      // G3: on a board whose carried streak fills LOCK's cap, a press would add nothing: refused.
      if (next && window.schema.lockShut === true) return window;
      const scored = scoreFocus(window, next);
      // The clock creeps heat while it is spent, so the press can run a window
      // out or into the wall the clock's own way ("timeout", "creep").
      return advanceClock({
        ...window,
        focus: scored.focus,
        focusCombo: scored.focusCombo,
        maxFocusCombo: Math.max(Number(window.maxFocusCombo) || 0, scored.focusCombo),
        focusHits: (Number(window.focusHits) || 0) + 1,
        gauge: clamp(window.gauge - scored.focusRelief, 0, GAUGE_MAX),
      }, getLockPressSeconds(window, rules));
    }
    case "SCOUT": {
      // One look a window, paid in clock like a LOCK press: no heat of its own,
      // but the clock creeps heat while it is spent. A second press narrows the
      // band (B1, 11-18) for the same clock; its 믿음 is the stage's to gate.
      // G5 4막: a trained board's one look is already the narrow one (`readWindowBand`).
      if (window.narrowed === true || !rules.has("scout") || (window.scouted === true && window.schema?.trained === true)) return window;
      return advanceClock(window.scouted === true ? { ...window, narrowed: true } : { ...window, scouted: true }, SCOUT_SECONDS);
    }
    case "BREATHE": {
      // G7 숨 고르기: once, on the board right after a BUST (its AFTERSHOCK), before
      // the first push and the first look. BREATH_SECONDS of clock; the heat comes
      // down BREATH_GAUGE and the wall goes back BREATH_WALL (AFTERSHOCK one step).
      if (!canBreathe(window, rules)) return window;
      // G15: after a BUST at BREATH_HOT_FROM or over (`bustHeat` on the board), the heat comes down BREATH_HOT_GAUGE.
      return advanceClock({ ...window, breathed: true, gauge: Math.max(0, window.gauge - getBreathGauge(window.schema)), wall: Math.min(GAUGE_MAX, window.wall + getBreathWall(window.schema)) }, BREATH_SECONDS);
    }
    case "SET_FOCUS_MODE": {
      // A charge belongs to the stance that built it. Changing stance used to
      // keep it, so a hand cooled the gauge with STEADY locks and cashed them as
      // STRIKE: the relief of one stance and the payout and carry of another.
      // G5 6막 진술 고정: the stance on record does not change until the case ends.
      if (!rules.has("stance") || window.schema?.stanceLocked) return window;
      const focusMode = normalizeFocusMode(event.mode);
      if (focusMode === normalizeFocusMode(window.focusMode)) return window;
      return { ...window, focusMode, focus: 0, focusCombo: 0 };
    }
    case "REDEAL":
      // A relic equipped before the window is touched re-deals it under the new
      // rules. Once a card is staked, a push made or the clock started, the
      // board is the board.
      if (window.pushes > 0 || window.selectedId || window.elapsed > 0) return window;
      return createWindow({ schema: event.schema, seed: window.seed });
    case "SELECT":
      return { ...window, selectedId: typeof event.id === "string" ? event.id : null };
    case "CASH": {
      if (!window.selectedId || event.locked) return window;
      return { ...window, status: "cashed", cause: "cash" };
    }
    default:
      return window;
  }
}

/* ------------------------------------------------------------------ run */

export const RUN_INITIAL_STATE = Object.freeze({
  windowIndex: 0,
  // How many of those windows were practice (a closed case played again). They
  // seed and order the table like any other window, and the season does not
  // lean in for them: see `getEscalationWindow`.
  practiceWindows: 0,
  runPot: 0,
  vault: 0,
  streak: 0,
  busts: 0,
  cashes: 0,
  bestMultiplier: 1,
  lastOutcome: "none",
  lastGauge: 0,
  // The seed of a window the player has already touched and not yet settled.
  // Saved the moment the window is touched, so a reload cannot un-bust it.
  openSeed: null,
  // The card staked in that window, so an abandoned window settles the card the
  // player chose rather than the worst one on the table.
  openCardId: null,
  // A live window the player put down on purpose, with their progress in it.
  // See `normalizeSuspendedWindow`.
  suspended: null,
  bestFocusCombo: 0,
  focusHits: 0,
  stanceMastery: EMPTY_STANCE_MASTERY,
  // The hand's share of the case pot and of the vault: what the logic streak
  // and LOCK added. The ending's vault slack reads the vault without it: it
  // rewards reading the table.
  runHand: 0,
  handVault: 0,
  // The money the bank rail shows (moneyFeedback.js): what the last settled
  // hand did to the case pot and the vault together, signed, and what the
  // season has won and lost in all. Practice moves neither season total -- a
  // replay hands the vault back -- and an older save starts its won column at
  // what it holds (`normalizeRunState`).
  lastChange: 0,
  seasonGained: 0,
  seasonLost: 0,
  // What the season has paid out of the vault at its drafts (a reroll, one
  // more relic): neither won nor lost, and the vault is that much less.
  seasonSpent: 0,
  // The logic streak (`advanceLogic`); a save from before it reads as this.
  logic: LOGIC_INITIAL,
  // The relics this season carries, the three a closed case is offering, and
  // whether INSURANCE has already paid out in this case.
  relics: [],
  relicOffer: [],
  // The draft on the table, as the server reads it again (`normalizeRelicDraft`):
  // set when a closed case draws its offer, written onto the next decision's
  // log entry, and gone once that window settles.
  relicDraft: null,
  insuranceSpent: false,
  // (G4: `extraBought`, true once the season has bought 「하나 더」 -- under the
  // next rules its one. Left off the record until then, so a save is as it was.)
  // Set while a case that already closed is being played again: the table
  // record as it stood when the replay opened. See `openCaseRun`.
  practice: null,
  // The run was begun with NEW GAME+: its table has every rule from the first
  // window (`tableUnlocks`). A plain start on the same device does not.
  veteran: false,
  // The case on the table was opened in story mode (the comfort setting): its
  // wall is dealt far (`getTableSchema`) and no decision breaks the next board
  // (`tableUnlocks`). Stamped when a case opens, so a case is one or the other.
  story: false,
  // 이번 주의 규칙 the season was started under (gauntlet/weeklyRules.js), or
  // null. Stamped once at the season's start and carried to its end (D3).
  weekRule: null,
  // The RULES_MARK the season was begun under (RULES_MARK 17, 9-a and 9-e):
  // stamped once at its start and carried to its end, so a season begun
  // before a mark plays that mark's ladder and start heat off to its end
  // (nextTableRules.js `runPlaysSeventeen`, 18's FRONT PAGE `runPlaysEighteen`, 19's free look `runPlaysNineteen`, 20's streak caps `runPlaysTwenty`, 21's hearing clock `runPlaysTwentyOne`, 26's climbing act chips `runPlaysTwentySix`, 27's six looks a case `runPlaysTwentySeven`, 32's 8막 chips `runPlaysThirtyTwo`, 34's ending-placed twists `runPlaysThirtyFour`, 35's eighth of the harm at ×64 `runPlaysThirtyFive`, 36's half weight of three signatures `runPlaysThirtySix`, 37's BLACKOUT 4 from 2막 `runPlaysThirtySeven`, 38's BLACKOUT 6 again in 8막 `runPlaysThirtyEight`, 39's CARBON COPY 2 from 2막 `runPlaysThirtyNine`). A save from before 17 has none
  // and is read as 16 (`withSeasonMark`, as the save is read). The page's mark, `RULES_MARK`.
  rulesMark: RULES_THIRTY_NINE_MARK,
  // B2's links across a case's close (cascadeRisk.js, SAVE_SCHEMA_VERSION 4):
  // those the case on the table opened with, and those its close hands the
  // next real case. Empty on a table without links.
  linksIn: [],
  linksOut: [],
  // The case on the table as it opened (`createCaseOpen`, F1 phase 3, S3):
  // stamped when a case opens, kept through a save, and sent on the case's
  // row as `dynamics.open` so the server check reads each case's opening
  // against the close before it. Null for a run saved before it.
  open: null,
  schema: BASE_SCHEMA,
});

// The table record's keys (`createGauntletLedger`): a record keeps the ones it has.
const PRACTICE_RECORD_KEYS = ["busts", "cashes", "bestMultiplier", "potBanked", "potLost", "pushes", "grooveBanked", "bestLogic"];

/**
 * What a record written before 2026-10-11 holds that this build does not: the
 * counts of the table that graded a press against the heartbeat, which nothing
 * reads, and the hand's share under the names that table gave it.
 */
const RETIRED_RUN_KEYS = ["beatCombo", "bestCombo", "focusPerfects", "focusMisses"];
const RETIRED_WINDOW_KEYS = ["beatCombo", "maxCombo", "beatHits", "perfects", "slips", "focusPerfects", "focusMisses"];
const RETIRED_RECORD_KEYS = ["bestCombo", "beatHits", "perfects", "slips"];
const RENAMED_RUN_KEYS = [["runGroove", "runHand"], ["grooveVault", "handVault"]];

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

function withoutKeys(source, retired, renamed = []) {
  if (!isRecord(source) || ![...retired, ...renamed.map(([old]) => old)].some((key) => key in source)) return source;
  const next = { ...source };
  for (const key of retired) delete next[key];
  for (const [old, name] of renamed) {
    if (!(name in next) && old in next) next[name] = next[old];
    delete next[old];
  }
  return next;
}

/**
 * A streak saved before C-3 (2026-10-25) holds the thinking type it was held
 * on; the streak is held on a direction now (logicStreak.js), so the hold
 * starts over and the streak it built is kept. A retired value like the keys
 * above, not one the save lost.
 */
function withoutTypeHold(logic) {
  if (!isRecord(logic) || typeof logic.type !== "string" || LOGIC_DIRECTIONS.includes(logic.type)) return logic;
  return { ...logic, type: null, held: 0 };
}

/**
 * A saved run record with those keys set aside and the two renamed ones read
 * under their new names, and a streak held on a type read as one held on
 * nothing yet; the record itself when it holds none of them. Every reader of
 * a record goes through this (`normalizeRunState`), and so does the save's
 * repair (state/savedState.js): a key retired here is not a value the save
 * lost, so a save from that build comes back without a recovery notice.
 */
export function upgradeRunRecord(value) {
  if (!isRecord(value)) return value;
  const typed = withoutTypeHold(value.logic);
  const practiceTyped = isRecord(value.practice) ? withoutTypeHold(value.practice.logic) : undefined;
  if (typed !== value.logic || practiceTyped !== value.practice?.logic) {
    value = { ...value, logic: typed, ...(practiceTyped !== value.practice?.logic ? { practice: { ...value.practice, logic: practiceTyped } } : null) };
  }
  const run = withoutKeys(value, RETIRED_RUN_KEYS, RENAMED_RUN_KEYS);
  const window = withoutKeys(run.suspended?.window, RETIRED_WINDOW_KEYS);
  const record = withoutKeys(run.practice?.record, RETIRED_RECORD_KEYS);
  const practice = withoutKeys(record === run.practice?.record ? run.practice : { ...run.practice, record }, ["bestCombo"], [RENAMED_RUN_KEYS[1]]);
  if (window === run.suspended?.window && practice === run.practice) return run;
  return {
    ...run,
    ...(window === run.suspended?.window ? null : { suspended: { ...run.suspended, window } }),
    ...(practice === run.practice ? null : { practice }),
  };
}

function normalizePractice(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const vault = Math.max(0, Math.round(Number(value.vault) || 0));
  const source = value.record && typeof value.record === "object" ? value.record : null;
  return {
    vault,
    handVault: clamp(Math.round(Number(value.handVault) || 0), 0, vault),
    relics: normalizeRelicIds(value.relics),
    relicOffer: normalizeRelicIds(value.relicOffer, RELIC_OFFER_SIZE),
    relicDraft: normalizeRelicDraft(value.relicDraft),
    stanceMastery: normalizeStanceMastery(value.stanceMastery),
    bestMultiplier: clamp(Number(value.bestMultiplier) || 1, 1, 512),
    // The links the next real case is owed (B2), held while a closed case is played again.
    linksOut: normalizeLinks(value.linksOut),
    // A replay opened before the streak existed holds none to hand back.
    ...(value.logic ? { logic: normalizeLogic(value.logic) } : null),
    record: source ? Object.fromEntries(PRACTICE_RECORD_KEYS.filter((key) => key in source).map((key) => [key, Math.max(0, Number(source[key]) || 0)])) : null,
  };
}

export function normalizeRunState(value) {
  const source = isRecord(value) ? upgradeRunRecord(value) : {};
  const run = { ...RUN_INITIAL_STATE };
  for (const key of ["windowIndex", "practiceWindows", "runPot", "vault", "streak", "busts", "cashes", "bestMultiplier", "lastGauge", "bestFocusCombo", "focusHits", "runHand", "handVault", "lastChange", "seasonGained", "seasonLost", "seasonSpent"]) {
    // A value the save does not hold, or holds as null, takes the default:
    // `Number(null)` is 0, which is finite, and used to be taken as written.
    if (source[key] === null || source[key] === undefined) continue;
    const numeric = Number(source[key]);
    if (Number.isFinite(numeric)) run[key] = numeric;
  }
  run.windowIndex = Math.max(0, Math.trunc(run.windowIndex));
  run.practiceWindows = clamp(Math.trunc(run.practiceWindows), 0, run.windowIndex);
  run.runPot = Math.max(0, Math.round(run.runPot));
  run.vault = Math.max(0, Math.round(run.vault));
  run.streak = Math.max(0, Math.trunc(run.streak));
  run.busts = Math.max(0, Math.trunc(run.busts));
  run.cashes = Math.max(0, Math.trunc(run.cashes));
  run.bestMultiplier = clamp(run.bestMultiplier, 1, 512);
  run.lastGauge = clamp(run.lastGauge, 0, GAUGE_MAX);
  run.bestFocusCombo = clamp(Math.trunc(run.bestFocusCombo), 0, 999);
  run.focusHits = Math.max(0, Math.trunc(run.focusHits));
  run.stanceMastery = normalizeStanceMastery(source.stanceMastery);
  run.runHand = clamp(Math.round(run.runHand), 0, run.runPot);
  run.handVault = clamp(Math.round(run.handVault), 0, run.vault);
  run.lastChange = Math.round(run.lastChange);
  // A save from before the season totals has won at least what it holds and
  // lost nothing anyone counted.
  const counted = source.seasonGained !== null && source.seasonGained !== undefined;
  run.seasonGained = counted ? Math.max(0, Math.round(run.seasonGained)) : run.runPot + run.vault;
  run.seasonLost = Math.max(0, Math.round(run.seasonLost));
  run.seasonSpent = Math.max(0, Math.round(run.seasonSpent));
  run.logic = normalizeLogic(source.logic);
  run.relics = normalizeRelicIds(source.relics);
  run.relicOffer = normalizeRelicIds(source.relicOffer, RELIC_OFFER_SIZE).filter((id) => !run.relics.includes(id));
  run.relicDraft = normalizeRelicDraft(source.relicDraft);
  run.insuranceSpent = source.insuranceSpent === true;
  if (source.extraBought === true) run.extraBought = true;
  // G25: the tools this season refined; left off the record until there is one, so a save is as it was.
  if (normalizeRelicIds(source.refined).length) run.refined = normalizeRelicIds(source.refined);
  // 12-d (display only): what the tools did this act (relicWork.js); left off the record until a window has been counted.
  const relicWork = normalizeRelicWork(source.relicWork);
  if (relicWork) run.relicWork = relicWork;
  run.practice = normalizePractice(source.practice);
  run.veteran = source.veteran === true;
  // G36: the NEW GAME+ season's seed for its act twists' places (its run id); only ever written when set.
  if (run.veteran && typeof source.twistSeed === "string" && source.twistSeed) run.twistSeed = source.twistSeed.slice(0, 80);
  // 15-d (RULES_MARK 34): the ending the season before reached, which places one group of its twists; only ever written when set.
  if (run.veteran && typeof source.lastEnding === "string" && /^[a-z-]{1,40}$/.test(source.lastEnding)) run.lastEnding = source.lastEnding;
  run.story = source.story === true;
  run.weekRule = normalizeWeekRuleId(source.weekRule);
  // 17-a, 18-a: the edition of the week's rules the season took at its start (weeklyRules.js `weekEditionAt`): 2 under a wall rule, 3 under any; only ever written when set.
  const edition = normalizeWeekEdition(source.weekEdition, run.weekRule);
  if (edition) run.weekEdition = edition;
  // A run that says no mark is this page's; a save from before RULES_MARK 17 is marked 16 as it is read (`withSeasonMark`).
  run.rulesMark = Number.isInteger(source.rulesMark) && source.rulesMark > 0 ? source.rulesMark : RUN_INITIAL_STATE.rulesMark;
  run.linksIn = normalizeLinks(source.linksIn);
  run.linksOut = normalizeLinks(source.linksOut);
  run.lastOutcome = ["none", "cash", "bust"].includes(source.lastOutcome) ? source.lastOutcome : "none";
  run.openSeed = typeof source.openSeed === "string" ? source.openSeed.slice(0, 200) : null;
  run.openCardId = run.openSeed && typeof source.openCardId === "string" ? source.openCardId.slice(0, 200) : null;
  // A run with no board yet is dealt the plain one, stake clock and all; a
  // save's board is read as it is, and one from before 2026-11-05 has no
  // stake clock on it (`normalizeSchema`).
  run.schema = normalizeSchema(source.schema ?? BASE_SCHEMA);
  run.suspended = normalizeSuspendedWindow(source.suspended, run.windowIndex);
  run.open = normalizeCaseOpen(source.open);
  // G34 (RULES_MARK 9): a payment made as the last case closed, carried to the next case's open snapshot; only ever written when set.
  const paid = normalizePaid(source.paid);
  if (paid) run.paid = paid;
  // 14-b (RULES_MARK 28): a record bought at this case's act card, held until the case's first decision logs it; only ever written when set.
  const recordBuy = normalizeRecordBuy(source.recordBuy);
  if (recordBuy) run.recordBuy = recordBuy;
  // 12-03: what a story between cases moved in the vault, carried to the next case's open snapshot (`carrySideCase`); only ever written when set.
  const side = normalizeSideCarry(source.side);
  if (side) run.side = side;
  return run;
}

/**
 * A saved run (the save's `dynamics`) as RULES_MARK 17 reads it: one that
 * holds no `rulesMark` was begun before 17, and is marked 16 so it plays the
 * ladder and the table it began on to its end (nextTableRules.js
 * `runPlaysSeventeen`). Every reader of the save runs it
 * (state/savedState.js `repairSavedState`); a run made on this page carries
 * its mark from `RUN_INITIAL_STATE`. Not a repair: a field the save never had.
 */
export function withSeasonMark(value) {
  if (!isRecord(value) || value.rulesMark !== undefined) return value;
  return { ...value, rulesMark: RULES_SEVENTEEN_MARK - 1 };
}

export function serializeRunState(value) {
  const run = normalizeRunState(value);
  return {
    ...run,
    stanceMastery: normalizeStanceMastery(run.stanceMastery),
    practice: run.practice ? { ...run.practice, relics: [...run.practice.relics], relicOffer: [...run.practice.relicOffer] } : null,
    schema: { ...run.schema, mutations: [...run.schema.mutations] },
  };
}

/**
 * The catalogue of ways a decision breaks the next board. Each one is keyed to
 * something the player did, and each one changes a rule, not a number on a
 * report.
 *
 * `penalty` marks the ones that are a cost and nothing else. The briefing's
 * red PROTOCOL BREACH panel, its alarm and its glitch said "your last decision
 * broke this board" for all fourteen, so a player who had charged a stance,
 * chained two hot cashes or closed a case was told off for it at the next
 * table. The six marked here, and CASCADE (B2), keep that treatment (`isPenaltyMutation`); the
 * rest are told as rules the board carries.
 */
/**
 * One next-board rule: its fixed parts, and its words (src/copy/mutations.js,
 * 영어판 4단계) read when the board is described, with the rule's numbers
 * filled in, so another language laid over them is the one printed.
 */
function mutation(id, fixed, values = {}) {
  return Object.freeze({
    ...fixed,
    get title() {
      return mutationsCopy.rules[id].title;
    },
    get text() {
      return fill(mutationsCopy.rules[id].text, values);
    },
  });
}

/** STEADY LINE's card before RULES_MARK 16 and from it (G52, nextTableRules.js `getSteadyLine`). */
const STEADY_LINE_MUTATION = mutation("steadyLine", { label: "STEADY LINE" }, { cool: STEADY_LINE_COOL, seconds: STEADY_LINE_SECONDS, wall: STEADY_LINE_WALL });
const STEADY_LINE_MUTATION_SIXTEEN = mutation("steadyLine", { label: "STEADY LINE" }, { ...STEADY_LINE_SIXTEEN, seconds: STEADY_LINE_SECONDS });

export const MUTATIONS = Object.freeze({
  blackout: mutation("blackout", { penalty: true, label: "BLACKOUT" }, { wall: BLACKOUT_WALL_SHIFT }),
  aftershock: mutation("aftershock", { penalty: true, label: "AFTERSHOCK" }, { start: AFTERSHOCK_START }),
  silence: mutation("silence", { penalty: true, label: "SILENCE" }, { seconds: SILENCE_SECONDS }),
  heatDebt: mutation("heatDebt", { penalty: true, label: "HEAT DEBT" }, { share: HEAT_DEBT_SHARE, seconds: HEAT_DEBT_SECONDS }),
  // G46 (RULES_MARK 12): the chain is built on the heartbeat (HOT_CASH_BPM), and its line says so.
  overclock: isMarkTwelveOn()
    ? mutation("overclockBpm", { label: "OVERCLOCK" }, { bpm: HOT_CASH_BPM, chips: OVERCLOCK_CHIPS })
    : mutation("overclock", { label: "OVERCLOCK" }, { multiplier: getHotCashMultiplier(), chips: OVERCLOCK_CHIPS }),
  coldFeet: mutation("coldFeet", { penalty: true, label: "COLD FEET" }, {
    seal: SEAL_BREAK_GAUGE, particle: objectParticle(String(SEAL_BREAK_GAUGE)),
  }),
  fracture: mutation("fracture", { penalty: true, label: "FRACTURE" }, { rate: FRACTURE_RATE }),
  reboot: mutation("reboot", { label: "REBOOT" }),
  strikeWake: mutation("strikeWake", { label: "STRIKE WAKE" }, { chips: STRIKE_WAKE_CHIPS }),
  // G52 (RULES_MARK 16): the card reads this page's STEADY LINE (12 cooler, the wall 2 further).
  get steadyLine() {
    return isMarkSixteenOn() ? STEADY_LINE_MUTATION_SIXTEEN : STEADY_LINE_MUTATION;
  },
  exposedHand: mutation("exposedHand", { label: "EXPOSED HAND" }),
  strikeMastery: mutation("strikeMastery", { label: "STRIKE MASTERY" }),
  steadyMastery: mutation("steadyMastery", { label: "STEADY MASTERY" }),
  // B2, on a table that counts links only (cascadeRisk.js). G32 (RULES_MARK 9): the band's far end only, on this page's rules.
  get cascade() {
    return isMarkNineOn() ? CASCADE_MUTATION_TOP : CASCADE_MUTATION;
  },
  exposeMastery: mutation("exposeMastery", { label: "EXPOSE MASTERY" }),
  // MARKET SHOCK, a week's device (weeklyRules.js): once a case, mid-case. Not a
  // penalty: no decision of the player's broke this board, the week did.
  shock: mutation("shock", { label: "MARKET SHOCK" }, { wall: MARKET_SHOCK_WALL, swing: MARKET_SHOCK_WOBBLE }),
  // G6 결재 판 (the next rules): the case's last board. Not a penalty.
  sign: mutation("sign", { label: "SIGN-OFF" }, { chips: SIGN_CHIPS }),
});

/**
 * What two of them say once EXPOSE mastery has taken half of the rule back.
 * A bust deals BLACKOUT and a cash with no push deals COLD FEET, and then the
 * season's mastery (or GLASS LENS on top of it) turns the cards face up and
 * lifts the seal. The id stays -- the wall is still closer, the chips are
 * still thinner -- but the briefing and the reveal went on printing "카드가
 * 가려지고" over a hand that was face up, and "봉인됐다" over a card that was
 * not. An entry that reads this way carries `lifted: true`. Its words are
 * src/copy/mutations.js's `lifted`, read as the board is described.
 */
const LIFTED_MUTATIONS = Object.freeze({
  blackout: {
    lifted: (board) => !board.faceDown,
    get title() {
      return mutationsCopy.lifted.blackout.title;
    },
    get text() {
      return fill(mutationsCopy.lifted.blackout.text, { wall: BLACKOUT_WALL_SHIFT });
    },
    // 20-a (RULES_MARK 37): the wall the board itself came closer by.
    textFor: (board) => fill(mutationsCopy.lifted.blackout.text, { wall: board.blackoutWall ?? BLACKOUT_WALL_SHIFT }),
  },
  coldFeet: {
    lifted: (board) => !board.sealHighest,
    get title() {
      return mutationsCopy.lifted.coldFeet.title;
    },
    get text() {
      return mutationsCopy.lifted.coldFeet.text;
    },
  },
});

/** True for the mutations that only cost the player; takes an id or a described mutation. */
export function isPenaltyMutation(mutation) {
  return MUTATIONS[mutation?.id ?? mutation]?.penalty === true;
}

export function describeMutations(schema) {
  const board = normalizeSchema(schema);
  const { mutations, fracturedAxis, relics } = board;
  return mutations
    .filter((id) => MUTATIONS[id])
    .map((id) => {
      const { lifted, textFor, ...remainder } = LIFTED_MUTATIONS[id] ?? {};
      // What is printed, and nothing else: a verdict carries these objects.
      const { label, title } = MUTATIONS[id];
      // G5 2막 뒤늦은 청구서: the debt's line says the share the case billed.
      // 20-a (RULES_MARK 37): BLACKOUT's line says the wall this board came closer by.
      const text = id === "heatDebt" && board.lateBill ? fill(mutationsCopy.lateBill.text, { seconds: HEAT_DEBT_SECONDS }) : id === "blackout" && board.blackoutWall ? fill(mutationsCopy.rules.blackout.text, { wall: board.blackoutWall }) : MUTATIONS[id].text;
      // 12-a (RULES_MARK 23): a shallow BLACKOUT says it is the wall alone, and that 사건 04 turns the cards too.
      if (id === "blackout" && board.shallowBlackout) return { id, label, title: mutationsCopy.shallow.blackout.title, text: fill(mutationsCopy.shallow.blackout.text, { wall: SHALLOW_BLACKOUT_WALL }), axis: null, softenedBy: getSofteningRelic(id, relics) };
      return { id, label, title, text, ...(lifted?.(board) ? { ...remainder, ...(textFor ? { text: textFor(board) } : null), lifted: true } : null), axis: id === "fracture" ? fracturedAxis : null, softenedBy: getSofteningRelic(id, relics) };
    });
}

/**
 * Applies the relics a board has not been dealt with yet. Idempotent: the board
 * records which relics it carries, so equipping one mid-season re-deals the
 * rules once, never twice. HEAT SINK is applied where the debt is computed,
 * because it needs the heat the debt is taken from.
 */
export function applyRelics(schema, relics = [], rules = ALL_RULES, carbonHold = CARBON_COPY_HOLD) {
  const board = normalizeSchema(schema);
  const pending = normalizeRelicIds(relics).filter((id) => !board.relics.includes(id));
  if (!pending.length) return board;
  const next = { ...board, mutations: [...board.mutations], relics: [...board.relics, ...pending] };
  for (const id of pending) {
    if (id === "stethoscope") next.sedated = false;
    // G4: under the next rules COLD BLOOD waives AFTERSHOCK outright (relicsNext.js).
    if (id === "coldBlood" && next.mutations.includes("aftershock")) {
      next.startGauge = isNextOn(rules) ? BASE_SCHEMA.startGauge : Math.min(next.startGauge, COLD_BLOOD_START);
      // G12: and its wall stands COLD_BLOOD_WALL further.
      if (isNextOn(rules)) {
        next.wallMin += COLD_BLOOD_WALL;
        next.wallMax += COLD_BLOOD_WALL;
      }
    }
    if (id === "kineticGrip") {
      if (next.mutations.includes("strikeMastery")) {
        next.stepMin = Math.max(BASE_SCHEMA.stepMin, next.stepMin - 1);
        next.stepMax = Math.max(BASE_SCHEMA.stepMax, next.stepMax - 1);
      }
      if (next.mutations.includes("strikeWake")) next.chipsScale *= KINETIC_GRIP_CHIPS;
    }
    // C-7's five (tableRules.js). AUDIT CONTACT and FIELD NOTES bend no
    // board: the audit's judgement and the streak's hold read the run's relics,
    // and TESTIMONY is read where a bust's pot is settled (`resolveWindow`).
    if (id === "carbonCopy" && next.mutations.includes("blackout")) {
      // 21-b (RULES_MARK 39): from 2막 it holds back CARBON_COPY_HOLD_THIRTY_NINE (`carbonHoldFor`).
      next.wallMin += carbonHold;
      next.wallMax += carbonHold;
    }
    if (id === "frontPage" && next.mutations.includes("overclock")) {
      // 9-g (RULES_MARK 18): 1 to 2 back, not 2 to 3 (nextTableRules.js `getFrontPageStep`).
      const [backMin, backMax] = getFrontPageStep(rules);
      next.stepMin = Math.max(BASE_SCHEMA.stepMin, next.stepMin - backMin);
      next.stepMax = Math.max(BASE_SCHEMA.stepMax, next.stepMax - backMax);
    }
  }
  return normalizeSchema(next);
}

/**
 * The marks a board carries when it was dealt as 「고점 판」 (C-10) or given
 * 「숨 고르기」 (C-7). Neither is in `MUTATIONS`: `describeMutations` reads
 * only the catalogue, so neither is printed as a rule that bent the board or
 * counted as a next board's news; the stage shows each as its own mark
 * (`getBoardMark`). The id on the board is what keeps laying each one
 * idempotent, and what a recorded window's board says it was.
 */
export const PEAK_MARK = "peak";
export const BREATHER_MARK = "breather";

/**
 * Whether a case's rules deal 「고점 판」: only a real set of rules that names
 * it (tableUnlocks.js `PEAK_CASES`). The engine's own "every rule" stand-in
 * says yes to anything, and a board dealt with no case named is no peak.
 */
const isPeakTable = (rules) => rules instanceof Set && rules.has(PEAK_MARK);

/** An act's last case: the wall's band `PEAK_WALL` closer and the chips `PEAK_CHIPS` thicker, once. */
export function applyPeak(schema, rules) {
  const board = normalizeSchema(schema);
  if (!isPeakTable(rules) || board.mutations.includes(PEAK_MARK)) return board;
  return normalizeSchema({
    ...board,
    wallMin: board.wallMin - PEAK_WALL,
    wallMax: board.wallMax - PEAK_WALL,
    chipsScale: board.chipsScale * PEAK_CHIPS,
    mutations: [...board.mutations, PEAK_MARK],
  });
}

/** A pass on the draft: the board it held, `BREATHER_SECONDS` more clock and the band `BREATHER_WALL` further, once. */
function applyBreather(schema) {
  const board = normalizeSchema(schema);
  if (board.mutations.includes(BREATHER_MARK)) return board;
  return normalizeSchema({
    ...board,
    seconds: board.seconds + BREATHER_SECONDS,
    wallMin: board.wallMin + BREATHER_WALL,
    wallMax: board.wallMax + BREATHER_WALL,
    mutations: [...board.mutations, BREATHER_MARK],
  });
}

/** The stage's mark for a board: "peak", "breather" or null (a breather on a peak board says breather: it is the news). */
export function getBoardMark(schema) {
  const mutations = Array.isArray(schema?.mutations) ? schema.mutations : [];
  return mutations.includes(SIGN_MARK) ? SIGN_MARK : mutations.includes(BREATHER_MARK) ? BREATHER_MARK : mutations.includes(PEAK_MARK) ? PEAK_MARK : null;
}

/**
 * The draft as the log keeps it (C9): the seed its three were drawn from, the
 * pool and the relics held at the draw (what `drawRelicOffer` read), the three,
 * the three a reroll drew instead, whether one more was bought, the relics
 * taken in order, and what the draft cost. Everything the server needs to draw
 * the offer again and price it; null for anything that is not one.
 */
export function normalizeRelicDraft(value) {
  if (!isRecord(value) || (typeof value.seed !== "string" && typeof value.seed !== "number")) return null;
  const seed = String(value.seed).slice(0, 200);
  if (!seed) return null;
  return {
    seed,
    pool: normalizeRelicIds(value.pool),
    owned: normalizeRelicIds(value.owned),
    offer: normalizeRelicIds(value.offer, RELIC_OFFER_SIZE),
    reroll: isRecord(value.reroll) ? { offer: normalizeRelicIds(value.reroll.offer, RELIC_OFFER_SIZE) } : null,
    extra: value.extra === true,
    // G33: the side that handed the first card over, written only when one did.
    ...(Object.hasOwn(HANDED_RELICS, value.side) ? { side: value.side } : {}),
    // G25: the tool this draft refined, written only when one was.
    ...(normalizeRelicIds([value.refine]).length ? { refine: normalizeRelicIds([value.refine])[0] } : {}),
    picked: normalizeRelicIds(value.picked, 2),
    cost: Math.max(0, Math.round(Number(value.cost) || 0)),
  };
}

/** The seed a draft's one reroll is drawn from: fixed by the draft's own, so a reload draws the same three. */
export const getRerollSeed = (seed) => `${seed}:reroll:1`;

/** What a draft of this shape costs: the reroll and the one more, each once. */
/**
 * The reroll's price on this table: NEXT_REROLL_COST under the next rules (G4),
 * RELIC_REROLL_COST before. `rules` is the case's set (nextTableRules.js `isNextOn`); the
 * recheck hands in the one its row was played under, the page none (its default).
 */
export const getRerollCost = (rules) => (isNextOn(rules) ? NEXT_REROLL_COST : RELIC_REROLL_COST);
export const getRelicDraftCost = (draft, rules) => (draft?.reroll ? getRerollCost(rules) : 0) + (draft?.extra ? RELIC_EXTRA_COST : 0) + (draft?.refine ? REFINE_COST : 0);

/**
 * A closed case's offer and the draft record that goes with it: the three
 * `drawRelicOffer` deals from `pool` for `seed`, less the relics `owned`. No
 * draft when nothing is left to offer.
 */
export function openRelicDraft(seed, pool = DEFAULT_RELIC_POOL, owned = [], side = null) {
  const offer = drawRelicOffer(seed, pool, owned, side);
  if (!offer.length) return { relicOffer: [], relicDraft: null };
  return {
    relicOffer: offer,
    relicDraft: normalizeRelicDraft({ seed: String(seed), pool: normalizeRelicIds(pool), owned, offer, reroll: null, extra: false, picked: [], cost: 0, side }),
  };
}

/**
 * Three relics for a closed case, seeded by its last window so a reload cannot reroll them.
 * G33 (RULES_MARK 9): with a `side`, the first is that side's tool first in the same order
 * (`HANDED_RELICS`), when one is in the pool and not held; the other two as before.
 */
export function drawRelicOffer(seed, pool = DEFAULT_RELIC_POOL, owned = [], side = null) {
  const order = normalizeRelicIds(pool)
    .filter((id) => !hasRelic(owned, id))
    .map((id) => ({ id, order: seededUnit(`relic:${seed}:${id}`) }))
    .sort((left, right) => left.order - right.order)
    .map((entry) => entry.id);
  const handed = side ? order.find((id) => HANDED_RELICS[side]?.includes(id)) : undefined;
  return (handed ? [handed, ...order.filter((id) => id !== handed)] : order).slice(0, RELIC_OFFER_SIZE);
}

const NO_STANCE_RULES = Object.freeze({ has: (id) => id !== "stance" });

/**
 * The board on the table dealt again without one relic. `applyRelics` only
 * adds, so the board is laid again the way it was laid -- the REBOOT board a
 * closed case deals, or the base board `openCaseRun` lays -- and kept only if
 * laying it with every relic it carries gives back the board on the table.
 * Whether the case has `stance` is read off the same test (the board is the
 * only place it is written). A board that cannot be laid again keeps what it
 * was dealt, and the relic put down is gone from the next board on.
 */
function redealWithout(schema, relics, run) {
  const windowIndex = getEscalationWindow(run);
  const want = JSON.stringify(schema);
  // A peak board was laid with the peak on top (`applyPeak`), and is laid again so.
  const peak = schema.mutations.includes(PEAK_MARK) ? PEAK_ONLY : null;
  for (const base of [{ ...BASE_SCHEMA, mutations: ["reboot"] }, BASE_SCHEMA]) {
    for (const rules of [ALL_RULES, NO_STANCE_RULES]) {
      const laid = applySeasonEscalation(applyStanceMastery(base, run.stanceMastery, rules), windowIndex);
      if (JSON.stringify(applyPeak(applyRelics(laid, schema.relics), peak)) === want) return applyPeak(applyRelics(laid, relics), peak);
    }
  }
  return schema;
}
const PEAK_ONLY = new Set([PEAK_MARK]);

/**
 * A table entered straight into a case (the debug jump, a replay link: state/
 * runState.js `jumpToNode`) is the opening table, laid without the case's
 * rules; a peak case's (`PEAK_CASES`) is laid as a peak, as `openCaseRun`
 * would have laid it.
 */
export function layCasePeak(run, caseId) {
  return PEAK_CASES.includes(caseId) ? { ...run, schema: applyPeak(run.schema, PEAK_ONLY) } : run;
}

/**
 * Takes (or passes on) the relic a closed case offered. The board on the table
 * is re-dealt with it at once. A pass (`relicId` null) on a draft that offered
 * something clears the offer and is 「숨 고르기」 (C-7): the board the draft
 * held is dealt again with more clock and a further wall (`applyBreather`).
 *
 * With `RELIC_SLOTS` full, taking one is a swap: `dropId` names the relic put
 * down, in the same call, so no half-made swap is ever saved and the save's
 * shape does not change. A take with the slots full and nothing put down
 * changes nothing -- the offer stays, and the draft asks what to put down. The
 * relic put down goes where it stood, and the board is dealt without it.
 */
export function equipRelic(run, relicId = null, dropId = null) {
  const current = normalizeRunState(run);
  const picked = relicId && current.relicOffer.includes(relicId) ? relicId : null;
  const dropped = picked && current.relics.length >= RELIC_SLOTS && current.relics.includes(dropId) ? dropId : null;
  if (picked && current.relics.length >= RELIC_SLOTS && !dropped) return current;
  const relics = !picked ? current.relics : dropped ? current.relics.map((id) => (id === dropped ? picked : id)) : [...current.relics, picked];
  const board = dropped ? redealWithout(current.schema, relics, current) : current.schema;
  const passed = relicId === null && current.relicOffer.length > 0;
  // The draft's record takes the pick (C9). A draft that bought one more keeps
  // the other two on the table after the first pick, for a second; a pass ends it.
  const draft = current.relicDraft && picked ? { ...current.relicDraft, picked: [...current.relicDraft.picked, picked] } : current.relicDraft;
  const more = Boolean(picked && draft?.extra && draft.picked.length < 2);
  const relicOffer = more ? current.relicOffer.filter((id) => id !== picked) : [];
  // A pass is 「숨 고르기」 (C-7) only on a draft nothing was bought at: a run that
  // paid for 「하나 더」 and then passes (the second pick, or the whole draft) made
  // a choice, and its board is dealt as any take's (2026-11-05 decision).
  const breather = passed && !current.relicDraft?.extra;
  return normalizeRunState({ ...current, relics, relicOffer, relicDraft: draft, schema: breather ? applyBreather(board) : applyRelics(board, relics) });
}

/**
 * Whether the run can pay at the draft on its table (C9 decision 3 (1)): a
 * season's own case or a NEW GAME+ one, never a replay (its vault is lent) or
 * a story case (its wall is not the season's). A week's rule is no bar
 * (decision 4 (1)). Each spend also needs the vault to hold its price.
 */
function canSpendAtDraft(run) {
  return Boolean(run.relicDraft) && run.relicOffer.length > 0 && !run.practice && !run.story;
}

/**
 * IDLE MONEY (B4, a week's device, weeklyRules.js): what a case's close takes
 * from `vault`, the money the vault held through the case, under the week
 * `weekRule`. 0 under any other week. Whole units, rounded down, so a vault
 * under 100 / IDLE_EROSION_PERCENT loses nothing. The chain check reads it as
 * the most a close may take besides a draft's price (chainRecheck.js).
 */
export function getIdleErosion(weekRule, vault) {
  if (!weekRuleHasDevice(weekRule, "erosion")) return 0;
  return Math.floor((Math.max(0, Math.round(Number(vault) || 0)) * IDLE_EROSION_PERCENT) / 100);
}

/**
 * MARKET SHOCK (금융 소재 기획 c2, a week's device, weeklyRules.js): whether
 * the window settling now deals the case's shock board, board
 * `MARKET_SHOCK_BOARD` (0 = the board a case opens on). `settled` is how many
 * windows the case settled before this one: what its decision log holds
 * (`countCaseBoards`), as CASCADE reads the log (cascadeRisk.js, decision 9);
 * no run state of its own. Once a case, never on the board a
 * case's close deals, never in story mode or a replay. The caller passes the
 * answer to `resolveWindow` as `shock`.
 */
export function isShockDue(run, settled, caseClosed = false) {
  return !caseClosed && Boolean(run) && run.story !== true && !run.practice && weekRuleHasDevice(run.weekRule, "shock") && Number(settled) + 1 === MARKET_SHOCK_BOARD;
}

/** The windows a case's decision log has settled: each entry with a window is one board. */
export function countCaseBoards(log = []) {
  return (Array.isArray(log) ? log : []).filter((entry) => entry?.threshold).length;
}

/**
 * How far the shock moves the pot: a whole share of it from -MARKET_SHOCK_WOBBLE
 * to +MARKET_SHOCK_WOBBLE hundredths, drawn from the window's seed alone (the
 * wall and the steps are drawn from it under other names), so a window played
 * again moves it the same. Signed, in pot units.
 */
export function drawShockSwing(seed, pot) {
  const share = Math.round((seededUnit(`shock:${seed}`) * 2 - 1) * MARKET_SHOCK_WOBBLE);
  return Math.round((Math.max(0, Number(pot) || 0) * share) / 100) || 0;
}

/** The run with `cost` paid out of the vault: the bank rail's 방금 and the season's spent column say so. */
function payFromVault(run, cost, draft) {
  const vault = run.vault - cost;
  return {
    ...run,
    vault,
    handVault: Math.min(run.handVault, vault),
    seasonSpent: run.seasonSpent + cost,
    lastChange: -cost,
    relicDraft: { ...draft, cost: draft.cost + cost },
  };
}

/**
 * The draft's three drawn again, for RELIC_REROLL_COST out of the vault: once a
 * draft, before anything is taken from it, from the draft's own seed and pool
 * (`getRerollSeed`), so a reload or the server draws the same three. Nothing
 * else moves -- the pot, the wall, the gauge and the board on the table are as
 * they were. A run that may not pay, or cannot, comes back as it was.
 */
export function rerollRelicOffer(run) {
  const current = normalizeRunState(run);
  const draft = current.relicDraft;
  const cost = getRerollCost();
  if (!canSpendAtDraft(current) || draft.reroll || draft.picked.length || current.vault < cost) return current;
  const offer = drawRelicOffer(getRerollSeed(draft.seed), draft.pool, draft.owned, draft.side ?? null);
  if (!offer.length) return current;
  return normalizeRunState({ ...payFromVault(current, cost, { ...draft, reroll: { offer } }), relicOffer: offer });
}

/**
 * One more relic out of the three on the table, for RELIC_EXTRA_COST out of the
 * vault: once a draft, before the first is taken, with two or more still
 * offered. The first pick then leaves the other two for a second one
 * (`equipRelic`); the slots' cap and the swap are as for any take.
 */
export function buyExtraRelic(run) {
  const current = normalizeRunState(run);
  const draft = current.relicDraft;
  if (!canSpendAtDraft(current) || draft.extra || draft.picked.length || current.relicOffer.length < 2 || current.vault < RELIC_EXTRA_COST) return current;
  // G4: under the next rules one more is once a season (`extraBought`).
  if (current.extraBought && isNextOn()) return current;
  return normalizeRunState({ ...payFromVault(current, RELIC_EXTRA_COST, { ...draft, extra: true }), extraBought: true });
}

/**
 * G25 도구 다듬기 (RULES_MARK 8): one held tool's bonus REFINE_SHARE times, for REFINE_COST out of the vault: once a
 * draft, before the first pick, and once a season per tool. A run that may not pay, or cannot, comes back as it was.
 */
export function refineRelic(run, id) {
  const current = normalizeRunState(run);
  const draft = current.relicDraft;
  if (!isRefineOn() || !canSpendAtDraft(current) || draft.refine || draft.picked.length || current.vault < REFINE_COST) return current;
  if (!listRefinable(current.relics, current.refined ?? []).includes(id)) return current;
  return normalizeRunState({ ...payFromVault(current, REFINE_COST, { ...draft, refine: id }), refined: [...(current.refined ?? []), id] });
}

/** What a practice run borrowed, handed back. */
function endPractice(run) {
  if (!run.practice) return run;
  const { record: _record, ...held } = run.practice;
  return { ...run, ...held, practice: null };
}

/**
 * The run a case opens with. A case that closed has already moved its pot to
 * the vault and dealt the REBOOT board -- and its relic offer -- so both stay.
 * A case abandoned mid-run forfeits its pot and opens on the base rules, with
 * the season's relics and the stances it has mastered applied.
 *
 * A case that already has a summary (`replayOf`) opens as practice. Playing a
 * closed case again used to bank a second pot into the vault, draft a second
 * relic and add to mastery every time, so the vault the ending reads per case
 * could be filled by repeating one. The replay plays the same table and keeps
 * none of it: the vault, the relics, the mastery and any draft still waiting
 * are remembered here and handed back when the replay closes or is left, the
 * summary keeps the table record of the case's first close, and its windows do
 * not move the season's schedule along (`getEscalationWindow`).
 *
 * "None of it" is the table. The story is the other way round, on purpose: a
 * case played again is that case as it now stands -- its outcome, what it cost
 * and what it carries into the next case replace the first play's (the retry
 * button says the earlier choices are thrown away), and the season counts the
 * case once (`getSeasonStrain`). Its ranking row replaces the run's earlier
 * one too, so repeating a case adds nothing to the board (useLocalRanking).
 *
 * `rules` is what the case being opened plays under. A board laid here follows
 * them; a REBOOT board and a draft the run already holds are kept as they are.
 */
export function openCaseRun(run, { replayOf = null, rules = ALL_RULES, caseId = null, resources = null, route = null } = {}) {
  const opened = normalizeRunState(run);
  const current = endPractice(opened);
  const rebooted = current.schema.mutations.includes("reboot");
  // A replay left half way hands back the draft it was holding, like the rest.
  const offer = rebooted || opened.practice ? current.relicOffer : [];
  const practice = replayOf
    ? {
        vault: current.vault,
        handVault: current.handVault,
        relics: current.relics,
        relicOffer: offer,
        relicDraft: current.relicDraft,
        stanceMastery: current.stanceMastery,
        bestMultiplier: current.bestMultiplier,
        logic: current.logic,
        linksOut: current.linksOut,
        record: replayOf.pushRecord ?? null,
      }
    : null;
  // `caseId` and `resources` stamp the opening snapshot (`stampCaseOpen`, S3),
  // with the route it opened on and the board it held (F1 step 2); a caller
  // that names no case leaves the run with none.
  // G34: a payment carried from the case before goes onto this open snapshot, and off the run.
  // 12-03 (sideCarry.js): so does what a story between cases moved in the
  // vault -- onto the next real case's snapshot, and onto it again when that
  // case is opened again after being left half way. A replay leaves it on the
  // run for the case it is waiting for.
  const { side: heldSide, recordBuy: _recordBuy, ...unstamped } = current;
  const carried = replayOf ? null : heldSide ?? (caseId && current.open?.caseId === caseId ? current.open.side ?? null : null);
  const { paid: _paid, side: _side, ...stamped } = stampCaseOpen({
    ...unstamped,
    ...(carried ? { side: carried } : {}),
    // B2: a real case opens on the links the last one handed on; a replay on
    // none (it holds them above), and a story case lets them lapse.
    linksIn: practice || current.story ? [] : current.linksOut,
    linksOut: [],
    runPot: 0,
    runHand: 0,
    // A real case left with a pot forfeits it, and the season counts it lost;
    // a replay's pot was never the season's.
    seasonLost: current.seasonLost + (opened.practice ? 0 : current.runPot),
    lastChange: 0,
    insuranceSpent: false,
    practice,
    relicOffer: practice ? [] : offer,
    relicDraft: practice ? null : current.relicDraft,
    schema: applyLockShut(rebooted
      ? current.schema
      : applyPeak(applyRelics(applySeasonEscalation(applyStanceMastery(BASE_SCHEMA, current.stanceMastery, rules), getEscalationWindow(current)), current.relics, rules), rules), current.logic?.streak, rules),
  }, { caseId, resources, route, focusCarry: readFocusCarry(current) });
  return replayOf && heldSide ? { ...stamped, side: heldSide } : stamped;
}

/**
 * G34 보상금 (settlementPay.js): `run` with the case `offer` names paid off out
 * of the vault, carried as `paid` to the next case's open snapshot. The same
 * run when the vault cannot hold the price.
 */
export function payCaseHarm(run, offer) {
  const current = normalizeRunState(run);
  const paid = normalizePaid(offer);
  if (!paid || current.vault < paid.cost) return current;
  const vault = current.vault - paid.cost;
  return normalizeRunState({ ...current, vault, handVault: Math.min(current.handVault, vault), seasonSpent: current.seasonSpent + paid.cost, lastChange: -paid.cost, paid });
}

/**
 * 14-b (RULES_MARK 28, recordBuy.js): `run` with an act's record bought out of
 * the vault at its act card, held as `recordBuy` for the case's first decision
 * to log (useChoiceCommit). The same run when the buy does not read, the vault
 * cannot hold it, or the run already holds one.
 */
export function buyActRecord(run, buy) {
  const current = normalizeRunState(run);
  const bought = normalizeRecordBuy(buy);
  if (!bought || current.recordBuy || current.practice || current.story || current.vault < bought.cost) return current;
  const vault = current.vault - bought.cost;
  return normalizeRunState({ ...current, vault, handVault: Math.min(current.handVault, vault), seasonSpent: current.seasonSpent + bought.cost, lastChange: -bought.cost, recordBuy: bought });
}

/**
 * 12-03 (sideCarry.js): `run` with what a story between cases won or lost
 * moved into the vault, once, and carried as `side` to the next case's open
 * snapshot. Only between the case the story follows (`after`, the run's open
 * snapshot) and the next one, with no carry already made and no replay on the
 * table; otherwise `run` itself, unchanged. A loss takes the vault to $0 and no
 * further, and the record says what was moved.
 */
export function carrySideCase(run, carry) {
  const side = normalizeSideCarry(carry);
  const current = normalizeRunState(run);
  if (!side || current.side || current.practice || current.open?.caseId !== side.after) return run;
  const amount = Math.max(-current.vault, side.amount);
  const vault = current.vault + amount;
  return normalizeRunState({
    ...current,
    vault,
    handVault: Math.min(current.handVault, vault),
    seasonGained: current.seasonGained + Math.max(0, amount),
    seasonLost: current.seasonLost + Math.max(0, -amount),
    lastChange: amount,
    side: { ...side, amount },
  });
}

/** G3: a board dealt with a streak that fills LOCK's cap has LOCK shut (`lockShut`); otherwise the board has no such key. */
function applyLockShut(schema, streak, rules) {
  const shut = isNextOn(rules) && rules.has("lock") && rules.has("logic") && isLockShutBy(streak);
  if (shut === (schema.lockShut === true)) return schema;
  if (shut) return { ...schema, lockShut: true };
  const { lockShut: _lockShut, ...open } = schema;
  return open;
}

/** Builds the next board from what just happened. */
/** A burn smaller than this is a scratch, not a fracture. */
export const FRACTURE_MIN_BURN = 8;

function applyFocusCarry(schema, { outcome, focusMode = "strike", focusCharge = 0, focusHits = 0, record = false } = {}, rules = ALL_RULES) {
  // G5 6막 진술 고정 (`record`): every cash carries its stance, charged or not.
  const carried = earnedStance(focusMode, focusCharge, focusHits, outcome) || (record && outcome === "cash" && FOCUS_MODES.includes(focusMode));
  if (!rules.has("stance") || !carried) return schema;
  const next = { ...schema, mutations: [...schema.mutations] };
  const addMutation = (id) => {
    if (!next.mutations.includes(id)) next.mutations.push(id);
  };
  if (focusMode === "strike") {
    next.chipsScale *= STRIKE_WAKE_CHIPS;
    next.stepMin += 2;
    next.stepMax += 3;
    addMutation("strikeWake");
  } else if (focusMode === "steady") {
    // G52 (RULES_MARK 16): 12 cooler and the wall 2 further (nextTableRules.js `getSteadyLine`).
    const line = getSteadyLine(rules);
    next.startGauge = Math.max(0, next.startGauge - line.cool);
    next.seconds += STEADY_LINE_SECONDS;
    next.wallMin += line.wall;
    next.wallMax += line.wall;
    addMutation("steadyLine");
  } else if (focusMode === "expose") {
    // Only a cash carries a stance, and a cash never deals BLACKOUT, so the
    // seal is all there is to lift.
    next.sealHighest = false;
    next.sealBreak = Math.min(next.sealBreak, 10);
    next.chipsScale = Math.max(next.chipsScale, BASE_SCHEMA.chipsScale);
    next.mutations = next.mutations.filter((id) => id !== "coldFeet");
    // G3 (the next rules): EXPOSE's carry pays too, a little under STRIKE WAKE and with no wider push.
    // G55 (RULES_MARK 16): ×1.35, ×1.33 from 22 (nextTableRules.js `getExposeCarry`).
    if (isNextOn(rules)) next.chipsScale *= getExposeCarry(rules);
    addMutation("exposedHand");
  }
  return next;
}

/**
 * The season's mastery, laid on a new board. It comes with the choice of
 * stance: a case that has no `stance` yet deals no mastery board, whatever the
 * run holds, and the run goes on holding it.
 */
function applyStanceMastery(schema, mastery = EMPTY_STANCE_MASTERY, rules = ALL_RULES) {
  if (!rules.has("stance")) return schema;
  const profile = getStanceMasteryProfile(mastery);
  const next = { ...schema, mutations: [...schema.mutations] };
  const addMutation = (id) => {
    if (!next.mutations.includes(id)) next.mutations.push(id);
  };
  if (profile.strike >= STANCE_MASTERY_GOAL) {
    next.chipsScale *= 1 + Math.min(0.18, profile.strike * 0.03);
    next.stepMin += 1;
    next.stepMax += 1;
    addMutation("strikeMastery");
  }
  if (profile.steady >= STANCE_MASTERY_GOAL) {
    next.startGauge = Math.max(0, next.startGauge - Math.min(12, profile.steady * 2));
    next.seconds += Math.min(6, profile.steady);
    next.wallMin += 1;
    next.wallMax += 1;
    addMutation("steadyMastery");
  }
  if (profile.expose >= STANCE_MASTERY_GOAL) {
    next.sealBreak = Math.max(0, next.sealBreak - Math.min(8, profile.expose));
    if (profile.expose >= STANCE_MASTERY_GOAL + 2) {
      next.faceDown = false;
      next.sealHighest = false;
    }
    addMutation("exposeMastery");
  }
  return next;
}

/**
 * The season leans in. A case late in the season used to play on exactly the
 * board the 프롤로그 did, and with the authored effects drifting slightly
 * smaller as the season went on, per-case peak pressure fell from 19-21 in the
 * first act to 14-16 from 사건 20 on: the fiftieth case was the easiest.
 *
 * Every `ESCALATION_STEP_WINDOWS` windows the run has played, the top of the
 * wall's band comes down by `ESCALATION_WALL_STEP` and the clock creeps a little
 * hotter, up to `ESCALATION_MAX_STEPS` steps -- about the length of a season.
 * Only the top of the band moves, so the lowest wall a board can draw, and with
 * it the sealed-card rule (`sealBreak - 1 + stepMax < wallMin`), is untouched,
 * and the band on the HUD still says exactly where the wall can be. It is read
 * off `windowIndex`, which a save carries and a restore never rolls back.
 */
export const ESCALATION_STEP_WINDOWS = 100;
const ESCALATION_MAX_STEPS = 4;
const ESCALATION_WALL_STEP = 2;
const ESCALATION_CREEP_STEP = 0.03;

function getSeasonEscalation(windowIndex = 0) {
  const steps = clamp(Math.floor((Number(windowIndex) || 0) / ESCALATION_STEP_WINDOWS), 0, ESCALATION_MAX_STEPS);
  return { steps, wallMax: -steps * ESCALATION_WALL_STEP, creep: round2(steps * ESCALATION_CREEP_STEP) };
}

/**
 * How far into the season the table has leaned: the windows the run has
 * played, less the ones that were practice. A replayed case keeps nothing
 * (`openCaseRun`), and that has to include the schedule -- every window used
 * to count, so replaying cases walked the wall down for the rest of the
 * season, for good.
 */
export function getEscalationWindow(run) {
  return Math.max(0, (Number(run?.windowIndex) || 0) - (Number(run?.practiceWindows) || 0));
}

function applySeasonEscalation(schema, windowIndex) {
  const { steps, wallMax, creep } = getSeasonEscalation(windowIndex);
  if (steps === 0) return schema;
  return { ...schema, wallMax: Math.max(schema.wallMin, schema.wallMax + wallMax), creep: round2(schema.creep + creep) };
}

/**
 * `rules` is what the board is dealt under (`tableUnlocks`): a way of breaking
 * the next board that the case does not have yet is not dealt, and the board
 * is the base one in that respect. The relics the run carries are applied
 * whatever the rules say -- they are held, not dealt -- and so is the season's
 * lean. With every rule, which is the default, this is the board it always was.
 */
/** 12-a (RULES_MARK 23): whether a BUST on `run`'s table deals the shallow BLACKOUT (SHALLOW_BLACKOUT_CASES, not NEW GAME+ or practice). */
export function isShallowBlackoutCase(run, rules = ALL_RULES) {
  return isMarkTwentyThreeOn(rules) && run?.veteran !== true && !run?.practice && SHALLOW_BLACKOUT_CASES.includes(run?.open?.caseId);
}

/** 20-a (RULES_MARK 37): how much closer a BUST on `run`'s table pulls BLACKOUT's wall: BLACKOUT_WALL_THIRTY_SEVEN from 2막 (21-a, RULES_MARK 38: to 7막), else BLACKOUT_WALL_SHIFT. */
export function blackoutWallFor(run, rules = ALL_RULES) {
  return blackoutWallAt(actOfCase(run?.open?.caseId) ?? 0, rules, BLACKOUT_WALL_SHIFT);
}

/** 21-b (RULES_MARK 39): how much of BLACKOUT's pull CARBON COPY holds back on `run`'s table: CARBON_COPY_HOLD_THIRTY_NINE from 2막, else CARBON_COPY_HOLD. */
export function carbonHoldFor(run, rules = ALL_RULES) {
  return carbonHoldAt(actOfCase(run?.open?.caseId) ?? 0, rules, CARBON_COPY_HOLD);
}

export function buildNextSchema({ outcome, cause, gauge, pushes, streak, burnAxis, caseClosed, relics = [], focusMode = "strike", focusCharge = 0, focusHits = 0, stanceMastery = EMPTY_STANCE_MASTERY, windowIndex = 0, rules = ALL_RULES, cascade = false, shock = false, sign = false, logicStreak = 0, twist = null, stanceLocked = null, shallowBlackout = false, blackoutWall = BLACKOUT_WALL_SHIFT, carbonHold = CARBON_COPY_HOLD }) {
  if (caseClosed) return applyLockShut(applyPeak(applyRelics(applySeasonEscalation(applyStanceMastery({ ...BASE_SCHEMA, mutations: ["reboot"] }, stanceMastery, rules), windowIndex), relics, rules), rules), logicStreak, rules);
  const schema = { ...BASE_SCHEMA, mutations: [] };
  if (outcome === "bust") {
    // G15: where this BUST went, for 숨 고르기 on the board it deals (`getBreathGauge`).
    if (isNextOn(rules) && rules.has("aftershock")) schema.bustHeat = Math.round(gauge);
    // G22 (RULES_MARK 8): after a BUST this hot, 숨 고르기 moves the wall further (`getBreathWall`).
    if (isMarkEightOn(rules) && rules.has("aftershock") && gauge >= BREATH_HOT_FROM) schema.breathHot = true;
    if (rules.has("blackout")) {
      // 12-a (RULES_MARK 23): 프롤로그 02 to 사건 03 deal the wall alone, SHALLOW_BLACKOUT_WALL closer, the cards face up.
      const shallow = shallowBlackout === true;
      // 20-a (RULES_MARK 37): from 2막 the wall comes BLACKOUT_WALL_THIRTY_SEVEN closer (`blackoutWallFor`); 21-a (RULES_MARK 38): 8막 BLACKOUT_WALL_SHIFT again.
      const shift = shallow ? SHALLOW_BLACKOUT_WALL : blackoutWall;
      if (shallow) schema.shallowBlackout = true;
      else schema.faceDown = true;
      if (!shallow && shift !== BLACKOUT_WALL_SHIFT) schema.blackoutWall = shift;
      schema.wallMin -= shift;
      schema.wallMax -= shift;
      schema.mutations.push("blackout");
    }
    if (rules.has("aftershock")) {
      schema.startGauge = AFTERSHOCK_START;
      schema.mutations.push("aftershock");
    }
    if (cause === "timeout" && rules.has("silence")) {
      schema.sedated = true;
      schema.seconds = SILENCE_SECONDS;
      schema.mutations.push("silence");
    }
  } else {
    // G5 4막 학습된 벽: NOAH learned the heat this cash was made at; the band
    // stands around it before anything else moves it.
    if (twistHasDevice(twist, "trainedWall")) Object.assign(schema, getTrainedBand(gauge, schema), { trained: true });
    if (gauge >= HEAT_DEBT_GAUGE && rules.has("heatDebt")) {
      const sink = hasRelic(relics, "heatSink");
      // G5 2막 뒤늦은 청구서: the case's twist bills more of the heat; HEAT SINK still wins.
      const bill = !sink && twistHasDevice(twist, "lateBill");
      schema.startGauge = Math.round(bill ? gauge * LATE_BILL_KEEP : gauge / (sink ? HEAT_SINK_SHARE : HEAT_DEBT_SHARE));
      if (bill) schema.lateBill = true;
      schema.seconds -= sink ? HEAT_SINK_SECONDS : HEAT_DEBT_SECONDS;
      schema.mutations.push("heatDebt");
    }
    if (streak >= OVERCLOCK_STREAK && rules.has("overclock")) {
      schema.chipsScale *= OVERCLOCK_CHIPS;
      schema.stepMin += OVERCLOCK_STEP[0];
      schema.stepMax += OVERCLOCK_STEP[1];
      schema.mutations.push("overclock");
    }
    if (pushes === 0 && rules.has("coldFeet")) {
      schema.sealHighest = true;
      schema.chipsScale *= COLD_FEET_CHIPS;
      schema.mutations.push("coldFeet");
    }
  }
  // CASCADE (B2): a link made boards ago comes back on this one; never with
  // BLACKOUT, whose wall already moved (the caller's link waits a board).
  // G32 (RULES_MARK 9): only the band's top end, LINK_TOP_WALL (`getLinkShift`).
  if (cascade && !schema.mutations.includes("blackout")) {
    const [bottom, top] = getLinkShift(isMarkNineOn(rules));
    schema.wallMin -= bottom;
    schema.wallMax -= top;
    schema.mutations.push("cascade");
  }
  // MARKET SHOCK (a week's device): the market moves this board's wall, on
  // top of whatever else moved it. Once a case; the caller decides which.
  if (shock) {
    schema.wallMin -= MARKET_SHOCK_WALL;
    schema.wallMax -= MARKET_SHOCK_WALL;
    schema.mutations.push("shock");
  }
  if (burnAxis && rules.has("fracture")) {
    schema.fracturedAxis = burnAxis;
    schema.mutations.push("fracture");
  }
  // G6 결재 판: the case's last board, under the next rules. First on the list, so the board's label reads it.
  if (sign && isNextOn(rules)) {
    schema.chipsScale *= SIGN_CHIPS;
    schema.mutations.unshift(SIGN_MARK);
  }
  // G5 6막 진술 고정: the case's first cash puts its stance on record, and every board after it, BUST or cash, is dealt in it.
  const record = rules.has("stance") && twistHasDevice(twist, "onRecord");
  const onRecord = record ? (outcome === "cash" && FOCUS_MODES.includes(focusMode) ? focusMode : FOCUS_MODES.includes(stanceLocked) ? stanceLocked : null) : null;
  if (onRecord) schema.stanceLocked = onRecord;
  return applyLockShut(applyPeak(applyRelics(applySeasonEscalation(applyStanceMastery(applyFocusCarry(schema, { outcome, focusMode, focusCharge, focusHits, record }, rules), stanceMastery, rules), windowIndex), relics, rules, carbonHold), rules), logicStreak, rules);
}

const UNLOCKED = Object.freeze({ focus: 0, focusCombo: 0, maxFocusCombo: 0, focusHits: 0 });

/**
 * The window as the case's rules read it. What a rule the case does not have
 * would have earned is not there to be settled: no streak, no groove an old
 * window held; no LOCK, no charge; no choice of stance, STRIKE. The reducer
 * already refuses those presses, so this only ever changes a window that came
 * from somewhere else -- a save made before the steps existed, a script. With
 * every rule the window is handed back as it is.
 */
function readWindowUnder(window, rules) {
  const logic = rules.has("logic");
  const lock = rules.has("lock");
  const stance = rules.has("stance");
  if (!window || (logic && lock && stance)) return window;
  return { ...window, ...(logic ? null : { groove: 0 }), ...(lock ? null : UNLOCKED), ...(stance ? null : { focusMode: "strike" }) };
}

/**
 * Settles a closed window against the run. Returns the verdict the runtime logs
 * and the reveal prints, and the run state the next window is dealt from.
 *
 * `rules` is what the case on the table plays under, and decides what this
 * window can earn and how the next board can break:
 *
 *   logic      without it the streak pays nothing and is neither added to
 *              nor taken, whatever the run carries into the case.
 *   lock       without it there is no charge, so no LOCK pot and no stance.
 *   stance     without it LOCK is STRIKE, it carries nothing into the next
 *              board, and mastery does not advance.
 *   overclock  without it the chain is not counted. It used to be counted in
 *              every case, and counting it through the steps before OVERCLOCK
 *              would let the first cash of the step that has it deal one.
 *
 * `nextRules` is what the board dealt here will be played under: the same
 * rules, except on the window that closes a case, where the caller passes the
 * next case's. That board and the draft offered with it belong to the next
 * case, so a draft is offered only when the next case has `relics`. What the
 * run already holds -- relics, mastery, a draft still waiting, the board on
 * the table -- is left as it is under any rules.
 *
 * The logic streak is settled here on every window (`advanceLogic`): `forced`
 * says the room played the card, `offered` is the directions the scene had on
 * the table (`listOfferedDirections`). The pot is paid on the streak as this window's card left it.
 *
 * `audit` is the case's audit before this window (`countAudit` over the
 * case's log): read only in a case whose `rules` have it (auditRisk.js), which
 * judges it on the window that closes the case.
 *
 * `cascade` says a link is due on the board this window deals (cascadeRisk.js,
 * `isLinkDue` over the case's log, false on a table without links). It is
 * dealt unless the case closes here or the board is a BLACKOUT one.
 *
 * `shock` says the board this window deals is the case's MARKET SHOCK board
 * (`isShockDue` over the case's log, false under any week without it): the
 * pot stacked so far swings, and the board's wall comes closer.
 *
 * `narrows` and `scouts` are the second and first looks the case has bought
 * before this window (`countNarrows`, `countScouts` over its log): what the
 * next look costs (G2, and G13 under RULES_MARK 7). `freeScout` says the case
 * has opened a record and not yet taken its free look (nextTableRules.js
 * `isScoutFree`, 10-b): under RULES_MARK 19 a first look here costs 믿음 0.
 */
export function resolveWindow({ run, window: closedWindow, card, forced, offered, caseClosed = false, offerRelics = false, relicPool = DEFAULT_RELIC_POOL, rules = ALL_RULES, nextRules = rules, audit = 0, cascade = false, shock = false, sign = false, narrows = 0, scouts = 0, freeScout = false }) {
  const window = readWindowUnder(closedWindow, rules);
  const current = normalizeRunState(run);
  const relics = current.relics;
  const outcome = window?.status === "cashed" ? "cash" : "bust";
  // A window that bust and was then reloaded under its slam comes back as left;
  // what it bust on is what breaks the next board.
  const cause = outcome === "cash" ? "cash" : (window?.cause === "abandon" && window?.closedAs) || window?.cause || "push";
  const gauge = clamp(Number(window?.gauge) || 0, 0, GAUGE_MAX);
  const multiplier = outcome === "cash" ? getMultiplier(gauge) : 0;
  // Under the next rules (RULES_MARK 5) the chips are paid as the window was
  // dealt and showed them (`getTableSchema`: a week's, a case's or an act's rule
  // laid over the run's board). Before, the run's bare board paid MERGER's ×1.5
  // and every chipsFactor as ×1; rows of the older marks are re-checked as they were.
  // G5 2막 (`getPaidChips`): the case's twist may thin a cash at 60 and over.
  const chips = card ? getPaidChips(card, isNextOn(rules) && window?.schema ? window.schema : current.schema, gauge, getCaseTwist(current, rules), rules) : 0;
  const reachedGroove = Math.max(0, Number(window?.groove) || 0);
  const focusCharge = Math.max(0, Number(window?.focus) || 0);
  const focusMode = normalizeFocusMode(window?.focusMode);
  // G1~G7 (nextTableRules.js): what the next rules change in this settlement.
  const next = isNextOn(rules);
  const focusBonus = outcome === "cash" ? getFocusBonus(focusCharge, focusMode, next) : getFocusBonus(0, focusMode, next);
  // The streak after this window's card: its direction (사람 or 자리,
  // `getLogicDirection`, C-3). Without the rule the direction is false,
  // "not in play", and a card the room played is not the hand's pick (null:
  // the bust still ends the streak). Two relics bend it: ENCORE holds the
  // streak through a bust, every bust; METRONOME
  // lets a change of direction count as a switch one scene longer after a rise.
  const logicOn = rules.has("logic");
  const logicType = logicOn && (forced ? null : getLogicDirection(card));
  const streak = advanceLogic(current.logic, {
    type: logicType,
    tier: getHeatTier(outcome, gauge),
    offered,
    bustHolds: hasRelic(relics, "encore"),
    reach: hasRelic(relics, "metronome"),
    hold: hasRelic(relics, "fieldNote") ? LOGIC_HOLD - 1 : LOGIC_HOLD,
    halve: next,
    // 11-a (RULES_MARK 20): the streak remembers a switch in it, which lets it past LOGIC_HELD_CAP.
    answers: isMarkTwentyOn(rules),
  });
  const focusHits = Math.trunc(Number(window?.focusHits) || 0);
  // G1 눈에 띔: the points this card's direction holds now, and whether this cash
  // was caught (below EXPOSURE_HEAT, drawn from the seed). A charged EXPOSE cash
  // is never caught (G3), and a story run or a replay is not watched.
  const exposure = next && logicOn && current.story !== true && !current.practice ? getExposure(streak.logic.held) : 0;
  // G4: AUDIT CONTACT (반재욱) looks away from 눈에 띔 too, so its low cash is never caught.
  const shielded = next && ((earnedStance(focusMode, focusCharge, focusHits, outcome) && focusMode === "expose") || hasRelic(relics, "auditContact"));
  const catchChance = getCatchChance(exposure);
  const caught = outcome === "cash" && exposure > 0 && !shielded && gauge < EXPOSURE_HEAT && seededUnit(`exposure:${window?.seed ?? current.windowIndex}`) < catchChance;
  if (caught) {
    const { answered, ...halved } = streak.logic;
    const left = Math.floor(streak.logic.streak / 2);
    streak.logic = { ...halved, streak: left, ...(answered && left > 0 ? { answered } : null) };
  }
  // What the hand earned before LOCK: the streak this card made (or the groove
  // a window put down before 2026-10-10 still holds, see `getHandBonus`).
  const paidStreak = logicOn ? streak.logic.streak : 0;
  // 11-a (RULES_MARK 20): a streak that only held its direction stops at LOGIC_HELD_CAP (`getLogicCapFor`).
  const handRule = { next, gauge, rules, logicCap: getLogicCapFor(streak.logic, rules) };
  const earnedBonus = outcome === "cash" ? getHandBonus(reachedGroove, 0, focusMode, paidStreak, handRule) : 1;
  const handBonus = outcome === "cash" ? getHandBonus(reachedGroove, focusCharge, focusMode, paidStreak, handRule) : 1;
  // Practice builds no mastery, so it cannot be repeated into a stance relic either.
  const stanceMastery = current.practice || !rules.has("stance")
    ? current.stanceMastery
    : advanceStanceMastery(current.stanceMastery, { outcome, focusMode, focusCharge, focusHits });
  // A caught board (G1) pays no pot: the cash still settles its card, and the streak was halved above.
  const paysPot = outcome === "cash" && !caught;
  // G4 (relicsNext.js): under the next rules a tool whose condition holds on
  // this cash multiplies its pot. The whole pot, so the streak's and LOCK's
  // shares below keep their proportions.
  const boost = paysPot && isNextOn(rules)
    ? readRelicBoost(relics, {
      gauge,
      pushes: Number(window?.pushes) || 0,
      move: streak.move,
      // G21 (RULES_MARK 8): the first board past METRONOME_HOLD in a row on one direction.
      heldPast: isMarkEightOn(rules) && logicOn && streak.logic.held === METRONOME_HOLD + 1,
      streak: logicOn ? streak.logic.streak : 0,
      afterBust: current.lastOutcome === "bust",
      mutations: current.schema.mutations,
      clockLeft: 1 - (Number(window?.elapsed) || 0) / Math.max(1, Number(window?.schema?.seconds) || current.schema.seconds),
      focusMode,
      focusCharged: focusCharge >= STANCE_CHARGE,
    }, isMarkSevenOn(rules) ? RELIC_BOOST_CAP : Infinity, isMarkEightOn(rules) ? current.refined ?? [] : [], rules)
    : { fired: [], factor: 1 };
  // G30 (RULES_MARK 9): a cash EDGE_CASH_REACH or less under the real wall pays EDGE_CASH_BONUS more (`withEdgeBonus`).
  const edge = paysPot && isMarkNineOn(rules) && readEdgeCash(window) !== null;
  const potFactor = withEdgeBonus(boost, edge);
  const basePot = paysPot ? Math.round(chips * multiplier * potFactor) : 0;
  const pot = paysPot ? Math.round(chips * multiplier * handBonus * potFactor) : 0;
  // The hand's share of the pot, told apart: what the streak earned, and what
  // LOCK added on top of it under the cap.
  const logicPot = paysPot ? Math.min(pot, Math.round(chips * multiplier * earnedBonus * potFactor)) - basePot : 0;
  const focusPot = pot - basePot - logicPot;
  // INSURANCE: once a case, the wall leaves a third of the pot. At half it lifted
  // the best heartbeat play to 0.59 of a wall-seeing player, against a 0.60 cap.
  // TESTIMONY (오진우의 진술, C-7): the time limit was a setting, so a window
  // the clock ran out on leaves half the pot, every time; it is still a bust
  // (the scene is skipped, BLACKOUT and SILENCE are dealt). It comes before
  // INSURANCE, which is then not spent on that bust.
  const clockKept = outcome === "bust" && cause === "timeout" && hasRelic(relics, "testimony") && current.runPot > 0;
  const insured = !clockKept && outcome === "bust" && hasRelic(relics, "insurance") && !current.insuranceSpent && current.runPot > 0;
  // G5 1막 떠넘겨진 손실 (actTwists.js): the case's first BUST keeps INSURANCE's
  // share, and the hand's 사람 피해 rises (`getBustEffect`). The tool goes first, and
  // the two share the one spend: a case is never kept twice.
  const passedDown = !clockKept && !insured && outcome === "bust" && !current.insuranceSpent && current.runPot > 0 && twistHasDevice(getCaseTwist(current, rules), "passedDown");
  const keptShare = clockKept ? TESTIMONY_SHARE : insured || passedDown ? INSURANCE_SHARE : 0;
  const insuredPot = keptShare ? Math.floor(current.runPot / keptShare) : 0;
  const lostPot = outcome === "bust" ? current.runPot - insuredPot : 0;
  // A relic that bent the streak says so in the reveal: a bust that left a
  // streak standing, and a switch that only the longer reach allowed.
  const encored = streak.move === "bust" && streak.logic.streak > 0;
  const reached = streak.move === "switch" && !current.logic.rose;
  // FIELD NOTES grew the streak a window before the hold would have.
  const noted = streak.move === "grow" && streak.logic.held === LOGIC_HOLD - 1;
  // `runHand` is the hand's whole share, streak and LOCK: the ending's vault
  // slack reads the vault without it, and neither is reading the table.
  const runHandAfter = outcome === "cash" ? current.runHand + logicPot + focusPot : keptShare ? Math.floor(current.runHand / keptShare) : 0;
  // G42 (RULES_MARK 10): the chain asks for ×32 (getHotCashMultiplier); a row of 9 or less for ×4.
  // G46 (RULES_MARK 12): a cash with the heartbeat at HOT_CASH_BPM or over instead (isHotCash); a row of 11 or less as before.
  const hotStreak = rules.has("overclock") && outcome === "cash" && isHotCash({ multiplier, gauge, window, rules, bpmOf: getHeartbeatBpm }) ? current.streak + 1 : 0;
  const stackedPot = outcome === "cash" ? current.runPot + pot : insuredPot;
  // MARKET SHOCK: on the window that deals the case's shock board, the pot
  // stacked so far moves (up or down) before anything else reads it.
  const shocked = shock === true && !caseClosed && current.story !== true && !current.practice;
  const shockSwing = shocked ? drawShockSwing(window?.seed ?? current.windowIndex, stackedPot) : 0;
  const runPotAfter = stackedPot + shockSwing;
  // A practice run closes a case the table has already been paid for: nothing
  // moves to the vault, and the next case is dealt what the season held before.
  const practice = caseClosed ? current.practice : null;
  // AUDIT, in a case whose rules have it (auditRisk.js): null, or this window's step
  // and on the close the part of the vault's share and the hand's it takes.
  const audited = settleAudit({ run: current, rules, count: audit, busted: outcome === "bust", gauge, pushes: window?.pushes, closed: caseClosed && !practice, secured: runPotAfter, hand: runHandAfter, shield: shielded, tilt: getStoryTilt(current, rules)?.audit ?? 0, smooth: isMarkNineOn(rules) });
  const secured = caseClosed && !practice ? runPotAfter - (audited?.lost ?? 0) : 0;
  // IDLE MONEY (B4): on a season's own close under the week that has it, the
  // vault held through the case shrinks before the case's pot is banked. Not
  // in story mode (no week's rule) nor in a replay (its vault is lent).
  const erodes = caseClosed && !practice && !current.practice && current.story !== true;
  const eroded = erodes ? getIdleErosion(current.weekRule, current.vault) : 0;
  const handEroded = erodes ? getIdleErosion(current.weekRule, current.handVault) : 0;
  // The hand's money for the bank rail: the cash's pot less what a closing
  // audit took, or what the wall and the audit took. A replay's hand is still
  // shown; the season's totals are the real cases'.
  const won = (outcome === "cash" ? pot : 0) + Math.max(0, shockSwing);
  const taken = lostPot + (audited?.lost ?? 0) + eroded + Math.max(0, -shockSwing);
  const burn = card ? getCardBurn(card, current.schema) : null;
  const fractureAxis = burn && Math.abs(burn.value) >= FRACTURE_MIN_BURN ? burn.key : null;
  const nextSchema = buildNextSchema({
    outcome,
    cause,
    gauge,
    pushes: Number(window?.pushes) || 0,
    streak: hotStreak,
    burnAxis: fractureAxis,
    caseClosed,
    relics: practice?.relics ?? relics,
    focusMode,
    focusCharge,
    focusHits,
    stanceMastery: practice?.stanceMastery ?? stanceMastery,
    windowIndex: getEscalationWindow(current) + (current.practice ? 0 : 1),
    rules: caseClosed ? nextRules : rules,
    cascade,
    shock: shocked,
    sign: sign === true && !caseClosed,
    logicStreak: logicOn ? streak.logic.streak : current.logic.streak,
    twist: caseClosed ? null : getCaseTwist(current, rules),
    stanceLocked: current.schema.stanceLocked ?? null,
    // 12-a (RULES_MARK 23): 프롤로그 02 to 사건 03 deal BLACKOUT's wall alone, in a season begun at 23 that is not NEW GAME+.
    shallowBlackout: isShallowBlackoutCase(current, rules),
    // 20-a (RULES_MARK 37): from 2막 BLACKOUT's wall 4, in a season begun at 37.
    blackoutWall: blackoutWallFor(current, rules),
    // 21-b (RULES_MARK 39): from 2막 CARBON COPY holds back 2 of it, in a season begun at 39.
    carbonHold: carbonHoldFor(current, rules),
  });
  const nextMutations = describeMutations(nextSchema);
  const relicProcs = [
    ...(insured ? ["insurance"] : []),
    ...(encored ? ["encore"] : []),
    ...(reached ? ["metronome"] : []),
    ...(noted ? ["fieldNote"] : []),
    ...(clockKept ? ["testimony"] : []),
    ...(audited?.spared ? ["auditContact"] : []),
    ...nextMutations.map((mutation) => mutation.softenedBy).filter(Boolean),
    ...boost.fired,
  ];
  // The draft this close deals (`openRelicDraft`); the one the run held before
  // this window was written onto its log entry (useChoiceCommit) and goes.
  const drafted = practice
    ? { relicOffer: practice.relicOffer, relicDraft: practice.relicDraft }
    : caseClosed && offerRelics && nextRules.has("relics")
      // G33 (RULES_MARK 9): the side the case closed on hands one card over (relics.js `HANDED_RELICS`).
      ? openRelicDraft(window?.seed ?? current.windowIndex, relicPool, relics, isMarkNineOn(rules) ? handedSideOf((logicOn ? streak.logic : current.logic).type) : null)
      : { relicOffer: [], relicDraft: null };
  const relicOffer = drafted.relicOffer;
  const verdict = {
    outcome,
    cause,
    practice: Boolean(practice),
    gauge: Math.round(gauge),
    wall: Number(window?.wall) || 0,
    pushes: Number(window?.pushes) || 0,
    // B1: the look was spent on this window, so its 믿음 is billed (applyGauntletEffect) and the log says so.
    scouted: window?.scouted === true,
    // G13 (RULES_MARK 7): the first look's price, the case's nth (`scoutTrustAt`), written only when spent.
    // 10-b (RULES_MARK 19): 0 on the case's first look after it opened a record (`scoutPriceUnder`).
    // 14-a (RULES_MARK 27): 1 for a paid look (the case's cap is the table's to keep, and the recheck's: `paid` 0 here).
    ...(window?.scouted === true && isMarkSevenOn(rules) ? { scoutTrust: scoutPriceUnder(rules, scouts, freeScout, 0) } : {}),
    // The second look (B1, 11-18), written only when spent: SCOUT_NARROW_TRUST more.
    ...(window?.scouted === true && window?.narrowed === true ? { narrowed: true, ...(next ? { narrowTrust: narrowTrustAt(narrows) } : {}) } : {}),
    // G30: the cash closed EDGE_CASH_REACH or less under the wall and was paid for it.
    ...(edge ? { edge: true } : {}),
    // G7: 숨 고르기 was pressed on this window.
    ...(window?.breathed === true ? { breathed: true } : {}),
    // G6: this window was the case's 결재 판, and the cell it showed.
    ...(current.schema.mutations.includes(SIGN_MARK) ? { sign: true } : {}),
    // G1: the 눈에 띔 this window's direction held, the chance a cash under the line was caught, and whether it was.
    ...(exposure > 0 ? { exposure: { points: exposure, chance: catchChance, caught } } : {}),
    // G3: a charged EXPOSE cash, which no audit mark or 눈에 띔 reaches.
    ...(shielded ? { auditShield: true } : {}),
    // G5 1막: the case's twist kept a share of this BUST's pot, and 사람 피해 pays (`getBustEffect`).
    ...(passedDown ? { passedDown: true } : {}),
    elapsed: round2(Number(window?.elapsed) || 0),
    chips,
    multiplier,
    resourceMultiplier: outcome === "cash" ? getResourceMultiplier(gauge) : 0,
    pot,
    lostPot,
    insuredPot,
    secured,
    // B4, under the week that has it: what the close took from the vault held through the case.
    ...(eroded ? { eroded } : {}),
    // MARKET SHOCK, on the window that dealt it: the wall it moved and what it did to the pot.
    ...(shocked ? { shock: { wall: MARKET_SHOCK_WALL, pot: shockSwing } } : {}),
    // Only on a table that counts it: the audit after this window, and on the
    // close whether it took its part and how much (`secured` is after it).
    // G35 (RULES_MARK 9): `count` is the tally of heats and `level` its smoothness (DecisionReveal reads which audit caught).
    ...(audited ? { audit: { count: audited.count, caught: audited.caught, lost: audited.lost, ...(audited.level === undefined ? {} : { level: audited.level }) } } : {}),
    fracturedAxis: current.schema.fracturedAxis,
    fractureRate: current.schema.fractureRate,
    nextMutations,
    // B2, on a table that counts links: the reveal's line when this cash made one.
    link: describeLinkMade(current, { cashed: outcome === "cash", burn }, rules, isMarkNineOn(rules)),
    relicProcs,
    relicOffer,
    // Carried on the closing entry of a replayed case, where the summary's
    // table record is read from (`createTableRecord`).
    ...(practice?.record ? { firstRecord: practice.record } : {}),
    focus: {
      charge: Math.round(focusCharge),
      mode: focusMode,
      label: focusBonus.label,
      combo: Math.max(0, Math.trunc(Number(window?.focusCombo) || 0)),
      maxCombo: Math.max(0, Math.trunc(Number(window?.maxFocusCombo) || 0)),
      hits: focusHits,
      resourceMultiplier: focusBonus.resource,
      // What LOCK added to this pot, after the hand's cap.
      potMultiplier: round2(handBonus / earnedBonus),
      pot: focusPot,
      tier: focusBonus.tier,
      stanceEarned: !current.practice && rules.has("stance") && earnedStance(focusMode, focusCharge, focusHits, outcome),
      masteryCount: stanceMastery[focusMode],
    },
    // The streak's own line of the verdict, on every window: the card's
    // direction (`type`, "even" for a card that leans neither way),
    // the tier the window closed in, whether the pressure had risen going into
    // it, what that did to the streak (`advanceLogic`'s move) and the streak
    // after. The case summary's record is built from these. `held` is how many
    // windows in a row the direction has now been picked, `bonus` is what
    // the hand's pot was multiplied by before LOCK and `pot` what that added.
    logic: {
      type: logicType || null,
      tier: streak.logic.heat,
      rose: current.logic.rose,
      move: streak.move,
      streak: streak.logic.streak,
      held: streak.logic.held,
      bonus: earnedBonus,
      ...(hasRelic(relics, "fieldNote") ? { hold: LOGIC_HOLD - 1 } : {}),
      pot: logicPot,
    },
  };
  const settled = {
    practice: current.practice,
    veteran: current.veteran,
    // 15-d (RULES_MARK 34): a NEW GAME+ season's twist seed and last ending go on with the run. Before 34 they were
    // left behind at the first close, so G36's places held for the season's first window only (15차-측정 15-d).
    ...(current.veteran && current.twistSeed && runPlaysThirtyFour(current) ? { twistSeed: current.twistSeed, ...(current.lastEnding ? { lastEnding: current.lastEnding } : {}) } : {}),
    story: current.story,
    weekRule: current.weekRule,
    ...(current.weekEdition ? { weekEdition: current.weekEdition } : {}),
    rulesMark: current.rulesMark,
    // The closing commit writes what the case hands on (cascadeRisk.js `carryLinksOut`).
    linksIn: current.linksIn,
    linksOut: current.linksOut,
    // What the case opened on (S3): its row carries it at the close.
    open: current.open,
    windowIndex: current.windowIndex + 1,
    practiceWindows: current.practiceWindows + (current.practice ? 1 : 0),
    runPot: caseClosed ? 0 : runPotAfter,
    vault: current.vault - eroded + secured,
    streak: hotStreak,
    busts: current.busts + (outcome === "bust" ? 1 : 0),
    cashes: current.cashes + (outcome === "cash" ? 1 : 0),
    bestMultiplier: Math.max(current.bestMultiplier, multiplier || 1),
    lastOutcome: outcome,
    lastGauge: gauge,
    bestFocusCombo: Math.max(current.bestFocusCombo, verdict.focus.maxCombo),
    focusHits: current.focusHits + verdict.focus.hits,
    stanceMastery,
    runHand: caseClosed ? 0 : runHandAfter,
    handVault: current.handVault - handEroded + (caseClosed ? runHandAfter - (audited?.handLost ?? 0) : 0),
    lastChange: won - taken,
    seasonGained: current.seasonGained + (current.practice ? 0 : won),
    seasonLost: current.seasonLost + (current.practice ? 0 : taken),
    seasonSpent: current.seasonSpent,
    logic: streak.logic,
    relics,
    relicOffer,
    relicDraft: drafted.relicDraft,
    insuranceSpent: !caseClosed && (current.insuranceSpent || insured || passedDown),
    ...(current.extraBought ? { extraBought: true } : null),
    // 12-d (display only): the tools that worked on this window, counted for the act (relicWork.js).
    relicWork: addRelicWork(current.relicWork, relicProcs, current.open?.caseId, { practice: Boolean(practice) }),
    schema: nextSchema,
  };
  return { verdict, nextRun: normalizeRunState(practice ? endPractice(settled) : settled) };
}

/**
 * Who holds a window. The saved `openSeed` is `<window seed>#<tab token>`: the
 * seed says which window was touched, the token says which tab touched it, so
 * a second tab on the same window can be told apart from a reload of the first.
 * A window that closed before it was settled adds `~<cause>` (`createOpenSeed`).
 */
export function splitOpenSeed(openSeed) {
  if (typeof openSeed !== "string" || !openSeed) return { seed: null, token: null, closedAs: null };
  const index = openSeed.lastIndexOf("#");
  if (index < 0) return { seed: openSeed, token: null, closedAs: null };
  const [token, closedAs = null] = openSeed.slice(index + 1).split(CLOSED_MARK);
  return { seed: openSeed.slice(0, index), token, closedAs: CLOSED_CAUSES.has(closedAs) ? closedAs : null };
}

/**
 * The hold a tab writes on a window. `closedAs` is set when the window has
 * already bust: the table writes that before the slam is painted, so a reload
 * under the slam -- with the wall on screen -- finds the window closed rather
 * than fresh. A window nobody touched used to leave no hold at all, and timing
 * out and pressing F5 dealt the same wall again with the answer known.
 */
const CLOSED_MARK = "~";

export function createOpenSeed(seed, tabToken, closedAs = null) {
  return `${seed}#${tabToken}${CLOSED_CAUSES.has(closedAs) ? `${CLOSED_MARK}${closedAs}` : ""}`;
}

/**
 * Whether the stored save is ahead of the run this tab is about to write.
 *
 * A newer revision alone is not a conflict: another tab that only opened the
 * game, resumed it, or looked at a held bet writes the same run back. What this
 * tab must never write over is play it has not seen -- a different run, a
 * window settled past this tab's, or a window another tab has taken hold of.
 */
export function isSaveAheadOf(stored, payload, tabToken) {
  if (!stored || typeof stored !== "object") return false;
  if (stored.runId !== payload?.runId) return true;
  const storedRun = stored.dynamics ?? {};
  const ownRun = payload?.dynamics ?? {};
  const storedWindow = Number(storedRun.windowIndex) || 0;
  const ownWindow = Number(ownRun.windowIndex) || 0;
  if (storedWindow > ownWindow) return true;
  if (storedWindow < ownWindow) return false;
  const storedHold = splitOpenSeed(storedRun.openSeed);
  if (!storedHold.seed) return false;
  const ownHold = splitOpenSeed(ownRun.openSeed);
  return storedHold.token !== tabToken && storedHold.token !== ownHold.token;
}

/**
 * A recovery slot is a way back from a broken save, not a way back from the
 * wall. Restoring one rolls the story back to the slot; the table record since
 * the slot comes along. Busts settled after the slot stay in the log (as system
 * entries the ledger and the ending read), the pot they wiped stays wiped, the
 * board they broke stays broken, and the window count never goes backwards, so
 * the next window is a fresh draw.
 */
export function carryTableRecordIntoRestore(restored, current) {
  if (!restored || !current || restored.runId !== current.runId) return restored;
  const restoredRun = normalizeRunState(restored.dynamics);
  const currentRun = normalizeRunState(current.dynamics);
  if (currentRun.windowIndex <= restoredRun.windowIndex) return restored;
  const restoredLog = Array.isArray(restored.log) ? restored.log : [];
  const currentLog = Array.isArray(current.log) ? current.log : [];
  const sameCase = restored.currentCase === current.currentCase;
  const lostBusts = sameCase
    ? currentLog.slice(restoredLog.length).filter((entry) => entry?.threshold?.busted)
    : [];
  const bustedSince = currentRun.busts > restoredRun.busts;
  const carried = lostBusts.map((entry) => ({
    isSystemEvent: true,
    nodeId: entry.nodeId,
    caseId: entry.caseId,
    choiceId: "table-record-carry",
    title: "TABLE RECORD",
    choice: runLines.tableRecordCarry,
    effect: {},
    threshold: entry.threshold,
    resourcesBefore: restored.resources,
    resourcesAfter: restored.resources,
  }));
  return {
    ...restored,
    log: [...restoredLog, ...carried],
    dynamics: serializeRunState({
      ...restoredRun,
      windowIndex: currentRun.windowIndex,
      practiceWindows: Math.max(restoredRun.practiceWindows, currentRun.practiceWindows),
      busts: Math.max(restoredRun.busts, currentRun.busts),
      cashes: Math.max(restoredRun.cashes, currentRun.cashes),
      bestMultiplier: Math.max(restoredRun.bestMultiplier, currentRun.bestMultiplier),
      runPot: bustedSince ? 0 : restoredRun.runPot,
      runHand: bustedSince ? 0 : restoredRun.runHand,
      streak: bustedSince ? 0 : restoredRun.streak,
      // A bust since the slot took the streak, and the longest it has been is
      // the record's.
      logic: {
        ...restoredRun.logic,
        streak: bustedSince ? 0 : restoredRun.logic.streak,
        best: Math.max(restoredRun.logic.best, currentRun.logic.best),
      },
      bestFocusCombo: Math.max(restoredRun.bestFocusCombo, currentRun.bestFocusCombo),
      focusHits: Math.max(restoredRun.focusHits, currentRun.focusHits),
      stanceMastery: normalizeStanceMastery({
        strike: Math.max(restoredRun.stanceMastery.strike, currentRun.stanceMastery.strike),
        steady: Math.max(restoredRun.stanceMastery.steady, currentRun.stanceMastery.steady),
        expose: Math.max(restoredRun.stanceMastery.expose, currentRun.stanceMastery.expose),
      }),
      // Relics are table record too: a rollback keeps what was drafted since and
      // cannot hand an INSURANCE payout back.
      relics: [...new Set([...restoredRun.relics, ...currentRun.relics])],
      relicOffer: [],
      insuranceSpent: restoredRun.insuranceSpent || currentRun.insuranceSpent,
      ...(restoredRun.extraBought || currentRun.extraBought ? { extraBought: true } : null),
      schema: bustedSince ? currentRun.schema : restoredRun.schema,
      lastOutcome: bustedSince ? "bust" : restoredRun.lastOutcome,
      openSeed: null,
      openCardId: null,
    }),
  };
}

/** The card the room plays for you when the window busts with nothing staged. */
export function getForcedCard(choices = [], schema = BASE_SCHEMA) {
  const playable = choices.filter((choice) => choice && choice.type !== "reframe");
  if (!playable.length) return null;
  const weight = (choice) => Math.abs(getCardBurn(choice, schema)?.value ?? 0);
  return playable.reduce((worst, choice) => (weight(choice) > weight(worst) ? choice : worst), playable[0]);
}

/**
 * The two cards the room picks out of a hand on its own: the one a sealed hand
 * locks (`getSealedCardId`) and the one it plays when the window closes with
 * nothing staked (`getForcedCard`). Both read only the hand and the board, so
 * the table reads them once per deal instead of asking the engine twice.
 */
export function readRoomCards(choices = [], schema = BASE_SCHEMA) {
  return { sealedId: getSealedCardId(choices, schema), forcedCard: getForcedCard(choices, schema) };
}

/**
 * The run's push record, rebuilt from the decision log so a resumed save and a
 * live run agree on it.
 */
export function createGauntletLedger(log = []) {
  let busts = 0;
  let cashes = 0;
  let bestMultiplier = 1;
  let potBanked = 0;
  let potLost = 0;
  let pushes = 0;
  let bestLogic = 0;
  let grooveBanked = 0;
  for (const entry of log) {
    const threshold = entry?.threshold;
    if (!threshold) continue;
    if (threshold.busted) busts += 1;
    else cashes += 1;
    bestMultiplier = Math.max(bestMultiplier, Number(threshold.potMultiplier) || 1);
    potBanked += Number(threshold.pot) || 0;
    potLost += Number(threshold.lostPot) || 0;
    pushes += Number(threshold.pushes) || 0;
    bestLogic = Math.max(bestLogic, Number(threshold.logic?.streak) || 0);
    // What the hand added before LOCK: the streak's share. An entry logged
    // before 2026-10-10 holds it on another line (`tempo`), and a case that
    // was open across that day still counts those entries.
    grooveBanked += Number(threshold.logic?.pot ?? threshold.tempo?.groovePot) || 0;
  }
  return { busts, cashes, bestMultiplier: round2(bestMultiplier), potBanked, potLost, pushes, bestLogic, grooveBanked };
}

/**
 * The table record a case summary keeps. A replayed case keeps the record its
 * first close wrote: the replay is practice, and a clean second walk must not
 * take a bust out of the season the ending reads.
 */
export function createTableRecord(log = []) {
  // A replay closed before 2026-10-10 carried it on another line (`tempo`).
  const first = log.map((entry) => entry?.threshold?.firstRecord ?? entry?.threshold?.tempo?.firstRecord).findLast(Boolean);
  return first ? { ...createGauntletLedger([]), ...first } : createGauntletLedger(log);
}

/**
 * What a case summary keeps of its tables (gameLogic.js `createCaseSummary`):
 * the table record as `pushRecord`, and beside it 18-c's count of the tables cashed at ×64 or more as
 * `skilledCashes` (skilledCashes.js; the act-end report's line only, read by no rule). A replayed case (`replayOf`, the summary it already has)
 * keeps the count of its first close, as the record does
 * (`createTableRecord`): the two are read together, and a first close from
 * before the count was kept has none to keep.
 *
 * @param {Array<any>} [log]
 * @param {Record<string, any> | null} [replayOf]
 */
export function createTableKeys(log = [], replayOf = null) {
  const kept = replayOf ? replayOf.skilledCashes : countSkilledCashes(log);
  return { pushRecord: createTableRecord(log), ...(Number.isInteger(kept) ? { skilledCashes: kept } : {}) };
}


/**
 * The mark of a case closed at the table of RULES_MARK 39 (21-b of the
 * twenty-first gameplay notes, Q21-b2 (1) of 2026-12-09: from 2막 CARBON COPY holds back
 * CARBON_COPY_HOLD_THIRTY_NINE (2) of BLACKOUT's pull, not 3; nextTableRules.js `carbonHoldAt`, for a season
 * begun at 39 or later, and a row of 38 or before is rechecked as before39). 38 was (21-a of the
 * twenty-first gameplay notes, Q21-a2 (1) of 2026-12-09: from 8막 a BUST's BLACKOUT pulls the wall
 * BLACKOUT_WALL_SHIFT (6) closer again, 2~7막 keep 37's 4; nextTableRules.js `blackoutWallAt`, for a season
 * begun at 38 or later, and a row of 37 or before is rechecked as before38). 37 was (20-a of the
 * twentieth gameplay notes, Q20-a3 (1) of 2026-12-08: from 2막 a BUST's BLACKOUT pulls the wall
 * BLACKOUT_WALL_THIRTY_SEVEN (4) closer, not 6, the cards face down as before; nextTableRules.js
 * `blackoutWallAt`, for a season begun at 37 or later, and a row of 36 or before is rechecked as before37). 36 was (18-b of the
 * eighteenth gameplay notes, Q18-2b (1) of 2026-12-04: three 8막 signatures one way lay half the weight
 * four lay, 3 on the last answer by name or 3 off 믿음 with conditions; nextTableRules.js `SIGN_HALF_WEIGHT`,
 * read off the season's rows by seasonStanding.js `readSignTally`). 35 was (17-d of the
 * seventeenth gameplay notes, Q17-4b (1) of 2026-12-04: a scene whose table cashed at ×64 or more takes an
 * eighth of its 사람 피해, not a quarter; nextTableRules.js `SKILL_HARM_SHARE_THIRTY_FIVE`, read for a season
 * by `skillHarmShareFor` and for a row by `skillHarmShareAt`). 34 was (15-d of the
 * fifteenth gameplay notes, the user's Q15-4 (1) of 2026-12-03: the ending a NEW GAME+ season follows
 * places one or two groups of its act twists, and the season carries its twist seed past its first board;
 * nextTableRules.js `RULES_THIRTY_FOUR_MARK`). 33 was (15-b, the user's Q15b-3 (1) of 2026-12-03: the season's 8막 signatures, counted,
 * lean on the last answer -- by name 4 times or more, 6 more on the key the answer raises; with
 * conditions 4 times or more, 믿음 6 lower; nextTableRules.js `SIGN_ENDING_WEIGHT`). 32 was (15-c, Q15c-1 (1):
 * every 8막 board's chips x1.2; actTwists.js `FINAL_ACT_CHIPS`). 31 is left unused (the weekly
 * collapse-door fix took no season stamp). 30 was (15-a of the
 * fifteenth gameplay notes, the user's 「전부 1」 of 2026-12-03 (Q15-1): a third door to SYSTEM COLLAPSE,
 * the season's BUST rate alone at 0.4 or more, whatever its harm; the page's ruling, as the gates of 13;
 * nextTableRules.js `RECKLESS_BUST_RATE_THIRTY`). 29 was (Q-S1 of
 * 2026-12-03, the user's (1) after the PROFITABLE SILENCE probe: PROFITABLE SILENCE's 믿음 gate 49, not 45;
 * the page's ruling, as the gates of 11 and 25; nextTableRules.js `SILENCE_TRUST_TWENTY_NINE`). 28 was (14-b of the
 * fourteenth gameplay notes, the user's Q14-2 (1) of 2026-12-03: the act card of acts 2 to 8 sells one shut record of the act
 * out of the vault, once an act; recordBuy.js, nextTableRules.js `runPlaysTwentyEight`). 27 was (14-a of the
 * fourteenth gameplay notes, the user's 「전부 1」 of 2026-12-03 (Q14-1): a case
 * sells six paid first looks (SCOUT) at 믿음 1 each, and none past them;
 * the record's free look (10-b) is one more. nextTableRules.js
 * `SCOUT_CASE_CAP`, `scoutPriceUnder`; a row of 26 or before is rechecked
 * as before27, with G13's ladder). 26 was (13-e of the
 * thirteenth gameplay notes, the user's 「전부 1」 of 2026-12-03 (Q13-5): the act
 * twists' chips climb from 6막 on, 진술 고정 x1.05, 청문회 x1.3 (not x1.2),
 * 실명 서명 x1.1 on either way, in a season begun at 26 or later; actTwists.js
 * `CLIMB_CHIPS`. The chips ride on the board, so a row is rechecked on the
 * board it was dealt). 25 was (13-d of the
 * thirteenth gameplay notes, the user's 「전부 1」 of 2026-12-03 (Q13-4): EVIDENCE REFORM's 공정함 gate 84, not 86;
 * the page's ruling, as the gates of 11; nextTableRules.js `REFORM_LEGITIMACY_TWENTY_FIVE`). 24 was (12-b of the
 * twelfth gameplay notes, the user's 「전부 1」 of 2026-12-02 (Q-N): a case of 8막 signed with conditions (or not signed) stands the wall band SIGN_TERMS_WALL_TWENTY_FOUR (0, the user's Q1 (1) of 2026-12-03) further, not 3: the band stays, the chips ×0.9 as before.
 * For a season begun at 24 or later). 23 was (12-a of the
 * twelfth gameplay notes, the user's 「전부 1」 of 2026-12-02 (Q-N): after a BUST in 프롤로그 02 to 사건 03 the next board is BLACKOUT's wall only, SHALLOW_BLACKOUT_WALL (3) closer and the cards face up; from 사건 04 as before.
 * For a season begun at 23 or later). 22 was (12-c of the
 * twelfth gameplay notes, the user's 「전부 1」 of 2026-12-02 (Q-N): STRIKE's hot cap opens at heat 56, not 60 (`getStrikeHotGauge`).
 * For a season begun at 22 or later). 21 was (11-f of the
 * eleventh gameplay notes, the user's 「1」 of 2026-12-02 (Q-I): on 7막 청문회's
 * boards the stake clock takes 3 seconds a tier, not 5; actTwists.js
 * `HEARING_STAKE_CUT`, for a season begun at 21 or later). 20 was 11-a of the
 * eleventh gameplay notes, the user's 「1」 of 2026-12-02 (Q-E): a streak built
 * only by holding one direction stops at x1.3, one with a change of direction
 * that answered the pressure in it at x1.6; nextTableRules.js `getLogicCapFor`,
 * for a row marked 20 or later only). 19 was 10-b 1안 of the
 * tenth gameplay notes, the user's 「1」 of 2026-12-01: a case in which the run
 * opened a record gives its next first look free of 믿음, once; nextTableRules.js
 * `isMarkNineteenOn` and `isScoutFree`, for a row marked 19 or later only). 18 was 9-g 1안 of the
 * ninth gameplay notes, the user's 「1」 of 2026-12-01: FRONT PAGE takes back
 * 1 to 2 of OVERCLOCK's wider push, not 2 to 3; nextTableRules.js
 * `isMarkEighteenOn`, for a row marked 18 or later only). 17 was 9-a and 9-e
 * of the ninth gameplay notes, the user's 「1」 of 2026-11-30: each window's own start
 * heat 0 to 16, and the ladder that opens the stances in 사건 01, OVERCLOCK
 * in 02, the audit in 03 and the links in 04; nextTableRules.js
 * `isMarkSeventeenOn` and `runPlaysSeventeen`, for a row marked 17 or later and
 * a season begun under 17 only). 16 was G52 to G55 of the
 * eighth gameplay notes: STEADY LINE 12 cooler with the wall 2 further,
 * STRIKE's hot cap ×1.6, ENCORE ×1.12, EXPOSED HAND ×1.35; nextTableRules.js `isMarkSixteenOn`
 * plays them for a row marked 16 or later only). 15 was G48 and G49 of the
 * seventh notes (a quarter of the 사람 피해 at ×64, the risk's 사람 피해 at
 * 0.35; `isMarkFifteenOn`). 14 was G50 and G51 of the
 * seventh gameplay notes, the user's 「전부 1」 of 2026-11-27: the finale's
 * answer weighs 6, FRONT PAGE pays ×1.12; nextTableRules.js `isMarkFourteenOn`
 * plays them for a row marked 14 or later only). 13 was G44, G45 and G47 of
 * the sixth gameplay notes, the user's 「전부 1」 of 2026-11-27: 돈 opened at 70
 * and softer gains near the top, half the 사람 피해 on a table cashed at ×32,
 * a burned season of ten covers on QUIET COVER; nextTableRules.js
 * `isMarkThirteenOn` plays them for a row marked 13 or later only). 12 was G46
 * of the same notes and day: OVERCLOCK's chain on the heartbeat;
 * nextTableRules.js `isMarkTwelveOn` plays it for a row marked 12 or later
 * only. 11 was G38 and G39 of the
 * fifth gameplay notes, the user's 「전부 1」 of 2026-11-26; nextTableRules.js
 * `isMarkElevenOn` plays them for a row marked 11 or later only. 10 was G40
 * to G42 of the same notes and the same day; nextTableRules.js
 * `isMarkTenOn` plays them for a row marked 10 or later only. 9 was G29 to
 * G37 of the fourth gameplay notes, the user's 「전부 1」 of 2026-11-25;
 * nextTableRules.js `isMarkNineOn` plays them for a row marked 9 or later
 * only. 8 was the
 * table merged right after bundle R, no longer held for 2027-01-04: G19 to G26
 * of the third gameplay notes, the user's 「전부 1」 of 2026-11-23;
 * nextTableRules.js `isMarkEightOn` plays them for a row marked 8 or later
 * only). 7 was the table of 2026-11-25, with
 * the wipe of that day: G11b·c, G13, G16 and G18 of the gameplay notes of
 * 11-20, the user's 「1 나눠서 두 번」; nextTableRules.js `isMarkSevenOn` plays
 * them for a row marked 7 or later only). 6 was 2026-11-25: G5's
 * other acts, 1, 2, 4, 6 and 8, each a table twist of its own (the user's
 * 「전부 1」 of 11-19). 5 was 2026-11-20, the
 * user's answer 「1」 of 11-19: G1 to G7, the next table rules of
 * src/gauntlet/rulesNext.js, and N26, #591: 사건 09, 11, 14 and 16 deal a rule
 * of their own for that case in a season with no weekly rule, so the same play
 * scores differently). It ships before the wipe of 2026-11-25, which keeps its
 * announced day: until then the server still ranks seasons from 4 up, and
 * that wipe asks for 7 (*_ranking_reset_1130.sql).
 * 4 was C-3 and C-4 (the user's answers of 2026-10-25: the logic streak held
 * on the card's direction, 사람 or 자리, and OVERCLOCK, the audit and the
 * links opening one a case in 사건 01 to 03), 3 B3's audit and B2's links as
 * rules of the table from 프롤로그 04, 2 the day-ten table of 2026-10-20.
 * Every run summary carries it, so every case row carries it as `dynamics`,
 * and the server ranks no season with a case row below it
 * (*_ranking_reset_1130.sql, the wipe of 2026-11-25; the one wipe of
 * 2026-11-12, *_ranking_reset_rules_mark4_relic_draft.sql, asked for 4,
 * 20261020010000 for 2, and the reset of 20261011010000 read `logicStreak`
 * the same way). Raise the number, never reuse it, when the table changes
 * again. The migration and check-grants.mjs name it too. The device's own
 * ranking keeps its key (v12) at 5: the 11-30 notice promised the public
 * ranking only (src/state/useLocalRanking.js).
 */
export const RULES_MARK_KEY = "tableRules";
export const RULES_MARK = 39;
/**
 * The lowest mark a season may rank at (the user's 「1」 of 2026-12-02, Q-V):
 * the mark the last ranking wipe asked for (*_ranking_reset_1130.sql, `>= 7`,
 * held to it by a unit test). A season begun at a mark from here to
 * RULES_MARK keeps its rules to its end (`rulesMark`), ranks as any season,
 * and is rechecked under the rules its rows carry (rankingRecheck.js
 * `getRowRules`); one below it the server refuses. Raise it with the next wipe.
 */
export const RANKED_RULES_FLOOR = 7;

/** Whether `mark` is a table mark a season may rank at: a whole number from RANKED_RULES_FLOOR to RULES_MARK. */
export const isRankedRulesMark = (mark) => Number.isInteger(mark) && mark >= RANKED_RULES_FLOOR && mark <= RULES_MARK;

export function createRunSummary(run) {
  const state = normalizeRunState(run);
  return {
    windowIndex: state.windowIndex,
    runPot: state.runPot,
    vault: state.vault,
    streak: state.streak,
    busts: state.busts,
    cashes: state.cashes,
    bestMultiplier: state.bestMultiplier,
    lastOutcome: state.lastOutcome,
    lastGauge: Math.round(state.lastGauge),
    logicStreak: state.logic.streak,
    bestLogic: state.logic.best,
    bestFocusCombo: state.bestFocusCombo,
    focusHits: state.focusHits,
    stanceMastery: normalizeStanceMastery(state.stanceMastery),
    handVault: state.handVault,
    relics: [...state.relics],
    mutations: [...state.schema.mutations],
    // A season begun before RULES_MARK 17 plays 16's rules to its end, and its rows say so (`rulesMark`).
    [RULES_MARK_KEY]: Math.min(RULES_MARK, state.rulesMark),
    // The server checks that every case row of a run says the same (D1).
    weekRule: state.weekRule,
    // 17-a: a wall rule's second edition, for the ending's harm door (seasonStanding.js `harmGateFor`); only ever written when set.
    ...(state.weekEdition ? { weekEdition: state.weekEdition } : {}),
    // 15-b (RULES_MARK 33): how an 8막 case was signed (not choosing is conditions), for the ending's count (seasonStanding.js `readSignTally`).
    ...(state.open && runPlaysThirtyThree(state) && tableDeviceOn(state, "signedByName") ? { signed: readSignWay(state.open.signed) } : {}),
  };
}

/* ------------------------------------------------------- the case-open snapshot */

/**
 * Server checks, phase 3, piece S3 (F1, 서버검증-설계안.md, question 8 (1)):
 * what a case opened on, as the run held it the moment the case was opened.
 * The chain checker (src/chainRecheck.js) reads it on each case row as
 * `dynamics.open` against the case before's close: the vault, the tools, the
 * stance mastery, the logic streak and the links a case opens on are the ones
 * the last case closed on, and the season's first case opens empty. The board
 * and the opening resources are kept for the settlement's replay (S2), and the
 * resources are read against the case's first decision.
 *
 * It rides on `dynamics`, not on the case summary (which has a 4,096-byte cap
 * and is copied into `caseResults`). As jsonb text it is at most 1.2 KB in an
 * honest season and 1.7 KB at the most a run can make (tests/unit/
 * case-open.test.mjs measures it). A case opened again (left half way and
 * opened once more) is stamped again: the row's log starts from the second
 * opening, and the windows of the first lie between the two cases.
 */
export const CASE_OPEN_VERSION = 1;

function normalizeOpenResources(value) {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value).filter(([key, amount]) => key.length <= 32 && typeof amount === "number" && Number.isFinite(amount));
  return entries.length ? Object.fromEntries(entries.slice(0, 8)) : null;
}

/**
 * The board marks LOCK's stance leaves on the next board (`applyFocusCarry`):
 * a cash charged past STANCE_CHARGE in STRIKE, STEADY or EXPOSE.
 */
export const STANCE_CARRY_MUTATIONS = Object.freeze(["strikeWake", "steadyLine", "exposedHand"]);

/** The carry of a fresh table: nothing kept, no stance on the board before. */
const NO_FOCUS_CARRY = Object.freeze({ rebooted: false, stance: null });

/**
 * F1 step 2 (설계-남은-우선항목-20261111, F1-2 (1)): what LOCK left on the
 * board a case opened on, so the checker can lay that board again from the
 * close before (`openCaseRun`). `rebooted`: the case opened on the REBOOT
 * board the last close dealt, kept as it was; false, it opened on a board
 * laid fresh (a case left half way, the season's first). `stance`: the
 * stance carry the board before the opening held (STANCE_CARRY_MUTATIONS),
 * which a fresh board drops; null when it held none. Null when not a carry.
 */
export function normalizeFocusCarry(value) {
  if (!isRecord(value)) return null;
  return { rebooted: value.rebooted === true, stance: STANCE_CARRY_MUTATIONS.includes(value.stance) ? value.stance : null };
}

/** The carry `openCaseRun` reads off the run it opens: the board it holds, before the opening lays the next. */
function readFocusCarry(run) {
  const mutations = run.schema.mutations;
  return { rebooted: mutations.includes("reboot"), stance: STANCE_CARRY_MUTATIONS.find((id) => mutations.includes(id)) ?? null };
}

/** How long an id in the opening route may be (a case's choice id or scene id). */
export const OPENING_ROUTE_ID_MAX = 64;

const routeId = (value) => (typeof value === "string" && value ? value.slice(0, OPENING_ROUTE_ID_MAX) : null);

/**
 * F1 step 2: the route a case opened on (state/caseRoutes.js
 * `describeCaseOpening`), so the checker can read its opening scene and hand
 * against the case before's result. `after`: the case before's outcome
 * choice the route was picked by, null at the season's start (or with no
 * case before in the save); `rank`: that result's rank, which sets the
 * opening hand's legacy; `nodeId`: the scene the case opened on. Null when
 * not a route.
 */
export function normalizeOpeningRoute(value) {
  if (!isRecord(value)) return null;
  const nodeId = routeId(value.nodeId);
  if (!nodeId) return null;
  return { after: routeId(value.after), rank: typeof value.rank === "string" && value.rank ? value.rank.slice(0, 8) : null, nodeId };
}

/** A stored snapshot read back, or null when it is not one. */
export function normalizeCaseOpen(value) {
  if (!isRecord(value) || typeof value.caseId !== "string" || !value.caseId) return null;
  const count = (key) => Math.max(0, Math.trunc(Number(value[key]) || 0));
  const vault = count("vault");
  return {
    v: CASE_OPEN_VERSION,
    caseId: value.caseId.slice(0, 32),
    windowIndex: count("windowIndex"),
    practiceWindows: count("practiceWindows"),
    vault,
    handVault: Math.min(count("handVault"), vault),
    busts: count("busts"),
    cashes: count("cashes"),
    relics: normalizeRelicIds(value.relics),
    relicOffer: normalizeRelicIds(value.relicOffer, RELIC_OFFER_SIZE),
    stanceMastery: normalizeStanceMastery(value.stanceMastery),
    logic: normalizeLogic(value.logic),
    linksIn: normalizeLinks(value.linksIn),
    veteran: value.veteran === true,
    story: value.story === true,
    practice: value.practice === true,
    schema: normalizeSchema(value.schema),
    resources: normalizeOpenResources(value.resources),
    // F1 step 2: null in a snapshot from a build before them (read as not checked).
    focusCarry: normalizeFocusCarry(value.focusCarry),
    openingRoute: normalizeOpeningRoute(value.openingRoute),
    // G5 8막 실명 서명: how the case was signed, written only once chosen.
    ...(Object.hasOwn(SIGN_WAYS, value.signed ?? "") ? { signed: value.signed } : {}),
    // G23: how the case was opened, written only once chosen. G25: the tools refined when it opened.
    ...(OPEN_WAYS.includes(value.opening) ? { opening: value.opening } : {}),
    ...(normalizeRelicIds(value.refined).length ? { refined: normalizeRelicIds(value.refined) } : {}),
    // G34: what was paid off between the case before and this one (settlementPay.js), written only when something was.
    ...(normalizePaid(value.paid) ? { paid: normalizePaid(value.paid) } : {}),
    // 12-03: what the story between the case before and this one moved in the vault (sideCarry.js), written only when one was played.
    ...(normalizeSideCarry(value.side) ? { side: normalizeSideCarry(value.side) } : {}),
  };
}

/**
 * The snapshot of `run` as a case opens on it: `caseId` the case, `resources`
 * its opening hand, `route` the route it opened on (F1 step 2) and
 * `focusCarry` what LOCK left on its board (a fresh table's when not given).
 */
export function createCaseOpen(run, { caseId, resources = null, route = null, focusCarry = NO_FOCUS_CARRY } = {}) {
  const state = normalizeRunState(run);
  return normalizeCaseOpen({ ...state, practice: Boolean(state.practice), caseId, resources, focusCarry, openingRoute: route });
}

/**
 * `run` with the snapshot of the case opening on it, or with none when no case
 * is named. Every way a case opens goes through this: `openCaseRun` (the intro,
 * the result page, a replay), and in state/runState.js the season's first case
 * (NEW GAME and NEW GAME+, the pre-start shell's 시작) and the debug jump.
 */
export function stampCaseOpen(run, { caseId = null, resources = null, route = null, focusCarry = NO_FOCUS_CARRY } = {}) {
  const state = normalizeRunState(run);
  return { ...state, open: caseId ? createCaseOpen(state, { caseId, resources, route, focusCarry }) : null };
}

/**
 * What a case row's `dynamics` adds to the run summary at a close (S3): the
 * links the close hands on (`linksOut`), the tools the close is offering
 * (`relicOffer`, a draft taken before the next case opens), how many of the
 * run's windows were practice, and the snapshot of the case's own opening.
 * Not in `createRunSummary`, which the case summary copies (its 4,096 bytes).
 */
export function createCaseClose(run) {
  const state = normalizeRunState(run);
  return {
    practiceWindows: state.practiceWindows,
    relicOffer: [...state.relicOffer],
    // What the season has paid at its drafts so far (C9); the case's own draft is on its log.
    seasonSpent: state.seasonSpent,
    linksOut: state.linksOut.map((link) => ({ ...link })),
    ...(state.open ? { open: state.open } : null),
  };
}
