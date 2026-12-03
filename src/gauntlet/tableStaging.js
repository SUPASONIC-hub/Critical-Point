import { CASE_RESULT_NODES, CASE_START_NODES } from "../gameCases.js";
import { getTableRules, getUnlockIntro, STAGED } from "./tableUnlocks.js";
import { caseRuleFor } from "./caseRules.js";
import { runPlaysNineteen } from "./nextTableRules.js";

/**
 * 10-b 3안 (display only): whether the case file's record line adds
 * 「→ 첫 보기 무료」. Under RULES_MARK 19 a record opened here makes the case's
 * next first look free (nextTableRules.js `isScoutFree`), so the player sees
 * the benefit before picking. Not on a scene every card of which closes the
 * case (its 결재 판, storyAutoCash.js `isSignNode`): no table of the case is
 * left there to look at. Nor in a case whose rules have no SCOUT yet (프롤로그
 * 01·02 on the ladder, `getTableRules`): there is no look to be free (review
 * of 2026-12-02, 낮음2).
 */
export function recordFreesLook(node, run) {
  if (!node || !runPlaysNineteen(run) || !getTableRules(node.caseId, run).has("scout")) return false;
  const result = CASE_RESULT_NODES[node.caseId];
  const choices = (node.choices ?? []).filter((choice) => choice?.type !== "reframe");
  return !(result && choices.length > 0 && choices.every((choice) => choice.next === result));
}

/**
 * What the briefing asks of the unlock ladder (`tableUnlocks`). The stage asks
 * nothing here: it draws under the rules its forecast was dealt, which are the
 * ones the engine plays under.
 */

const NO_INTRO = Object.freeze([]);

/**
 * Whether a scene is one a case opens on. A case has its written first scene
 * and, after the first case, an opening for each way the case before it can
 * close (`caseOpeningRoutes`; the graph marks those `kind: "opening"`). A run
 * that is played, not jumped into, nearly always enters on one of the latter.
 */
export function opensCase(node, nodeId) {
  return Boolean(node) && (CASE_START_NODES[node.caseId] === nodeId || node.kind === "opening");
}

/**
 * The lines a briefing carries about the rules its case turns on. Only the
 * scene the case opens on says them: the introduction belongs to the page
 * where something first unlocks, and a case's later tables have nothing new.
 */
export function getBriefingIntro(node, nodeId, run, staged = STAGED) {
  return opensCase(node, nodeId) ? getUnlockIntro(node.caseId, run, staged) : NO_INTRO;
}

/**
 * The line a case opens on (`run.echo`, written from caseIntroEchoes when the
 * case opened), for one small line at the top of the case's first page and
 * nowhere else (Q8 (1), 2026-10-22). Only a line in the opening voice's form,
 * "화자: 문장", is shown: every intro line has it, and the run's other echoes
 * -- a debug or replay entry's note -- do not.
 *
 * The reading-layout branch puts a 「지난 장면에서 —」 line in the same place;
 * on a case's first page this opening voice stands in for it.
 */
export function getBriefingOpening(node, nodeId, line) {
  const text = typeof line === "string" ? line.trim() : "";
  return opensCase(node, nodeId) && OPENING_VOICE.test(text) ? text : "";
}
const OPENING_VOICE = /^[가-힣A-Za-z0-9 ]{1,16}: \S/u;

/**
 * The id of 이번 주의 규칙 the season was started under, for a panel of its
 * own on every case's opening page (결정 28 (1): its own kicker, not a line
 * among the unlocks); null on the case's later pages and in a story case,
 * which deals no week's rule (`getTableSchema`). The id only: the panel's
 * chunk reads the rule (WeekRulePanel.jsx), so this file, which is the
 * PlayScreen chunk's, does not import the catalogue.
 */
export function getBriefingWeekRuleId(node, nodeId, run) {
  return (opensCase(node, nodeId) && run?.story !== true && run?.weekRule) || null;
}

/**
 * The case whose own rule (caseRules.js, N26) its opening page prints, in
 * the week's panel under its own kicker (WeekRulePanel.jsx); null on the
 * case's later pages, in a case with none, in a story case and in a season
 * that carries a week's rule (`caseRuleFor`), whose panel is the week's.
 */
export function getBriefingCaseRuleCase(node, nodeId, run) {
  return (opensCase(node, nodeId) && caseRuleFor(node.caseId, run) && node.caseId) || null;
}
