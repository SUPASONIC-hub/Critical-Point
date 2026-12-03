import { useRef, useState } from "react";

import { caseDisplayCode } from "../gameCases.js";
import { formatMoney } from "../gameConstants.js";
import { fill } from "../locale.js";
import actRecordSlipCopy from "../copy/actRecordSlip.js";
import { pickRecord } from "./recordBuy.js";

/**
 * 14-b (RULES_MARK 28, the user's 화면 2안 of 2026-12-03): the KD은행 「기록
 * 열람 전표」 on the act card of acts 2 to 8 (recordBuy.js says what it sells
 * and how it is paid). Every record the act just closed left shut, to choose
 * from; the vault now, the price and what is left; one button. A chunk of its
 * own, fetched by ActCard.jsx only when there is an offer.
 *
 * `offer` is read once, as the card opens (ActCard.jsx). `onBuy` pays through
 * GameRuntime (`buyRecord`); once the record is in the season's records the
 * slip says so in a status line, where focus goes, and the list is gone.
 */
const words = actRecordSlipCopy;

// A press or a key inside the slip is the slip's: the act card around it goes on at any other.
// Tab still reaches the card, which keeps focus inside it.
const keep = (event) => {
  if (event.key !== "Tab") event.stopPropagation();
};

export default function ActRecordSlip({ offer, act, bought, onBuy }) {
  const [pick, setPick] = useState(() => offer.shut.at(-1).caseId);
  const doneRef = useRef(null);
  const buy = () => {
    const chosen = pickRecord(offer, pick);
    if (!chosen) return;
    onBuy(chosen);
    // The list goes and the status line comes in its place: focus follows it, so it is not lost with the button.
    globalThis.requestAnimationFrame?.(() => doneRef.current?.focus());
  };
  return (
    <section className="gx-slip" data-testid="act-record-slip" aria-labelledby="gx-slip-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-slip-title">{words.title}</h3>
      {bought ? (
        <p ref={doneRef} tabIndex={-1} className="gx-slip-done" role="status" data-testid="act-record-bought">
          {fill(words.bought, { code: caseDisplayCode(bought.caseId), cost: formatMoney(bought.cost) })}
        </p>
      ) : (
        <>
          <p className="gx-slip-lead">{fill(words.lead, { act: fill(words.act, { n: act }), count: offer.shut.length })}</p>
          <fieldset className="gx-slip-list">
            <legend>{words.choose}</legend>
            {offer.shut.map(({ caseId }) => (
              <label key={caseId} className={caseId === pick ? "gx-slip-option is-picked" : "gx-slip-option"}>
                <input type="radio" name="gx-slip-pick" value={caseId} checked={caseId === pick} onChange={() => setPick(caseId)} />
                <span>{fill(words.pick, { code: caseDisplayCode(caseId) })}</span>
              </label>
            ))}
          </fieldset>
          <dl className="gx-slip-sum">
            <div><dt>{words.rows.have}</dt><dd>{formatMoney(offer.vault)}</dd></div>
            <div>
              <dt>{words.rows.price}<small>{fill(words.how, { perCase: formatMoney(offer.perCase) })}</small></dt>
              <dd>− {formatMoney(offer.cost)}</dd>
            </div>
            <div className="gx-slip-total"><dt>{words.rows.after}</dt><dd>{offer.afford ? formatMoney(offer.after) : "—"}</dd></div>
          </dl>
          {!offer.afford && <p className="gx-slip-short">{fill(words.short, { gap: formatMoney(-offer.after) })}</p>}
          <button type="button" className="gx-slip-go" data-testid="act-record-buy" disabled={!offer.afford} onClick={buy}>
            {fill(words.buy, { cost: formatMoney(offer.cost) })}
          </button>
          <p className="gx-slip-note">{words.note}</p>
        </>
      )}
    </section>
  );
}
