import { useEffect, useId, useRef, useState } from "react";
import unlocksCopy from "../copy/unlocks.js";
import { fill } from "../locale.js";
import { getUnlockKicker } from "./tableUnlocks.js";
import { RELIC_SLOTS } from "./relics.js";

/**
 * 9-e (3안, RULES_MARK 17): the choices a case turns on (the stances, the relics),
 * one card a rule, read one at a time. A card names its rule, says the lines
 * the ladder gives it and, for the two rules that are a choice (the stances,
 * the relics), has a practice hand: buttons that show what the choice does and
 * deal nothing, so no window, save or ranking ever sees them. The last card's
 * button folds the cards to one line that opens them again.
 *
 * Inline on the briefing page where the unlock panel stands, not over it: the
 * speaker's portrait and the page stay in view (the readability rule of
 * 2026-11-17).
 */
const say = unlocksCopy.cards;
const STANCE_BARS = {
  strike: { chips: 3, cool: 0, resources: 1 },
  steady: { chips: 1, cool: 3, resources: 0 },
  expose: { chips: 1, cool: 0, resources: 3 },
};

function Bar({ label, level }) {
  return (
    <div className="gx-unlock-bar">
      <span>{label}</span>
      <span className="gx-unlock-meter" aria-hidden="true">
        {[0, 1, 2].map((step) => (
          <i key={step} className={step < level ? "is-on" : ""} />
        ))}
      </span>
      <span className="sr-only">{fill(say.stance.level, { level })}</span>
    </div>
  );
}

function StancePractice() {
  const [mode, setMode] = useState("strike");
  const bars = STANCE_BARS[mode];
  const ask = useId();
  return (
    <div className="gx-unlock-practice" data-testid="unlock-practice-stance">
      <p className="gx-unlock-practice-tag">{say.practice}</p>
      <p id={ask}>{say.stance.ask}</p>
      <div className="gx-unlock-choices" role="group" aria-labelledby={ask}>
        {Object.keys(STANCE_BARS).map((key) => (
          <button key={key} type="button" className={key === mode ? "is-picked" : ""} aria-pressed={key === mode} onClick={() => setMode(key)}>
            <b lang="en">{key.toUpperCase()}</b>
            <small>{say.stance.modes[key]}</small>
          </button>
        ))}
      </div>
      <div className="gx-unlock-bars">
        {Object.entries(say.stance.bars).map(([key, label]) => (
          <Bar key={key} label={label} level={bars[key]} />
        ))}
      </div>
    </div>
  );
}

function RelicPractice() {
  const [held, setHeld] = useState(null);
  const ask = useId();
  return (
    <div className="gx-unlock-practice" data-testid="unlock-practice-relics">
      <p className="gx-unlock-practice-tag">{say.practice}</p>
      <p id={ask}>{say.relics.ask}</p>
      <div className="gx-unlock-choices" role="group" aria-labelledby={ask}>
        {say.relics.offer.map((name, index) => (
          <button key={name} type="button" className={held === index ? "is-picked" : ""} aria-pressed={held === index} onClick={() => setHeld(index)}>
            <b>{name}</b>
          </button>
        ))}
      </div>
      {/* The slots are drawn; the line beside them says them. */}
      <div className="gx-unlock-slots">
        {Array.from({ length: RELIC_SLOTS }, (_, slot) => (
          <i key={slot} aria-hidden="true" className={slot === 0 && held !== null ? "is-on" : ""}>{slot === 0 && held !== null ? say.relics.offer[held].slice(-1) : ""}</i>
        ))}
        <small>{fill(say.relics.slots, { held: held === null ? 0 : 1, slots: RELIC_SLOTS })}</small>
      </div>
    </div>
  );
}

const PRACTICE = { stance: StancePractice, relics: RelicPractice };

export function UnlockCards({ caseId, cards }) {
  const [at, setAt] = useState(0);
  const [folded, setFolded] = useState(false);
  // Focus follows the press (`moved`, never on first draw): the new card's title, or 「다시 보기」 once folded.
  const [moved, setMoved] = useState(0);
  const titleRef = useRef(null);
  const againRef = useRef(null);
  useEffect(() => {
    if (moved) (folded ? againRef : titleRef).current?.focus();
  }, [moved]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (next) => { next(); setMoved((count) => count + 1); };
  const names = cards.map((card) => say.titles[card.rule] ?? card.rule);
  if (folded) {
    return (
      <div className="gx-panel gx-unlock-cards is-folded" data-testid="unlock-cards" style={{ gridArea: "auto" }}>
        <p>{fill(say.seen, { names: names.join(" · ") })}</p>
        <button type="button" className="gx-unlock-again" data-testid="unlock-card-again" ref={againRef} onClick={() => go(() => { setAt(0); setFolded(false); })}>{say.again}</button>
      </div>
    );
  }
  const card = cards[at];
  const Practice = PRACTICE[card.rule];
  const last = at === cards.length - 1;
  return (
    <section className="gx-panel gx-unlock-cards" data-testid="unlock-cards" style={{ gridArea: "auto" }} aria-label={getUnlockKicker(caseId)}>
      <header>
        <p className="gx-breach-kicker">{getUnlockKicker(caseId)}</p>
        {cards.length > 1 && <span className="gx-unlock-counter">{fill(say.counter, { at: at + 1, count: cards.length })}</span>}
      </header>
      <h3 className="gx-unlock-title" ref={titleRef} tabIndex={-1} lang={/^[A-Z]/.test(names[at]) ? "en" : undefined}>{names[at]}</h3>
      {card.lines.map((line) => <p key={line} className="gx-unlock-line">{line}</p>)}
      {Practice && <Practice />}
      <div className="gx-unlock-nav">
        {cards.length > 1 && (
          <span className="gx-unlock-dots" aria-hidden="true">
            {cards.map((other, index) => <i key={other.rule} className={index === at ? "is-on" : ""} />)}
          </span>
        )}
        <button type="button" className="gx-unlock-next" data-testid="unlock-card-next" onClick={() => go(() => (last ? setFolded(true) : setAt(at + 1)))}>
          {last ? say.done : say.next}
        </button>
      </div>
    </section>
  );
}
