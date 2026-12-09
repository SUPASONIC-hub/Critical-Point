import { rulesNextOn, rulesTrialOn } from "./rulesNext.js";
import { FRONT_PAGE_STEP, HOT_CASH_MULTIPLIER, LOGIC_CAP, LOGIC_HELD_CAP, STEADY_LINE_COOL, STEADY_LINE_WALL } from "./tableRules.js";

/**
 * G1·G2·G3·G6·G7 (2026-11-19, 「전부 1」): the numbers of the next table rules
 * and the switch that carries them. A rule set plays them unless it says
 * otherwise: `OLD_RULE` in it plays the rules before them, `NEXT_RULE` the
 * next ones, and a set with neither -- every case's own, as tableUnlocks.js
 * deals them -- what this page plays (`wantsNextRules`). Everything that
 * already takes the case's rules -- the reducer, the settlement, the replay,
 * the server's recheck -- reads it the same way, so a row can be checked
 * under the rules it was played under.
 *
 * Bot measurement behind each number: check:pressure (`RULES_NEXT=0` plays
 * the old rules beside it) and cp-archive/메모-20261119/gameplay/표-core.md.
 */
export const NEXT_RULE = "next";
export const OLD_RULE = "old";
/**
 * The RULES_MARK a row played under these rules carries. The recheck plays a
 * row under them when its mark is this or later (rankingRecheck.js), so the
 * bundle that raises RULES_MARK to 5 switches the page and the check together.
 */
export const RULES_NEXT_MARK = 5;

/** Whether this page (or this script) plays the next rules: `RULES_NEXT=0` turns them off in a script. */
export function wantsNextRules(scope = globalThis) {
  const env = scope.process?.env?.RULES_NEXT;
  if (env === "0") return false;
  if (env === "1") return true;
  return rulesNextOn();
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let nextChoice;
const nextByDefault = () => (nextChoice ??= wantsNextRules());

/** Whether `rules` plays the next rules. */
export function isNextOn(rules) {
  if (rules?.has?.(OLD_RULE)) return false;
  if (rules?.has?.(NEXT_RULE)) return true;
  return nextByDefault();
}

const withSets = new WeakMap();
const withoutSets = new WeakMap();
/** `rules` playing the next rules (`on`) or the old ones; the same set back when it already does. */
export function withNextRules(rules, on = nextByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isNextOn(rules) === Boolean(on)) return rules;
  const mark = on ? NEXT_RULE : OLD_RULE;
  const drop = on ? OLD_RULE : NEXT_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? withSets : withoutSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/* ------------------------------------------------- G1 눈에 띔 (exposure) */

/**
 * Holding one direction builds 눈에 띔: every window past `EXPOSURE_FROM` in
 * a row on the same direction adds a point. On a board with points a cash
 * below `EXPOSURE_HEAT` can be caught, with `EXPOSURE_STEP` chance a point up
 * to `EXPOSURE_MAX`, drawn from the window's seed. A caught board pays no pot
 * and halves the streak. Changing direction clears the points and halves the
 * streak (instead of ending it). A charged EXPOSE cash is never caught (G3).
 */
export const EXPOSURE_FROM = 4;
const EXPOSURE_STEP = 0.05;
const EXPOSURE_MAX = 0.3;
export const EXPOSURE_HEAT = 50;

/** 눈에 띔 after `held` windows in a row on one direction. */
export const getExposure = (held) => Math.max(0, Math.trunc(Number(held) || 0) - EXPOSURE_FROM);
/** The points past which the chance stops growing (the table shows the points out of it). */
export const EXPOSURE_STEPS = Math.round(EXPOSURE_MAX / EXPOSURE_STEP);
export const getCatchChance = (exposure) => Math.min(EXPOSURE_MAX, Math.max(0, Number(exposure) || 0) * EXPOSURE_STEP);

/* ------------------------------------------------ G2 둘째 조회 값 사다리 */

/**
 * The 믿음 the case's nth second look costs (n from 0): 2, 2, 3, 3, 4, 4, ...
 * The first two at the old price, then one more every two. Measured: for the
 * 믿음 the old narrow-every-board hand paid in a case, the best hand now
 * narrows on about two pushed boards in three.
 */
export const narrowTrustAt = (count) => 2 + Math.floor(Math.max(0, Math.trunc(Number(count) || 0)) / 2);

/** How many second looks a case's log has bought (each entry's `threshold.narrowed`). */
export function countNarrows(log = []) {
  return (Array.isArray(log) ? log : []).filter((entry) => entry?.threshold?.narrowed === true).length;
}

/* ------------------------------------------------------- G3 stances */

/** STRIKE cashed at or past this heat may lift LOCK's pot to `STRIKE_HOT_CAP` (the hand's own cap) instead of LOCK_CAP. */
export const STRIKE_HOT_GAUGE = 60;
export const STRIKE_HOT_CAP = 1.55;
/** STEADY, a little weaker: its pot rate and the heat a press cools. */
export const STEADY_NEXT = Object.freeze({ potRate: 0.55, relief: 1 });
/** A charged EXPOSE cash also thickens the next board's chips this much (EXPOSED HAND), as STRIKE WAKE does by STRIKE_WAKE_CHIPS. */
// G14 (11-20, 게임성 개선점 Q8 (1)): 1.25 -> 1.3.
export const EXPOSE_CARRY_CHIPS = 1.3;

/* --------------------------------------------------------- G6 결재 판 */

/** The last board of a case: its stake this many times, and one cell of the wall's band shown. */
export const SIGN_CHIPS = 1.5;
export const SIGN_MARK = "sign";

/* ------------------------------------------------------ G7 숨 고르기 */

/** Once, on the board right after a BUST and before its first push: this much clock, AFTERSHOCK one step down. */
export const BREATH_SECONDS = 2;
export const BREATH_GAUGE = 11;
export const BREATH_WALL = 3;
/** G15 (11-20, 게임성 개선점 Q9 (1)): after a BUST at this heat or over, 숨 고르기 cools this much instead. */
export const BREATH_HOT_FROM = 60;
export const BREATH_HOT_GAUGE = 14;

/* ------------------------------------------- RULES_MARK 7 (11-25 묶음) */

/**
 * G11b·c, G13, G16 and G18 (게임성 개선점 2026-11-20, the user's 「1 나눠서 두
 * 번」): rules that ship with the wipe of 2026-11-25 as RULES_MARK 7. A row is
 * rechecked under them only when its mark is `RULES_SEVEN_MARK` or later
 * (rankingRecheck.js `getRowRules`), so a row of 5 or 6 is played again as it
 * was. They ride on the next rules: a set that plays the old ones plays none
 * of these either. `SEVEN_RULE` in a set plays them, `BEFORE_SEVEN_RULE` the
 * rules of RULES_MARK 6, and a set with neither what this page plays.
 * `RULES_MARK7=0` turns them off in a script (check:pressure's before and after).
 */
export const RULES_SEVEN_MARK = 7;
export const SEVEN_RULE = "mark7";
export const BEFORE_SEVEN_RULE = "before7";

/** Whether this page (or this script) plays RULES_MARK 7's rules: `RULES_MARK7=0` turns them off in a script. */
export function wantsMarkSeven(scope = globalThis) {
  return scope.process?.env?.RULES_MARK7 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let sevenChoice;
const sevenByDefault = () => (sevenChoice ??= wantsMarkSeven());

/** Whether `rules` plays RULES_MARK 7's rules (and so the next rules too). */
export function isMarkSevenOn(rules) {
  if (!isNextOn(rules)) return false;
  if (rules?.has?.(BEFORE_SEVEN_RULE)) return false;
  if (rules?.has?.(SEVEN_RULE)) return true;
  return sevenByDefault();
}

const sevenSets = new WeakMap();
const beforeSevenSets = new WeakMap();
/** `rules` playing RULES_MARK 7's rules (`on`) or those of 6; the same set back when it already does. */
export function withMarkSeven(rules, on = sevenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkSevenOn(rules) === Boolean(on) || (on && !isNextOn(rules))) return rules;
  const mark = on ? SEVEN_RULE : BEFORE_SEVEN_RULE;
  const drop = on ? BEFORE_SEVEN_RULE : SEVEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? sevenSets : beforeSevenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G13 첫 조회 사다리: the 믿음 the case's nth first look costs (n from 0):
 * 1, 1, 1, 2, 2, 3, 3, ... The first three at today's price (SCOUT_TRUST),
 * then one more every two, as G2 did for the second look.
 */
export const scoutTrustAt = (count) => {
  const n = Math.max(0, Math.trunc(Number(count) || 0));
  return n < 3 ? 1 : 2 + Math.floor((n - 3) / 2);
};

/** How many first looks a case's log has bought (each entry's `threshold.scouted`). */
export function countScouts(log = []) {
  return (Array.isArray(log) ? log : []).filter((entry) => entry?.threshold?.scouted === true).length;
}

/* ------------------------------------------- RULES_MARK 8 (after bundle R) */

/**
 * G19~G26 (게임성 개선점 3차, the user's 「전부 1」 of 2026-11-23): rules that
 * ship right after bundle R as RULES_MARK 8. A row is rechecked under
 * them only when its mark is `RULES_EIGHT_MARK` or later (rankingRecheck.js
 * `getRowRules`), so a row of 5 to 7 is played again as it was. They ride on
 * RULES_MARK 7's: a set that plays those off plays none of these. `EIGHT_RULE`
 * in a set plays them, `BEFORE_EIGHT_RULE` the rules of 7, and a set with
 * neither what this page plays. `RULES_MARK8=0` turns them off in a script.
 */
export const RULES_EIGHT_MARK = 8;
export const EIGHT_RULE = "mark8";
export const BEFORE_EIGHT_RULE = "before8";

/** Whether this page (or this script) plays RULES_MARK 8's rules: `RULES_MARK8=0` turns them off in a script. */
function wantsMarkEight(scope = globalThis) {
  return scope.process?.env?.RULES_MARK8 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let eightChoice;
const eightByDefault = () => (eightChoice ??= wantsMarkEight());

/** Whether `rules` plays RULES_MARK 8's rules (and so 7's too). */
export function isMarkEightOn(rules) {
  if (!isMarkSevenOn(rules)) return false;
  if (rules?.has?.(BEFORE_EIGHT_RULE)) return false;
  if (rules?.has?.(EIGHT_RULE)) return true;
  return eightByDefault();
}

const eightSets = new WeakMap();
const beforeEightSets = new WeakMap();
/** `rules` playing RULES_MARK 8's rules (`on`) or those of 7; the same set back when it already does. */
export function withMarkEight(rules, on = eightByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkEightOn(rules) === Boolean(on) || (on && !isMarkSevenOn(rules))) return rules;
  const mark = on ? EIGHT_RULE : BEFORE_EIGHT_RULE;
  const drop = on ? BEFORE_EIGHT_RULE : EIGHT_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? eightSets : beforeEightSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/* ------------------------------------------- RULES_MARK 9 (2027-04-05) */

/**
 * G29~G37 (게임성 개선점 4차, the user's 「전부 1」 of 2026-11-25): rules that
 * ship as RULES_MARK 9. A row is rechecked under them only when its mark is
 * `RULES_NINE_MARK` or later (rankingRecheck.js `getRowRules`), so a row of 5
 * to 8 is played again as it was. They ride on RULES_MARK 8's: a set that
 * plays those off plays none of these. `NINE_RULE` in a set plays them,
 * `BEFORE_NINE_RULE` the rules of 8, and a set with neither what this page
 * plays. `RULES_MARK9=0` turns them off in a script.
 */
export const RULES_NINE_MARK = 9;
export const NINE_RULE = "mark9";
export const BEFORE_NINE_RULE = "before9";

/** Whether this page (or this script) plays RULES_MARK 9's rules: `RULES_MARK9=0` turns them off in a script. */
export function wantsMarkNine(scope = globalThis) {
  return scope.process?.env?.RULES_MARK9 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let nineChoice;
const nineByDefault = () => (nineChoice ??= wantsMarkNine());

/** Whether `rules` plays RULES_MARK 9's rules (and so 8's too). */
export function isMarkNineOn(rules) {
  if (!isMarkEightOn(rules)) return false;
  if (rules?.has?.(BEFORE_NINE_RULE)) return false;
  if (rules?.has?.(NINE_RULE)) return true;
  return nineByDefault();
}

const nineSets = new WeakMap();
const beforeNineSets = new WeakMap();
/** `rules` playing RULES_MARK 9's rules (`on`) or those of 8; the same set back when it already does. */
export function withMarkNine(rules, on = nineByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkNineOn(rules) === Boolean(on) || (on && !isMarkEightOn(rules))) return rules;
  const mark = on ? NINE_RULE : BEFORE_NINE_RULE;
  const drop = on ? BEFORE_NINE_RULE : NINE_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? nineSets : beforeNineSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G29 돈 쪽 유혹 (RULES_MARK 9): a card's 자본 and 시간 gains weigh this much
 * in its chips; every other gain (사람 피해 down, 믿음, 정당성, 피로 down) keeps
 * ×2. Before, a 사람 card out-paid a 자리 card in 72% of the scenes that dealt
 * both (게임성 개선점 4차 G29); the 사람 피해 a money card brings is paid in
 * the story, at the collapse gate.
 */
// 2.75, the top of the notes' 2.5~2.75: mixed scenes 67.7% money-richer (target 55~70%); 2.5 left the money hand's vault at 0.75 of people-first's.
export const COIN_GAIN_WEIGHT = 2.75;
export const COIN_GAIN_KEYS = Object.freeze(["capital", "time"]);

/**
 * G30 벽 앞 확정 (RULES_MARK 9): a cash this close to the real wall or closer
 * pays its pot EDGE_CASH_BONUS times. Unknown at the press (the heartbeat
 * hears the wall within its error), told on the slam and the reveal. It
 * multiplies whatever the tools paid (G11c's cap is the tools' own): laid
 * under that cap it turned FRONT PAGE (×1.2 -> ×1.5) into every hand's best,
 * and as the bigger of the two it took the worth out of the draft's 「one
 * more」 (check:pressure, measured 11-25; 게임성 4차 G30).
 */
export const EDGE_CASH_REACH = 3;
export const EDGE_CASH_BONUS = 1.25;
/** How far under the wall a cashed window closed, when that is EDGE_CASH_REACH or less; null otherwise. */
export function readEdgeCash(win) {
  if (win?.status !== "cashed") return null;
  const gap = Number(win.wall) - Number(win.gauge);
  return Number.isFinite(gap) && gap >= 0 && gap <= EDGE_CASH_REACH ? Math.floor(gap) : null;
}
/** The pot factor of a cash with the tools' `boost` (readRelicBoost) and, when `edge`, G30's on top of it. */
export function withEdgeBonus(boost, edge) {
  return edge ? boost.factor * EDGE_CASH_BONUS : boost.factor;
}

/* ------------------------------------------------------ RULES_MARK 10 */

/**
 * G40, G41 and G42 (게임성 개선점 5차, the user's 「전부 1」 of 2026-11-26):
 * rules that ship as RULES_MARK 10. A row is rechecked under them only when
 * its mark is `RULES_TEN_MARK` or later (rankingRecheck.js `getRowRules`), so
 * a row of 5 to 9 is played again as it was. They ride on RULES_MARK 9's: a
 * set that plays those off plays none of these. `TEN_RULE` in a set plays
 * them, `BEFORE_TEN_RULE` the rules of 9, and a set with neither what this
 * page plays. `RULES_MARK10=0` turns them off in a script.
 */
export const RULES_TEN_MARK = 10;
export const TEN_RULE = "mark10";
export const BEFORE_TEN_RULE = "before10";

/** Whether this page (or this script) plays RULES_MARK 10's rules: `RULES_MARK10=0` turns them off in a script. */
export function wantsMarkTen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK10 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let tenChoice;
const tenByDefault = () => (tenChoice ??= wantsMarkTen());

/** Whether `rules` plays RULES_MARK 10's rules (and so 9's too). */
export function isMarkTenOn(rules) {
  if (!isMarkNineOn(rules)) return false;
  if (rules?.has?.(BEFORE_TEN_RULE)) return false;
  if (rules?.has?.(TEN_RULE)) return true;
  return tenByDefault();
}

const tenSets = new WeakMap();
const beforeTenSets = new WeakMap();
/** `rules` playing RULES_MARK 10's rules (`on`) or those of 9; the same set back when it already does. */
export function withMarkTen(rules, on = tenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTenOn(rules) === Boolean(on) || (on && !isMarkNineOn(rules))) return rules;
  const mark = on ? TEN_RULE : BEFORE_TEN_RULE;
  const drop = on ? BEFORE_TEN_RULE : TEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? tenSets : beforeTenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G42 OVERCLOCK 문턱 (RULES_MARK 10): the cash that builds the chain is ×32 or
 * better, not ×4 -- every cash had reached ×4 (p50 ×32.7), so OVERCLOCK was on
 * 63.6% of boards and paid 84.4% of the pot (게임성 5차 G42). Two in a row
 * still OVERCLOCK the board (OVERCLOCK_STREAK); its chips and push stay.
 */
export const HOT_CASH_TEN = 32;
/** The multiplier a cash needs to build the OVERCLOCK chain under `rules`. */
export const getHotCashMultiplier = (rules) => (isMarkTenOn(rules) ? HOT_CASH_TEN : HOT_CASH_MULTIPLIER);

/** G21: METRONOME also pays on the first board after this many in a row on one direction. */
export const METRONOME_HOLD = 6;
/** G22: 숨 고르기 after a BUST at BREATH_HOT_FROM or over moves the wall this far instead of BREATH_WALL. */
export const BREATH_HOT_WALL = 5;
/** The page's trial switch comes next: G27's leak and G25's refining, neither of which is the table's yet. */
/** The page's trial switch (rulesNext.js), read once. */
let trialChoice;
export const trialByDefault = () => (trialChoice ??= rulesTrialOn());
/** G25 도구 다듬기: on the trial only. Three prices and shares moved the hand -0.2 to +0.1% against a +3% target. */
export const isRefineOn = () => isMarkEightOn() && trialByDefault();

/** G23 여는 판돈: 크게 연다 pays every card this much in the case, and the band's near end stands here (a board already nearer keeps its own). */
export const OPEN_BIG_CHIPS = 1.2;
export const OPEN_BIG_WALL = 48;
export const OPEN_WAYS = Object.freeze(["normal", "big"]);
/** The cases that ask: 사건 08 to 42 (the first hour plays as it does, and 8막 has its signature in the same place). */
export function isOpeningCase(caseId) {
  const number = /^case(\d{2})$/.exec(String(caseId))?.[1];
  return Boolean(number) && Number(number) >= 8 && Number(number) <= 42;
}

/** G27 (trial only): this long after a full charge it starts to leak, one step a second of table clock. A stopped clock leaks nothing. */
export const CHARGE_LEAK_GRACE = 4;
export const CHARGE_LEAK_STEP = 10;

/* ------------------------------------------ RULES_MARK 11 (게임성 5차 B) */

/**
 * G38·G39 (게임성 개선점 5차, the user's 「전부 1」 of 2026-11-26): rules that
 * ship as RULES_MARK 11. A row is rechecked under them only when its mark is
 * `RULES_ELEVEN_MARK` or later (rankingRecheck.js `getRowRules`), so a row
 * of 5 to 10 is played again as it was. They ride on the marks before: a set
 * that plays those off plays none of these. `ELEVEN_RULE` in a set plays
 * them, `BEFORE_ELEVEN_RULE` the rules before, and a set with neither what
 * this page plays. `RULES_MARK11=0` turns them off in a script.
 */
export const RULES_ELEVEN_MARK = 11;
export const ELEVEN_RULE = "mark11";
export const BEFORE_ELEVEN_RULE = "before11";

/** Whether this page (or this script) plays RULES_MARK 11's rules: `RULES_MARK11=0` turns them off in a script. */
export function wantsMarkEleven(scope = globalThis) {
  return scope.process?.env?.RULES_MARK11 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let elevenChoice;
const elevenByDefault = () => (elevenChoice ??= wantsMarkEleven());

/** The mark RULES_MARK 11 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeElevenOn = (rules) => isMarkTenOn(rules);

/** Whether `rules` plays RULES_MARK 11's rules (and so those before it too). */
export function isMarkElevenOn(rules) {
  if (!isMarkBeforeElevenOn(rules)) return false;
  if (rules?.has?.(BEFORE_ELEVEN_RULE)) return false;
  if (rules?.has?.(ELEVEN_RULE)) return true;
  return elevenByDefault();
}

const elevenSets = new WeakMap();
const beforeElevenSets = new WeakMap();
/** `rules` playing RULES_MARK 11's rules (`on`) or those before; the same set back when it already does. */
export function withMarkEleven(rules, on = elevenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkElevenOn(rules) === Boolean(on) || (on && !isMarkBeforeElevenOn(rules))) return rules;
  const mark = on ? ELEVEN_RULE : BEFORE_ELEVEN_RULE;
  const drop = on ? BEFORE_ELEVEN_RULE : ELEVEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? elevenSets : beforeElevenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G38 유지비: a case opens with a third of what 믿음, 공정함 and 돈 stand over
 * `UPKEEP_FROM` taken off (100 opens at 93). What it takes, as an effect
 * (empty when nothing stands over it).
 */
const UPKEEP_FROM = 80;
const UPKEEP_KEYS = Object.freeze(["trust", "legitimacy", "capital"]);
export function getUpkeep(resources = {}) {
  return Object.fromEntries(UPKEEP_KEYS.map((key) => [key, -Math.round(Math.max(0, (Number(resources?.[key]) || 0) - UPKEEP_FROM) / 3)]).filter(([, cut]) => Number(cut) < 0));
}

/** G39: a scene's record opens only on a table cashed at this multiplier or more. */
export const CLUE_CASH_MULTIPLIER = 32;
/** Whether a table cashed at `multiplier` can open its scene's record. */
export const cashOpensClue = (multiplier) => (Number(multiplier) || 0) >= CLUE_CASH_MULTIPLIER;

/* ------------------------------------------ RULES_MARK 12 (게임성 6차 A) */

/**
 * G46 (게임성 개선점 6차, the user's 「전부 1」 of 2026-11-27): the rule that
 * ships as RULES_MARK 12. A row is rechecked under it only when its mark is
 * `RULES_TWELVE_MARK` or later (rankingRecheck.js `getRowRules`), so a row of
 * 5 to 11 is played again as it was. It rides on the marks before: a set that
 * plays those off plays none of it. `TWELVE_RULE` in a set plays it,
 * `BEFORE_TWELVE_RULE` the rules before, and a set with neither what this page
 * plays. `RULES_MARK12=0` turns it off in a script.
 */
export const RULES_TWELVE_MARK = 12;
export const TWELVE_RULE = "mark12";
export const BEFORE_TWELVE_RULE = "before12";

/** Whether this page (or this script) plays RULES_MARK 12's rules: `RULES_MARK12=0` turns them off in a script. */
export function wantsMarkTwelve(scope = globalThis) {
  return scope.process?.env?.RULES_MARK12 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let twelveChoice;
const twelveByDefault = () => (twelveChoice ??= wantsMarkTwelve());

/** The mark RULES_MARK 12 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeTwelveOn = (rules) => isMarkElevenOn(rules);

/** Whether `rules` plays RULES_MARK 12's rules (and so those before it too). */
export function isMarkTwelveOn(rules) {
  if (!isMarkBeforeTwelveOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWELVE_RULE)) return false;
  if (rules?.has?.(TWELVE_RULE)) return true;
  return twelveByDefault();
}

const twelveSets = new WeakMap();
const beforeTwelveSets = new WeakMap();
/** `rules` playing RULES_MARK 12's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwelve(rules, on = twelveByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwelveOn(rules) === Boolean(on) || (on && !isMarkBeforeTwelveOn(rules))) return rules;
  const mark = on ? TWELVE_RULE : BEFORE_TWELVE_RULE;
  const drop = on ? BEFORE_TWELVE_RULE : TWELVE_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twelveSets : beforeTwelveSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G46 OVERCLOCK 심박 (RULES_MARK 12): the cash that builds the chain is one
 * made with the heartbeat at HOT_CASH_BPM or over, not ×32 or better. ×32
 * (heat about 55) was reached only on boards whose wall stood far, so it paid
 * the luck of a far wall and the hand that sees the wall; the hand that reads
 * the heartbeat cashes about 25 under the wall and lost 29.5% of its vault to
 * G42 (게임성 6차 G46: the listening hand's best -17.9% instead, boards played
 * OVERCLOCKed 32.5%). The heartbeat is the wall's tell (`getHeartbeatBpm` on
 * the wall the window tells, its error in), without the clock's late rise, so
 * a board waited out does not build it. Two in a row still OVERCLOCK the board.
 */
export const HOT_CASH_BPM = 110;

/**
 * Whether a cash at `multiplier`, closed at `gauge` on `window`, builds the
 * OVERCLOCK chain under `rules`. `bpmOf(gauge, wall, sedated)` is the engine's
 * getHeartbeatBpm (passed in: this file does not import the engine).
 */
export function isHotCash({ multiplier, gauge, window, rules, bpmOf }) {
  if (!isMarkTwelveOn(rules)) return (Number(multiplier) || 0) >= getHotCashMultiplier(rules);
  return readCashBpm(gauge, window, bpmOf) >= HOT_CASH_BPM;
}

/** The heartbeat a cash at `gauge` on `window` is read at for the chain (G46). */
export function readCashBpm(gauge, window, bpmOf) {
  return bpmOf(Number(gauge) || 0, (Number(window?.wall) || 100) + (Number(window?.tellOffset) || 0), window?.schema?.sedated === true);
}

/* ------------------------------------------ RULES_MARK 13 (게임성 6차 B) */

/**
 * G44, G47 and G45 (게임성 개선점 6차, the user's 「전부 1」 of 2026-11-27):
 * rules that ship as RULES_MARK 13. A row is rechecked under them only when
 * its mark is `RULES_THIRTEEN_MARK` or later (rankingRecheck.js
 * `getRowRules`), so a row of 5 to 12 is played again as it was. They ride on
 * the marks before: a set that plays those off plays none of these.
 * `THIRTEEN_RULE` in a set plays them, `BEFORE_THIRTEEN_RULE` the rules
 * before, and a set with neither what this page plays. `RULES_MARK13=0` turns
 * them off in a script.
 */
export const RULES_THIRTEEN_MARK = 13;
export const THIRTEEN_RULE = "mark13";
export const BEFORE_THIRTEEN_RULE = "before13";

/** Whether this page (or this script) plays RULES_MARK 13's rules: `RULES_MARK13=0` turns them off in a script. */
export function wantsMarkThirteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK13 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let thirteenChoice;
const thirteenByDefault = () => (thirteenChoice ??= wantsMarkThirteen());

/** The mark RULES_MARK 13 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeThirteenOn = (rules) => isMarkTwelveOn(rules);

/** Whether `rules` plays RULES_MARK 13's rules (and so those before it too). */
export function isMarkThirteenOn(rules) {
  if (!isMarkBeforeThirteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_THIRTEEN_RULE)) return false;
  if (rules?.has?.(THIRTEEN_RULE)) return true;
  return thirteenByDefault();
}

const thirteenSets = new WeakMap();
const beforeThirteenSets = new WeakMap();
/** `rules` playing RULES_MARK 13's rules (`on`) or those before; the same set back when it already does. */
export function withMarkThirteen(rules, on = thirteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkThirteenOn(rules) === Boolean(on) || (on && !isMarkBeforeThirteenOn(rules))) return rules;
  const mark = on ? THIRTEEN_RULE : BEFORE_THIRTEEN_RULE;
  const drop = on ? BEFORE_THIRTEEN_RULE : THIRTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? thirteenSets : beforeThirteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G44 운영비 (RULES_MARK 13): every case opens with 돈 at OPEN_CAPITAL_MOST or
 * less. 돈 opened at 100 (93 after G38's 유지비), so 67% of the decisions that
 * raised it raised nothing (게임성 6차 G44).
 */
export const OPEN_CAPITAL_MOST = 70;
/** The opening 돈 under RULES_MARK 13: `capital` or OPEN_CAPITAL_MOST, the lower. */
export const capOpeningCapital = (capital) => Math.min(Number(capital) || 0, OPEN_CAPITAL_MOST);

/**
 * G44 덜 오르기 (RULES_MARK 13): over SOFT_STEPS' lines 돈·믿음·공정함 rise
 * less -- half over 70, a third over 85, read point by point -- and a gain
 * over 0 still moves at least 1. A cut is paid in full. With the 운영비 it
 * took the decisions that raise nothing 22.6% -> 5.7% and the cases closed at
 * 100 from 96.4% to 54.3% at most (600 seasons, 게임성 6차 G44).
 */
export const SOFT_KEYS = Object.freeze(["capital", "trust", "legitimacy"]);
const SOFT_STEPS = Object.freeze([Object.freeze([85, 1 / 3]), Object.freeze([70, 0.5]), Object.freeze([-Infinity, 1])]);
const SOFT_TOP = 100;
/** What `value` stands at after a gain of `gain` (a positive number) under the steps. */
export function softGain(value, gain) {
  const from = Number(value) || 0;
  let at = from;
  for (let step = 0; step < gain && at < SOFT_TOP; step += 1) at += SOFT_STEPS.find(([line]) => at >= line)[1];
  const moved = Math.round(at) - from;
  return Math.min(SOFT_TOP, Math.max(0, from + Math.max(moved, at > from ? 1 : 0)));
}
/**
 * `resources` after `effect`, with G44's softer gains: `apply` is the plain
 * effect (riskLogic.js applyEffect, passed in: this file imports no game logic).
 */
export function applySoftEffect(resources, effect, apply) {
  const plain = Object.fromEntries(Object.entries(effect ?? {}).filter(([key, value]) => !(SOFT_KEYS.includes(key) && Number(value) > 0)));
  const after = apply(resources, plain);
  for (const key of SOFT_KEYS) if (Number(effect?.[key]) > 0) after[key] = softGain(after[key], Number(effect[key]));
  return after;
}
/**
 * The same curve read back: what a soft `value` stands for on the plain scale.
 * The ending reads the season's means this way, which is the gates moved by
 * the same curve (게임성 6차 G44 Q2 (1)).
 */
export function readSoft(value) {
  const v = Number(value) || 0;
  const [[high, highRate], [low, lowRate]] = SOFT_STEPS;
  if (v <= low) return v;
  if (v <= high) return low + (v - low) / lowRate;
  return Math.min(SOFT_TOP, low + (high - low) / lowRate + (v - high) / highRate);
}

/** readSoft the other way: the soft mean that reads back as `value` (a half step where the curve has one; for reports and tests). */
export function writeSoft(value) {
  const v = Number(value) || 0;
  const [[high, highRate], [low, lowRate]] = SOFT_STEPS;
  const atHigh = low + (high - low) / lowRate;
  if (v <= low) return v;
  if (v <= atHigh) return low + (v - low) * lowRate;
  return high + (v - atHigh) * highRate;
}

/**
 * G47 (RULES_MARK 13): a scene whose table cashed at SKILL_HARM_MULTIPLIER or
 * more takes half its 사람 피해 (rounded down); the collapse gate moves from 20
 * to COLLAPSE_HARM_THIRTEEN a case to keep the season's collapses. The notes
 * measured 15 with G44 alone (18.5% of 600); with G45's paying bot and G46's
 * chain on it, 15 collapsed 15.8%, 14 17.0% and 13 20.0%, the finale's answer
 * moving 73.7 / 74.1 / 76.0% of standing endings (check:endings 11-27), so 13,
 * the user's answer of 2026-11-27 (Q4 (2), Q6 (2)).
 */
export const SKILL_HARM_MULTIPLIER = 32;
export const COLLAPSE_HARM_THIRTEEN = 13;
/**
 * `effect` with G47's half harm when its table cashed at `multiplier` (null: no table, as before); with G48's `quarter`
 * one in `share` at ×64 or more (SKILL_HARM_SHARE, a quarter; 17-d, RULES_MARK 35: an eighth, `skillHarmShareFor`).
 */
export function halveSkilledHarm(effect, multiplier, quarter = false, share = SKILL_HARM_SHARE) {
  const harm = Number(effect?.humanCost) || 0;
  const at = Number(multiplier) || 0;
  if (harm <= 0 || !(at >= SKILL_HARM_MULTIPLIER)) return effect;
  return { ...effect, humanCost: Math.floor(harm / (quarter && at >= SKILL_HARM_QUARTER ? share : 2)) };
}

/** G45 (RULES_MARK 13): a burned season that paid this many covers (the whole ladder, settlementPay.js PAY_MOST) closes on QUIET COVER, not PROFITABLE SILENCE. */
export const BURN_COVER_QUIET = 10;

/* ------------------------------------------ RULES_MARK 14 (게임성 7차 A) */

/**
 * G50 and G51 (게임성 개선점 7차, the user's 「전부 1」 of 2026-11-27): rules
 * that ship as RULES_MARK 14. A row is rechecked under them only when its mark
 * is `RULES_FOURTEEN_MARK` or later (rankingRecheck.js `getRowRules`), so a row
 * of 5 to 13 is played again as it was. They ride on the marks before: a set
 * that plays those off plays none of these. `FOURTEEN_RULE` in a set plays
 * them, `BEFORE_FOURTEEN_RULE` the rules before, and a set with neither what
 * this page plays. `RULES_MARK14=0` turns them off in a script.
 */
export const RULES_FOURTEEN_MARK = 14;
export const FOURTEEN_RULE = "mark14";
export const BEFORE_FOURTEEN_RULE = "before14";

/** Whether this page (or this script) plays RULES_MARK 14's rules: `RULES_MARK14=0` turns them off in a script. */
export function wantsMarkFourteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK14 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let fourteenChoice;
const fourteenByDefault = () => (fourteenChoice ??= wantsMarkFourteen());

/** The mark RULES_MARK 14 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeFourteenOn = (rules) => isMarkThirteenOn(rules);

/** Whether `rules` plays RULES_MARK 14's rules (and so those before it too). */
export function isMarkFourteenOn(rules) {
  if (!isMarkBeforeFourteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_FOURTEEN_RULE)) return false;
  if (rules?.has?.(FOURTEEN_RULE)) return true;
  return fourteenByDefault();
}

const fourteenSets = new WeakMap();
const beforeFourteenSets = new WeakMap();
/** `rules` playing RULES_MARK 14's rules (`on`) or those before; the same set back when it already does. */
export function withMarkFourteen(rules, on = fourteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkFourteenOn(rules) === Boolean(on) || (on && !isMarkBeforeFourteenOn(rules))) return rules;
  const mark = on ? FOURTEEN_RULE : BEFORE_FOURTEEN_RULE;
  const drop = on ? BEFORE_FOURTEEN_RULE : FOURTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? fourteenSets : beforeFourteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G50 마지막 답의 무게 (RULES_MARK 14): the finale's answer weighs this on the
 * season's mean (seasonStanding.js `getFinaleWeight`), not FINALE_WEIGHT's 5.
 * 5 moved the ending in 76.0% of standing seasons, one point over check:endings'
 * 75%; 6 moves 79.2% (7: 81.0%, COLD JUSTICE 10.0%), 600 seasons, 게임성 7차 G50.
 */
export const FINALE_WEIGHT_FOURTEEN = 6;

/**
 * G51 FRONT PAGE (RULES_MARK 14): the tool pays ×1.12 on an OVERCLOCK board, not
 * ×1.2 (relicsNext.js `getRelicBoost`). Since G46 OVERCLOCK lights 32.3% of the
 * boards and they pay 61.3% of the pot, and ×1.2 lifted the listening hand 38.0%,
 * two points under check:pressure's ×1.40; ×1.12 lifts it 31.2% and the tools'
 * spread is ×1.290 (게임성 7차 G51), so the single tool's cap is back at ×1.35.
 */
export const FRONT_PAGE_BOOST_FOURTEEN = 1.12;

/* ------------------------------------------ RULES_MARK 15 (게임성 7차 B) */

/**
 * G48 and G49 (게임성 개선점 7차, the user's 「전부 1」 of 2026-11-27): rules
 * that ship as RULES_MARK 15. A row is rechecked under them only when its mark
 * is `RULES_FIFTEEN_MARK` or later (rankingRecheck.js `getRowRules`), so a row
 * of 5 to 14 is played again as it was. They ride on the marks before.
 * `FIFTEEN_RULE` in a set plays them, `BEFORE_FIFTEEN_RULE` the rules before,
 * and a set with neither what this page plays. `RULES_MARK15=0` turns them off
 * in a script. G49's weight is riskLogic.js's (the start screen loads it), read
 * from rulesSwitch.js `marksOnByDefault(15)`; rules-mark15.test.mjs holds the two together.
 */
export const RULES_FIFTEEN_MARK = 15;
export const FIFTEEN_RULE = "mark15";
export const BEFORE_FIFTEEN_RULE = "before15";

/** Whether this page (or this script) plays RULES_MARK 15's rules: `RULES_MARK15=0` turns them off in a script. */
export function wantsMarkFifteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK15 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let fifteenChoice;
const fifteenByDefault = () => (fifteenChoice ??= wantsMarkFifteen());

/** The mark RULES_MARK 15 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeFifteenOn = (rules) => isMarkFourteenOn(rules);

/** Whether `rules` plays RULES_MARK 15's rules (and so those before it too). */
export function isMarkFifteenOn(rules) {
  if (!isMarkBeforeFifteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_FIFTEEN_RULE)) return false;
  if (rules?.has?.(FIFTEEN_RULE)) return true;
  return fifteenByDefault();
}

const fifteenSets = new WeakMap();
const beforeFifteenSets = new WeakMap();
/** `rules` playing RULES_MARK 15's rules (`on`) or those before; the same set back when it already does. */
export function withMarkFifteen(rules, on = fifteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkFifteenOn(rules) === Boolean(on) || (on && !isMarkBeforeFifteenOn(rules))) return rules;
  const mark = on ? FIFTEEN_RULE : BEFORE_FIFTEEN_RULE;
  const drop = on ? BEFORE_FIFTEEN_RULE : FIFTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? fifteenSets : beforeFifteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G48 (RULES_MARK 15): a scene whose table cashed at SKILL_HARM_QUARTER or more
 * takes a quarter of its 사람 피해 (rounded down), ×32 to ×63 still half
 * (`halveSkilledHarm`'s `quarter`). Over ×32 a better table kept no one safer;
 * paired seasons (게임성 7차 G48), the money hand blind / listening collapsed
 * 92.5 / 55.0% at 13 and 92.5 / 43.8% with the quarter. A story season keeps
 * G47's half only (its auto tables cash at heat 70 and reach ×64 most of the
 * time, so a story season spending people never collapsed): the caller says.
 */
export const SKILL_HARM_QUARTER = 64;
/** G48: the share of its 사람 피해 a table cashed at SKILL_HARM_QUARTER or more takes, one in this many, before RULES_MARK 35. */
export const SKILL_HARM_SHARE = 4;
/** Whether a scene of a season (`story`) under `rules` takes G48's quarter. */
export const quartersSkilledHarm = (rules, story = false) => !story && isMarkFifteenOn(rules);

/* ------------------------------------------ RULES_MARK 16 (게임성 8차) */

/**
 * G52 to G55 (게임성 개선점 8차, the user's 「전부 1」): rules that ship as
 * RULES_MARK 16. A row is rechecked under them only when its mark is
 * `RULES_SIXTEEN_MARK` or later (rankingRecheck.js `getRowRules`), so a row of
 * 5 to 15 is played again as it was. They ride on the marks before.
 * `SIXTEEN_RULE` in a set plays them, `BEFORE_SIXTEEN_RULE` the rules before,
 * and a set with neither what this page plays. `RULES_MARK16=0` turns them off
 * in a script.
 */
export const RULES_SIXTEEN_MARK = 16;
export const SIXTEEN_RULE = "mark16";
export const BEFORE_SIXTEEN_RULE = "before16";

/** Whether this page (or this script) plays RULES_MARK 16's rules: `RULES_MARK16=0` turns them off in a script. */
export function wantsMarkSixteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK16 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. */
let sixteenChoice;
const sixteenByDefault = () => (sixteenChoice ??= wantsMarkSixteen());

/** The mark RULES_MARK 16 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeSixteenOn = (rules) => isMarkFifteenOn(rules);

/** Whether `rules` plays RULES_MARK 16's rules (and so those before it too). */
export function isMarkSixteenOn(rules) {
  if (!isMarkBeforeSixteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_SIXTEEN_RULE)) return false;
  if (rules?.has?.(SIXTEEN_RULE)) return true;
  return sixteenByDefault();
}

const sixteenSets = new WeakMap();
const beforeSixteenSets = new WeakMap();
/** `rules` playing RULES_MARK 16's rules (`on`) or those before; the same set back when it already does. */
export function withMarkSixteen(rules, on = sixteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkSixteenOn(rules) === Boolean(on) || (on && !isMarkBeforeSixteenOn(rules))) return rules;
  const mark = on ? SIXTEEN_RULE : BEFORE_SIXTEEN_RULE;
  const drop = on ? BEFORE_SIXTEEN_RULE : SIXTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? sixteenSets : beforeSixteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * G52 (RULES_MARK 16): STEADY LINE, what a charged STEADY LOCK leaves on the
 * next board, pushes the wall 2 (was STEADY_LINE_WALL 3) and opens it 12
 * cooler (was STEADY_LINE_COOL 8). The wall's 3 made STEADY every listening
 * hand's best and EXPOSE best in no hand (check:pressure 11-27: strike 42,903,
 * steady 50,490, expose 47,043, 15.0% apart); with 2 and 12 EXPOSE is the
 * listening hand's best again, STEADY the hot hand's, STRIKE the early one's.
 */
export const STEADY_LINE_SIXTEEN = Object.freeze({ cool: 12, wall: 2 });
const STEADY_LINE_BEFORE_SIXTEEN = Object.freeze({ cool: STEADY_LINE_COOL, wall: STEADY_LINE_WALL });
/** STEADY LINE's cooling and wall under `rules` (the seconds are as before). */
export const getSteadyLine = (rules) => (isMarkSixteenOn(rules) ? STEADY_LINE_SIXTEEN : STEADY_LINE_BEFORE_SIXTEEN);
/**
 * G53 (RULES_MARK 16): STRIKE cashed at STRIKE_HOT_GAUGE or hotter lifts LOCK
 * to ×1.6 (was STRIKE_HOT_CAP 1.55), so the hot early push STRIKE asks for
 * pays a little more than the others' (still under HAND_CAP).
 */
export const STRIKE_HOT_CAP_SIXTEEN = 1.6;
/** STRIKE's hot cap under `rules`. */
export const getStrikeHotCap = (rules) => (isMarkSixteenOn(rules) ? STRIKE_HOT_CAP_SIXTEEN : STRIKE_HOT_CAP);
/**
 * G54 (RULES_MARK 16): ENCORE pays ×1.12 (was ×1.15, relicsNext.js `getRelicBoost`).
 * At 1.15 it lifted the hand that switches on a rise ×1.357 (check:pressure
 * 11-27), and check:pressure held a single tool to ×1.40 for it from 12; at
 * 1.12 the most it lifts any streak hand is ×1.322, so 16 holds ×1.35 again.
 */
export const ENCORE_BOOST_SIXTEEN = 1.12;
/**
 * G55 (RULES_MARK 16): a charged EXPOSE cash carries ×1.35 chips into the next
 * board (was EXPOSE_CARRY_CHIPS 1.3), so with G52 EXPOSE is the listening
 * hand's best by 3.2% and the hand that holds people's by 5.1%, not by a hair
 * (check:pressure 11-30: strike 44,049, steady 46,998, expose 48,524, 9.2% apart).
 */
export const EXPOSE_CARRY_SIXTEEN = 1.35;
/** EXPOSED HAND's chips under `rules`. */
export const getExposeCarry = (rules) => (isMarkTwentyTwoOn(rules) ? EXPOSE_CARRY_TWENTY_TWO : isMarkSixteenOn(rules) ? EXPOSE_CARRY_SIXTEEN : EXPOSE_CARRY_CHIPS);

/* ------------------------------------------ RULES_MARK 17 (게임성 9차) */

/**
 * 9-a and 9-e (게임성 9차, the user's 「1」 of 2026-11-30): rules that ship as
 * RULES_MARK 17. 9-a deals every board of a season begun under them a start
 * heat of its own, 0 to `START_HEAT_DRAW` from the window's seed, shown before
 * the first push (gauntletEngine.js `getStartHeat`); 9-e moves the ladder
 * (tableUnlocks.js): 프롤로그 05 opens the relics alone, the stances open in
 * 사건 01, OVERCLOCK in 02, the audit in 03, the links with AFTERSHOCK in 04.
 * A row is rechecked under them only when its mark is `RULES_SEVENTEEN_MARK`
 * or later (rankingRecheck.js `getRowRules`), and a season begun before them
 * (a saved run with no `rulesMark`) plays them off to its end. They ride on
 * the marks before. `SEVENTEEN_RULE` in a set plays them, `BEFORE_SEVENTEEN_RULE`
 * the rules before, and a set with neither what this page plays.
 * `RULES_MARK17=0` turns them off in a script.
 */
export const RULES_SEVENTEEN_MARK = 17;
export const SEVENTEEN_RULE = "mark17";
export const BEFORE_SEVENTEEN_RULE = "before17";

/** Whether this page (or this script) plays RULES_MARK 17's rules: `RULES_MARK17=0` turns them off in a script. */
export function wantsMarkSeventeen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK17 !== "0";
}

/**
 * What a rule set that names neither plays: this page's (or script's) choice,
 * read once. It rides on 16, so a script that turns an earlier mark off plays
 * the ladder before 17 too.
 */
let seventeenChoice;
export const seventeenByDefault = () => (seventeenChoice ??= wantsMarkSeventeen() && isMarkSixteenOn(undefined));

/** The mark RULES_MARK 17 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeSeventeenOn = (rules) => isMarkSixteenOn(rules);

/** Whether `rules` plays RULES_MARK 17's rules (and so those before it too). */
export function isMarkSeventeenOn(rules) {
  if (!isMarkBeforeSeventeenOn(rules)) return false;
  if (rules?.has?.(BEFORE_SEVENTEEN_RULE)) return false;
  if (rules?.has?.(SEVENTEEN_RULE)) return true;
  return seventeenByDefault();
}

const seventeenSets = new WeakMap();
const beforeSeventeenSets = new WeakMap();
/** `rules` playing RULES_MARK 17's rules (`on`) or those before; the same set back when it already does. */
export function withMarkSeventeen(rules, on = seventeenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkSeventeenOn(rules) === Boolean(on) || (on && !isMarkBeforeSeventeenOn(rules))) return rules;
  const mark = on ? SEVENTEEN_RULE : BEFORE_SEVENTEEN_RULE;
  const drop = on ? BEFORE_SEVENTEEN_RULE : SEVENTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? seventeenSets : beforeSeventeenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 17 (the ladder and the start heat): a season
 * stamped with `rulesMark` 17 or later (gauntletEngine.js `RUN_INITIAL_STATE`),
 * or a run object that says nothing of it (a case row's summary, a test), as
 * this page plays. A saved season from before 17 is read with `rulesMark` 16
 * (`normalizeRunState`) and keeps the rules it began under.
 */
export function runPlaysSeventeen(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_SEVENTEEN_MARK)) return false;
  return seventeenByDefault();
}

/**
 * 9-a (RULES_MARK 17): the most heat a board's own start adds, drawn 0 to this
 * from the window's seed on top of what the rules already start it at
 * (AFTERSHOCK, HEAT DEBT's carry), and never past the board's lowest wall
 * less 8 (`normalizeSchema`'s cap). 120-season probe of 11-30 (near-miss,
 * rules-next-quick): BUST on the second push 0.2% -> 1.6%, cash there 4.8% ->
 * 16.7%, the vault and the ×32 share about as they were.
 */
export const START_HEAT_DRAW = 16;

/* ------------------------------------------ RULES_MARK 18 (게임성 9차 9-g) */

/**
 * 9-g 1안 (게임성 9차, the user's 「1」 of 2026-12-01, taken only if FRONT
 * PAGE's share of the listening hand still ran over +32% on RULES_MARK 17):
 * rules that ship as RULES_MARK 18. A row is rechecked under them only when
 * its mark is `RULES_EIGHTEEN_MARK` or later (rankingRecheck.js
 * `getRowRules`), so a row of 17 or before is played again as it was. They
 * ride on the marks before. `EIGHTEEN_RULE` in a set plays them,
 * `BEFORE_EIGHTEEN_RULE` the rules before, and a set with neither what this
 * page plays. `RULES_MARK18=0` turns them off in a script.
 */
export const RULES_EIGHTEEN_MARK = 18;
export const EIGHTEEN_RULE = "mark18";
export const BEFORE_EIGHTEEN_RULE = "before18";

/** Whether this page (or this script) plays RULES_MARK 18's rules: `RULES_MARK18=0` turns them off in a script. */
export function wantsMarkEighteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK18 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 17. */
let eighteenChoice;
export const eighteenByDefault = () => (eighteenChoice ??= wantsMarkEighteen() && isMarkSeventeenOn(undefined));

/** The mark RULES_MARK 18 rides on (whether `rules` plays the rules before it). */
const isMarkBeforeEighteenOn = (rules) => isMarkSeventeenOn(rules);

/** Whether `rules` plays RULES_MARK 18's rules (and so those before it too). */
export function isMarkEighteenOn(rules) {
  if (!isMarkBeforeEighteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_EIGHTEEN_RULE)) return false;
  if (rules?.has?.(EIGHTEEN_RULE)) return true;
  return eighteenByDefault();
}

const eighteenSets = new WeakMap();
const beforeEighteenSets = new WeakMap();
/** `rules` playing RULES_MARK 18's rules (`on`) or those before; the same set back when it already does. */
export function withMarkEighteen(rules, on = eighteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkEighteenOn(rules) === Boolean(on) || (on && !isMarkBeforeEighteenOn(rules))) return rules;
  const mark = on ? EIGHTEEN_RULE : BEFORE_EIGHTEEN_RULE;
  const drop = on ? BEFORE_EIGHTEEN_RULE : EIGHTEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? eighteenSets : beforeEighteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 18: a season stamped with `rulesMark` 18 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 17 (or before) keeps the rules
 * it began under to its end, so its rows (marked 17) recheck as it played.
 */
export function runPlaysEighteen(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_EIGHTEEN_MARK)) return false;
  return eighteenByDefault();
}

/**
 * 9-g 1안 (RULES_MARK 18): FRONT PAGE takes back 1 to 2 of OVERCLOCK's wider
 * push (OVERCLOCK_STEP +4 to +6), not FRONT_PAGE_STEP's 2 to 3 (about half).
 * Its ×1.12 on an OVERCLOCK cash (FRONT_PAGE_BOOST_FOURTEEN) stays, so it is
 * still the OVERCLOCK hand's tool; the hot board's risk comes partly back.
 * On RULES_MARK 16 its share of the listening hand ran +32.3% (check:pressure
 * 11-30) over G51's aim of +32% or less.
 */
export const FRONT_PAGE_STEP_EIGHTEEN = Object.freeze([1, 2]);
/** How much of OVERCLOCK's wider push FRONT PAGE takes back under `rules` ([from stepMin, from stepMax]). */
export const getFrontPageStep = (rules) => (isMarkEighteenOn(rules) ? FRONT_PAGE_STEP_EIGHTEEN : FRONT_PAGE_STEP);

/* ------------------------------------------ RULES_MARK 19 (게임성 10차 10-b) */

/**
 * 10-b 1안 (게임성 10차, the user's 「1」 of 2026-12-01): rules that ship as
 * RULES_MARK 19, after 18. A row is rechecked under them only when its mark is
 * `RULES_NINETEEN_MARK` or later (rankingRecheck.js `getRowRules`), so a row
 * of 18 or before is played again as it was. They ride on the marks before.
 * `NINETEEN_RULE` in a set plays them, `BEFORE_NINETEEN_RULE` the rules
 * before, and a set with neither what this page plays. `RULES_MARK19=0` turns
 * them off in a script.
 */
export const RULES_NINETEEN_MARK = 19;
export const NINETEEN_RULE = "mark19";
export const BEFORE_NINETEEN_RULE = "before19";

/** Whether this page (or this script) plays RULES_MARK 19's rules: `RULES_MARK19=0` turns them off in a script. */
export function wantsMarkNineteen(scope = globalThis) {
  return scope.process?.env?.RULES_MARK19 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 18. */
let nineteenChoice;
export const nineteenByDefault = () => (nineteenChoice ??= wantsMarkNineteen() && isMarkEighteenOn(undefined));

/** Whether `rules` plays RULES_MARK 19's rules (and so those before it too). */
export function isMarkNineteenOn(rules) {
  if (!isMarkEighteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_NINETEEN_RULE)) return false;
  if (rules?.has?.(NINETEEN_RULE)) return true;
  return nineteenByDefault();
}

const nineteenSets = new WeakMap();
const beforeNineteenSets = new WeakMap();
/** `rules` playing RULES_MARK 19's rules (`on`) or those before; the same set back when it already does. */
export function withMarkNineteen(rules, on = nineteenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkNineteenOn(rules) === Boolean(on) || (on && !isMarkEighteenOn(rules))) return rules;
  const mark = on ? NINETEEN_RULE : BEFORE_NINETEEN_RULE;
  const drop = on ? BEFORE_NINETEEN_RULE : NINETEEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? nineteenSets : beforeNineteenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 19: a season stamped with `rulesMark` 19 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 18 (or before) keeps the rules
 * it began under to its end.
 */
export function runPlaysNineteen(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_NINETEEN_MARK)) return false;
  return nineteenByDefault();
}

/** How many of a case's log entries opened a record (the scene's hidden clue, gameLogic.js `getDiscoveryClue`). */
export function countCaseClues(log = []) {
  return (Array.isArray(log) ? log : []).filter((entry) => Boolean(entry?.clue)).length;
}

/**
 * The first looks a case's log took free (10-b): a look bought and logged at
 * 믿음 0, which no price of `scoutTrustAt` is.
 */
export function countFreeScouts(log = []) {
  return (Array.isArray(log) ? log : []).filter((entry) => entry?.threshold?.scouted === true && entry.threshold.scoutTrust === 0).length;
}

/**
 * 10-b 1안 (RULES_MARK 19): a case in which the run has opened a record (a
 * clue, read off the scene) gives its next first look (SCOUT) free of 믿음, once
 * a case. The clock's 3 seconds are still paid, and the second look (narrow)
 * keeps its price. The free look still counts on G13's ladder (`countScouts`).
 * This reads the case's log before the window: whether the look on it is free.
 */
export function isScoutFree(log = []) {
  return countCaseClues(log) > 0 && countFreeScouts(log) === 0;
}

/**
 * The first look's price under `rules` on a case's nth look (`scoutTrustAt`), 0 when the case's record made it free (`free`, `isScoutFree`).
 * 14-a (RULES_MARK 27): 1 for each of the case's first SCOUT_CASE_CAP paid looks (`paid`, `countPaidScouts`), and none past them
 * (Infinity: no 믿음 pays it, so the table does not sell it).
 */
export const scoutPriceUnder = (rules, count, free = false, paid = count) => {
  if (free && isMarkNineteenOn(rules)) return 0;
  if (isMarkTwentySevenOn(rules)) return scoutsLeftUnder(rules, paid) > 0 ? 1 : Infinity;
  return scoutTrustAt(count);
};

/* ------------------------------------------ RULES_MARK 20 (게임성 11차 11-a) */

/**
 * 11-a (게임성 11차, the user's 「1」 of 2026-12-02, Q-E): rules that ship as
 * RULES_MARK 20, after 19. A row is rechecked under them only when its mark is
 * `RULES_TWENTY_MARK` or later (rankingRecheck.js `getRowRules`), so a row of
 * 19 or before is played again as it was. They ride on the marks before.
 * `TWENTY_RULE` in a set plays them, `BEFORE_TWENTY_RULE` the rules before,
 * and a set with neither what this page plays. `RULES_MARK20=0` turns them off
 * in a script.
 */
export const RULES_TWENTY_MARK = 20;
export const TWENTY_RULE = "mark20";
export const BEFORE_TWENTY_RULE = "before20";

/** Whether this page (or this script) plays RULES_MARK 20's rules: `RULES_MARK20=0` turns them off in a script. */
export function wantsMarkTwenty(scope = globalThis) {
  return scope.process?.env?.RULES_MARK20 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 19. */
let twentyChoice;
export const twentyByDefault = () => (twentyChoice ??= wantsMarkTwenty() && isMarkNineteenOn(undefined));

/** Whether `rules` plays RULES_MARK 20's rules (and so those before it too). */
export function isMarkTwentyOn(rules) {
  if (!isMarkNineteenOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_RULE)) return false;
  if (rules?.has?.(TWENTY_RULE)) return true;
  return twentyByDefault();
}

const twentySets = new WeakMap();
const beforeTwentySets = new WeakMap();
/** `rules` playing RULES_MARK 20's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwenty(rules, on = twentyByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentyOn(rules) === Boolean(on) || (on && !isMarkNineteenOn(rules))) return rules;
  const mark = on ? TWENTY_RULE : BEFORE_TWENTY_RULE;
  const drop = on ? BEFORE_TWENTY_RULE : TWENTY_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentySets : beforeTwentySets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 20: a season stamped with `rulesMark` 20 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 19 (or before) keeps the rules
 * it began under to its end.
 */
export function runPlaysTwenty(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_MARK)) return false;
  return twentyByDefault();
}

/**
 * 11-a (RULES_MARK 20): where a streak's bonus stops. A streak with a change of
 * direction in it that answered the pressure (`logic.answered`, the move
 * "switch": the heat rose, or METRONOME's longer reach) goes to `LOGIC_CAP`
 * (x1.6); one built only by holding its direction stops at `LOGIC_HELD_CAP`
 * (x1.3). Before 20 every streak goes to `LOGIC_CAP`.
 */
export const getLogicCapFor = (logic, rules) => (isMarkTwentyOn(rules) && logic?.answered !== true ? LOGIC_HELD_CAP : LOGIC_CAP);

/* ------------------------------------------ RULES_MARK 21 (게임성 11차 11-f) */

/**
 * 11-f (게임성 11차, the user's 「1」 of 2026-12-02, Q-I): rules that ship as
 * RULES_MARK 21, after 20: on 7막 청문회's boards the stake clock takes
 * `HEARING_STAKE_CUT` (3) seconds a tier, not 5 (actTwists.js). A row is
 * rechecked under them only when its mark is `RULES_TWENTY_ONE_MARK` or later
 * (rankingRecheck.js `getRowRules`); they ride on the marks before.
 * `TWENTY_ONE_RULE` in a set plays them, `BEFORE_TWENTY_ONE_RULE` the rules
 * before. `RULES_MARK21=0` turns them off in a script.
 */
export const RULES_TWENTY_ONE_MARK = 21;
export const TWENTY_ONE_RULE = "mark21";
export const BEFORE_TWENTY_ONE_RULE = "before21";

/** Whether this page (or this script) plays RULES_MARK 21's rules: `RULES_MARK21=0` turns them off in a script. */
export function wantsMarkTwentyOne(scope = globalThis) {
  return scope.process?.env?.RULES_MARK21 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 20. */
let twentyOneChoice;
export const twentyOneByDefault = () => (twentyOneChoice ??= wantsMarkTwentyOne() && isMarkTwentyOn(undefined));

/** Whether `rules` plays RULES_MARK 21's rules (and so those before it too). */
export function isMarkTwentyOneOn(rules) {
  if (!isMarkTwentyOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_ONE_RULE)) return false;
  if (rules?.has?.(TWENTY_ONE_RULE)) return true;
  return twentyOneByDefault();
}

const twentyOneSets = new WeakMap();
const beforeTwentyOneSets = new WeakMap();
/** `rules` playing RULES_MARK 21's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwentyOne(rules, on = twentyOneByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentyOneOn(rules) === Boolean(on) || (on && !isMarkTwentyOn(rules))) return rules;
  const mark = on ? TWENTY_ONE_RULE : BEFORE_TWENTY_ONE_RULE;
  const drop = on ? BEFORE_TWENTY_ONE_RULE : TWENTY_ONE_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentyOneSets : beforeTwentyOneSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 21: a season stamped with `rulesMark` 21 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 20 (or before) keeps the
 * hearing's 5 seconds a tier to its end.
 */
export function runPlaysTwentyOne(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_ONE_MARK)) return false;
  return twentyOneByDefault();
}

/* ------------------------------------------ RULES_MARK 22 (게임성 12차 12-c) */

/**
 * 12-c (게임성 12차, the user's 「전부 1」 of 2026-12-02, Q-N): rules that ship
 * as RULES_MARK 22, after 21: STRIKE's hot cap opens at heat 56, not 60 (`getStrikeHotGauge`), and a charged EXPOSE cash carries ×1.33, not ×1.35 (`getExposeCarry`, 12-c 3안). A row is rechecked under them
 * only when its mark is `RULES_TWENTY_TWO_MARK` or later (rankingRecheck.js
 * `getRowRules`); they ride on the marks before. `TWENTY_TWO_RULE` in a set plays
 * them, `BEFORE_TWENTY_TWO_RULE` the rules before. `RULES_MARK22=0` turns them
 * off in a script.
 */
export const RULES_TWENTY_TWO_MARK = 22;
export const TWENTY_TWO_RULE = "mark22";
export const BEFORE_TWENTY_TWO_RULE = "before22";

/** Whether this page (or this script) plays RULES_MARK 22's rules: `RULES_MARK22=0` turns them off in a script. */
export function wantsMarkTwentyTwo(scope = globalThis) {
  return scope.process?.env?.RULES_MARK22 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 21. */
let twentyTwoChoice;
export const twentyTwoByDefault = () => (twentyTwoChoice ??= wantsMarkTwentyTwo() && isMarkTwentyOneOn(undefined));

/** Whether `rules` plays RULES_MARK 22's rules (and so those before it too). */
export function isMarkTwentyTwoOn(rules) {
  if (!isMarkTwentyOneOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_TWO_RULE)) return false;
  if (rules?.has?.(TWENTY_TWO_RULE)) return true;
  return twentyTwoByDefault();
}

const twentyTwoSets = new WeakMap();
const beforeTwentyTwoSets = new WeakMap();
/** `rules` playing RULES_MARK 22's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwentyTwo(rules, on = twentyTwoByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentyTwoOn(rules) === Boolean(on) || (on && !isMarkTwentyOneOn(rules))) return rules;
  const mark = on ? TWENTY_TWO_RULE : BEFORE_TWENTY_TWO_RULE;
  const drop = on ? BEFORE_TWENTY_TWO_RULE : TWENTY_TWO_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentyTwoSets : beforeTwentyTwoSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 22: a season stamped with `rulesMark` 22 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 21 (or before) keeps 21's
 * rules to its end.
 */
export function runPlaysTwentyTwo(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_TWO_MARK)) return false;
  return twentyTwoByDefault();
}

/**
 * 12-c (RULES_MARK 22): STRIKE's hot cap opens at heat 56, not STRIKE_HOT_GAUGE
 * 60. Since 17 a window's own start heat brought the line sooner for every
 * stance but STRIKE's best fell to 40,189 against EXPOSE's 50,482 (check:pressure
 * 12-01, 20.4% apart); the basic stance a player learns first was the weakest.
 */
export const STRIKE_HOT_GAUGE_TWENTY_TWO = 56;
/** The heat STRIKE's hot cap opens at under `rules`. */
export const getStrikeHotGauge = (rules) => (isMarkTwentyTwoOn(rules) ? STRIKE_HOT_GAUGE_TWENTY_TWO : STRIKE_HOT_GAUGE);
/**
 * 12-c 3안 (RULES_MARK 22, 결정 12-02 Q-Y): a charged EXPOSE cash carries ×1.33
 * chips into the next board, not EXPOSE_CARRY_SIXTEEN 1.35. The threshold alone
 * (60 → 56, even 44) lifted STRIKE's best by 0.5~1.2%, so the gap closes from
 * the top as well (`getExposeCarry`).
 */
export const EXPOSE_CARRY_TWENTY_TWO = 1.33;

/* ------------------------------------------ RULES_MARK 23 (게임성 12차 12-a) */

/**
 * 12-a (게임성 12차, the user's 「전부 1」 of 2026-12-02, Q-N): rules that ship
 * as RULES_MARK 23, after 22: after a BUST in 프롤로그 02 to 사건 03 the next board is BLACKOUT's wall only, SHALLOW_BLACKOUT_WALL (3) closer and the cards face up; from 사건 04 as before. A row is rechecked under them
 * only when its mark is `RULES_TWENTY_THREE_MARK` or later (rankingRecheck.js
 * `getRowRules`); they ride on the marks before. `TWENTY_THREE_RULE` in a set plays
 * them, `BEFORE_TWENTY_THREE_RULE` the rules before. `RULES_MARK23=0` turns them
 * off in a script.
 */
export const RULES_TWENTY_THREE_MARK = 23;
export const TWENTY_THREE_RULE = "mark23";
export const BEFORE_TWENTY_THREE_RULE = "before23";

/** Whether this page (or this script) plays RULES_MARK 23's rules: `RULES_MARK23=0` turns them off in a script. */
export function wantsMarkTwentyThree(scope = globalThis) {
  return scope.process?.env?.RULES_MARK23 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 22. */
let twentyThreeChoice;
export const twentyThreeByDefault = () => (twentyThreeChoice ??= wantsMarkTwentyThree() && isMarkTwentyTwoOn(undefined));

/** Whether `rules` plays RULES_MARK 23's rules (and so those before it too). */
export function isMarkTwentyThreeOn(rules) {
  if (!isMarkTwentyTwoOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_THREE_RULE)) return false;
  if (rules?.has?.(TWENTY_THREE_RULE)) return true;
  return twentyThreeByDefault();
}

const twentyThreeSets = new WeakMap();
const beforeTwentyThreeSets = new WeakMap();
/** `rules` playing RULES_MARK 23's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwentyThree(rules, on = twentyThreeByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentyThreeOn(rules) === Boolean(on) || (on && !isMarkTwentyTwoOn(rules))) return rules;
  const mark = on ? TWENTY_THREE_RULE : BEFORE_TWENTY_THREE_RULE;
  const drop = on ? BEFORE_TWENTY_THREE_RULE : TWENTY_THREE_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentyThreeSets : beforeTwentyThreeSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 23: a season stamped with `rulesMark` 23 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 22 (or before) keeps 22's
 * rules to its end.
 */
export function runPlaysTwentyThree(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_THREE_MARK)) return false;
  return twentyThreeByDefault();
}

/**
 * 12-a (RULES_MARK 23): the first hour's BUST was billed twice -- BLACKOUT's
 * wall 6 closer and the cards face down -- while 숨 고르기 (AFTERSHOCK's) only
 * opens in 사건 04, and the board after a BUST went BUST 33~35% against 8~9%
 * (report:near-miss 12-02). So from 프롤로그 02 to 사건 03 a BUST's next board
 * is BLACKOUT's wall alone, `SHALLOW_BLACKOUT_WALL` closer, the cards face up;
 * from 사건 04 (with AFTERSHOCK) it is as before. For a season begun at 23
 * that is not NEW GAME+ (gauntletEngine.js `isShallowBlackoutCase`).
 */
export const SHALLOW_BLACKOUT_WALL = 3;
export const SHALLOW_BLACKOUT_CASES = Object.freeze(["prologue02", "prologue03", "prologue04", "prologue05", "case01", "case02", "case03"]);

/* ------------------------------------------ RULES_MARK 24 (게임성 12차 12-b) */

/**
 * 12-b (게임성 12차, the user's 「전부 1」 of 2026-12-02, Q-N): rules that ship
 * as RULES_MARK 24, after 23: a case of 8막 signed with conditions (or not signed) stands the wall band SIGN_TERMS_WALL_TWENTY_FOUR (0, the user's Q1 (1) of 2026-12-03) further, not 3: the band stays, the chips ×0.9 as before. A row is rechecked under them
 * only when its mark is `RULES_TWENTY_FOUR_MARK` or later (rankingRecheck.js
 * `getRowRules`); they ride on the marks before. `TWENTY_FOUR_RULE` in a set plays
 * them, `BEFORE_TWENTY_FOUR_RULE` the rules before. `RULES_MARK24=0` turns them
 * off in a script.
 */
export const RULES_TWENTY_FOUR_MARK = 24;
export const TWENTY_FOUR_RULE = "mark24";
export const BEFORE_TWENTY_FOUR_RULE = "before24";

/** Whether this page (or this script) plays RULES_MARK 24's rules: `RULES_MARK24=0` turns them off in a script. */
export function wantsMarkTwentyFour(scope = globalThis) {
  return scope.process?.env?.RULES_MARK24 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 23. */
let twentyFourChoice;
export const twentyFourByDefault = () => (twentyFourChoice ??= wantsMarkTwentyFour() && isMarkTwentyThreeOn(undefined));

/** Whether `rules` plays RULES_MARK 24's rules (and so those before it too). */
export function isMarkTwentyFourOn(rules) {
  if (!isMarkTwentyThreeOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_FOUR_RULE)) return false;
  if (rules?.has?.(TWENTY_FOUR_RULE)) return true;
  return twentyFourByDefault();
}

const twentyFourSets = new WeakMap();
const beforeTwentyFourSets = new WeakMap();
/** `rules` playing RULES_MARK 24's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwentyFour(rules, on = twentyFourByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentyFourOn(rules) === Boolean(on) || (on && !isMarkTwentyThreeOn(rules))) return rules;
  const mark = on ? TWENTY_FOUR_RULE : BEFORE_TWENTY_FOUR_RULE;
  const drop = on ? BEFORE_TWENTY_FOUR_RULE : TWENTY_FOUR_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentyFourSets : beforeTwentyFourSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 24: a season stamped with `rulesMark` 24 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 23 (or before) keeps 23's
 * rules to its end.
 */
export function runPlaysTwentyFour(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_FOUR_MARK)) return false;
  return twentyFourByDefault();
}

/* ------------------------------------------ RULES_MARK 25 (게임성 13차 13-d) */

/**
 * 13-d (게임성 13차, the user's 「전부 1」 of 2026-12-03, Q13-4 (1)): RULES_MARK
 * 25, after 24: EVIDENCE REFORM's 공정함 gate is REFORM_LEGITIMACY_TWENTY_FIVE
 * (84), not 86 (gameLogic.js `REFORM_LEGITIMACY`, through seasonStanding.js
 * `withReformGate`). No table rule moves, so a row is rechecked with 24's
 * table rules; like the ending gates of RULES_MARK 11 it is the page's ruling,
 * read once as the module loads. A new season is stamped 25 (`RULES_MARK`).
 * `RULES_MARK25=0` turns it off in a script.
 */
export const RULES_TWENTY_FIVE_MARK = 25;
export const REFORM_LEGITIMACY_TWENTY_FIVE = 84;

/** Whether this page (or this script) plays RULES_MARK 25: `RULES_MARK25=0` turns it off in a script. */
export function wantsMarkTwentyFive(scope = globalThis) {
  return scope.process?.env?.RULES_MARK25 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 24. */
let twentyFiveChoice;
export const twentyFiveByDefault = () => (twentyFiveChoice ??= wantsMarkTwentyFive() && twentyFourByDefault());

/**
 * Whether a run plays RULES_MARK 25: a season stamped with `rulesMark` 25 or
 * later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysTwentyFive(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_FIVE_MARK)) return false;
  return twentyFiveByDefault();
}

// 12-b's number, SIGN_TERMS_WALL_TWENTY_FOUR, is in actTwists.js beside SIGN_TERMS_WALL: weeklyRules.js reads it, and importing it from here put this file in the weeklyRules chunk (12,082 -> 22,758 bytes).

/* ------------------------------------------ RULES_MARK 26 (게임성 13차 13-e) */

/**
 * 13-e (게임성 13차, the user's 「전부 1」 of 2026-12-03, Q13-5 (1)): RULES_MARK
 * 26: the act twists' chips climb gently from 6막 on, so the season's last
 * tables are its biggest (사건당 금고 peaked at 3막, 33.3k, and 8막 was 27.3k):
 * 6막 진술 고정 x1.05, 7막 청문회 x1.3 (not x1.2), 8막 실명 서명 x1.1 over
 * either way of signing (actTwists.js `CLIMB_CHIPS`). G10·G11a's 「each act's
 * vault within ±15% of the act mean」 becomes 「a gentle climb」. The chips ride
 * on the board (`chipsScale`), so a row is rechecked on the board it was dealt
 * (rankingRecheck.js `getRowRules` moves nothing); a season begun before 26
 * keeps the old chips to its end (`runPlaysTwentySix`). `RULES_MARK26=0`
 * turns it off in a script. (13-c's storyTilt draft and 13-a's late-act
 * weight were folded on 2026-12-03, Q7 and Q13a-1.)
 */
export const RULES_TWENTY_SIX_MARK = 26;

/** Whether this page (or this script) plays RULES_MARK 26: `RULES_MARK26=0` turns it off in a script. */
export function wantsMarkTwentySix(scope = globalThis) {
  return scope.process?.env?.RULES_MARK26 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 25. */
let twentySixChoice;
const twentySixByDefault = () => (twentySixChoice ??= wantsMarkTwentySix() && twentyFiveByDefault());

/**
 * Whether a run plays RULES_MARK 26's climbing act chips: a season stamped
 * with `rulesMark` 26 or later (gauntletEngine.js `RUN_INITIAL_STATE`), or a
 * run that says nothing of it, as this page plays.
 */
export function runPlaysTwentySix(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_SIX_MARK)) return false;
  return twentySixByDefault();
}

/* ------------------------------------------ RULES_MARK 27 (게임성 14차 14-a) */

/**
 * 14-a (게임성 14차, the user's 「전부 1」 of 2026-12-03, Q14-1 (1)): rules that
 * ship as RULES_MARK 27, after 26: a case sells SCOUT_CASE_CAP (6) first looks
 * at 믿음 1 each (SCOUT_TRUST; G13's ladder 1·1·1·2·2·3… is gone) and no more,
 * so when to look is the choice (check:pressure z0: looking always +42% over
 * never, and at any timing within 32.6k~34.2k). 10-b's free look after a
 * record (RULES_MARK 19) is one more, outside the six. The second look
 * (narrow) keeps G2's price and is bought on a board already looked at. A row
 * is rechecked under them only when its mark is `RULES_TWENTY_SEVEN_MARK` or
 * later (rankingRecheck.js `getRowRules`; settlementRecheck.js counts the
 * case's paid looks). `TWENTY_SEVEN_RULE` in a set plays them,
 * `BEFORE_TWENTY_SEVEN_RULE` the rules before. `RULES_MARK27=0` turns them off
 * in a script. The user's Q14a-1 (1): 6, not 3 -- at 3 a look was worth 2~4% over
 * the heartbeat (check:pressure 12-03: 3 +2.2%, 4 +6.5~10.1%, 6 +18.1~23.7%, looking late best).
 */
export const RULES_TWENTY_SEVEN_MARK = 27;
const TWENTY_SEVEN_RULE = "mark27";
const BEFORE_TWENTY_SEVEN_RULE = "before27";
/** 14-a: the paid first looks a case sells (Q14a-1 (1): 6). `SCOUT_CAP` in a script measures another. */
export const SCOUT_CASE_CAP = Number(globalThis.process?.env?.SCOUT_CAP) || 6;

/** Whether this page (or this script) plays RULES_MARK 27's rules: `RULES_MARK27=0` turns them off in a script. */
export function wantsMarkTwentySeven(scope = globalThis) {
  return scope.process?.env?.RULES_MARK27 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 26 (and 24's rule set). */
let twentySevenChoice;
export const twentySevenByDefault = () => (twentySevenChoice ??= wantsMarkTwentySeven() && twentySixByDefault() && isMarkTwentyFourOn(undefined));

/** Whether `rules` plays RULES_MARK 27's rules (and so those before it too). */
export function isMarkTwentySevenOn(rules) {
  if (!isMarkTwentyFourOn(rules)) return false;
  if (rules?.has?.(BEFORE_TWENTY_SEVEN_RULE)) return false;
  if (rules?.has?.(TWENTY_SEVEN_RULE)) return true;
  return twentySevenByDefault();
}

const twentySevenSets = new WeakMap();
const beforeTwentySevenSets = new WeakMap();
/** `rules` playing RULES_MARK 27's rules (`on`) or those before; the same set back when it already does. */
export function withMarkTwentySeven(rules, on = twentySevenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkTwentySevenOn(rules) === Boolean(on) || (on && !isMarkTwentyFourOn(rules))) return rules;
  const mark = on ? TWENTY_SEVEN_RULE : BEFORE_TWENTY_SEVEN_RULE;
  const drop = on ? BEFORE_TWENTY_SEVEN_RULE : TWENTY_SEVEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? twentySevenSets : beforeTwentySevenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 27: a season stamped with `rulesMark` 27 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 26 (or before) keeps the
 * ladder to its end.
 */
export function runPlaysTwentySeven(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_SEVEN_MARK)) return false;
  return twentySevenByDefault();
}

/** 14-a: the first looks a case's log paid 믿음 for (its free look, 10-b's, not among them). */
export function countPaidScouts(log = []) {
  return countScouts(log) - countFreeScouts(log);
}

/** 14-a: the paid first looks a case has left under `rules` (`paid` bought already), or null where no cap holds. */
export const scoutsLeftUnder = (rules, paid = 0) => (isMarkTwentySevenOn(rules) ? Math.max(0, SCOUT_CASE_CAP - (Number(paid) || 0)) : null);

/* ------------------------------------------ RULES_MARK 28 (게임성 14차 14-b) */

/**
 * 14-b (게임성 14차, the user's Q14-2 (1) and 화면 2안 of 2026-12-03): RULES_MARK
 * 28: the act card of acts 2 to 8 sells, once an act, one record the act just
 * closed left shut, out of the KD은행 계좌 (src/gauntlet/recordBuy.js). No
 * table rule moves, so a row is rechecked with the table rules before it. A
 * season stamped before 28 is never offered one. `RULES_MARK28=0` turns it
 * off in a script. (After 13-e 26 and 14-a 27; it rides on 27.)
 */
export const RULES_TWENTY_EIGHT_MARK = 28;

/** Whether this page (or this script) plays RULES_MARK 28: `RULES_MARK28=0` turns it off in a script. */
export function wantsMarkTwentyEight(scope = globalThis) {
  return scope.process?.env?.RULES_MARK28 !== "0";
}

/** This page's (or script's) choice, read once. It rides on the mark before it. */
let twentyEightChoice;
export const twentyEightByDefault = () => (twentyEightChoice ??= wantsMarkTwentyEight() && twentySevenByDefault());

/**
 * Whether a run plays RULES_MARK 28: a season stamped with `rulesMark` 28 or
 * later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysTwentyEight(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_EIGHT_MARK)) return false;
  return twentyEightByDefault();
}

/* ---------------------------------------- RULES_MARK 29 (게임성 15차 15-s) */

/**
 * Q-S1 (the user's (1) of 2026-12-03, after the PROFITABLE SILENCE probe):
 * RULES_MARK 29, after 28 (14-b): PROFITABLE SILENCE's 믿음 gate is
 * SILENCE_TRUST_TWENTY_NINE (49), not 45 (gameLogic.js `SILENCE_TRUST`,
 * through seasonStanding.js `withSilenceTrustGate`), so all nine endings stand
 * at 5% or more (600 paired seasons: 5.0% -> 5.7%). No table rule moves, so a
 * row is rechecked with 27's table rules; like the ending gates of RULES_MARK
 * 11 and 25 it is the page's ruling, read once as the module loads. A new
 * season is stamped 29 (`RULES_MARK`). `RULES_MARK29=0` turns it off in a script.
 */
export const RULES_TWENTY_NINE_MARK = 29;
export const SILENCE_TRUST_TWENTY_NINE = 49;

/** Whether this page (or this script) plays RULES_MARK 29: `RULES_MARK29=0` turns it off in a script. */
export function wantsMarkTwentyNine(scope = globalThis) {
  return scope.process?.env?.RULES_MARK29 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 28. */
let twentyNineChoice;
export const twentyNineByDefault = () => (twentyNineChoice ??= wantsMarkTwentyNine() && twentyEightByDefault());

/**
 * Whether a run plays RULES_MARK 29: a season stamped with `rulesMark` 29 or
 * later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysTwentyNine(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_TWENTY_NINE_MARK)) return false;
  return twentyNineByDefault();
}

/* ------------------------------------------ RULES_MARK 30 (게임성 15차 15-a) */

/**
 * 15-a (게임성 15차, the user's 「전부 1」 of 2026-12-03, Q15-1 (1)): RULES_MARK
 * 30: a third door to SYSTEM COLLAPSE, the season's BUST rate alone at
 * RECKLESS_BUST_RATE_THIRTY or more, whatever its harm (seasonStanding.js
 * `readCollapseGate`, cause "reckless"; gameConstants.js
 * `ENDING_GATES.collapseRecklessRate`). Before it only the two money hands
 * ever collapsed: random, balanced, min-risk and people-first stood through
 * 53~71 BUSTs a season played blind (check:endings 600, 0.0% each). The rate
 * is the gate's own (BUSTs over the boards cashed or busted), which in
 * check:endings' 600 paired seasons sits near 5% for a hand that listens and
 * 27~40% for one that does not, so the 0.16~0.18 the notes guessed (on the
 * near-miss count of every window) took a third of the season (collapse 35%,
 * cold-justice 3.3%, profitable-silence 3.7%); see 메모-20261203 15차-측정.md.
 * No table rule moves, so a row is rechecked with the table rules before it;
 * like 13's collapse gate and 25's reform gate it is the page's ruling, read
 * once as the module loads. `RULES_MARK30=0` turns it off in a script.
 */
export const RULES_THIRTY_MARK = 30;
export const RECKLESS_BUST_RATE_THIRTY = 0.4;
/**
 * Q16-2c (the user's (1) of 2026-12-03): the reckless door of a season begun
 * under a rule of the week (its case rows carry `weekRule`). A week's rule
 * stands in for the case rules (gauntletEngine.js `run.weekRule || caseRuleFor`)
 * and NEAR WALL / CRISIS WEEK pull the wall in, so on 0.40 the least ending
 * fell to 2.3% (CRISIS WEEK) and 1.8% (NEAR WALL) against 5.3% on an ordinary
 * week; see 메모-20261203 16b. An ordinary week keeps 0.40. Measured on
 * check:endings 600 paired seasons (16b/weekly-r): 0.50 takes CRISIS WEEK's
 * collapse 26.8% -> 21.5% and NEAR WALL's 30.8% -> 25.8%, a listening hand
 * never collapses, and the least ending stays PROFITABLE SILENCE (2.3~2.5% at
 * every value 0.45~0.60), so the door was not what held it down. No new mark:
 * the door, like 30's, is the page's ruling, read as the season closes.
 */
export const RECKLESS_BUST_RATE_WEEK = 0.5;

/** Whether this page (or this script) plays RULES_MARK 30: `RULES_MARK30=0` turns it off in a script. */
export function wantsMarkThirty(scope = globalThis) {
  return scope.process?.env?.RULES_MARK30 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 29. */
let thirtyChoice;
export const thirtyByDefault = () => (thirtyChoice ??= wantsMarkThirty() && twentyNineByDefault());

/**
 * Whether a run plays RULES_MARK 30: a season stamped with `rulesMark` 30 or
 * later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysThirty(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_MARK)) return false;
  return thirtyByDefault();
}

/* ------------------------------------------ RULES_MARK 32 (게임성 15차 15-c) */

/**
 * 15-c (게임성 15차, the user's 「전부 1」 of 2026-12-03, Q15c-1 (1)): RULES_MARK
 * 32: every 8막 board (사건 43 to the finale) deals its chips
 * `FINAL_ACT_CHIPS` (x1.2) times, over whatever the case's twist does. The
 * near-miss case lines (15차-측정 15-c, 600 seasons) put 8막 at 76.7% of 3막
 * a case, and found the cause on the boards, not the cards: 3막 is the
 * merger's x1.35 (93.0% without it) and 8막's board is a plain one (a signed
 * case's terms x0.9 times 13-e's x1.1 is x0.99; 43, 45, 47 and the finale
 * have no twist), so 8막 sat at 78.5% of 7막 and 13-e's climb stopped short
 * of the season's last act. The walls and the clock stay. The chips ride on
 * the board (`chipsScale`), so a row is rechecked on the board it was dealt;
 * a season begun before 32 keeps 8막 as it was (`runPlaysThirtyTwo`).
 * `RULES_MARK32=0` turns it off in a script. 31 is left unused (the week's
 * collapse-door fix took no season stamp); 33 is 15-b's.
 */
export const RULES_THIRTY_TWO_MARK = 32;

/** Whether this page (or this script) plays RULES_MARK 32: `RULES_MARK32=0` turns it off in a script. */
export function wantsMarkThirtyTwo(scope = globalThis) {
  return scope.process?.env?.RULES_MARK32 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 30. */
let thirtyTwoChoice;
const thirtyTwoByDefault = () => (thirtyTwoChoice ??= wantsMarkThirtyTwo() && thirtyByDefault());

/**
 * Whether a run plays RULES_MARK 32's 8막 chips: a season stamped with
 * `rulesMark` 32 or later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysThirtyTwo(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_TWO_MARK)) return false;
  return thirtyTwoByDefault();
}

/* ---------------------------------------- RULES_MARK 33 (게임성 15차 15-b) */

/**
 * 15-b (the user's Q15b-3 (1) of 2026-12-03, after the probe of the last
 * answer's weight, 메모-20261203 15b): RULES_MARK 33. The season's 8막
 * signatures (actTwists.js `signedByName`, the way each case was signed,
 * `readSignWay`; not choosing is conditions) reach the ending through the last
 * answer, counted rather than averaged (13-a: weighing the late cases' means
 * moved nothing; 15-b's first cut, the 믿음 gates moved k, moved 0~3.5%):
 * SIGN_NAME_ENDING (4) cases or more signed by name lay SIGN_ENDING_WEIGHT (6)
 * more on the key the finale's answer raises (증언 믿음, 개혁 공정함; 봉인
 * raises none), and SIGN_TERMS_ENDING (4) or more with conditions take
 * SIGN_ENDING_WEIGHT off 믿음, PROFITABLE SILENCE's side (seasonStanding.js
 * `leanBySigns`). Paired probe (600 seasons, hands that listen sign by name):
 * the ending moved in 8.3% of seasons, the rarest ending 5.8%, Q7 41.3p, G40
 * 80.6%. A case closed in a season of 33 writes the way it was signed on its
 * summary (gauntletEngine.js `createRunSummary`, `signed`); a season begun
 * before 33 writes none, so its ending stays as it was. No table rule moves,
 * so a row is rechecked with the table rules before it. `RULES_MARK33=0`
 * turns it off in a script. In a season with a week's rule (and in story
 * mode) 33 and 34 rest: no act twist is dealt there (caseRules.js
 * `caseRuleFor`), so no case asks for a signature, no summary carries
 * `signed`, nothing leans, and the last ending has no twist to place.
 * 18-a: but a week's season begun from 2026-W51 on (`weekEdition` 3) is
 * dealt 8막's signature alone, so 33 counts there; 34 still rests.
 */
export const RULES_THIRTY_THREE_MARK = 33;
export const SIGN_NAME_ENDING = 4;
export const SIGN_TERMS_ENDING = 4;
export const SIGN_ENDING_WEIGHT = 6;

/** Whether this page (or this script) plays RULES_MARK 33: `RULES_MARK33=0` turns it off in a script. */
export function wantsMarkThirtyThree(scope = globalThis) {
  return scope.process?.env?.RULES_MARK33 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 32, 15-c's (31 is left unused: the weekly collapse-door fix took no season stamp). */
let thirtyThreeChoice;
export const thirtyThreeByDefault = () => (thirtyThreeChoice ??= wantsMarkThirtyThree() && thirtyTwoByDefault());

/**
 * Whether a run plays RULES_MARK 33: a season stamped with `rulesMark` 33 or
 * later, or a run that says nothing of it, as this page plays.
 */
export function runPlaysThirtyThree(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_THREE_MARK)) return false;
  return thirtyThreeByDefault();
}

/* ------------------------------------------ RULES_MARK 34 (게임성 15차 15-d) */

/**
 * 15-d (게임성 15차, the user's 「전부 1」 of 2026-12-03, Q15-4 (1)): RULES_MARK
 * 34: the ending a NEW GAME+ season follows picks one or two groups of its act
 * twists' places (actTwists.js `ENDING_TWIST_ORDERS`), the other groups drawn
 * from the season's seed as G36 has them. The last ending rides on the run
 * (`lastEnding`, stamped at the start with `twistSeed`), so the next season's
 * table is a consequence of the last one's ending, not of its seed alone. A
 * first season is as it was, byte for byte. A season begun before 34 keeps
 * G36's seed-only places to its end (`runPlaysThirtyFour`). The twists ride on
 * the boards (`chipsScale` and the rest) and the recheck reads the boards
 * (rankingRecheck.js moves nothing, as for G36). `RULES_MARK34=0` turns it off
 * in a script. 28 to 33 are before it (14-b, the silence gate, 15-a, 31 left
 * unused by the week's collapse door, 15-c, 15-b).
 */
export const RULES_THIRTY_FOUR_MARK = 34;

/** Whether this page (or this script) plays RULES_MARK 34: `RULES_MARK34=0` turns it off in a script. */
export function wantsMarkThirtyFour(scope = globalThis) {
  return scope.process?.env?.RULES_MARK34 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 33, 15-b's. */
let thirtyFourChoice;
export const thirtyFourByDefault = () => (thirtyFourChoice ??= wantsMarkThirtyFour() && thirtyThreeByDefault());

/**
 * Whether a run plays RULES_MARK 34's ending-placed twists: a season stamped
 * with `rulesMark` 34 or later (gauntletEngine.js `RUN_INITIAL_STATE`), or a
 * run that says nothing of it, as this page plays.
 */
export function runPlaysThirtyFour(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_FOUR_MARK)) return false;
  return thirtyFourByDefault();
}

/* ------------------------------------------ RULES_MARK 35 (게임성 17차 17-d) */

/**
 * 17-d (게임성 17차, Q17-4b (1), 2026-12-04): RULES_MARK 35: a scene whose
 * table cashed at SKILL_HARM_QUARTER (×64) or more takes one in
 * SKILL_HARM_SHARE_THIRTY_FIVE (8) of its 사람 피해, not G48's one in
 * SKILL_HARM_SHARE (4); ×32 to ×63 still half, a story season half only. A
 * cash at ×64 or more is the hand that listens' (17차-측정 3절: every one of
 * the 80 paired money seasons played on the heartbeat cashed 13.6% of its
 * boards or more there, half of the blind ones 1% or less), and the harm such
 * a scene brings is small (3 to 5 in 85% of them), so an eighth leaves 1 only
 * from 8 up. Paired, check:endings 600 (PAIR_SEED 20261203 / the default
 * 20260927): Q7 money 40.0 -> 43.75p / 41.3 -> 48.8p, collapse 21.2 -> 20.5% /
 * 20.8 -> 20.3%, the least ending 5.8 -> 6.7% / 5.8 -> 6.2%, G40 79.5 -> 79.0 /
 * 79.2 -> 78.5, a hand that listens never collapses. A season stamped 34 or
 * before keeps the quarter to its end (`runPlaysThirtyFive`), on the page
 * (sceneEffect.js, the card's line and the next threshold) and in the recheck,
 * which reads each row's own mark (settlementRecheck.js, `skillHarmShareAt`).
 * No rule set moves (rankingRecheck.js `getRowRules` is as for 27).
 * `RULES_MARK35=0` turns it off in a script.
 */
export const RULES_THIRTY_FIVE_MARK = 35;
export const SKILL_HARM_SHARE_THIRTY_FIVE = 8;

/** Whether this page (or this script) plays RULES_MARK 35: `RULES_MARK35=0` turns it off in a script. */
export function wantsMarkThirtyFive(scope = globalThis) {
  return scope.process?.env?.RULES_MARK35 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 34, 15-d's. */
let thirtyFiveChoice;
export const thirtyFiveByDefault = () => (thirtyFiveChoice ??= wantsMarkThirtyFive() && thirtyFourByDefault());

/**
 * Whether a run plays RULES_MARK 35's share: a season stamped with
 * `rulesMark` 35 or later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run
 * that says nothing of it, as this page plays.
 */
export function runPlaysThirtyFive(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_FIVE_MARK)) return false;
  return thirtyFiveByDefault();
}

/** 17-d: the share (one in this many) a table cashed at ×64 or more leaves of its 사람 피해 in `run`'s season. */
export const skillHarmShareFor = (run) => (runPlaysThirtyFive(run) ? SKILL_HARM_SHARE_THIRTY_FIVE : SKILL_HARM_SHARE);

/** 17-d: the same for a stored case row's RULES_MARK (`mark`; none: as this page plays). */
export const skillHarmShareAt = (mark) => skillHarmShareFor(mark === undefined || mark === null ? undefined : { rulesMark: mark });

/* ------------------------------------------ RULES_MARK 36 (게임성 18차 18-b) */

/**
 * 18-b (the user's Q18-2b (1) of 2026-12-04, with Q-가 「서명 꼭 고르게」):
 * RULES_MARK 36. 33 leaned on the last answer only when all four 8막 cases
 * were signed one way, so a season that chose differently once had no lean at
 * all (paired probe, 600 seasons: G40 79.0 / 78.5 with conditions four times,
 * 76.1 / 75.4 at 3:1, 75.7 / 75.0 at 1:3). From 36 a count one short of the
 * full one lays half the weight: SIGN_HALF_COUNT (3) cases by name lay
 * SIGN_HALF_WEIGHT (3) more on the key the finale's answer raises, else
 * SIGN_HALF_COUNT with conditions take SIGN_HALF_WEIGHT off 믿음; four or
 * more stay at SIGN_ENDING_WEIGHT (6), and 2:2 lays nothing (seasonStanding.js
 * `readSignLean`). Probe (SIGN_HALF=1, 메모-20261204 18차-측정): 3:1 81.2 /
 * 80.8, 1:3 76.3 / 77.1, the least ending 5.3% or more. The ending reads it
 * off the season's own rows: a signed case's summary carries the mark its
 * season was begun under (gauntletEngine.js `createRunSummary`), and
 * `readSignTally` says half only when every signed row says 36 or later
 * (`signHalfAt`), so a season begun before 36 ends as it would have. No table
 * rule moves, so a row is rechecked with the table rules before it.
 * `RULES_MARK36=0` turns it off in a script.
 */
export const RULES_THIRTY_SIX_MARK = 36;
export const SIGN_HALF_COUNT = 3;
export const SIGN_HALF_WEIGHT = 3;

/** Whether this page (or this script) plays RULES_MARK 36: `RULES_MARK36=0` turns it off in a script. */
export function wantsMarkThirtySix(scope = globalThis) {
  return scope.process?.env?.RULES_MARK36 !== "0";
}

/** This page's (or script's) choice, read once. It rides on 35, 17-d's. */
let thirtySixChoice;
export const thirtySixByDefault = () => (thirtySixChoice ??= wantsMarkThirtySix() && thirtyFiveByDefault());

/**
 * Whether a run plays RULES_MARK 36: a season stamped with `rulesMark` 36 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays.
 */
export function runPlaysThirtySix(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_SIX_MARK)) return false;
  return thirtySixByDefault();
}

/**
 * 18-b: whether a signed case's stored row of RULES_MARK `mark` counts toward
 * the half weight. Unlike a run, a row that names no mark does not: every row
 * that carries `signed` carries its season's mark beside it.
 */
export const signHalfAt = (mark) => Number(mark) >= RULES_THIRTY_SIX_MARK && thirtySixByDefault();

/* ------------------------------------------ RULES_MARK 37 (게임성 20차 20-a) */

/**
 * 20-a (게임성 20차, the user's Q20-a3 (1) of 2026-12-08): RULES_MARK 37.
 * The board after a BUST went BUST 31~40% in every act against 8~9% for the
 * rest (report:near-miss), because BLACKOUT pulls the wall 6 closer and turns
 * the cards face down at once. From 2막 (사건 08) BLACKOUT pulls the wall
 * `BLACKOUT_WALL_THIRTY_SEVEN` (4) closer, not BLACKOUT_WALL_SHIFT (6); the
 * cards are still face down, and 1막 is as before (12-a's shallow cases 3,
 * 사건 04~07 6). Paired probe, check:endings 600 (PAIR_SEED 20261203 / the
 * default 20260927, 메모-20261208 20차-측정 11절): the board after a BUST in
 * 2막~8막 33.5~40.3% -> 29.1~35.4% / 30.9~38.3% -> 27.9~31.4%, collapse 20.5
 * -> 18.3% / 20.3 -> 18.5%, the least ending 6.7 -> 6.7% / 6.2 -> 6.8%, Q7
 * money 43.75 -> 45.0p / 48.75 -> 46.25p, G40 79.0 -> 80.2 / 78.5 -> 78.3, a
 * hand that listens never collapses. A row is rechecked under them only when
 * its mark is `RULES_THIRTY_SEVEN_MARK` or later (rankingRecheck.js
 * `getRowRules`); they ride on 27's rule set. `THIRTY_SEVEN_RULE` in a set
 * plays them, `BEFORE_THIRTY_SEVEN_RULE` the rules before. `RULES_MARK37=0`
 * turns them off in a script.
 */
export const RULES_THIRTY_SEVEN_MARK = 37;
export const THIRTY_SEVEN_RULE = "mark37";
export const BEFORE_THIRTY_SEVEN_RULE = "before37";
export const BLACKOUT_WALL_THIRTY_SEVEN = 4;
/** The act (relicWork.js `actOfCase`) from which RULES_MARK 37's BLACKOUT pulls `BLACKOUT_WALL_THIRTY_SEVEN`. */
export const BLACKOUT_LIGHT_FROM_ACT = 2;

/** Whether this page (or this script) plays RULES_MARK 37's rules: `RULES_MARK37=0` turns them off in a script. */
export function wantsMarkThirtySeven(scope = globalThis) {
  return scope.process?.env?.RULES_MARK37 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 36 and 27's rule set. */
let thirtySevenChoice;
export const thirtySevenByDefault = () => (thirtySevenChoice ??= wantsMarkThirtySeven() && thirtySixByDefault() && isMarkTwentySevenOn(undefined));

/** Whether `rules` plays RULES_MARK 37's rules (and so 27's too). */
export function isMarkThirtySevenOn(rules) {
  if (!isMarkTwentySevenOn(rules)) return false;
  if (rules?.has?.(BEFORE_THIRTY_SEVEN_RULE)) return false;
  if (rules?.has?.(THIRTY_SEVEN_RULE)) return true;
  return thirtySevenByDefault();
}

const thirtySevenSets = new WeakMap();
const beforeThirtySevenSets = new WeakMap();
/** `rules` playing RULES_MARK 37's rules (`on`) or those before; the same set back when it already does. */
export function withMarkThirtySeven(rules, on = thirtySevenByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkThirtySevenOn(rules) === Boolean(on) || (on && !isMarkTwentySevenOn(rules))) return rules;
  const mark = on ? THIRTY_SEVEN_RULE : BEFORE_THIRTY_SEVEN_RULE;
  const drop = on ? BEFORE_THIRTY_SEVEN_RULE : THIRTY_SEVEN_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? thirtySevenSets : beforeThirtySevenSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 37: a season stamped with `rulesMark` 37 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 36 (or before) keeps
 * BLACKOUT's 6 to its end.
 */
export function runPlaysThirtySeven(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_SEVEN_MARK)) return false;
  return thirtySevenByDefault();
}

/**
 * 20-a: how much closer BLACKOUT pulls the wall in act `act` under `rules` (`fallback`: the wall before 37).
 * 21-a (RULES_MARK 38): from `BLACKOUT_DEEP_FROM_ACT` (8막) the wall before 37 again.
 */
export const blackoutWallAt = (act, rules, fallback) => {
  if (!isMarkThirtySevenOn(rules) || !(Number(act) >= BLACKOUT_LIGHT_FROM_ACT)) return fallback;
  return isMarkThirtyEightOn(rules) && Number(act) >= BLACKOUT_DEEP_FROM_ACT ? fallback : BLACKOUT_WALL_THIRTY_SEVEN;
};

/* ------------------------------------------ RULES_MARK 38 (게임성 21차 21-a) */

/**
 * 21-a (게임성 21차, the user's Q21-a2 (1) of 2026-12-09): RULES_MARK 38.
 * Under 37 8막 became the lightest act: its board after a BUST went BUST 30.2%
 * / 31.4% against 2~7막's 29~35%, and the collapse sat on the band's floor
 * (18.3%). From 8막 (사건 43~최종, `BLACKOUT_DEEP_FROM_ACT`) BLACKOUT pulls the
 * wall BLACKOUT_WALL_SHIFT (6) closer again; 2~7막 keep 37's 4, 1막 and the
 * first hour are as before. Paired probe (probe-21 `PROBE_WALL=w8`, CI run
 * 48226012257, 메모-20261209 21차-측정): check:endings 600 (PAIR_SEED 20261203 /
 * the default 20260927) collapse 18.3 -> 19.0% / 18.5 -> 18.5%, the least
 * ending 6.7 -> 6.2% / 6.8 -> 7.0%, Q7 45.0 -> 43.75p / 46.25 -> 46.25p, G40
 * 80.2 -> 79.8 / 78.3 -> 78.1, a hand that listens never collapses; near-miss
 * 240 8막 board after a BUST 30.2 -> 37.1% / 31.4 -> 36.8%, 8막 BUST 11.0 ->
 * 11.7% / 9.6 -> 10.2%. A row is rechecked under them only when its mark is
 * `RULES_THIRTY_EIGHT_MARK` or later (rankingRecheck.js `getRowRules`); they
 * ride on 37's. `THIRTY_EIGHT_RULE` in a set plays them,
 * `BEFORE_THIRTY_EIGHT_RULE` the rules before. `RULES_MARK38=0` turns them off
 * in a script.
 */
export const RULES_THIRTY_EIGHT_MARK = 38;
export const THIRTY_EIGHT_RULE = "mark38";
export const BEFORE_THIRTY_EIGHT_RULE = "before38";
/** The act (relicWork.js `actOfCase`) from which RULES_MARK 38's BLACKOUT pulls the wall BLACKOUT_WALL_SHIFT again. */
export const BLACKOUT_DEEP_FROM_ACT = 8;

/** Whether this page (or this script) plays RULES_MARK 38's rules: `RULES_MARK38=0` turns them off in a script. */
export function wantsMarkThirtyEight(scope = globalThis) {
  return scope.process?.env?.RULES_MARK38 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 37's. */
let thirtyEightChoice;
export const thirtyEightByDefault = () => (thirtyEightChoice ??= wantsMarkThirtyEight() && thirtySevenByDefault());

/** Whether `rules` plays RULES_MARK 38's rules (and so 37's too). */
export function isMarkThirtyEightOn(rules) {
  if (!isMarkThirtySevenOn(rules)) return false;
  if (rules?.has?.(BEFORE_THIRTY_EIGHT_RULE)) return false;
  if (rules?.has?.(THIRTY_EIGHT_RULE)) return true;
  return thirtyEightByDefault();
}

const thirtyEightSets = new WeakMap();
const beforeThirtyEightSets = new WeakMap();
/** `rules` playing RULES_MARK 38's rules (`on`) or those before; the same set back when it already does. */
export function withMarkThirtyEight(rules, on = thirtyEightByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkThirtyEightOn(rules) === Boolean(on) || (on && !isMarkThirtySevenOn(rules))) return rules;
  const mark = on ? THIRTY_EIGHT_RULE : BEFORE_THIRTY_EIGHT_RULE;
  const drop = on ? BEFORE_THIRTY_EIGHT_RULE : THIRTY_EIGHT_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? thirtyEightSets : beforeThirtyEightSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 38: a season stamped with `rulesMark` 38 or
 * later (gauntletEngine.js `RUN_INITIAL_STATE`), or a run that says nothing of
 * it, as this page plays. A season begun under 37 (or before) keeps its own
 * BLACKOUT to its end.
 */
export function runPlaysThirtyEight(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_EIGHT_MARK)) return false;
  return thirtyEightByDefault();
}

/* ------------------------------------------ RULES_MARK 39 (게임성 21차 21-b) */

/**
 * 21-b (게임성 21차, the user's Q21-b2 (1) of 2026-12-09): RULES_MARK 39, on
 * top of 38. From 2막 (`CARBON_LIGHT_FROM_ACT`) CARBON COPY holds back
 * `CARBON_COPY_HOLD_THIRTY_NINE` (2) of BLACKOUT's pull, not CARBON_COPY_HOLD
 * (3): under 37 it held back 3 of 4, so BLACKOUT all but vanished for the hand
 * that held it while the stake still paid ×1.7. 1막 keeps 3. Paired probe
 * (probe-21 `PROBE_CARBON_HOLD=2`, CI run 48226012257, 메모-20261209 21차-측정
 * 3절): check:endings 600 both seeds as before (the default bot never holds
 * it); probe-tools a light BLACKOUT board's BUST for a hand holding it 28.4 ->
 * 31.2% (act bot) / 28.1 -> 30.7% (season bot), the share holding it and its
 * season's vault as before. A row is rechecked under them only when its mark
 * is `RULES_THIRTY_NINE_MARK` or later (rankingRecheck.js `getRowRules`); they
 * ride on 38's. `THIRTY_NINE_RULE` in a set plays them, `BEFORE_THIRTY_NINE_RULE`
 * the rules before. `RULES_MARK39=0` turns them off in a script.
 */
export const RULES_THIRTY_NINE_MARK = 39;
export const THIRTY_NINE_RULE = "mark39";
export const BEFORE_THIRTY_NINE_RULE = "before39";
export const CARBON_COPY_HOLD_THIRTY_NINE = 2;
/** The act (relicWork.js `actOfCase`) from which RULES_MARK 39's CARBON COPY holds back `CARBON_COPY_HOLD_THIRTY_NINE`. */
export const CARBON_LIGHT_FROM_ACT = 2;

/** Whether this page (or this script) plays RULES_MARK 39's rules: `RULES_MARK39=0` turns them off in a script. */
export function wantsMarkThirtyNine(scope = globalThis) {
  return scope.process?.env?.RULES_MARK39 !== "0";
}

/** What a rule set that names neither plays: this page's (or script's) choice, read once. It rides on 38's. */
let thirtyNineChoice;
export const thirtyNineByDefault = () => (thirtyNineChoice ??= wantsMarkThirtyNine() && thirtyEightByDefault());

/** Whether `rules` plays RULES_MARK 39's rules (and so 38's too). */
export function isMarkThirtyNineOn(rules) {
  if (!isMarkThirtyEightOn(rules)) return false;
  if (rules?.has?.(BEFORE_THIRTY_NINE_RULE)) return false;
  if (rules?.has?.(THIRTY_NINE_RULE)) return true;
  return thirtyNineByDefault();
}

const thirtyNineSets = new WeakMap();
const beforeThirtyNineSets = new WeakMap();
/** `rules` playing RULES_MARK 39's rules (`on`) or those before; the same set back when it already does. */
export function withMarkThirtyNine(rules, on = thirtyNineByDefault()) {
  if (!rules || typeof rules.has !== "function") return rules;
  if (isMarkThirtyNineOn(rules) === Boolean(on) || (on && !isMarkThirtyEightOn(rules))) return rules;
  const mark = on ? THIRTY_NINE_RULE : BEFORE_THIRTY_NINE_RULE;
  const drop = on ? BEFORE_THIRTY_NINE_RULE : THIRTY_NINE_RULE;
  if (!(rules instanceof Set)) return { has: (id) => id === mark || (id !== drop && rules.has(id)) };
  const cache = on ? thirtyNineSets : beforeThirtyNineSets;
  if (!cache.has(rules)) cache.set(rules, Object.freeze(new Set([...[...rules].filter((id) => id !== drop), mark])));
  return cache.get(rules);
}

/**
 * Whether a run plays RULES_MARK 39: a season stamped with `rulesMark` 39 or
 * later, or a run that says nothing of it, as this page plays. A season begun
 * under 38 (or before) keeps CARBON COPY's 3 to its end.
 */
export function runPlaysThirtyNine(run) {
  const mark = run?.rulesMark;
  if (mark !== undefined && mark !== null && !(Number(mark) >= RULES_THIRTY_NINE_MARK)) return false;
  return thirtyNineByDefault();
}

/** 21-b: how much of BLACKOUT's pull CARBON COPY holds back in act `act` under `rules` (`fallback`: the hold before 39). */
export const carbonHoldAt = (act, rules, fallback) => (isMarkThirtyNineOn(rules) && Number(act) >= CARBON_LIGHT_FROM_ACT ? CARBON_COPY_HOLD_THIRTY_NINE : fallback);
