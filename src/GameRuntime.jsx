import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createRunId,
  debugToolsEnabled,
  DEBUG_RENDER_CRASH_KEY,
  ERROR_LOG_STORAGE_KEY,
  formatSaveTime,
  OPERATOR_ORIGIN_KEY,
  normalizeFeedback,
  parseErrorLog,
  parseRecoverySlots,
  readStoredValue,
  RECOVERY_CENTER_STORAGE_KEY,
  SAVE_SLOT_STORAGE_KEY,
  STORAGE_KEY,
  writeStoredValue,
} from "./appConfig.js";
import {
  CASE_RESULT_NODES,
  CASE_SEQUENCE,
  CASE_START_NODES,
  SEASON_ENTRY_CASE,
  SEASON_ENTRY_NODE,
  caseAftermathNodeId,
  caseOpeningRoutes,
  nodeOrders,
  nodes,
  getContinuityMemoryChoice,
  getCaseRouteLength,
  getNodeRouteIndex,
  seasonCasesBase,
  triggerLabels,
} from "./gameData.js";
import {
  getLeadChoice,
  detectPrivacySignals,
} from "./gameLogic.js";
import {
  getSessionId,
  getSessionCode,
  checkTelemetryHealth,
  getTelemetryStats,
  telemetryEnabled,
} from "./telemetry.js";
import { getLeaderboardHeadline } from "./ranking.js";
import { simplifyPlayerText } from "./playerLanguage.js";
import { GAME_TITLE } from "./appCopy.js";
import { AdaptiveMusic } from "./components/AdaptiveMusic.jsx";
import { revealOutcome } from "./components/musicScore.js";
import { LazyScreen } from "./components/LazyScreen.jsx";
import { confirmAction } from "./state/confirmAction.js";
import noticesCopy from "./copy/notices.js";
import { fill } from "./locale.js";
import { focusSceneTitle } from "./state/sceneFocus.js";
import { useRunState } from "./state/useRunState.js";
import { createChoiceReaders } from "./state/useDecision.js";
import { useChoiceCommit } from "./state/useChoiceCommit.js";
import { useRunReadout } from "./state/useRunReadout.js";
import { clearRunStorage, logStorageResetFailure } from "./state/runStorageReset.js";
import { buyActRecord, normalizeRunState, signCase } from "./gauntlet/gauntletEngine.js";
import { useRelicTable } from "./gauntlet/useRelicTable.js";
import { useTelemetryQueue } from "./state/useTelemetryQueue.js";
import { useAppPersistence } from "./state/useAppPersistence.js";
import { useLocalRanking } from "./state/useLocalRanking.js";
import { useLeaderboard } from "./state/useLeaderboard.js";
import { useBoard } from "./state/useBoard.js";
import { buildPlaytestExport, downloadJson } from "./state/playtestExport.js";
import { createClipboardActions, useClipboardStatus } from "./state/useClipboardStatus.js";
import { createFeedbackActions, useFeedbackStatus } from "./state/useFeedback.js";
import { useEndingSequence } from "./state/useEndingSequence.js";
import { useStableEvent } from "./state/useStableEvent.js";
import { useCaseSystems } from "./state/useCaseSystems.js";
import { useResultReport } from "./state/useResultReport.js";
import { useRuntimeSavedState } from "./state/useRuntimeSavedState.js";
import { useWindowSuspension } from "./state/useWindowSuspension.js";
import { usePendingTelemetryRef, useRuntimeChoiceShortcuts, useRuntimeOverlayShortcuts } from "./state/useRuntimeShortcuts.js";
import { useOverlayScreens } from "./state/useOverlayScreens.js";
import { useRuntimeErrorCapture } from "./state/useRuntimeErrorCapture.js";
import { useNewGamePlus } from "./state/useNewGamePlus.js";
import { createRunLifecycle } from "./state/runLifecycle.js";
import { withEnteredClock } from "./state/caseRoutes.js";
import { resourceMeta } from "./appCopy.js";
import { getNextCaseSignal } from "./caseCopy.js";
import { createPlayView } from "./viewModels/playViewModel.js";
import { createResultViewModel } from "./viewModels/resultViewModel.js";
import { createIntroViewModel } from "./viewModels/introViewModel.js";
import { useRuntimeRenderers } from "./viewModels/runtimeRenderers.jsx";
import * as sceneViewModels from "./viewModels/sceneViewModels.js";
import * as seasonViewModels from "./viewModels/seasonViewModels.js";
import { getSpeakerPortrait } from "./speakerPortraits.js";
import { getOperatorProfile, getOperatorProfiles } from "./advancedSystems.js";
import { loadedChunk } from "./state/chunkReload.js";
import { whenCaseReady } from "./state/caseArrival.js";
import { retryableLazy } from "./state/retryableLazy.js";
export { prepareGameRuntime } from "./state/caseArrival.js";
export { sideCaseKit } from "./state/sideCaseKit.js";
// The shell has the 결말 도감 written again in the page's language through it (AppContent, advancedSystems.isStaleBook).
export { refreshSeasonRecord } from "./state/useNewGamePlus.js";

const RankingScreen = retryableLazy(() => import("./screens/RankingScreen.jsx").then(loadedChunk).then(({ RankingScreen }) => ({ default: RankingScreen })));
const BoardScreen = retryableLazy(() => import("./screens/BoardScreen.jsx").then(loadedChunk).then(({ BoardScreen }) => ({ default: BoardScreen })));
const IntroScreen = retryableLazy(() => import("./screens/IntroScreen.jsx").then(loadedChunk).then(({ IntroScreen }) => ({ default: IntroScreen })));
const ResultScreen = retryableLazy(() => import("./screens/ResultScreen.jsx").then(loadedChunk).then(({ ResultScreen }) => ({ default: ResultScreen })), "result");
const PlayScreen = retryableLazy(() => import("./screens/PlayScreen.jsx").then(loadedChunk).then(({ PlayScreen }) => ({ default: PlayScreen })));
const nowMs = () => Date.now();

// Save suppression has one owner, `AppContent`, which always passes both
// `onSuppressSaves` and `saveControls`. This file used to keep a second flag and
// a second pair of functions as defaults that no render path could reach.
export function GameRuntime({ onSuppressSaves, saveControls, initialStartState = null } = {}) {
  const persistSuppressed = useCallback(() => saveControls?.isSuppressed?.() ?? false, [saveControls]);

  const resumeRuntimeSaves = useCallback(() => {
    saveControls?.resume?.();
  }, [saveControls]);

  const { saved, recoverUnreadableSave } = useRuntimeSavedState(initialStartState);
  // The run: every field the save holds and the few kept beside them, with
  // what each transition does to each (state/runState.js).
  const { run, setters, patchRun } = useRunState(saved, () => ({
    runId: createRunId(),
    operatorOrigin: readStoredValue(OPERATOR_ORIGIN_KEY, "courier"),
    sessionId: getSessionId(),
    now: nowMs(),
    // Asked for by the last page (a reset that reloaded), or by a save that could not be read.
    openRecovery: recoverUnreadableSave || readStoredValue(RECOVERY_CENTER_STORAGE_KEY, "") === "1",
  }));
  const {
    runId, playerName, playStyle, openingLegacy, dataConsent, started, currentCase, completedCases,
    discoveredClues, caseResults, playtestFeedback, nodeId, resources, log, triggers, cognition,
    lastSavedAt, isPausedSave, pendingTelemetry, gauntletRun, staleSave, operatorOrigin, nodeEnteredAt,
    sessionId, decisionReveal, lastRecoveredError, showRecoveryCenter, showErrorLog,
  } = run;
  const {
    setPlayerName, setPlayStyle, setDataConsent, setStarted, setPlaytestFeedback, setPendingTelemetry,
    setLastSavedAt, setDecisionReveal, setLastRecoveredError, setShowRecoveryCenter, setShowErrorLog,
  } = setters;
  const sessionCode = useMemo(() => getSessionCode(sessionId), [sessionId]);
  const relicTable = useRelicTable();
  const { newGamePlusUnlocked, newGamePlusMemory, unlockNewGamePlus, rememberSeason, readSeasonCarry, seasonRecord, seasonComparison, secondSeason } = useNewGamePlus(
    saved, runId, gauntletRun?.veteran === true,
  );
  const { copyStatus, flashCopyStatus } = useClipboardStatus();
  const { feedbackStatus, setFeedbackStatus, isSubmittingFeedback, setIsSubmittingFeedback } = useFeedbackStatus(currentCase);
  const [saveStatus, setSaveStatus] = useState("");
  const [isRetryingTelemetry, setIsRetryingTelemetry] = useState(false);
  const { showRanking, showBoard, setShowRanking, setShowBoard } = useOverlayScreens();
  const { localRankingRows, appendLocalRankingRow, clearLocalRankingRows } = useLocalRanking();
  const [isOnline, setIsOnline] = useState(() => globalThis.navigator?.onLine !== false);
  const [telemetryStatus, setTelemetryStatus] = useState({
    tone: telemetryEnabled && isOnline ? "ready" : "local",
    text:
      !isOnline
        ? noticesCopy.telemetry.offline
        : telemetryEnabled
          ? noticesCopy.telemetry.remoteReady
          : noticesCopy.telemetry.local,
  });
  const [localErrorEntries, setLocalErrorEntries] = useState(() => {
    const rawErrorLog = readStoredValue(ERROR_LOG_STORAGE_KEY, "null");
    const localErrorLog = parseErrorLog(rawErrorLog);
    if (localErrorLog && rawErrorLog !== JSON.stringify(localErrorLog)) {
      writeStoredValue(ERROR_LOG_STORAGE_KEY, JSON.stringify(localErrorLog));
    }
    return Array.isArray(localErrorLog?.entries) ? localErrorLog.entries : [];
  });
  const [saveSlots, setSaveSlots] = useState(() => {
    const localSaveSlots = parseRecoverySlots(readStoredValue(SAVE_SLOT_STORAGE_KEY, "null"));
    return Array.isArray(localSaveSlots?.slots) ? localSaveSlots.slots : [];
  });
  const [telemetryHealth, setTelemetryHealth] = useState({ status: "idle", tables: [] });
  const [telemetryRetryInfo, setTelemetryRetryInfo] = useState({ attempt: 0, nextRetryAt: "" });
  const [debugCaseId, setDebugCaseId] = useState("case05");
  const [debugNodeId, setDebugNodeId] = useState("c5_start");
  const pendingTelemetryRef = usePendingTelemetryRef(saved);
  const telemetryRetryAttemptRef = useRef(0);
  const telemetryRetryTimerRef = useRef(null);
  const hadDecisionRevealRef = useRef(false);
  const decisionRevealRef = useRef(null);

  const {
    persist, applyRun, startFreshAfterRecovery, saveCurrentGame: saveRun, refreshLocalErrorLog, refreshSaveSlots,
    dismissRecoveryNotice, closeRecoveryCenter, clearLocalErrorLog, deleteSaveSlot, restoreSaveSlot, restoreSaveBackup,
  } = useAppPersistence({
    run,
    patchRun,
    refs: { pendingTelemetryRef },
    setters: { setSaveStatus, setLocalErrorEntries, setSaveSlots, setPendingTelemetry },
    config: {
      persistSuppressed, onSuppressSaves, onResumeSaves: resumeRuntimeSaves, formatSaveTime,
      debugErrorKey: DEBUG_RENDER_CRASH_KEY,
    },
  });

  const fallbackCaseId = seasonCasesBase.some((caseItem) => caseItem.id === currentCase)
    ? currentCase
    : SEASON_ENTRY_CASE;
  const operatorProfile = getOperatorProfile(operatorOrigin);
  function setOperatorOrigin(value) {
    const nextOrigin = getOperatorProfiles().some((profile) => profile.id === value) ? value : "courier";
    patchRun({ operatorOrigin: nextOrigin });
    writeStoredValue(OPERATOR_ORIGIN_KEY, nextOrigin);
  }
  const activeNodeOrder = nodeOrders[fallbackCaseId] ?? nodeOrders[SEASON_ENTRY_CASE];
  const debugNodeOptions = nodeOrders[debugCaseId] ?? nodeOrders.case05;
  const fallbackNodeId = activeNodeOrder[0] ?? SEASON_ENTRY_NODE;
  const resolvedNodeId = nodes[nodeId] ? nodeId : fallbackNodeId;
  const branchOpeningNodeIds = new Set([
    CASE_START_NODES[fallbackCaseId],
    ...Object.values(caseOpeningRoutes[fallbackCaseId] ?? {}),
  ]);
  const isOpeningNode = branchOpeningNodeIds.has(resolvedNodeId);
  const node = useMemo(() => withEnteredClock(nodes[resolvedNodeId] ?? nodes[SEASON_ENTRY_NODE], resolvedNodeId, log), [resolvedNodeId, log]); // 사건 글 Q4
  const isResult = Object.values(CASE_RESULT_NODES).includes(nodeId);
  const {
    endingStep,
    endingTwistIndex,
    endingQuietReady,
    nextParticipantMessage,
    setNextParticipantMessage,
    skipEndingQuietHold,
    advanceEndingStep,
    saveNextParticipantMessage,
    resetEndingSequence,
  } = useEndingSequence({ isResult, currentCase });
  const activeCaseMeta = seasonCasesBase.find((caseItem) => caseItem.id === currentCase);
  const speakerProfile = sceneViewModels.createSpeakerProfile({ node });
  const speakerPortrait = getSpeakerPortrait(node?.speaker); // unpainted speakers are drawn by SpeakerPortrait
  const localSeasonLeaderboardRow = useMemo(
    () =>
      caseResults.final && completedCases.includes("final")
        ? seasonViewModels.createSeasonLeaderboardRow({
            caseSummary: caseResults.final,
            title: secondSeason.rowTitle,
            completedCaseCount: completedCases.length,
            playerName,
            runId,
            sessionCode,
          })
        : null,
    [caseResults.final, completedCases, playerName, runId, sessionCode, secondSeason.rowTitle],
  );
  const {
    achievementProgress,
    authorityState,
    balanceSignals,
    casesOpened,
    clueCount,
    delayedConsequences,
    operationsSnapshot,
    operatorReveal,
    seasonGoals,
  } = useCaseSystems({
    caseId: fallbackCaseId,
    caseResults,
    completedCases,
    discoveredClues,
    localErrorEntries,
    localRankingRows,
    log,
    operatorOrigin,
    pendingTelemetry,
    resources,
  });
  const {
    counterfactualReport,
    currentAverageResponseTime,
    decisionFingerprint,
    decisionLedger,
    endingQuietLine,
    gameplayStats,
    gauntletSeed,
    narrativeSpine,
    observationLedger,
    observerPattern,
    reframeEntries,
    riskPressure,
    riskTier,
    silentFailureCount,
    tableRisk,
    unopenedBranchCount,
    unopenedClueCount,
    unopenedRecordCount,
  } = useRunReadout({
    log,
    resources,
    triggers,
    cognition,
    caseResults,
    node,
    currentCase,
    clueCount,
    discoveredClues,
    gauntletRun,
    runId,
    echo: run.echo,
    secondSeason,
    nodeId: resolvedNodeId,
    seedBase: started && !isResult ? `${runId}:${gauntletRun.windowIndex}:${resolvedNodeId}` : null,
    debugTools: debugToolsEnabled,
  });
  const currentCaseReframeCount = reframeEntries.filter(
    (entry) => entry.caseId === fallbackCaseId,
  ).length;
  const aftermathNodeId = caseAftermathNodeId(fallbackCaseId);
  const adaptiveChoiceUnlocked = resolvedNodeId === aftermathNodeId && currentCaseReframeCount >= 2;
  // The card the scene was written to lead with, wherever the deal put it.
  const leadChoice = getLeadChoice(node);
  const adaptiveChoice = useMemo(
    () =>
      adaptiveChoiceUnlocked
        ? {
            id: `${fallbackCaseId}_adaptive_reframe`,
            ...sceneViewModels.runtimeCardLabel("adaptive"),
            effect: { legitimacy: 7, trust: 5, fatigue: 4 },
            next: leadChoice?.next ?? "result",
            cognition: { reframing: 2, persistence: 1 },
            adaptive: true,
            requiredAuthority: "FIELD ACCESS",
          }
        : null,
    [adaptiveChoiceUnlocked, fallbackCaseId, leadChoice?.next],
  );
  const speakerRelationship = log.reduce(
    (score, entry) => score + (entry.speaker === node?.speaker ? 8 : entry.speaker ? -1 : 0),
    0,
  );
  const continuityMemoryChoice = useMemo(
    () => getContinuityMemoryChoice({ caseId: fallbackCaseId, nodeId: resolvedNodeId, caseResults }),
    [caseResults, fallbackCaseId, resolvedNodeId],
  );
  const relationshipChoice = !isResult && log.length >= 2 && speakerRelationship >= 16 && leadChoice
    ? {
        id: `${fallbackCaseId}_relationship_bridge`,
        ...sceneViewModels.runtimeCardLabel("relationship"),
        effect: { trust: 5, legitimacy: 2, fatigue: 2 },
        next: leadChoice.next,
        cognition: { inference: 1, reframing: 1 },
        branchId: "relationship-bridge",
        requiredAuthority: "FIELD ACCESS",
      }
    : null;
  const fixedChoices = [
    ...(node?.choices?.filter((choice) => choice.type !== "reframe") ?? []),
    ...(continuityMemoryChoice ? [continuityMemoryChoice] : []),
    ...(adaptiveChoice ? [adaptiveChoice] : []),
    ...(relationshipChoice ? [relationshipChoice] : []),
  ];
  const reframeChoice = node?.choices?.find((choice) => choice.type === "reframe");
  const {
    reframeCount: reframeCombo,
    reducedRiskCount,
    challengeClearCount,
    currentChallengeStreak,
    rhythmScore,
    cognitionScore,
    pressureAdaptScore,
    reflectionScore,
    consistencyScore,
    exploitPenalty,
    momentumScore,
    momentumTier,
  } = gameplayStats;
  const activeBonus = sceneViewModels.createActiveBonus({ currentAverageResponseTime, currentChallengeStreak, reframeCombo, log });
  const inheritedChallenge = useMemo(
    () => sceneViewModels.createInheritedChallenge({ isOpeningNode, openingLegacy }),
    [isOpeningNode, openingLegacy],
  );
  const sceneChallenge = sceneViewModels.createSceneChallenge({ reframeChoice, reframeCombo, inheritedChallenge, node, riskPressure });
  const choiceReaders = createChoiceReaders({
    sceneChallenge,
    resources,
    log,
    riskPressure,
    discoveredClues,
    currentCase,
    resourceMeta,
  });

  const formatRiskDelta = (value) =>
    value > 0 ? `+${value}` : value < 0 ? `${value}` : "";
  const currentFeedback = normalizeFeedback(playtestFeedback[currentCase]);
  const firstRenderRef = useRef(true);
  const sceneTitleRef = useRef(null);
  const introLandingRef = useRef(null);
  const hasResumableSave =
    !started &&
    currentCase &&
    nodeId &&
    (isPausedSave || Boolean(lastSavedAt && (log.length > 0 || completedCases.length > 0)));
  const localLeaderboardRows = useMemo(
    () => seasonViewModels.createLocalLeaderboardRows({ caseResults, localRankingRows, playerName, runId, seasonCasesBase, sessionCode }),
    [caseResults, localRankingRows, playerName, runId, sessionCode],
  );
  const nextCaseSignal = getNextCaseSignal(currentCase, log);
  const replaceQueueEvent = useStableEvent(replacePendingTelemetry);
  // Starting, opening, jumping, leaving and wiping the run: each an event the
  // run's definition answers with a patch, applied and saved in one step.
  const lifecycle = createRunLifecycle({
    run,
    applyRun,
    patchRun,
    isOnline,
    effects: {
      resetEndingSequence, setNextParticipantMessage, replacePendingTelemetry: replaceQueueEvent, clearLocalRankingRows,
      setLocalErrorEntries, setSaveSlots, setSaveStatus, setTelemetryStatus, onSuppressSaves,
      resumeRuntimeSaves,
    },
  });
  // The page going away, coming back, or being hidden; see useWindowSuspension.
  // One write per event, carrying everything that event changed.
  const suspension = useWindowSuspension({
    started,
    active: started && !isResult && !staleSave,
    getRun: () => gauntletRun,
    commit: ({ run: heldRun = null, pausedForMs = 0, paused } = {}) => {
      const patch = {};
      if (heldRun) patch.gauntletRun = heldRun;
      if (pausedForMs > 0) patch.nodeEnteredAt = nodeEnteredAt + pausedForMs;
      // A page going away is saved as paused and the run in memory is not
      // told: it is about to be gone, and a page that comes back says so below.
      const leaving = paused && !persistSuppressed() && readStoredValue(STORAGE_KEY, null) !== null;
      if (Object.keys(patch).length > 0 || leaving) applyRun(patch, { saveOnly: leaving ? { paused: true } : {} });
    },
    onPageShow: () => {
      applyRun({ isPausedSave: false });
    },
  });
  // Leaving on purpose keeps the table as it stands. A window that has closed
  // and is still on its slam has not been handed to the runtime yet: leaving
  // then would drop the verdict and bring the hold back as a bust, so the
  // table has to settle first.
  function saveCurrentGame(options = {}) {
    if (options.exit && suspension.isSettling()) {
      setSaveStatus(noticesCopy.run.settling);
      return null;
    }
    const suspendedRun = options.exit ? suspension.suspendNow() : null;
    return saveRun(suspendedRun ? { ...options, heldRun: suspendedRun } : options);
  }
  const { queueTelemetry, retryPendingTelemetry, scheduleTelemetryRetry } = useTelemetryQueue({
    pendingTelemetryRef,
    setPendingTelemetry,
    setTelemetryStatus,
    setIsRetryingTelemetry,
    setTelemetryRetryInfo,
    telemetryRetryTimerRef,
    isOnline,
    dataConsent,
    telemetryEnabled,
    isRetryingTelemetry,
    telemetryRetryAttemptRef,
    setSaveStatus,
    setLastSavedAt,
  });
  const { choose, isAdvancing, releaseAdvance, answerPulse } = useChoiceCommit({
    currentCase, fallbackCaseId, resolvedNodeId, node, resources, triggers, cognition, log,
    caseResults, completedCases, discoveredClues, gauntletRun, relicTable, riskPressure,
    sceneChallenge, nodeEnteredAt, currentCaseReframeCount, runId, sessionId, sessionCode,
    playerName, activeCaseMeta, dataConsent, staleSave, clueCount, casesOpened,
    readers: choiceReaders, applyRun, appendLocalRankingRow, queueTelemetry, setSaveStatus, setTelemetryStatus,
    onSeasonFinal: unlockNewGamePlus,
    seasonTitle: secondSeason.rowTitle,
  });
  const scheduleTelemetryRetryEvent = useStableEvent(scheduleTelemetryRetry);
  const refreshLocalErrorLogEvent = useStableEvent(refreshLocalErrorLog);
  const closeRecoveryCenterEvent = useStableEvent(closeRecoveryCenter);
  const saveCurrentGameEvent = useStableEvent(saveCurrentGame);
  const startCaseEvent = useStableEvent(startCase), openCaseEvent = useStableEvent(openCase);
  const resolveGauntletEvent = useStableEvent(resolveGauntlet);
  const resetEvent = useStableEvent(lifecycle.resetRun), retryStorageCleanupEvent = useStableEvent(retryStorageCleanup);
  const startAtNodeEvent = useStableEvent(lifecycle.startAtNode), exportPlaytestLogEvent = useStableEvent(exportPlaytestLog);
  const showSeasonMapEvent = useStableEvent(showSeasonMap);
  useEffect(() => {
    const updateNetworkStatus = () => {
      const online = globalThis.navigator?.onLine !== false;
      setIsOnline(online);
      if (!online) {
        setTelemetryStatus({
          tone: "local",
          text: noticesCopy.telemetry.offline,
        });
        return;
      }
      setTelemetryStatus({
        tone: telemetryEnabled ? "ready" : "local",
        text: telemetryEnabled
          ? noticesCopy.telemetry.backOnline
          : noticesCopy.telemetry.local,
      });
    };
    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", updateNetworkStatus);
    return () => {
      window.removeEventListener("online", updateNetworkStatus);
      window.removeEventListener("offline", updateNetworkStatus);
    };
  }, []);
  useEffect(() => {
    if (!telemetryEnabled || !dataConsent || !isOnline || pendingTelemetry.length === 0) return undefined;
    scheduleTelemetryRetryEvent({ immediate: telemetryRetryAttemptRef.current === 0 });
    return () => {
      if (telemetryRetryTimerRef.current) {
        window.clearTimeout(telemetryRetryTimerRef.current);
        telemetryRetryTimerRef.current = null;
      }
    };
  }, [dataConsent, isOnline, pendingTelemetry.length, scheduleTelemetryRetryEvent]);
  useEffect(() => {
    if (!debugToolsEnabled) return undefined;
    let cancelled = false;
    if (!telemetryEnabled || !isOnline) {
      queueMicrotask(() => {
        if (!cancelled) setTelemetryHealth({ status: telemetryEnabled ? "offline" : "disabled", tables: [] });
      });
      return () => {
        cancelled = true;
      };
    }
    queueMicrotask(() => {
      if (!cancelled) setTelemetryHealth({ status: "checking", tables: [] });
    });
    checkTelemetryHealth()
      .then((health) => {
        if (cancelled) return;
        setTelemetryHealth({
          status: health.ok ? "ok" : "error",
          tables: health.tables ?? [],
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setTelemetryHealth({
          status: "error",
          tables: [{ table: "healthcheck", ok: false, status: 0, message: error instanceof Error ? error.message : "failed" }],
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);
  useRuntimeErrorCapture({ onRecovered: setLastRecoveredError, onLogged: refreshLocalErrorLogEvent });
  useRuntimeOverlayShortcuts({
    decisionReveal,
    setDecisionReveal,
    screenOpen: showRanking || showBoard,
    showErrorLog,
    closeRecoveryCenter: closeRecoveryCenterEvent,
  });
  const shortcutHints = useRuntimeChoiceShortcuts({
    currentCase,
    decisionReveal,
    isAdvancing,
    isResult,
    nextCaseSignal, screenOpen: showRanking || showBoard,
    saveCurrentGame: saveCurrentGameEvent,
    startCase: openCaseEvent,
    started, setStarted, // 12-01: N into the story between cases (useRuntimeShortcuts)
  });
  useEffect(() => {
    if (decisionReveal) {
      hadDecisionRevealRef.current = true;
      return;
    }
    if (!hadDecisionRevealRef.current) return;
    hadDecisionRevealRef.current = false;
    // A commit whose next scene is the scene it left never re-runs the scene
    // effect below, so the reveal closing is what hands the table back.
    releaseAdvance();
    // Now, not a frame later: the scene behind the reveal is already mounted,
    // and on a slow frame the wait was long enough for Tab to move focus to a
    // control and for the title to take it back.
    focusSceneTitle(sceneTitleRef);
  }, [decisionReveal, releaseAdvance]);

  // The reveal's own track while its sheet is open: one of three, by what the
  // choice received against what it paid (revealOutcome, musicScore.js), not
  // the next scene's mode behind it.
  const revealMusic = decisionReveal
    ? `reveal:${revealOutcome(decisionReveal.effect, { busted: decisionReveal.verdict?.outcome === "bust" })}`
    : null;
  const musicModeKey = useMemo(() => {
    if (revealMusic) return revealMusic;
    if (!started) return "intro:menu";
    if (isResult) return currentCase === "final" ? `result:final:${endingStep}` : `result:${currentCase}`;
    const musicRouteIndex = getNodeRouteIndex(fallbackCaseId, resolvedNodeId);
    const phaseKey = String(node?.phase ?? node?.speaker ?? "scene")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "scene";
      return `${riskTier.toLowerCase()}:${currentCase}:${phaseKey}:${node?.speaker ?? "voice"}:${musicRouteIndex}:${operatorOrigin}`;
  }, [currentCase, endingStep, fallbackCaseId, isResult, node?.phase, node?.speaker, operatorOrigin, resolvedNodeId, revealMusic, riskTier, started]);

  function getScrollBehavior() {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  }

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    // A commit sets the next scene and opens the reveal in one render. The
    // reveal is a modal that takes focus; the scene title behind it waits for
    // the reveal to close (the effect above) instead of stealing focus now.
    const revealOpen = Boolean(decisionReveal);
    // 시즌 로드맵 enters the intro at the roadmap, not at the top of the page.
    const roadmap = !started && introLandingRef.current === "roadmap";
    introLandingRef.current = null;
    window.requestAnimationFrame(() => {
      if (!roadmap) window.scrollTo({ top: 0, left: 0, behavior: getScrollBehavior() });
      if (!revealOpen) focusSceneTitle(sceneTitleRef, { roadmap, behavior: getScrollBehavior() });
      releaseAdvance();
    });
    // Keyed on where the player is, not on the reveal: the reveal is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCase, isResult, nodeId, started]);

  function startNewGamePlus() {
    if (!newGamePlusUnlocked) return;
    unlockNewGamePlus();
    // Kept only when this season reached its finale (state/useNewGamePlus.js).
    rememberSeason(caseResults);
    // What NEW GAME+ is: the season again, with the last one's record on the
    // intro. The line used to promise hidden authority and extra clues.
    setSaveStatus(noticesCopy.run.newGamePlus);
    // The season opens on a line answering how the last one ended (newGamePlusCarry.js).
    lifecycle.startGame({ veteran: true, echo: readSeasonCarry()?.echo ?? null });
  }
  /**
   * A case opened from the result page, by button or by key. Opening the one
   * that just closed starts it over and throws its record away, so that asks
   * first: `R` did it on one keypress, while the report was being read.
   */
  async function openCase(caseId) {
    if (caseId === currentCase && !(await confirmAction(noticesCopy.confirm.replayCase))) return false;
    startCaseEvent(caseId);
    return true;
  }
  // A case the season has not fetched yet is opened when it lands (caseArrival.js).
  // One that cannot be fetched and did not reload the page -- no connection, or
  // the page already reloaded for it once -- used to end in a dropped promise:
  // the button did nothing and said nothing.
  function startCase(caseId) {
    whenCaseReady(caseId, () => lifecycle.startCaseNow(caseId), {
      unavailable: ({ offline }) =>
        setSaveStatus(
          offline
            ? noticesCopy.run.caseOffline
            : noticesCopy.run.caseUnavailable,
        ),
    });
  }
  /**
   * The table closed a window: settle it. `closedWindow` is the stage's final
   * window -- cashed or bust -- and the verdict it produces is the only thing
   * that prices the card. There are no side bonuses stacked on top: what the
   * player sees on the table is what the resources receive.
   */
  function resolveGauntlet({ card, window: closedWindow, forced = false, auto = false }) {
    if (!card) return;
    choose(card, closedWindow, forced, auto); // `auto`: G43's story table cashed for the player (storyAutoCash.js).
  }

  /** Another tab moved the run on: this tab stops writing and reloads what storage holds. */
  function reloadFromStorage() {
    onSuppressSaves();
    window.location.reload();
  }

  /** The draft's answers: a relic taken (slots full: and one put down) or a pass re-deals the board; C9's 다시 뽑기 / 하나 더 is paid out of the vault, or refused (useRelicTable's spend). */
  function pickRelic(relicId = null, dropId = null) {
    if (!staleSave) applyRun({ gauntletRun: relicTable.equip(gauntletRun, relicId, dropId) });
  }
  function spendAtDraft(kind, id = null) {
    const paid = relicTable.spend(gauntletRun, kind, id);
    if (!staleSave && paid !== gauntletRun) applyRun({ gauntletRun: paid });
  }
  /** 14-b (RULES_MARK 28, recordBuy.js): the act card's slip -- one shut record of the act, paid out of the vault, into the season's records. */
  function buyRecord(pick) {
    if (staleSave || !pick?.buy || !pick.clue || gauntletRun?.recordBuy) return;
    const bought = buyActRecord(gauntletRun, pick.buy);
    if (bought.recordBuy) applyRun({ gauntletRun: bought, discoveredClues: [...discoveredClues, pick.clue] });
  }
  /** G5 8막 실명 서명: the case's way to sign, on its open snapshot before its first board (gauntletEngine's signCase). */
  function signRun(way) {
    const signed = signCase(gauntletRun, way);
    if (!staleSave && signed !== gauntletRun) applyRun({ gauntletRun: signed });
  }

  /**
   * The first touch on a window is saved before the window can be won or lost:
   * a reload that finds this seed still open settles it as a bust. Without it,
   * F5 during the bust slam put the player back at the same wall -- which the
   * slam had just printed.
   */
  function markWindowTouched(openSeed, cardId = null) {
    if (staleSave) return;
    // Touching a window is also the end of any suspension it was resumed from.
    const touchedRun = normalizeRunState({ ...gauntletRun, openSeed, openCardId: cardId, suspended: null });
    applyRun({ gauntletRun: touchedRun });
  }

  function retryStorageCleanup() {
    const failedKeys = clearRunStorage();
    if (failedKeys.length === 0) {
      setLocalErrorEntries([]);
      clearLocalRankingRows();
      setSaveSlots([]);
      setLastRecoveredError(null);
      setSaveStatus(noticesCopy.storage.cleaned);
      return;
    }
    const retryLogSaved = logStorageResetFailure({ source: "reset-retry", failedStorageKeys: failedKeys, currentCase, nodeId });
    setSaveStatus(fill(noticesCopy.storage.retryFailed, { keys: failedKeys.join(", "), logFailed: retryLogSaved ? "" : noticesCopy.storage.logFailed }));
  }

  function showSeasonMap() {
    introLandingRef.current = "roadmap";
    lifecycle.leaveToSeasonMap();
  }

  function unlockAllCasesForTest() {
    const allPlayableCases = CASE_SEQUENCE.filter((caseId) => caseId !== "final");
    applyRun({ completedCases: allPlayableCases });
  }

  function replacePendingTelemetry(queue) {
    pendingTelemetryRef.current = queue;
    setPendingTelemetry(queue);
  }

  function startDebugNode() {
    whenCaseReady(debugCaseId, () => lifecycle.startAtNode(debugCaseId, debugNodeId));
  }

  function exportPlaytestLog({ includeDiagnostics = false } = {}) {
    const payload = buildPlaytestExport({
      includeDiagnostics,
      run: {
        currentCase,
        openingLegacy,
        completedCases,
        caseResults,
        resources,
        triggers,
        cognition,
        summary: result,
        fingerprint: decisionFingerprint,
        ledger: decisionLedger,
        counterfactuals: counterfactualReport,
        telemetryEnabled,
        dataConsent,
        sessionCode,
      },
      gameplay: {
        rank: resultRank,
        momentumScore,
        momentumTier,
        rhythmScore,
        cognitionScore,
        pressureAdaptScore,
        reflectionScore,
        consistencyScore,
        exploitPenalty,
        challengeClearCount,
        reducedRiskCount,
        currentChallengeStreak,
        reframeCombo,
        riskPressure,
        riskTier,
        activeBonus,
      },
      diagnostics: {
        playerName,
        playtestFeedback,
        log,
        sessionId,
        pendingTelemetry,
        telemetryStats: getTelemetryStats(),
      },
    });
    const prefix = includeDiagnostics ? "trigger-diagnostic" : "trigger-summary";
    downloadJson(payload, `${prefix}-${nowMs()}.json`);
  }

  const { leaderboard, leaderboardStatus, leaderboardError } = useLeaderboard({
    showRanking,
    isOnline,
    localLeaderboardRows,
    localSeasonLeaderboardRow,
  });
  const board = useBoard({ showBoard, isOnline });

  const { copySessionCode, copyDiagnosticTrace, copyReplayLink } = createClipboardActions({
    flashCopyStatus,
    sessionCode,
    buildReplaySeed: () => ({
      currentCase: fallbackCaseId,
      nodeId: resolvedNodeId,
      resources,
      log: routeTimeline.map((entry) => ({ nodeId: entry.nodeId, choiceId: entry.choiceId })),
    }),
  });

  const report = useResultReport({
    authorityState,
    caseResults,
    cognition,
    currentCase,
    discoveredClues,
    fallbackCaseId,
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
    secondSeason, finishedSeason: newGamePlusUnlocked,
    weekRule: gauntletRun?.weekRule,
    tabScreen: !started ? "intro" : isResult ? "result" : "play",
    triggers,
  });
  // What the runtime reads itself; the result view takes the whole report (viewModels/resultViewModel.js).
  const { result, resultRank, routeTimeline, seasonJourney } = report;

  const routeLength = getCaseRouteLength(fallbackCaseId);
  const routeIndex = getNodeRouteIndex(fallbackCaseId, resolvedNodeId);
  const progress = isResult
    ? 100
    : Math.round(((Math.max(0, routeIndex) + 1) / Math.max(1, routeLength)) * 100);
  const rankingHeadline = getLeaderboardHeadline(leaderboard);
  const feedbackPrivacySignals = detectPrivacySignals(currentFeedback.comment);
  const activeFeedbackPrivacySignals = feedbackPrivacySignals.filter((signal) => signal.active);

  const { updateCurrentFeedback, anonymizeFeedbackComment, submitCurrentFeedback } = createFeedbackActions({
    currentCase,
    currentFeedback,
    playtestFeedback,
    setPlaytestFeedback,
    persist,
    activeFeedbackPrivacySignals,
    isSubmittingFeedback,
    setIsSubmittingFeedback,
    setFeedbackStatus,
    dataConsent,
    sessionId,
    sessionCode,
    activeCaseMeta,
    queueTelemetry,
  });
  const caseLabel = activeCaseMeta?.label ?? noticesCopy.status.currentCase;
  const screenReaderStatus = isResult
    ? fill(noticesCopy.status.result, { caseLabel, rank: resultRank, score: momentumScore, trigger: triggerLabels[result.primary[0]] })
    : fill(noticesCopy.status.scene, { caseLabel, title: node.title, progress, challenge: sceneChallenge.title, riskTier, riskPressure });
  function trapDecisionRevealFocus(event) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      decisionRevealRef.current?.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])") ?? [],
    ).filter((element) => !element.disabled);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const {
    renderSceneLines, renderSceneMinutes,
    renderDecisionReveal, renderRecoveryNotice, renderSaveStatus,
    renderErrorLogPanel, renderActProgress, renderLeaveLine, renderCaseCover, renderResultTop, renderSeasonHonour,
  } = useRuntimeRenderers({
    decisionReveal, decisionRevealRef, trapDecisionRevealFocus, simplifyPlayerText, setDecisionReveal, resourceMeta,
    lastRecoveredError, started, pauseAfterRecovery: lifecycle.pauseAfterRecovery, startFreshAfterRecovery, showRecoveryCenter, showErrorLog,
    setShowRecoveryCenter, setShowErrorLog, dismissRecoveryNotice, saveStatus, retryStorageCleanup: retryStorageCleanupEvent,
    debugToolsEnabled, copyDiagnosticTrace, exportPlaytestLog: exportPlaytestLogEvent, refreshLocalErrorLog, clearLocalErrorLog,
    closeRecoveryCenter, telemetryHealth, pendingTelemetry, telemetryRetryInfo, formatSaveTime, localErrorEntries,
    startAtNode: startAtNodeEvent, saveSlots, refreshSaveSlots, restoreSaveSlot, deleteSaveSlot, restoreSaveBackup, answerPulse,
    cover: { caseResults, run: gauntletRun, log, onApply: applyRun, locked: staleSave }, runId,
  });

  if (showRanking && (!started || isResult)) { // over a result page too, closing back onto it (RankingScreen returnTo)
    return (
      <LazyScreen quiet>
      <RankingScreen
        Music={AdaptiveMusic}
        gameTitle={GAME_TITLE}
        leaderboardStatus={leaderboardStatus}
        rankingHeadline={rankingHeadline}
        leaderboardError={leaderboardError}
        leaderboard={leaderboard}
        runId={runId}
        sessionCode={sessionCode}
        triggerLabels={triggerLabels}
        onClose={() => setShowRanking(false)} returnTo={started ? "result" : "intro"}
      />
      </LazyScreen>
    );
  }

  if (showBoard && !started) {
    return (
      <LazyScreen quiet>
        <BoardScreen {...board} Music={AdaptiveMusic} gameTitle={GAME_TITLE} onClose={() => setShowBoard(false)} />
      </LazyScreen>
    );
  }
  const introView = createIntroViewModel({
    AdaptiveMusic,
    playerName, setPlayerName, playStyle, setPlayStyle, dataConsent, setDataConsent,
    operatorOrigin, setOperatorOrigin, sessionCode, isOnline,
    hasResumableSave, lastSavedAt, log, caseResults, completedCases, currentCase, nodeId, openingLegacy,
    newGamePlusUnlocked, newGamePlusMemory, seasonRecord, runId, nextParticipantMessage,
    startGame: lifecycle.startGame, startCase: startCaseEvent, startNewGamePlus, resumeSavedGame: lifecycle.resumeSavedGame, persist, setShowRanking,
    setShowBoard,
    setSaveStatus, pendingTelemetry, setPendingTelemetry: replacePendingTelemetry, setTelemetryStatus,
    runtime: {
      node, progress, seasonJourney, nodes, nodeOrders,
      showErrorLog, setShowErrorLog, unlockAllCasesForTest,
      debugCaseId, debugNodeOptions, debugNodeId,
      setDebugCaseId, setDebugNodeId, startDebugNode,
    },
  });
  if (!started) {
    const sideBank = { run: gauntletRun, apply: applyRun, locked: staleSave }; // 12-03: a story's KD은행 계좌 (sideRun.js `carryToSeason`)
    return <LazyScreen quiet><IntroScreen view={introView} renderers={{ renderSaveStatus, renderRecoveryNotice, renderErrorLogPanel, sideBank }} /></LazyScreen>;
  }
  const resultView = createResultViewModel(report, {
    AdaptiveMusic, musicModeKey, screenReaderStatus, currentCase, playerName, activeCaseMeta, renderSceneLines, renderSceneMinutes,
    endingStep, endingTwistIndex, advanceEndingStep, endingQuietReady, endingQuietLine, skipEndingQuietHold,
    unopenedRecordCount, unopenedClueCount, unopenedBranchCount, operatorReveal, seasonComparison,
    nextParticipantMessage, setNextParticipantMessage, saveNextParticipantMessage,
    caseResults, decisionFingerprint, observationLedger, observerPattern, triggers, momentumTier, momentumScore,
    formatRiskDelta, counterfactualReport, achievementProgress, balanceSignals, log, clueCount,
    sessionCode, telemetryStatus, pendingTelemetry, retryPendingTelemetry, scheduleTelemetryRetry, dataConsent, isOnline,
    isRetryingTelemetry, copySessionCode, copyStatus,
    currentFeedback, updateCurrentFeedback, activeFeedbackPrivacySignals, anonymizeFeedbackComment, submitCurrentFeedback,
    isSubmittingFeedback, feedbackStatus,
    startCase: openCaseEvent, setStarted, setShowRanking, showSeasonMap: showSeasonMapEvent,
    exportPlaytestLog: exportPlaytestLogEvent, copyReplayLink, reset: resetEvent, nextCaseSignal,
    seasonGoals, delayedConsequences, showErrorLog, setShowErrorLog, operationsSnapshot,
  });
  if (isResult) {
    const renderers = { renderDecisionReveal, renderRecoveryNotice, renderErrorLogPanel, renderActProgress, renderLeaveLine, renderCaseCover, renderResultTop, renderSeasonHonour };
    return (
      <LazyScreen quiet>
        <ResultScreen view={resultView} renderers={renderers} sceneTitleRef={sceneTitleRef} shortcuts={shortcutHints} />
      </LazyScreen>
    );
  }

  const playView = createPlayView({
    AdaptiveMusic, musicModeKey, screenReaderStatus, currentCase,
    // G38 (RULES_MARK 11): what 유지비 took as this case opened, for the case file's line; G44 (13): and the 운영비, tagged.
    node, speakerProfile, speakerPortrait, narrativeSpine: sceneViewModels.withOpeningCosts(narrativeSpine, openingLegacy, currentCase, caseResults), resolvedNodeId, sceneChallenge,
    gauntletRun, gauntletSeed, isAdvancing, decisionRevealOpen: Boolean(decisionReveal), staleSave,
    fixedChoices, clueCount, casesOpened, reframeChoice, tableRisk,
    resources, resourceMeta, progress, routePath: `${Math.max(0, routeIndex) + 1}/${routeLength}`,
    debugToolsEnabled, fallbackCaseId, silentFailureCount,
  }, {}, caseResults);
  const playRenderers = { renderDecisionReveal, renderRecoveryNotice, renderErrorLogPanel, renderSaveStatus };
  const playActions = {
    saveCurrentGame, resolveGauntlet: resolveGauntletEvent, markWindowTouched, pickRelic, spendAtDraft, signCase: signRun,
    onSuspendable: suspension.recordSuspendable, reloadFromStorage, reset: resetEvent, copyReplayLink, copyDiagnosticTrace,
    recordSlip: { caseResults, discoveredClues, onBuy: buyRecord },
  };
  return (
    <LazyScreen quiet>
      <PlayScreen view={playView} renderers={playRenderers} sceneTitleRef={sceneTitleRef} actions={playActions} />
    </LazyScreen>
  );

}
