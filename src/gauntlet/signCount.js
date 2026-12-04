import { readSignWay } from "./actTwists.js";
import { SIGN_ENDING_WEIGHT, SIGN_NAME_ENDING, SIGN_TERMS_ENDING } from "./nextTableRules.js";
import { readSignTally } from "../seasonStanding.js";

/**
 * 게임성 17차 17-b (12-04, the user's 「전부 1」): the season's 8막 signatures so
 * far as two counts, for the signature panel (WeekRulePanel.jsx `SignAsk`) and
 * the report of a signed case (seasonNotes.js). Display only: counted off the
 * summaries the ending counts (`readSignTally`), and nothing is written. A
 * module of its own, with no words in it, so the panel's chunk does not take
 * the report's lines with it.
 *
 * `run` is the table's run while a case asks how to sign: the case it has open
 * is counted as it is signed now (not choosing is conditions, `readSignWay`)
 * in place of a summary the season may already hold for it (a case played
 * again), so the panel's count moves with the choice. Without a run, the
 * stored summaries alone.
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
