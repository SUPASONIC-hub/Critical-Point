import { useState } from "react";
import { readStoredValue, STORAGE_KEY } from "../appConfig.js";
import { readReturnSeat } from "../returnSeat.js";
import words from "../copy/returnHome.js";

/**
 * 16-d 돌아온 사람 (12-03, the user's (1): 2안): three rows inside the 이어하기
 * card of a return after three days or more -- the case in play, the collapse
 * line with a bar, the nearest ending and what it lacks (returnSeat.js says
 * what each reads). A chunk of its own, fetched by ReturnSeatSlot.jsx only on
 * such a return. The season is read from the save, as the act card's tally
 * reads it; a save that will not read, or one with no closed case, draws
 * nothing. The bar is a picture of the row beside it, named for a screen
 * reader with the same number.
 */
function readSeason() {
  try {
    return JSON.parse(readStoredValue(STORAGE_KEY, "null"));
  } catch {
    return null;
  }
}

export function ReturnSeat() {
  const [seat] = useState(() => readReturnSeat(readSeason()));
  if (!seat) return null;
  return (
    <section className={`return-seat level-${seat.level}`} aria-labelledby="return-seat-title" data-testid="return-seat">
      <p className="return-seat-title" id="return-seat-title">{words.seat.title}</p>
      <dl>
        <div>
          <dt>{words.seat.now}</dt>
          <dd data-testid="return-seat-case">{seat.caseLabel}</dd>
        </div>
        <div>
          <dt>{words.seat.collapse}</dt>
          <dd data-testid="return-seat-collapse">
            <b>{seat.share}%</b>
            {seat.bust}
            <span className="return-seat-bar" role="img" aria-label={seat.barLabel}>
              <span style={{ width: `${Math.min(100, seat.share)}%` }} />
            </span>
          </dd>
        </div>
        {seat.nearest && (
          <div>
            <dt>{words.seat.nearest}</dt>
            <dd data-testid="return-seat-nearest">
              <b lang="en">{seat.nearest.label}</b> {seat.nearest.gaps}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
