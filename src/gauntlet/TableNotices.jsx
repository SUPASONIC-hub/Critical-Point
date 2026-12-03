import { useRef } from "react";
import { RefreshCcw, Skull } from "lucide-react";
import { relicOf, RELICS } from "./relics.js";
import { RelicIcon } from "./RelicDraft.jsx";
import { formatMultiplier, formatMoney, getDirectionName, getDirectionParts, getTabNotices, getTypeName } from "./tableReadout.js";
import { getBreathGauge, getBreathWall, STANCE_MASTERY_GOAL } from "./gauntletEngine.js";
import { getLogicDirection, getLogicType } from "./logicStreak.js";
import { SCOUT_NARROW_REACH, SCOUT_NARROW_TRUST, SCOUT_SECONDS, SCOUT_TRUST } from "./tableRules.js";
import { useDialogFocus } from "./useDialogFocus.js";
import { useTableVoice } from "./tableVoice.js";
import { BREATH_SECONDS, EDGE_CASH_BONUS, isMarkNineOn, readEdgeCash, SCOUT_CASE_CAP } from "./nextTableRules.js";
import { EdgeNotice } from "./EdgeNotice.jsx";
import { MoneyBurst } from "./MoneyBurst.jsx";
import { readBurst } from "./moneyFeedback.js";
import tableCopy from "../copy/table.js";
import { fill } from "../locale.js";

// What lands over the table, in words (src/copy/table.js).
const say = tableCopy.notices;

/** This tab's table stopped because another tab has the window. */
function LostToTab({ onReload }) {
  return (
    <div className="gx-breach gx-lost-tab" role="alert" data-testid="table-lost-to-tab">
      <span className="gx-breach-kicker">{say.lostKicker}</span>
      <p>{say.lostText}</p>
      <button type="button" className="ghost" onClick={() => (onReload ? onReload() : globalThis.location.reload())}>
        <RefreshCcw size={14} aria-hidden="true" /> {say.reload}
      </button>
    </div>
  );
}

/**
 * The question a second tab asks before it takes a bet another tab is holding.
 * It is a dialog that wants an answer, so it has a name, takes focus when it
 * opens and keeps Tab inside: it said `alertdialog` and did none of the three.
 * Escape is the answer that changes nothing -- 그 탭에 두기 -- which is also
 * where focus starts.
 */
function HeldElsewhere({ onClaim, onLeave }) {
  const dialogRef = useRef(null);
  const leaveRef = useRef(null);
  const trapTab = useDialogFocus(dialogRef, leaveRef);
  const onKeyDown = (event) => {
    if (event.key !== "Escape") return trapTab(event);
    event.preventDefault();
    return onLeave();
  };
  return (
    <div
      ref={dialogRef}
      className="gx-breach gx-held-elsewhere"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gx-held-title"
      aria-describedby="gx-held-text"
      data-testid="table-held-elsewhere"
      onKeyDown={onKeyDown}
    >
      <span id="gx-held-title" className="gx-breach-kicker">{say.heldKicker}</span>
      <p id="gx-held-text">{say.heldText}</p>
      <div className="gx-held-actions">
        <button type="button" className="ghost" data-testid="claim-held-window" onClick={onClaim}>
          {say.claim}
        </button>
        <button ref={leaveRef} type="button" className="ghost" data-testid="leave-held-window" onClick={onLeave}>
          {say.leave}
        </button>
      </div>
    </div>
  );
}

/**
 * The verdict, slammed over the table for the beat before the reveal opens.
 * The hand's amount is its own large line (`MoneyBurst`, money-feedback): a
 * cash's +N is that line, read where the pill read it; a bust's −N stands over
 * the sentence that says the pot, and is not read twice.
 */
function VerdictSlam({ window: win, multiplier, livePot, streak, runPot, bustKeeps, target = null }) {
  // The amount flies only where there is a KD은행 계좌 (the purse) to fly to.
  const burst = target ? readBurst({ win, livePot, runPot, bustKeeps }) : null;
  // G30 (RULES_MARK 9): a cash close under the wall, paid ×EDGE_CASH_BONUS.
  const edge = isMarkNineOn() ? readEdgeCash(win) : null;
  return (
    <div className={`gx-slam gx-slam-${win.status}`} role="alert">
      {win.status === "bust" ? (
        <>
          <Skull size={56} aria-hidden="true" />
          <strong lang="en">BUST</strong>
          <MoneyBurst burst={burst} target={target} spoken={false} />
          <span>
            {win.cause === "timeout"
              ? say.slamTimeout
              : win.cause === "abandon"
                ? say.slamAbandon
                : fill(say.slamWall, { wall: win.wall })}{" "}
            · {say.slamPot} {formatMoney(runPot)} → {formatMoney(bustKeeps)}
          </span>
          {/* The moment, in one line under the verdict (A2, 2026-11-05): the same
              sentence whatever the cause, read last by the alert. */}
          <small>{say.slamStill}</small>
        </>
      ) : (
        <>
          <strong>{formatMultiplier(multiplier)}</strong>
          {burst ? <MoneyBurst burst={burst} target={target} /> : <span>+{formatMoney(livePot)}</span>}
          {/* The combo's copy starts on the separator the +N used to stand before. */}
          {streak > 0 && <span>{fill(say.slamCombo, { streak }).replace(/^\s*·\s*/, "")}</span>}
          {edge !== null && <span data-testid="slam-edge">{fill(say.slamEdge, { bonus: EDGE_CASH_BONUS, gap: edge })}</span>}
        </>
      )}
    </div>
  );
}

/** Everything that lands over the table: what it says aloud, the relic just taken, a table lost to or held by another tab, the verdict. */
export function TableNotices({ equipped, tab, caseId, voice, slam, onReload, onClaim, onLeave }) {
  const { lost, held } = getTabNotices(tab);
  // The case is the voice's too (E3 2단계): the first table of a case that opens an act says so.
  const said = useTableVoice({ ...voice, caseId });
  return (
    <>
      {/* The table's one voice (tableVoice.js): the push, the stance, the settlement, the act and the clock.
          Silent to the eye, and on the page before it has anything to say. */}
      <span className="sr-only" role="status" data-testid="table-voice">{said.text && <span key={said.n}>{said.text}</span>}</span>
      <EdgeNotice voice={voice} caseId={caseId} />
      {equipped && (
        <div key={`equip-${equipped.n}`} className={`gx-equip-toast relic-${equipped.id}`} role="status" data-testid="relic-equipped">
          <RelicIcon id={equipped.id} size={18} />
          <span>{say.equipped}</span>
          <b lang="en">{RELICS[equipped.id].label}</b>
          {equipped.dropped && <span>{fill(say.dropped, { name: RELICS[equipped.dropped].name })}</span>}
        </div>
      )}
      {lost && <LostToTab onReload={onReload} />}
      {held && <HeldElsewhere onClaim={onClaim} onLeave={onLeave} />}
      {slam && <VerdictSlam {...slam} />}
    </>
  );
}

/**
 * The logic streak in the HUD: the third of the hand's signals, beside the
 * chain and the LOCK charge. What it stands at, the direction being held
 * (사람 or 자리) and how far the hold has got, and a note -- what the staked
 * card does to it, or that a change of direction would count. What it pays is in the pot's own line.
 *
 * It is not drawn over the pot's corner: on a 360px phone anything there ran
 * under the pot's own numbers, and the streak has more to say. In the
 * signals row it takes room that is its own and adds no height from 프롤로그
 * 04 on, where the row already is. A phone has the width for three words of
 * it: "논리", the " 쪽" after the direction, and the note are not drawn
 * there (play.css) -- the cards' tags say what each card would do -- and the
 * buttons' description reads all of it out.
 */
export function LogicLine({ logic }) {
  const [word, after] = getDirectionParts(logic.type);
  return (
    <span className="gx-streak" data-testid="gauntlet-logic" data-streak={logic.after} data-move={logic.move ?? ""}>
      <b><i>{say.logicWord}</i>{say.comboWord} {logic.after}</b>
      <span>
        {logic.type ? <>{word}{after && <i>{after}</i>} {logic.held}</> : say.firstCard}
      </span>
      {logic.note && <em>{logic.note}</em>}
      {/* G1 눈에 띔 (the next rules): its points after the staked card and what a cash under the line risks; the sentence is the buttons' description. */}
      {logic.exposure?.points > 0 && <em className="gx-exposure" data-testid="gauntlet-exposure">{fill(say.exposure, { points: logic.exposure.points })} · {fill(say.exposureChance, { heat: logic.exposure.heat, risk: logic.exposure.points, most: logic.exposure.most })}</em>}
    </span>
  );
}

/** The relics the run carries, in the bank row. On a phone a chip is its icon; what it does is read in the briefing. */
export function RelicChips({ relics, pulse, run = null }) {
  if (!relics.length) return null;
  return (
    <span className="gx-relics" data-testid="gauntlet-relics" role="group" aria-label={say.relicsLabel}>
      {relics.map((id) => (
        <b
          key={pulse?.id === id ? `${id}-${pulse.n}` : id}
          className={`gx-relic-chip relic-${id}${pulse?.id === id ? " is-proc" : ""}`}
          title={`${RELICS[id].label} · ${relicOf(id, run).text}`}
        >
          <RelicIcon id={id} size={12} />
          <span className="gx-relic-name">{RELICS[id].name}</span>
          <span className="sr-only">: {relicOf(id, run).text}</span>
        </b>
      ))}
    </span>
  );
}

/**
 * 14-a DISPLAY DRAFT (12-03, shots of 1·2·3안 before one ships): the case's
 * paid looks left, seen on the row and not only heard in SCOUT's name.
 * `?scoutcount=1|2|3` on the dev server, and `&scoutleft=N` to show N whatever
 * the case has spent (0 draws the spent band). Kept for the session, as the
 * address loses it on 이어하기. Never on a production build.
 *   1안 「5/6」 beside the pill, outside it (its name is untouched: label-in-name);
 *       spent, 「조회 끝」 beside the band.
 *   2안 six ticks on the pill's lower edge, lit for each look left: no word,
 *       no width; spent, six dark ticks under the band.
 *   3안 the ticks, and from two left the 1안 words beside them.
 */
function readScoutCountDraft() {
  if (!(import.meta.env ?? {}).DEV) return null;
  try {
    const query = new URLSearchParams(globalThis.location?.search ?? "");
    for (const key of ["scoutcount", "scoutleft"]) {
      const asked = query.get(key);
      if (asked !== null) globalThis.sessionStorage?.setItem(`g14a-${key}`, asked);
    }
    const variant = globalThis.sessionStorage?.getItem("g14a-scoutcount");
    if (!["1", "2", "3"].includes(variant)) return null;
    const left = globalThis.sessionStorage?.getItem("g14a-scoutleft");
    return { variant, left: left === null || left === "" ? null : Math.max(0, Math.min(SCOUT_CASE_CAP, Number(left) || 0)) };
  } catch {
    return null;
  }
}

/** 2안·3안's ticks: one a paid look of the case, lit while it is left. Drawn, not said (the name says it). */
function ScoutTicks({ left }) {
  return (
    <span className="gx-scout-ticks" data-testid="scout-ticks" aria-hidden="true">
      {Array.from({ length: SCOUT_CASE_CAP }, (_, index) => <i key={index} className={index < left ? "is-left" : undefined} />)}
    </span>
  );
}

/**
 * The wall band in the gauge's read row, and SCOUT on it. SCOUT sits on the
 * band it narrows: no fourth button in the dock at 360px. Spent, the button
 * stays where it was, aria-disabled, so a focus on it is not dropped to the
 * page. Before the case has SCOUT the band is the plain label the meter
 * already reads out.
 */
export function ScoutBand({ band, canScout: canPay, onScout, shortcut, narrowTrust = SCOUT_NARROW_TRUST, scoutTrust = SCOUT_TRUST, onBreathe = null, board = null, left: caseLeft = null }) {
  // 14-a DISPLAY DRAFT: a count asked for on the address stands in for the case's (0 is the spent band).
  const draft = readScoutCountDraft();
  const left = draft?.left ?? caseLeft;
  const canScout = canPay && !(draft && left === 0 && !band.scouted);
  // G6: the 결재 판's shown cell, the nearest the wall can be, beside the band (its line is said once by the voice);
  // G7: 숨 고르기 on the board right after a BUST, before the first push, while it can be pressed (`onBreathe`).
  const shown = <>{band.shown !== undefined && <span className="gx-band-label" data-testid="gauntlet-sign-cell">{fill(tableCopy.stage.signCell, { cell: band.shown })}</span>}
    {onBreathe && <button type="button" className="gx-scout" data-testid="commit-breathe" onClick={onBreathe}
      aria-label={fill(tableCopy.stage.breathLabel, { seconds: BREATH_SECONDS, gauge: getBreathGauge(board), wall: getBreathWall(board) })}>{tableCopy.stage.breath} −{BREATH_SECONDS}s</button>}</>;
  // 14-a (RULES_MARK 27): the case's paid looks left (`left`, null where no cap holds) are said in the button's name only:
  // the gauge row has no room for more words on a small phone or one on its side (@layout), and its name starts with what it shows (axe label-in-name).
  // DRAFT: the first look's state, beside or under the band (null: nothing on the row, as shipped).
  const paidFirst = left !== null && !band.scouted && scoutTrust !== 0;
  const spent = draft && paidFirst && left === 0;
  const words = draft && paidFirst && (draft.variant === "1" || (draft.variant === "3" && left <= 2))
    ? <span className="gx-scout-left" data-testid="scout-left">{spent ? say.scoutSpent : `${left}/${SCOUT_CASE_CAP}`}</span>
    : null;
  const ticks = draft && paidFirst && draft.variant !== "1" ? <ScoutTicks left={left} /> : null;
  if (!canScout && !band.scouted) {
    return <><span className={`gx-band-label${ticks ? " has-ticks" : ""}`} aria-hidden="true">{fill(tableCopy.stage.wallRange, { min: band.wallMin, max: band.wallMax })}{ticks}</span>{words}{shown}</>;
  }
  // After the first look the same button offers the second, which narrows the band (B1, 11-18), while the run can pay for it.
  const narrows = band.scouted && canScout;
  // 10-b (RULES_MARK 19): a first look the case's record made free says so (its price is 0).
  const free = !band.scouted && scoutTrust === 0;
  const label = free
    ? fill(say.scoutFreeLabel, { min: band.wallMin, max: band.wallMax, seconds: SCOUT_SECONDS })
    : !band.scouted
    ? `${fill(say.scoutLabel, { min: band.wallMin, max: band.wallMax, trust: scoutTrust, seconds: SCOUT_SECONDS })}${left === null ? "" : ` · ${fill(say.scoutLeftLabel, { left })}`}`
    : narrows
      ? fill(say.narrowLabel, { min: band.wallMin, max: band.wallMax, trust: narrowTrust, seconds: SCOUT_SECONDS, width: SCOUT_NARROW_REACH * 2 })
      : undefined;
  return (
    <><button type="button" className={`gx-band-label gx-scout${band.scouted && !narrows ? " is-scouted" : ""}`} data-testid="commit-scout" onClick={onScout} aria-disabled={!canScout}
      aria-keyshortcuts={shortcut} aria-label={label}>
      {fill(tableCopy.stage.wallRange, { min: band.wallMin, max: band.wallMax })} · {narrows ? say.narrow : band.scouted ? say.scouted : free ? say.scoutFree : say.scout}
      {ticks}
    </button>{words}{shown}</>
  );
}

/**
 * What the table's badges stand for, in the folded briefing.
 *
 * A relic chip, a mastery count and the two card badges each explained
 * themselves in a `title`, which a phone never shows and a screen reader reads
 * late or not at all -- and on a phone the relic chip is an icon with its name
 * hidden. The briefing is already where the table is looked up while it runs,
 * so the explanations are lines in it rather than a panel in front of the hand.
 */
export function TableGlossary({ question, cards = [], mutations, relics, stanceMastery, run = null }) {
  return (
    <>
      {/* The question and the cards in full. On the table both are cut to a
          line count, and the briefing page that printed them whole cannot be
          opened again once the clock runs. A card's direction is here with
          its thinking type: the tag on the card has room for the direction
          alone, and the report's 관점 전환 reads the type. */}
      <li>{question}</li>
      {cards.map((card, index) => (
        <li key={card.id ?? index}>{fill(say.glossaryCard, { number: index + 1, label: card.label, type: `${getDirectionName(getLogicDirection(card))} · ${getTypeName(getLogicType(card))}` })}</li>
      ))}
      {mutations.map((mutation) => (
        <li key={mutation.id}>
          {mutation.label}: {mutation.text}
        </li>
      ))}
      {relics.map((id) => (
        <li key={id}>
          {RELICS[id].name} ({RELICS[id].label}): {relicOf(id, run).text}
        </li>
      ))}
      {/* No mastery to explain until the case lets the player choose a stance. */}
      {stanceMastery && (
        <li>
          {fill(say.glossaryMastery, { goal: STANCE_MASTERY_GOAL, strike: stanceMastery.strike, steady: stanceMastery.steady, expose: stanceMastery.expose })}
        </li>
      )}
    </>
  );
}
