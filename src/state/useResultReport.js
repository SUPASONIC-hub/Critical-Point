import { useMemo, useState, useSyncExternalStore } from "react";

import { SAVE_SCHEMA_VERSION } from "../appConfig.js";
import { getRankingIntegrity } from "../advancedSystems.js";
import {
  getAftermath,
  getAuthorityReview,
  getEndingAtmosphere,
  getEndingPreview,
  getFailureCause,
  getOriginEndingVariant,
  getPlayReport,
  getRankingComparison,
  getReplayDiagnostics,
  getTelemetryDashboardSnapshot,
} from "../runtimeSystems.js";
import { COLLAPSED_SEASON_MARK, getCollapseToll, getFailureRecovery } from "../featurePack.js";
import { caseAftermathNodeId, nodes, seasonCasesBase, triggerLabels } from "../gameData.js";
import { createCaseSummary, getCaseOutcome, getEndingVariant, getFinaleOutcome, getOutcomeCarryover, getOutcomeChoiceId, getSeasonStrain } from "../gameLogic.js";
import { nearestEnding } from "../nearestEnding.js";
import { createLogicReport, getRankedLogicHold, hasBeatTableCase } from "../logicReport.js";
import { easyResourceLabels } from "../playerLanguage.js";
import { createAchievementBadges, createEndingProfile, createScoreBreakdown, createSeasonStandingReadout, describeDecisionPace, FIRST_HOUR_MIRROR_CASE, getDecisionPace } from "../viewModels/reportViewModels.js";
import { createCompletedCaseResultList } from "../viewModels/introViewModel.js";
import { describeCaseChange, describeCaseShock } from "../gauntlet/tableReadout.js";
import { getRouteMarker } from "./savedState.js";
import { getCaseComparison, getSeasonCard } from "./secondSeason.js";
import { getWeekRule } from "../gauntlet/weeklyRules.js";
import { useLogicStanding } from "./useLogicStanding.js";
import { useScreenTabTitle } from "./tabTitle.js";
import { readResultTabTitle } from "./resultTabTitle.js";
import { useSceneMood } from "./sceneMood.js";
import { getTelemetryStats, subscribeTelemetryStats } from "../telemetry.js";
import { getOutcomeTone } from "../plateStory.js";
import { getAnalystTitleRise, getAnalystTitleStep } from "../analystTitle.js";
import { fill } from "../locale.js";
import reportLinesCopy from "../copy/reportLines.js";

// The rank's line, the bridge and the feedback questions (src/copy/reportLines.js); the tab's title is resultTabTitle.js's.
const { rankLines: RANK_LINES, bridge: BRIDGE, feedback: FEEDBACK } = reportLinesCopy;

/**
 * The copy the report prints around the numbers: the season so far, the rank's
 * one line, the score's parts, the badges and the three feedback questions.
 * They sat at the bottom of the runtime's body and were rebuilt on every render
 * of every scene.
 */
function useReportCopy({ caseResults, gameplayStats, log, nextCaseSignal, result, riskTier }) {
  const seasonJourney = useMemo(
    () =>
      createCompletedCaseResultList(caseResults).map((caseItem) => ({
        ...caseItem,
        outcome: getCaseOutcome({ caseId: caseItem.id, choiceId: caseItem.result.outcomeChoiceId }),
        carryover: getOutcomeCarryover({ caseId: caseItem.id, choiceId: caseItem.result.outcomeChoiceId }),
      })),
    [caseResults],
  );
  return useMemo(() => {
    const {
      challengeClearCount, cognitionScore, consistencyScore, currentChallengeStreak, exploitPenalty,
      momentumScore, momentumTier, pressureAdaptScore, rank, readingScore, reducedRiskCount, reflectionScore, rhythmScore,
    } = gameplayStats;
    const primaryTrigger = triggerLabels[result.primary[0]];
    return {
      seasonJourney,
      resultRank: rank,
      rankLine: RANK_LINES[rank] ?? reportLinesCopy.rankLineFallback,
      resultBridge: result.longestDecision
        ? fill(BRIDGE.longest, { trigger: primaryTrigger, title: result.longestDecision.title })
        : fill(BRIDGE.plain, { trigger: primaryTrigger }),
      scoreBreakdown: createScoreBreakdown({ cognitionScore, consistencyScore, exploitPenalty, pressureAdaptScore, readingScore, reflectionScore, rhythmScore }),
      achievementBadges: createAchievementBadges({
        challengeClearCount,
        currentChallengeStreak,
        // Only saves from before the flow surge was retired carry one.
        flowSurgeCount: log.filter((entry) => entry.flowSurge).length,
        momentumScore,
        momentumTier,
        reducedRiskCount,
        result,
        riskTier,
      }),
      feedbackPrompts: [
        fill(FEEDBACK.longest, { title: result.longestDecision?.title ?? FEEDBACK.longestFallback }),
        result.reframeCount > 0 ? FEEDBACK.reframed : FEEDBACK.notReframed,
        nextCaseSignal ? fill(FEEDBACK.nextCase, { title: nextCaseSignal.title }) : FEEDBACK.finale,
      ],
    };
  }, [gameplayStats, log, nextCaseSignal, result, riskTier, seasonJourney]);
}

/**
 * Everything the closing report reads, derived in one place.
 *
 * These are pure functions of the run: the case summary, which of the nine
 * endings the season earned, the sentences written around that ending, and the
 * diagnostics printed beside them. They sat inline in `GameRuntime` among the
 * play-screen derivations, where nothing distinguished the values a result
 * screen needs from the values a scene needs, and the file grew past the point
 * where that could be read off it.
 *
 * The hook is called on every render, not only on a result: `progress` and the
 * screen-reader line on the play screen read `result` too.
 */
export function useResultReport({
  authorityState,
  caseResults,
  cognition,
  currentCase,
  discoveredClues,
  fallbackCaseId,
  // Whether this device has finished a season (NEW GAME+ open), for the record title (analystTitle.js).
  finishedSeason = false,
  gameplayStats,
  localErrorEntries,
  localRankingRows,
  log,
  nextCaseSignal,
  operatorOrigin,
  operatorProfile,
  pendingTelemetry,
  resolvedNodeId,
  resources,
  riskTier,
  runId,
  secondSeason = null,
  tabScreen,
  weekRule = null,
  triggers,
}) {
  const telemetryStats = useSyncExternalStore(subscribeTelemetryStats, getTelemetryStats, getTelemetryStats);
  // `decisionPaceLine` is the report's alone: the summary a case stores is
  // written by useChoiceCommit, so a save carries no new key.
  const result = useMemo(
    () => ({
      ...createCaseSummary(triggers, cognition, log, {
        resources,
        schemaVersion: SAVE_SCHEMA_VERSION,
        includeLongestDecision: true,
      }),
      decisionPaceLine: describeDecisionPace(getDecisionPace(log)),
    }),
    [triggers, cognition, log, resources],
  );
  // The season as `check:endings` replays it: the case summaries so far
  // (the closing case's included once it has closed) and the run's own log.
  const seasonStrain = useMemo(() => getSeasonStrain(caseResults), [caseResults]);
  const endingVariant = useMemo(
    () => getEndingVariant({ resources, discoveredClues, log, ...seasonStrain }),
    [discoveredClues, log, resources, seasonStrain],
  );
  // What the ruling read: the standing the season's cases closed on on average,
  // or the last case's when no summary carries one.
  const standing = seasonStrain.seasonResources ?? resources;
  // The same season against the collapse gate, for the line each report prints
  // and the cases a collapse offers to play again (reportViewModels.js). It is
  // handed the mean closing standing and the ending, for the held line (C3),
  // and on the finale its last answer and the nearest other ending (C3-4, C2-1).
  const seasonStanding = useMemo(() => {
    const finale = currentCase === "final" ? getFinaleOutcome(log) : null;
    const nearest = currentCase === "final" ? nearestEnding({ resources, discoveredClues, log, ...seasonStrain, endingId: endingVariant.id }) : null;
    return createSeasonStandingReadout({ caseResults, resources, cases: seasonCasesBase, closing: seasonStrain.seasonResources, endingId: endingVariant.id, finale, nearest, mirror: currentCase === FIRST_HOUR_MIRROR_CASE, signs: seasonStrain, caseId: currentCase });
  }, [caseResults, currentCase, discoveredClues, log, resources, seasonStrain, endingVariant.id]);
  const rankingComparison = useMemo(() => getRankingComparison(result), [result]);
  // The season's logic panel, from the stored summaries: `result` above is made
  // without `replayOf`, so it is not what a replayed case keeps (logicReport.js).
  // Its rank is asked for once the finale has closed, and only for a season the ranking takes.
  // C1-1: the record title the result announces when this case raised it. The
  // step is held as it stood while the case was played; the result compares the
  // step the closed case reached with it (getAnalystTitleRise). A page opened
  // straight onto a result holds that result's own step, so it announces nothing.
  const titleStep = getAnalystTitleStep({ currentCase, caseResults, finishedSeason });
  const [playedTitleStep, setPlayedTitleStep] = useState(titleStep);
  if (tabScreen === "play" && playedTitleStep !== titleStep) setPlayedTitleStep(titleStep);
  const titleRise = tabScreen === "result" ? getAnalystTitleRise(playedTitleStep, titleStep) : "";
  const rankedHold = useMemo(() => (currentCase === "final" && caseResults.final ? getRankedLogicHold(caseResults) : null), [caseResults, currentCase]);
  const logicStanding = useLogicStanding(rankedHold);
  const logicReport = useMemo(() => createLogicReport({ caseResults, cases: seasonCasesBase, standing: logicStanding }), [caseResults, logicStanding]);
  const routeTimeline = useMemo(
    () =>
      log
        .filter((entry) => entry && typeof entry === "object" && !entry.isSystemEvent)
        .map((entry, index) => ({ ...entry, index, marker: getRouteMarker(entry) })),
    [log],
  );

  const finalEndingEntry = [...log].reverse().find((entry) => entry.nodeId === "f_choice");
  const finalAftermathEntry = [...log].reverse().find((entry) => entry.nodeId === "f_aftershock");
  // Every case closes on its own aftermath scene, and its id carries the case's
  // node prefix (`p1`, `c1`, `f`), never the case id itself.
  const outcomeNodeId = caseAftermathNodeId(currentCase);
  const outcomeEntry = [...log].reverse().find((entry) => entry.nodeId === outcomeNodeId);

  const reportCopy = useReportCopy({ caseResults, gameplayStats, log, nextCaseSignal, result, riskTier });
  const outcomeChoiceId = getOutcomeChoiceId(outcomeEntry?.choiceId, nodes[outcomeNodeId]);
  const closedOutcome = getCaseOutcome({ caseId: currentCase, choiceId: outcomeChoiceId });
  // A NEW GAME+ season's case result also says how the season before closed
  // it (`past`, secondSeason.js), on the object the screen already prints.
  const pastLine = getCaseComparison(secondSeason?.results, currentCase, closedOutcome);
  // The case's last room, printed at the top of its result in the light the
  // case closed on (2026-11-02, F): the aftermath scene, or the last scene the
  // log reached when the case closed before it. It rides on the outcome so the
  // view's bag gains no field (check:runtime-budget).
  const sceneNodeId = outcomeEntry ? outcomeNodeId : [...log].reverse().find((entry) => nodes[entry?.nodeId])?.nodeId;
  const scene = sceneNodeId && nodes[sceneNodeId]
    ? {
      node: nodes[sceneNodeId],
      nodeId: sceneNodeId,
      tone: getOutcomeTone(getOutcomeCarryover({ caseId: currentCase, choiceId: outcomeChoiceId }), { failure: currentCase === "final" && endingVariant.failure }),
    }
    : null;
  // MARKET SHOCK's line (c2 follow-up) rides on the outcome too: no new field in the view's bag.
  const shockLine = describeCaseShock(log);
  const caseOutcome = { ...closedOutcome, ...(pastLine ? { past: pastLine } : {}), ...(shockLine ? { shock: shockLine } : {}), scene };
  // The tab on a result (resultTabTitle.js, 개선 포인트 A3): the season's ending
  // by its name in the page's language, a case by the ending it closed on.
  const resultTabTitle = readResultTabTitle({ currentCase, endingVariant, caseTag: caseOutcome.tag });
  useScreenTabTitle(tabScreen, tabScreen === "result" ? resultTabTitle : null);
  // The page's mood (src/mood.js): the shown scene's on the table, neutral on
  // every other screen. The scene carries it from its case's file.
  useSceneMood(tabScreen === "play" ? nodes[resolvedNodeId]?.mood : "neutral");

  return {
    ...reportCopy,
    result,
    endingVariant,
    // The title line rides on the standing the outcome panel prints (the result view's fields are budgeted).
    seasonStanding: titleRise ? { ...seasonStanding, titleRise } : seasonStanding,
    rankingComparison,
    logicReport,
    // For the page before the finale (`getSeasonRecordNotice`).
    beatSeason: hasBeatTableCase(caseResults),
    routeTimeline,
    // The six resources across the case just closed, for the archive's resource panel.
    caseChange: describeCaseChange(log, easyResourceLabels),
    finalEndingEntry,
    finalAftermathEntry,
    endingPreview: { ...getEndingPreview(endingVariant), rationale: [
      `${easyResourceLabels.trust} ${standing.trust ?? 0}`,
      `${easyResourceLabels.legitimacy} ${standing.legitimacy ?? 0}`,
      `${easyResourceLabels.capital} ${standing.capital ?? 0}`,
      fill(reportLinesCopy.rationaleClues, { count: discoveredClues.length }),
    ] },
    failureRecovery: getFailureRecovery(endingVariant, resources),
    // A collapse also says what it cost (getCollapseToll, featurePack.js), and
    // the result card is handed the ending with the season's mark on its label
    // (`cardEnding`), so the card's chunk prints it without a byte of its own.
    endingCause: endingVariant.failure ? {
      ...getFailureCause(endingVariant, resources),
      toll: getCollapseToll({ caseResults, resources, cases: seasonCasesBase }),
      cardEnding: { ...endingVariant, label: `${endingVariant.label} · ${COLLAPSED_SEASON_MARK}` },
    } : null,
    endingAtmosphere: getEndingAtmosphere(endingVariant.id),
    originEndingVariant: getOriginEndingVariant(operatorOrigin, endingVariant.id),
    aftermath: getAftermath(endingVariant.id, operatorOrigin),
    playReport: getPlayReport(result, log),
    telemetryDashboard: getTelemetryDashboardSnapshot({
      errors: localErrorEntries,
      pending: pendingTelemetry,
      rankings: localRankingRows,
      caseResults,
    }),
    telemetryStats,
    authorityReview: getAuthorityReview(operatorProfile, authorityState.level, result),
    rankingIntegrity: getRankingIntegrity({
      runId,
      completedAt: result.completedAt ?? new Date().toISOString(),
      summary: result,
    }),
    replayDiagnostics: getReplayDiagnostics({
      runId,
      caseId: fallbackCaseId,
      nodeId: resolvedNodeId,
      choiceId: log.at(-1)?.choiceId,
      pending: pendingTelemetry.length,
    }),
    caseOutcome,
    // E-5: the season's number on the result card and its shared line (secondSeason.js).
    seasonCard: getSeasonCard({ secondSeason, pastEndingName: getEndingPreview({ id: secondSeason?.before?.endingId })?.label, weekRuleLabel: getWeekRule(weekRule)?.label }),
    endingProfile: createEndingProfile({ finalEndingEntry }),
  };
}
