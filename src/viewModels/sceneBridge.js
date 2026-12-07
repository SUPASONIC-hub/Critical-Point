import { CASE_SEQUENCE, nodes } from "../gameData.js";
import { getCaseOutcome } from "../gameLogic.js";
import { fill } from "../locale.js";
import revealCopy from "../copy/reveal.js";
import runLines from "../copy/runLines.js";

/** The three proposals of 19-b (2026-12-07), as the debug address names them (`?skip-bridge=1|2|3`). */
export const SKIP_BRIDGE_VARIANTS = Object.freeze(["1", "2", "3"]);

/** One line of a pool for a skipped scene: the same scene reads the same line on every visit and reload. */
function pickFor(nodeId, pool) {
  let sum = 0;
  for (const char of String(nodeId)) sum += char.codePointAt(0);
  return pool[sum % pool.length];
}

/**
 * 19-b 시안 (결정 Q19-2 (1), 사진 먼저): what the bridge says on the scene
 * after one a bust skipped, in the same one line. Three proposals, each a
 * shared pool (src/copy/runLines.js `bridge.away`):
 *   1 기존 개선 -- the line's own shape, naming the lost scene
 *   2 새로 -- one sentence about the people, no label and no title
 *   3 결합 -- 1's label with the place the scene went on in, and 2's people
 * Null for a scene the graph no longer has (an older save): the echo stands.
 */
function getAwayBridge(skippedNodeId, variant) {
  const skipped = nodes[skippedNodeId];
  const away = runLines.bridge.away;
  if (!skipped?.title || !SKIP_BRIDGE_VARIANTS.includes(variant)) return null;
  if (variant === "1") return fill(away.titled, { title: skipped.title, line: pickFor(skippedNodeId, away.tails) });
  if (variant === "2") return pickFor(skippedNodeId, away.people);
  // The place up to its first " · ", as the reveal's LOST SCENE line reads it (B-13).
  const room = String(skipped.place ?? "").split(" · ")[0] || revealCopy.room;
  return fill(away.placed, { room, line: pickFor(skippedNodeId, away.short) });
}

/**
 * The one line that carries the story over from the scene before (improvement
 * notes D-7, 2026-10-22), printed above the briefing's first box and counted
 * on its reading clock: the echo of the case's last decision, or -- on a
 * case's first scene -- the title of the ending the case before it closed on.
 * Null when there is neither: the season's first scene, or a case reached
 * without its predecessor closed (a jump, a replay link).
 *
 * `skipVariant` is 19-b's debug switch (state/useRunReadout.js): with it, the
 * scene after one a bust skipped reads one of the three proposals instead of
 * the echo of the card that bust. Without it nothing here has changed.
 */
export function getSceneBridge({ log = [], caseResults = {}, currentCase = "", skipVariant } = {}) {
  const last = log.at(-1);
  const away = skipVariant && last?.skippedNodeId ? getAwayBridge(last.skippedNodeId, skipVariant) : null;
  if (away) return away;
  const echo = last?.echo;
  if (echo) return fill(runLines.bridge.scene, { echo });
  if (log.length > 0) return null;
  const previousCaseId = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(currentCase) - 1];
  const choiceId = previousCaseId ? caseResults[previousCaseId]?.outcomeChoiceId : null;
  return choiceId ? fill(runLines.bridge.case, { title: getCaseOutcome({ caseId: previousCaseId, choiceId }).title }) : null;
}
