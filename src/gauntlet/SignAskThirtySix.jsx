import { useEffect, useRef } from "react";
import edgeCopy from "../copy/edge.js";
import { fill } from "../locale.js";
import { getNameWall } from "./gauntletEngine.js";
import { isSignChosen, readSignCount, signHalfBlanks } from "./signCount.js";
import { readSignProposal } from "./signMust.js";

/**
 * Q-가 「서명 꼭 고르게」 + 18-b (RULES_MARK 36): the signature panel of a
 * season of 36 (WeekRulePanel.jsx `SignAsk` hands it over). Neither way is
 * pressed until the player chooses, the first table stays shut until then
 * (GauntletStage.jsx `openTable`, signMust.js), and the panel says that three
 * signatures one way lay half of what four lay.
 *
 * Three proposals for the owner to choose from (`?sign=1|2|3`, signMust.js
 * `readSignProposal`; photographs before any of them ships):
 *   1  the panel there was, improved: the same lines and two buttons, with
 *      the question saying a choice is needed and the half in the ending line.
 *   2  all new: two choice rows that each say what they do, the season's two
 *      counts as steps of four with the half and the full weight marked, and
 *      the panel's own button that signs and opens the first table.
 *   3  the two together: 1's frame and buttons, 2's steps in place of the
 *      long ending sentence; the page's own button opens the table.
 * Styled in place, as the panel before it (no CSS of its own), until one is chosen.
 */
// `position`: the card's 44px press area (play.css `.gx-comic-card::before`) is laid out against the card itself, also outside `.gx-comic-cards`.
const BUTTON = { minHeight: 44, position: "relative" };
const ROW = { ...BUTTON, display: "grid", gap: 2, textAlign: "start", justifyItems: "start", width: "100%" };
const SMALL = { fontSize: "0.86em", opacity: 0.86, fontWeight: 400 };
const STEPS = { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4, margin: "4px 0 2px" };
const step = (on, mark) => ({
  minHeight: 20, display: "grid", placeItems: "center", fontSize: "0.8em", lineHeight: 1.2, borderRadius: 3,
  border: `${on ? 2 : 1}px ${mark || on ? "solid" : "dashed"} currentColor`, background: on ? "color-mix(in srgb, currentColor 30%, transparent)" : "transparent", fontWeight: on ? 700 : 400,
});

/** One count as four steps: the third marked with the half weight, the fourth with the full one. */
function Steps({ label, count, blanks, sign }) {
  return (
    <div>
      <p style={{ margin: 0 }}>{label}</p>
      <div style={STEPS} aria-hidden="true">
        {[1, 2, 3, 4].map((at) => {
          const on = count >= at;
          const mark = at === blanks.half ? `${sign}${blanks.h}` : at === blanks.nameNeed ? `${sign}${blanks.k}` : "";
          return <span key={at} style={step(on, Boolean(mark))}>{mark}</span>;
        })}
      </div>
    </div>
  );
}

/** The season's two counts as steps, with the three weights said in words under them. */
function Weights({ blanks }) {
  const words = edgeCopy.sign;
  return (
    <div data-testid="sign-weights" style={{ display: "grid", gap: 4, marginTop: 8 }}>
      <p style={{ margin: 0, fontWeight: 700 }}>{words.ruleTitle}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <Steps label={fill(words.meterName, blanks)} count={blanks.name} blanks={blanks} sign="+" />
        <Steps label={fill(words.meterTerms, blanks)} count={blanks.terms} blanks={blanks} sign="−" />
      </div>
      <p style={{ ...SMALL, margin: 0 }} data-testid="sign-ending">{fill(words.ruleFull, blanks)} · {fill(words.ruleHalf, blanks)} · {words.ruleNone}</p>
    </div>
  );
}

export function SignAskThirtySix({ run, onSign, season = null, nudge = 0, onOpen = null }) {
  const proposal = readSignProposal();
  const words = edgeCopy.sign;
  const chosen = isSignChosen(run.open);
  const signed = chosen ? run.open.signed : null;
  const blanks = signHalfBlanks(readSignCount(season?.caseResults, run, !chosen));
  const wall = getNameWall(run);
  const panel = useRef(null);
  // A table asked for before the choice (GauntletStage.jsx `openTable`): the panel comes into view and says why.
  useEffect(() => {
    if (nudge > 0 && !chosen) panel.current?.scrollIntoView?.({ block: "center" });
  }, [nudge, chosen]);
  const alert = nudge > 0 && !chosen ? <p role="alert" data-testid="sign-must" style={{ fontWeight: 700 }}>{words.mustAlert}</p> : null;
  const tally = (
    <p data-testid="sign-tally" aria-live="polite">{fill(words.tallyHalf, blanks)}{!chosen && <> {words.tallyPending}</>}</p>
  );
  const frame = { className: "gx-panel gx-panel-breach gx-carry", "data-testid": "sign-ask", "data-proposal": proposal, role: "group", "aria-labelledby": "gx-sign-ask", "aria-describedby": "gx-sign-name-wall", style: { gridArea: "auto" }, ref: panel };
  const choice = (way, body = null) => (
    <button key={way} type="button" className={`gx-comic-card${signed === way ? " selected" : ""}`} data-testid={`sign-${way}`} aria-pressed={signed === way}
      aria-describedby={way === "name" ? "gx-sign-name-wall" : undefined} onClick={() => onSign(way)} style={body ? ROW : BUTTON}>
      <span>{signed === way && <span aria-hidden="true">✓ </span>}{words[way]}</span>
      {body}
    </button>
  );

  if (proposal === 2) {
    return (
      <div {...frame}>
        <p className="gx-breach-kicker">{words.kicker}</p>
        <p id="gx-sign-ask" style={{ fontWeight: 700 }}>{words.questionShort}</p>
        <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          {choice("name", <><span id="gx-sign-name-wall" data-testid="sign-name-wall" style={SMALL}>{fill(words.nameWallShort, { wall })}</span><span style={SMALL}>{words.nameEffect}</span></>)}
          {choice("terms", <span style={SMALL}>{words.termsEffect}</span>)}
        </div>
        <Weights blanks={blanks} />
        {alert}
        <button type="button" className="gx-open-table" data-testid="sign-confirm" aria-disabled={!chosen} onClick={() => onOpen?.(null)} style={{ ...BUTTON, position: "static", width: "100%", marginTop: 4, opacity: chosen ? 1 : 0.55 }}>
          <span>{words.confirm}</span>
        </button>
      </div>
    );
  }

  return (
    <div {...frame}>
      <p className="gx-breach-kicker">{words.kicker}</p>
      <p id="gx-sign-ask">{words.questionMust}</p>
      <p id="gx-sign-name-wall" data-testid="sign-name-wall">{fill(words.nameWall, { wall })}</p>
      {proposal === 1 && <p data-testid="sign-ending">{fill(words.endingHalf, blanks)}</p>}
      <div className="gx-comic-cards">
        {proposal === 3 ? [choice("name", <span style={SMALL}>{words.nameEffect}</span>), choice("terms", <span style={SMALL}>{words.termsEffect}</span>)] : ["name", "terms"].map((way) => choice(way))}
      </div>
      {alert}
      {proposal === 3 ? <Weights blanks={blanks} /> : tally}
    </div>
  );
}
