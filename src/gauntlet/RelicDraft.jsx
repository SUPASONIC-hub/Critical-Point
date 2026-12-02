import { useEffect, useRef, useState } from "react";
import { ClipboardCheck, Crosshair, Fan, Files, Hourglass, Lock, Newspaper, NotebookPen, Repeat, ShieldCheck, Snowflake, Stethoscope, Timer } from "lucide-react";
import { BREATHER, HANDED_BY, RELIC_IDS, RELIC_SLOTS, RELICS } from "./relics.js";
import { objectParticle, subjectParticle } from "../playerLanguage.js";
import { readRelicCodex } from "./useRelicTable.js";
import { useDialogFocus } from "./useDialogFocus.js";
import { useShortcutHints } from "../state/accessibilitySettings.js";
import relicsCopy from "../copy/relics.js";
import { fill, speakerName } from "../locale.js";
import { formatMoney } from "./tableReadout.js";
import { readDraftSpend } from "./draftSpend.js";
import { isNextOn } from "./nextTableRules.js";
import { getRefinedBoost, RELIC_BOOST_CAP } from "./relicsNext.js";
import { readRelicWork } from "./relicWork.js";

// The draft's words (src/copy/relics.js).
const say = relicsCopy.draft;

/**
 * 12-d (게임성 12차, display only): where a full draft says how many windows
 * each held tool worked this act (relicWork.js). 1 = a line on each card of
 * the swap step, 2 = a strip of the held tools over the offer, 3 = both. 1
 * until the 1·2·3 comparison is chosen; the looks not chosen go then.
 */
export const WORK_LOOK = 1;

const ICONS = {
  timer: Timer,
  snowflake: Snowflake,
  fan: Fan,
  clipboard: ClipboardCheck,
  files: Files,
  hourglass: Hourglass,
  newspaper: Newspaper,
  notebook: NotebookPen,
  repeat: Repeat,
  shield: ShieldCheck,
  stethoscope: Stethoscope,
  crosshair: Crosshair,
};

export function RelicIcon({ id, size = 14 }) {
  const Icon = ICONS[RELICS[id]?.icon] ?? Lock;
  return <Icon size={size} aria-hidden="true" />;
}

/**
 * The draft a closed case deals at the next case's first table: three relics,
 * one kept for the rest of the season, or none -- and none is 「숨 고르기」
 * (C-7, `BREATHER`): the pass button says what it gives, so passing is a
 * choice and not only a way out.
 *
 * It is the only thing in front of the table because it is the decision on
 * that screen: the clock does not start until it is answered, and nothing
 * behind it can be staked or pushed. Keys 1-3 take a relic and Escape passes,
 * the same keys the hand uses, so a keyboard player never reaches for the
 * mouse; Tab stays inside the draft and Enter takes the focused relic. The codex strip underneath is the season's collection -- what is
 * carried, what is unlocked, and the next feat that opens a locked one.
 *
 * With `RELIC_SLOTS` full, taking a relic is a swap (`swapFor`, held by the
 * stage so the keys see it too): the hand turns into the relics carried, 1-9
 * put one down, Escape goes back to the offer, and the pass stays. The swap is
 * answered in one call (`onPick(id, dropId)`), so nothing half-made is saved.
 *
 * C9: under the hand, the KD은행 계좌 pays -- 다시 뽑기 (R) and 하나 더 (B),
 * each once, taken out of the vault at the press with no question asked and
 * two lines under them: the press pays at once, and one more is for a slot
 * that is open (buying every time dries the vault the ending reads). What
 * each button says is `readDraftSpend(run)`
 * (draftSpend.js), read here when there is an `onSpend` to pay through: a
 * button that cannot pay stays in its place, `aria-disabled`, with its reason
 * beside it and as its description. A draft that bought one more comes back
 * after the first pick with the other two (`spend.second`).
 */
export function RelicDraft({ offer = [], owned = [], swapFor = null, run = null, handedName = null, onSpend = null, onPick, onBack, onSkip }) {
  const spend = onSpend ? readDraftSpend(run) : null;
  // A draft that paid for 하나 더 gets no 숨 고르기 on a pass (engine equipRelic, 2026-11-05 decision): the pass button promises nothing.
  const paid = Boolean(run?.relicDraft?.extra);
  const [codex] = useState(readRelicCodex);
  const { letterKeys, keys } = useShortcutHints();
  const dialogRef = useRef(null);
  const firstOption = useRef(null);
  const trapTab = useDialogFocus(dialogRef, firstOption, { inertBackground: true });
  const unlockedCount = RELIC_IDS.filter((id) => !RELICS[id].unlock || codex.unlocked.includes(id)).length;
  const lockedFeats = RELIC_IDS.filter((id) => RELICS[id].unlock && !codex.unlocked.includes(id)).map((id) => RELICS[id].unlock.text);
  const codexCount = fill(say.codexCount, { count: unlockedCount, total: RELIC_IDS.length });
  const full = owned.length >= RELIC_SLOTS;
  const hand = swapFor ? owned : offer;
  // 12-d: only a full draft, where taking a tool puts one down.
  const work = full ? readRelicWork(run, owned) : null;
  const workLine = (id) => fill(say.work[work.when], { count: work.counts[id] });
  const workOnCards = Boolean(work && swapFor) && WORK_LOOK !== 2;
  const workStrip = Boolean(work && !swapFor && !spend?.second) && WORK_LOOK !== 1;
  // G33: the first card, when the side the case closed on handed it over (`drawRelicOffer`).
  // 10-a (12-01): right after a story between cases, that story's person hands it over (`handedName`, sideCases.SIDE_GIVERS); the card is the engine's as before.
  const side = swapFor ? null : run?.relicDraft?.side;
  const giver = side ? speakerName(handedName ?? HANDED_BY[side]) : null;
  // The hand changed under the keyboard: focus goes to its first card.
  useEffect(() => {
    if (swapFor !== null) firstOption.current?.focus({ preventScroll: true });
  }, [swapFor]);

  return (
    <div ref={dialogRef} className="gx-draft" role="dialog" aria-modal="true" aria-labelledby="gx-draft-title" data-testid="relic-draft" onKeyDown={trapTab}>
      <div className="gx-draft-panel">
        <span className="gx-draft-kicker">{swapFor ? <>{say.full} · <span lang="en">SWAP</span></> : <>{say.closed} · <span lang="en">RELIC DRAFT</span></>}</span>
        <h2 id="gx-draft-title">{swapFor ? say.swapTitle : spend?.second ? say.secondTitle : say.title}</h2>
        {/* Polite, so the swap step is read out when the hand turns over. */}
        <p className="gx-draft-lede" aria-live="polite">
          {swapFor
            ? fill(say.swapLede, { name: RELICS[swapFor].name, particle: objectParticle(RELICS[swapFor].name) })
            : spend?.second
              ? say.secondLede
              : fill(say.lede, { slots: RELIC_SLOTS, when: full ? say.ledeFull : say.ledeRoom })}
        </p>
        {workStrip && (
          <div className="gx-draft-work" data-testid="relic-work-strip">
            <small>{say.workStrip[work.when]}</small>
            <ul>
              {owned.map((id) => (
                <li key={id} className={work.counts[id] ? undefined : "is-idle"} data-relic={id} data-count={work.counts[id]}>
                  <RelicIcon id={id} size={12} />
                  <span aria-hidden="true">{RELICS[id].name}</span>
                  <b aria-hidden="true">{work.counts[id]}</b>
                  <span className="sr-only">{`${RELICS[id].name}, ${workLine(id)}`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ul className="gx-draft-hand">
          {hand.map((id, index) => {
            const relic = RELICS[id];
            return (
              <li key={id} style={{ "--gx-deal": index }}>
                <button
                  type="button"
                  ref={index === 0 ? firstOption : undefined}
                  className={`gx-relic-card relic-${id}${relic.unlock ? " is-rare" : ""}`}
                  data-testid={swapFor ? "relic-drop" : "relic-option"}
                  data-relic={id}
                  aria-keyshortcuts={index < 9 ? keys(index + 1) : undefined}
                  onClick={() => (swapFor ? onPick(swapFor, id) : onPick(id))}
                >
                  {letterKeys && index < 9 && <span className="gx-relic-key" aria-hidden="true">{index + 1}</span>}
                  <span className="gx-relic-emblem">
                    <RelicIcon id={id} size={24} />
                  </span>
                  <span className="gx-relic-copy">
                    <b lang="en">{relic.label}</b>
                    <strong>{relic.name}</strong>
                    <small>{relic.text}</small>
                    {workOnCards && <em className={`gx-relic-work${work.counts[id] ? "" : " is-idle"}`} data-testid="relic-work" data-count={work.counts[id]}>{workLine(id)}</em>}
                    {giver && index === 0 && <em data-testid="relic-handed" style={{ color: "var(--c-gx-relic)", fontStyle: "normal", fontSize: "0.6875rem", fontWeight: 700 }}>{fill(say.handedBy, { name: giver, particle: subjectParticle(giver) })}</em>}
                  </span>
                  {swapFor ? <em className="gx-relic-tier">{say.drop}</em> : relic.unlock && <em className="gx-relic-tier">{say.rare}</em>}

                </button>
              </li>
            );
          })}
        </ul>
        {spend && !swapFor && !spend.second && (
          <div className="gx-draft-spend" data-testid="relic-spend">
            <DraftBuy id="reroll" state={spend.reroll} label={say.reroll} shortcut="R" onPress={() => onSpend("reroll")} />
            <DraftBuy id="extra" state={spend.extra} label={say.extra} shortcut="B" onPress={() => onSpend("extra")} />
            {spend.refine && <DraftRefine state={spend.refine} onPress={(id) => onSpend("refine", id)} />}
            <small className="gx-draft-note">{say.spendNote}</small>
            <small className="gx-draft-note">{isNextOn() ? fill(say.spendHintNext, { cap: RELIC_BOOST_CAP }) : say.spendHint}</small>
          </div>
        )}
        <div className="gx-draft-foot">
          <ol className="gx-codex" aria-label={fill(say.codexLabel, { total: RELIC_IDS.length, count: unlockedCount })}>
            {RELIC_IDS.map((id) => {
              const locked = Boolean(RELICS[id].unlock) && !codex.unlocked.includes(id);
              const state = owned.includes(id) ? "is-owned" : locked ? "is-locked" : "is-open";
              return (
                <li key={id} className={state} title={locked ? fill(say.lockedTitle, { feat: RELICS[id].unlock.text }) : `${RELICS[id].label} · ${RELICS[id].name}`}>
                  {locked ? <Lock size={12} aria-hidden="true" /> : <RelicIcon id={id} size={12} />}
                  {/* The strip is icons; what each one is was only in its tooltip. */}
                  <span className="sr-only">
                    {locked ? fill(say.lockedSpoken, { feat: RELICS[id].unlock.text }) : `${RELICS[id].name}${owned.includes(id) ? say.owned : ""}`}
                  </span>
                </li>
              );
            })}
          </ol>
          {/* Every locked feat, not only the next one. The rest were each in
              their icon's tooltip, which a touch screen never shows. Folded,
              so the draft is no taller until it is asked. */}
          {lockedFeats.length > 1 ? (
            <details className="gx-codex-note" data-testid="relic-unlock-feats">
              <summary>
                {fill(say.nextFeats, { codex: codexCount, feat: lockedFeats[0], more: lockedFeats.length - 1 })}
              </summary>
              {lockedFeats.slice(1).join(" · ")}
            </details>
          ) : (
            <small className="gx-codex-note">
              {codexCount}
              {lockedFeats.length ? fill(say.nextFeat, { feat: lockedFeats[0] }) : say.allOpen}
            </small>
          )}
          {swapFor && (
            <button type="button" className="ghost gx-draft-skip" data-testid="relic-swap-back" aria-keyshortcuts="Escape" onClick={onBack}>
              {say.back}
            </button>
          )}
          <button type="button" className="ghost gx-draft-skip" data-testid="relic-skip" aria-keyshortcuts={swapFor ? undefined : "Escape"} aria-describedby={paid ? undefined : "gx-draft-breather"} onClick={onSkip}>
            {paid ? say.skipPaid : fill(say.skip, BREATHER)}
          </button>
          {/* The whole of it for a screen reader; the eye reads the button's short form (no line more on a phone). */}
          {!paid && <span className="sr-only" id="gx-draft-breather">{BREATHER.text}</span>}
        </div>
      </div>
    </div>
  );
}

/**
 * G25 도구 다듬기: the buy, and once pressed the held tools it can take, each a button that says what it buys.
 * They wrap inside the spend row, so a 360px phone keeps its width.
 */
function DraftRefine({ state, onPress }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DraftBuy id="refine" state={state} label={say.refine} onPress={() => setOpen((was) => !was)} />
      {open && state.open && (
        <span role="group" aria-label={say.refineGroup} data-testid="relic-refine-list" style={{ display: "flex", flexWrap: "wrap", gap: 6, gridColumn: "1 / -1", minWidth: 0 }}>
          {state.targets.map((id) => (
            <button key={id} type="button" className="ghost gx-draft-buy" data-testid="relic-refine-option" data-relic={id}
              aria-label={fill(say.refineOption, { name: RELICS[id].name, boost: getRefinedBoost(id) })} onClick={() => onPress(id)}>
              {RELICS[id].name} ×{getRefinedBoost(id)}
            </button>
          ))}
        </span>
      )}
    </>
  );
}

/**
 * One of the draft's two buys. Off, it keeps its place and its name and says
 * why, beside it and as its description; `aria-disabled` rather than
 * `disabled`, so it can still be reached and read.
 */
function DraftBuy({ id, state, label, shortcut, onPress }) {
  const why = state.open ? null : say.off[state.reason];
  return (
    <span className="gx-draft-buy-slot">
      <button
        type="button"
        className="ghost gx-draft-buy"
        data-testid={`relic-${id}`}
        aria-disabled={state.open ? undefined : "true"}
        aria-describedby={why ? `gx-draft-${id}-why` : undefined}
        aria-keyshortcuts={state.open ? shortcut : undefined}
        onClick={state.open ? onPress : undefined}
      >
        {fill(label, { cost: formatMoney(state.cost) })}
      </button>
      {why && (
        <small id={`gx-draft-${id}-why`} className="gx-draft-why">
          {why}
        </small>
      )}
    </span>
  );
}
