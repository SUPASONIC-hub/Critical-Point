import { fill } from "../locale.js";
import tableCopy from "../copy/table.js";
import { flagAnchor } from "./nextThreshold.js";
import { formatMultiplier } from "./tableReadout.js";

/**
 * 9-f 「다음 문턱」 (3안, picked 2026-11-30; nextThreshold.js reads the numbers):
 * one tick on the heat bar at the nearest threshold this table's rules read,
 * a flag under it with its multiplier, its short name and the heat still to
 * climb -- 「밀면 넘을 수 있음」 once the next push's top reaches it, red
 * 「밀면 넘음」 once its least step does --, a tick
 * at the stance's charge on LOCK's bar and 「/110」 after the pulse when the
 * chain reads the heartbeat. Display only. Styles in play.css (.gx-th-*).
 */
const say = () => tableCopy.threshold;

const reachClass = (threshold) => (threshold.sure ? " is-reach" : threshold.inReach ? " is-maybe" : "");

/** The heat bar's tick, inside the track. */
export function ThresholdTick({ threshold }) {
  if (!threshold) return null;
  return <span className={`gx-th-tick${reachClass(threshold)}`} data-testid="threshold-tick" aria-hidden="true" style={{ left: `${threshold.heat}%` }} />;
}

/** The flag under the tick: a row of its own under the track. */
export function ThresholdFlag({ threshold }) {
  if (!threshold) return null;
  const words = say();
  const anchor = flagAnchor(threshold.heat);
  const head = threshold.multiplier ? formatMultiplier(threshold.multiplier) : String(threshold.heat);
  const tail = threshold.sure ? words.reach : threshold.inReach ? words.reachMaybe : fill(words.gap, { gap: threshold.gap });
  return (
    <div className="gx-th-row">
      <span
        className={`gx-th-flag${reachClass(threshold)}`}
        data-testid="threshold-flag"
        data-side={anchor.side}
        data-reach={threshold.sure ? "sure" : threshold.inReach ? "maybe" : undefined}
        aria-hidden="true"
        style={{ left: `${threshold.heat}%`, transform: `translateX(-${anchor.shift}%)` }}
      >
        <b>{head}</b> {threshold.short} · {tail}
      </span>
      <span className="sr-only">{fill(words.spoken, { heat: threshold.heat, what: threshold.long, gap: threshold.gap })}</span>
    </div>
  );
}

/** LOCK's bar tick at the stance's charge. */
export function ChargeTick({ charge }) {
  if (!charge) return null;
  return <u className="gx-th-charge" data-testid="threshold-charge" aria-hidden="true" style={{ left: `${charge.at}%` }} />;
}

/** 「/110」 after the pulse. */
export function BeatSuffix({ beat }) {
  if (!beat) return null;
  return <small className={`gx-th-beat${beat.gap === 0 ? " is-hot" : ""}`} data-testid="threshold-beat">/{beat.at}</small>;
}
