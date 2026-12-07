import { useEffect, useRef, useState } from "react";
import { ACT_CARD_MS, ACT_CARDS, ACT_TALLY_CASES, casesLeft } from "./actCardCopy.js";
import { quietImport } from "../state/chunkReload.js";
import { useDialogFocus } from "./useDialogFocus.js";
import actCardCopy from "../copy/actCard.js";
import { fill } from "../locale.js";
import { getDiscoveryClue } from "../gameLogic.js";
import { readRecordOffer } from "./recordBuy.js";
import { describeMovedAct } from "./movedAct.js";

// Keys that are not a press: a modifier on its own, or Tab, which walks the card.
const NOT_A_PRESS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"]);

// The record a case hides, whether or not the season opened it (recordBuy.js asks for it).
const clueOf = (caseId) => getDiscoveryClue({ currentCase: caseId, challengeMatch: true, riskDelta: 2, logLength: 1 });

/** The act title card (actCardCopy.js says what it shows and how it goes). */
export function ActCard({ caseId, onDone, slip = null }) {
  const card = ACT_CARDS[caseId];
  const dialogRef = useRef(null);
  const goRef = useRef(null);
  const trapTab = useDialogFocus(dialogRef, goRef);
  // N1: the three cards after 프롤로그, 사건 18 and 사건 36 carry the 중간 결산,
  // a chunk of its own. A chunk that does not come leaves the plain card.
  const tallied = Boolean(card) && ACT_TALLY_CASES.includes(caseId);
  const [Tally, setTally] = useState(null);
  // 14-b (RULES_MARK 28): acts 2 to 8 sell one record the act left shut (recordBuy.js), read once as the card opens;
  // the slip is a chunk of its own (ActRecordSlip.jsx). A card with an offer waits for 계속, as a tallied one does.
  const [offer] = useState(() => (card && slip ? readRecordOffer({ opener: caseId, caseResults: slip.caseResults, discoveredClues: slip.discoveredClues, run: slip.run, clueOf }) : null));
  const [Slip, setSlip] = useState(null);
  // 17-e (12-04): a NEW GAME+ season of 34 says which acts the last ending moved, read once as the card opens.
  const [moved] = useState(() => (card ? describeMovedAct(card.act, slip?.run) : null));
  const held = tallied || Boolean(offer);
  useEffect(() => {
    if (tallied) quietImport(() => import("./ActTally.jsx")).then((module) => setTally(() => module.default), () => {});
    if (offer) quietImport(() => import("./ActRecordSlip.jsx")).then((module) => setSlip(() => module.default), () => {});
    // A case with no card goes straight on; a tallied one (or one with a slip) waits for 계속.
    const timer = held ? null : globalThis.setTimeout(onDone, card ? ACT_CARD_MS : 0);
    return () => globalThis.clearTimeout(timer);
    // One card, one clock: the card is mounted once per act.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!card) return null;
  const bought = slip?.run?.recordBuy?.act === caseId ? slip.run.recordBuy : null;
  const onKeyDown = (event) => {
    if (event.key === "Tab") return trapTab(event);
    if (NOT_A_PRESS.has(event.key) || event.repeat || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    onDone();
  };
  return (
    <div className={held ? "gx-act gx-act-tallied" : "gx-act"} data-testid="act-card" data-case={caseId} onClick={onDone}>
      <div
        ref={dialogRef}
        className={offer ? "gx-act-page gx-act-slipped" : "gx-act-page"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gx-act-title"
        aria-describedby="gx-act-text"
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <p className="gx-act-kicker">
          {fill(actCardCopy.kicker, { act: card.act, span: card.span })}
        </p>
        <h2 id="gx-act-title" className="gx-act-title">
          {fill(actCardCopy.title, { name: card.name })}
        </h2>
        <p id="gx-act-text" className="gx-act-line">
          {card.line}
          <span className="gx-act-left">{fill(actCardCopy.left, { count: casesLeft(caseId) })}</span>
          {/* Inside the dialog's description, in the count's form (briefing.css .gx-act-left), so it needs no CSS of its own. */}
          {moved && <span className="gx-act-left" data-testid="act-card-moved"> {moved}</span>}
        </p>
        {Tally && <Tally caseId={caseId} />}
        {Slip && <Slip offer={offer} act={card.act - 1} bought={bought} onBuy={slip.onBuy} />}
        <button ref={goRef} type="button" className="gx-act-go" data-testid="act-card-continue" style={held ? undefined : { "--act-wait": `${ACT_CARD_MS}ms` }}>
          {actCardCopy.go}
        </button>
      </div>
    </div>
  );
}
