import { CASE_SEQUENCE } from "../gameCases.js";
import { normalizeRelicWork } from "./relics.js";

/**
 * 12-d 1안 (게임성 12차, 2026-12-02 Q-N, display only): how many windows each
 * tool worked in this act, so a full draft can say which tool was needed
 * least. A tool worked when the verdict names it (`relicProcs`, the same list
 * the decision sheet's tool line reads). The act is the one late-draft-report's
 * "act" drop reads (scripts/sim/round-eleven.mjs `actOf`): the count starts
 * over as an act opens. A replayed case's windows are not the season's and
 * count nothing. No rule reads it.
 *
 * The run carries it as `relicWork: { act, counts }` (gauntletEngine.js
 * `normalizeRunState`), written only once a window has been counted.
 */

/**
 * The first case of each act, as actCardGate.js `ACT_START_CASES` has them:
 * written out so the engine's chunk does not take the act card's, and held
 * equal to it by a unit test.
 */
export const WORK_ACT_STARTS = Object.freeze(["case01", "case08", "case13", "case19", "case25", "case31", "case37", "case43"]);

const START_AT = WORK_ACT_STARTS.map((caseId) => CASE_SEQUENCE.indexOf(caseId));

/** The act (1-8) a case is played in, 0 for the prologues, null for a case off the sequence. */
export function actOfCase(caseId) {
  const at = CASE_SEQUENCE.indexOf(caseId);
  if (at < 0) return null;
  return START_AT.reduce((act, start, index) => (at >= start ? index + 1 : act), 0);
}

/**
 * The count after a settled window in `caseId`: `procs` (the verdict's
 * `relicProcs`) added, after a fresh start when the case is in another act
 * than the count's. The count as it was for a replay or a case off the
 * sequence; null while nothing has been counted.
 */
export function addRelicWork(work, procs, caseId, { practice = false } = {}) {
  const was = normalizeRelicWork(work);
  const act = actOfCase(caseId);
  if (practice || act === null) return was;
  const counts = was && was.act === act ? { ...was.counts } : {};
  for (const id of new Set(procs ?? [])) counts[id] = (counts[id] ?? 0) + 1;
  return normalizeRelicWork({ act, counts });
}

/**
 * What the draft says for the tools in `owned`: `when` "this" when the count
 * is the act of the case the run is in, "last" when it is the act before (a
 * draft dealt as a new act opens reads the act just played), and `counts`
 * each held tool's windows (0 for one that never worked).
 */
export function readRelicWork(run, owned = []) {
  const work = normalizeRelicWork(run?.relicWork);
  const now = actOfCase(run?.open?.caseId);
  const when = work && now !== null && work.act < now ? "last" : "this";
  return { when, counts: Object.fromEntries(owned.map((id) => [id, work?.counts[id] ?? 0])) };
}
