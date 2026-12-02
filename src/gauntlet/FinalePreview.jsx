import seasonEndCopy from "../copy/seasonEnd.js";
import tableCopy from "../copy/table.js";
import { fill } from "../locale.js";
import { easyResourceLabels } from "../playerLanguage.js";
import { getFinaleWeight } from "../seasonStanding.js";

/**
 * 9-b 마지막 답 미리보기 (게임성 9차, the user's 3안): on the finale's last
 * scene each answer's card carries one line -- what the answer weighs, and the
 * ending the season closes on with it, marked when the table can still change
 * it. src/finalePreview.js reads the endings; this only prints them.
 */
const say = tableCopy.finalePreview;
const answerOf = (id) => String(id ?? "").replace(/^f_after_/, "");
const nameOf = (endingId) => seasonEndCopy.names[endingId] ?? endingId;

function weightLine(answer) {
  const key = answer === "witness" ? "trust" : answer === "control" ? "legitimacy" : null;
  return fill(say.weight[answer] ?? "", { label: key ? easyResourceLabels[key] ?? key : "", weight: getFinaleWeight() });
}

/** The line on one card; nothing for a card the preview does not know. */
export function FinaleCardLine({ preview, cardId }) {
  const entry = preview?.[cardId];
  if (!entry) return null;
  return (
    <span className={`gx-finale-line${entry.steady ? "" : " is-shaky"}${entry.failure ? " is-failure" : ""}`} data-testid="finale-preview-line">
      <span className="sr-only">{say.srLabel}</span>
      <i>{weightLine(answerOf(cardId))}</i> {fill(entry.steady ? say.toward : say.towardShaky, { ending: nameOf(entry.endingId) })}
    </span>
  );
}
