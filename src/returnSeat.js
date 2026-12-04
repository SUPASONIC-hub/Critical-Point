import { tallyCaseLabel } from "./actTally.js";
import { getEndingVariant, getSeasonStrain } from "./gameLogic.js";
import { fill } from "./locale.js";
import { nearestEnding } from "./nearestEnding.js";
import { getSeasonStanding, readClosedCases } from "./seasonStanding.js";
import { describeNearestGaps } from "./viewModels/reportViewModels.js";
import words from "./copy/returnHome.js";

/**
 * 16-d 돌아온 사람 (12-03, the user's (1): 2안): where the season stands,
 * inside the 이어하기 card of a return after three days or more
 * (ReturnSeat.jsx). Display only, and every number is one the season already
 * reads elsewhere: the collapse line is `getSeasonStanding`'s harm a case
 * over its gate, as a whole percent cut down; the third door (RULES_MARK 30)
 * joins it from SEASON_STANDING_NEAR of its own gate; the nearest ending is
 * the one `nearestEnding` names beside the ruling over the same summaries,
 * as the act cards' tally reads it (actTally.js).
 *
 * @param {{ currentCase?: string, caseResults?: Record<string, any>, resources?: Record<string, any>, discoveredClues?: any[], log?: any[] } | null} season The stored run.
 * @returns {{ caseLabel: string, share: number, level: string, bust: string, barLabel: string, nearest: { label: string, gaps: string } | null } | null} Null before a case has closed.
 */
export function readReturnSeat(season) {
  const caseResults = season?.caseResults && typeof season.caseResults === "object" ? season.caseResults : {};
  if (!readClosedCases(caseResults).length) return null;
  const standing = getSeasonStanding({ caseResults });
  const input = {
    resources: season?.resources ?? {},
    discoveredClues: Array.isArray(season?.discoveredClues) ? season.discoveredClues : [],
    log: Array.isArray(season?.log) ? season.log : [],
    ...getSeasonStrain(caseResults),
  };
  const ending = getEndingVariant(input);
  const nearest = nearestEnding({ ...input, endingId: ending.id });
  const share = Math.floor((standing.harm.perCase / standing.harm.gate) * 100 + 1e-9);
  const door = standing.reckless;
  const bust = door.gate && door.level !== "clear" ? fill(words.seat.bust, { rate: Math.floor(door.bustRate * 100 + 1e-9), gate: Math.round(door.gate * 100) }) : "";
  return {
    caseLabel: season?.currentCase ? tallyCaseLabel(season.currentCase) : "",
    share,
    level: standing.level,
    bust,
    barLabel: fill(words.seat.bar, { share }),
    nearest: nearest && !nearest.burn && nearest.gaps?.length ? { label: nearest.label, gaps: describeNearestGaps(nearest) } : null,
  };
}
