import { useEffect, useRef, useState } from "react";
import { ChevronRight, Skull, Sparkles, Vault } from "lucide-react";
import { playDecisionRevealCue } from "./AdaptiveMusic.jsx";
import { byEffectWeight, formatMoney, isResourceGain, MONEY_READ_AS } from "../gameConstants.js";
import { objectParticle, topicParticle } from "../playerLanguage.js";
import { RELICS } from "../gauntlet/relics.js";
import { RelicIcon } from "../gauntlet/RelicDraft.jsx";
import { Prose } from "./Prose.jsx";
import { fill } from "../locale.js";
import revealCopy from "../copy/reveal.js";
import { SceneMinutes } from "./SceneMinutes.jsx";
import { BetweenHandsPulse } from "./BetweenHandsPulse.jsx";
import { FirstHourAsk } from "./FirstHourAsk.jsx";
import { noteRevealDetails } from "../state/readingTally.js";
import { useSceneChoiceLine } from "../state/useSceneChoiceRates.js";
// formatMultiplier is the table's: this file had a copy that rounded to nearest,
// so a ×1.75 the table printed as "×1.7" was "×1.8" in the heat record a moment later.
import { describeLogicMove, describeNextTable, describeVerdictCause, formatMultiplier } from "../gauntlet/tableReadout.js";
import { isPenaltyMutation } from "../gauntlet/gauntletEngine.js";
import { holdBackground } from "../gauntlet/modalBackground.js";

function createConsequenceLines({ verdict, busted, nextMutations }) {
  if (!verdict) return [];
  const cause = describeVerdictCause(verdict);
  // The particle agrees with the number as it is read aloud (priority 10).
  const lostPot = formatMoney(verdict.lostPot);
  const wall = String(verdict.wall);
  const heatLine = busted
    ? fill(revealCopy.heat.bust, { gauge: verdict.gauge, wall, pot: lostPot, particle: objectParticle(MONEY_READ_AS) })
    : fill(revealCopy.heat.cashed, { gauge: verdict.gauge, multiplier: formatMultiplier(verdict.multiplier), wall, particle: topicParticle(wall) });
  const nextRule = nextMutations.length > 0
    ? nextMutations.map((mutation) => mutation.label).join(" / ")
    : revealCopy.baseRules;
  const tableLine = describeNextTable(nextMutations, busted);
  // What the card did to the logic streak; nothing where the streak is not in play.
  const logicLine = describeLogicMove(verdict.logic);
  return [
    [revealCopy.ledger.cause, cause],
    [revealCopy.ledger.heat, heatLine],
    ...(logicLine ? [[revealCopy.ledger.logic, logicLine]] : []),
    // B2: this cash made a link (cascadeRisk.js), when the table counts them.
    ...(verdict.link ? [[revealCopy.ledger.link, verdict.link]] : []),
    ...(verdict.relicProcs?.length
      ? [[revealCopy.ledger.relics, verdict.relicProcs.map((id) => `${RELICS[id]?.name ?? id}: ${RELICS[id]?.proc ?? ""}`).join(" · ")]]
      : []),
    [revealCopy.ledger.next, tableLine ? `${nextRule}. ${tableLine}` : `${nextRule}.`],
  ];
}

/**
 * Whether 자세히 is open. A season is some 300 reveals, and once every rule of
 * the table has been introduced (`decisionReveal.short`, set by the commit from
 * `isTableTaught`) the same whole sheet each time is the table, the slam and
 * then a page of rows the player has read. So the sheet is short from there:
 * the verdict and the story line under it, the card the room played if it was
 * not the player's, what was received and paid, a scene lost, the next rules,
 * a clue -- and whatever happens once (a relic unlocked, the draft, an
 * overclock). The ledger, the pot's sum and the words of the choice are behind
 * the button, which opens the sheet as it was.
 *
 * It lives here and not in the save or the settings: it is this visit's, like
 * the reveal itself (`runState.js`, never saved). A module variable because the
 * play screen and the report each mount a reveal of their own, and the choice
 * made on one holds on the other.
 */
let detailsOpen = false;
const flipDetails = () => {
  detailsOpen = !detailsOpen;
  // D-11: counted on the case row (state/readingTally.js).
  if (detailsOpen) noteRevealDetails();
};

/**
 * The verdict, then the bill, then what broke.
 *
 * This modal used to stack up to seven lime "SURGE" cards over every commit --
 * including a bust -- and never once said the word. It says one thing first
 * now: BUST, or the multiplier that was cashed. Under it, what the pot did,
 * what the card paid and cost, and the rules the next board is dealt with. The
 * last part is the point: the reveal is where the player reads the consequence
 * before they walk into it.
 *
 * Each block is a named group: an `aria-label` on a bare `div` names nothing,
 * because an element with no role has no name to give.
 *
 * The dialog's own name is 판정 결과, not its headline. The table's slam
 * (`VerdictSlam`, TableNotices.jsx) is an alert that has already said the
 * headline -- BUST, or the multiplier -- with the wall and the pot, and a
 * dialog named by the same word had a screen reader say it a second time as
 * focus arrived. The headline is still the sheet's heading, on screen and to
 * a reader that walks the sheet.
 *
 * Focus goes to the way out, which is the sheet's last element, without
 * scrolling to it. `autoFocus` scrolled: on a screen wider than a phone and
 * shorter than the sheet -- a phone on its side -- the reveal opened at its
 * foot, with the verdict it exists to show above the fold.
 */
// The afterword's verdict ("갈 수 있었다", "BUST였다") kept on one line: at 360px
// in the larger story size it broke inside "갈 수 / 있었다".
function afterwordParts(text) {
  const at = text.lastIndexOf(": ");
  if (at < 0) return text;
  return <>{text.slice(0, at + 2)}<span className="gx-reveal-keep">{text.slice(at + 2)}</span></>;
}

export function DecisionReveal({ view }) {
  const { decisionReveal, decisionRevealRef, trapDecisionRevealFocus, renderSceneLines, setDecisionReveal, resourceMeta, answerPulse } = view;
  const verdict = decisionReveal?.verdict ?? null;
  const busted = verdict?.outcome === "bust";
  // Where the lost scene went on: its place up to the first " · " (B-13), the
  // 회의실 only for a reveal saved before the skip carried one.
  const skippedRoom = String(decisionReveal?.skippedPlace ?? "").split(" · ")[0] || revealCopy.room;
  const overclocked = !busted && Boolean(verdict?.nextMutations?.some((mutation) => mutation.id === "overclock"));
  const nextRef = useRef(null);
  const [, redraw] = useState(0);
  // E-6: how many others staked the same card here, once the sample is big enough.
  const choiceShare = useSceneChoiceLine(decisionReveal?.scene ?? null);
  useEffect(() => {
    if (decisionReveal) nextRef.current?.focus({ preventScroll: true });
  }, [decisionReveal]);
  // The page behind is still while the sheet is up: the music pills and the
  // account strip stood over its backdrop and took clicks (modalBackground.js).
  const open = Boolean(decisionReveal);
  useEffect(() => {
    if (!open) return undefined;
    return holdBackground(decisionRevealRef.current, () => nextRef.current?.focus({ preventScroll: true }));
  }, [open, decisionRevealRef]);
  useEffect(() => {
    if (!decisionReveal) return;
    playDecisionRevealCue(busted ? "system-alert" : overclocked ? "chain-reaction" : decisionReveal.clue ? "clue-found" : "decision-locked");
  }, [busted, decisionReveal, overclocked]);
  if (!decisionReveal) return null;
  const effectEntries = Object.entries(decisionReveal.effect ?? {}).filter(([, value]) => value !== 0);
  const gains = effectEntries.filter(([key, value]) => isResourceGain(key, value)).sort(byEffectWeight).slice(0, 3);
  const costs = effectEntries.filter(([key, value]) => !isResourceGain(key, value)).sort(byEffectWeight).slice(0, 3);
  const formatEffect = ([key, value]) => `${resourceMeta?.[key]?.label ?? key} ${value > 0 ? "+" : ""}${value}`;
  const nextMutations = verdict?.nextMutations ?? [];
  const overclockMutation = nextMutations.find((mutation) => mutation.id === "overclock");
  // The whole sheet: while the case is still introducing rules, and once 자세히 is open.
  const full = !decisionReveal.short || detailsOpen;
  const toggleDetails = () => {
    flipDetails();
    redraw((count) => count + 1);
  };
  // What came of it in the story, straight under the verdict and on every
  // sheet (improvement notes D-1, 2026-10-22): the card's own line, or -- for a
  // bust, a card the clock staked and a reframe, which have none -- the last
  // sentence of the beat. It was under the bill and the next rules, and on the
  // short sheet a bust said no sentence of the story at all.
  const storyLine = decisionReveal.echo || String(decisionReveal.beat ?? "").split("\n").at(-1);
  const consequenceLines = full ? createConsequenceLines({ verdict, busted, nextMutations }) : [];
  const headline = !verdict
    ? "DECISION"
    : busted
      ? "BUST"
      : `×${verdict.multiplier >= 10 ? Math.floor(verdict.multiplier) : verdict.multiplier}`;
  const subline = !verdict
    ? ""
    : busted
      ? verdict.cause === "timeout"
        ? revealCopy.subline.timeout
        : verdict.cause === "abandon"
          ? revealCopy.subline.abandon
          : fill(revealCopy.subline.bust, { gauge: verdict.gauge, wall: verdict.wall })
      : fill(revealCopy.subline.cashed, { gauge: verdict.gauge, wall: verdict.wall });

  return (
    <div className={`decision-reveal-backdrop${busted ? " is-bust" : ""}`} role="presentation">
      <section
        ref={decisionRevealRef}
        className={`decision-reveal gx-reveal${busted ? " is-bust" : " is-cashed"}${overclocked ? " is-overdrive" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={revealCopy.dialogLabel}
        onKeyDown={trapDecisionRevealFocus}
      >
        <div className="gx-reveal-verdict">
          {busted && <Skull size={34} aria-hidden="true" />}
          <h2>{headline}</h2>
          <p>{subline}</p>
          {/* What the seed still says about this window, and on the close the
              case against a hand that sees the wall (tableAfterword.js). Plain
              text in the sheet, nothing that moves and no voice of its own:
              the slam is the one announcement. */}
          {decisionReveal.auto && <p data-testid="reveal-auto">{fill(revealCopy.autoCash, { gauge: Math.round(verdict?.gauge ?? 0) })}</p>}
          {decisionReveal.afterword && <p data-testid="reveal-afterword">{afterwordParts(decisionReveal.afterword)}</p>}
          {decisionReveal.caseRead && <p data-testid="reveal-case-read">{decisionReveal.caseRead}</p>}
        </div>

        {storyLine && (
          <div className="decision-reveal-beat" data-testid="reveal-story">
            {renderSceneLines(storyLine)}
          </div>
        )}

        {decisionReveal.short && (
          <button type="button" className="gx-reveal-more" data-testid="reveal-details" aria-expanded={detailsOpen} onClick={toggleDetails}>
            {revealCopy.details}
          </button>
        )}

        {consequenceLines.length > 0 && (
          <div className="gx-reveal-consequence" data-testid="consequence-ledger" role="group" aria-label={revealCopy.ledgerLabel}>
            {consequenceLines.map(([label, text]) => (
              <article key={label}>
                <span>{label}</span>
                <b>{text}</b>
              </article>
            ))}
          </div>
        )}

        {full && verdict && (
          <div className="gx-reveal-pot" role="group" aria-label={revealCopy.pot.label}>
            {busted ? (
              <p className="gx-reveal-loss">
                {revealCopy.pot.lost}<b>{formatMoney((verdict.lostPot ?? 0) + (verdict.insuredPot ?? 0))}</b> → <b>{formatMoney(verdict.insuredPot ?? 0)}</b>
              </p>
            ) : (
              <p className="gx-reveal-gain">
                {verdict.chips} × {verdict.multiplier}
                {verdict.logic?.pot > 0 && <span>{revealCopy.pot.combo}{verdict.logic.bonus.toFixed(2)}</span>} ={" "}
                <b>+{formatMoney(verdict.pot)}</b>
              </p>
            )}
            <p className="gx-reveal-bank">
              {decisionReveal.caseClosed && verdict.audit?.caught ? (
                // AUDIT (B3): the line says what the audit took of the case's share, in the system's words (no 반재욱 line: user, 2026-10-20).
                <>
                  <Vault size={14} aria-hidden="true" />{revealCopy.pot.auditCaught}<b>{formatMoney(verdict.secured + verdict.audit.lost)}</b>{revealCopy.pot.auditOf}{" "}
                  <b>{formatMoney(verdict.audit.lost)}</b>{revealCopy.pot.auditTaken}<b>{formatMoney(decisionReveal.vault)}</b>
                  {/* G17: why the case lost it, in a line of its own. */}
                  <small className="gx-reveal-why" data-testid="audit-why" style={{ display: "block" }}>{verdict.audit.level === undefined ? revealCopy.pot.auditWhy : revealCopy.pot.auditWhySmooth}</small>
                </>
              ) : decisionReveal.caseClosed ? (
                <>
                  <Vault size={14} aria-hidden="true" />{revealCopy.pot.toVault}<b>{formatMoney(verdict.secured)}</b>{revealCopy.pot.vault}{" "}
                  <b>{formatMoney(decisionReveal.vault)}</b>
                </>
              ) : (
                <>
                  {revealCopy.pot.staked}<b>{formatMoney(decisionReveal.runPot)}</b>{revealCopy.pot.vaultAfterStake}<b>{formatMoney(decisionReveal.vault)}</b>
                </>
              )}
            </p>
          </div>
        )}

        {decisionReveal.unlockedRelics?.length > 0 && (
          <div className="gx-reveal-unlock" data-testid="relic-unlocked" role="group" aria-label={revealCopy.unlock.label}>
            <span>{revealCopy.unlock.title}</span>
            {decisionReveal.unlockedRelics.map((id) => (
              <b key={id}>
                <RelicIcon id={id} size={16} /> {RELICS[id].label} · {RELICS[id].name}
              </b>
            ))}
            <p>{revealCopy.unlock.text}</p>
          </div>
        )}

        {verdict?.relicOffer?.length > 0 && (
          <p className="gx-reveal-draft" data-testid="relic-draft-notice">
            {fill(revealCopy.draft, { count: verdict.relicOffer.length })}
          </p>
        )}

        {overclockMutation && !busted && (
          <div className="gx-reveal-overdrive" data-testid="overdrive-payout" role="group" aria-label={revealCopy.overdrive.label}>
            <span>{revealCopy.overdrive.label}</span>
            <b>{overclockMutation.title}</b>
            <p>{revealCopy.overdrive.text}</p>
          </div>
        )}

        {/* The voice is the player's decision told in 해라체 narration, not a
            line anyone said aloud, so it is not in quotes; the tag says whose
            decision it was (A-10, 2026-10-23). */}
        {(full || decisionReveal.forced) && (
          <p className="decision-reveal-choice">
            <span>{decisionReveal.forced ? revealCopy.forced : revealCopy.yourCall}</span>
            {decisionReveal.spokenChoice}
          </p>
        )}

        <div className="decision-reveal-stakes" role="group" aria-label={revealCopy.stakesLabel}>
          <article>
            <span>{revealCopy.received}</span>
            {gains.length > 0 ? gains.map((entry) => <b key={entry[0]}>{formatEffect(entry)}</b>) : <b>{busted ? revealCopy.noneBust : revealCopy.none}</b>}
          </article>
          <article>
            <span>{revealCopy.paid}</span>
            {costs.length > 0 ? costs.map((entry) => <b key={entry[0]}>{formatEffect(entry)}</b>) : <b>{revealCopy.none}</b>}
          </article>
        </div>

        {decisionReveal.skippedTitle && (
          <>
            <p className="gx-reveal-skip" data-testid="blackout-skip">
              <b lang="en">LOST SCENE</b>
              {fill(revealCopy.skipped, {
                room: skippedRoom,
                roomParticle: topicParticle(skippedRoom),
                title: decisionReveal.skippedTitle,
                titleParticle: objectParticle(decisionReveal.skippedTitle),
              })}
            </p>
            <SceneMinutes nodeId={decisionReveal.skippedNodeId} />
          </>
        )}

        {nextMutations.length > 0 && (
          <div className="gx-reveal-mutations" data-testid="next-mutations" role="group" aria-label={revealCopy.nextLabel}>
            <span>{nextMutations.some(isPenaltyMutation) ? revealCopy.nextBroken : revealCopy.nextRules}</span>
            <ul>
              {nextMutations.map((mutation) => (
                <li key={mutation.id} className={`gx-mutation mut-${mutation.id}${isPenaltyMutation(mutation) ? "" : " gx-carry"}`}>
                  <b lang="en">{mutation.label}</b>
                  <small>
                    {mutation.title}
                    {mutation.axis ? ` · ${resourceMeta?.[mutation.axis]?.label ?? mutation.axis}` : ""}
                  </small>
                </li>
              ))}
            </ul>
          </div>
        )}

        {decisionReveal.clue && (
          <div className="cinematic-clue-card">
            <Sparkles size={18} />
            <div>
              <span>{revealCopy.clue}</span>
              <strong>{decisionReveal.clue.title}</strong>
              <p><Prose text={decisionReveal.clue.text} /></p>
            </div>
          </div>
        )}

        {choiceShare && (
          <p className="gx-reveal-share" data-testid="choice-share">
            {choiceShare}
          </p>
        )}

        {/* N22: once a season, between two hands of 프롤로그 01·02 (state/betweenHandsPulse.js). */}
        <BetweenHandsPulse key={decisionReveal.nextNode} pulse={decisionReveal.pulse ?? null} onAnswer={answerPulse} />
        {/* 첫 30분 자동 기록: 「무엇을 잃었나요?」 once, on a first BUST's sheet; never beside N22's question. */}
        {busted && !decisionReveal.pulse && <FirstHourAsk key={decisionReveal.nextNode} kind="lost" />}

        <div className="decision-reveal-footer">
          <span>{fill(revealCopy.next, { title: decisionReveal.nextTitle })}</span>
          <button ref={nextRef} type="button" data-testid="decision-next" onClick={() => setDecisionReveal(null)}>
            {decisionReveal.caseClosed ? revealCopy.caseResult : revealCopy.nextHand}
            <ChevronRight size={17} />
          </button>
        </div>
      </section>
    </div>
  );
}
