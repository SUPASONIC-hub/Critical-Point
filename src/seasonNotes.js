import { CASE_SEQUENCE, caseDisplayCode } from "./gameCases.js";
import { readSignCount, signCountBlanks, signHalfBlanks } from "./gauntlet/signCount.js";
import { readSkilledCashes } from "./gauntlet/skilledCashes.js";
import { SKILL_HARM_QUARTER, skillHarmShareAt } from "./gauntlet/nextTableRules.js";
import { easyResourceLabels } from "./playerLanguage.js";
import { getSeasonStanding } from "./seasonStanding.js";
import reportLinesCopy from "./copy/reportLines.js";
import { fill } from "./locale.js";

/**
 * 게임성 17차 17-b·17-c (12-04, the user's 「전부 1」): two lines a season reads
 * about itself before its end. Display only -- both are counted off the case
 * summaries the season has already stored, through the readers the ending
 * uses (`readSignTally` through gauntlet/signCount.js, `getSeasonStanding`),
 * and write nothing: no rule, score, ending or mark moves.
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
  const count = readSignCount(caseResults);
  // 18-b (RULES_MARK 36): a season whose rows say 36 reads the half weight of three beside the full one of four.
  if (count.half) return { id: "sign-count", title: reportLinesCopy.signCount.title, text: fill(reportLinesCopy.signCount.textHalf, signHalfBlanks(count)) };
  return { id: "sign-count", title: reportLinesCopy.signCount.title, text: fill(reportLinesCopy.signCount.text, signCountBlanks(count)) };
}

/** RULES_MARK 15 (G48): the first mark at which a table cashed at ×64 or more takes a share of its 사람 피해 smaller than half. */
const SKILLED_SHARE_FROM_MARK = 15;

/**
 * 게임성 18차 18-c (12-04 후보 1안): the line under the mirror's on the
 * act-end reports (`MIRROR_AFTER_CASES`) -- of the season's tables so far,
 * how many were cashed at ×64 or more, and the share of their 사람 피해 such
 * a table leaves in this season (`skillHarmShareAt` of the case's own mark:
 * 8 from RULES_MARK 35, 4 before). The BUST rate the mirror prints does not
 * tell a hand that listens from one that does not; this share does
 * (17차-측정 3절). Counted off the summaries (`readSkilledCashes`), and
 * nothing reads it back. Null on any other case, in a story case (half
 * only), before RULES_MARK 15 (no such share), and with no table to count.
 *
 * @param {{ caseId?: string, caseResults?: Record<string, any> | null }} [input]
 */
export function describeSkilledCashes({ caseId, caseResults = {} } = {}) {
  if (!MIRROR_AFTER_CASES.includes(caseId)) return null;
  const closed = caseResults?.[caseId];
  const mark = closed?.gauntlet?.tableRules; // RULES_MARK_KEY, as the season's records read it
  if (closed?.assistStory || (mark !== undefined && mark !== null && !(Number(mark) >= SKILLED_SHARE_FROM_MARK))) return null;
  const { count, tables } = readSkilledCashes(caseResults);
  if (!tables) return null;
  const words = reportLinesCopy.skilledCashes;
  const at = SKILL_HARM_QUARTER;
  return { id: "skilled-cashes", title: fill(words.title, { at }), text: fill(words.text, { at, count, tables, rate: percentOf(count, tables), share: skillHarmShareAt(mark), harmLabel: easyResourceLabels.humanCost }) };
}
