import { CASE_SEQUENCE, nodes } from "../gameData.js";
import { getCaseOutcome } from "../gameLogic.js";
import { fill } from "../locale.js";
import runLines from "../copy/runLines.js";

/**
 * The line for the scene after one a bust skipped (19-b, 결정 Q19-2b (1),
 * 2026-12-07): one sentence of a shared pool (src/copy/runLines.js
 * `bridge.away`) about what the people did while the analyst was out, in
 * place of the echo of the card that bust. Picked by the skipped scene's id,
 * so the same scene reads the same sentence on every visit and reload, in
 * every language. Null for a scene the graph no longer has (an older save):
 * the echo stands.
 */
export function getAwayBridge(skippedNodeId) {
  if (!skippedNodeId || !nodes[skippedNodeId]) return null;
  const pool = runLines.bridge.away;
  let sum = 0;
  for (const char of String(skippedNodeId)) sum += char.codePointAt(0);
  return pool[sum % pool.length];
}

/**
 * The one line that carries the story over from the scene before (improvement
 * notes D-7, 2026-10-22), printed above the briefing's first box and counted
 * on its reading clock: after a scene a bust skipped, what went on without
 * the analyst (`getAwayBridge`); otherwise the echo of the case's last
 * decision, or -- on a case's first scene -- the title of the ending the case
 * before it closed on. Null when there is none: the season's first scene, or
 * a case reached without its predecessor closed (a jump, a replay link).
 */
export function getSceneBridge({ log = [], caseResults = {}, currentCase = "" } = {}) {
  const last = log.at(-1);
  const away = getAwayBridge(last?.skippedNodeId);
  if (away) return away;
  const echo = last?.echo;
  if (echo) return fill(runLines.bridge.scene, { echo });
  if (log.length > 0) return null;
  const previousCaseId = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(currentCase) - 1];
  const choiceId = previousCaseId ? caseResults[previousCaseId]?.outcomeChoiceId : null;
  return choiceId ? fill(runLines.bridge.case, { title: getCaseOutcome({ caseId: previousCaseId, choiceId }).title }) : null;
}
