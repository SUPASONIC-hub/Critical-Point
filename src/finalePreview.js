import { createCaseSummary, getDiscoveryClue, getEndingVariant, getSeasonStrain } from "./gameLogic.js";
import { applyGauntletEffect, BUST_EFFECT, GAUGE_MAX } from "./gauntlet/gauntletEngine.js";
import { applySceneEffect } from "./sceneEffect.js";

/**
 * 9-b 마지막 답 미리보기 (게임성 9차, 2026-11-30, the user's 3안): on the
 * finale's last scene (`f_aftershock`) each answer's card says which ending
 * the season closes on if it is picked. Display only. It closes the season
 * the way the commit closes it (useChoiceCommit.js): the answer's entry on the
 * log, the final case's summary drafted from that log (`createCaseSummary`),
 * the season read with it (`getSeasonStrain(caseResults, draft)`) and ruled
 * on (`getEndingVariant`, which weighs the answer, G40). No rule moves:
 * check:endings never calls this.
 *
 * The table still plays the answer, so what it lands with is not known yet.
 * Each answer is closed three ways -- cashed flat (heat 0, the card as it is
 * written), cashed at the top of the heat with the case's record opened, and
 * bust -- and the preview names the flat one. `steady` says the three agree:
 * whatever the table does, the answer closes on that ending.
 */

export const FINALE_PREVIEW_NODE = "f_aftershock";
const ANSWER_ID = /^f_after_(witness|control|burn)$/;

/**
 * The ending the season closes on with `entry` -- the finale's answer as it
 * landed -- as the last line of its log. `season` is the run as it stands on
 * the answer's scene, before the answer.
 */
export function endingIfClosed(season, entry) {
  const { caseResults = {}, discoveredClues = [], log = [], triggers = {}, cognition = {} } = season ?? {};
  const nextLog = [...log, entry];
  const clues = entry.clue ? [...discoveredClues, entry.clue] : discoveredClues;
  const draft = createCaseSummary(triggers, cognition, nextLog, { resources: entry.resourcesAfter });
  return getEndingVariant({ resources: entry.resourcesAfter, discoveredClues: clues, log: nextLog, ...getSeasonStrain(caseResults, draft) });
}

/** The answer's log entry under one of the three closes ("flat", "high", "bust"). */
export function landAnswer(season, card, close = "flat") {
  const { resources = {}, discoveredClues = [], log = [] } = season ?? {};
  const busted = close === "bust";
  const gauge = close === "high" ? GAUGE_MAX : 0;
  const own = close === "high" ? getDiscoveryClue({ currentCase: "final", challengeMatch: true, riskDelta: 2, logLength: Math.max(1, log.length) }) : null;
  const clue = own && !discoveredClues.some((found) => (found?.id ?? found) === own.id) ? own : null;
  const priced = applyGauntletEffect(card.effect ?? {}, { outcome: busted ? "bust" : "cash", gauge });
  const extra = busted ? BUST_EFFECT : clue ? { legitimacy: 2, fatigue: -1 } : {};
  const merged = { ...priced };
  for (const [key, value] of Object.entries(extra)) merged[key] = (merged[key] ?? 0) + value;
  const multiplier = busted ? 0 : 1;
  const { effect, resources: after } = applySceneEffect(resources, merged, multiplier);
  return {
    nodeId: FINALE_PREVIEW_NODE,
    caseId: "final",
    choiceId: card.id,
    choice: card.label,
    reframe: false,
    effect,
    cognition: card.cognition ?? {},
    clue,
    threshold: { state: busted ? "bust" : "cash", busted, potMultiplier: multiplier, pushes: 0 },
    resourcesBefore: resources,
    resourcesAfter: after,
  };
}

/**
 * Each answer's ending, by card id: `{ endingId, label, failure, steady }`.
 * Empty off the answer's scene.
 *
 * @param {{ nodeId?: string, cards?: any[], caseResults?: object, resources?: object, discoveredClues?: any[], log?: any[] }} season
 */
export function previewFinaleAnswers(season = {}) {
  if (season?.nodeId !== FINALE_PREVIEW_NODE) return {};
  const answers = {};
  for (const card of season.cards ?? []) {
    if (!ANSWER_ID.test(card?.id ?? "")) continue;
    const flat = endingIfClosed(season, landAnswer(season, card, "flat"));
    const high = endingIfClosed(season, landAnswer(season, card, "high"));
    const bust = endingIfClosed(season, landAnswer(season, card, "bust"));
    answers[card.id] = { endingId: flat.id, label: flat.label, failure: flat.failure === true, steady: flat.id === high.id && flat.id === bust.id };
  }
  return answers;
}
