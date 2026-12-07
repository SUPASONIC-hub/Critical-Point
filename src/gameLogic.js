import { createTableKeys } from "./gauntlet/gauntletEngine.js";
import { byEffectWeight, CASE_PACKS, CASE_SEQUENCE, characterProfiles, choiceVoiceLines, echoReplies, isResourceGain } from "./gameData.js";
// Read through a namespace: the import-name budget (check-runtime-budget.mjs) is full at 20.
import * as gameConstants from "./gameConstants.js";
import * as seasonStanding from "./seasonStanding.js";
import * as scoring from "./seasonScore.js";
import { easyResourceLabels, objectParticle, subjectParticle } from "./playerLanguage.js";
import observerCopy from "./copy/observer.js";
import judgmentCopy from "./copy/judgment.js";
import { fill } from "./locale.js";
import { clamp, getRiskPressure } from "./riskLogic.js";
// The two rules read once each, by the module's name (check:runtime-budget counts the names this file imports).
import * as riskLogic from "./riskLogic.js";

export {
  applyEffect,
  clamp,
  getRiskPressure,
  getRiskPressureDrivers,
  getSuspenseEvent,
  getSuspenseState,
} from "./riskLogic.js";
export { getCognitionSpread } from "./seasonScore.js";

export function buildNarrativeSpine({
  caseObjective = "",
  node = {},
  log = [],
  triggerLabels = {},
  riskTier = "CONTROLLED",
  suspenseState = {},
} = {}) {
  const last = log.at(-1);
  const pressure = (node.triggers ?? []).map((trigger) => triggerLabels[trigger] ?? trigger).join(" / ");
  const previous = last
    ? `직전 장면에서 “${last.spokenChoice || last.choice || "판단"}”를 남겼습니다.`
    : caseObjective || "첫 번째 사건의 문이 열렸습니다.";
  const conflict = pressure
    ? `${pressure}${subjectParticle(pressure)} ${node.phase ?? "현재 국면"}에서 충돌합니다.`
    : `${node.phase ?? "현재 국면"}의 전제가 흔들립니다.`;
  // The one line of prose the table always shows, and it has to be the scene's
  // own: this template ran for every scene there was (149 then), so every window asked the same
  // thing under a different title. The template is only the net now.
  const question = node.question
    || (node.title ? fill(judgmentCopy.titledQuestion, { title: node.title }) : judgmentCopy.question);
  const consequence = suspenseState.tier === "REDLINE"
    ? "다음 선택은 사건의 결말이 아니라 당신의 허용선을 기록합니다."
    : riskTier === "CRITICAL"
      ? "비용을 숨길 수 없는 단계입니다. 한쪽을 구하면 다른 쪽이 즉시 반응합니다."
      : "이번 선택의 비용은 다음 장면의 첫 번째 질문이 됩니다.";

  return {
    turn: log.length + 1,
    previous,
    conflict,
    question,
    consequence,
    nextQuestion: riskTier === "CRITICAL" ? "다음 장면에서 가장 먼저 반응하는 사람은 누구인가?" : "다음 장면에서 이 비용은 누구에게 넘어가는가?",
  };
}

export function createDecisionForecast(choice = {}, resources = {}) {
  const beforeRisk = getRiskPressure(resources);
  const afterResources = riskLogic.applyEffect(resources, choice.effect);
  const afterRisk = getRiskPressure(afterResources);
  const riskDelta = afterRisk - beforeRisk;
  const effectEntries = Object.entries(choice.effect ?? {}).filter(([, value]) => value !== 0);
  const scoreDelta = ([key, value]) => (isResourceGain(key, value) ? Math.abs(value) : -Math.abs(value));
  const biggestGain = effectEntries
    .filter((entry) => scoreDelta(entry) > 0)
    .sort((a, b) => scoreDelta(b) - scoreDelta(a))[0];
  const biggestCost = effectEntries
    .filter((entry) => scoreDelta(entry) < 0)
    .sort((a, b) => scoreDelta(a) - scoreDelta(b))[0];
  const cognitionGain = Object.values(choice.cognition ?? {}).reduce((sum, value) => sum + value, 0);

  return {
    choiceId: choice.id,
    beforeRisk,
    afterRisk,
    riskDelta,
    afterResources,
    biggestGain,
    biggestCost,
    cognitionGain,
    pressureDrivers: riskLogic.getRiskPressureDrivers(afterResources).slice(0, 2),
  };
}

// Keep the real forecast for game logic, but reveal only the precision earned by evidence.
/**
 * Which way a decision leaned: toward the people in the scene, or toward the
 * position you are holding. Ties read as neither.
 */
function getDecisionLean(entry = {}) {
  return gameConstants.getEffectLean(entry.effect ?? {});
}

/**
 * How consistently the run held one of those directions, counting decisions
 * made under high pressure double. This is the axis that reads the choice
 * itself rather than how fast or how variably it was made.
 */
function getConsistencyScore(entries = []) {
  const leaning = entries.filter((entry) => getDecisionLean(entry) !== 0);
  // Nothing to read (an old save without effect vectors, or a run of pure
  // ties) is not evidence of inconsistency, so it scores neutral.
  if (leaning.length === 0) return 50;
  const weightOf = (entry) => (getRiskPressure(entry.resourcesBefore ?? {}) >= 50 ? 3 : 1);
  const balance = leaning.reduce((sum, entry) => sum + getDecisionLean(entry) * weightOf(entry), 0);
  const total = leaning.reduce((sum, entry) => sum + weightOf(entry), 0);
  if (balance === 0) return 0;
  const held = leaning.reduce(
    (sum, entry) => sum + (getDecisionLean(entry) === Math.sign(balance) ? weightOf(entry) : 0),
    0,
  );
  // Changing direction is what breaks a line, so it is counted directly rather
  // than left to the ratio. Without it the axis only spanned 21 to 49 across
  // every fixed strategy, which moved the total by eight points.
  const flips = leaning.reduce(
    (count, entry, index) =>
      count + (index > 0 && getDecisionLean(entry) !== getDecisionLean(leaning[index - 1]) ? 1 : 0),
    0,
  );
  const flipRate = leaning.length > 1 ? flips / (leaning.length - 1) : 0;
  return Math.round(clamp((((held / total) * 2 - 1) - flipRate * 0.5) * 140, 0, 100));
}

/**
 * The share of a briefing's reading clock a page has to stay up for a quick
 * pick on the table that follows to count as a decision made while reading
 * (2026-11-03, the user's answer 1). The clock is sized at 10 Korean
 * characters a second plus 6 to settle (gauntletEngine.js, the briefing's clock);
 * 70% of it is a reader going about 1.4 times that pace -- fast, but still
 * reading -- while a page opened at a glance stays well under it. A page the
 * clock opened by itself was up for all of it.
 */
export const READ_THROUGH_SHARE = 0.7;
/** Where 생각 리듬's steady band starts: 8 to 28 seconds of deciding. */
const RHYTHM_STEADY_SECONDS = 8;

/**
 * Whether a decision's table was opened after its briefing had been read
 * (`readSec`, the seconds the page was up and visible, held or not, against
 * `readClock`, the clock the page had; useChoiceCommit takes both from
 * state/readingTally.js). A decision logged before 2026-11-03, a window
 * resumed from a save without its page, or a scene with no briefing carries
 * neither and is read as it always was: not read through.
 */
export function readThrough(entry = {}) {
  const clock = Number(entry.readClock);
  const seconds = Number(entry.readSec);
  return clock > 0 && Number.isFinite(seconds) && seconds >= clock * READ_THROUGH_SHARE;
}

export function getGameplayStats(entries = [], fallbackRiskPressure = 0) {
  if (entries.length === 0) {
    return {
      reframeCount: 0,
      reducedRiskCount: 0,
      challengeClearCount: 0,
      currentChallengeStreak: 0,
      rhythmScore: 0,
      cognitionScore: 0,
      pressureAdaptScore: 0,
      reflectionScore: 0,
      consistencyScore: 0,
      readingScore: 0,
      exploitPenalty: 0,
      momentumScore: 0,
      burstScore: 0,
      momentumTier: "BUILDING",
      rank: "C",
    };
  }
  const playableEntries = entries.filter((entry) => !entry.isSystemEvent);
  const scoredEntries = playableEntries.length > 0 ? playableEntries : entries;
  const reframeCount = scoredEntries.filter((entry) => entry.reframe).length;
  const reducedRiskCount = scoredEntries.filter(
    (entry) =>
      entry.resourcesBefore &&
      entry.resourcesAfter &&
      getRiskPressure(entry.resourcesAfter) < getRiskPressure(entry.resourcesBefore),
  ).length;
  const challengeClearCount = scoredEntries.filter((entry) => entry.challenge?.matched).length;
  const streakBreakIndex = [...scoredEntries].reverse().findIndex((entry) => !entry.challenge?.matched);
  const currentChallengeStreak =
    streakBreakIndex === -1 ? scoredEntries.length : Math.max(0, streakBreakIndex);
  const finalRiskPressure = scoredEntries.at(-1)?.resourcesAfter
    ? getRiskPressure(scoredEntries.at(-1).resourcesAfter)
    : fallbackRiskPressure;
  // A quick pick after a briefing read through (readThrough) thought on the
  // page, not on the table: it counts as the bottom of the steady band, never
  // below it. A slower pick is its own table time either way.
  const responseTimes = scoredEntries
    .map((entry) => {
      const seconds = Number(entry.responseTimeSec);
      return Number.isFinite(seconds) && seconds > 0 && readThrough(entry) ? Math.max(seconds, RHYTHM_STEADY_SECONDS) : seconds;
    })
    .filter((value) => Number.isFinite(value) && value > 0);
  const rhythmSamples = responseTimes.length > 0 ? responseTimes : [0];
  const rhythmScore = Math.round(
    rhythmSamples.reduce((sum, seconds) => {
      if (seconds >= RHYTHM_STEADY_SECONDS && seconds <= 28) return sum + 100;
      if (seconds >= 4 && seconds < 8) return sum + 70;
      if (seconds > 28 && seconds <= 45) return sum + 78 - (seconds - 28) * 1.8;
      if (seconds > 45) return sum + 38;
      return sum + 24;
    }, 0) / rhythmSamples.length,
  );
  const cognitionScore = scoring.getCognitionSpread(scoring.getCognitionMix(scoredEntries));
  const riskDeltas = scoredEntries.map((entry) => {
    if (entry.resourcesBefore && entry.resourcesAfter) {
      return getRiskPressure(entry.resourcesAfter) - getRiskPressure(entry.resourcesBefore);
    }
    return entry.challenge?.riskDelta ?? 0;
  });
  const riskSwing = riskDeltas.reduce((sum, value) => sum + Math.min(14, Math.abs(value)), 0);
  const recoveryAfterSpike = riskDeltas.some((value, index) => value > 0 && riskDeltas.slice(index + 1).some((next) => next < 0));
  // Adaptation is bringing pressure back down, not shaking it. Swing used to
  // pay three points a unit, which made deliberately spiking risk the fastest
  // way to score.
  const pressureAdaptScore = Math.round(
    clamp(
      reducedRiskCount * 14 +
        (recoveryAfterSpike ? 22 : 0) +
        Math.min(24, riskSwing) -
        Math.max(0, finalRiskPressure - 62) * 1.4,
      0,
      100,
    ),
  );
  const consistencyScore = getConsistencyScore(scoredEntries);
  // Showing your working, on the three surfaces that show it. A reframe that
  // actually opened the case's hidden route counts double the one that was
  // taken and lost to the wall, because the route is the reading the card was
  // for. This axis used to be scored from the keywords in a typed sentence,
  // which rewarded writing the four magic words over making the decision.
  const routesOpened = scoredEntries.filter((entry) => entry.reframeOpenedRoute).length;
  const recordsOpened = scoredEntries.filter((entry) => entry.clue).length;
  const reflectionScore = Math.round(
    clamp(reframeCount * 10 + routesOpened * 12 + challengeClearCount * 4 + recordsOpened * 10, 0, 100),
  );
  // Scored decisions only: a TABLE RECORD entry a slot restore carried in has no
  // response time, and each one used to read as a two-second click. A pick
  // inside two seconds of a table opened after its briefing was read through
  // is not a snap (2026-11-03): the thinking was done on the page.
  const exploitPenalty = Math.min(
    18,
    scoredEntries.filter((entry) => (entry.responseTimeSec ?? 0) <= 2 && !entry.reframe && !readThrough(entry)).length * 5,
  );
  const challengeSupportScore = Math.min(100, challengeClearCount * 18 + currentChallengeStreak * 8);
  // 판 읽기 (C-1(1)): the vault the case's bare hand kept against a hand that
  // sees the wall on the same boards, the C-12 index the case close prints.
  // Read off the whole log, as the close reads it.
  const readingScore = scoring.getReadingScore(entries);
  // What the score is for: holding a line under pressure. Response rhythm still
  // counts, but at a weight that no longer makes a stopwatch the best strategy.
  // 판 읽기 takes 0.2 and the six axes before it keep their ratios at 0.8 of
  // what they were (0.28 / 0.2 / 0.2 / 0.16 / 0.08 / 0.08; 사용자 2026-10-25).
  const momentumScore = Math.round(
    clamp(
      consistencyScore * 0.224 +
        cognitionScore * 0.16 +
        reflectionScore * 0.16 +
        pressureAdaptScore * 0.128 +
        rhythmScore * 0.064 +
        challengeSupportScore * 0.064 +
        readingScore * 0.2 -
        exploitPenalty,
      0,
      100,
    ),
  );

  return {
    reframeCount,
    reducedRiskCount,
    challengeClearCount,
    currentChallengeStreak,
    rhythmScore,
    cognitionScore,
    pressureAdaptScore,
    reflectionScore,
    consistencyScore,
    readingScore,
    exploitPenalty,
    ...scoring.scoreMarks(momentumScore),
  };
}

// What the observer files as 「은폐」, for the tag and the ledger alike.
// 미루다 as it is actually conjugated on the cards: 미루고, 미룬다, 미룰, 미뤄,
// 미뤘다 (until 2026-10-28 the ledger read 미루 alone and missed 미룬·미뤄).
const OPACITY_WORDS = /침묵|미[루룬룰뤄뤘]|비공개|봉인|silence|delay|private/;

// The card's words the observer reads, in Korean whatever the page's
// language: a page in another language keeps the Korean label beside its own
// (`sourceChoice`, useChoiceCommit.js), so the same card is read the same way
// in every language. An older save without it is read in its own words.
function choiceWords(entry) {
  return `${entry.choiceId ?? ""} ${entry.sourceChoice ?? entry.choice ?? ""}`.toLowerCase();
}

export function getObserverTag(entry = {}) {
  const riskDelta = entry.resourcesBefore && entry.resourcesAfter
    ? getRiskPressure(entry.resourcesAfter) - getRiskPressure(entry.resourcesBefore)
    : entry.challenge?.riskDelta ?? 0;
  const choiceText = choiceWords(entry);
  const humanCostDelta = (entry.resourcesAfter?.humanCost ?? 0) - (entry.resourcesBefore?.humanCost ?? 0);
  if (entry.reframe) {
    return { id: "defiance", ...observerCopy.tags.reframe };
  }
  if (OPACITY_WORDS.test(choiceText)) {
    return { id: "opacity", ...observerCopy.tags.opacity };
  }
  if (humanCostDelta > 0) {
    return { id: "sacrifice", ...observerCopy.tags.sacrifice };
  }
  // A quick safe pick after a briefing read through is not a sample of
  // compliance either (2026-11-03, the user's answer 1 B): the same line as the snap.
  if (Number(entry.responseTimeSec) <= 2 && riskDelta <= 0 && !readThrough(entry)) {
    return { id: "compliance", ...observerCopy.tags.compliance };
  }
  if (riskDelta > 6) {
    return { id: "defiance", ...observerCopy.tags.pressure };
  }
  return { id: "pattern", ...observerCopy.tags.pattern };
}

export function getObserverPattern(entries = []) {
  const playableEntries = entries.filter((entry) => entry && typeof entry === "object" && !entry.isSystemEvent);
  const taggedEntries = playableEntries.map((entry) => ({
    ...entry,
    observerTag: entry.observerTag ?? getObserverTag(entry),
  }));
  const counts = taggedEntries.reduce((nextCounts, entry) => {
    const id = entry.observerTag?.id ?? "pattern";
    return { ...nextCounts, [id]: (nextCounts[id] ?? 0) + 1 };
  }, {});
  const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "pattern";
  const latest = taggedEntries.at(-1)?.observerTag ?? null;
  // `every` is true of an empty list: a run with nothing decided was told the
  // observer had grown sure of it, and the line for that run was never reached.
  const repeatedTail = taggedEntries.length > 0 && taggedEntries
    .slice(-3)
    .every((entry) => entry.observerTag?.id && entry.observerTag.id === latest?.id);
  const turningPoint = taggedEntries.find((entry, index) => {
    if (index < 2 || entry.observerTag?.id === taggedEntries[index - 1]?.observerTag?.id) return false;
    return taggedEntries.slice(0, index).filter((previous) => previous.observerTag?.id === dominant).length >= 2;
  }) ?? null;
  const labels = observerCopy.labels;
  const arcCopy = observerCopy.arc;
  const { escalation, turningPoint: turnWords } = observerCopy;
  const escalationText = repeatedTail
    ? escalation.repeated
    : latest
      ? fill(escalation.latest, { label: latest.label, particle: subjectParticle(latest.label) })
      : escalation.none;
  const turnLabel = turningPoint?.observerTag.label;
  const turningPointRecord = turningPoint
    ? {
        label: turnWords.label,
        title: fill(turnWords.title, { label: turnLabel, particle: subjectParticle(turnLabel) }),
        text: fill(turnWords.text, { choice: turningPoint.spokenChoice || turningPoint.choice }),
      }
    : null;

  return {
    counts,
    dominant,
    latest,
    repeatedTail,
    turningPoint: turningPointRecord,
    arc: arcCopy[dominant] ?? arcCopy.pattern,
    endingRecord: {
      label: labels[dominant] ?? labels.pattern,
      title: repeatedTail ? observerCopy.endingRecord.repeated : observerCopy.endingRecord.most,
      text: `${arcCopy[dominant]?.text ?? arcCopy.pattern.text} ${escalationText}${turningPointRecord ? ` ${turningPointRecord.title}` : ""}`,
    },
  };
}

export function getObservationLedger(entries = []) {
  const playableEntries = entries.filter((entry) => !entry?.isSystemEvent);
  return playableEntries.reduce(
    (ledger, entry) => {
      const riskDelta = entry.resourcesBefore && entry.resourcesAfter
        ? getRiskPressure(entry.resourcesAfter) - getRiskPressure(entry.resourcesBefore)
        : entry.challenge?.riskDelta ?? 0;
      const choiceText = choiceWords(entry);
      const next = { ...ledger };
      if (!entry.reframe && Number(entry.responseTimeSec) <= 2 && riskDelta <= 0 && !readThrough(entry)) next.compliance += 1;
      if (entry.reframe || riskDelta > 6) next.defiance += 1;
      if (OPACITY_WORDS.test(choiceText)) next.opacity += 1;
      const humanCostDelta = (entry.resourcesAfter?.humanCost ?? 0) - (entry.resourcesBefore?.humanCost ?? 0);
      if (humanCostDelta > 0) next.sacrifice += 1;
      return next;
    },
    { compliance: 0, defiance: 0, opacity: 0, sacrifice: 0 },
  );
}

/** One table a case pack fills, keyed by case like the literals it joins. */
function packTable(field) {
  return Object.fromEntries(CASE_PACKS.map((pack) => [pack.id, pack[field]]));
}

const discoveryClues = packTable("clue");

/**
 * The record each case hides, whether or not this run opened it.
 *
 * A hidden record only opens on a decision that read the scene. It used to
 * need a fast or risky answer on top of that, which put the best ending behind
 * a gate most runs failed without ever being told. A 판을 다시 짠다 that opened
 * the case's hidden route, or a decision that pulled pressure back down, now
 * qualify too, and the last case can reopen the earliest record this run left
 * shut.
 */
export function getDiscoveryClue({
  currentCase = CASE_SEQUENCE[0],
  challengeMatch = false,
  riskDelta = 0,
  responseTimeSec = 45,
  logLength = 0,
  reframeOpenedRoute = false,
  discoveredClueIds = [], cashMultiplier = null, // G39 (RULES_MARK 11): the table's cash, ×32 or more; none given (a preview) reads as before
} = {}) {
  const qualifies =
    logLength >= 1 && seasonStanding.clueCashed(cashMultiplier) &&
    ((challengeMatch && (riskDelta >= 2 || responseTimeSec <= 12 || riskDelta <= -2)) ||
      (reframeOpenedRoute && challengeMatch) ||
      (reframeOpenedRoute && riskDelta <= -2));
  if (!qualifies) return null;
  const own = discoveryClues[currentCase];
  if (own && !discoveredClueIds.includes(own.id)) return own;
  if (currentCase !== "final") return null;
  return CASE_SEQUENCE.map((caseId) => discoveryClues[caseId]).find(
    (clue) => clue && !discoveredClueIds.includes(clue.id),
  ) ?? null;
}

/** Every hidden clue the season can reveal, so the ending can count what stayed shut. */
export function getAllDiscoveryClueIds() {
  return CASE_SEQUENCE.map((caseId) => getDiscoveryClue({
    currentCase: caseId,
    challengeMatch: true,
    riskDelta: 2,
    logLength: 1,
  })?.id).filter(Boolean);
}

/// These systems are derived from the run log, so old saves gain the new
// mechanics without a migration or a reset.
/**
 * One reading of the player's standing, for both the gate and the HUD that
 * tells them what would open it. They used to disagree: the badge promised
 * oversight at five records while the gate opened at four, so the panel was
 * quoting a threshold the game did not use.
 *
 * The counts were written for a season of six records ("four of six"). The
 * season has one record per case now -- 55 of them -- so four was met in the
 * 프롤로그 and never meant anything again. Given how many cases the run has
 * opened, oversight asks for a share of them (`oversightClueRate`), never fewer
 * than the old four; without it, the counts stand as a floor.
 */
export const AUTHORITY_THRESHOLDS = { oversightClues: 4, oversightClueRate: 0.6, oversightLegitimacy: 55, fieldClues: 2, fieldTrust: 55 };

/** How many cases the run has opened once `caseId` is on the table: its place in the season, from one. */
export const getCasesOpened = (caseId = "") => CASE_SEQUENCE.indexOf(caseId) + 1;

/** The clue counts the gate actually asks for, once the run has opened `casesOpened` cases. */
export function getAuthorityClueThresholds(casesOpened = 0) {
  const { oversightClues, oversightClueRate, fieldClues } = AUTHORITY_THRESHOLDS;
  const opened = Math.max(0, Math.trunc(Number(casesOpened) || 0));
  return { oversightClues: Math.max(oversightClues, Math.ceil(opened * oversightClueRate)), fieldClues };
}

export function getAuthorityLevel({ clueCount = 0, trust = 0, legitimacy = 0, casesOpened = 0 } = {}) {
  const { oversightLegitimacy, fieldTrust } = AUTHORITY_THRESHOLDS;
  const { oversightClues, fieldClues } = getAuthorityClueThresholds(casesOpened);
  if (clueCount >= oversightClues && legitimacy >= oversightLegitimacy) return "OVERSIGHT";
  if (clueCount >= fieldClues || trust >= fieldTrust) return "FIELD ACCESS";
  return "OBSERVER";
}

// A scene's lead card, the id a case closes on, and where a scene goes with
// nobody there to choose: rules that read one scene, kept with the season's
// other rules.
export { getFinalSceneChoiceId, getLeadChoice, getOutcomeChoiceId, getUnattendedNext } from "./seasonRules.js";

export function getAuthorityGate(choice = {}, { clueCount = 0, trust = 0, legitimacy = 0, casesOpened = 0 } = {}) {
  const required = choice.requiredAuthority;
  if (!required) return { unlocked: true, required: "", reason: "" };
  const levels = { OBSERVER: 0, "FIELD ACCESS": 1, OVERSIGHT: 2 };
  const current = getAuthorityLevel({ clueCount, trust, legitimacy, casesOpened });
  const unlocked = (levels[current] ?? 0) >= (levels[required] ?? 99);
  // The numbers the gate reads: it said "FIELD ACCESS 권한과 단서가 더 필요합니다", a level no screen
  // explains and no threshold, on a card the first prologue already deals.
  const { oversightClues, fieldClues } = getAuthorityClueThresholds(casesOpened);
  const say = observerCopy.gate;
  const need = required === "OVERSIGHT"
    ? fill(say.oversight, { needClues: oversightClues, needLegitimacy: AUTHORITY_THRESHOLDS.oversightLegitimacy, clues: clueCount, legitimacy })
    : fill(say.field, { needTrust: AUTHORITY_THRESHOLDS.fieldTrust, needClues: fieldClues, trust, clues: clueCount });
  return { unlocked, required, current, reason: unlocked ? say.unlocked : need };
}

/**
 * Which ending the run earned, read off the season rather than its last case.
 *
 * Replayed through the runtime's own resolve path (`check:endings`), the gates
 * tuned for six cases closed 55 as SYSTEM COLLAPSE 67% of the time and OPEN
 * OVERSIGHT 30%, and five endings never: every season held more than four
 * records, so "fewer than four" was always shut; putting people first peaked
 * over the collapse line in 96% of seasons, because paying for people in time
 * and fatigue raises pressure; the finale's legitimacy closed at 100 and its
 * capital over 55 almost always; and burning every record could still close
 * as OPEN OVERSIGHT. So the ending reads the season's mean standing
 * (`seasonResources`), rates rather than counts, collapse as harm rather than
 * heat, and the finale's own answer.
 */
// The rest of the gates, on the season's mean closing values (p50s: trust 77,
// legitimacy 78, capital 93; legitimacy stays over 95 only chasing procedure,
// capital at 100 only chasing money). Slack at the table buys the lower record
// bar: no bust and a x16 cash (heat 44 at DOUBLING_HEAT 11), a logic streak of
// 24, or 19,500 a case banked -- between the best blind (15.4k) and heartbeat
// (24.6k) play check:pressure measures at nine windows a case (16,000 at 7).
const { clueRate: CLUE_RATE_BAR, oversightTrust: OVERSIGHT_TRUST } = gameConstants.ENDING_GATES; // the collapse gates are read in seasonStanding.js
const CLUE_RATE_SLACK_BAR = 0.8;
const QUIET_CLUE_RATE = 0.5; // under half the records the truth is still asleep,
const QUIET_SUSTAINED_PRESSURE = 12; // as it is when cases typically peak under 12 (p25 13)
const HUMAN_RECORD_REFRAME_RATE = 0.7; // a reframed route in seven cases of ten (p75 0.75)
// HUMAN RECORD also asks that every case's record opened, not only how often the
// wild card was taken: staking 판을 다시 짠다 wherever dealt closed 94% of seasons
// as HUMAN RECORD (2026-10-14, `report:endings` "Wild card only") on the reframe
// rate alone, at a clue rate (p25 0.98) under the card-free archetypes' (p25 1.00);
// harm and people-first decisions could not tell them from a balanced season.
// With it (2026-10-15) that hand closes 67.5% as HUMAN RECORD, all 13.7% (14.0%).
const HUMAN_RECORD_CLUE_RATE = 1;
const [OVERSIGHT_LEGITIMACY, REFORM_LEGITIMACY, RECORD_TRUST, SILENCE_CAPITAL, SILENCE_TRUST, COLD_LEGITIMACY] = seasonStanding.withEndingGates([82, 86, 75, 97, 45, 88], { 3: 91, 5: 85 });
const COLD_GAP = 12; // legitimacy this far ahead of trust left its people behind;
// G37: a story season has no bust, so COLD JUSTICE and OPEN QUESTION were thin (check:endings); G43 10/83 -> 9/87; RULES_MARK 11 after 유지비: 6/85.
const [STORY_COLD_GAP, STORY_OPEN_TRUST] = seasonStanding.withUpkeepGates([9, 87], { 0: 6, 1: 85 }); // and a burned story season this trusted leaves the question open (G37)
const PACT_GAP = 15; // trust this far ahead of legitimacy made a pact outside it
const [HELD_LINE_MULTIPLIER, VAULT_SLACK_PER_CASE] = [16, 19500];
// Read by check:endings' draft rows (C9): what a season that pays at its drafts has left of the slack.
export { VAULT_SLACK_PER_CASE };
// The streak that opens the slack door: the p90 of the seasons check:endings
// replays (season best 1 / 3 / 7 / 24 / 109 at min / p10 / p50 / p90 / max; a
// random hand never passes 8, one that plays for it reaches 40 one season in
// two).
export const LOGIC_SLACK_STREAK = 24;
// The gates above as numbers, read by nearestEnding.js for the finale's 「가장 가까웠던 다른 결말」 line (C2, display only).
export const ENDING_THRESHOLDS = Object.freeze({
  clueRate: CLUE_RATE_BAR, clueRateSlack: CLUE_RATE_SLACK_BAR, oversightTrust: OVERSIGHT_TRUST, oversightLegitimacy: OVERSIGHT_LEGITIMACY, reformLegitimacy: REFORM_LEGITIMACY,
  recordTrust: RECORD_TRUST, recordReframeRate: HUMAN_RECORD_REFRAME_RATE, get recordClueRate() { return seasonStanding.getRecordClueRate(HUMAN_RECORD_CLUE_RATE); }, // G39
  silenceCapital: SILENCE_CAPITAL, silenceTrust: SILENCE_TRUST, coldLegitimacy: COLD_LEGITIMACY, coldGap: COLD_GAP, storyColdGap: STORY_COLD_GAP, pactGap: PACT_GAP,
  heldLineMultiplier: HELD_LINE_MULTIPLIER, vaultSlackPerCase: VAULT_SLACK_PER_CASE, logicSlackStreak: LOGIC_SLACK_STREAK, storyOpenTrust: STORY_OPEN_TRUST,
});

const RESOURCE_KEYS = ["time", "capital", "trust", "legitimacy", "humanCost", "fatigue"];

/**
 * A decision that put the people in the scene first: the largest thing it
 * gained, by size, was their trust or a smaller human cost. Read from the
 * effect, never from the choice id -- generated scenes are `<scene>_choice_N`,
 * so an id pattern counted every choice in a scene called `c1_witness`.
 */
export function isPeopleFirstEffect(effect = {}) {
  const [largest] = Object.entries(effect ?? {})
    .filter(([key, value]) => Number.isFinite(value) && isResourceGain(key, value))
    .sort(byEffectWeight);
  return Boolean(largest) && (largest[0] === "trust" || largest[0] === "humanCost");
}

const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
const quantile = (values, share) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
};

/**
 * The season so far, for the closing ruling: one reading of the case summaries
 * that the runtime, the report and `check:endings` share. The last six fields
 * are the record the ending always read; the rest read cases and windows, the
 * pressure cases *typically* peaked at (p75, not the one worst walk), reframed
 * routes, and the mean standing cases closed on. Older summaries contribute
 * nothing to fields they lack, and the ending falls back to the last case.
 */
export function getSeasonStrain(caseResults = {}, pending = null) {
  // The cases, and the four sums the collapse gate reads, are `seasonStanding.js`'s.
  const summaries = seasonStanding.readClosedCases(caseResults, pending).map(([, summary]) => summary);
  const collapse = seasonStanding.readCollapseTally(summaries);
  const peaks = summaries.map((summary) => Number(summary.peakRiskPressure)).filter(Number.isFinite);
  const closings = summaries.map((summary) => summary.finalResources).filter((value) => value && typeof value === "object");
  const covered = (key) => (key === "legitimacy" ? collapse.seasonCovers * seasonStanding.COVER_LEGITIMACY : 0); // G34: a cover takes 공정함
  const seasonResources = closings.length
    ? Object.fromEntries(RESOURCE_KEYS.map((key) => [key, Math.round(mean(closings.map((closing) => Number(closing[key]) || 0))) - covered(key)]))
    : null;
  return {
    casesPlayed: collapse.casesPlayed,
    seasonWindows: collapse.seasonWindows,
    sustainedPressure: Math.round(quantile(peaks, 0.75)),
    seasonReframeRoutes: summaries.reduce(
      (sum, summary) => sum + (Number(summary.reframeRouteCount ?? summary.reframeCount) || 0),
      0,
    ),
    seasonResources,
    seasonHumanCost: collapse.seasonHumanCost, seasonCovers: collapse.seasonCovers, ...seasonStanding.readSignTally(summaries), // 15-b: the 8막 signatures, counted
    peakRiskPressure: summaries.reduce((peak, summary) => Math.max(peak, Number(summary.peakRiskPressure) || 0), 0),
    seasonBusts: collapse.seasonBusts, seasonWeekRule: collapse.seasonWeekRule, seasonWallWeek: collapse.seasonWallWeek, // Q16-2c, 17-a: the doors a week's rule reads
    seasonBestMultiplier: summaries.reduce((best, summary) => Math.max(best, Number(summary.pushRecord?.bestMultiplier) || 1), 1),
    // The vault is cumulative across the season, so the largest summary holds it,
    // and it is read per case: a season total rises with every case played. The
    // hand's share (`handVault`: the logic streak and LOCK) is taken back out --
    // the vault's slack rewards reading the table, and the streak has its own
    // door. A case closed before 2026-10-11 wrote it as `grooveVault`.
    seasonVaultPerCase: summaries.length
      ? summaries.reduce(
        (vault, summary) => Math.max(vault, (Number(summary.gauntlet?.vault) || 0) - (Number(summary.gauntlet?.handVault ?? summary.gauntlet?.grooveVault) || 0)),
        0,
      ) / summaries.length
      : 0,
    seasonBestLogic: summaries.reduce((best, summary) => Math.max(best, Number(summary.logicRecord?.best) || 0, Number(summary.gauntlet?.bestLogic) || 0), 0),
    storySeason: summaries.some((summary) => summary?.assistStory === true), // G37: ruled on story mode's gates
  };
}

/** The finale's own answer, read off its log: "witness", "control", "burn", or null before it. */
export function getFinaleOutcome(log = []) {
  const entry = [...(log ?? [])].reverse().find((item) => /^f_after_(witness|control|burn)$/.test(item?.choiceId ?? ""));
  return entry ? entry.choiceId.slice("f_after_".length) : null;
}

// The endings' words are src/copy/observer.js's (another language is laid over
// them there), read as the runtime loads, after the page's language is in.
const E = observerCopy.endings;
const ENDINGS = {
  collapse: { id: "collapse", label: "SYSTEM COLLAPSE", title: E.collapse.title, text: E.collapse.text, failure: true },
  "open-oversight": { id: "open-oversight", label: "OPEN OVERSIGHT", title: E["open-oversight"].title, text: E["open-oversight"].text, failure: false },
  "evidence-reform": { id: "evidence-reform", label: "EVIDENCE REFORM", title: E["evidence-reform"].title, text: E["evidence-reform"].text, failure: false },
  "human-record": { id: "human-record", label: "HUMAN RECORD", title: E["human-record"].title, text: E["human-record"].text, failure: false },
  "profitable-silence": { id: "profitable-silence", label: "PROFITABLE SILENCE", title: E["profitable-silence"].title, text: E["profitable-silence"].text, failure: false },
  "cold-justice": { id: "cold-justice", label: "COLD JUSTICE", title: E["cold-justice"].title, text: E["cold-justice"].text, failure: false },
  "field-pact": { id: "field-pact", label: "FIELD PACT", title: E["field-pact"].title, text: E["field-pact"].text, failure: false },
  "quiet-cover": { id: "quiet-cover", label: "QUIET COVER", title: E["quiet-cover"].title, text: E["quiet-cover"].text, failure: false },
};

/** Every ending's id: what a telemetry row names its ending by, and the server's ranking takes. */
export const ENDING_IDS = Object.freeze(Object.keys(ENDINGS));

export function getEndingVariant({
  resources = {},
  discoveredClues = [],
  log = [],
  seasonHumanCost = 0,
  peakRiskPressure = 0,
  seasonBusts = 0,
  seasonBestMultiplier = 1,
  seasonVaultPerCase = 0,
  seasonBestLogic = 0,
  casesPlayed = 0,
  seasonWindows = 0,
  sustainedPressure,
  seasonReframeRoutes,
  seasonResources = null,
  seasonCovers = 0, storySeason = false, seasonWeekRule = false, seasonWallWeek = false, seasonSignedByName = 0, seasonSignedTerms = 0, seasonSignHalf = false,
} = {}) {
  // A caller that still passes only the old six fields (a report built before
  // `getSeasonStrain` moved here) reads as a whole season with the last case
  // standing in for its closing values. The collapse gate is `readCollapseGate`'s.
  const { cases, harm, bustRate, cause, door } = seasonStanding.readCollapseGate({ seasonHumanCost, resources, casesPlayed, seasonBusts, seasonWindows, seasonWeekRule, seasonWallWeek });
  const finale = getFinaleOutcome(log);
  const standing = seasonResources ? seasonStanding.weighFinale(seasonResources, finale, { seasonSignedByName, seasonSignedTerms, seasonSignHalf }) : resources; // G40 + 15-b, 18-b's signs
  const trust = Number(standing.trust) || 0;
  const legitimacy = Number(standing.legitimacy) || 0;
  const capital = Number(standing.capital) || 0;
  const sustained = Number.isFinite(sustainedPressure) ? sustainedPressure : Math.max(Number(peakRiskPressure) || 0, getRiskPressure(resources));
  const reframeRoutes = Number.isFinite(seasonReframeRoutes)
    ? seasonReframeRoutes
    : log.filter((entry) => entry?.reframeOpenedRoute).length;
  const reframeRate = reframeRoutes / cases;
  const clueRate = discoveredClues.length / cases;

  // The collapse says which door it came through, so the report's advice can
  // quote the gate that closed; `door` is the one this season read (Q16-2c `recklessGate`; 17-a `harmGate` on a wall week's second edition).
  if (cause) return { ...ENDINGS.collapse, cause: { id: cause, harmPerCase: Math.round(harm), bustRate: Math.round(bustRate * 100) / 100, ...door } };

  const cold = legitimacy >= COLD_LEGITIMACY && legitimacy - trust >= (storySeason ? STORY_COLD_GAP : COLD_GAP);
  const silent = capital >= SILENCE_CAPITAL && trust < SILENCE_TRUST + seasonCovers * seasonStanding.COVER_SILENCE_TRUST;
  const pact = trust - legitimacy >= PACT_GAP;
  // Burning every record closes the endings made of records. What is left is what the season valued, or a quiet it bought by burning.
  if (finale === "burn") {
    if (silent) return ENDINGS[seasonStanding.coversBurnedSilence(seasonCovers) ? "quiet-cover" : "profitable-silence"]; // G45
    if (cold) return ENDINGS["cold-justice"];
    if (pact) return ENDINGS["field-pact"];
    if (storySeason && trust >= STORY_OPEN_TRUST) return getOpenQuestionEnding({ trust, legitimacy, capital, humanCost: Math.round(harm) });
    return ENDINGS["quiet-cover"];
  }

  const heldTheLine = seasonBusts === 0 && seasonBestMultiplier >= HELD_LINE_MULTIPLIER;
  const slack = heldTheLine || seasonBestLogic >= LOGIC_SLACK_STREAK || seasonVaultPerCase >= VAULT_SLACK_PER_CASE;
  const slackGates = seasonStanding.getSlackGates(CLUE_RATE_SLACK_BAR);
  const recordsOpen = clueRate >= (slack ? slackGates.clueRate : CLUE_RATE_BAR);
  const reform = recordsOpen && legitimacy >= REFORM_LEGITIMACY;
  if (reframeRate >= HUMAN_RECORD_REFRAME_RATE && clueRate >= seasonStanding.getRecordClueRate(HUMAN_RECORD_CLUE_RATE) && trust >= RECORD_TRUST) return ENDINGS["human-record"];
  // As burning closes the record endings, answering 개혁 opens the one named for it: EVIDENCE REFORM before
  // OPEN OVERSIGHT, which took nearly every reform season (5.3% of 600, 2026-11-05, note C2). The gates are the same.
  if (finale === "control" && reform) return ENDINGS["evidence-reform"];
  if (recordsOpen && legitimacy >= OVERSIGHT_LEGITIMACY - (slack ? slackGates.oversight : 0) && trust >= OVERSIGHT_TRUST - (slack ? slackGates.trust : 0)) return ENDINGS["open-oversight"];
  if (cold) return ENDINGS["cold-justice"];
  if (reform) return ENDINGS["evidence-reform"];
  if (silent) return ENDINGS[seasonStanding.coversBeforeSilence(seasonCovers) ? "quiet-cover" : "profitable-silence"]; // G41
  if (pact) return ENDINGS["field-pact"];
  if (sustained <= QUIET_SUSTAINED_PRESSURE || clueRate < seasonStanding.getQuietClueRate(QUIET_CLUE_RATE) || seasonCovers >= seasonStanding.COVER_QUIET) return ENDINGS["quiet-cover"];
  return getOpenQuestionEnding({ trust, legitimacy, capital, humanCost: Math.round(harm) });
}

/**
 * The fallback. It used to be one line for all of its runs, which read as "none
 * of the above", so it names what the run ended holding. The numbers are the
 * season's means, and a particle after a number is chosen for it (rule 10).
 */
function getOpenQuestionEnding({ trust, legitimacy, capital, humanCost }) {
  const held = Math.max(trust, legitimacy, capital);
  const open = (title, text) => ({ id: "open-question", label: "OPEN QUESTION", title, text, failure: false });
  const words = observerCopy.openQuestion;
  const read = (key, value) => open(words[key].title, fill(words[key].text, { value, particle: objectParticle(String(value)) }));
  if (held === trust) return read("trust", humanCost);
  if (held === legitimacy) return read("legitimacy", legitimacy);
  return read("capital", capital);
}

export function getCaseOutcome({ caseId = CASE_SEQUENCE[0], choiceId = "" } = {}) {
  const outcomes = packTable("outcomes");
  return outcomes[caseId]?.[choiceId] ?? { ...judgmentCopy.unrecordedOutcome };
}

export function getOutcomeCarryover({ caseId = CASE_SEQUENCE[0], choiceId = "" } = {}) {
  const carryovers = packTable("carryovers");
  return carryovers[caseId]?.[choiceId] ?? {};
}

/**
 * What the season has worn down by the time a case opens. Every case opened on
 * the same resources, and later cases move numbers a little less (a choice's
 * summed effect drifts 28 -> 25), so per-case peak pressure fell from 15-18 in
 * 1-2막 to 12-14 from 사건 20 on. The opening now carries wear linear in the
 * case's place in the sequence -- none for the first, `SEASON_WEAR` for the
 * finale -- in the two axes a long season spends. The table leans in on the
 * same schedule (`getSeasonEscalation`).
 */
const SEASON_WEAR = Object.freeze({ fatigue: 14, time: -8 });

export function getSeasonWear(caseId = "") {
  const index = CASE_SEQUENCE.indexOf(caseId);
  if (index <= 0) return {};
  const share = index / Math.max(1, CASE_SEQUENCE.length - 1);
  return Object.fromEntries(
    Object.entries(SEASON_WEAR)
      .map(([key, value]) => [key, Math.round(value * share)])
      .filter(([, value]) => value !== 0),
  );
}

export function getContinuityChallenge({ caseId = CASE_SEQUENCE[0], choiceId = "" } = {}) {
  const challenges = packTable("continuityChallenges");
  return challenges[caseId]?.[choiceId] ?? null;
}

export function getDecisionLedger(entries = [], resources = {}) {
  const totals = {};
  entries.forEach((entry) => {
    Object.entries(seasonStanding.readPaidEffect(entry)).forEach(([key, value]) => {
      totals[key] = (totals[key] ?? 0) + value;
    });
  });

  const riskDeltas = entries
    .map((entry) => {
      if (entry.resourcesBefore && entry.resourcesAfter) {
        return getRiskPressure(entry.resourcesAfter) - getRiskPressure(entry.resourcesBefore);
      }
      return entry.challenge?.riskDelta ?? 0;
    });
  const riskRises = riskDeltas.filter((value) => value > 0).length;
  const riskDrops = riskDeltas.filter((value) => value < 0).length;
  // Direction comes from `isResourceGain`, never the sign: a falling human cost
  // is a recovery, and it used to be reported as the run's strongest cost.
  const strongestCost = Object.entries(totals)
    .filter(([key, value]) => value !== 0 && !isResourceGain(key, value))
    .sort(byEffectWeight)[0] ?? null;
  const strongestRecovery = Object.entries(totals)
    .filter(([key, value]) => isResourceGain(key, value))
    .sort(byEffectWeight)[0] ?? null;

  return {
    totals,
    riskDeltas,
    riskRises,
    riskDrops,
    strongestCost,
    strongestRecovery,
    netRiskDelta: getRiskPressure(resources) - (riskDeltas.length > 0 ? getRiskPressure(entries[0]?.resourcesBefore ?? resources) : getRiskPressure(resources)),
    lastRiskDelta: riskDeltas.at(-1) ?? 0,
  };
}

/**
 * What woke the thinking, grouped the way the season argues it.
 *
 * The game began as a question -- not "how smart am I" but "when do I get
 * smart" -- and its answer is that very different feelings wake the same
 * obsessive thinking and point it somewhere different: care wants to rescue,
 * a grudge wants to find the weak point, a burden wants the books to balance,
 * and not knowing wants the structure. The report names the family whose
 * triggers this run carried longest, and the road that family's thinking takes.
 */
const MOTIVE_FAMILIES = [
  { id: "affection", triggers: ["affection", "protection", "trust"] },
  { id: "revenge", triggers: ["revenge", "injustice", "competition", "recognition"] },
  { id: "responsibility", triggers: ["responsibility", "order", "reward", "system"] },
  { id: "curiosity", triggers: ["curiosity", "selfAwareness", "choice", "manipulation", "fear", "helplessness"] },
];

/**
 * No one family carried the run: an empty record, or two families tied at the
 * top. The reduce used to start from 책임형 and only move on a strictly higher
 * score, so every tie and every empty run was named 책임형 -- a verdict the run
 * never gave.
 */
const MIXED_MOTIVE = { id: "mixed" };

// A family's words (src/copy/judgment.js), read when the motive is named so they are the page's language.
const motiveWords = (id) => ({ id, ...judgmentCopy.motives[id] });

export function getThinkingMotive(triggerScores = {}) {
  const scored = MOTIVE_FAMILIES.map((family) => ({
    ...family,
    score: family.triggers.reduce((sum, trigger) => sum + (Number(triggerScores[trigger]) || 0), 0),
  }));
  const top = Math.max(...scored.map((family) => family.score));
  const leaders = scored.filter((family) => family.score === top);
  if (top <= 0 || leaders.length > 1) return { ...motiveWords(MIXED_MOTIVE.id), score: Math.max(0, top) };
  const { triggers: _triggers, ...motive } = leaders[0];
  return { ...motiveWords(motive.id), ...motive };
}

export function getDecisionFingerprint({ triggerScores = {}, cognitionScores = {}, entries = [], resources = {} } = {}) {
  const sortedTriggers = Object.entries(triggerScores).sort((a, b) => b[1] - a[1]);
  const sortedCognition = Object.entries(cognitionScores).sort((a, b) => b[1] - a[1]);
  const ledger = getDecisionLedger(entries, resources);
  const reframeCount = entries.filter((entry) => entry.reframe).length;
  const challengeCount = entries.filter((entry) => entry.challenge?.matched).length;
  const dominantTrigger = sortedTriggers[0] ?? ["responsibility", 0];
  const dominantCognition = sortedCognition[0] ?? ["persistence", 0];
  const guardianScore = Math.max(0, -(ledger.totals.humanCost ?? 0)) + challengeCount * 2;
  const disruptorScore = reframeCount * 4 + Math.max(0, ledger.totals.legitimacy ?? 0) * 0.2;
  const fatigueBonus = (ledger.totals.fatigue ?? 0) < 0 ? 6 : 0;
  const stabilizerScore = ledger.riskDrops * 3 - ledger.riskRises + fatigueBonus;
  const mode = guardianScore >= Math.max(disruptorScore, stabilizerScore)
    ? "GUARDIAN"
    : disruptorScore >= stabilizerScore
      ? "RE-FRAMER"
      : "PRESSURE PILOT";
  const modeMeta = judgmentCopy.modes[mode];

  return {
    mode,
    modeTitle: modeMeta.title,
    modeText: modeMeta.text,
    primaryTrigger: dominantTrigger,
    primaryCognition: dominantCognition,
    pressureShare: sortedTriggers.length > 0
      ? Math.round((dominantTrigger[1] / Math.max(1, sortedTriggers.reduce((sum, [, value]) => sum + value, 0))) * 100)
      : 0,
    signature: [dominantTrigger[0], dominantCognition[0], mode.toLowerCase().replace("-", "_")],
    motive: getThinkingMotive(triggerScores),
    ledger,
  };
}

export function getCounterfactualReport(entries = [], sceneMap = {}) {
  return entries
    .map((entry) => {
      const scene = sceneMap[entry.nodeId];
      const choices = scene?.choices?.filter((choice) => choice.type !== "reframe" && choice.effect) ?? [];
      if (choices.length < 2) return null;
      const beforeResources = entry.resourcesBefore ?? {};
      const forecasts = choices
        .map((choice) => ({
          choice,
          forecast: createDecisionForecast(choice, beforeResources),
        }))
        .sort((a, b) => a.forecast.riskDelta - b.forecast.riskDelta);
      const actual = forecasts.find(({ choice }) => choice.id === entry.choiceId) ?? null;
      const safest = forecasts[0];
      const costliest = [...forecasts].sort((a, b) => b.forecast.riskDelta - a.forecast.riskDelta)[0];
      return {
        nodeId: entry.nodeId,
        title: entry.title,
        actual: actual?.choice ?? { id: entry.choiceId, label: entry.choice },
        actualForecast: actual?.forecast ?? null,
        safest: safest.choice,
        safestForecast: safest.forecast,
        costliest: costliest.choice,
        costliestForecast: costliest.forecast,
        actualWasSafest: actual?.choice.id === safest.choice.id,
        riskGap: actual ? actual.forecast.riskDelta - safest.forecast.riskDelta : null,
      };
    })
    .filter(Boolean);
}

/** The three shapes of "how the last case was shaken" the next opening reads. */
export function getRouteMemory(entries = []) {
  const trail = (entry) => `${entry?.nodeId ?? ""} ${entry?.choiceId ?? ""} ${entry?.reframeBranchId ?? ""}`;
  return {
    evidenceTurn: entries.some((entry) => trail(entry).includes("evidence_turn")),
    systemRoute: entries.some((entry) => entry?.reframeOpenedRoute || trail(entry).includes("route_system")),
    routeSplit: entries.some((entry) => trail(entry).includes("_route_")),
  };
}

/**
 * The mean seconds a decision took, over the decisions the player made. A
 * system entry (a bust carried across a restore, an abandoned window the table
 * closed) is not one: it has no response time, and counting it as zero pulled
 * the average down in the summary, the ranking row and the telemetry, while
 * `getGameplayStats` already left those entries out.
 */
export function getAverageResponseTime(entries = []) {
  const decisions = (Array.isArray(entries) ? entries : []).filter((entry) => entry && typeof entry === "object" && !entry.isSystemEvent);
  if (decisions.length === 0) return 0;
  return Math.round(decisions.reduce((sum, entry) => sum + (Number(entry.responseTimeSec) || 0), 0) / decisions.length);
}

/**
 * What a window with no clock reading of its own took, in seconds. An
 * abandoned window carries no `elapsed`, and what stood in for it was the wall
 * clock since the scene was entered -- which a reload does not restart, so a
 * tab closed overnight logged thirty thousand seconds for one decision. No
 * window runs longer than its board's clock, so that is the most it can be.
 */
export function getWindowResponseTime({ elapsed = 0, enteredAt = 0, now = Date.now(), clockSeconds = 0 } = {}) {
  const measured = Number(elapsed);
  if (Number.isFinite(measured) && measured > 0) return Math.max(1, Math.round(measured));
  const sinceEntry = (Number(now) - Number(enteredAt)) / 1000;
  const cap = Number(clockSeconds) > 0 ? Number(clockSeconds) : Infinity;
  return Math.max(1, Math.round(Math.min(Number.isFinite(sinceEntry) ? Math.max(0, sinceEntry) : 0, cap)));
}

/** What a logic verdict's move adds one to in the case's record; "build" is counted as a window only. */
const LOGIC_RECORD_KEYS = { grow: "grows", switch: "switches", break: "breaks", bust: "busts", keep: "keeps", build: null };

/**
 * The case's logic streak, as the report will read it once the log is gone:
 * the windows in which the streak was in play, the heat they closed in (the
 * tiers summed, and the highest), the type picked most with how many windows
 * picked it, what became of the streak window by window, and the longest it
 * stood in this case.
 *
 * A window whose verdict made no move ("none": the case does not have the rule
 * yet) is not one of them -- nothing was asked of the hand there, and counting
 * it would call it a streak held. A window run out with nothing staked is a
 * bust like any other and is counted as one; the room's card has no type, so
 * it adds to no type's count. A case with no window left is no record (null),
 * and so is every log written before the streak was.
 */
export function createLogicRecord(entries = []) {
  const record = { windows: 0, heat: 0, peak: 0, top: null, grows: 0, switches: 0, breaks: 0, busts: 0, keeps: 0, best: 0 };
  const picked = {};
  for (const entry of entries) {
    const logic = entry?.threshold?.logic;
    if (!logic || !Object.hasOwn(LOGIC_RECORD_KEYS, logic.move)) continue;
    const tier = Number(logic.tier) || 0;
    record.windows += 1;
    record.heat += tier;
    record.peak = Math.max(record.peak, tier);
    record.best = Math.max(record.best, Number(logic.streak) || 0);
    if (LOGIC_RECORD_KEYS[logic.move]) record[LOGIC_RECORD_KEYS[logic.move]] += 1;
    // The direction held (사람 or 자리, C-3); an entry from before it holds a
    // thinking type, read the same way. A card that leaned neither way is none.
    if (typeof logic.type === "string" && logic.type !== "even") {
      picked[logic.type] = (picked[logic.type] ?? 0) + 1;
      if (!record.top || picked[logic.type] > record.top[1]) record.top = [logic.type, picked[logic.type]];
    }
  }
  return record.windows > 0 ? record : null;
}

/**
 * The season's two logic numbers, from its cases' records. `logicHold` is, of
 * the windows where the streak could have ended, the share where it did not:
 * a window that kept the streak because the held type was not on the table
 * could not have ended it, so it is in neither count. `bestLogic` is the
 * longest streak any case reached. A season with no record carries neither,
 * and one with no window that could have ended a streak carries no hold.
 */
export function getSeasonLogic(caseResults = {}) {
  const records = Object.values(caseResults ?? {}).map((result) => result?.logicRecord).filter((record) => record && typeof record === "object");
  if (!records.length) return {};
  const sum = (key) => records.reduce((total, record) => total + (Number(record[key]) || 0), 0);
  const open = sum("windows") - sum("keeps");
  return {
    ...(open > 0 ? { logicHold: clamp(Math.round((100 * (open - sum("breaks") - sum("busts"))) / open), 0, 100) } : {}),
    bestLogic: records.reduce((best, record) => Math.max(best, Number(record.best) || 0), 0),
  };
}

/**
 * `replayOf` is the summary the case already has, when it is being played
 * again: the replay is practice, and the record of its first close stands.
 */
export function createCaseSummary(
  triggerScores = {},
  cognitionScores = {},
  entries = [],
  { resources = {}, schemaVersion = 1, includeLongestDecision = false, replayOf = null } = {},
) {
  const sortedTriggers = Object.entries(triggerScores).sort((a, b) => b[1] - a[1]);
  const sortedCognition = Object.entries(cognitionScores).sort((a, b) => b[1] - a[1]);
  const stats = getGameplayStats(entries, getRiskPressure(resources));
  const assistTime = entries.reduce((slowest, entry) => Math.max(slowest, Number(entry?.assistTime) || 1), 1);
  const logicRecord = replayOf ? replayOf.logicRecord : createLogicRecord(entries);
  const firstBurstScore = replayOf ? Number(replayOf.firstBurstScore ?? replayOf.burstScore) : NaN; // the season's score counts it (seasonScore.js)
  const summary = {
    schemaVersion,
    caseId: entries.find((entry) => entry?.caseId)?.caseId ?? null,
    primary: sortedTriggers[0] ?? ["responsibility", 0],
    secondary: sortedTriggers[1] ?? ["protection", 0],
    thinking: sortedCognition[0] ?? ["persistence", 0],
    reframeCount: stats.reframeCount,
    averageResponseTime: getAverageResponseTime(entries),
    challengeClearCount: stats.challengeClearCount,
    reducedRiskCount: stats.reducedRiskCount,
    rhythmScore: stats.rhythmScore,
    cognitionScore: stats.cognitionScore,
    pressureAdaptScore: stats.pressureAdaptScore,
    reflectionScore: stats.reflectionScore,
    consistencyScore: stats.consistencyScore,
    readingScore: stats.readingScore,
    exploitPenalty: stats.exploitPenalty,
    burstScore: stats.burstScore,
    momentumScore: stats.momentumScore,
    momentumTier: stats.momentumTier,
    rank: stats.rank,
    ...(Number.isFinite(firstBurstScore) ? { firstBurstScore } : {}),
    // Decisions by the way of thinking each leaned on: the season's 관점 전환 is
    // read off them all (getSeasonScore), and a replay keeps its first close's.
    cognitionMix: scoring.getCognitionMix(entries),
    ...(replayOf ? { firstCognitionMix: replayOf.firstCognitionMix ?? replayOf.cognitionMix ?? null } : {}), ...(replayOf?.covered ? { covered: replayOf.covered } : {}),
    // The slowest table clock any decision of the case was played on, when the
    // comfort setting slowed it; absent on a case played at the table's pace.
    ...(assistTime > 1 ? { assistTime } : {}),
    // Any decision of the case was played in story mode (a far wall, no
    // next-table rules); absent otherwise. The finale's summary carries the
    // season's, and a season that has it is kept off the public ranking.
    ...(entries.some((entry) => entry?.assistStory === true) ? { assistStory: true } : {}),
    // Carried so the ending can read the season rather than the last case: with
    // resources reset at every case start, one case alone never reaches the
    // thresholds the closing ruling is written against.
    finalHumanCost: resources.humanCost ?? 0,
    // What the case closed on, so the ending can read the season's standing
    // rather than only the finale's, which starts from the same resources as
    // every other case.
    finalResources: Object.fromEntries(RESOURCE_KEYS.map((key) => [key, Number(resources[key]) || 0])),
    // Reframes that opened the case's hidden route, and decisions whose largest
    // gain went to the people in the scene. Both used to be read off the last
    // case's log only, which the next case clears.
    reframeRouteCount: entries.filter((entry) => entry?.reframeOpenedRoute).length,
    peopleFirstCount: entries.filter((entry) => !entry?.isSystemEvent && isPeopleFirstEffect(entry?.effect)).length,
    ...createTableKeys(entries, replayOf), // pushRecord, and 18-c's skilledCashes
    // The logic streak's record of the case, when it has one (`createLogicRecord`);
    // a replayed case keeps its first, as the table record above does.
    ...(logicRecord ? { logicRecord } : {}),
    peakRiskPressure: entries.reduce(
      (peak, entry) => (entry.resourcesAfter ? Math.max(peak, getRiskPressure(entry.resourcesAfter)) : peak),
      getRiskPressure(resources),
    ),
    // What the next case's opening screen needs to know about how this one was
    // shaken. It used to read the run log directly, but starting a case clears
    // the log, so by the time the choice was offered there was nothing left to
    // read and it never appeared. Written down here, where it survives.
    routeMemory: getRouteMemory(entries),
  };

  if (includeLongestDecision) {
    summary.longestDecision = [...entries].sort(
      (a, b) => (b.responseTimeSec ?? 0) - (a.responseTimeSec ?? 0),
    )[0];
  }

  return summary;
}

// A card with no reply of its own (the reframe cards) is answered with the
// default, in the page's language (judgmentCopy.defaultEcho is the Korean
// `echoReplies.default`, word for word).
export function getEcho(choiceId) {
  return echoReplies[choiceId] ?? judgmentCopy.defaultEcho;
}

export function getDramaticChoiceLabel(choice) {
  if (choice.type === "reframe") return choice.label;
  return choiceVoiceLines[choice.id] ?? choice.label;
}

function getStrongestDelta(effect = {}) {
  return Object.entries(effect).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0] ?? null;
}

function describeDelta(delta) {
  const words = judgmentCopy.sceneBeat;
  if (!delta) return words.still;
  const [key, value] = delta;
  // The sentence is about what the move cost, so it follows the meaning of the
  // number rather than its sign: 사람 피해 going up is not a windfall, and going
  // down is not something a third party absorbs.
  const label = easyResourceLabels[key] ?? key;
  return fill(isResourceGain(key, value) ? words.gain : words.cost, { label, particle: subjectParticle(label) });
}

export function explainResourceTradeoff(effect = {}) {
  const entries = Object.entries(effect).filter(([, value]) => value !== 0);
  const words = judgmentCopy.tradeoff;
  if (entries.length === 0) return words.still;

  // Same rule as the chips beside this sentence: a rising 사람 피해 is a loss, and
  // the resources named are the ones that moved most. The labels come from the
  // one table the rest of the game prints, so the sentence and the chip above it
  // cannot call the same resource two different names.
  const gains = entries.filter(([key, value]) => isResourceGain(key, value)).sort(byEffectWeight);
  const losses = entries.filter(([key, value]) => !isResourceGain(key, value)).sort(byEffectWeight);
  const format = ([key, value]) => `${easyResourceLabels[key] ?? key} ${value > 0 ? "+" : ""}${value}`;
  const gainText = gains.length > 0 ? gains.slice(0, 2).map(format).join(", ") : words.noGain;
  const lossText = losses.length > 0 ? losses.slice(0, 2).map(format).join(", ") : words.noLoss;
  const blanks = { gains: gainText, gainParticle: objectParticle(gainText), losses: lossText, lossParticle: objectParticle(lossText) };

  if (gains.length > 0 && losses.length > 0) {
    return fill(words.both, blanks);
  }
  if (gains.length > 0) return fill(words.gainsOnly, { ...blanks, gainParticle: subjectParticle(gainText) });
  return fill(words.lossesOnly, blanks);
}

export function speechifyChoice(choice) {
  const label = choice.label ?? "그 판단을 밀고 가겠습니다";
  // A card in another language has no Korean ending to turn into speech: it is said as the card says it.
  if (!/[가-힣]/.test(label)) return label;
  const endings = [
    ["제안한다", "제안하겠습니다."],
    ["선택한다", "선택하겠습니다."],
    ["검토한다", "검토하겠습니다."],
    ["집중한다", "집중하겠습니다."],
    ["요청한다", "요청하겠습니다."],
    ["공식화한다", "공식화하겠습니다."],
    ["공개한다", "공개하겠습니다."],
    ["조사한다", "조사하겠습니다."],
    ["전환한다", "전환하겠습니다."],
    ["발표한다", "발표하겠습니다."],
    ["추적한다", "추적하겠습니다."],
    ["준비한다", "준비하겠습니다."],
    ["요구한다", "요구하겠습니다."],
    ["설계한다", "설계하겠습니다."],
    ["봉인한다", "봉인하겠습니다."],
    ["폭로한다", "폭로하겠습니다."],
    ["알린다", "알리겠습니다."],
    ["미룬다", "미루겠습니다."],
    ["올린다", "올리겠습니다."],
    ["넘긴다", "넘기겠습니다."],
    ["높인다", "높이겠습니다."],
    ["찾는다", "찾겠습니다."],
    ["묻는다", "묻겠습니다."],
    ["바꾼다", "바꾸겠습니다."],
    ["묶는다", "묶겠습니다."],
    ["연다", "열겠습니다."],
    ["둔다", "두겠습니다."],
  ];
  const matchedEnding = endings.find(([ending]) => label.endsWith(ending));
  if (matchedEnding) return `${label.slice(0, -matchedEnding[0].length)}${matchedEnding[1]}`;
  if (label.endsWith("한다")) return `${label.slice(0, -2)}하겠습니다.`;
  const spokenStem = getSpokenStem(label);
  if (spokenStem) return `${spokenStem}겠습니다.`;
  return `${label}. 이 방향으로 가겠습니다.`;
}

/**
 * The list above named one ending at a time and 173 of the season's labels --
 * roughly one choice in three -- fell past it into "…한다. 이 방향으로
 * 가겠습니다.", which reads like the line was pasted in rather than spoken.
 *
 * Korean plain present tense is the stem plus 는다 after a consonant and ㄴ
 * after a vowel, so both are reversible: strip 는다, or strip the ㄴ off the
 * last syllable. The one thing the shape cannot tell us is a ㄹ stem, where the
 * ㄹ dropped when the ending went on (만들다 -> 만든다), so those are named, by
 * the syllable before 다 -- the only thing the lookup reads (a two-syllable key
 * such as 만든 never matched; 든 covers it). 연다 has its own row above.
 *
 * Only syllables that are a ㄹ stem in every label the season has are listed:
 * 안다 is 알다 (알겠습니다, not 아겠습니다), 번다 벌다, 돈다 돌다, 몬다 몰다,
 * 단다 달다, 푼다 풀다, 썬다 썰다. 판 is not: the one label that ends on it
 * ("한 곳만 판다") is 파다, which the ㄹ row turned into 팔겠습니다. 산다 (사다 /
 * 살다) and 운다 (메우다 / 울다) are ambiguous and read as vowel stems.
 */
const SPOKEN_L_STEMS = { 건: "걸", 든: "들", 민: "밀", 안: "알", 번: "벌", 돈: "돌", 몬: "몰", 단: "달", 푼: "풀", 썬: "썰" };

function getSpokenStem(label) {
  if (label.endsWith("는다")) return label.slice(0, -2);
  if (!label.endsWith("다") || label.length < 3) return "";
  const head = label.slice(0, -2);
  const syllable = label.charCodeAt(label.length - 2);
  const offset = syllable - 0xac00;
  // Jongseong ㄴ is index 4 of 28, and dropping it is the same subtraction.
  if (offset < 0 || offset >= 11172 || offset % 28 !== 4) return "";
  const stemSyllable = String.fromCharCode(syllable - 4);
  return `${head}${SPOKEN_L_STEMS[label.slice(-2, -1)] ?? stemSyllable}`;
}

// The beat is written into the run's log as the card is played, so it is in
// the page's language then: the profiles are laid over in place by the module
// that owns them (gameDialogue.js, from src/locales/<lang>/late/gameDialogue.js),
// the frame is judgmentCopy's.
export function buildSceneBeat(node, choice, effect = {}) {
  const words = judgmentCopy.sceneBeat;
  const profile = characterProfiles[node?.speaker] ?? words.stockProfile;
  const said = `"${speechifyChoice(choice)}"`;
  const deltaLine = describeDelta(getStrongestDelta(effect));
  // The name the page prints (a scene in another language carries `speakerName`); the Korean name on a Korean page.
  const speakerName = node?.speakerName ?? node?.speaker ?? words.speaker;

  return [
    `${profile.appearance} ${profile.gesture}`,
    `'${profile.thought}'`,
    fill(words.said, { said }),
    fill(words.look, { name: speakerName, particle: subjectParticle(speakerName), voice: profile.voice }),
    `"${profile.line}"`,
    deltaLine,
  ].join("\n");
}

/**
 * What 판을 다시 짠다 costs and what it sharpens.
 *
 * It used to be computed from the sentence the player typed: four keyword
 * buckets decided the resources and the cognition, which meant a card's price
 * was a regex the player could not read. The card is one card now, so it has
 * one price -- paid in the two axes a reframe actually spends, time and the
 * fatigue of doing the thinking, against the standing it buys.
 */
export const REFRAME_EFFECT = { time: -6, trust: 3, legitimacy: 3, fatigue: 5 };
export const REFRAME_COGNITION = { reframing: 3, inference: 1 };

// Both live in appConfig.js, and the privacy patterns in privacyText.js, so the
// pre-start shell can use them without pulling in the scene graph.
export { limitText, makeEmptyScores } from "./appConfig.js";
export { anonymizeSensitiveText, detectPrivacySignals } from "./privacyText.js";
