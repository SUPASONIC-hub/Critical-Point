import { fill } from "../locale.js";
import { getSeasonStanding } from "../seasonStanding.js";
import { draftWords, HEARD_RATE, MIRROR_DRAFT, readMirror } from "./g16cdDraft.js";

/**
 * 16-c 첫 시간 거울, display draft (g16cdDraft.js says which is which): on
 * 사건 05's result screen only, the season's own BUST rate against the third
 * door. The bar is a picture of the sentence beside it, so a screen reader
 * hears the sentence (the bar is `role="img"` with the same numbers).
 */
const CASE = "case05";

/** The bar from 0 to a little past the door: the listening hand, near, the door, and you. */
function MirrorBar({ mirror, words, compact = false }) {
  const top = mirror.gate * 1.25;
  const at = (value) => `${Math.min(100, (value / top) * 100)}%`;
  return (
    <div className={`g16-bar${compact ? " compact" : ""} lv-${mirror.level}`} role="img" aria-label={fill(words.bar, { ...mirror, heard: HEARD_RATE })} data-testid="mirror-bar">
      <span className="g16-bar-track">
        <span className="g16-bar-near" style={{ left: at(mirror.near), width: `calc(${at(mirror.gate)} - ${at(mirror.near)})` }} />
        <span className="g16-bar-fill" style={{ width: at(mirror.rate) }} />
        <span className="g16-bar-tick heard" style={{ left: at(HEARD_RATE) }} />
        <span className="g16-bar-tick door" style={{ left: at(mirror.gate) }} />
      </span>
      {!compact && (
        <span className="g16-bar-legend" aria-hidden="true">
          <span style={{ left: at(HEARD_RATE) }}>{words.heard} {HEARD_RATE}%</span>
          <span className="door" style={{ left: at(mirror.gate) }}>{words.door} {mirror.gate}%</span>
        </span>
      )}
    </div>
  );
}

export function FirstHourMirror({ caseId, caseResults }) {
  if (!MIRROR_DRAFT || caseId !== CASE) return null;
  const mirror = readMirror(getSeasonStanding({ caseResults }));
  if (!mirror) return null;
  const words = draftWords().mirror;
  const values = { ...mirror, heard: HEARD_RATE };
  if (MIRROR_DRAFT === 1) {
    return (
      <p className="g16-mirror-line" data-testid="first-hour-mirror">
        <b>{words.title}</b> {fill(words.line, values)}. {fill(words.hint, values)}
      </p>
    );
  }
  if (MIRROR_DRAFT === 2) {
    return (
      <section className={`g16-mirror-panel lv-${mirror.level}`} aria-labelledby="g16-mirror-title" data-testid="first-hour-mirror">
        <h3 id="g16-mirror-title">{words.title}</h3>
        <p className="g16-mirror-big">
          <b>{fill(words.you, values)}</b>
          <span>
            {mirror.busts} / {mirror.tables} BUST
          </span>
        </p>
        <MirrorBar mirror={mirror} words={words} />
        <p>{fill(words.hint, values)}</p>
      </section>
    );
  }
  return (
    <div className="g16-mirror-line combined" data-testid="first-hour-mirror">
      <p>
        <b>{words.title}</b> {fill(words.line, values)}
      </p>
      <MirrorBar mirror={mirror} words={words} compact />
      <small>{fill(words.hint, values)}</small>
    </div>
  );
}
