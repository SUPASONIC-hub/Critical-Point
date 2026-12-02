import { CASE_RESULT_NODES } from "../gameCases.js";
import { nodes } from "../gameData.js";
import { isSignNode } from "./storyAutoCash.js";

/**
 * 11-e (게임성 11차, the user's 「전부 1」 of 2026-12-02): 「이 사건 판 3/8」 on
 * the table, and the case's 결재 판 (G6, `isSignNode`: the board its last
 * decision deals, the one SIGN_CHIPS makes 1.5 times thicker) named as the
 * table that closes the case. Display only: nothing here is read by a rule,
 * a settle, a score or a save.
 *
 * `at` is the tables this case has dealt so far, this one among them: the
 * run's windows since the case opened (`run.open.windowIndex`). `of` is `at`
 * plus the fewest tables left before the 결재 판 on the cards this scene's
 * way can always take -- a card behind an authority (the evidence turn) is
 * not counted on, and a gated detour counts the way its bypass goes too. A
 * card that takes a longer way, or a BUST that skips a scene, moves `of` on
 * the next table; the 결재 판 always reads `of`/`of`.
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
 * The table's place in its case, `{ at, of, sign }`, or null: a scene off any
 * case's way to its 결재 판 (a story between cases, the final report) has none.
 */
export function readCaseSteps({ run, node, nodeId }, graph = nodes) {
  const caseId = node?.caseId;
  const left = tablesToSign(caseId, nodeId, graph);
  if (left === null) return null;
  const open = run?.open?.caseId === caseId ? run.open : null;
  const at = 1 + (open ? Math.max(0, (Number(run.windowIndex) || 0) - (Number(open.windowIndex) || 0)) : 0);
  return { at, of: at + left, sign: left === 0 };
}

/**
 * Temporary (11-e design comparison, removed once the user picks): the
 * option the address names, `?steps=g11e0|g11e1|g11e2|g11e3`; 1안 without one.
 * 0: as before. 1: the step under the pot's label, the 결재 판's label filled
 * in. 2: a row of boxes over the HUD, a band in its place on the 결재 판.
 * 3: 1's step, and 2's band on the 결재 판 only.
 */
export function readStepsOption(search = globalThis.location?.search ?? "") {
  const option = /^g11e([0-3])$/.exec(new URLSearchParams(search).get("steps") ?? "")?.[1];
  return option === undefined ? 1 : Number(option);
}
