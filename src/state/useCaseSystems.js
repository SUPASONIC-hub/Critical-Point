import { useMemo } from "react";

import { getSeasonGoals } from "../advancedSystems.js";
import { harmGateFor, readCollapseTally } from "../seasonStanding.js";
import { getBalanceSignals, getDelayedConsequences } from "../runtimeSystems.js";
import { getAchievementProgress, getOperationsSnapshot, getOperatorReveal } from "../featurePack.js";
import { getCasesOpened } from "../gameLogic.js";
import { createAuthorityState } from "../viewModels/sceneViewModels.js";

/**
 * The world the run has produced, derived in one place.
 *
 * Evidence, authority, the season's goals and the operations snapshot are all
 * pure functions of the same few pieces of run state, and they sat as a long
 * run of consecutive statements in the middle of `GameRuntime` between the
 * scene derivations above them and the decision machinery below.
 *
 * This returned thirty-six fields until 2026-09-16 and `GameRuntime`
 * destructured nine of them: the other twenty-seven -- a relationship graph,
 * hypothesis actions, investigation targets, a mid-boss, an evidence repair
 * puzzle, a chapter transfer record -- were computed on every render of every
 * scene and dropped on the floor, because no screen had ever been wired to
 * read them. They are in the history if the game ever wants them back.
 */
export function useCaseSystems({
  caseId,
  caseResults,
  completedCases,
  discoveredClues,
  localErrorEntries,
  localRankingRows,
  log,
  operatorOrigin,
  pendingTelemetry,
  resources,
}) {
  const delayedConsequences = useMemo(() => getDelayedConsequences(caseResults), [caseResults]);
  // 17-a: PROTECT SEASON quotes the harm door this season reads (its closed cases carry the wall week's stamp).
  const wallWeek = useMemo(() => readCollapseTally(Object.values(caseResults ?? {}).filter(Boolean)).seasonWallWeek, [caseResults]);
  const seasonGoals = getSeasonGoals(harmGateFor(wallWeek));
  const balanceSignals = useMemo(() => getBalanceSignals(log), [log]);
  // The authority gate asks for a share of the cases opened so far, so every
  // reader of it -- the badge, the table, the commit -- passes the same count.
  const casesOpened = getCasesOpened(caseId);
  const authorityState = useMemo(
    () =>
      createAuthorityState({
        casesOpened,
        evidence: discoveredClues.length,
        legitimacy: resources.legitimacy ?? 0,
        operatorOrigin,
        trust: resources.trust ?? 0,
      }),
    [casesOpened, discoveredClues.length, operatorOrigin, resources.legitimacy, resources.trust],
  );
  const clueCount = discoveredClues.length;
  const operatorReveal = getOperatorReveal({ origin: operatorOrigin, completedCases, caseResults });
  const achievementProgress = getAchievementProgress({ log, completedCases, caseResults });
  const operationsSnapshot = getOperationsSnapshot({
    errors: localErrorEntries,
    pending: pendingTelemetry,
    rankings: localRankingRows,
    caseResults,
  });

  return {
    achievementProgress,
    authorityState,
    balanceSignals,
    casesOpened,
    clueCount,
    delayedConsequences,
    operationsSnapshot,
    operatorReveal,
    seasonGoals,
  };
}
