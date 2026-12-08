/**
 * The simulated players, in one place: the season player of
 * `check-endings.mjs` (`playWindow` and `playSeason`, with the archetypes and
 * the seeded stream they draw from) and the case players of
 * `report-gauntlet-loop.mjs` (`playCase` and `playHandCase`). Both scripts
 * import them from here; what each one measures and asserts stays in the script.
 *
 * Nothing here changes what a script prints. The season player draws from one
 * stream per `createSeasonBot`, in the order it always drew, and the case
 * players draw from nothing but their seeds (`handUnit`).
 */
import { AUDIT_HEAT, AUDIT_LIMIT, AUDIT_RELIEF, AUDIT_SHARE } from "../../src/gauntlet/auditRisk.js";
import * as weeklyRules from "../../src/gauntlet/weeklyRules.js";
import { parseWeekValues } from "./week-values.mjs";
import { AUDIT_VALUE_SETS } from "./audit-values.mjs";
import { carryLinks, getEffectBurn, isLinkDue, LINK_BURN, LINK_CARRY_MAX, LINK_SPAN_MAX, LINK_SPAN_MIN, LINK_WALL, walkLinks } from "../../src/gauntlet/cascadeRisk.js";
import { LINK_VALUE_SETS } from "./cascade-values.mjs";
import {
  CASE_RESULT_NODES,
  CASE_SEQUENCE,
  CASE_START_NODES,
  caseOpeningRoutes,
  cognitionLabels,
  getBranchDetourBypass,
  getContinuityMemoryChoice,
  nodes,
  triggerLabels,
} from "../../src/gameData.js";
import {
  applyEffect,
  createCaseSummary,
  getAuthorityGate,
  getCasesOpened,
  getDiscoveryClue,
  getEndingVariant,
  getGameplayStats,
  getRiskPressure,
  getSeasonLogic,
  getSeasonStrain,
  makeEmptyScores,
  REFRAME_COGNITION,
  REFRAME_EFFECT,
} from "../../src/gameLogic.js";
import { applySceneEffect } from "../../src/sceneEffect.js";
import { RISK_HARM_WEIGHT, withRiskHarmWeight } from "../../src/riskLogic.js";
import { getSeasonScore } from "../../src/seasonScore.js";
import { getSeasonStanding, SEASON_STANDING_NEAR } from "../../src/seasonStanding.js";
import {
  applyGauntletEffect,
  getBustEffect,
  buyExtraRelic,
  createCaseClose,
  createRunSummary,
  countCaseBoards,
  createWindow,
  equipRelic,
  FOCUS_MAX,
  getCardChips,
  getHeartbeatBpm,
  getReadingSeconds,
  getNameWall,
  getSealedCardId,
  getTableSchema,
  getWindowBand,
  HAND_CAP,
  isShockDue,
  openCaseRun,
  payCaseHarm,
  buyActRecord,
  signCase,
  reduceWindow,
  rerollRelicOffer,
  resolveWindow,
  RUN_INITIAL_STATE,
  STANCE_CHARGE,
} from "../../src/gauntlet/gauntletEngine.js";
import { getLogicDirection, LOGIC_DIRECTIONS } from "../../src/gauntlet/logicStreak.js";
import { RELIC_SLOTS } from "../../src/gauntlet/relics.js";
import { coverCase, readPayOffer } from "../../src/gauntlet/settlementPay.js";
import { pickRecord, readRecordOffer } from "../../src/gauntlet/recordBuy.js";
import { LOCK_PRESS_SECONDS, SCOUT_NARROW_TRUST, SCOUT_TRUST } from "../../src/gauntlet/tableRules.js";
import { ALL_RULES, getTableRules, MUTATION_RULES, STORY_OFF_RULES } from "../../src/gauntlet/tableUnlocks.js";
import { countNarrows, countScouts, isMarkSevenOn, isMarkThirteenOn, isNextOn, isScoutFree, narrowTrustAt, scoutPriceUnder, scoutTrustAt, wantsNextRules, withNextRules } from "../../src/gauntlet/nextTableRules.js";
import { countPaidScouts, isMarkTwentySevenOn, SCOUT_CASE_CAP } from "../../src/gauntlet/nextTableRules.js";
import { readWindowAgainstSeer } from "../../src/gauntlet/tableAfterword.js";
import { createInheritedChallenge, createSceneChallenge } from "../../src/viewModels/sceneViewModels.js";
import { describeCaseOpening, getBlackoutSkip, getReframeTarget, keepsSceneOnBust } from "../../src/state/caseRoutes.js";
import { isSignScene } from "../../src/state/settleChoice.js";
import { isAutoCashTable, planAutoCash } from "../../src/gauntlet/storyAutoCash.js";
import { createChoiceReaders } from "../../src/state/useDecision.js";
import { loadSideKit, newSideTally, playSideStory, SIDE_PLAY, sideSeed } from "./side-play.mjs";

/** 13-b: the stories between cases, loaded only under SIDE_PLAY=1 (side-play.mjs); null, and no season plays one. */
export const SIDE_KIT = SIDE_PLAY ? await loadSideKit() : null;

// G4·G5 (2026-11-19): RULES_NEXT=0 plays the table before the next rules, 1 the
// next ones; unset, whatever rulesNext.js says (nextTableRules.js `wantsNextRules`).

// ---------------------------------------------------------------------------
// The season player (check-endings.mjs).
// ---------------------------------------------------------------------------

/**
 * The tools a full hand puts down first, weakest first (day 11, item 6; C-7,
 * 2026-10-25). Read off check:pressure's "relic" rows, the heartbeat column
 * against no tool, least lift first; AUDIT CONTACT, which the case hand there
 * never trips (it cashes at 40 or more), goes first. Measured 2026-10-25 on
 * the table of C-7: COLD BLOOD +1.4%, CARBON COPY +1.5, ENCORE +1.7, FIELD
 * NOTES +1.8, METRONOME +2.8, HEAT SINK +3.4, STETHOSCOPE +4.0, TESTIMONY
 * +5.3, KINETIC GRIP +5.4, FRONT PAGE +6.5, INSURANCE +8.7.
 */
const OLD_DROP_ORDER = Object.freeze([
  "auditContact",
  "coldBlood",
  "carbonCopy",
  "encore",
  "fieldNote",
  "metronome",
  "heatSink",
  "stethoscope",
  "testimony",
  "kineticGrip",
  "frontPage",
  "insurance",
]);
/**
 * Under the next rules (G4, relicsNext.js) the same reading off the heartbeat
 * column, measured 2026-11-19 with RULES_NEXT=1: COLD BLOOD +2.4% (it pays
 * the blind and the bust-heavy hands), ENCORE +3.6, METRONOME +3.9, CARBON
 * COPY +4.0, STETHOSCOPE +4.9, AUDIT CONTACT +5.7, INSURANCE +8.6, KINETIC
 * GRIP +9.7, FIELD NOTES +15.1, TESTIMONY +15.6, HEAT SINK +17.5, FRONT PAGE +18.9.
 */
const NEXT_DROP_ORDER = Object.freeze([
  "coldBlood",
  "encore",
  "metronome",
  "carbonCopy",
  "stethoscope",
  "auditContact",
  "insurance",
  "kineticGrip",
  "fieldNote",
  "testimony",
  "heatSink",
  "frontPage",
]);
export const RELIC_DROP_ORDER = isNextOn() ? NEXT_DROP_ORDER : OLD_DROP_ORDER;

/** The cases whose close the season player notes the tools held at (`relicsAt`): act 1's and act 4's last (B-11's acts). */
export const RELICS_HELD_AT = Object.freeze(["case07", "case24"]);

/**
 * A draft answered against the slots. Under `RELIC_SLOTS` the taken tool goes
 * in; with them full the weakest of the held tools and the taken one is put
 * down -- the taken one itself means a pass (`tools.weakest`, when the tool
 * table has its own reading of weak, picks instead). `tools.swapped` hears which, so
 * the tool table counts what was kept, not what was reached for.
 */
export function takeIntoSlots(run, taken, tools = null) {
  if (!taken || run.relics.length < RELIC_SLOTS) return equipRelic(run, taken);
  const rank = (id) => RELIC_DROP_ORDER.indexOf(id);
  const weakest = tools?.weakest?.([...run.relics, taken]) ?? [...run.relics, taken].reduce((low, id) => (rank(id) < rank(low) ? id : low));
  tools?.swapped?.(taken, weakest);
  return weakest === taken ? equipRelic(run, null) : equipRelic(run, taken, weakest);
}

/**
 * What a `spend` policy pays for at a draft (createSeasonBot's `spend`; the
 * pressure report's draft rows read it too): the reroll, one more, both, or
 * -- "early" -- each only while the slots have room for what it brings.
 */
export function spendsAt(spend, run) {
  const room = RELIC_SLOTS - run.relics.length;
  // "weak" (G4): rerolls only an offer with nothing in the stronger half of
  // RELIC_DROP_ORDER, and buys one more while two slots are free.
  const rank = (id) => RELIC_DROP_ORDER.indexOf(id);
  const best = Math.max(...run.relicOffer.map(rank));
  const weak = spend === "weak" && room > 0 && best < RELIC_DROP_ORDER.length / 2;
  return {
    reroll: spend === "reroll" || spend === "always" || (spend === "early" && room >= 1) || weak,
    extra: spend === "extra" || spend === "always" || ((spend === "early" || spend === "weak") && room >= 2),
  };
}

/** How a card reads to a player who values these axes. Costs are negative. */
export const RESOURCE_KEYS = ["time", "capital", "trust", "legitimacy", "humanCost", "fatigue"];
const worth = (key, value) => (key === "humanCost" || key === "fatigue" ? -value : value);

/**
 * The players. `values` weighs what a card gains and burns; `heat` is where the
 * table policy cashes; `reframe` is the chance of taking 판을 다시 짠다 when it
 * is on the table and this case has not yet been reframed.
 */
export const ARCHETYPES = {
  // Named, and asserted on in check-endings.mjs.
  "people-first": { values: { trust: 1, humanCost: 1.4 }, noise: 2 },
  // G45 (RULES_MARK 13): spend-people pays a case off from harm 15 (the doc's spPays15: reserve 1); before 13 it never paid.
  "spend-people": { values: { capital: 1, time: 0.6, humanCost: -1.2, trust: -0.4 }, noise: 2, ...(isMarkThirteenOn() ? { pays: { harm: 15, reserve: 1 } } : {}) },
  // The rest of the population.
  random: { values: {}, noise: 100 },
  procedure: { values: { legitimacy: 1.2, trust: 0.2 }, noise: 3 },
  // G34 (RULES_MARK 9): money pays a case off as it closes, when its harm is `harm` or more and the vault holds `reserve` times the price.
  money: { values: { capital: 1.2, time: 0.5 }, noise: 3, pays: { harm: 30, reserve: 2 } },
  balanced: { values: { trust: 0.5, legitimacy: 0.5, capital: 0.5, humanCost: 0.5, fatigue: 0.3, time: 0.3 }, noise: 4 },
  "min-risk": { minRisk: true, noise: 1 },
};
/**
 * 게임성 9차 9-c (12-01): hands that turn. Each plays its archetype until an
 * act card (the cases after TURN_AT open), and if the season's harm a case
 * then stands at `turns.line` or more of the collapse line, it plays
 * `turns.to`'s values from there on (its covers stay). Played only by
 * report-season-arc.mjs; never in POPULATION, so check-endings.mjs plays as it did.
 */
export const TURN_AT = Object.freeze(["case18", "case36"]);
export const TURNING_HANDS = Object.freeze({
  "money→turns": { ...ARCHETYPES.money, turns: { line: SEASON_STANDING_NEAR, to: "people-first" } },
  "spend-people→turns": { ...ARCHETYPES["spend-people"], turns: { line: SEASON_STANDING_NEAR, to: "people-first" } },
});
/** 12-f: the ways a measuring hand may sign 8막's cases (createSeasonBot `sign`). */
// 18-b (RULES_MARK 36): the hands that choose differently from case to case. "name3" / "split" / "name1" sign by name in the
// first 3 / 2 / 1 of 8막's four cases to sign (SIGN_CASES) and with conditions in the rest; "low-wall" signs by name where
// 「이름만」 draws the wall 2 or less closer (getNameWall; the last case always draws 3, so 3:1 at most).
export const SIGN_POLICIES = Object.freeze(["name", "terms", "listens-name", "name3", "split", "name1", "low-wall"]);
const SIGN_CASES = Object.freeze(["case44", "case46", "case48", "case49"]);
const SIGN_FIRST = Object.freeze({ name3: 3, split: 2, name1: 1 });
export const SIGN_POLICY = (() => {
  const raw = process.env.SIGN_POLICY;
  if (!raw) return null;
  if (!SIGN_POLICIES.includes(raw)) throw new Error(`SIGN_POLICY must be one of ${SIGN_POLICIES.join(", ")} (got ${raw})`);
  return raw;
})();
/** The way a hand of `policy` signs the case open on `run` under `sign` (SIGN_POLICIES): "listens-name" signs by name only when the hand listens to the heartbeat. */
export function signWayOf(sign, policy, run = null) {
  if (sign === "listens-name") return policy?.listens ? "name" : "terms";
  if (Object.hasOwn(SIGN_FIRST, sign)) return SIGN_CASES.indexOf(run?.open?.caseId) < SIGN_FIRST[sign] ? "name" : "terms";
  if (sign === "low-wall") return getNameWall(run) <= 2 ? "name" : "terms";
  return sign;
}
export const POPULATION = ["random", "random", "procedure", "money", "balanced", "min-risk", "people-first", "spend-people"];

/** How far past the scouted band's near end a scouting hand lets the next step reach. */
const SCOUT_EDGE = 3;

/**
 * When a hand that looks (SCOUT, B1) takes its one look: the archetype's
 * `scout` and the pressure report's `scout at` rows. "always" is before the
 * first push, as every hand looked until 2026-11-05; "late" before the third
 * push (the first two bust ~0%, measured 2026-10-13); "danger" the moment the
 * next push can reach the band on the table (the 현재 위험 line's 「닿을 수
 * 있다」); "never" not at all. Until the look is taken the hand plays the
 * heartbeat. A look costs SCOUT_TRUST of 믿음, so a hand with less does not
 * look (`playWindow`'s `trust`). "narrow" looks as "always" does and takes
 * the second look (B1, 11-18: SCOUT_NARROW_TRUST more, the band 20 to 14) the
 * moment the next push can reach the band the first drew (`narrowDue`).
 */
export const SCOUT_TIMINGS = Object.freeze(["never", "always", "late", "danger", "narrow"]);
/**
 * N43 (11-18): timings played on request only (scout-narrow-report.mjs,
 * check-endings.mjs's ENDING_SCOUT_TIMINGS), never in the default runs.
 * "narrowFirst" looks and narrows before the first push on every board: the
 * hand that buys the closest read whatever the board says.
 */
export const SCOUT_EXTRA_TIMINGS = Object.freeze(["narrowFirst"]);
export function scoutDue(timing, win) {
  if (timing === "always" || timing === "narrow" || timing === "narrowFirst") return true;
  if (timing === "late") return win.pushes >= 2;
  if (timing === "danger") return win.gauge + win.schema.stepMax >= win.schema.wallMin;
  return false;
}
/**
 * Whether a hand that narrows takes its second look now, once it has looked:
 * `narrow` when the next push, `edge` past, reaches the band the first drew;
 * `narrowFirst` at once, before the first push.
 */
export function narrowDue(timing, win, edge = SCOUT_EDGE) {
  if (win.scouted !== true || win.narrowed === true) return false;
  if (timing === "narrowFirst") return true;
  return timing === "narrow" && win.gauge + win.schema.stepMax - edge >= getWindowBand(win).wallMin;
}

/**
 * B2's links are a rule of the table since RULES_MARK 3: every case whose
 * rules have `cascade` (from 프롤로그 04) counts them, as the game does.
 * CASCADE=0 in the environment plays the table without them (the case's rules
 * less `cascade`), for a line to compare with. LINK_VALUES=A|B|C picks the
 * design's value set (B when left out; A and C need cascade-values.mjs loaded
 * first with `node --import`). The numbers played are checked, not assumed.
 */
export const CASCADE_ON = process.env.CASCADE !== "0";
export const LINK_VALUES = (() => {
  const played = { LINK_BURN, LINK_SPAN_MIN, LINK_SPAN_MAX, LINK_WALL };
  const asked = process.env.LINK_VALUES || "B";
  if (CASCADE_ON && Object.entries(LINK_VALUE_SETS[asked] ?? {}).some(([name, value]) => played[name] !== value)) {
    throw new Error(`LINK_VALUES=${asked} needs the numbers rewritten as cascadeRisk.js loads: node --import ./scripts/sim/cascade-values.mjs ...`);
  }
  for (const [name, value] of [["LINK_CARRY_MAX", LINK_CARRY_MAX]]) {
    if (process.env[name] && Number(process.env[name]) !== value) throw new Error(`${name}=${process.env[name]} needs cascade-values.mjs loaded first: node --import ./scripts/sim/cascade-values.mjs ...`);
  }
  return `${asked} (${LINK_BURN}/${LINK_SPAN_MIN}~${LINK_SPAN_MAX}/${LINK_WALL}, carry ${LINK_CARRY_MAX})`;
})();
/**
 * The rules a case is played under here: the case's own, less the audit or
 * the links when the environment turns one off (AUDIT=0, CASCADE=0), and
 * less the links for a case player that does not carry them (`cascade` false).
 */
export function playedRules(rules, { cascade = true } = {}) {
  const off = [...(AUDIT_ON ? [] : ["audit"]), ...(CASCADE_ON && cascade ? [] : ["cascade"])];
  return withNextRules(off.some((rule) => rules.has(rule)) ? new Set([...rules].filter((rule) => !off.includes(rule))) : rules, NEXT_ON);
}
/**
 * G1~G7 (nextTableRules.js): the next rules are played unless RULES_NEXT=0,
 * which plays the old ones beside them for the tables (표-core.md).
 */
export const NEXT_ON = wantsNextRules();
/** How much less a hand that reads the card's link mark likes a card that makes one (B2 design 3-3). */
const LINK_AVOID = 40;
/**
 * The hand that reads the chips too (B2 decision 3 (1), `readsChips`): it
 * keeps clear of a card that makes a link unless that card's chips are more
 * than this over the best card in the hand that makes none -- the pot it
 * would give up by keeping clear is worth the board CASCADE costs. About what
 * one CASCADE board took off the heavy card at heat 50 on 2026-10-20, in
 * chips before the multiplier (check:pressure).
 */
// CHIP_MARGIN=<n> in the environment plays the hand on another margin (5, 10 and 15 measured on 2026-10-21).
export const CHIP_MARGIN = Number(process.env.CHIP_MARGIN) || 10;
/** A case's links off a log of settled windows, as `useChoiceCommit` logs them. */
const linkEntry = (nodeId, choice, verdict, effect) => ({
  nodeId,
  choiceId: choice.id,
  threshold: { state: verdict.outcome },
  riskRewardEffect: verdict.outcome === "cash" ? effect : {},
  environmentMode: verdict.nextMutations.map((mutation) => mutation.id).join("+") || "stable",
});
/** What a season's or a case's links did: made, came back, lapsed, the boards CASCADE dealt and those that bust. */
export const newLinkTally = () => ({ made: 0, landed: 0, landedIn: 0, carriedOut: 0, capped: 0, lapsed: 0, boards: 0, busts: 0, openingBoards: 0, cases: 0 });
/**
 * A closed case's links into the tally, and the table it hands on: carried to
 * the next case (at most LINK_CARRY_MAX), or lapsed on the season's last case.
 * `opening` is how many of the case's first two boards after REBOOT carried CASCADE.
 */
function closeCaseLinks(tally, run, log, runId, last) {
  const walked = walkLinks(log, runId, run.linksIn);
  const { links, capped } = carryLinks(walked);
  for (const key of ["made", "landed", "landedIn"]) tally[key] += walked[key];
  tally.capped += capped;
  tally.cases += 1;
  if (last) tally.lapsed += links.length;
  else tally.carriedOut += links.length;
  const opening = log.slice(0, 2).filter((entry) => String(entry.environmentMode).split("+").includes("cascade")).length;
  tally.openingBoards = Math.max(tally.openingBoards, opening);
  return last ? [] : links;
}

const resultNodeIds = new Set(Object.values(CASE_RESULT_NODES));
const resourceMeta = Object.fromEntries(RESOURCE_KEYS.map((key) => [key, { label: key }]));

/**
 * B3's audit is a rule of the table since RULES_MARK 3: every case whose rules
 * have `audit` (from 프롤로그 04) counts it, a case at a time, as the runtime
 * does. AUDIT=0 in the environment plays the table without it.
 */
export const AUDIT_ON = process.env.AUDIT !== "0";
/**
 * AUDIT_VALUES=A|B|C plays the audit week on one of the design's three value
 * sets (audit-values.mjs, which must be loaded first with `node --import`);
 * left out, the numbers weeklyRules.js ships (B). The set played is checked,
 * not assumed.
 */
export const AUDIT_VALUES = (() => {
  const played = { AUDIT_HEAT, AUDIT_LIMIT, AUDIT_RELIEF, AUDIT_SHARE };
  const asked = process.env.AUDIT_VALUES;
  if (asked && Object.entries(AUDIT_VALUE_SETS[asked] ?? {}).some(([name, value]) => played[name] !== value)) {
    throw new Error(`AUDIT_VALUES=${asked} needs the numbers rewritten as auditRisk.js loads: node --import ./scripts/sim/audit-values.mjs ...`);
  }
  const name = Object.entries(AUDIT_VALUE_SETS).find(([, set]) => Object.entries(set).every(([key, value]) => played[key] === value))?.[0] ?? "?";
  return `${name} (${AUDIT_HEAT}/${AUDIT_LIMIT}/-${AUDIT_RELIEF}/1:${AUDIT_SHARE})`;
})();

/**
 * WEEK_RULE=<catalogue id> plays every season (createSeasonBot, when the
 * caller names no week) and every case (createCaseBot) under that week's rule,
 * as a season begun in its week would be: a rule booked in no week yet is
 * measured this way (B4's idle money, the market shock). WEEK_VALUES plays it
 * on other numbers (week-values.mjs, loaded first with `node --import`); the
 * numbers played are checked, not assumed. Left out, no week, as before.
 */
export const WEEK_RULE = (() => {
  const asked = process.env.WEEK_RULE;
  if (!asked) return undefined;
  if (!weeklyRules.normalizeWeekRuleId(asked)) throw new Error(`WEEK_RULE=${asked}: one of ${Object.keys(weeklyRules.WEEK_RULE_CATALOGUE).join(", ")}`);
  return asked;
})();
export const WEEK_VALUES = (() => {
  const asked = parseWeekValues(process.env.WEEK_VALUES);
  for (const [name, value] of Object.entries(asked)) {
    if (weeklyRules[name] !== value) throw new Error(`WEEK_VALUES ${name}=${value} needs the numbers rewritten as weeklyRules.js loads: node --import ./scripts/sim/week-values.mjs ...`);
  }
  return Object.entries(asked).map(([name, value]) => `${name}=${value}`).join(", ") || "as shipped";
})();

/**
 * One season player and the seeded stream it draws from. `seed` starts the
 * stream and `reseed` sets it again (the report's paired seasons); `random`
 * and `pick` are the same stream, for the script's own draws (the tool hand
 * and the relic draft), so every draw keeps its place in it. `staged` plays
 * each case under the rules `tableUnlocks` deals it. `archetypes` is this
 * bot's own table of players, a copy of ARCHETYPES the script may add hands to.
 * `reduce` is the window reducer the player presses through: the engine's,
 * or one that also writes each window's replay trail (the server-check tests,
 * tests/unit/helpers/windowRecorder.mjs). It draws nothing either way.
 * `windowSeed` names each window's seed; the default is the bot's own
 * (`season:<season>:<window>`, what the balance reports were measured on).
 * The server-check tests pass the page's (`run_id:windowIndex:nodeId`,
 * GameRuntime's seedBase), so the seed check (S1) reads them as dealt.
 * `weekRule` stamps every season that is not a story one with that week's
 * rule (null: none), as `newGame` does; left out, no season is stamped. The
 * audit and the links are the table's rules since RULES_MARK 3 (playedRules:
 * the case's own, less AUDIT=0 / CASCADE=0), not a week's device, so a week's
 * run carries links as any season does. The server-check tests pass it to
 * play a week's run (verify-ranking-weekly.test.mjs).
 * `snap` plays every table as a hand that does its thinking on the briefing
 * and cashes the moment the table opens (one second on the clock); with
 * `reads` it reads each briefing to the end first and logs the page's seconds
 * and clock as the page does (`readSec`, `readClock`, 2026-11-03), without it
 * it opens the table at once and logs no page. The stream draws as before.
 * `spend` is what the player pays for at each draft (C9): "never" (the
 * default, and every report measured before it), "reroll" (the one reroll,
 * whenever the vault holds its price), "extra" (one more relic, likewise),
 * "always" (both, the reroll first), or "early" (both, but only while the
 * slots have room: the reroll with a slot free, one more with two). A spend
 * draws nothing; the second pick of a draft that bought one more draws as the
 * first does.
 * `storyPlayAll` is the comfort setting 「판 모두 직접 치기」 (G43): left off,
 * a story season plays by hand only each case's 결재 판 (`isSignScene`) and
 * its held last decision (holdConfirm.js `isClosingScene`), and
 * every other table is cashed at heat 70 as the page cashes it
 * (storyAutoCash.js `planAutoCash`); on (STORY_PLAY_ALL=1), every table is
 * played by the policy's hand as before G43. The auto table takes one draw
 * from the stream, as the hand's own heat would, so the cards are drawn as before.
 * `drop` (11-d 재측정, measuring only) is round-eleven.mjs `createNeedDrop`'s
 * factory: a full hand puts down the tool it has least needed instead of the
 * weakest by RELIC_DROP_ORDER. It draws nothing. Left null -- every check --
 * the fixed order, as before.
 * `sign` (12-f, measuring only) is how the hand signs an 8막 case (actTwists.js
 * SIGN_WAYS) before its first board: one of SIGN_POLICIES. It draws nothing.
 * Left null -- every check -- the bot never answers and the case reads as
 * conditions, as before. SIGN_POLICY=<one of them> sets it from outside.
 * `buyRecords` (14-b, RULES_MARK 28, measuring only): at the act card of
 * acts 2 to 8 the hand buys the latest record the act left shut whenever the
 * vault holds its price (recordBuy.js). It draws nothing. Left false -- every
 * check -- the hand never buys, as before. RECORD_BUY=act sets it from outside.
 */
/**
 * 17-a: a season the bot starts under NEAR WALL or CRISIS WEEK takes the rule's second edition (the wall 2 closer, the harm
 * door at 14), as a season started from 2026-W50 on does; WEEK_EDITION=1 plays the first (the wall 4 and 3, the door at 13).
 * 18-a: and a season under any rule of the week takes the third edition's stamp, as one started from 2026-W51 on does, so 8막's
 * signature is asked and counted in it (the bot signs as `sign` says; left alone, conditions). WEEK_EDITION=2 is a season begun
 * in 2026-W50 (a wall rule's second numbers, no signature; another rule's has no stamp); WEEK_EDITION=1 one begun before it.
 */
const weekStamp = (id) => {
  const edition = process.env.WEEK_EDITION === "1" ? null : weeklyRules.normalizeWeekEdition(process.env.WEEK_EDITION === "2" ? weeklyRules.WALL_WEEK_EDITION : weeklyRules.WEEK_SIGN_EDITION, id);
  return { weekRule: id, ...(edition ? { weekEdition: edition } : {}) };
};

export function createSeasonBot({ seed: start, staged, archetypes = { ...ARCHETYPES }, reduce = reduceWindow, windowSeed = ({ seasonIndex, windowIndex }) => `season:${seasonIndex}:${windowIndex}`, weekRule = WEEK_RULE, snap = false, reads = false, spend = "never", veteran = false, storyPlayAll = process.env.STORY_PLAY_ALL === "1", drop = null, sign = SIGN_POLICY, side = SIDE_KIT, buyRecords = process.env.RECORD_BUY === "act", lastEndingFor = null }) {
  const stamped = weekRule === undefined ? null : weeklyRules.normalizeWeekRuleId(weekRule);
  const seasonStamp = (story) => (!story && stamped ? weekStamp(stamped) : {});
  let seed = start;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pick = (list) => list[Math.floor(random() * list.length)];
  const reseed = (next) => {
    seed = next;
  };

  function makePolicy(archetype) {
    const base = archetypes[archetype];
    return {
      archetype,
      ...base,
      // Heat the table cashes at. A player who reads the heartbeat is modelled
      // separately, with the tell the stage shows.
      heat: pick([35, 42, 48, 52, 56, 60]),
      // `board` on the archetype fixes how it plays the table ("blind" or
      // "listens", check-endings.mjs's paired seasons; "heartbeat", which
      // listens and never buys SCOUT, and "sees", which sees the wall, for the
      // 판 읽기 ladder of report-reading-axis.mjs); the draw is still made, so
      // every draw after it keeps its place in the stream.
      listens: ((drawn) => (base.board ? base.board === "listens" || base.board === "heartbeat" : drawn))(random() < 0.4),
      // When a listening hand takes its look (`scoutDue`, B1); "always" is how every hand looked before B1's price, and the heartbeat hand never looks.
      scout: SCOUT_TIMINGS.includes(base.scout) || SCOUT_EXTRA_TIMINGS.includes(base.scout) ? base.scout : base.board === "heartbeat" ? "never" : "always",
      bpm: pick([95, 100, 105, 110]),
      reframe: pick([0, 0.15, 0.35, 0.6]),
      think: 2 + random() * 10,
      origin: pick(["courier", "lab", "public"]),
    };
  }

  /**
   * `hand` is the cards on the table and the board, for a hand that reads the
   * chips (`readsChips`); no other hand reads it.
   */
  function scoreCard(policy, choice, resources, hand = null) {
    const effect = choice.effect ?? {};
    let score;
    if (policy.minRisk) score = -getRiskPressure(applyEffect(resources, effect));
    else score = RESOURCE_KEYS.reduce((sum, key) => sum + (policy.values[key] ?? 0) * worth(key, effect[key] ?? 0), 0);
    // B2: a hand that reads the card's link mark (" · 연결") and keeps clear of
    // it -- unless it reads the chips as well and this card's are worth the board.
    if (policy.avoidsLinks && CASCADE_ON && getEffectBurn(effect) >= LINK_BURN && !(policy.readsChips && hand && worthItsLink(choice, hand))) score -= LINK_AVOID;
    return score + (random() - 0.5) * policy.noise * 4;
  }

  /** Whether a card that makes a link has chips more than CHIP_MARGIN over the best one in the hand that makes none. */
  function worthItsLink(choice, { cards, schema }) {
    const plain = cards.filter((card) => getEffectBurn(card.effect) < LINK_BURN).map((card) => getCardChips(card, schema));
    return getCardChips(choice, schema) - Math.max(0, ...plain) > CHIP_MARGIN;
  }

  function mergeEffects(...effects) {
    return effects.reduce((merged, effect = {}) => {
      for (const [key, value] of Object.entries(effect)) merged[key] = (merged[key] ?? 0) + value;
      return merged;
    }, {});
  }

  /**
   * `trust` is the 믿음 the hand holds as the table opens: a look costs
   * SCOUT_TRUST of it (B1), and the table does not sell one to a hand that
   * cannot pay. Left out, the hand is taken to afford it.
   */
  function playWindow(policy, run, windowSeed, rules, hand = null, trust = Infinity, narrowPrice = SCOUT_NARROW_TRUST, scoutPrice = SCOUT_TRUST) {
    // The run's own board, and for a story run the same board with its far wall.
    let win = createWindow({ schema: getTableSchema(run), seed: windowSeed });
    win = reduce(win, { type: "SELECT", id: "card" }, rules);
    if (snap) {
      random();
      return reduce(win, { type: "CASH" }, rules);
    }
    // Reading the card and the band before the first press. Creep starts after
    // the grace, so a slow hand is already paying heat.
    for (let second = 0; second < Math.floor(policy.think) && win.status === "live"; second += 1) {
      win = reduce(win, { type: "TICK", delta: 1 }, rules);
    }
    // `hand` is the tool hand measured at the end of check-endings.mjs, and null for
    // every season before it: a stance, charged or not, and a window now and
    // then left to run out its clock.
    if (hand) {
      win = reduce(win, { type: "SET_FOCUS_MODE", mode: hand.mode }, rules);
      for (let lock = 0; hand.locks && lock < 5 && win.status === "live" && win.focus < STANCE_CHARGE; lock += 1) win = reduce(win, { type: "FOCUS" }, rules);
      while (hand.walks && win.status === "live") win = reduce(win, { type: "TICK", delta: 1 }, rules);
    }
    const target = policy.heat + (random() - 0.5) * 10;
    // SCOUT (B1): the player who reads the heartbeat also takes the one look
    // the table sells -- when `policy.scout` says (`scoutDue`), and only with
    // the 믿음 to pay for it -- and pushes while the next step stays under the
    // band it drew -- past that, on the heartbeat, never past the band's far
    // end. Until the look it plays the heartbeat. No draw from the stream:
    // without the rule the season is the season before it.
    // G13 (RULES_MARK 7): the first look's price climbs within a case (`scoutPrice`, scoutTrustAt).
    const scouts = policy.listens && rules.has("scout") && policy.scout !== "never" && trust >= scoutPrice;
    for (let press = 0; press < 30 && win.status === "live"; press += 1) {
      if (scouts && !win.scouted && scoutDue(policy.scout, win)) win = scoutWindow(win, true, rules, reduce);
      if (scouts && trust >= scoutPrice + narrowPrice && narrowDue(policy.scout, win)) win = reduce(win, { type: "SCOUT" }, rules);
      if (win.status !== "live") break;
      const band = win.scouted ? getWindowBand(win) : null;
      const hears = getHeartbeatBpm(win.gauge, win.wall + win.tellOffset, win.schema.sedated) < policy.bpm;
      const keepGoing = policy.board === "sees"
        ? win.gauge + win.schema.stepMax < win.wall
        : band
        ? win.gauge + win.schema.stepMax - SCOUT_EDGE < band.wallMin || (hears && win.gauge + win.schema.stepMax < band.wallMax)
        : policy.listens
          ? hears
          : win.gauge < target;
      if (!keepGoing) break;
      win = reduce(win, { type: "PUSH" }, rules);
      win = reduce(win, { type: "TICK", delta: 0.7 }, rules);
    }
    if (win.status === "live") win = reduce(win, { type: "CASH" }, rules);
    return win;
  }

  /** G43: a story table cashed for the player (storyAutoCash.js), pressed through `reduce`; one draw, as `playWindow`'s heat. */
  function playAutoWindow(run, windowSeed, rules) {
    random();
    const dealt = createWindow({ schema: getTableSchema(run), seed: windowSeed });
    return planAutoCash(dealt, "card", { rules }).events.reduce((win, event) => reduce(win, event, rules), dealt);
  }

  /**
   * `story` is a season played in story mode from its first case to its last:
   * the run carries the mark, which is all the runtime's stamp does to it.
   *
   * `watch` is handed every settled window (the measurements at the end of
   * check-endings.mjs). It reads and draws nothing, so a season played with one is the season
   * played without. `board` is the run's board; `table` and `seed` are what the
   * window was dealt from (`getTableSchema`: case rule, act twist and the rest
   * laid over it), and `auto` says G43 cashed it for the player.
   *
   * `tools` is the tool table of the same measurements (`toolTable`), and null
   * for every season before them: it settles a window against a codex as the
   * runtime does, takes the draft its own way and may play the tool hand. Left
   * out, the draft is the five tools that need no unlock, one taken at random.
   * Either way a full hand swaps (`takeIntoSlots`); five tools from a pool of
   * five never fill past the slots, so the seasons before the tool table never do.
   */
  function playSeason(seasonIndex, archetype, story = false, watch = null, tools = null) {
    // G49 (RULES_MARK 15): a story season's pressure weighs 사람 피해 as before (riskLogic.js), as the play screen holds it.
    return withRiskHarmWeight(story ? RISK_HARM_WEIGHT : null, () => playSeasonAs(seasonIndex, archetype, story, watch, tools));
  }
  function playSeasonAs(seasonIndex, archetype, story, watch, tools) {
    const policy = makePolicy(archetype);
    // 11-d 재측정: `drop` (round-eleven.mjs createNeedDrop) puts down the least needed tool; null, the fixed order.
    const dropper = drop?.() ?? null;
    const caseResults = {};
    // Each closed case's decision log, as its case row carries it (the chain checker's tests).
    const caseLogs = {};
    const relicsAt = {};
    // Each closed case's `dynamics` as its case row carries it: the run summary,
    // the close's links and draft, and the case's opening snapshot (useChoiceCommit, S3).
    const caseDynamics = {};
    let discoveredClues = [];
    let run = normalizeStart(story, seasonIndex);
    let final = null;
    const casePeaks = [];
    let windows = 0;
    // G43: the tables played by hand (all of them but a story season's auto ones).
    let handWindows = 0;
    let skipped = 0;
    // AUDIT_ON only: the season's closes the audit took its part of, and what its closes moved.
    const audits = { caught: 0, lost: 0, secured: 0 };
    // G34: the prices the season paid its covers at.
    const covers = [];
    // 14-b (RECORD_BUY=act): the prices the season paid its act cards' records at.
    const bought = [];
    // B4, under WEEK_RULE=idle-erosion: what the closes took from the vault.
    let eroded = 0;
    const links = newLinkTally();
    // 13-b (side-play.mjs): the stories played between cases, when `side` is set.
    const sideTally = side ? newSideTally() : null;
    for (const caseId of CASE_SEQUENCE) {
      // The opening route, the legacy and the hand, as `runLifecycle.startCaseNow` opens the case.
      const opening = describeCaseOpening(caseId, { caseResults, operatorOrigin: policy.origin });
      const { openingLegacy } = opening;
      const outcomeId = caseResults[CASE_SEQUENCE[CASE_SEQUENCE.indexOf(caseId) - 1]]?.outcomeChoiceId;
      let resources = opening.resources;
      const openingNodes = new Set([CASE_START_NODES[caseId], ...Object.values(caseOpeningRoutes[caseId] ?? {})]);
      let triggers = makeEmptyScores(triggerLabels);
      let cognition = makeEmptyScores(cognitionLabels);
      let log = [];
      let nodeId = opening.nodeId;
      let caseReframes = 0;
      // What `runLifecycle.startCaseNow` and `useChoiceCommit` pass: the case's
      // rules, and on the window that closes it the next case's.
      const rules = playedRules(getTableRules(caseId, run, staged));
      const nextCaseRules = playedRules(getTableRules(CASE_SEQUENCE[CASE_SEQUENCE.indexOf(caseId) + 1], run, staged));
      run = openCaseRun(run, { rules, caseId, resources, route: opening.route });
      // The draft the case before closed on, answered at this case's first
      // table, after it opened -- where the page holds it (GauntletStage).
      dropper?.enterCase(caseId);
      if (run.relicOffer.length) run = takeDraft(run, tools, dropper);
      // 12-f: an 8막 case signed before its first board when a signing policy is set (signCase leaves every other case as it is).
      if (sign) run = signCase(run, signWayOf(sign, policy, run));
      // 14-b: the act card's slip, answered after the draft as the page holds it (ActCard.jsx before the briefing).
      if (buyRecords) {
        const offer = readRecordOffer({ opener: caseId, caseResults, discoveredClues, run, clueOf: (id) => getDiscoveryClue({ currentCase: id, challengeMatch: true, riskDelta: 2, logLength: 1 }) });
        const chosen = offer ? pickRecord(offer, offer.shut.at(-1).caseId) : null;
        if (chosen) {
          run = buyActRecord(run, chosen.buy);
          discoveredClues = [...discoveredClues, chosen.clue];
          bought.push(chosen.buy.cost);
        }
      }
      // The tools held as an act closes (C-7), noted once its closing draft is answered here (C9 answers it at this case's open):
      // a season's end has swapped its way to the strongest, its first acts not yet.
      const closedCaseId = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(caseId) - 1];
      if (RELICS_HELD_AT.includes(closedCaseId)) relicsAt[closedCaseId] = [...run.relics];
      // 9-c: a turning hand reads the act card's collapse line (TURNING_HANDS); no other hand has `turns`.
      if (policy.turns && !policy.turned && TURN_AT.includes(closedCaseId)) {
        const { harm } = getSeasonStanding({ caseResults });
        if (harm.perCase / harm.gate >= policy.turns.line - 1e-9) {
          const to = archetypes[policy.turns.to] ?? ARCHETYPES[policy.turns.to];
          Object.assign(policy, { values: to.values, noise: to.noise, turned: closedCaseId });
        }
      }
      let audit = 0;
      // B2, CASCADE_ON only: the case's links off its own log (cascadeRisk.js).
      let linkLog = [];
      const linkRun = `season:${seasonIndex}`;
      if (tools) tools.caseNumber = CASE_SEQUENCE.indexOf(caseId) + 1;
      for (let step = 0; step < 60 && nodeId && !resultNodeIds.has(nodeId); step += 1) {
        const node = nodes[nodeId];
        const riskPressure = getRiskPressure(resources);
        const stats = getGameplayStats(log, riskPressure);
        const reframeChoice = node.choices.find((choice) => choice.type === "reframe");
        const inheritedChallenge = createInheritedChallenge({ isOpeningNode: openingNodes.has(nodeId), openingLegacy });
        const sceneChallenge = createSceneChallenge({ reframeChoice, reframeCombo: stats.reframeCount, inheritedChallenge, node, riskPressure });
        const readers = createChoiceReaders({
          sceneChallenge,
          resources,
          log,
          riskPressure,
          discoveredClues,
          currentCase: caseId,
          currentChallengeStreak: stats.currentChallengeStreak,
          resourceMeta,
        });
        const memoryChoice = getContinuityMemoryChoice({ caseId, nodeId, caseResults });
        const standing = { clueCount: discoveredClues.length, trust: resources.trust, legitimacy: resources.legitimacy, casesOpened: getCasesOpened(caseId) };
        const fixed = [...node.choices.filter((choice) => choice.type !== "reframe"), ...(memoryChoice ? [memoryChoice] : [])]
          .filter((choice) => getAuthorityGate(choice, standing).unlocked)
          // A snap cashes at no heat, which the stage refuses for the sealed card: it leaves that one.
          .filter((choice) => !snap || choice.id !== getSealedCardId(node.choices, run.schema));
        // `wildOnly` is the hand measured at the end of check-endings.mjs: it stakes the
        // wild card on every scene that deals one, which the table allows (only
        // the route a reframe opens is once a case). It draws nothing here.
        const takeReframe = reframeChoice && (policy.wildOnly || (caseReframes === 0 && random() < policy.reframe));
        // What `useChoiceCommit.getOfferedDirections` hands the settlement: the directions on the table.
        const offered = [...new Set([...fixed, ...(reframeChoice ? [reframeChoice] : [])].map(getLogicDirection).filter((direction) => LOGIC_DIRECTIONS.includes(direction)))];
        const choice = policy.logicHand
          ? pickByType(policy, fixed, run.logic)
          : takeReframe
          ? reframeChoice
          : fixed.reduce((best, candidate) => {
            const score = scoreCard(policy, candidate, resources, { cards: fixed, schema: run.schema });
            return !best || score > best.score ? { choice: candidate, score } : best;
          }, null).choice;

        // G43: a story table other than the case's 결재 판 and its held last decision is cashed at heat 70, through the same reducer.
        const autoCash = isAutoCashTable({ run, caseId, node, playAll: storyPlayAll });
        // 11-c: the seed and the table the window is dealt from, handed to `watch` as dealt (report-near-miss.mjs no longer rebuilds them).
        const dealtSeed = windowSeed({ seasonIndex, windowIndex: run.windowIndex, nodeId });
        const window = autoCash ? playAutoWindow(run, dealtSeed, rules) : playWindow(policy, run, dealtSeed, rules, tools?.hand ? tools.dealHand() : null, resources.trust, isNextOn(rules) ? narrowTrustAt(countNarrows(log)) : SCOUT_NARROW_TRUST, isMarkSevenOn(rules) ? scoutPriceUnder(rules, countScouts(log), isScoutFree(log), countPaidScouts(log)) : SCOUT_TRUST);
        windows += 1;
        if (!autoCash) handWindows += 1;
        const responseTimeSec = Math.max(1, Math.round(window.elapsed));
        const reframe = choice.type === "reframe";
        const reframeOpenedRoute = reframe && window.status === "cashed";
        const reframeTarget = reframeOpenedRoute && caseReframes === 0 ? getReframeTarget(caseId, nodeId) : null;
        if (reframe) caseReframes += 1;
        const baseEffect = reframe ? REFRAME_EFFECT : choice.effect;
        const cognitiveEffect = reframe ? REFRAME_COGNITION : choice.cognition;
        const read = readers.getEffectiveChoiceRead(choice, baseEffect, cognitiveEffect);
        const branchContext = { resources, previousOutcomeChoiceId: outcomeId };
        const branchBypass = getBranchDetourBypass(choice, branchContext);
        const plannedNode = reframeTarget ?? branchBypass ?? choice.next;
        // A story run is skipped past nothing (useChoiceCommit), nor is 프롤로그 01 or 02 (N21).
        const skip = window.status === "bust" && !run.story && !keepsSceneOnBust(caseId) ? getBlackoutSkip(plannedNode, branchContext) : null;
        if (skip) skipped += 1;
        const nextNode = skip?.nodeId ?? plannedNode;
        const caseClosed = CASE_RESULT_NODES[caseId] === nextNode;
        const { verdict, nextRun } = (tools?.settle ?? resolveWindow)({ run, window, card: choice, offered, caseClosed, offerRelics: caseId !== "final", rules, nextRules: caseClosed ? nextCaseRules : rules, audit, cascade: isLinkDue(run, linkLog, linkRun, rules), shock: isShockDue(run, countCaseBoards(log), caseClosed), sign: !caseClosed && isSignScene(caseId, nextNode), narrows: countNarrows(log), scouts: countScouts(log), freeScout: isScoutFree(log) });
        dropper?.see(verdict, { run, window }); // 20-b: the board, for the tools' G4 conditions
        audit = verdict.audit?.count ?? 0;
        eroded += verdict.eroded ?? 0;
        if (verdict.audit?.caught) {
          audits.caught += 1;
          audits.lost += verdict.audit.lost;
        }
        if (verdict.audit) audits.secured += verdict.secured + verdict.audit.lost;
        const busted = verdict.outcome === "bust";
        if (run.schema.mutations.includes("cascade")) {
          links.boards += 1;
          if (busted) links.busts += 1;
        }
        watch?.({ verdict, card: choice, dealtWild: Boolean(reframeChoice), board: run.schema, table: getTableSchema(run), seed: dealtSeed, auto: autoCash });
        const gauntletEffect = applyGauntletEffect(baseEffect, {
          outcome: verdict.outcome,
          gauge: verdict.gauge,
          fracturedAxis: verdict.fracturedAxis,
          fractureRate: verdict.fractureRate,
          focusMultiplier: verdict.focus?.resourceMultiplier,
          scouted: verdict.scouted,
          narrowed: verdict.narrowed === true,
          ...(verdict.narrowTrust !== undefined ? { narrowTrust: verdict.narrowTrust } : {}),
          ...(verdict.scoutTrust !== undefined ? { scoutTrust: verdict.scoutTrust } : {}),
        });
        const clue = busted ? null : readers.getClueReveal(read.challengeMatch, read.riskDelta, responseTimeSec, reframeOpenedRoute, verdict.multiplier);
        // G44·G47 (RULES_MARK 13): as useChoiceCommit pays it (applySceneEffect).
        const { effect: finalEffect, resources: resourcesAfter } = applySceneEffect(resources, mergeEffects(gauntletEffect, clue ? { legitimacy: 2, fatigue: -1 } : {}, busted ? getBustEffect(verdict) : {}), busted ? 0 : verdict.multiplier, undefined, run.story === true, run);
        if (clue) discoveredClues = [...discoveredClues, clue];
        // 12-f: what the window did to 사람 피해, for a measurement that asks (report-near-miss.mjs); nothing else reads it.
        tools?.harm?.(caseId, (Number(resourcesAfter.humanCost) || 0) - (Number(resources.humanCost) || 0));
        triggers = { ...triggers };
        for (const trigger of node.triggers ?? []) triggers[trigger] = (triggers[trigger] ?? 0) + (reframe ? 10 : 6);
        cognition = { ...cognition };
        for (const [key, value] of Object.entries(cognitiveEffect ?? {})) cognition[key] = (cognition[key] ?? 0) + value;
        log = [...log, {
          nodeId,
          caseId,
          choiceId: choice.id,
          choice: choice.label,
          reframe,
          reframeOpenedRoute,
          reframeBranchId: reframeTarget,
          effect: finalEffect,
          cognition: cognitiveEffect ?? {},
          clue,
          responseTimeSec,
          ...(snap && reads ? { readSec: getReadingSeconds(node), readClock: getReadingSeconds(node) } : {}),
          resourcesBefore: resources,
          resourcesAfter,
          challenge: { matched: read.challengeMatch, riskDelta: read.riskDelta },
          ...(run.story ? { assistStory: true } : {}),
          // The draft taken before this window, as useChoiceCommit writes it (C9).
          ...(run.relicDraft ? { relicDraft: run.relicDraft } : {}),
          // 14-b: the record bought at the act card before this window, as useChoiceCommit writes it.
          ...(run.recordBuy ? { recordBuy: run.recordBuy } : {}),
          threshold: {
            busted,
            potMultiplier: verdict.multiplier,
            pot: verdict.pot,
            lostPot: verdict.lostPot,
            pushes: verdict.pushes,
            // G2: the second looks the case has bought (`countNarrows`), as useChoiceCommit logs them.
            ...(verdict.narrowed ? { narrowed: true } : {}),
            // G13: the first looks the case has bought (`countScouts`), as useChoiceCommit logs them.
            ...(verdict.scouted ? { scouted: true } : {}),
            // 10-b (RULES_MARK 19): its price, as useChoiceCommit logs it, so a free look (0) is read back as spent (`countFreeScouts`).
            ...(verdict.scoutTrust !== undefined ? { scoutTrust: verdict.scoutTrust } : {}),
            // G5 1막 떠넘겨진 손실, as useChoiceCommit logs it: the replay prices the BUST off it (getBustEffect).
            ...(verdict.passedDown ? { passedDown: true } : {}),
            focus: verdict.focus,
            logic: verdict.logic,
            // C-12's read, as useChoiceCommit logs it: the burst score's 판 읽기 axis sums it (C-1(1)).
            read: readWindowAgainstSeer(window, verdict.chips),
          },
        }];
        resources = resourcesAfter;
        if (CASCADE_ON) linkLog = [...linkLog, linkEntry(nodeId, choice, verdict, gauntletEffect)];
        // What the closing commit writes (cascadeRisk.js `carryLinksOut`): the links this case hands on.
        run = caseClosed && rules.has("cascade") && !run.story ? { ...nextRun, linksOut: closeCaseLinks(links, run, linkLog, linkRun, caseId === "final") } : nextRun;
        if (caseClosed) {
          const summary = {
            ...createCaseSummary(triggers, cognition, log, { resources }),
            gauntlet: createRunSummary(run),
            outcomeChoiceId: choice.id,
            outcomeNodeId: nodeId,
          };
          caseResults[caseId] = summary;
          caseLogs[caseId] = log;
          caseDynamics[caseId] = { ...createRunSummary(run), ...createCaseClose(run), responseTimeSec };
          // G34 보상금, as the result page offers it after the close's row is written, before the next case opens (settlementPay.js).
          const pay = policy.pays ? readPayOffer({ caseId, caseResults, vault: run.vault, story: run.story === true, rules }) : null;
          if (pay && pay.harm >= policy.pays.harm && run.vault >= pay.cost * policy.pays.reserve) {
            caseResults[caseId] = coverCase(summary, pay);
            run = payCaseHarm(run, pay);
            covers.push(pay.cost);
          }
          casePeaks.push(summary.peakRiskPressure);
          if (caseId === "final") final = { resources, log };
          // 13-b: the story after this case, on its own stream, and its net into the vault once (sideRun.js, carrySideCase).
          for (const story of side && !run.story ? side.after.get(caseId) ?? [] : []) {
            const held = seed;
            seed = sideSeed(seasonIndex, story.entry.id);
            const closed = playSideStory(side, story, { seasonIndex, vault: run.vault, closing: resources, hand: { policy, scoreCard, playWindow, playedRules }, tally: sideTally });
            seed = held;
            const carry = side.sideCarryOf(closed, caseId);
            if (!carry) continue;
            const carried = side.carrySideCase(run, carry);
            if (carried === run) sideTally.refused += 1;
            else {
              run = carried;
              sideTally.carries.push(carried.side);
            }
          }
        }
        nodeId = nextNode;
      }
    }
    // `score`: what the ranking would publish for the season, the mean of its
    // cases' burst scores (getSeasonScore), where it used to take the finale's.
    const strain = getSeasonStrain(caseResults);
    const ending = getEndingVariant({ resources: final.resources, discoveredClues, log: final.log, ...strain });
    return { ending, policy, strain, discoveredClues, clues: discoveredClues.length, windows, handWindows, skipped, casePeaks, final, caseResults, caseLogs, caseDynamics, logic: getSeasonLogic(caseResults), score: getSeasonScore(caseResults), relics: run.relics, relicsAt, audits, links, eroded, covers, side: sideTally, bought };
  }

  /**
   * A hand that plays for the logic streak, for the measurement at the end of
   * check-endings.mjs: it holds one direction (사람 or 자리, C-3), and `switch`
   * leaves it for the other only when the pressure rose going into the window
   * (the streak's own rule, gauntlet/logicStreak.js). When its direction is
   * not on the table it takes what is.
   */
  /** A draft answered: what `spend` pays for, then a pick (two when one more was bought). */
  function takeDraft(start, tools, dropper = null) {
    let run = start;
    const { reroll, extra } = spendsAt(spend, run);
    if (reroll) run = rerollRelicOffer(run);
    if (extra) run = buyExtraRelic(run);
    run = takeIntoSlots(run, tools ? tools.draft(run) : pick(run.relicOffer), tools ?? dropper);
    if (run.relicOffer.length) run = takeIntoSlots(run, tools ? tools.draft(run) : pick(run.relicOffer), tools ?? dropper);
    return run;
  }

  function pickByType(policy, cards, logic) {
    const held = logic.type ?? policy.holds;
    const leave = policy.logicHand === "switch" && logic.rose;
    const wanted = cards.filter((candidate) => (getLogicDirection(candidate) === held) !== leave);
    return pick(wanted.length ? wanted : cards);
  }

  // `veteran`: every season begun with NEW GAME+ (every rule from its first case; G36 places its act twists by its seed).
  // `lastEndingFor(seasonIndex)`: the ending the season before reached (15-d, RULES_MARK 34 places one or two groups of the twists by it).
  function normalizeStart(story = false, seasonIndex = 0) {
    const lastEnding = veteran && !story && lastEndingFor ? lastEndingFor(seasonIndex) : null;
    return { ...RUN_INITIAL_STATE, story, ...(veteran && !story ? { veteran: true, twistSeed: `ng:${seasonIndex}`, ...(lastEnding ? { lastEnding } : {}) } : {}), ...seasonStamp(story) };
  }

  return { random, pick, reseed, archetypes, makePolicy, scoreCard, playWindow, playSeason, pickByType };
}

// ---------------------------------------------------------------------------
// The case players (report-gauntlet-loop.mjs).
// ---------------------------------------------------------------------------

const narrowTrustAtPrice = (count) => narrowTrustAt(count);

export function handUnit(seed) {
  let value = 2166136261;
  for (const character of seed) value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  value = (Math.imul(value >>> 0, 1664525) + 1013904223) >>> 0;
  value ^= value >>> 15;
  return (Math.imul(value, 2246822519) >>> 0) / 4294967296;
}

/**
 * What the measurements at the end of report-gauntlet-loop.mjs count, a window
 * at a time (`playCase` returns one, `measure` adds them up). Nothing here is
 * asserted on or printed by that script's other rows. `moves` is what each window did to the logic
 * streak (`advanceLogic`'s move); `bustAt` files each bust under the push it
 * happened on, or under the clock ("creep", "timeout"), and `pushed` is how
 * many pushes each window made; the `lock` numbers are the cashes that held a
 * charge, how many of them LOCK added nothing to, and the pots told apart.
 */
export const newSeen = () => ({ windows: 0, streakSum: 0, moves: {}, bustAt: {}, pushed: {}, lockCashed: 0, lockUnpaid: 0, pot: 0, logicPot: 0, focusPot: 0, scouts: 0, narrows: 0, pushedBoards: 0, scoutedPushed: 0, narrowTrust: 0, caught: 0, exposedCashes: 0, signBoards: 0, signBusts: 0, signPot: 0, breaths: 0, linksMade: 0, linksLanded: 0, linksLandedIn: 0, linksCarried: 0, linksLapsed: 0, cascadeBoards: 0, cascadeBusts: 0, audits: 0, auditLost: 0, auditSecured: 0, overclockDealt: 0, ...newChainSeen() });
/**
 * The bust chain (improvement notes C-14, 2026-10-22): boards played right
 * after a bust in the same case, against the rest. `afterBust*` is every such
 * board, `afterShock*` those of them dealt BLACKOUT and AFTERSHOCK together,
 * `afterCascade*` the CASCADE boards among them, and `cascadeFresh*` the
 * CASCADE boards that followed no bust. `fresh*` is every board that followed
 * no bust (a case's first board included).
 */
const newChainSeen = () => ({ afterBustBoards: 0, afterBustBusts: 0, afterShockBoards: 0, afterShockBusts: 0, afterCascadeBoards: 0, afterCascadeBusts: 0, cascadeFreshBoards: 0, cascadeFreshBusts: 0, freshBoards: 0, freshBusts: 0 });
function see(seen, verdict) {
  const count = (map, key) => {
    map[key] = (map[key] ?? 0) + 1;
  };
  seen.windows += 1;
  seen.streakSum += verdict.logic.streak;
  count(seen.moves, verdict.logic.move);
  count(seen.pushed, verdict.pushes);
  // B1: the windows that spent their look (each paid SCOUT_TRUST of 믿음, which a case player does not hold).
  if (verdict.scouted) seen.scouts += 1;
  if (verdict.narrowed) seen.narrows += 1;
  // G1~G7 (the next rules): the second look's 믿음, the boards that pushed, 눈에 띔, 결재 판 and 숨 고르기.
  if (verdict.narrowed) seen.narrowTrust += verdict.narrowTrust ?? SCOUT_NARROW_TRUST;
  if (verdict.pushes > 0) seen.pushedBoards += 1;
  // 14-a (RULES_MARK 27): the pushed boards it had looked at, where a second look could be bought (a case sells SCOUT_CASE_CAP first looks).
  if (verdict.pushes > 0 && verdict.scouted) seen.scoutedPushed += 1;
  if (verdict.exposure && verdict.outcome === "cash") seen.exposedCashes += 1;
  if (verdict.exposure?.caught) seen.caught += 1;
  if (verdict.sign) {
    seen.signBoards += 1;
    if (verdict.outcome === "bust") seen.signBusts += 1;
    else seen.signPot += verdict.pot;
  }
  if (verdict.breathed) seen.breaths += 1;
  // G42: the boards whose cash dealt the next one OVERCLOCK.
  if (verdict.nextMutations?.some((mutation) => mutation.id === "overclock")) seen.overclockDealt += 1;
  // AUDIT_ON only: the closes the audit took its part of, that part, and what those closes moved before it.
  if (verdict.audit?.caught) {
    seen.audits += 1;
    seen.auditLost += verdict.audit.lost;
  }
  if (verdict.audit) seen.auditSecured += verdict.secured + verdict.audit.lost;
  if (verdict.outcome === "bust") count(seen.bustAt, verdict.cause === "push" ? verdict.pushes : verdict.cause);
  else {
    seen.pot += verdict.pot;
    seen.logicPot += verdict.logic.pot;
    seen.focusPot += verdict.focus.pot;
    if (verdict.focus.charge > 0) {
      seen.lockCashed += 1;
      if (verdict.focus.pot === 0) seen.lockUnpaid += 1;
    }
  }
}

/**
 * The simulated card leaning the way a typed hand picked (C-3: the streak is
 * held on the direction, `getLogicDirection`, read off the card's effect).
 * Four of capital moved to trust or back: what the card pays (its gains) and
 * what it burns are the same either way, so a typed hand differs from the
 * untyped one only by the streak. The untyped card leans neither way.
 */
const DIRECTION_SHIFT = Object.freeze({ people: -4, position: 4 });
export function directCard(card, direction) {
  const shift = DIRECTION_SHIFT[direction] ?? 0;
  const effect = card.effect ?? {};
  return shift ? { ...card, effect: { ...effect, capital: (effect.capital ?? 0) + shift, trust: (effect.trust ?? 0) - shift } } : card;
}

export const HAND = [
  { id: "people", label: "people", cognition: { persistence: 1 }, effect: { trust: 10, humanCost: -4, time: -6, capital: -3, fatigue: 5 } },
  { id: "record", label: "record", cognition: { inference: 1 }, effect: { legitimacy: 10, time: -5, trust: -3, humanCost: 3, fatigue: 3 } },
  { id: "fast", label: "fast", cognition: { risk: 1 }, effect: { capital: 8, time: 5, legitimacy: -12, trust: -3, humanCost: 3 } },
];
/** How often the hand leaves the direction it is holding for the next card along. */
const HAND_WANDER = 0.2;
/** How often it charges a stance before it pushes. */
const HAND_LOCKS = 0.5;
// Most hands lean on one or two stances; EXPOSE, which clears seals for good
// once mastered, is the one they reach for least.
const STANCES = ["strike", "steady", "strike", "steady", "expose"];

/**
 * SCOUT as a hand plays it (B1): the look, before the first push. `scout` is
 * the decide function's own mark (`decide.scout`): `true` presses SCOUT as the
 * table does, and `{ seconds }` is a sweep's candidate price, paid on the clock
 * the same way (the band's reach is the decide function's to read, through
 * `getWindowBand`). A function is a timed look (`scoutDue`'s shape, `(win) =>
 * boolean`): `playCase` asks it before each push and presses SCOUT the first
 * time it says so, so here, before the first push, it is not yet a look. A
 * case without the rule looks at nothing.
 */
function scoutWindow(win, scout, rules = ALL_RULES, reduce = reduceWindow) {
  if (!scout || typeof scout === "function" || win.status !== "live") return win;
  if (scout === true || !Number.isFinite(scout.seconds)) return reduce(win, { type: "SCOUT" }, rules);
  if (!rules.has("scout") || win.scouted) return win;
  let spent = { ...win, scouted: true };
  for (let left = scout.seconds; left > 0 && spent.status === "live"; left -= 1) spent = reduce(spent, { type: "TICK", delta: Math.min(1, left) }, rules);
  return spent;
}

/**
 * The two case players, for a case `windowsPerCase` windows long. `card` is
 * the one simulated card `playCase` stakes, and `sceneFor(caseIndex,
 * windowIndex)` the scene whose types a typed hand picks from. `reduce` is
 * the window reducer, as for `createSeasonBot` (and `scoutWindow` takes it too).
 */
export function createCaseBot({ windowsPerCase: WINDOWS_PER_CASE, card, sceneFor, links = true, carry = 0, reduce = reduceWindow }) {
  // B2 decision 6 (2), on a bot made with `carry` (a season's length in
  // cases): a case hands its links to the next case index of the same
  // season, and the season's last lets them lapse.
  let carried = { caseIndex: -1, links: [] };
  /**
   * `pickType` gives the simulated card a direction for the window
   * (`directCard`; the hands are `LOGIC_HANDS`
   * in report-gauntlet-loop.mjs), which puts the logic streak in play; `logic` is the streak the case
   * opens with, carried from the case before as a run carries it. `lock` charges
   * a stance to the full before the first push, a press at a time: the press
   * itself is what costs the clock (`lock.idle`: the same clock, and no press).
   *
   * `story` plays the case as a story run: the run carries the mark, so its
   * windows are dealt from the far wall (`getTableSchema`), and a bust skips no
   * scene (useChoiceCommit). It is `true`, or the run the case opens from -- a
   * season far along, say. The rules a story run plays under are the caller's to
   * pass, as everywhere here. `resources`, with `caseId`, is what the case opens
   * on (`open.resources`): G31's tilt (storyTilt.js) reads it.
   */
  function playCase(caseIndex, decide, { pickType = null, logic = undefined, caseId = null, sign = null, openAt = 0, twistSeed = null, resources = null } = {}, relics = [], lock = null, caseRules = ALL_RULES, story = false) {
    const rules = playedRules(caseRules, { cascade: Boolean(links) });
    const linksOut = carry && carried.caseIndex === caseIndex - 1 && caseIndex % carry !== 0 ? carried.links : [];
    // G5's act twists (actTwists.js): caseId plays every board as that case's, sign signs it first (8막).
    // `openAt`: the season's window the case opens on (G16 draws 8막's name wall off it). `twistSeed`: a NEW GAME+ season's (G36).
    let run = openCaseRun(story ? { relics, ...(story === true ? {} : story), story: true } : { relics, ...(logic ? { logic } : {}), linksOut, ...(WEEK_RULE ? weekStamp(WEEK_RULE) : {}), ...(openAt ? { windowIndex: openAt } : {}), ...(twistSeed ? { veteran: true, twistSeed } : {}) }, { rules, ...(caseId ? { caseId } : {}), ...(resources ? { resources } : {}) });
    if (sign) run = signCase(run, sign);
    let audit = 0;
    // G2: the second looks this case has bought, and the 믿음 the hand may spend on looks in it (`decide.trustBudget`).
    let narrows = 0;
    // G13: the first looks it has bought (RULES_MARK 7 prices them, `scoutTrustAt`).
    let scoutsBought = 0;
    let trustSpent = 0;
    const lookPrice = () => narrowTrustAtPrice(narrows);
    const paid = { cashed: 0, bonus: 0, capped: 0 };
    let busts = 0;
    let midCaseBusts = 0;
    let mutatedAfterBust = 0;
    let nextTableRules = 0;
    let played = 0;
    const seen = newSeen();
    // B2, CASCADE_ON only and on a bot made with `links`: the case's links off its own log.
    const linkLog = [];
    const linkRun = `case:${caseIndex}`;
    const opened = run;
    // Whether the window played before this one, in this case, bust (the bust chain, `newChainSeen`).
    let afterBust = false;
    for (let windowIndex = 0; windowIndex < WINDOWS_PER_CASE; windowIndex += 1) {
      played += 1;
      // The run's own board for every run but a story one, whose wall stands far.
      const seed = `sim:${caseIndex}:${windowIndex}`;
      const offers = pickType ? sceneFor(caseIndex, windowIndex) : null;
      const staked = pickType ? directCard(card, pickType(offers, run.logic, seed)) : card;
      let win = createWindow({ schema: getTableSchema(run), seed });
      win = reduce(win, { type: "SELECT", id: card.id }, rules);
      // G7: a hand that takes 숨 고르기 does so first, on the board after a bust.
      if (decide.breathe) win = reduce(win, { type: "BREATHE" }, rules);
      if (lock) {
        win = reduce(win, { type: "SET_FOCUS_MODE", mode: lock.mode }, rules);
        let charge = win;
        for (let press = 0; press < 8 && win.status === "live" && charge.focus < FOCUS_MAX; press += 1) {
          const pressed = reduce(charge, { type: "FOCUS" }, rules);
          // `idle` is the hand a LOCK is compared with like for like: it lets
          // the same clock run and does not press (a tick carries a second at most).
          if (lock.idle && pressed !== charge) for (const delta of [1, LOCK_PRESS_SECONDS - 1]) win = reduce(win, { type: "TICK", delta }, rules);
          charge = pressed;
          if (!lock.idle) win = pressed;
        }
      }
      // G13: a hand with a first-look budget (`decide.scoutBudget`, 믿음 a case) looks only while the case's next price fits in it.
      // 14-a (RULES_MARK 27): and only while the case has a look left (SCOUT_CASE_CAP, at 믿음 1 each).
      const scoutFits = () => (isMarkTwentySevenOn(rules)
        ? scoutsBought < SCOUT_CASE_CAP && (!Number.isFinite(decide.scoutBudget) || trustSpent + 1 <= decide.scoutBudget)
        : !Number.isFinite(decide.scoutBudget) || trustSpent + (isMarkSevenOn(rules) ? scoutTrustAt(scoutsBought) : SCOUT_TRUST) <= decide.scoutBudget);
      if (scoutFits()) win = scoutWindow(win, decide.scout, rules, reduce);
      for (let press = 0; press < 30 && win.status === "live"; press += 1) {
        // A timed look (B1, `scoutDue`): the first push before which the hand's own timing says so.
        if (typeof decide.scout === "function" && !win.scouted && decide.scout(win) && scoutFits()) win = scoutWindow(win, true, rules, reduce);
        // The second look (B1, 11-18): `decide.narrow(win)` says when, once the first is taken.
        if (typeof decide.narrow === "function" && win.scouted && !win.narrowed && win.status === "live" && decide.narrow(win, { narrows, windowIndex, last: windowIndex === WINDOWS_PER_CASE - 1 })) {
          // G2: a hand with a budget narrows only while the case's next price fits in it.
          const price = isNextOn(rules) ? lookPrice() : SCOUT_NARROW_TRUST;
          if (!Number.isFinite(decide.trustBudget) || trustSpent + price <= decide.trustBudget) win = reduce(win, { type: "SCOUT" }, rules);
        }
        if (win.status !== "live") break;
        // `audit` is the case's audit so far, for a hand that reads it (AUDIT_ON).
        if (!decide(win, run, audit)) break;
        win = reduce(win, { type: "PUSH" }, rules);
        win = reduce(win, { type: "TICK", delta: 0.6 }, rules);
      }
      if (lock?.cashAs && win.status === "live") win = reduce(win, { type: "SET_FOCUS_MODE", mode: lock.cashAs }, rules);
      if (win.status === "live") win = reduce(win, { type: "CASH" }, rules);
      const caseClosed = windowIndex === WINDOWS_PER_CASE - 1;
      // G6: the board this one deals is the case's last (a bust skips one more, as below).
      const nextIndex = windowIndex + 1 + (win.status === "bust" && !story && windowIndex < WINDOWS_PER_CASE - 2 ? 1 : 0);
      const { verdict, nextRun } = resolveWindow({ run, window: win, card: staked, offered: offers ? [...new Set(offers.map((offer) => offer.type).filter((direction) => LOGIC_DIRECTIONS.includes(direction)))] : undefined, caseClosed, rules, audit, cascade: links && isLinkDue(run, linkLog, linkRun, rules), shock: isShockDue(run, played - 1, caseClosed), sign: nextIndex === WINDOWS_PER_CASE - 1, narrows, scouts: scoutsBought });
      audit = verdict.audit?.count ?? 0;
      if (verdict.scouted) {
        trustSpent += verdict.scoutTrust ?? SCOUT_TRUST;
        scoutsBought += 1;
      }
      if (verdict.narrowed) {
        trustSpent += verdict.narrowTrust ?? SCOUT_NARROW_TRUST;
        narrows += 1;
      }
      see(seen, verdict);
      if (run.schema.mutations.includes("cascade")) {
        seen.cascadeBoards += 1;
        if (verdict.outcome === "bust") seen.cascadeBusts += 1;
      }
      {
        const bust = verdict.outcome === "bust" ? 1 : 0;
        const dealt = run.schema.mutations;
        const cascade = dealt.includes("cascade");
        if (afterBust) {
          seen.afterBustBoards += 1;
          seen.afterBustBusts += bust;
          if (dealt.includes("blackout") && dealt.includes("aftershock")) {
            seen.afterShockBoards += 1;
            seen.afterShockBusts += bust;
          }
          if (cascade) {
            seen.afterCascadeBoards += 1;
            seen.afterCascadeBusts += bust;
          }
        } else {
          seen.freshBoards += 1;
          seen.freshBusts += bust;
          if (cascade) {
            seen.cascadeFreshBoards += 1;
            seen.cascadeFreshBusts += bust;
          }
        }
        afterBust = bust === 1;
      }
      if (links && CASCADE_ON) linkLog.push(linkEntry(`n${windowIndex}`, staked, verdict, staked.effect));
      if (verdict.outcome === "cash") {
        // What the streak paid this pot, before LOCK and under the cap.
        paid.cashed += 1;
        paid.bonus += verdict.logic.bonus;
        if (verdict.logic.bonus >= HAND_CAP) paid.capped += 1;
      }
      if (verdict.outcome === "bust") {
        busts += 1;
        if (!caseClosed) midCaseBusts += 1;
        // Broken is the blackout the bust files on the next board. A bare hand
        // also has to find it face down, and already hot where the case has
        // AFTERSHOCK (from 사건 04 since N18; 프롤로그 02 to 사건 03 deal BLACKOUT
        // alone); a mastered lock may turn the board back over
        // (`applyStanceMastery`), which is the lock working.
        const hot = !rules.has("aftershock") || nextRun.schema.startGauge > 0;
        const broken = nextRun.schema.mutations.includes("blackout") && (lock ? true : nextRun.schema.faceDown && hot);
        if (!caseClosed && broken) mutatedAfterBust += 1;
        // The blackout skip: the room plays the next scene without the player. It
        // never skips onto the result, so the case's last window is always played.
        // A story run is skipped past nothing.
        if (!story && windowIndex < WINDOWS_PER_CASE - 2) windowIndex += 1;
      }
      // A board that carries one of the seven next-table rules, whatever dealt it.
      if (nextRun.schema.mutations.some((id) => STORY_OFF_RULES.includes(MUTATION_RULES[id]))) nextTableRules += 1;
      run = nextRun;
    }
    if (links && CASCADE_ON) {
      const walked = walkLinks(linkLog, linkRun, opened.linksIn);
      const handed = carryLinks(walked);
      const last = !carry || (caseIndex + 1) % carry === 0;
      seen.linksMade += walked.made;
      seen.linksLanded += walked.landed;
      seen.linksLandedIn += walked.landedIn;
      seen.linksCarried += last ? 0 : handed.links.length;
      seen.linksLapsed += handed.capped + (last ? handed.links.length : 0);
      carried = { caseIndex, links: last ? [] : handed.links };
    }
    return { vault: run.vault, busts, midCaseBusts, mutatedAfterBust, nextTableRules, played, ...paid, logic: run.logic, seen, trustSpent };
  }

  function playHandCase(caseIndex, decide, relics, { stanceMastery, logic, refined } = {}, handRules = ALL_RULES) {
    const rules = withNextRules(handRules, NEXT_ON);
    let run = openCaseRun({ relics, stanceMastery, ...(logic ? { logic } : {}), ...(refined ? { refined } : {}) }, { rules });
    let played = 0;
    for (let windowIndex = 0; windowIndex < WINDOWS_PER_CASE; windowIndex += 1) {
      played += 1;
      const seed = `hand:${caseIndex}:${windowIndex}`;
      let win = createWindow({ schema: run.schema, seed });
      // The richest card is the one a COLD FEET board seals, and the one a hand
      // wants most; otherwise the hand holds its direction, and now and then leaves it.
      const sealedId = getSealedCardId(HAND, run.schema);
      const held = HAND.findIndex((candidate) => getLogicDirection(candidate) === run.logic.type);
      const wanted = HAND[(Math.max(0, held) + (handUnit(`${seed}:card`) < HAND_WANDER ? 1 : 0)) % HAND.length];
      const card = HAND.find((candidate) => candidate.id === sealedId) ?? wanted;
      win = reduce(win, { type: "SET_FOCUS_MODE", mode: STANCES[caseIndex % STANCES.length] }, rules);
      win = reduce(win, { type: "SELECT", id: card.id }, rules);
      // Four or five presses charge a stance; three, when a press was graded, used
      // to. A charged stance fills the hand's cap by itself, so a hand that locked
      // every window would be paid nothing by its streak and the two relics that
      // bend the streak could not move a number: it locks one window in two.
      const locks = handUnit(`${seed}:lock`) < HAND_LOCKS;
      for (let lock = 0; locks && lock < 5 && win.status === "live" && win.focus < STANCE_CHARGE; lock += 1) {
        win = reduce(win, { type: "FOCUS" }, rules);
      }
      const mood = handUnit(`${seed}:mood`);
      if (mood < 0.04) {
        // Walked away from the table: the clock runs out.
        while (win.status === "live") win = reduce(win, { type: "TICK", delta: 1 }, rules);
      }
      const sealed = card.id === sealedId;
      // One window in eight is cashed cold, as early as the table allows: COLD
      // FEET seals the next hand's richest card, and a sealed card has to be
      // pushed to the seal before it cashes (what LOCKPICK and GLASS LENS bent
      // before C-7).
      const cold = mood >= 0.04 && mood < 0.165;
      for (let press = 0; press < 30 && win.status === "live"; press += 1) {
        const mustOpen = sealed && win.gauge < win.schema.sealBreak;
        if (!mustOpen && (cold || !decide(win, run))) break;
        win = reduce(win, { type: "PUSH" }, rules);
        win = reduce(win, { type: "TICK", delta: 0.6 }, rules);
      }
      if (win.status === "live") win = reduce(win, { type: "CASH" }, rules);
      const caseClosed = windowIndex === WINDOWS_PER_CASE - 1;
      const { verdict, nextRun } = resolveWindow({ run, window: win, card, caseClosed, rules });
      if (verdict.outcome === "bust" && windowIndex < WINDOWS_PER_CASE - 2) windowIndex += 1;
      run = nextRun;
    }
    return { vault: run.vault, played, stanceMastery: run.stanceMastery, logic: run.logic };
  }

  return { playCase, playHandCase };
}
