import { caseDisplayCode } from "../gameCases.js";
import { getSeasonStanding } from "../seasonStanding.js";
import { FIRST_HOUR_MIRROR_CASE, LISTENING_BUST_SHARE } from "../viewModels/reportViewModels.js";
import reportLinesCopy from "../copy/reportLines.js";
import { fill } from "../locale.js";

/**
 * Q-나 (12-04, the user's 「전부 1」; 17-c 2안): after the first hour's mirror
 * on 사건 05's report, a season whose BUST rate stood near the third door reads
 * one line on the first board of 사건 06 -- its rate, the door, and what a hand
 * that listens to the heartbeat does. Display only: read off the summaries the
 * season has stored, through the reader the ending uses (`getSeasonStanding`),
 * and nothing is written -- no rule, score, ending or mark moves.
 *
 * Once a season with nothing kept: the line stands only while the case's first
 * board is open (`windowIndex` still the case's own, as `asksToSign` reads it)
 * and the season holds no summary for 사건 06 yet, so a case played again, a
 * practice table and every later board have none.
 *
 * No number is written here. The door is the season's own (`reckless.gate`:
 * higher on a week's rule, null before RULES_MARK 30, and then no line), "near"
 * is the standing's own level (`SEASON_STANDING_NEAR` of the door, or past it),
 * and the listening hand's share is the mirror's `LISTENING_BUST_SHARE`.
 */
export const LISTEN_LINE_CASE = "case06";

/**
 * @param {{ caseId?: string, run?: Record<string, any> | null, caseResults?: Record<string, any> | null }} [input]
 * @returns {{ text: string, spoken: string } | null} The line as drawn and as read out, or null.
 */
export function describeListenLine({ caseId, run, caseResults } = {}) {
  if (caseId !== LISTEN_LINE_CASE || !run?.open || run.story === true || run.practice) return null;
  if (Number(run.windowIndex) !== Number(run.open.windowIndex)) return null;
  const closed = caseResults ?? {};
  if (!closed[FIRST_HOUR_MIRROR_CASE] || closed[LISTEN_LINE_CASE]) return null;
  const { overreach, reckless } = getSeasonStanding({ caseResults: closed });
  if (!overreach.windows || !reckless.gate || reckless.level === "clear") return null;
  const blanks = {
    code: caseDisplayCode(FIRST_HOUR_MIRROR_CASE),
    rate: Math.floor((overreach.busts * 100) / overreach.windows),
    gate: Math.round(reckless.gate * 100),
    heard: Math.round(LISTENING_BUST_SHARE * 100),
  };
  return { text: fill(reportLinesCopy.standing.listen, blanks), spoken: fill(reportLinesCopy.standing.listenSpoken, blanks) };
}
