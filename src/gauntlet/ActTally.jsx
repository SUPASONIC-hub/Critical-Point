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

/**
 * 9-c·9-d design pick (12-01, TEMPORARY: removed once the user picks): `?tallyline=2`
 * (or localStorage `tallyline`, for the screenshot probe) draws the line as a band
 * over the card, `=3` as a folded row; anything else the 1안 row. The pick is the
 * user's; until then 1 is what ships.
 */
function readLineDesign() {
  try {
    const value = new URLSearchParams(globalThis.location?.search ?? "").get("tallyline") ?? globalThis.localStorage?.getItem("tallyline");
    return value === "2" || value === "3" ? value : "1";
  } catch {
    return "1";
  }
}

function StandingMeter({ line }) {
  const fill = Math.max(0, Math.min(1, line.meter)) * 100;
  return (
    <span className="gx-tally-meter" aria-hidden="true">
      <span style={{ width: `${fill}%` }} />
      {line.kind === "collapse" && <i style={{ left: "100%" }} />}
    </span>
  );
}

function StandingRow({ line, design }) {
  const level = line.level ? ` gx-tally-line-${line.level}` : "";
  const testid = line.kind === "collapse" ? "act-tally-collapse" : "act-tally-pace";
  if (design === "3") {
    return (
      <div className={`gx-tally-line gx-tally-line-fold${level}`}>
        <dt>{line.title}</dt>
        <dd data-testid={testid}>
          <details>
            <summary>
              <b>{line.short}</b> <span className="gx-tally-more">{actTallyCopy.more}</span>
            </summary>
            <StandingMeter line={line} />
            <small>{line.sentence}</small>
          </details>
        </dd>
      </div>
    );
  }
  return (
    <div className={`gx-tally-line${level}`}>
      <dt>{line.title}</dt>
      <dd data-testid={testid}>
        <b>{line.short}</b>
        <small>{line.sentence}</small>
      </dd>
    </div>
  );
}

function StandingBand({ line }) {
  const level = line.level ? ` gx-tally-band-${line.level}` : "";
  return (
    <div className={`gx-tally-band gx-tally-band-${line.kind}${level}`} data-testid={line.kind === "collapse" ? "act-tally-collapse" : "act-tally-pace"}>
      <p>
        <span className="gx-tally-band-title">{line.title}</span> <b>{line.short}</b>
      </p>
      <StandingMeter line={line} />
      <small>{line.sentence}</small>
    </div>
  );
}

// `compact` (N23, 사건 07's report): the heading and the three rows, without the
// makers' note and the share buttons -- a smaller card on a page that has its own.
export default function ActTally({ caseId, compact = false }) {
  const [model] = useState(() => buildActTallyModel(caseId, readSeason()));
  const [design] = useState(readLineDesign);
  if (!model) return null;
  const line = compact ? null : model.standingLine;
  const build = (host, origin) => ({ model: toResultCardModel(model, host), text: buildActTallyShareText(model, origin) });
  return (
    <section className={compact ? "gx-tally gx-tally-compact" : "gx-tally"} data-testid="act-tally" aria-labelledby="gx-tally-title" onClick={keep} onKeyDown={keep}>
      <h3 id="gx-tally-title">{model.heading}</h3>
      {line && design === "2" && <StandingBand line={line} />}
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
        {line && design !== "2" && <StandingRow line={line} design={design} />}
      </dl>
      {!compact && <p className="gx-tally-note">{actTallyCopy.note}</p>}
      {!compact && <ResultCardShare build={build} words={actTallyCopy.buttons} />}
    </section>
  );
}
