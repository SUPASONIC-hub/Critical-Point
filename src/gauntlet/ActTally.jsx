import { useState } from "react";

import { readStoredValue, STORAGE_KEY } from "../appConfig.js";
import { buildActTallyModel, buildActTallyShareText, toResultCardModel } from "../actTally.js";
import ResultCardShare from "../components/ResultCardShare.jsx";
import actTallyCopy from "../copy/actTally.js";

/**
 * N1 막 끝 중간 결산 on the act card (actTally.js says what it reads). A chunk
 * of its own, fetched by ActCard.jsx only on the three act cards that carry
 * it, so neither the first paint nor any other act card downloads it.
 *
 * The season is read from the save the run wrote as its last case closed --
 * the act card opens on the next case's first page, after that write -- so
 * the table hands it nothing. A save that will not read draws no tally.
 */
function readSeason() {
  try {
    return JSON.parse(readStoredValue(STORAGE_KEY, "null"));
  } catch {
    return null;
  }
}

// A press or a key inside the tally is the tally's: the act card around it goes on at any other.
// Tab still reaches the card, which keeps focus inside it.
const keep = (event) => {
  if (event.key !== "Tab") event.stopPropagation();
};

// 9-c·9-d (12-01, the user's 1안): the collapse line or the next act's aim, a row like the three above it.
function StandingRow({ line }) {
  return (
    <div className={line.level ? `gx-tally-line gx-tally-line-${line.level}` : "gx-tally-line"}>
      <dt>{line.title}</dt>
      <dd data-testid={line.kind === "collapse" ? "act-tally-collapse" : "act-tally-pace"}>
        <b>{line.short}</b>
        <small>{line.sentence}</small>
        {line.bust && <small data-testid="act-tally-bust"><span aria-hidden="true">{line.bust}</span><span className="sr-only">{line.bustSpoken}</span></small>}
      </dd>
    </div>
  );
}

// `compact` (N23, 사건 07's report): the heading and the three rows, without the
// makers' note and the share buttons -- a smaller card on a page that has its own.
export default function ActTally({ caseId, compact = false }) {
  const [model] = useState(() => buildActTallyModel(caseId, readSeason()));
  if (!model) return null;
  const line = compact ? null : model.standingLine;
  const build = (host, origin) => ({ model: toResultCardModel(model, host), text: buildActTallyShareText(model, origin) });
  return (
    <section className={compact ? "gx-tally gx-tally-compact" : "gx-tally"} data-testid="act-tally" aria-labelledby="gx-tally-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-tally-title">{model.heading}</h3>
      <dl>
        <div>
          <dt>{actTallyCopy.habit}</dt>
          <dd data-testid="act-tally-habit">
            <b>{model.habitTitle}</b>
            {model.habitLine && <small>{model.habitLine}</small>}
          </dd>
        </div>
        <div>
          <dt>{actTallyCopy.stake}</dt>
          <dd data-testid="act-tally-stake"><b>{model.stakeLine}</b></dd>
        </div>
        <div>
          <dt>{actTallyCopy.ending}</dt>
          <dd data-testid="act-tally-ending" className={model.failure ? "gx-tally-failure" : undefined}>
            <b>
              {model.endingName} <span lang="en">{model.endingLabel}</span>
            </b>
            {model.nearLine && <small>{model.nearLine}</small>}
          </dd>
        </div>
        {line && <StandingRow line={line} />}
      </dl>
      {/* Q-D (12-02, the user's 1): with the collapse line the card is a line longer, so the makers' note gives way and 계속 stays on the first screen. */}
      {!compact && line?.kind !== "collapse" && <p className="gx-tally-note">{actTallyCopy.note}</p>}
      {!compact && <ResultCardShare build={build} words={actTallyCopy.buttons} />}
    </section>
  );
}
