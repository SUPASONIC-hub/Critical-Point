import { readStoredValue, STORAGE_KEY } from "../appConfig.js";
import { tallyCaseLabel } from "../actTally.js";
import { getEndingVariant, getSeasonStrain } from "../gameLogic.js";
import { fill } from "../locale.js";
import { nearestEnding } from "../nearestEnding.js";
import { easyResourceLabels } from "../playerLanguage.js";
import { getSeasonStanding, readClosedCases } from "../seasonStanding.js";
import { cutPercent, draftWords, readRecklessDoor, RETURN_SEAT_DRAFT } from "./g16cdDraft.js";

/**
 * 16-d 돌아온 사람, display draft (g16cdDraft.js says which is which): where
 * the season stands, on the return block after three days or more. Every
 * number is the act cards' (actTally.js): the collapse line is
 * `getSeasonStanding`'s harm a case over its gate, the nearest ending the
 * one `nearestEnding` names for the ruling over the same summaries. Reads
 * the save, as the act card's tally does. A chunk of its own, fetched only
 * with ?returnseat=1|2|3 on a dev server.
 */
function readSeason() {
  try {
    return JSON.parse(readStoredValue(STORAGE_KEY, "null"));
  } catch {
    return null;
  }
}

/** The seat as data: the case, the collapse line's share, the BUST door when near, the nearest ending. Null before a case has closed. */
export function readSeat(season) {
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
  const nearest = ending.id === "collapse" ? null : nearestEnding({ ...input, endingId: ending.id });
  return {
    caseLabel: season?.currentCase ? tallyCaseLabel(season.currentCase) : "",
    share: cutPercent(standing.harm.perCase / standing.harm.gate),
    level: standing.level,
    door: readRecklessDoor(standing),
    nearest: nearest && !nearest.burn && nearest.gaps?.length ? nearest : null,
  };
}

function gapsOf(nearest, words) {
  const { trust, legitimacy } = easyResourceLabels;
  return nearest.gaps
    .slice(0, 2)
    .map(({ key, value }) => fill(words.gaps[key] ?? "", { value, label: easyResourceLabels[key === "trustOver" ? "trust" : key] ?? "", trust, legitimacy }))
    .join(" · ");
}

function SeatBar({ seat, words }) {
  return (
    <span className={`g16-seat-bar lv-${seat.level}`} role="img" aria-label={fill(words.bar, seat)} data-testid="return-seat-bar">
      <span className="g16-bar-near" />
      <span className="g16-bar-fill" style={{ width: `${Math.min(100, seat.share)}%` }} />
    </span>
  );
}

export function ReturnSeatDraft() {
  const seat = readSeat(readSeason());
  if (!seat || !RETURN_SEAT_DRAFT) return null;
  const words = draftWords().seat;
  const bust = seat.door ? fill(words.bust, seat.door) : "";
  const line = seat.nearest
    ? fill(words.line, { case: seat.caseLabel, share: seat.share, ending: seat.nearest.label, gaps: gapsOf(seat.nearest, words) })
    : fill(words.lineNone, { case: seat.caseLabel, share: seat.share });
  if (RETURN_SEAT_DRAFT === 2) {
    return (
      <section className={`g16-seat-card lv-${seat.level}`} aria-labelledby="g16-seat-title" data-testid="return-seat">
        <h3 id="g16-seat-title">{words.title}</h3>
        <dl>
          <div>
            <dt>{words.now}</dt>
            <dd>{seat.caseLabel}</dd>
          </div>
          <div>
            <dt>{words.collapse}</dt>
            <dd>
              <b>{seat.share}%</b>
              {bust}
              <SeatBar seat={seat} words={words} />
            </dd>
          </div>
          {seat.nearest && (
            <div>
              <dt>{words.nearest}</dt>
              <dd>
                <b lang="en">{seat.nearest.label}</b> {gapsOf(seat.nearest, words)}
              </dd>
            </div>
          )}
        </dl>
      </section>
    );
  }
  return (
    <small className={`g16-seat-line${RETURN_SEAT_DRAFT === 3 ? " combined" : ""} lv-${seat.level}`} data-testid="return-seat">
      <span>
        <b>{words.title}</b> {line}
        {bust}
      </span>
      {RETURN_SEAT_DRAFT === 3 && <SeatBar seat={seat} words={words} />}
    </small>
  );
}
