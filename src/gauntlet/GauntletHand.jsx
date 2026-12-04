import { Link2, Lock, Zap } from "lucide-react";
import { GuardedButton } from "../components/GuardedButton.jsx";
import { getCardBurn, getCardChips, REFRAME_CARD_ID } from "./gauntletEngine.js";
import { getLogicDirection } from "./logicStreak.js";
import { isMarkThirteenOn, quartersSkilledHarm, SKILL_HARM_MULTIPLIER, SKILL_HARM_QUARTER, skillHarmShareFor } from "./nextTableRules.js";
import { describeCardMove, getDirectionParts, getMoveMark, REFRAME_CARD_NAME } from "./tableReadout.js";
import { useShortcutHints } from "../state/accessibilitySettings.js";
import { pastPick } from "./WeekRulePanel.jsx";
import { FinaleCardLine } from "./FinalePreview.jsx";
import tableCopy from "../copy/table.js";
import { fill } from "../locale.js";

// The hand's words (src/copy/table.js).
const say = tableCopy.hand;

/**
 * The hand: every card the scene deals, and 판을 다시 짠다 after them.
 *
 * A card says what it pays and what it burns. One guard decides whether any of
 * them can be pressed -- the table is live, open and not already advancing --
 * and each card adds its own lock on top. The cards and the wild card each
 * spelled that guard out, and the wild card's copy had lost `tableOpen`.
 *
 * A face-down card still has a name: the glyphs that hide its numbers are for
 * the eye, and a screen reader is told the numbers are hidden.
 *
 * Every card says its direction (`CardType`): the logic streak is earned by
 * which way the picked card leans from scene to scene -- 사람 or 자리, C-3 --
 * so a hand that cannot see the direction cannot play for it. The thinking
 * type the report's 관점 전환 reads is in the briefing's list of the cards. The tag sits on the card's top edge, out of the card's
 * flow, because a phone's hand has no room to give it (measured at 360x740
 * and 390x844 on the heaviest boards: in the stats row it wrapped under the
 * burn and put a staked hand 5px under the action bar, and at the head of the
 * label it cost a three-line label its line and a sealed hand 13px). It is in
 * the button, so it is in the card's name.
 * `moveOf` says what picking a card would do to the streak, once the case has
 * the rule; the tag of a card that would not end the streak is lit. On a phone
 * the tag prints the direction's word and " 쪽" is for a screen reader (the
 * `i` element, which play.css clips there).
 * The colour is not the only thing that says it: the tag opens with a sign
 * for the move (`getMoveMark`), at every width, on the line the tag already
 * has, so it costs a card no height. The sign is for the eye; a screen reader
 * is told the move in words at the end of the tag.
 */
export function CardType({ card, moveOf }) {
  const move = moveOf?.(card);
  const mark = getMoveMark(move);
  const [word, after] = getDirectionParts(getLogicDirection(card));
  return (
    <span className={`gx-card-type${move && move !== "break" ? " is-on" : ""}`} data-testid="card-type" data-move={move ?? ""}>
      {mark && <b className="gx-card-move" data-testid="card-move" aria-hidden="true">{mark} </b>}
      <span className="sr-only">{say.type}</span>
      {word}
      {after && <i>{after}</i>}
      {move && <span className="sr-only">{describeCardMove(move)}</span>}
    </span>
  );
}

/**
 * The wild card's name, on the edge of the card opposite its type. The card's
 * own label changes from scene to scene and the help names the card 판을 다시
 * 짠다, so the name is printed on every one of them, here and in the briefing's
 * list. Out of the card's flow for the reason the type is: it takes no line.
 */
export function WildName() {
  return <span className="gx-card-type gx-card-name" data-testid="wild-name">{REFRAME_CARD_NAME}</span>;
}

export function GauntletHand({
  cards,
  reframeChoice,
  schema,
  resourceMeta,
  selectedId,
  sealedId,
  sealBroken,
  blocked,
  isCardOpen,
  getLockReason,
  visibleEffects,
  hiddenEffectCount,
  fractureAxis,
  linkBurn = null,
  moveOf,
  past = null,
  story = false,
  rulesMark = undefined,
  finalePreview = null,
  onSelect,
}) {
  // The digit on a card is its key. With the single-key shortcuts off it is
  // neither announced nor drawn; on a phone it is announced and not drawn.
  const { letterKeys, keys } = useShortcutHints();
  const handSize = cards.length + (reframeChoice ? 1 : 0);
  const overclocked = schema.mutations.includes("overclock");
  const reframeSelected = selectedId === REFRAME_CARD_ID;
  const labelOf = (key) => resourceMeta[key]?.label ?? key;

  return (
    <div className={`choices gx-hand hand-${handSize}`} data-hand={handSize} role="group" aria-label={say.label}>
      {cards.map((card, index) => {
        const open = isCardOpen(card);
        const burn = getCardBurn(card, schema);
        const selected = selectedId === card.id;
        const sealed = card.id === sealedId && !sealBroken;
        return (
          <GuardedButton
            type="button"
            key={card.id}
            className={`choice gx-card${selected ? " selected" : ""}${sealed ? " is-sealed" : ""}${burn?.fractured ? " is-fractured" : ""}${open ? "" : " locked-choice"}`}
            aria-pressed={selected}
            aria-keyshortcuts={keys(index + 1)}
            blocked={blocked || !open}
            onClick={() => onSelect(card.id)}
          >
            {letterKeys && <span className="gx-card-key" aria-hidden="true">{index + 1}</span>}
            <CardType card={card} moveOf={moveOf} />
            {pastPick(past, card.id)}
            {/* B2: cashed, this card makes a link (cascadeRisk.js). A tag on the
                card's top edge, opposite its type, out of the card's flow: as
                " · 연결" in the burn chip it pushed the chip, or the ×1.5 tag
                after it, onto a line of its own on a phone (final/f_start_owner,
                overclocked, the last card 8px under the action bar at 390x844).
                Words, so the button's name reads what it shows. */}
            {!schema.faceDown && linkBurn && Math.abs(burn?.value ?? 0) >= linkBurn && (
              <span className="gx-card-type gx-card-link" data-testid="card-link-mark">
                <Link2 size={10} aria-hidden="true" />{say.link}
              </span>
            )}
            <span className="gx-card-label" data-testid="card-label">{card.label}</span>
            <FinaleCardLine preview={finalePreview} cardId={card.id} />
            {schema.faceDown ? (
              <span className="gx-card-stats">
                <b className="gx-card-chips" aria-hidden="true">▒▒</b>
                <b className="gx-card-burn" aria-hidden="true">▒▒▒▒</b>
                <span className="sr-only">{say.faceDown}</span>
              </span>
            ) : (
              <span className="gx-card-stats">
                <b className="gx-card-chips">+{getCardChips(card, schema)}</b>
                <b className={`gx-card-burn${burn ? "" : " is-free"}`}>
                  {burn ? `${labelOf(burn.key)} ${burn.value > 0 ? "+" : ""}${burn.value}` : say.noBurn}
                  {burn?.fractured && <Zap size={11} aria-hidden="true" />}
                </b>
                {/* A board rule that touches every card is a badge in the stats
                    row, not a line of its own on every card: on an overclocked
                    board those lines made each card 25px taller. The rules panel
                    says what the rule is; the badge says which cards it bills.
                    C-15 (2026-10-25, draft for after W47): the two badges are
                    folded (`gx-card-fold`, play.css) until the card is staked or
                    has the keyboard's focus. What they say is on every card
                    already: the chips are printed doubled, and a billed card's
                    burn is printed billed, with the dashed ember edge and the
                    bolt. Folded is display: none, so the card's name holds what
                    it shows and no more (WCAG 2.5.3). */}
                {burn?.fractured && (
                  <i className="gx-card-rule-tax gx-card-fold" data-testid="fracture-tax">
                    <span className="sr-only">{say.fractureTax}</span>
                    ×{schema.fractureRate}
                  </i>
                )}
                {overclocked && (
                  <i className="gx-card-overclock gx-card-fold" data-testid="overclock-card-boost">
                    <span className="sr-only">{say.overclock}</span>
                    ×2
                  </i>
                )}
              </span>
            )}
            {/* The staked card carries its own detail. It used to be a strip
                fixed over the bottom of the hand, which covered the last row
                of cards the moment one was chosen. */}
            {selected && !schema.faceDown && (
              <span className="gx-card-preview">
                <span className="sr-only">{say.preview}</span>
                {/* First: it is the one chip about the next board rather than
                    this one, and a short phone shows a single line of them. */}
                {fractureAxis && (
                  <i className="gx-card-crack" data-testid="fracture-candidate">
                    {say.crack} · {labelOf(fractureAxis)}
                  </i>
                )}
                {visibleEffects.map((effect) => (
                  <i key={effect.key} className={effect.gain ? "gain" : "cost"}>
                    {effect.label} {effect.value > 0 ? "+" : ""}{effect.value}
                  </i>
                ))}
                {hiddenEffectCount > 0 && <i>{fill(say.more, { count: hiddenEffectCount })}</i>}
                {/* G47 (RULES_MARK 13): a card that brings 사람 피해 says a big cash halves it; 17-d: the ×64 share is the season's (`rulesMark`: 1/4 before 35, 1/8 from it). */}
                {isMarkThirteenOn() && Number(card.effect?.humanCost) > 0 && (
                  <i className="gx-card-half-harm" data-testid="half-harm">{fill(quartersSkilledHarm(undefined, story) ? say.quarterHarm : say.halfHarm, { at: SKILL_HARM_MULTIPLIER, quarter: SKILL_HARM_QUARTER, share: skillHarmShareFor({ rulesMark }) })}</i>
                )}
              </span>
            )}
            {sealed && (
              <span className="gx-card-seal" data-testid="sealed-card-lock">
                <Lock size={12} aria-hidden="true" /> {say.seal} {schema.sealBreak}
              </span>
            )}
            {!open && <span className="gx-card-seal">{fill(say.locked, { reason: getLockReason(card) })}</span>}
          </GuardedButton>
        );
      })}
      {reframeChoice && (
        <GuardedButton
          type="button"
          className={`choice gx-card gx-card-wild${reframeSelected ? " selected" : ""}`}
          aria-pressed={reframeSelected}
          aria-keyshortcuts={keys(cards.length + 1)}
          blocked={blocked}
          onClick={() => onSelect(REFRAME_CARD_ID)}
        >
          {letterKeys && <span className="gx-card-key" aria-hidden="true">{cards.length + 1}</span>}
          <WildName />
          <CardType card={reframeChoice} moveOf={moveOf} />
          <span className="gx-card-label" data-testid="card-label">{reframeChoice.label}</span>
          <span className="gx-card-stats">
            <b className="gx-card-chips">+{getCardChips(reframeChoice, schema)}</b>
            <b className="gx-card-burn">{pastPick(past, reframeChoice.id, 2)}</b>
          </span>
        </GuardedButton>
      )}
    </div>
  );
}
