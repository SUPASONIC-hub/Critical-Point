import { useMemo } from "react";
import { readCaseStamps, STAMP_IDS } from "../caseStamps.js";
import resultCopy from "../copy/result.js";

/**
 * 10-e 사건 도장 (src/caseStamps.js) on the result screen: the case's three
 * stamps on this device, earned or not yet, and that they are not scored. None
 * for a case not closed, or one played in story mode (it earns none).
 */
export function CaseStamps({ caseId, result }) {
  const closedAt = result?.completedAt;
  const earned = useMemo(() => readCaseStamps()[caseId] ?? [], [caseId, closedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!result || result.assistStory) return null;
  const words = resultCopy.stamps;
  return (
    <div className="case-stamps-row" data-testid="result-case-stamps" role="group" aria-label={words.label}>
      <span className="case-stamps-label">{words.label}</span>
      <ul>
        {STAMP_IDS.map((id) => {
          const got = earned.includes(id);
          return (
            <li key={id} className={got ? "is-earned" : undefined} data-stamp={id} data-earned={got ? "true" : "false"} title={words.hints[id]}>
              <b>{words.names[id]}</b> <small>{got ? words.earned : words.missing}</small>
            </li>
          );
        })}
      </ul>
      <small className="case-stamps-note">{words.note}</small>
    </div>
  );
}
