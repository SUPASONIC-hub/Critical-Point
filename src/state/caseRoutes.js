import { caseIntroEchoes, legacyProfiles, nextCaseSignals } from "../caseCopy.js";
import runLines from "../copy/runLines.js";
import { fill } from "../locale.js";
import { RESULT_NODE_IDS } from "../gameCases.js";
import {
  CASE_SEQUENCE,
  CASE_START_NODES,
  SEASON_ENTRY_CASE,
  caseOpeningRoutes,
  getCaseBranchNodes,
  initialResources,
  nodes,
  reframeRouteNodes,
} from "../gameData.js";
import { applyEffect, getCaseOutcome, getContinuityChallenge, getOutcomeCarryover, getSeasonWear, getUnattendedNext } from "../gameLogic.js";
import { runsInto } from "../seasonRules.js";
import { capOpeningCapital, getUpkeep, isMarkElevenOn, isMarkThirteenOn } from "../gauntlet/nextTableRules.js";
import { createOpeningResources } from "./openingState.js";

/**
 * Where a case opens, and where a committed card sends the run when it is not
 * where the card says: the three rules `scripts/check-endings.mjs` replays a
 * season with. They sat un-exported in `runLifecycle.js` and
 * `useChoiceCommit.js`, and the script kept a copy of each written by hand --
 * the kind of copy that had it hand the clue roll a field the runtime never
 * sets. They are here so the runtime and the script run the same code.
 *
 * Node imports this file as it is, so it imports no React and reads nothing of
 * the browser.
 */

/**
 * What a case opens with, worked out from how the one before it closed: the
 * scene, the hand, the legacy the table shows, and the line under the scene.
 * `route` is what the opening was picked by, for the case-open snapshot (F1
 * step 2, gauntletEngine `normalizeOpeningRoute`): the case before's outcome
 * and rank, and the scene they led to.
 *
 * G38 유지비 (RULES_MARK 11; `upkeep`, the page's rules unless the caller
 * says, as the recheck does for a row's mark): a case after the first opens
 * with a third of 믿음·공정함·돈 over 80 taken off (nextTableRules.js
 * `getUpkeep`), and its legacy says what was taken (`openingLegacy.upkeep`:
 * [key, from, to] rows) for the case file's line.
 *
 * G44 운영비 (RULES_MARK 13; `capOn`, likewise): every case, the season's first
 * too, opens with 돈 at OPEN_CAPITAL_MOST or less (`capOpeningCapital`), after
 * the 유지비; the legacy's `operating` row ([key, from, to]) says what it took.
 */
export function describeCaseOpening(caseId, { caseResults, operatorOrigin }, upkeepOn = isMarkElevenOn(), capOn = isMarkThirteenOn()) {
  const baseStartNode = CASE_START_NODES[caseId];
  const introEcho = caseIntroEchoes[caseId] ?? caseIntroEchoes[SEASON_ENTRY_CASE];
  const previousCaseId = CASE_SEQUENCE[CASE_SEQUENCE.indexOf(caseId) - 1];
  const previousResult = previousCaseId ? caseResults[previousCaseId] : null;
  const nodeId = caseOpeningRoutes[caseId]?.[previousResult?.outcomeChoiceId] ?? baseStartNode;
  const previousOutcome = previousResult?.outcomeChoiceId
    ? getCaseOutcome({ caseId: previousCaseId, choiceId: previousResult.outcomeChoiceId })
    : null;
  // The outcome and carryover tables are keyed by the case that produced the
  // outcome; the continuity challenges are keyed by the case they open
  // (`case01: { p5_after_hold, ... }`). Looking them up under the previous
  // case found nothing, so no authored challenge ever reached a table.
  const continuityChallenge = previousResult?.outcomeChoiceId
    ? getContinuityChallenge({ caseId, choiceId: previousResult.outcomeChoiceId })
    : null;
  const carryoverEffect = previousResult?.outcomeChoiceId
    ? getOutcomeCarryover({ caseId: previousCaseId, choiceId: previousResult.outcomeChoiceId })
    : {};
  const baseLegacy = previousResult ? legacyProfiles[previousResult.rank] ?? legacyProfiles.C : null;
  // What the season has worn down is added on top.
  const openingEffect = { ...(baseLegacy?.effect ?? {}) };
  [carryoverEffect, getSeasonWear(caseId)].forEach((effect) => Object.entries(effect).forEach(([key, value]) => {
    openingEffect[key] = (openingEffect[key] ?? 0) + value;
  }));
  const held = previousResult ? applyEffect(initialResources, openingEffect) : null;
  const upkeep = held && upkeepOn ? getUpkeep(held) : {};
  const upkeepRows = Object.entries(upkeep).map(([key, cut]) => [key, held[key], held[key] + cut]);
  const openingLegacy = previousResult
    ? {
        ...(upkeepRows.length ? { upkeep: upkeepRows } : {}),
        ...baseLegacy,
        effect: openingEffect,
        continuity: previousOutcome,
        continuityChallenge,
        // What this case is about, as the last one's close announced it: the
        // intro's resume card prints it under the last case's ending title
        // (improvement notes D-9). Written into the save here because the
        // intro is drawn before the case copy is loaded.
        premise: nextCaseSignals[previousCaseId]?.premise ?? null,
      }
    : null;
  const echo = previousOutcome
    ? fill(runLines.caseEcho, { echo: introEcho, title: previousOutcome.title })
    : introEcho;
  // The origin bonus is the run's opening hand, so it belongs to the season's
  // first case -- which is the 프롤로그 now, not 사건 01.
  const seasonOpening = caseId === SEASON_ENTRY_CASE && !previousResult;
  const kept = seasonOpening
    ? createOpeningResources(operatorOrigin)
    : held ? { ...held, ...Object.fromEntries(upkeepRows.map(([key, , to]) => [key, to])) } : initialResources;
  const resources = capOn ? { ...kept, capital: capOpeningCapital(kept.capital) } : kept;
  const operating = resources.capital < kept.capital ? ["capital", kept.capital, resources.capital] : null;
  const legacy = openingLegacy && operating ? { operating, ...openingLegacy } : openingLegacy;
  const route = { after: previousResult?.outcomeChoiceId ?? null, rank: previousResult?.rank ?? null, nodeId };
  return { nodeId, resources, openingLegacy: legacy, ...(operating ? { operating } : {}), echo, note: previousResult?.outcomeChoiceId ?? "season-start", route };
}

/**
 * Where 판을 다시 짠다 leads: the case's authored hidden route, once per case,
 * or the far side of the case's first fork when it has none. Nowhere, from a
 * scene the hidden route itself runs into: the card goes where it says.
 */
export function getReframeTarget(caseId, fromNodeId) {
  const dramaticRoute = reframeRouteNodes[caseId];
  if (dramaticRoute && runsInto(nodes, dramaticRoute, fromNodeId)) return null;
  if (dramaticRoute && fromNodeId !== dramaticRoute && nodes[dramaticRoute]) return dramaticRoute;
  const branch = getCaseBranchNodes().find((item) => item.caseId === caseId);
  if (!branch || branch.nodeId === fromNodeId) return null;
  return branch.detourIds[0] ?? branch.nextIds[0] ?? null;
}

const enteredScenes = new WeakMap();

/**
 * The clock the hidden route's scene shows (사건 글 Q4, the owner's answer of
 * 2026-12-02, (1)): the clock of the scene 판을 다시 짠다 opened it from. The
 * route's own clock is written where the route starts, early in the case, but
 * the card can be played from any scene; a player who opened it late read the
 * hours going backwards (사건 13: 「생중계 당일 · 01:10」, then 「생중계까지
 * D-5」). The route goes on from the scene it was opened in, so it keeps that
 * scene's time. The text, the place and the cards stay the route's own.
 *
 * Only on the case's hidden route (`reframeRouteNodes`), only while the last
 * decision of `log` is the reframe that opened it, and only when that scene
 * has a clock; otherwise `node` comes back as it is. The Korean clock a
 * translated scene keeps for its plate (`sourceClock`) goes with it. The same
 * scene comes back for the same clock, so a page that reads it on every render
 * does not see a new scene each time.
 */
export function withEnteredClock(node, nodeId, log = []) {
  const entry = log[log.length - 1];
  const opened = entry?.reframeOpenedRoute && entry.reframeBranchId === nodeId && reframeRouteNodes[entry.caseId] === nodeId;
  const from = opened ? nodes[entry.nodeId] : null;
  if (!node || !from?.clock || from.clock === node.clock) return node;
  const sourceClock = from.sourceClock ?? from.clock;
  const kept = enteredScenes.get(node);
  if (kept?.clock === from.clock && kept.sourceClock === sourceClock) return kept;
  const entered = { ...node, clock: from.clock, sourceClock };
  enteredScenes.set(node, entered);
  return entered;
}

/**
 * The cases where a bust costs the stake and not the scene (N21, the owner's
 * answer of 2026-11-16, (1), for the reset of 11-25): 프롤로그 01 and 02,
 * the first ten minutes, where a player who has just begun the story lost
 * the next scene to their first bust. The caller asks before
 * `getBlackoutSkip`, as it asks whether the run is a story run.
 */
export const SCENE_KEPT_CASES = Object.freeze(["prologue01", "prologue02"]);

/** Whether a bust in `caseId` plays the next scene with the analyst in it (`SCENE_KEPT_CASES`). */
export function keepsSceneOnBust(caseId) {
  return SCENE_KEPT_CASES.includes(caseId);
}

/**
 * What a bust costs the story, not just the score. The room does not wait for
 * an analyst who blew up: the scene the card led to plays out without them,
 * and the table deals the one after it. Never onto a result -- a bust does not
 * close a case -- and never off the authored graph.
 *
 * The room goes where the skipped scene's lead card would have taken it
 * (gameLogic.getUnattendedNext), through the same gate a played card passes.
 * It used to follow the first card dealt, which the shuffled deal made a
 * different route on forty fork scenes, and it walked into gated detours.
 *
 * A story run is not skipped past anything (the caller does not ask), nor is
 * a run in 프롤로그 01 or 02 (`keepsSceneOnBust`, N21): the
 * mode is there so the story can be read, and a scene played without the
 * player is a scene they did not read. The bust still costs what a bust costs.
 *
 * And in any run, a scene marked `attended` (its scene context says so; the
 * finale's two decisions are, the 33rd floor and the last choice in B2) is
 * not played without the analyst either: the run lands on it.
 *
 * The skip carries the scene's place, so the reveal says where the scene went
 * on without the analyst -- a 빈소 or a 펜션, not always a 회의실 (B-13).
 */
export function getBlackoutSkip(fromNodeId, branchContext) {
  const skippedNode = nodes[fromNodeId];
  if (!skippedNode || skippedNode.attended || RESULT_NODE_IDS.has(fromNodeId)) return null;
  const onward = getUnattendedNext(skippedNode, branchContext);
  if (!onward || !nodes[onward] || RESULT_NODE_IDS.has(onward)) return null;
  return { nodeId: onward, skippedNodeId: fromNodeId, skippedTitle: skippedNode.title, skippedPlace: skippedNode.place ?? null };
}

/**
 * The minutes of a scene the room played without the analyst: what a bust's
 * skip (getBlackoutSkip) cost, as something that can still be read. The log
 * entry of the bust already names the scene (`skippedNodeId`), so the report
 * reads this off the save as it is; nothing new is recorded.
 *
 * Null for an id the graph does not have -- a save written against an older
 * graph keeps the id as it was written -- and for a scene with no text.
 */
export function getSceneMinutes(nodeId) {
  const scene = nodes[nodeId];
  if (!scene?.text) return null;
  return {
    title: scene.title ?? "",
    heading: [scene.clock, scene.place, scene.speakerName ?? scene.speaker].filter(Boolean).join(" · "),
    lead: scene.lead ?? "",
    text: scene.text,
    question: scene.question ?? "",
  };
}
