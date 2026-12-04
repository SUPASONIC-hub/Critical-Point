import { CASE_SEQUENCE, caseDisplayCode } from "./gameCases.js";
import { readSignWay } from "./gauntlet/actTwists.js";
import { SIGN_ENDING_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING } from "./gauntlet/nextTableRules.js";
import { getSeasonStanding, readSignTally } from "./seasonStanding.js";
import reportLinesCopy from "./copy/reportLines.js";
import { fill } from "./locale.js";

/**
 * 게임성 17차 17-b·17-c (12-04, the user's 「전부 1」): two lines a season reads
 * about itself before its end. Display only -- both are counted off the case
 * summaries the season has already stored, through the readers the ending
 * uses (`readSignTally`, `getSeasonStanding`), and write nothing: no rule,
 * score, ending or mark moves.
 */

/** The first hour's last case, where the mirror is first read (reportViewModels.js `FIRST_HOUR_MIRROR_CASE`). */
const MIRROR_CASE = "case05";
/** 17-c: the reports that read the mirror again -- the last case of 1막, 2막 and 3막 (actCardGate.js opens the next act after each). */
export const MIRROR_AFTER_CASES = Object.freeze(["case07", "case12", "case18"]);

const percentOf = (busts, windows) => Math.floor((busts * 100) / windows);

/**
 * 17-c: the mirror's second line on the reports of `MIRROR_AFTER_CASES` -- the
 * BUST rate the season had when 사건 05 closed (counted again off the summaries
 * up to it, in the season's order) beside the rate now and the third door.
 * `standing` is the report's own `getSeasonStanding`, so the door is the one
 * the season reads (`reckless.gate`: higher on a week's rule), never a number
 * here. Null on any other case, with no table played by 사건 05, before the
 * third door (RULES_MARK 30), and where the standing line above it already
 * prints this rate against this door (`route` "reckless").
 *
 * @param {{ caseId?: string, caseResults?: Record<string, any> | null, standing?: Record<string, any> | null, route?: string }} [input]
 */
export function describeMirrorAfter({ caseId, caseResults = {}, standing, route } = {}) {
  if (!MIRROR_AFTER_CASES.includes(caseId) || route === "reckless") return null;
  const { overreach, reckless } = standing ?? {};
  if (!overreach?.windows || !reckless?.gate) return null;
  const until = CASE_SEQUENCE.indexOf(MIRROR_CASE);
  const early = Object.fromEntries(Object.entries(caseResults ?? {}).filter(([id]) => CASE_SEQUENCE.indexOf(id) >= 0 && CASE_SEQUENCE.indexOf(id) <= until));
  const then = getSeasonStanding({ caseResults: early }).overreach;
  if (!then.windows) return null;
  return {
    id: "first-hour-mirror",
    title: reportLinesCopy.standing.mirrorTitle,
    text: fill(reportLinesCopy.standing.mirrorAfter, {
      code: caseDisplayCode(MIRROR_CASE),
      then: percentOf(then.busts, then.windows),
      rate: percentOf(overreach.busts, overreach.windows),
      gate: Math.round(reckless.gate * 100),
    }),
  };
}

/**
 * 17-b: the season's 8막 signatures so far as two counts. `run` is the table's
 * run while a case asks how to sign: the case it has open is counted as it is
 * signed now (not choosing is conditions, `readSignWay`) in place of a summary
 * the season may already hold for it (a case played again), so the panel's
 * count moves with the choice. Without a run, the stored summaries alone.
 *
 * @param {Record<string, any> | null} [caseResults]
 * @param {Record<string, any> | null} [run]
 */
export function readSignCount(caseResults = {}, run = null) {
  const open = run?.open ?? null;
  const stored = Object.entries(caseResults ?? {}).filter(([id]) => !open || id !== open.caseId).map(([, summary]) => summary);
  const { seasonSignedByName: name, seasonSignedTerms: terms } = readSignTally(stored);
  if (!open) return { name, terms };
  const way = readSignWay(open.signed);
  return { name: name + (way === "name" ? 1 : 0), terms: terms + (way === "terms" ? 1 : 0) };
}

/** What a count is filled into: the two counts and RULES_MARK 33's numbers (nextTableRules.js), for the panel's line and the report's. */
export const signCountBlanks = ({ name, terms }) => ({ name, terms, nameNeed: SIGN_NAME_ENDING, termsNeed: SIGN_TERMS_ENDING, k: SIGN_ENDING_WEIGHT });

/**
 * 17-b: the report's line on a case the season signed -- the count so far and
 * what RULES_MARK 33 lays on the last answer at its numbers. Only a season of
 * 33 writes `gauntlet.signed` on its 8막 cases (gauntletEngine.js), so a case
 * with none -- any other case, an earlier mark, a week's rule -- has no line.
 *
 * @param {{ caseId?: string, caseResults?: Record<string, any> | null }} [input]
 */
export function describeSignCount({ caseId, caseResults = {} } = {}) {
  const signed = caseResults?.[caseId]?.gauntlet?.signed;
  if (signed !== "name" && signed !== "terms") return null;
  return { id: "sign-count", title: reportLinesCopy.signCount.title, text: fill(reportLinesCopy.signCount.text, signCountBlanks(readSignCount(caseResults))) };
}
