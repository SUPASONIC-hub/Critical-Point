import { useEffect, useRef } from "react";
import edgeCopy from "../copy/edge.js";
import { fill } from "../locale.js";
import { getNameWall } from "./gauntletEngine.js";
import { isSignChosen, readSignCount, signHalfBlanks } from "./signCount.js";

/**
 * Q-가 「서명 꼭 고르게」 + 18-b (RULES_MARK 36, the owner's Q-36 (1) and
 * Q-서명란 (1) of 2026-12-07): the signature panel of a season of 36
 * (WeekRulePanel.jsx `SignAsk` hands it over). Neither way is pressed until
 * the player chooses, the first table stays shut until then (GauntletStage.jsx
 * `openTable`, signMust.js; the page's own button opens it, and says 「서명란
 * 먼저」 until then), and the season's two counts are drawn as steps of four:
 * the third carries the half weight, the fourth the full one. The frame and
 * the two buttons are the panel's before it; each button says what it lays
 * on the ending. Styles: styles/app/sign-ask.css.
 */
function Steps({ label, count, blanks, sign }) {
  return (
    <div>
      <p>{label}</p>
      <div className="gx-sign-steps" aria-hidden="true">
        {[1, 2, 3, 4].map((at) => {
          const mark = at === blanks.half ? `${sign}${blanks.h}` : at === blanks.nameNeed ? `${sign}${blanks.k}` : "";
          return <span key={at} className={`${count >= at ? "is-on" : ""}${mark ? " is-mark" : ""}`}>{mark}</span>;
        })}
      </div>
    </div>
  );
}

export function SignAskThirtySix({ run, onSign, season = null, nudge = 0 }) {
  const words = edgeCopy.sign;
  const chosen = isSignChosen(run.open);
  const signed = chosen ? run.open.signed : null;
  // The case is counted once it is signed by choice.
  const blanks = signHalfBlanks(readSignCount(season?.caseResults, run, !chosen));
  const panel = useRef(null);
  // A table asked for before the choice (GauntletStage.jsx `openTable`): the panel comes into view and says why.
  useEffect(() => {
    if (nudge > 0 && !chosen) panel.current?.scrollIntoView?.({ block: "center" });
  }, [nudge, chosen]);
  return (
    <div className="gx-panel gx-panel-breach gx-carry" data-testid="sign-ask" role="group" aria-labelledby="gx-sign-ask" aria-describedby="gx-sign-name-wall" style={{ gridArea: "auto" }} ref={panel}>
      <p className="gx-breach-kicker">{words.kicker}</p>
      <p id="gx-sign-ask">{words.questionMust}</p>
      {/* 18-a: a week's season is asked for the signature's weight alone -- its board stays the week's, and the line says so. */}
      {run.weekRule ? <p id="gx-sign-name-wall" data-testid="sign-week-board">{edgeCopy.signWeek}</p> : (
        <p id="gx-sign-name-wall" data-testid="sign-name-wall">{fill(words.nameWall, { wall: getNameWall(run) })}</p>
      )}
      <div className="gx-comic-cards">
        {["name", "terms"].map((way) => (
          <button key={way} type="button" className={`gx-comic-card gx-sign-way${signed === way ? " selected" : ""}`} data-testid={`sign-${way}`} aria-pressed={signed === way}
            aria-describedby={way === "name" ? "gx-sign-name-wall" : undefined} onClick={() => onSign(way)}>
            <span>{signed === way && <span aria-hidden="true">✓ </span>}{words[way]}</span>
            <small>{words[`${way}Effect`]}</small>
          </button>
        ))}
      </div>
      {nudge > 0 && !chosen && <p className="gx-sign-must" role="alert" data-testid="sign-must">{words.mustAlert}</p>}
      <div className="gx-sign-weights" data-testid="sign-weights">
        <p>{words.ruleTitle}</p>
        {/* Said again (aria-live) when the choice moves a count. */}
        <div className="gx-sign-counts" data-testid="sign-tally" aria-live="polite">
          <Steps label={fill(words.meterName, blanks)} count={blanks.name} blanks={blanks} sign="+" />
          <Steps label={fill(words.meterTerms, blanks)} count={blanks.terms} blanks={blanks} sign="−" />
        </div>
        <p data-testid="sign-ending"><small>{fill(words.ruleFull, blanks)} · {fill(words.ruleHalf, blanks)} · {words.ruleNone}</small></p>
      </div>
    </div>
  );
}
