import { useEffect, useMemo, useState } from "react";

import { CASE_SEQUENCE } from "../gameData.js";
import { readCaseStamps, STAMP_IDS } from "../caseStamps.js";
import resultCopy from "../copy/result.js";
import { isoWeekKey } from "../gauntlet/weeklyCalendar.js";
import { getHallOfFameLine, stampTotals } from "../seasonHonour.js";
import { fill } from "../locale.js";
import { weeklyRuleNow } from "../state/weeklyClock.js";
import { fetchHallOfFame } from "../telemetry.js";

/**
 * D2 1안 (12-02 Q-M 「전부 1」): on the season's last report only, two lines
 * under the case's stamps -- the hall of fame's line (this run's place, or how
 * far the board is from its first three: src/seasonHonour.js) and this
 * device's stamps over the whole season. Display only: nothing here is sent,
 * scored or saved. The hall line is the server's (`public_hall_of_fame`, the
 * ranking screen's read) and is left out offline, when no server answers, or
 * when it has nothing to say; the stamps are this device's alone.
 */
export function SeasonHonour({ caseId, runId }) {
  const words = resultCopy.honour;
  const [rows, setRows] = useState(null);
  const isFinal = caseId === "final";
  useEffect(() => {
    if (!isFinal) return undefined;
    let live = true;
    fetchHallOfFame().then(({ rows: answer }) => live && setRows(answer), () => {});
    return () => {
      live = false;
    };
  }, [isFinal]);
  const stamps = useMemo(() => stampTotals(readCaseStamps(), CASE_SEQUENCE, STAMP_IDS.length), []);
  if (!isFinal) return null;
  const online = globalThis.navigator?.onLine !== false;
  const hall = online ? getHallOfFameLine(rows, words, { runId, week: isoWeekKey(weeklyRuleNow()) }) : null;
  return (
    <>
      {hall && <p data-testid="season-hall-line">{hall}</p>}
      <p data-testid="season-stamp-total">{fill(words.stamps, stamps)}</p>
    </>
  );
}
