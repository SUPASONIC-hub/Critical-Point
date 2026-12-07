/**
 * Derived report state: the ending framing, the score rows, the badges and the
 * storage banner. All of it is a pure read of a finished run.
 */
import { easyResourceLabels, subjectParticle, topicParticle } from "../playerLanguage.js";
import { cutPerCase, FIRST_HOUR_MIRROR_CASE, getSeasonStanding, LISTENING_BUST_SHARE, readHeldLine, readSignLean } from "../seasonStanding.js";
import { fill } from "../locale.js";
import reportLinesCopy from "../copy/reportLines.js";
import { describeMirrorAfter, describeSignCount, describeSkilledCashes } from "../seasonNotes.js";

const { standing: STANDING, heldEndings: HELD_ENDINGS, witnessHeld: WITNESS_HELD, signLean: SIGN_LEAN, nearest: NEAREST, score: SCORE, badges: BADGE, pace: PACE } = reportLinesCopy;

// A shape and a word for each level, so the level is read without its colour
// (the word is STANDING's, by the level).
const STANDING_MARKS = { clear: "○", near: "▲", over: "■" };

// The held line (C3) is seasonStanding.js's, where the season-final row's
// `seasonStanding` mark reads it too; exported here as well for the callers that read it here.
export { HELD_LINE_CAPITAL_SHARE, readHeldLine } from "../seasonStanding.js";

/**
 * What src/nearestEnding.js answers, written out here so the type check does
 * not follow that module into the ruling's.
 * @typedef {{ id?: string, label?: string, gaps?: Array<{ key: string, value: number }>, burn?: boolean, door?: boolean } | null} NearestEnding
 */

/**
 * The line every case's report prints about SYSTEM COLLAPSE, and on a collapse
 * the cases worth playing again. All of it is `getSeasonStanding`, so the line
 * cannot say what the ending does not.
 *
 * `route` is the gate the level was read from, and the line prints that gate:
 * harm against 20, or -- when busts are what brought the season near -- harm
 * against 10 beside the bust share against a fifth. Both numbers are cut, not
 * rounded: 19.96 a case prints 19.9, never the 20 the season has not reached.
 *
 * `harmCases` keeps only cases the season can open (`cases`, the roadmap's
 * list): a summary under an id the season no longer has cannot be replayed.
 *
 * @param {object} [input]
 * @param {Record<string, any>} [input.caseResults] The season's case summaries, by case id.
 * @param {Record<string, any>} [input.resources] The resources on the table now.
 * @param {Array<{ id: string, label: string }>} [input.cases] The cases the season can open.
 * @param {Record<string, any> | null} [input.closing] The mean resources the season's cases closed on, for `held`.
 * @param {string} [input.endingId] The ending the season reached, for `endingHeld` (the finale only).
 * @param {string | null} [input.finale] The finale's last answer (`getFinaleOutcome`), for `endingWitness`.
 * @param {NearestEnding} [input.nearest] What `nearestEnding` (src/nearestEnding.js) returned, for `endingNearest`.
 * @param {boolean} [input.mirror] Whether this report is the first hour's last (16-c, `FIRST_HOUR_MIRROR_CASE`), for `mirror`.
 * @param {{ seasonSignedByName?: number, seasonSignedTerms?: number, seasonSignHalf?: boolean } | null} [input.signs] The season's signatures (`readSignTally`), for `endingSigned`.
 * @param {string} [input.caseId] The case this report closes, for `note`: 17-c's second mirror line (사건 07·12·18) and 17-b's signature count (seasonNotes.js).
 *
 * `held` (C3) is the sentence after the line when the season lost money and
 * kept people (`readHeldLine`), else null; `endingHeld` is that season's
 * sentence after the ending's own line, by the ending, and null for an
 * ending that has none (the collapse, PROFITABLE SILENCE) or a season that
 * did not hold. `endingWitness` (C3-4) is the paragraph after it when the
 * finale's answer was 폭로 on a held season, and `endingNearest` (C2-1) the
 * finale's line on the ending it came closest to (`describeNearestEnding`).
 * Both are words only: the ending is the one the season reached. `note` is
 * the one line under the standing's, `{ id, title, text }` or null: the
 * mirror (`mirror`, 사건 05; 17-c's second line on 사건 07·12·18) or the
 * signature count of a signed case (17-b) -- the cases never meet.
 * `skilled` (18-c) is the line under it on 사건 07·12·18: the season's tables
 * cashed at ×64 or more (seasonNotes.js `describeSkilledCashes`), or null.
 */
export function createSeasonStandingReadout({ caseResults, resources, cases = [], closing = null, endingId = "", finale = null, nearest = null, mirror = false, signs = null, caseId = "" } = {}) {
  const standing = getSeasonStanding({ caseResults, resources });
  const { level, harm, overreach, reckless, casesCounted, harmCases } = standing;
  // 15-a (RULES_MARK 30): the BUST rate alone, when it is what brought the season near and not the 10-a-case door.
  const route = level === harm.level ? "harm" : level === overreach.level ? "overreach" : "reckless";
  const perCase = cutPerCase(harm.total, casesCounted);
  const bustPercent = overreach.windows > 0 ? Math.floor((overreach.busts * 100) / overreach.windows) : 0;
  const harmLabel = easyResourceLabels.humanCost;
  const capitalLabel = easyResourceLabels.capital;
  const labels = new Map(cases.map((caseItem) => [caseItem.id, caseItem.label]));
  const heldLine = readHeldLine({ level, closing });
  const firstMirror = mirror ? describeFirstHourMirror(standing) : null;
  return {
    level,
    route,
    mark: STANDING_MARKS[level],
    label: STANDING[level],
    text: route === "harm"
      ? fill(STANDING.harm, { harmLabel, perCase, gate: harm.gate, bustPercent })
      : route === "overreach"
        ? fill(STANDING.overreach, { harmLabel, perCase, gate: overreach.harmGate, bustPercent, bustGate: Math.round(overreach.bustGate * 100) })
        : fill(STANDING.reckless, { harmLabel, perCase, bustPercent, bustGate: Math.round(reckless.gate * 100) }),
    held: heldLine
      ? fill(STANDING.held, { capitalLabel, capitalParticle: topicParticle(capitalLabel), capital: heldLine.capital, harmLabel, harmParticle: topicParticle(harmLabel) })
      : null,
    endingHeld: heldLine && Object.hasOwn(HELD_ENDINGS, endingId) ? HELD_ENDINGS[endingId] : null,
    endingWitness: heldLine && finale === "witness" && endingId && endingId !== "collapse" ? WITNESS_HELD : null,
    endingNearest: describeNearestEnding(nearest),
    mirror: firstMirror,
    note: firstMirror ? { id: "first-hour-mirror", ...firstMirror } : describeMirrorAfter({ caseId, caseResults, standing, route }) ?? describeSignCount({ caseId, caseResults }),
    skilled: describeSkilledCashes({ caseId, caseResults }),
    endingSigned: endingId && endingId !== "collapse" ? describeSignLean(readSignLean(finale, signs ?? {})) : null,
    harmCases: harmCases
      .filter((entry) => labels.has(entry.caseId))
      .map((entry) => ({ ...entry, text: fill(STANDING.harmCase, { caseLabel: labels.get(entry.caseId), harmLabel, harm: entry.harm }) })),
  };
}

/**
 * 16-c 첫 시간 거울 (12-03, the user's (1)): the case that closes the first
 * hour (사건 05, the last of the table's unlocks) is where a season first
 * reads its own BUST rate against the collapse's third door -- the rate that
 * door reads (BUSTs over cashes and BUSTs, `getSeasonStanding().reckless`),
 * beside the door itself and what a hand that listens to the heartbeat
 * busts. Words only: the door is `reckless.gate` (ENDING_GATES
 * `collapseRecklessRate`), never a number written here, so a season whose
 * rules move it reads its own.
 */
// Both live in seasonStanding.js, so the table's line (gauntlet/listenLine.js) reads them without this module.
export { FIRST_HOUR_MIRROR_CASE, LISTENING_BUST_SHARE };

/** The mirror's sentence, or null with no table played or no third door (before RULES_MARK 30). */
export function describeFirstHourMirror(standing) {
  const { overreach, reckless } = standing ?? {};
  if (!overreach?.windows || !reckless?.gate) return null;
  return {
    title: STANDING.mirrorTitle,
    text: fill(STANDING.mirror, {
      tables: overreach.windows,
      busts: overreach.busts,
      rate: Math.floor((overreach.busts * 100) / overreach.windows),
      gate: Math.round(reckless.gate * 100),
      heard: Math.round(LISTENING_BUST_SHARE * 100),
    }),
  };
}

/**
 * The finale's 「가장 가까웠던 다른 결말」 line (C2-1) for what `nearestEnding`
 * returned: the ending and what it lacked, each gap in its own words, or the
 * line that 봉인 closed the record endings. Null when there is nothing to say.
 * The gaps are set apart by a middle dot, as the standing line's parts are.
 *
 * @param {NearestEnding} [nearest]
 */
export function describeNearestEnding(nearest) {
  if (!nearest) return null;
  if (nearest.burn) return NEAREST.burn;
  const line = fill(NEAREST.line, { ending: nearest.label, gaps: describeNearestGaps(nearest) });
  return nearest.door ? `${line} ${NEAREST.door}` : line;
}

/** What the nearest ending lacked, each gap in the report's words, set apart by a middle dot (the finale's line, and 16-d's seat on a return). */
export function describeNearestGaps(nearest) {
  const { trust, legitimacy } = easyResourceLabels;
  return (nearest?.gaps ?? []).map(({ key, value }) => fill(NEAREST.gaps[key], {
    value,
    label: easyResourceLabels[key === "trustOver" ? "trust" : key] ?? "",
    trust,
    legitimacy,
    particle: subjectParticle(key === "pactGap" ? trust : legitimacy),
  })).join(" · ");
}

/** 15-b (RULES_MARK 33): the finale's line on what the season's signatures laid on the last answer (`readSignLean`), or null. */
export function describeSignLean(lean) {
  if (!lean) return null;
  const label = easyResourceLabels[lean.key];
  return fill(SIGN_LEAN[lean.way], { count: lean.count, label, particle: subjectParticle(label), k: Math.abs(lean.delta) });
}

export function createEndingProfile({ finalEndingEntry }) {
  // The id comes out of a saved log: only the three framings are looked up by
  // it ("toString" from a damaged save is undecided, not a function). The words
  // are reportLines.js's `endingProfiles`, in the page's language.
  const profiles = reportLinesCopy.endingProfiles;
  const id = finalEndingEntry?.choiceId;
  return { ...(id !== "open" && Object.hasOwn(profiles, id ?? "") ? profiles[id] : profiles.open) };
}

export function createScoreBreakdown({ cognitionScore, consistencyScore, exploitPenalty, pressureAdaptScore, readingScore = 0, reflectionScore, rhythmScore }) {
  return [
  {
    label: SCORE.consistency.label,
    value: consistencyScore,
    text: fill(SCORE.points, { score: consistencyScore }),
    note: SCORE.consistency.note,
  },
  {
    label: SCORE.rhythm.label,
    value: rhythmScore,
    text: fill(SCORE.points, { score: rhythmScore }),
    note: SCORE.rhythm.note,
  },
  {
    label: SCORE.cognition.label,
    value: cognitionScore,
    text: fill(SCORE.points, { score: cognitionScore }),
    note: SCORE.cognition.note,
  },
  {
    label: SCORE.pressureAdapt.label,
    value: pressureAdaptScore,
    text: fill(SCORE.points, { score: pressureAdaptScore }),
    note: SCORE.pressureAdapt.note,
  },
  {
    label: SCORE.reading.label,
    value: readingScore,
    text: fill(SCORE.points, { score: readingScore }),
    note: SCORE.reading.note,
  },
  {
    label: SCORE.reflection.label,
    value: reflectionScore,
    text: fill(SCORE.points, { score: reflectionScore }),
    note: SCORE.reflection.note,
  },
  {
    label: SCORE.exploit.label,
    value: exploitPenalty,
    text: exploitPenalty > 0 ? fill(SCORE.penalty, { score: exploitPenalty }) : SCORE.none,
    note: SCORE.exploit.note,
  },
  ];
}

export function createAchievementBadges({ challengeClearCount, currentChallengeStreak, flowSurgeCount, momentumScore, momentumTier, reducedRiskCount, result, riskTier }) {
  return [
  { title: `Burst ${momentumTier}`, text: fill(BADGE.burst, { score: momentumScore }) },
  result.reframeCount > 0
    ? { title: "Board Breaker", text: BADGE.boardBreaker }
    : { title: "Route Follower", text: BADGE.routeFollower },
  result.averageResponseTime >= 20
    ? { title: "Slow Thinker", text: BADGE.slowThinker }
    : { title: "Fast Closer", text: BADGE.fastCloser },
  reducedRiskCount > 0
    ? { title: "Risk Cutter", text: fill(BADGE.riskCutter, { count: reducedRiskCount }) }
    : { title: "Heat Taker", text: BADGE.heatTaker },
  challengeClearCount > 0
    ? { title: "Challenge Clear", text: fill(BADGE.challengeClear, { count: challengeClearCount }) }
    : { title: "Open Quest", text: BADGE.openQuest },
  currentChallengeStreak >= 5
    ? { title: "Perfect Run", text: fill(BADGE.perfectRun, { count: currentChallengeStreak }) }
    : currentChallengeStreak >= 3
    ? { title: "Streak Breakthrough", text: fill(BADGE.streak, { count: currentChallengeStreak }) }
    : { title: "Chain Starter", text: BADGE.chainStarter },
  flowSurgeCount > 0
    ? { title: "Flow Surge", text: fill(BADGE.flowSurge, { count: flowSurgeCount }) }
    : { title: "No Surge", text: BADGE.noSurge },
  riskTier === "CRITICAL"
    ? { title: "Crisis Runner", text: BADGE.crisisRunner }
    : { title: "Pressure Keeper", text: BADGE.pressureKeeper },
  ];
}

/** The most decisions each end of `getDecisionPace` reads, and the fewest that make a comparison. */
const DECISION_PACE_SIZE = 10;
const DECISION_PACE_MIN = 3;

/**
 * How fast the first decisions of a log were made against the last: the same
 * number from each end -- at most `size`, at most half of what was counted, so
 * no decision is in both -- and each end's average, in whole seconds. Null
 * when fewer than `min` fit at each end. A mirror for the report, not a
 * reading the table acts on.
 *
 * `responseTimeSec` is the table clock's own reading (`getWindowResponseTime`),
 * and that clock does not run while the briefing is up, its reading clock held
 * or not, nor while the table is paused (GauntletStage's `paused`). Left out is
 * what that reading cannot be compared on: a window played on a slowed clock
 * (`assistTime`: its seconds are table seconds), one played in story mode
 * (`assistStory`), a card the table dealt because none was staked
 * (`threshold.forced`), the table's system entries, and an entry with no
 * reading (a save from before it was written).
 */
export function getDecisionPace(entries = [], { size = DECISION_PACE_SIZE, min = DECISION_PACE_MIN } = {}) {
  const times = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry === "object" && !entry.isSystemEvent)
    .filter((entry) => !(Number(entry.assistTime) > 1) && entry.assistStory !== true && entry.threshold?.forced !== true)
    .map((entry) => Number(entry.responseTimeSec))
    .filter((seconds) => Number.isFinite(seconds) && seconds > 0);
  const count = Math.min(size, Math.floor(times.length / 2));
  if (count < Math.max(1, min)) return null;
  const average = (part) => Math.round(part.reduce((sum, seconds) => sum + seconds, 0) / part.length);
  return { count, first: average(times.slice(0, count)), last: average(times.slice(-count)) };
}

/** The report's one line on that pace (ReportArchive's Avg Time), or "" when there is none. */
export function describeDecisionPace(pace) {
  if (!pace) return "";
  const { count, first, last } = pace;
  if (first === last) return fill(PACE.same, { count, last });
  return fill(last < first ? PACE.faster : PACE.slower, { count, first, last });
}
