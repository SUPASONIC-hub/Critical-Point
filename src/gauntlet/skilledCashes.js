import { SKILL_HARM_QUARTER } from "./nextTableRules.js";

/**
 * 게임성 18차 18-c (12-04 후보 1안, 12-07): the tables a season cashed at
 * SKILL_HARM_QUARTER (×64) or more, for one line on the act-end reports
 * (seasonNotes.js `describeSkilledCashes`). Display only: a case summary keeps
 * the count as `skilledCashes` when it closes (gauntletEngine.js
 * `createTableKeys`), and no rule, score, ending or recheck reads it -- a
 * rule that ever does has to count the case rows' decision logs again on the
 * server (메모-20261204 서버행-확정배율-확인.md).
 */

/** The tables of a case's decision log cashed at SKILL_HARM_QUARTER or more. */
export function countSkilledCashes(log = []) {
  return log.filter((entry) => entry?.threshold && !entry.threshold.busted && Number(entry.threshold.potMultiplier) >= SKILL_HARM_QUARTER).length;
}

/**
 * The season's count: `{ count, tables }` over the case summaries that can
 * say. A story case is left out (its ×64 tables take half, not the share:
 * nextTableRules.js `quartersSkilledHarm`), as is a case with no table. A
 * case closed before the summary kept the count still says none when its
 * best table was under ×64; one that reached ×64 cannot say how many and is
 * in neither number.
 *
 * @param {Record<string, any> | null} [caseResults]
 */
export function readSkilledCashes(caseResults = {}) {
  let count = 0;
  let tables = 0;
  for (const summary of Object.values(caseResults ?? {})) {
    const record = summary?.pushRecord;
    const cashes = Number(record?.cashes) || 0;
    const played = cashes + (Number(record?.busts) || 0);
    if (!played || summary.assistStory) continue;
    const kept = summary.skilledCashes;
    if (Number.isInteger(kept) && kept >= 0) count += Math.min(kept, cashes);
    else if ((Number(record.bestMultiplier) || 1) >= SKILL_HARM_QUARTER) continue;
    tables += played;
  }
  return { count, tables };
}
