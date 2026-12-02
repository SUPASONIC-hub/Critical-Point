import { CASE_SEQUENCE } from "../../src/gameCases.js";

/**
 * The pure pieces of the 게임성 12차 measurements (cp-archive 메모-20261202
 * 게임성-12차-후보.md, 12-f): the boards after a BUST by act and the first
 * hour's BUSTs in a row (report-near-miss.mjs). Read only: nothing here
 * plays, draws or writes.
 */

/** 12-a: the first hour, 프롤로그 01 to 사건 05 (inclusive), as the case's place in the season (1-based). */
export const FIRST_HOUR_LAST = "case05";
export const FIRST_HOUR_CASES = CASE_SEQUENCE.indexOf(FIRST_HOUR_LAST) + 1;

const newCount = () => ({ boards: 0, busts: 0 });

/**
 * The boards after a BUST and the rest, by act. `sequence` is a season's
 * settled windows in order, `{ caseNumber, bust }` (caseNumber 1-based in
 * CASE_SEQUENCE); `actOfCase` maps a case id to its act. A board is "after"
 * when the board before it in the same case went BUST -- the board BLACKOUT
 * deals -- and "fresh" otherwise (a case's first board is fresh). Adds into
 * `into` (act -> { after, fresh }) and returns it.
 */
export function addAfterBust(sequence = [], actOfCase = () => null, into = new Map()) {
  let previous = null;
  for (const entry of sequence) {
    const act = actOfCase(CASE_SEQUENCE[entry.caseNumber - 1]);
    if (!into.has(act)) into.set(act, { after: newCount(), fresh: newCount() });
    const row = into.get(act)[previous && previous.caseNumber === entry.caseNumber && previous.bust ? "after" : "fresh"];
    row.boards += 1;
    if (entry.bust) row.busts += 1;
    previous = entry;
  }
  return into;
}

/** The longest run of BUSTs in a row among the windows of cases 1..`lastCase` (season order, across cases). */
export function longestBustRun(sequence = [], lastCase = FIRST_HOUR_CASES) {
  let longest = 0;
  let run = 0;
  for (const entry of sequence) {
    if (entry.caseNumber > lastCase) continue;
    run = entry.bust ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}
