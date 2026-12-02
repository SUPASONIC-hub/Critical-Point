import { fill } from "../locale.js";
import tableCopy from "../copy/table.js";
import { flagAnchor } from "./nextThreshold.js";
import { formatMultiplier } from "./tableReadout.js";
import { useEffect, useState } from "react";
import { noteSelfTrace, readSelfTrace } from "./selfTrace.js";
import { runOfSeed } from "./actCardGate.js";
import { isAutoCashTable } from "./storyAutoCash.js";
import { getAccessibility } from "../state/accessibilitySettings.js";
import { useTableTraceLine } from "../state/useSceneBustRates.js";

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

/**
 * The table's past hands, read once when it is dealt, and this run's hand
 * noted when it closes (`closed`: settled here, not by another tab). None on
 * a practice table; a table the story cashes for the player notes nothing.
 */
export function useSelfTrace({ run, seed, scene, win, closed }) {
  const [marks] = useState(() => (run?.practice ? [] : readSelfTrace({ runId: runOfSeed(seed), nodeId: scene.nodeId })));
  useEffect(() => {
    if (!closed || run?.practice || isAutoCashTable({ run, caseId: scene.node.caseId, node: scene.node, playAll: getAccessibility().playAllTables })) return;
    noteSelfTrace({ runId: runOfSeed(seed), nodeId: scene.nodeId, status: win.status, cause: win.cause, gauge: win.status === "bust" ? Math.min(win.gauge, win.wall ?? win.gauge) : win.gauge });
  }, [closed]); // eslint-disable-line react-hooks/exhaustive-deps
  return marks;
}

const pastWhat = (mark) => fill(say().past[mark.kind], { heat: mark.heat });

/**
 * D3 1안 (12-02): where the other players' BUST rate sits on the table, while
 * the user picks one of three (`?d3=1|2|3`, 1 until then): 1 written on in
 * 10-c's row above the bar, 2 a small row of its own above it, 3 an item of
 * the reading row under it. Words only, no mark on the bar.
 */
export function othersTracePlace(scope = globalThis) {
  try {
    const place = new URLSearchParams(scope.location?.search ?? "").get("d3");
    return place === "2" || place === "3" ? place : "1";
  } catch {
    return "1";
  }
}

/**
 * The table's line of the other players' BUST rate (sceneTraces.js
 * getSceneTraceShort), heard from the briefing's ask: none on a practice
 * table or one the story cashes for the player, none offline, none under the
 * floor (「모으는 중」 is the briefing's).
 */
function useOthersTrace({ run, scene }) {
  const hidden = Boolean(run?.practice) || isAutoCashTable({ run, caseId: scene.node.caseId, node: scene.node, playAll: getAccessibility().playAllTables });
  return useTableTraceLine(scene.node.caseId, scene.nodeId, hidden);
}

/**
 * The row above the bar: 「지난번 71 확정 · 그전 64 BUST」, hung from the newest
 * mark; with the other players' rate written on after it in place 1, or on
 * its own small row in place 2.
 */
export function SelfTraceRow({ marks, run, scene, place = othersTracePlace() }) {
  const others = useOthersTrace({ run, scene });
  const own = place !== "3" && others ? (
    <div className="gx-others-row" data-place={place}>
      <span className="gx-others-flag" data-testid="others-trace" aria-hidden="true">{others.text}</span>
      <span className="sr-only">{others.spoken}</span>
    </div>
  ) : null;
  if (!marks?.length) return own;
  const words = say().past;
  const [newest] = marks;
  const anchor = flagAnchor(newest.heat);
  const parts = marks.map((mark) => fill(mark.ago === 1 ? words.last : words.before, { what: pastWhat(mark) }));
  const joined = place === "1" && others;
  return (
    <>
      <div className={`gx-self-row${joined ? " has-others" : ""}`}>
        <span className={`gx-self-flag is-${newest.kind}`} data-testid="self-trace-flag" data-side={anchor.side} aria-hidden="true"
          style={joined ? undefined : { left: `${newest.heat}%`, transform: `translateX(-${anchor.shift}%)` }}>
          {parts.join(" · ")}{joined && <> · <span className="gx-self-others" data-testid="others-trace">{others.text}</span></>}
        </span>
        <span className="sr-only">{fill(words.spoken, { list: marks.map(pastWhat).join(", ") })}{joined && ` ${others.spoken}`}</span>
      </div>
      {!joined && own}
    </>
  );
}

/** Place 3: the other players' rate as the last item of the reading row under the bar. */
export function OthersRead({ run, scene, place = othersTracePlace() }) {
  const others = useOthersTrace({ run, scene });
  if (place !== "3" || !others) return null;
  return (
    <span className="gx-others-read" data-testid="others-trace">
      <span aria-hidden="true">{others.text}</span>
      <span className="sr-only">{others.spoken}</span>
    </span>
  );
}

/** LOCK's bar tick at the stance's charge. */
export function ChargeTick({ charge }) {
  if (!charge) return null;
  return <u className="gx-th-charge" data-testid="threshold-charge" aria-hidden="true" style={{ left: `${charge.at}%` }} />;
}
