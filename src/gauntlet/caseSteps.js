import { CASE_RESULT_NODES } from "../gameCases.js";
import { nodes } from "../gameData.js";
import { isSignNode } from "./storyAutoCash.js";

/**
 * 11-e (게임성 11차, the user's 「전부 1」 of 2026-12-02, 1안): 「결재까지 N판」
 * on the table, and the case's 결재 판 (G6, `isSignNode`: the board its last
 * decision deals, whose chips SIGN_CHIPS makes 1.5 times thicker) named as
 * the table that closes the case. Display only: nothing here is read by a
 * rule, a settle, a score or a save.
 *
 * N is the fewest tables after this one before the 결재 판, on the cards
 * this scene's way can always take -- a card behind an authority (the
 * evidence turn) is not counted on, and a gated detour counts the way its
 * bypass goes too. It is a count down, not a share of a whole: a case's
 * length depends on the way taken, so no total is printed.
 */

const distances = new Map();

/** The scenes a card of `node` can lead to that every run can take (a gate's bypass included). */
function nextScenes(node) {
  const dealt = (node?.choices ?? []).filter((choice) => choice?.type !== "reframe");
  const open = dealt.filter((choice) => !choice.requiredAuthority);
  return (open.length > 0 ? open : dealt).flatMap((choice) => [choice.next, choice.branchBypass]).filter(Boolean);
}

/** Every scene of `caseId` and its fewest tables to the case's 결재 판 (0 on it), walked back from the 결재 판. */
function readDistances(caseId, graph) {
  const ids = Object.keys(graph).filter((id) => graph[id]?.caseId === caseId);
  const into = new Map(ids.map((id) => [id, []]));
  for (const id of ids) {
    for (const next of nextScenes(graph[id])) into.get(next)?.push(id);
  }
  const distance = new Map();
  const queue = ids.filter((id) => isSignNode(caseId, graph[id]));
  for (const id of queue) distance.set(id, 0);
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    for (const from of into.get(id) ?? []) {
      if (distance.has(from)) continue;
      distance.set(from, distance.get(id) + 1);
      queue.push(from);
    }
  }
  return distance;
}

/** The fewest tables after `nodeId` before its case's 결재 판 (0 on the 결재 판); null where none is reached. */
export function tablesToSign(caseId, nodeId, graph = nodes) {
  if (!caseId || !CASE_RESULT_NODES[caseId]) return null;
  let distance = graph === nodes ? distances.get(caseId) : null;
  if (!distance) {
    distance = readDistances(caseId, graph);
    if (graph === nodes) distances.set(caseId, distance);
  }
  return distance.get(nodeId) ?? null;
}

/**
 * The tables left before the case's 결재 판, `{ left, sign }`, or null: a scene
 * off any case's way to its 결재 판 (a story between cases, the final report)
 * has none. `left` is 0 on the 결재 판 itself.
 */
export function readCaseSteps({ node, nodeId }, graph = nodes) {
  const left = tablesToSign(node?.caseId, nodeId, graph);
  return left === null ? null : { left, sign: left === 0 };
}
