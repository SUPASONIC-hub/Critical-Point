import { getCharacterProfile } from "../gameDialogue.js";
import { getAuthorityProfile } from "../runtimeSystems.js";
import { AUTHORITY_THRESHOLDS, getAuthorityClueThresholds, getAuthorityLevel } from "../gameLogic.js";
import { easyResourceLabels, subjectParticle } from "../playerLanguage.js";
import { fill, roleName } from "../locale.js";
import briefingCopy from "../copy/briefing.js";
import { storyJustClosedBefore } from "../sideCases.js";
import runLines, { SOURCE_CARD_LABELS } from "../copy/runLines.js";

const { authority: authorityCopy, bonus: bonusCopy, inherited: inheritedCopy, challenge: challengeCopy } = briefingCopy.scene;

/**
 * Derived scene state. Each of these reads a handful of run values and returns
 * the copy the play screen shows; none of them touch component state, so they
 * live here rather than in the middle of AppContent's render.
 */

// The scene knows its case (the graph build stamps it), and who someone is
// depends on the case: see `getCharacterProfile`.
export function createSpeakerProfile({ node }) {
  const profile = getCharacterProfile(node?.speaker, node?.caseId) ?? { ...briefingCopy.scene.stockProfile };
  // The role in the page's language; the same object on a Korean page.
  const role = roleName(profile.role);
  return role === profile.role ? profile : { ...profile, role };
}

/**
 * The label of a card the runtime deals itself (GameRuntime's adaptive and
 * relationship cards), in the page's language. Off a Korean page it keeps its
 * Korean label as `sourceLabel`, as a scene's card does (src/locales/overlay.js),
 * so the observer reads the same card in every language.
 */
export function runtimeCardLabel(key) {
  const label = runLines.cards[key];
  return label === SOURCE_CARD_LABELS[key] ? { label } : { label, sourceLabel: SOURCE_CARD_LABELS[key] };
}

export function createAuthorityState({ casesOpened = 0, evidence, legitimacy, operatorOrigin, trust }) {
  const level = getAuthorityLevel({ clueCount: evidence, legitimacy, trust, casesOpened });
  const authorityProfile = getAuthorityProfile(operatorOrigin, level);
  // The clue counts the gate asks for grow with the cases opened; quote those.
  const { oversightLegitimacy, fieldTrust } = AUTHORITY_THRESHOLDS;
  const { oversightClues, fieldClues } = getAuthorityClueThresholds(casesOpened);
  return {
    level,
    evidence,
    permissions: authorityProfile.permissions,
    origin: authorityProfile,
    locked: level === "OBSERVER"
      ? fill(authorityCopy.observer, { clues: fieldClues, trust: easyResourceLabels.trust, value: fieldTrust, particle: subjectParticle(String(fieldTrust)) })
      : level === "FIELD ACCESS"
        ? fill(authorityCopy.field, { legitimacy: easyResourceLabels.legitimacy, value: oversightLegitimacy, clues: oversightClues })
        : authorityCopy.oversight,
  };
}

export function createActiveBonus({ currentAverageResponseTime, currentChallengeStreak, reframeCombo, log }) {
  // The entry's title "CRISIS PROTOCOL", `streakReward`, `instinctSurge` and
  // `auditSurge` were read here first. No commit writes any of them, so those
  // four branches never ran.
  // The hand's line; an entry logged before 2026-10-11 holds it as `tempoBonus`.
  return (log.at(-1)?.handLine ?? log.at(-1)?.tempoBonus)
    ? "QUICK READ"
    : reframeCombo >= 2
      ? bonusCopy.reframe
      : currentChallengeStreak >= 2
        ? bonusCopy.challenge
        : currentAverageResponseTime >= 20
          ? bonusCopy.deliberate
          : log.length >= 3
            ? bonusCopy.run
            : bonusCopy.waiting;
}

// G38 (RULES_MARK 11): what 유지비 took as this case opened, for the case file's line; G44 (13): and the 운영비, tagged "operating".
// 10-a: with `caseId` and `caseResults`, the story between cases played just before the case too (withSideEcho).
export function withOpeningCosts(narrativeSpine, openingLegacy, caseId = null, caseResults = null) {
  if (caseId) return withSideEcho(withOpeningCosts(narrativeSpine, openingLegacy), caseId, caseResults);
  if (!openingLegacy?.upkeep && !openingLegacy?.operating) return narrativeSpine;
  const operating = openingLegacy.operating ? [[...openingLegacy.operating, "operating"]] : [];
  return { ...narrativeSpine, upkeep: [...(openingLegacy.upkeep ?? []), ...operating] };
}

// 10-a (12-01): the story between cases played just before this case
// (sideCases.storyJustClosedBefore), for its first briefing and draft; the
// spine as it was when there is none. The record is read once per case and
// case rows (the last answer is kept), not at every render of the table.
let lastEcho = { caseId: undefined, caseResults: undefined, sideEcho: null };
export function withSideEcho(narrativeSpine, caseId, caseResults, read = storyJustClosedBefore) {
  if (lastEcho.caseId !== caseId || lastEcho.caseResults !== caseResults || lastEcho.read !== read) {
    lastEcho = { caseId, caseResults, read, sideEcho: read(caseId, { caseResults }) };
  }
  const { sideEcho } = lastEcho;
  return sideEcho ? { ...narrativeSpine, sideEcho } : narrativeSpine;
}

export function createInheritedChallenge({ isOpeningNode, openingLegacy }) {
  return openingLegacy && isOpeningNode
    ? (openingLegacy.continuityChallenge ?? {
        id:
          openingLegacy.label === "CLEAR SIGNAL"
            ? "protect-trust"
            : openingLegacy.label === "OPEN WOUND"
              ? "repair-legitimacy"
              : openingLegacy.label === "UNFINISHED COST"
                ? "lower-risk"
                : "find-cost",
        ...(openingLegacy.label === "CLEAR SIGNAL"
          ? inheritedCopy.clearSignal
          : openingLegacy.label === "OPEN WOUND"
            ? inheritedCopy.openWound
            : openingLegacy.label === "UNFINISHED COST"
              ? inheritedCopy.unfinishedCost
              : inheritedCopy.other),
      })
    : null;
}

export function createSceneChallenge({ reframeChoice, reframeCombo, inheritedChallenge, node, riskPressure }) {
  return inheritedChallenge ??
  (riskPressure >= 35
    ? {
        id: "lower-risk",
        ...challengeCopy.lowerRisk,
      }
    : reframeCombo === 0 && reframeChoice
      ? {
          id: "use-reframe",
          ...challengeCopy.useReframe,
        }
      : (node?.triggers ?? []).includes("competition")
        ? {
            id: "avoid-risk",
            ...challengeCopy.avoidRisk,
          }
        : {
            id: "find-cost",
            ...challengeCopy.findCost,
          });
}
