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
 * at the stance's charge on LOCK's bar. 「/110」 after the pulse, when the chain
 * reads the heartbeat, is threshold.css's, drawn off the pulse's `data-beat`
 * (no element in the reading row). Display only. Styles in threshold.css.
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

/**
 * 10-c 「지난번 당신의 손」 (selfTrace.js): a short mark rising from the heat
 * bar's lower edge where each run before closed this table -- solid for a
 * cash, an open box for a BUST, the older run fainter -- so it reads apart
 * from 9-f's dashed line across the whole bar and the 30/60 notches hanging
 * from its top. Its words sit in a row above the bar, where 9-f's flag is not.
 */
export function SelfTraceTicks({ marks }) {
  if (!marks?.length) return null;
  return marks.map((mark) => (
    <span key={mark.ago} className={`gx-self-tick is-${mark.kind}${mark.ago > 1 ? " is-older" : ""}`} data-testid="self-trace-tick" data-kind={mark.kind} aria-hidden="true" style={{ left: `${mark.heat}%` }} />
  ));
}

const pastWhat = (mark) => fill(say().past[mark.kind], { heat: mark.heat });

/** The row above the bar: 「지난번 71 확정 · 그전 64 BUST」, hung from the newest mark. */
export function SelfTraceRow({ marks }) {
  if (!marks?.length) return null;
  const words = say().past;
  const [newest] = marks;
  const anchor = flagAnchor(newest.heat);
  const parts = marks.map((mark) => fill(mark.ago === 1 ? words.last : words.before, { what: pastWhat(mark) }));
  return (
    <div className="gx-self-row">
      <span className={`gx-self-flag is-${newest.kind}`} data-testid="self-trace-flag" data-side={anchor.side} aria-hidden="true"
        style={{ left: `${newest.heat}%`, transform: `translateX(-${anchor.shift}%)` }}>
        {parts.join(" · ")}
      </span>
      <span className="sr-only">{fill(words.spoken, { list: marks.map(pastWhat).join(", ") })}</span>
    </div>
  );
}

/** LOCK's bar tick at the stance's charge. */
export function ChargeTick({ charge }) {
  if (!charge) return null;
  return <u className="gx-th-charge" data-testid="threshold-charge" aria-hidden="true" style={{ left: `${charge.at}%` }} />;
}
