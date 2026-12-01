import { CASE_SEQUENCE } from "../../src/gameCases.js";
import { getEndingVariant, getSeasonStrain } from "../../src/gameLogic.js";
import { nearestEnding } from "../../src/nearestEnding.js";
import { getSeasonStanding, SEASON_STANDING_NEAR } from "../../src/seasonStanding.js";

/**
 * The pure pieces of the 게임성 9차 measurements (cp-archive 게임성-9차-후보):
 * 9-a's push-index rates (report-near-miss.mjs) and 9-c/9-d's season arc
 * (report-season-arc.mjs). Read only: nothing here plays, draws or writes.
 */

/**
 * BUST and cash rates by push index, from the push counts of settled windows.
 *
 * `cash` holds the pushes of each cashed window, `pushBust` the pushes of each
 * window a push busted (that push included, as the verdict counts it), and
 * `otherBust` those of the windows the clock or anything else busted (every
 * push survived). For push i: `tried` is the windows that made an i-th push,
 * `bust` the share of them it busted; `stood` is the windows standing after i
 * pushes (every window at 0), `cash` the share of them cashed right there.
 *
 * @param {{ cash?: number[], pushBust?: number[], otherBust?: number[] }} counts
 * @param {number} [maxIndex]
 */
export function pushIndexRates({ cash = [], pushBust = [], otherBust = [] } = {}, maxIndex = 10) {
  const atLeast = (list, index) => list.filter((pushes) => pushes >= index).length;
  const exactly = (list, index) => list.filter((pushes) => pushes === index).length;
  const rows = [];
  for (let index = 0; index <= maxIndex; index += 1) {
    const tried = index === 0 ? 0 : atLeast(cash, index) + atLeast(pushBust, index) + atLeast(otherBust, index);
    const busts = index === 0 ? 0 : exactly(pushBust, index);
    const stood = index === 0 ? cash.length + pushBust.length + otherBust.length : tried - busts;
    const cashes = exactly(cash, index);
    rows.push({ index, tried, busts, bust: tried ? busts / tried : null, stood, cashes, cash: stood ? cashes / stood : null });
  }
  return rows;
}

/** Share of cashed gauges under `heat`, of the cashes and of every settled window. */
export function coldCashShare(cashGauges = [], windows = 0, heat = 40) {
  const cold = cashGauges.filter((gauge) => gauge < heat).length;
  return { cold, ofCashes: cashGauges.length ? cold / cashGauges.length : null, ofWindows: windows ? cold / windows : null };
}

/**
 * A played season (`playSeason`'s return) as its save stood when `caseId`
 * closed: the closed cases up to it, the clues found by then, that case's log
 * and the standing its last decision left -- what the act card that opens the
 * next case reads (ActTally.jsx, buildActTallyModel). Null when the season
 * never closed `caseId`.
 */
export function seasonAt(season, caseId) {
  const upTo = CASE_SEQUENCE.indexOf(caseId);
  if (upTo < 0 || !season?.caseResults?.[caseId]) return null;
  const played = CASE_SEQUENCE.slice(0, upTo + 1).filter((id) => season.caseResults[id]);
  const caseResults = Object.fromEntries(played.map((id) => [id, season.caseResults[id]]));
  const discoveredClues = played.flatMap((id) => (season.caseLogs?.[id] ?? []).map((entry) => entry.clue).filter(Boolean));
  const log = season.caseLogs?.[caseId] ?? [];
  const resources = log.at(-1)?.resourcesAfter ?? season.caseResults[caseId].finalResources ?? {};
  return { caseResults, discoveredClues, log, resources };
}

/**
 * One point of the season's arc: how close to the collapse line its harm stood
 * (harm per case over the gate, as getSeasonStanding reads it), whether that
 * is SEASON_STANDING_NEAR or more, the ending the season would be ruled at
 * that point and the nearest other one (nearestEnding, as buildActTallyModel
 * asks them).
 */
export function readArcPoint(snapshot) {
  if (!snapshot) return null;
  const standing = getSeasonStanding({ caseResults: snapshot.caseResults, resources: snapshot.resources });
  const line = standing.harm.perCase / standing.harm.gate;
  const input = { resources: snapshot.resources, discoveredClues: snapshot.discoveredClues, log: snapshot.log, ...getSeasonStrain(snapshot.caseResults) };
  const ending = getEndingVariant(input);
  const nearest = nearestEnding({ ...input, endingId: ending.id });
  return { line, near: line >= SEASON_STANDING_NEAR - 1e-9, endingId: ending.id, nearestId: nearest && !nearest.burn ? nearest.id : null };
}

/** A fresh tally of arc points for one group of seasons. */
export const newArcTally = () => ({ seasons: 0, collapsed: 0, at: {} });

/**
 * Adds one season to `tally`: `points` maps a case id to its readArcPoint (or
 * null), `finalId` is the ending the season was ruled at its end.
 */
export function addArcSeason(tally, points, finalId) {
  tally.seasons += 1;
  const collapsed = finalId === "collapse";
  if (collapsed) tally.collapsed += 1;
  for (const [caseId, point] of Object.entries(points)) {
    const at = (tally.at[caseId] ??= { read: 0, near: 0, nearSurvived: 0, far: 0, farCollapsed: 0, sameEnding: 0, nearestRead: 0, nearestIsFinal: 0 });
    if (!point) continue;
    at.read += 1;
    if (point.near) {
      at.near += 1;
      if (!collapsed) at.nearSurvived += 1;
    } else {
      at.far += 1;
      if (collapsed) at.farCollapsed += 1;
    }
    if (point.endingId === finalId) at.sameEnding += 1;
    if (point.nearestId) {
      at.nearestRead += 1;
      if (point.nearestId === finalId) at.nearestIsFinal += 1;
    }
  }
  return tally;
}
