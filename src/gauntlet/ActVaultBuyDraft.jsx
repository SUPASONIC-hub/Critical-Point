import { useState } from "react";

import { readStoredValue, STORAGE_KEY } from "../appConfig.js";
import { tallyCaseLabel } from "../actTally.js";
import { CASE_SEQUENCE } from "../gameCases.js";
import { formatNumber } from "../gameConstants.js";
import { getDiscoveryClue } from "../gameLogic.js";
import { fill, LANG } from "../locale.js";

/**
 * 게임성 14차 14-b, 「쌓인 금고를 쓸 곳」 -- DISPLAY DRAFT ONLY (user's Q14-2 (1),
 * 2026-12-03: the shots of 1·2·3안 first, the rule after one is chosen).
 *
 * On an act card, once an act, the KD은행 vault buys one record the act just
 * closed left shut. Price: the act's vault per case × 2. Nothing here moves a
 * rule, a settlement, a record or a MARK: a press only marks the draft as
 * pressed and says so. It is reached only on the dev server with `?g14b=1|2|3`
 * (ActCard.jsx `readVaultBuyDraft`), so the production build never loads it.
 *
 *   1안 (기존 개선): one row in the tally's own style, the latest shut record picked for you.
 *   2안 (새로): a KD은행 slip of its own -- every shut record of the act to choose from, the balance worked out.
 *   3안 (합침): 1안's row, with the act's shut records as chips to choose from and the balance under it.
 */

// The act each act card closes: the cases from the act card before it up to the case before this one.
const ACT_OPENERS = ["case01", "case08", "case13", "case19", "case25", "case31", "case37", "case43"];

const WORDS = {
  ko: {
    title: "금고로 기록 하나 열기",
    act: "{n}막",
    lead: "{act}에서 못 연 기록 {count}개 · 막마다 한 번",
    pick: "{case}의 기록",
    price: "값 {price} = 이 막 사건당 금고 {avg} × 2",
    balance: "금고 {have} → {after}",
    buy: "{price}에 열기",
    choose: "열 기록 고르기",
    slip: "KD은행 · 기록 열람 전표",
    slipRows: { have: "지금 금고", price: "기록 값", after: "남는 금고" },
    slipHow: "이 막 사건당 금고 {avg} × 2",
    note: "직접 읽어 열면 값이 들지 않습니다. 산 기록도 결말의 기록 수에 셉니다.",
    short: "금고가 {gap} 모자랍니다",
    pressed: "사진용 초안입니다. 금고와 기록은 그대로입니다.",
  },
  en: {
    title: "Open one record with the Vault",
    act: "Act {n}",
    lead: "{count} records left shut in {act} · once an act",
    pick: "The record of {case}",
    price: "Price {price} = this act's Vault per case {avg} × 2",
    balance: "Vault {have} → {after}",
    buy: "Open for {price}",
    choose: "Choose a record to open",
    slip: "KD Bank · record request slip",
    slipRows: { have: "Vault now", price: "Record price", after: "Vault after" },
    slipHow: "this act's Vault per case {avg} × 2",
    note: "A record you read open costs nothing. A bought one counts toward the ending like any other.",
    short: "The Vault is {gap} short",
    pressed: "A draft for the shots: the Vault and the records stay as they are.",
  },
  ja: {
    title: "金庫で記録をひとつ開く",
    act: "第{n}幕",
    lead: "{act}で開けなかった記録 {count}件 · 幕ごとに一度",
    pick: "{case}の記録",
    price: "値段 {price} = この幕の事件あたり金庫 {avg} × 2",
    balance: "金庫 {have} → {after}",
    buy: "{price}で開く",
    choose: "開く記録を選ぶ",
    slip: "KD銀行 · 記録閲覧伝票",
    slipRows: { have: "いまの金庫", price: "記録の値段", after: "残る金庫" },
    slipHow: "この幕の事件あたり金庫 {avg} × 2",
    note: "自分で読んで開けば無料です。買った記録も結末の記録数に数えます。",
    short: "金庫が {gap} 足りません",
    pressed: "撮影用の下書きです。金庫と記録はそのままです。",
  },
};
const words = WORDS[LANG] ?? WORDS.ko;

function readSeason() {
  try {
    return JSON.parse(readStoredValue(STORAGE_KEY, "null"));
  } catch {
    return null;
  }
}

const vaultAt = (summary) => Number(summary?.gauntlet?.vault) || 0;

/** The offer as data, or null when the act closed every record (or there is no act behind the card). */
export function buildVaultBuyDraft(caseId, season) {
  const at = ACT_OPENERS.indexOf(caseId);
  if (at < 1) return null;
  const caseResults = season?.caseResults ?? {};
  const from = CASE_SEQUENCE.indexOf(ACT_OPENERS[at - 1]);
  const to = CASE_SEQUENCE.indexOf(caseId);
  const actCases = CASE_SEQUENCE.slice(from, to);
  const before = CASE_SEQUENCE[from - 1];
  const opened = new Set((season?.discoveredClues ?? []).map((clue) => (typeof clue === "string" ? clue : clue?.id)));
  const shut = actCases.filter((id) => {
    const clue = getDiscoveryClue({ currentCase: id, challengeMatch: true, riskDelta: 2, logLength: 1 });
    return clue && !opened.has(clue.id);
  });
  if (!shut.length) return null;
  const closedHere = actCases.filter((id) => caseResults[id]);
  const gained = vaultAt(caseResults[actCases.at(-1)]) - vaultAt(caseResults[before]);
  const avg = closedHere.length ? Math.max(0, Math.round(gained / closedHere.length / 100) * 100) : 0;
  const price = avg * 2;
  const have = Math.max(0, ...Object.values(caseResults).map(vaultAt));
  return { act: at, shut, avg, price, have, after: have - price, afford: have >= price };
}

const money = (value) => formatNumber(value);

// A press inside the offer is the offer's: the act card around it goes on at any other.
const keep = (event) => {
  if (event.key !== "Tab") event.stopPropagation();
};

function PressedLine({ pressed }) {
  return (
    <p className="gx-vbuy-pressed" role="status">
      {pressed ? words.pressed : ""}
    </p>
  );
}

/** 1안: a row like the tally's, one record picked (the latest the act left shut), one button. */
function RowDraft({ offer }) {
  const [pressed, setPressed] = useState(false);
  const pick = offer.shut.at(-1);
  return (
    <section className="gx-vbuy gx-vbuy-1" data-testid="act-vault-buy" data-draft="1" aria-labelledby="gx-vbuy-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-vbuy-title">{words.title}</h3>
      <p className="gx-vbuy-lead">{fill(words.lead, { act: fill(words.act, { n: offer.act }), count: offer.shut.length })}</p>
      <div className="gx-vbuy-row">
        <div className="gx-vbuy-what">
          <b>{fill(words.pick, { case: tallyCaseLabel(pick) })}</b>
          <small>{fill(words.price, { price: money(offer.price), avg: money(offer.avg) })}</small>
        </div>
        <button type="button" className="gx-vbuy-go" aria-pressed={pressed} disabled={!offer.afford} onClick={() => setPressed(true)}>
          {fill(words.buy, { price: money(offer.price) })}
        </button>
      </div>
      {!offer.afford && <p className="gx-vbuy-short">{fill(words.short, { gap: money(-offer.after) })}</p>}
      <PressedLine pressed={pressed} />
    </section>
  );
}

/** 2안: a KD은행 slip of its own -- the act's shut records to choose from, the balance worked out. */
function SlipDraft({ offer }) {
  const [pick, setPick] = useState(offer.shut.at(-1));
  const [pressed, setPressed] = useState(false);
  return (
    <section className="gx-vbuy gx-vbuy-2" data-testid="act-vault-buy" data-draft="2" aria-labelledby="gx-vbuy-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-vbuy-title">{words.slip}</h3>
      <p className="gx-vbuy-lead">{fill(words.lead, { act: fill(words.act, { n: offer.act }), count: offer.shut.length })}</p>
      <fieldset className="gx-vbuy-list">
        <legend>{words.choose}</legend>
        {offer.shut.map((id) => (
          <label key={id} className={id === pick ? "gx-vbuy-option is-picked" : "gx-vbuy-option"}>
            <input type="radio" name="gx-vbuy-pick" value={id} checked={id === pick} onChange={() => setPick(id)} />
            <span>{fill(words.pick, { case: tallyCaseLabel(id) })}</span>
          </label>
        ))}
      </fieldset>
      <dl className="gx-vbuy-sum">
        <div><dt>{words.slipRows.have}</dt><dd>{money(offer.have)}</dd></div>
        <div>
          <dt>{words.slipRows.price}<small>{fill(words.slipHow, { avg: money(offer.avg) })}</small></dt>
          <dd>− {money(offer.price)}</dd>
        </div>
        <div className="gx-vbuy-total"><dt>{words.slipRows.after}</dt><dd>{money(Math.max(0, offer.after))}</dd></div>
      </dl>
      <button type="button" className="gx-vbuy-go" aria-pressed={pressed} disabled={!offer.afford} onClick={() => setPressed(true)}>
        {fill(words.buy, { price: money(offer.price) })}
      </button>
      <p className="gx-vbuy-note">{words.note}</p>
      <PressedLine pressed={pressed} />
    </section>
  );
}

/** 3안: 1안's row in the tally's style, with the act's shut records as chips and the balance under it. */
function ChipDraft({ offer }) {
  const [pick, setPick] = useState(offer.shut.at(-1));
  const [pressed, setPressed] = useState(false);
  return (
    <section className="gx-vbuy gx-vbuy-3" data-testid="act-vault-buy" data-draft="3" aria-labelledby="gx-vbuy-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-vbuy-title">{words.title}</h3>
      <p className="gx-vbuy-lead">{fill(words.lead, { act: fill(words.act, { n: offer.act }), count: offer.shut.length })}</p>
      <div className="gx-vbuy-chips" role="radiogroup" aria-label={words.choose}>
        {offer.shut.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={id === pick} className="gx-vbuy-chip" onClick={() => setPick(id)}>
            {tallyCaseLabel(id)}
          </button>
        ))}
      </div>
      <div className="gx-vbuy-row">
        <div className="gx-vbuy-what">
          <b>{fill(words.pick, { case: tallyCaseLabel(pick) })}</b>
          <small>{fill(words.price, { price: money(offer.price), avg: money(offer.avg) })}</small>
          <small>{fill(words.balance, { have: money(offer.have), after: money(Math.max(0, offer.after)) })}</small>
        </div>
        <button type="button" className="gx-vbuy-go" aria-pressed={pressed} disabled={!offer.afford} onClick={() => setPressed(true)}>
          {fill(words.buy, { price: money(offer.price) })}
        </button>
      </div>
      <PressedLine pressed={pressed} />
    </section>
  );
}

const DRAFTS = { 1: RowDraft, 2: SlipDraft, 3: ChipDraft };

export default function ActVaultBuyDraft({ caseId, variant }) {
  const [offer] = useState(() => buildVaultBuyDraft(caseId, readSeason()));
  const Draft = DRAFTS[variant];
  if (!offer || !Draft) return null;
  return <Draft offer={offer} />;
}
