/**
 * 「이번 사건만」 (N26, 다음 개선점 2차 2026-11-16, Q3 (1)): four cases in
 * 사건 08-17 play under one of the week's rules for that case alone.
 *
 * 사건 08 to 17 are the longest stretch with nothing new on the table: the
 * ladder (tableUnlocks.js) turns its last rule on in 사건 03, and the next
 * thing that changes a board is 사건 12's 「고점 판」. Four of the ten get a
 * rule the weekly catalogue already has (weeklyRules.js
 * `WEEK_RULE_CATALOGUE`) -- no new rule, no new engine code: the board is
 * dealt with the rule laid over it exactly as a week's would be
 * (gauntletEngine.js `getTableSchema`).
 *
 * Which four, and which rule each (the case's story first, then the order):
 * - 사건 09, the 72 hours again: SHORT CLOCK, the clock shorter and the chips
 *   thicker, so the first one pays for itself;
 * - 사건 11, the hearing everyone watches: NEAR WALL;
 * - 사건 14, the fund that buys the bad loans at 92: HEAVY FRACTURE;
 * - 사건 16, the robots leased for the night shift: CRISIS WEEK.
 * Not 사건 08 or 13, the first cases of acts 2 and 3, which are quiet tables
 * (fxVariables.js); not 사건 12, which is a peak already (`PEAK_CASES`); not
 * 사건 17, the case before 사건 18's peak. Only the board's own numbers move
 * (`schema` rules), never the devices a week may switch on (`erosion`,
 * `shock`): those are tried out as weeks first.
 *
 * A case's rule stands aside for the week's (`caseRuleFor`): a season that
 * took a week's rule plays every case under it and under nothing else, so no
 * board is ever dealt two rules at once. A story run has neither. NEW GAME+
 * has both, like the peak.
 *
 * 18-a (게임성 18차, the user's Q18-a (1) of 2026-12-04, 「무게만」): one twist
 * is still asked in a season of a week's rule that carries the week's third
 * edition (`weekEdition` 3, weeklyRules.js `weekEditionAt`: one started from
 * 2026-W51 on) -- 8막's signature, in 사건 44·46·48·49 where the act has it
 * (never where NEW GAME+ would move it). Its weight only: the case asks how to
 * sign and the season's count leans on the last answer (RULES_MARK 33 on), and
 * the board stays the week's (gauntletEngine.js `readTableBoard` reads the
 * week's rule first, so the signature's chips and wall are never laid on it).
 * A week's season dealt no twist had no signature, and the last answer moved
 * 69.5~75.5% of its standing endings; with the signature counted, 75.6~78.5%
 * (메모-20261204 18차-측정.md 1절). A season without that stamp -- every one
 * begun before 2026-W51, a wall rule's second edition (2) among them -- is
 * dealt none, as before.
 *
 * A leaf module, like tableRules.js: no imports but two leaves (the act
 * twists and the next-rules switch), so the PlayScreen chunk
 * (tableStaging.js) can ask which case has a rule without the catalogue.
 *
 * Ships with the 11-25 reset (묶음 R): a rule on a board is a change of the
 * ranking's table, and the ranking only changes on a reset.
 */

import { actTwistFor, getTwistShuffle, twistHasDevice } from "./actTwists.js";
import { isMarkNineOn, isNextOn, runPlaysThirtyFour } from "./nextTableRules.js";

/** 18-a: the edition of a week's rules from which its season is asked 8막's signature (weeklyRules.js WEEK_SIGN_EDITION; a unit test holds the two together). */
export const WEEK_SIGN_EDITION = 3;
const WEEK_SIGN = "signedByName";

/** The switch. Off, no case has a rule of its own: the table as it was before N26. */
export const CASE_RULES_ON = true;

/** The case and the catalogue id it plays under. */
export const CASE_RULES = Object.freeze({
  case09: "short-clock",
  case11: "near-wall",
  case14: "heavy-fracture",
  case16: "crisis-week",
});

/**
 * The rule a case plays under for itself, or null: none for a case not listed,
 * in a story run, in a season that carries a week's rule (18-a: but 8막's
 * signature, in one of the week's third edition), and with the switch off.
 * `run` is the gauntlet's run (the save's `dynamics`).
 */
export function caseRuleFor(caseId, run, on = CASE_RULES_ON, next = isNextOn(), nine = isMarkNineOn()) {
  if (typeof caseId !== "string" || run?.story === true) return null;
  // 18-a: a week's season is dealt 8막's signature alone, where the act itself has it, and only with the third edition's stamp.
  if (typeof run?.weekRule === "string" && run.weekRule) return next && Number(run.weekEdition) >= WEEK_SIGN_EDITION && actTwistFor(caseId) === WEEK_SIGN ? WEEK_SIGN : null;
  const own = on && Object.hasOwn(CASE_RULES, caseId) ? CASE_RULES[caseId] : null;
  // G5 (actTwists.js): under the next rules the act's twist, behind the case's own. G36: NEW GAME+ moves it (`getTwistShuffle`).
  const id = own ?? (next ? actTwistFor(caseId, undefined, nine ? readTwistShuffle(run) : null) : null);
  return id || null;
}

/**
 * G36 (RULES_MARK 9): the act twists' places in a NEW GAME+ season (`twistSeed`, its run id), or null.
 * 15-d (RULES_MARK 34): the last season's ending (`lastEnding`) places one group of them.
 */
export function readTwistShuffle(run) {
  if (run?.veteran !== true || typeof run.twistSeed !== "string" || !run.twistSeed) return null;
  return getTwistShuffle(run.twistSeed, typeof run.lastEnding === "string" && runPlaysThirtyFour(run) ? run.lastEnding : null);
}

/** G36: whether the twist the case deals in `run` is one NEW GAME+ moved there (the briefing's kicker says so). */
export function isTwistMoved(caseId, run) {
  const id = caseRuleFor(caseId, run);
  return Boolean(id) && id !== caseRuleFor(caseId, { ...run, veteran: false });
}

/**
 * Whether the case's rule switches on an act twist's `device` (actTwists.js,
 * G5's acts 1, 2, 4, 6 and 8): the engine's one question for each of them.
 * False wherever `caseRuleFor` deals nothing.
 */
export function caseDeviceOn(caseId, run, device, next = isNextOn()) {
  return twistHasDevice(caseRuleFor(caseId, run, CASE_RULES_ON, next), device);
}