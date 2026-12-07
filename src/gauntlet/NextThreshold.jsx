import { fill } from "../locale.js";
import tableCopy from "../copy/table.js";
import { flagAnchor, readTail, sayThreshold } from "./nextThreshold.js";
export { statusMore } from "./nextThreshold.js";
import { formatMultiplier } from "./tableReadout.js";
import { useEffect, useState } from "react";
import { noteSelfTrace, readSelfTrace, traceRunOf } from "./selfTrace.js";
import { isAutoCashTable } from "./storyAutoCash.js";
import { getAccessibility } from "../state/accessibilitySettings.js";
import { useTableTraceLine } from "../state/useSceneBustRates.js";
import { describeListenLine } from "./listenLine.js";
// 11-e: the case's steps ride this namespace into the stage (check:runtime-budget's import count).
export * as Steps from "./CaseSteps.jsx";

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
  const anchor = flagAnchor(threshold.heat);
  const head = threshold.multiplier ? formatMultiplier(threshold.multiplier) : String(threshold.heat);
  const tail = readTail(threshold);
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
      <span className="sr-only">{sayThreshold(threshold)}</span>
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

/**
 * The table's past hands, read once when it is dealt, and this run's hand
 * noted when it closes (`closed`: settled here, not by another tab). None on
 * a practice table; a table the story cashes for the player notes nothing.
 */
export function useSelfTrace({ run, seed, scene, win, closed }) {
  const [marks] = useState(() => (run?.practice ? [] : readSelfTrace({ runId: traceRunOf(seed), nodeId: scene.nodeId })));
  useEffect(() => {
    if (!closed || run?.practice || isAutoCashTable({ run, caseId: scene.node.caseId, node: scene.node, playAll: getAccessibility().playAllTables })) return;
    noteSelfTrace({ runId: traceRunOf(seed), nodeId: scene.nodeId, status: win.status, cause: win.cause, gauge: win.status === "bust" ? Math.min(win.gauge, win.wall ?? win.gauge) : win.gauge });
  }, [closed]); // eslint-disable-line react-hooks/exhaustive-deps
  return marks;
}

const pastWhat = (mark) => fill(say().past[mark.kind], { heat: mark.heat });

/**
 * D3 3안 (12-02, the user's pick): the other players' BUST rate on this
 * table (sceneTraces.js getSceneTraceShort), heard from the briefing's ask,
 * as a line of its own at the foot of the reading row under the heat bar.
 * Words only, no mark on the bar. None on a practice table or one the story
 * cashes for the player, none offline, none under the floor (「모으는 중」 is
 * the briefing's); threshold.css drops it on a phone on its side.
 */
export function OthersRead({ run, scene }) {
  const hidden = Boolean(run?.practice) || isAutoCashTable({ run, caseId: scene.node.caseId, node: scene.node, playAll: getAccessibility().playAllTables });
  const others = useTableTraceLine(scene.node.caseId, scene.nodeId, hidden);
  if (!others) return null;
  return (
    <span className="gx-others-read" data-testid="others-trace">
      <span aria-hidden="true">{others.text}</span>
      <span className="sr-only">{others.spoken}</span>
    </span>
  );
}

/**
 * Q-나 (12-04, listenLine.js): 사건 06's first board, once a season, for a hand whose BUST rate stood near the
 * third door at the first hour's mirror -- what a hand that listens does, in the others' line's place and form
 * (threshold.css: a line of its own at the reading row's foot, read out only on a phone on its side). Display only.
 */
// A sentence, not a reading: it wraps inside the row's width (the row's own items are kept on one line each).
const LISTEN_WRAPS = { whiteSpace: "normal", lineHeight: 1.25 };
export function ListenLine({ run, scene, season }) {
  const line = describeListenLine({ caseId: scene.node.caseId, run, caseResults: season?.caseResults });
  if (!line) return null;
  return (
    <span className="gx-others-read" data-testid="listen-line" style={LISTEN_WRAPS}>
      <span aria-hidden="true">{line.text}</span>
      <span className="sr-only">{line.spoken}</span>
    </span>
  );
}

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
      <span className="sr-only">{fill(words.spoken, { list: parts.join(", ") })}</span>
    </div>
  );
}

/** LOCK's bar tick at the stance's charge. */
export function ChargeTick({ charge }) {
  if (!charge) return null;
  return <u className="gx-th-charge" data-testid="threshold-charge" aria-hidden="true" style={{ left: `${charge.at}%` }} />;
}
