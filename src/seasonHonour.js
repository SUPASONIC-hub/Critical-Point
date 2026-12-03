import { HALL_OF_FAME_MIN_SEASONS, hallOfFameBadges, hallOfFameProgress } from "./hallOfFameBadges.js";
import { fill } from "./locale.js";

/**
 * D2 1안 (12-02 Q-M 「전부 1」): what the season's last report says of the
 * hall of fame and of the case stamps (SeasonHonour.jsx draws it). Display
 * only, read off what is already there: the public view's rows the ranking
 * screen reads (hallOfFameBadges.js) and this device's stamps (caseStamps.js).
 */

/**
 * The run tag of `runId`, as the `run_tag` column computes it (ranking.js
 * getRunTag, 20260928000000): the last eight letters and digits, upper-cased.
 */
export const runTagOf = (runId) => String(runId ?? "").replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase();

/**
 * One line, or null: this run's places when it stands in the hall of fame
 * (「명예의 전당 · 본 판 1위 (잠정)」), else the first board still filling
 * (the table's own first, then this week's: hallOfFameProgress), else none --
 * no rows, a failed read, or every board already keeping its places.
 * `words`: hallBadge, hallMainBoard, hallProvisional and hallProgress
 * (src/copy/result.js `honour`).
 */
export function getHallOfFameLine(rows, words, { runId = "", week = null } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const tag = runTagOf(runId);
  const mine = tag ? hallOfFameBadges(rows, words).get(tag) : null;
  if (mine?.length) return mine.join(" · ");
  const [board] = hallOfFameProgress(rows, words, week);
  return board ? fill(words.hallProgress, { board: board.label, count: board.count, min: HALL_OF_FAME_MIN_SEASONS }) : null;
}

/**
 * The stamps this device holds over the season's cases, `{ count, total }`:
 * `total` is every case of `cases` times `perCase` stamps; a case outside the
 * season (a side case's id) is not counted, so the count never passes it.
 */
export function stampTotals(stamps, cases, perCase) {
  const held = stamps && typeof stamps === "object" ? stamps : {};
  const count = cases.reduce((sum, caseId) => sum + Math.min(perCase, Array.isArray(held[caseId]) ? held[caseId].length : 0), 0);
  return { count, total: cases.length * perCase };
}
