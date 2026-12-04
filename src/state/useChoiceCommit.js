import { useCallback, useRef, useState } from "react";

import { recordSettledWindowSeed, SAVE_SCHEMA_VERSION, UNNAMED_ROW_NAME } from "../appConfig.js";
import { CASE_SEQUENCE, RESULT_NODE_IDS } from "../gameCases.js";
import { noteCaseClosed } from "../gameEvents.js";
import { noteHandClosed } from "../firstHourLog.js";
import {
  buildSceneBeat,
  createCaseSummary,
  getAuthorityGate,
  getDramaticChoiceLabel,
  getEcho,
  getEndingVariant,
  getFinalSceneChoiceId,
  getObserverTag,
  getOutcomeChoiceId,
  getSeasonLogic,
  getSeasonStrain,
  getRiskPressure,
  getSuspenseEvent,
  getWindowResponseTime,
} from "../gameLogic.js";
import { applySceneEffect } from "../sceneEffect.js";
import { nodes } from "../gameData.js";
import { chapterRules } from "../caseCopy.js";
import { createCaseClose, getBustEffect, createRunSummary, getTableClockScale } from "../gauntlet/gauntletEngine.js";
import { describeLogicLog } from "../gauntlet/tableReadout.js";
import { describeAfterword, describeCaseRead, readWindowAgainstSeer } from "../gauntlet/tableAfterword.js";
import { isTableTaught } from "../gauntlet/tableUnlocks.js";
import { recordClosedWindow } from "../gauntlet/windowTrail.js";
import { hasCloudConflict } from "../cloudSave.js";
import { appliedLocale, fill } from "../locale.js";
import noticesCopy from "../copy/notices.js";
import runLines from "../copy/runLines.js";
import { hasBeatTableCase } from "../logicReport.js";
import { getSeasonScore } from "../seasonScore.js";
import { readSeasonStandingMark } from "../seasonStanding.js";
import { telemetryEnabled } from "../telemetry.js";
import { findFinalChoiceEntry } from "../verdictBranch.js";
import { newGamePlusMark } from "./newGamePlusCarry.js";
import { awardCaseStamps } from "../caseStamps.js";
import { createSeasonLeaderboardRow, createSeasonTelemetryPayload } from "../viewModels/seasonViewModels.js";
import { recordAppError, reportSilentFailure } from "./savedState.js";
import { getAccessibility } from "./accessibilitySettings.js";
import { carryChoiceLinks, settleChoice } from "./settleChoice.js";
import { appendTraceEvent } from "./trace.js";
import { createTelemetryEventId } from "./telemetryEventId.js";
import { fitCaseDynamics, validateTelemetryItem } from "./payloadSchemas.js";
import { takeBriefingRead, takeReadingTally } from "./readingTally.js";
import { takeReturnTally } from "../returnVisit.js";
import { markPulseAsked, pulseSceneNo, sendPulseAnswer, shouldAskPulse } from "./betweenHandsPulse.js";

// Uploads stop on a conflict, and the panel that explains it is on the intro.
// A player in the middle of a case is told here, where the save speaks: once a
// page load and in one line, because the line sits on the play screen and
// priority 27 gives that screen to the table.
let cloudConflictSaid = false;

/**
 * A case summary as a telemetry row carries it. The run keeps the ending as
 * the record the report prints (label, title, text); the row carries its id.
 * The server's ranking summary publishes `endingVariant` only when it is a
 * short id string (ranking_public_summary), and check-grants has always sent
 * it one, so the object the client really sent was dropped from every ranking
 * row -- and each case row carried two sentences of copy the server already
 * has by name.
 *
 * With the page's language (`locale`, a code of SUPPORTED_LOCALES, src/locale.js;
 * 앱출시-F F-6): the daily funnel (scripts/report-funnel.mjs) reads English runs
 * apart by it. Only the row carries it, not the save, and the server takes the
 * summary as an object of at most 4,096 bytes without reading its keys
 * (telemetry_check_session_row), so it needs no migration.
 */
export function toRowSummary(caseSummary, locale = appliedLocale()) {
  const ending = caseSummary?.endingVariant;
  const id = typeof ending === "string" ? ending : ending?.id;
  // `finalChoiceId` stays in the save: the row's decision log already carries
  // that card, so the server's summary stays the shape it was.
  const { finalChoiceId: _finalChoiceId, ...rowSummary } = caseSummary ?? {};
  return { ...rowSummary, endingVariant: typeof id === "string" ? id : null, locale };
}

/**
 * The hand's line under a logged decision (`handLine`): the streak when it
 * paid, LOCK when only LOCK did.
 */
function describeHand(verdict) {
  const streak = describeLogicLog(verdict.logic);
  if (streak) return streak;
  if (verdict.focus?.charge > 0) {
    return { label: "FOCUS", text: fill(runLines.commit.focus, { charge: verdict.focus.charge, pot: verdict.focus.potMultiplier, resource: verdict.focus.resourceMultiplier }) };
  }
  return null;
}

// Moved to settleChoice.js (F1 phase 3, S2), where a server check can import
// them without React; exported here as well for the callers that read them here.
export { getOfferedDirections, getSettlementRules } from "./settleChoice.js";

/**
 * Committing a decision: the table's verdict prices the card, the log gains
 * its entry, a closed case writes its summary, its ranking row and its
 * telemetry, and the reveal opens over the next scene.
 *
 * `isAdvancing` blocks a second commit until the next scene has mounted. It
 * used to be cleared only by an effect keyed on the scene, so a commit that
 * threw half way, or one whose next scene was the scene it left, blocked every
 * choice for the rest of the run. A throw now releases it at once, and the
 * runtime releases it again when the reveal closes.
 */
export function useChoiceCommit(context) {
  const [isAdvancing, setIsAdvancing] = useState(false);
  const committingRef = useRef(false);

  const releaseAdvance = useCallback(() => {
    committingRef.current = false;
    setIsAdvancing(false);
  }, []);

  function recordClosedCase({ caseSummary, finalResources, nextTriggers, nextCognition, nextLog, nextRun, nextCompletedCases, responseTimeSec }) {
    const {
      currentCase, runId, sessionId, sessionCode, playerName, activeCaseMeta, dataConsent, caseResults,
      appendLocalRankingRow, queueTelemetry, setSaveStatus, setTelemetryStatus, onSeasonFinal, seasonTitle,
    } = context;
    // The season as it stands with its finale closed: what NEW GAME+ remembers.
    // With the answer to its last question, which the season record counts the ruling by.
    if (currentCase === "final") onSeasonFinal({ ...caseResults, [currentCase]: caseSummary }, { finalChoiceId: findFinalChoiceEntry(nextLog)?.choiceId ?? null, log: nextLog });
    // Taken whether or not the row is sent, so the next case starts its own count.
    const reading = takeReadingTally();
    // 재방문 funnel (returnVisit.js): the returns since the last row, on the row only.
    const returnFlow = takeReturnTally();
    const caseRowSummary = toRowSummary(caseSummary);
    const rowSummary = { ...caseRowSummary, ...(returnFlow ? { returnFlow } : {}) };
    // Whether the case row is in the queue, and so whether a ranking row may follow it.
    let caseRowQueued = false;
    const { saved: localRankingSaved } = appendLocalRankingRow({
      local: true,
      run_id: runId,
      session_code: sessionCode,
      player_name: playerName || UNNAMED_ROW_NAME,
      case_id: currentCase,
      case_title: activeCaseMeta?.title ?? currentCase,
      completed_at: caseSummary.completedAt,
      summary: caseSummary,
    });
    if (!localRankingSaved) {
      setSaveStatus(noticesCopy.save.rankingFailed);
      recordAppError(new Error("Local ranking save failed because browser storage could not be written."), {}, "local-ranking-save");
    }

    if (!telemetryEnabled) {
      setTelemetryStatus({ tone: "local", text: runLines.remote.unset });
    } else if (!dataConsent) {
      setTelemetryStatus({ tone: "local", text: runLines.remote.noConsent });
    } else {
      const caseTelemetryPayload = {
        event_id: createTelemetryEventId(),
        session_id: sessionId,
        run_id: runId,
        session_code: sessionCode,
        player_name: "익명 분석관",
        case_id: currentCase,
        case_title: activeCaseMeta?.title ?? currentCase,
        summary: rowSummary,
        resources: finalResources,
        triggers: nextTriggers,
        cognition: nextCognition,
        decision_log: nextLog,
        // D-11 + E-4(b): how the case was read (state/readingTally.js).
        // With the close's links and draft and the case's opening snapshot
        // (createCaseClose, F1 phase 3, S3), for the server's chain check.
        dynamics: fitCaseDynamics({ ...createRunSummary(nextRun), ...createCaseClose(nextRun), responseTimeSec, ...reading }),
      };
      const caseItem = {
        id: `case-${caseTelemetryPayload.event_id}`,
        type: "case",
        label: fill(runLines.queue.case, { case: activeCaseMeta?.label ?? currentCase }),
        payload: caseTelemetryPayload,
      };
      // Into the queue first, and so into the save, and sent from there (the
      // runtime starts a pass as soon as the queue holds a row). The row used
      // to be sent straight away and queued only when the send failed: a tab
      // closed or frozen while it was in flight had kept it nowhere, and the
      // server ranks a run only when every one of its cases has a row. The
      // queue runs the same privacy check before each send (priority 61), and
      // the row's event id makes a send that did land harmless to repeat.
      if (validateTelemetryItem(caseItem).length > 0) {
        setTelemetryStatus({ tone: "error", text: runLines.remote.unsendable });
      } else {
        queueTelemetry(caseItem);
        caseRowQueued = true;
        setTelemetryStatus({ tone: "pending", text: runLines.remote.queued });
      }
    }

    if (currentCase !== "final" || nextCompletedCases.length !== CASE_SEQUENCE.length) return;
    // The season row is ranked on the mean of the season's case scores
    // (`getSeasonScore`), not on the finale's own: the finale's case row above
    // keeps its score, and its other keys still speak for the season row.
    const seasonResults = { ...caseResults, [currentCase]: caseSummary };
    const seasonScore = getSeasonScore(seasonResults);
    // Only the season row says where the season stood (decision T3: "held" is
    // cash lost with people kept), as the finale's report reads it; the save
    // and the local ranking row carry nothing new, and nothing ranks on it.
    const seasonStanding = readSeasonStandingMark({ caseResults: seasonResults, resources: finalResources, closing: getSeasonStrain(seasonResults).seasonResources });
    const seasonTelemetryPayload = createSeasonTelemetryPayload({
      // The case row alone carries the returns (`returnFlow`): the season row would count them twice.
      caseSummary: { ...caseRowSummary, ...seasonScore, seasonStanding },
      title: seasonTitle,
      completedCaseCount: nextCompletedCases.length,
      cognition: nextCognition,
      decisionLog: nextLog,
      resources: finalResources,
      runId,
      sessionCode,
      sessionId,
      triggers: nextTriggers,
    });
    const { saved: seasonRankingSaved } = appendLocalRankingRow(createSeasonLeaderboardRow({
      caseSummary: { ...caseSummary, ...seasonScore },
      title: seasonTitle,
      completedCaseCount: nextCompletedCases.length,
      playerName,
      runId,
      sessionCode,
    }));
    if (!seasonRankingSaved) {
      setSaveStatus(noticesCopy.save.seasonRankingFailed);
      recordAppError(new Error("Season ranking save failed because browser storage could not be written."), {}, "local-ranking-save");
    }
    // The server takes a ranking row only once the run's last case row has
    // landed. It goes into the queue behind that row, and the queue holds it
    // there until the case row is through (telemetryBatch.isHeldBehindCaseRow).
    // With no case row queued the run cannot rank, and no ranking row is sent.
    //
    // Nor for a season that played any case in story mode. Its wall stood at
    // 88 and up, so it banked several times what the table pays anyone else
    // (check:pressure prints the ratio), and the public ranking compares
    // seasons played on one table. The case rows above are still sent, with
    // the mark, and this device's own ranking keeps the row.
    //
    // Nor for a season with a case closed before the table paid the logic
    // streak: the server refuses its row (20261011010000), and the page before
    // the finale has said so (`getSeasonRecordNotice`). Read from the cases as
    // they stood before this close, so a finale first closed at the beat table
    // and played again counts too. Its case rows are sent as any season's are.
    // A season begun at an older mark from the last wipe's on (RANKED_RULES_FLOOR)
    // is sent (Q-V, 2026-12-02): the checker replays it under its own mark.
    if (telemetryEnabled && dataConsent && caseRowQueued && !caseSummary.assistStory && !hasBeatTableCase(caseResults)) {
      queueTelemetry({
        id: `season-final-${runId}`,
        type: "case",
        label: seasonTelemetryPayload.case_title,
        payload: seasonTelemetryPayload,
      });
    }
  }

  function commit(choice, closedWindow, forced, auto = false) {
    const {
      currentCase, fallbackCaseId, resolvedNodeId, node, resources, triggers, cognition, log,
      caseResults, completedCases, discoveredClues, gauntletRun, relicTable, riskPressure,
      sceneChallenge, nodeEnteredAt, currentCaseReframeCount, runId, readers, applyRun, clueCount, casesOpened,
    } = context;
    const windowState = closedWindow ?? { status: "cashed", cause: "cash", gauge: 0, wall: 0, pushes: 0, elapsed: 0 };
    const responseTimeSec = getWindowResponseTime({ elapsed: windowState.elapsed, enteredAt: nodeEnteredAt, clockSeconds: windowState.schema?.seconds ?? gauntletRun?.schema?.seconds });
    // The briefing page that opened this table, read against its clock: a quick
    // pick after a page read through is not a snap (gameLogic's readThrough).
    // Only a decision on a table takes it; one without a page logs neither.
    const briefingRead = closedWindow ? takeBriefingRead() : null;
    const assistTime = Math.max(Number(windowState.timeScale) || 1, getTableClockScale(gauntletRun, getAccessibility().tableTime));
    // The case on the table was opened in story mode (gauntletEngine's `story`).
    const assistStory = gauntletRun?.story === true;
    // The route, the table's verdict and the card's priced effect (settleChoice.js, outside React).
    const settled = settleChoice(
      { caseId: currentCase, nodeId: resolvedNodeId, node, resources, log, caseResults, run: gauntletRun, runId, reframeCount: currentCaseReframeCount, clueCount, casesOpened },
      { choice, window: windowState, forced, settle: relicTable.settle },
    );
    const {
      reframe, reframeOpenedRoute, reframeTarget, blackoutSkip, nextNode, caseClosed,
      baseEffect, cognitiveEffect, verdict, busted, unlockedRelics, gauntletEffect,
    } = settled;
    const { challengeMatch, tacticalRead, riskDelta } = readers.getEffectiveChoiceRead(choice, baseEffect, cognitiveEffect);

    const clue = busted ? null : readers.getClueReveal(challengeMatch, riskDelta, responseTimeSec, reframeOpenedRoute, verdict?.multiplier ?? 1); // G39: the table's cash
    const clueReward = clue
      ? { label: "EVIDENCE BONUS", text: runLines.commit.evidenceBonus, effect: { legitimacy: 2, fatigue: -1 } }
      : null;
    // G44·G47 (RULES_MARK 13): softer gains near the top, and half the 사람 피해 on a table cashed at ×32 or more (G48: a quarter at ×64, not in story mode; 17-d, RULES_MARK 35: an eighth in a season of 35).
    const { effect: finalEffect, resources: finalResources } = applySceneEffect(resources, readers.mergeEffects(gauntletEffect, clueReward?.effect ?? {}, busted ? getBustEffect(verdict) : {}), busted ? 0 : verdict?.multiplier ?? null, undefined, assistStory, gauntletRun);
    const nextDiscoveredClues = clue ? [...discoveredClues, clue] : discoveredClues;
    const suspenseEvent = getSuspenseEvent({
      riskBefore: riskPressure,
      riskAfter: getRiskPressure(finalResources),
      currentCase,
      logLength: log.length,
    });
    const nextTriggers = { ...triggers };
    const nextCognition = { ...cognition };
    node.triggers.forEach((trigger) => {
      nextTriggers[trigger] = (nextTriggers[trigger] ?? 0) + (reframe ? 10 : 6);
    });
    Object.entries(cognitiveEffect ?? {}).forEach(([key, value]) => {
      nextCognition[key] = (nextCognition[key] ?? 0) + value;
    });

    // The entry keeps the words the page showed (title, card, rule, echo), in
    // its language: a run played in English and reopened in Korean shows its
    // English lines in the report archive. Left so on purpose (코드 리뷰 10-26,
    // 사용자 10-28 (1)): nothing breaks and pages rarely change language; what
    // must not depend on it reads ids, or the Korean card (`sourceChoice`).
    const entryBase = {
      nodeId: resolvedNodeId,
      caseId: fallbackCaseId,
      speaker: node.speaker,
      choiceId: choice.id,
      title: node.title,
      chapterRule: chapterRules[currentCase]?.label ?? "",
      choice: choice.label,
      ...(choice.sourceLabel ? { sourceChoice: choice.sourceLabel } : {}),
      spokenChoice: getDramaticChoiceLabel(choice),
      reframe,
      reframeOpenedRoute,
      reframeBranchId: reframeTarget,
      continuityMemory: Boolean(choice.continuityMemory),
      routeChangeKind: choice.continuityMemory
        ? "memory"
        : String(choice.id ?? "").includes("evidence_turn")
          ? "evidence-turn"
          : reframeTarget
            ? "reframe"
            : blackoutSkip
              ? "blackout-skip"
              : undefined,
      skippedNodeId: blackoutSkip?.skippedNodeId,
      effect: finalEffect,
      riskRewardEffect: gauntletEffect,
      cognition: cognitiveEffect ?? {},
      triggers: node.triggers,
      echo: getEcho(choice.id),
      sceneBeat: buildSceneBeat(node, choice, finalEffect),
      challenge: { title: sceneChallenge.title, matched: challengeMatch, riskDelta },
      tactical: tacticalRead,
      handLine: describeHand(verdict),
      clueReward,
      threshold: {
        state: busted ? "bust" : "cash",
        busted,
        cause: verdict.cause,
        forced,
        gauge: verdict.gauge,
        wall: verdict.wall,
        pushes: verdict.pushes,
        // B1: the look was spent (its 믿음 is in `effect`); the replay checker holds the record to it.
        scouted: verdict.scouted,
        // The second look (B1, 11-18), only when spent: an entry without it had none.
        ...(verdict.narrowed ? { narrowed: true } : {}),
        // G1~G7 (the next rules), each only when it happened: the second look's price, a charged EXPOSE cash
        // (no audit mark), 숨 고르기, the 결재 판 and 눈에 띔.
        ...(verdict.narrowTrust !== undefined ? { narrowTrust: verdict.narrowTrust } : {}),
        // G13 (RULES_MARK 7): the first look's price, the case's nth.
        ...(verdict.scoutTrust !== undefined ? { scoutTrust: verdict.scoutTrust } : {}),
        ...(verdict.auditShield ? { auditShield: true } : {}),
        // G5 1막 떠넘겨진 손실: the case's twist kept part of this BUST's pot, and 사람 피해 paid (getBustEffect).
        ...(verdict.passedDown ? { passedDown: true } : {}),
        ...(verdict.breathed ? { breathed: true } : {}),
        ...(verdict.sign ? { sign: true } : {}),
        ...(verdict.exposure ? { exposure: verdict.exposure } : {}),
        rewardMultiplier: busted ? 1 : verdict.resourceMultiplier * (verdict.focus?.resourceMultiplier ?? 1),
        potMultiplier: verdict.multiplier,
        pot: verdict.pot,
        lostPot: verdict.lostPot,
        // MARKET SHOCK, on the window that dealt it: what the shock did to the stacked pot, signed (the case's result sums it).
        ...(verdict.shock ? { shock: verdict.shock.pot } : {}),
        // Only on the entry that closes a replayed case (`createTableRecord`).
        ...(verdict.firstRecord ? { firstRecord: verdict.firstRecord } : {}),
        focus: verdict.focus,
        logic: verdict.logic,
        // The same board played bare by the player and by a hand that sees the
        // wall (tableAfterword.js, C-12): shown when the case closes, and summed
        // into the burst score as its 판 읽기 axis (C-1(1), seasonScore.js).
        read: readWindowAgainstSeer(windowState, verdict.chips),
      },
      environmentMode: verdict.nextMutations.map((mutation) => mutation.id).join("+") || "stable",
      // The table clock ran this many times slower (the comfort setting); the
      // case summary and the ranking row carry it.
      // It is the slowest the window was run, not the setting at this moment:
      // a window played slow, put down, and cashed after the setting was put
      // back on the intro used to carry no mark.
      ...(assistTime > 1 ? { assistTime } : {}),
      // Played in story mode: a far wall and no next-table rules. The case
      // summary carries it, and a season with any such case is not ranked.
      ...(assistStory ? { assistStory } : {}),
      suspenseEvent,
      clue,
      responseTimeSec,
      ...(briefingRead ?? {}),
      resourcesBefore: resources,
      resourcesAfter: finalResources,
    };
    // The window again from its presses, for the server checks (windowTrail.js):
    // none for a window walked away from or resumed from a save without a trail.
    const replay = recordClosedWindow(closedWindow);
    if (replay) entryBase.replay = replay;
    // The draft taken before this window (C9): its seed, pool, offers, picks and
    // cost, for the server to draw again (rankingRecheck.js `recheckRelicDraft`).
    // The window settling here is where the run lets it go.
    if (gauntletRun?.relicDraft) entryBase.relicDraft = gauntletRun.relicDraft;
    // 14-b (RULES_MARK 28, recordBuy.js): the record bought at the act card before this window, its price out of the vault.
    if (gauntletRun?.recordBuy) entryBase.recordBuy = gauntletRun.recordBuy;
    const entry = { ...entryBase, observerTag: getObserverTag(entryBase) };

    const nextLog = [...log, entry];
    // B2: what a closing case hands the next one, off its whole log (cascadeRisk.js).
    const nextRun = carryChoiceLinks(settled, { run: gauntletRun, nextLog, runId, caseId: currentCase });
    const nextEcho = reframeTarget
      ? fill(runLines.commit.reframeEcho, { echo: entry.echo })
      : entry.echo;
    appendTraceEvent({
      kind: "choose",
      caseId: currentCase,
      nodeId: resolvedNodeId,
      choiceId: choice.id,
      nextNodeId: nextNode,
      logLength: nextLog.length,
      resources: finalResources,
    });
    const nextCompletedCases = caseClosed ? Array.from(new Set([...completedCases, currentCase])) : completedCases;
    const completedNow = nextCompletedCases !== completedCases;
    let nextCaseResults = caseResults;
    let closedCase = null;
    if (completedNow) {
      // N2: 프롤로그 01 closed for the first time (gameEvents.js).
      noteCaseClosed(currentCase, Boolean(caseResults[currentCase]));
      const caseSummaryDraft = createCaseSummary(nextTriggers, nextCognition, nextLog, {
        resources: finalResources,
        schemaVersion: SAVE_SCHEMA_VERSION,
        replayOf: caseResults[currentCase],
      });
      const finalChoiceId = getFinalSceneChoiceId(nextLog, entry.nodeId);
      const caseSummary = {
        ...caseSummaryDraft,
        endingVariant: getEndingVariant({
          resources: finalResources,
          discoveredClues: nextDiscoveredClues,
          log: nextLog,
          ...getSeasonStrain(caseResults, caseSummaryDraft),
        }),
        gauntlet: createRunSummary(nextRun),
        runId,
        outcomeChoiceId: getOutcomeChoiceId(entry.choiceId, node),
        outcomeNodeId: entry.nodeId,
        // The card of the last scene before the outcome, for a far callback
        // that reads it cases later (farCallbacks.js). Absent when the
        // log has none; a save from before the field has none either.
        ...(finalChoiceId ? { finalChoiceId } : {}),
        completedAt: new Date().toISOString(),
      };
      // 10-e 사건 도장 read this play of this case (review of 2026-12-02, 낮음4):
      // a finale played at the table earns them though a case before it in the
      // season, or this case's first close, was story mode. Read before the two
      // story marks below, which are the record's and the ranking's.
      const stampsInStory = caseSummary.assistStory === true;
      // A case played again keeps the table record of its first close, and the
      // vault that play banked stays banked (openCaseRun). So it keeps that
      // play's story mark as well: playing a story case once more at the table
      // does not make the season one that was played there.
      if (caseResults[currentCase]?.assistStory === true) caseSummary.assistStory = true;
      // A NEW GAME+ season marks every case (newGamePlusMark): the server keeps
      // its prologues out of the scene bust rates and replays them on the whole table.
      Object.assign(caseSummary, newGamePlusMark(nextRun));
      // The ranking publishes the run's final case row, so the finale carries
      // the slowest table clock of the whole season, not only its own. Its
      // score is not among these: the season row takes the mean of the cases'
      // (`getSeasonScore`, in recordClosedCase), and this row keeps the
      // finale's own.
      if (currentCase === "final") {
        const seasonAssist = Object.values(caseResults).reduce((slowest, result) => Math.max(slowest, Number(result?.assistTime) || 1), caseSummary.assistTime ?? 1);
        if (seasonAssist > 1) caseSummary.assistTime = seasonAssist;
        // And the story mark of any case in it: one such case keeps the whole
        // season off the public ranking (`recordClosedCase`).
        if (Object.values(caseResults).some((result) => result?.assistStory === true)) caseSummary.assistStory = true;
        // And the season's two logic numbers (`logicHold`, `bestLogic`), where
        // its cases have a record to make them from.
        Object.assign(caseSummary, getSeasonLogic({ ...caseResults, [currentCase]: caseSummary }));
      }
      nextCaseResults = { ...caseResults, [currentCase]: caseSummary };
      // 10-e 사건 도장: read off this case's log onto a device key of their own, never into the summary or a row.
      awardCaseStamps(currentCase, nextLog, { assistStory: stampsInStory });
      closedCase = { caseSummary, finalResources, nextTriggers, nextCognition, nextLog, nextRun, nextCompletedCases, responseTimeSec };
    }

    // N22: once a season, a sheet between two hands of 프롤로그 01·02 asks how it is going (betweenHandsPulse.js).
    const askPulse = shouldAskPulse({
      caseId: currentCase, caseClosed, consent: context.dataConsent, telemetryOn: telemetryEnabled,
      veteran: gauntletRun?.veteran === true, replay: Boolean(caseResults[currentCase]), hands: nextLog.length, runId,
    });
    const enteredAt = Date.now();
    // One patch: the run in memory and the save are both made from it.
    const written = applyRun({
      gauntletRun: nextRun,
      resources: finalResources,
      triggers: nextTriggers,
      cognition: nextCognition,
      log: nextLog,
      echo: nextEcho,
      nodeId: nextNode,
      completedCases: nextCompletedCases,
      caseResults: nextCaseResults,
      discoveredClues: nextDiscoveredClues,
      nodeEnteredAt: enteredAt,
      decisionReveal: {
        verdict,
        forced,
        caseClosed,
        // The short sheet, once the case has no rule left to introduce
        // (tableUnlocks): decided here because the reveal is not told the case.
        short: isTableTaught(currentCase, gauntletRun),
        runPot: nextRun.runPot,
        vault: nextRun.vault,
        spokenChoice: entry.spokenChoice,
        beat: entry.sceneBeat,
        // What this card's own line says came of it. The reveal closed on the
        // last sentence of the beat, which is one of three templates
        // (describeDelta), so some 490 reveals a season ended on a dozen
        // sentences while the line written for the card was shown only in the
        // archive. The reframe card has no line of its own (the default echo),
        // and a line written for a card that was confirmed is not what came of
        // a bust or of a card the clock staked: those keep the sentence made
        // from the effect, the beat's last, which the reveal shows under the
        // verdict on every sheet (DecisionReveal.jsx).
        echo: reframe || busted || forced ? null : entry.echo,
        effect: finalEffect,
        clue,
        skippedTitle: blackoutSkip?.skippedTitle ?? null,
        skippedNodeId: blackoutSkip?.skippedNodeId ?? null,
        skippedPlace: blackoutSkip?.skippedPlace ?? null,
        nextTitle: nodes[nextNode]?.title ?? runLines.commit.resultTitle,
        nextNode,
        unlockedRelics,
        // Display only (tableAfterword.js): the push not made or the wall the
        // heartbeat heard (C-11), and on the close the case against a hand that
        // sees the wall (C-12).
        afterword: describeAfterword(windowState),
        // G43: a story table cashed at heat 70 for the player (storyAutoCash.js), said under the verdict. Display only: the log entry is a hand's.
        ...(auto ? { auto: true } : {}),
        caseRead: caseClosed ? describeCaseRead(nextLog) : null,
        // E-6: the card the player chose here, for the share of others who chose it; none for the room's.
        scene: forced ? null : { caseId: currentCase, nodeId: resolvedNodeId, choiceId: choice.id },
        pulse: askPulse ? { caseId: currentCase, sceneNo: pulseSceneNo(currentCase, resolvedNodeId) } : null,
      },
    });
    if (askPulse && !written?.stale && !written?.replay) markPulseAsked(runId);
    // Everything that leaves this tab's own state waits for the save to say
    // whose run this is. A tab another tab has moved past is refused by
    // `persist` and locks its table -- and it used to have sent the case row,
    // the ranking row and the settled seed of a decision nobody kept by then.
    // A replay is not this player's run either.
    if (written?.stale || written?.replay) return;
    relicTable.keepUnlocks(unlockedRelics);
    if (windowState.seed) recordSettledWindowSeed(windowState.seed);
    if (closedCase) recordClosedCase(closedCase);
    if (!cloudConflictSaid && hasCloudConflict()) {
      cloudConflictSaid = true;
      context.setSaveStatus(runLines.commit.cloudConflict);
    }
  }

  function choose(choice, closedWindow = null, forced = false, auto = false) {
    const { staleSave, clueCount, casesOpened, resources, resolvedNodeId, setSaveStatus } = context;
    if (committingRef.current || isAdvancing || staleSave) return;
    const authorityGate = getAuthorityGate(choice, {
      clueCount,
      trust: resources.trust,
      legitimacy: resources.legitimacy,
      casesOpened,
    });
    if (!authorityGate.unlocked && !forced) {
      setSaveStatus(`Choice locked: ${authorityGate.reason}`);
      return;
    }
    if (!nodes[choice.next] && !RESULT_NODE_IDS.has(choice.next)) {
      reportSilentFailure("bad-next", { from: resolvedNodeId, choiceId: choice.id, next: choice.next });
      return;
    }
    // 첫 30분 자동 기록: the hand as it closed -- pushes, a timeout, scouting, the first BUST (firstHourLog.js).
    if (closedWindow) noteHandClosed(resolvedNodeId, closedWindow);
    committingRef.current = true;
    setIsAdvancing(true);
    try {
      commit(choice, closedWindow, forced, auto);
    } catch (error) {
      releaseAdvance();
      throw error;
    }
  }

  /** N22: the reveal's three buttons. Resolves to "sent", "queued" or "dropped". */
  function answerPulse(pulse, answer) {
    const { sessionId, sessionCode, activeCaseMeta, queueTelemetry } = context;
    return sendPulseAnswer(
      { sessionId, sessionCode, caseId: pulse?.caseId, caseLabel: activeCaseMeta?.label ?? pulse?.caseId, sceneNo: pulse?.sceneNo, answer },
      { queueTelemetry },
    );
  }

  return { choose, isAdvancing, releaseAdvance, answerPulse };
}
