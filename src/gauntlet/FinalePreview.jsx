import seasonEndCopy from "../copy/seasonEnd.js";
import tableCopy from "../copy/table.js";
import { fill } from "../locale.js";
import { easyResourceLabels } from "../playerLanguage.js";
import { getFinaleWeight } from "../seasonStanding.js";

/**
 * 9-b 마지막 답 미리보기, the three looks the design branch compares
 * (src/finalePreview.js reads the endings; this only prints them):
 *
 * - g9b1 (1안, the screen as it is plus a hint): a muted line on each card --
 *   what the answer weighs, and whether it moves the ending the season stands
 *   on. No ending is named.
 * - g9b2 (2안, new): a panel over the hand, the three answers against the
 *   endings they close on by name, each 확정 or 흔들림, and where the season
 *   stands now. The cards stay as they are.
 * - g9b3 (3안, both): the line on each card names the ending, and says when
 *   the table can still change it.
 */
const say = tableCopy.finalePreview;
const answerOf = (id) => String(id ?? "").replace(/^f_after_/, "");
const nameOf = (endingId) => seasonEndCopy.names[endingId] ?? endingId;

function weightLine(answer) {
  const key = answer === "witness" ? "trust" : answer === "control" ? "legitimacy" : null;
  return fill(say.weight[answer] ?? "", { label: key ? easyResourceLabels[key] ?? key : "", weight: getFinaleWeight() });
}

/** The line on one card (1안 and 3안); nothing for 2안 or a card the preview does not know. */
export function FinaleCardLine({ preview, cardId }) {
  const entry = preview?.answers?.[cardId];
  if (!entry || preview.look === "g9b2") return null;
  const answer = answerOf(cardId);
  if (preview.look === "g9b1") {
    const moves = entry.endingId !== preview.now;
    return (
      <span className={`gx-finale-line is-hint${moves ? " is-moves" : ""}`} data-testid="finale-preview-line">
        <span className="sr-only">{say.srLabel}</span>
        <i>{weightLine(answer)}</i> {moves ? say.moves : say.stays}
      </span>
    );
  }
  return (
    <span className={`gx-finale-line is-named${entry.steady ? "" : " is-shaky"}${entry.failure ? " is-failure" : ""}`} data-testid="finale-preview-line">
      <span className="sr-only">{say.srLabel}</span>
      <i>{weightLine(answer)}</i> {fill(entry.steady ? say.toward : say.towardShaky, { ending: nameOf(entry.endingId) })}
    </span>
  );
}

/** The panel over the hand (2안). */
export function FinalePanel({ preview, cards }) {
  if (preview?.look !== "g9b2") return null;
  const rows = (cards ?? []).filter((card) => preview.answers[card.id]);
  if (!rows.length) return null;
  return (
    <section className="gx-finale-panel" data-testid="finale-preview-panel" aria-label={say.head}>
      <header>
        <b>{say.head}</b>
        {preview.now && <small>{fill(say.nowLine, { ending: nameOf(preview.now) })}</small>}
      </header>
      <ol>
        {rows.map((card) => {
          const entry = preview.answers[card.id];
          const answer = answerOf(card.id);
          return (
            <li key={card.id} className={`${entry.steady ? "" : "is-shaky"}${entry.failure ? " is-failure" : ""}${entry.endingId !== preview.now ? " is-moves" : ""}`}>
              <span className="gx-finale-answer">{say.answer[answer] ?? answer}<i>{weightLine(answer)}</i></span>
              <span className="gx-finale-arrow" aria-hidden="true">→</span>
              <b className="gx-finale-ending">{nameOf(entry.endingId)}</b>
              <em className="gx-finale-badge">{entry.steady ? say.sure : say.shaky}</em>
            </li>
          );
        })}
      </ol>
      <p>{say.sub}</p>
    </section>
  );
}
