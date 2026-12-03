import { readStoredValue, SELF_TRACE_KEY, writeStoredValue } from "../appConfig.js";
import { GAUGE_MAX } from "./gauntletEngine.js";

/**
 * 10-c (게임성 10차, 1안, the user's pick of 2026-12-01): 「지난번 당신의 손」.
 * Where this device's previous runs closed the same table -- cashed (확정)
 * at heat N, or BUST at heat N -- drawn as a mark on the heat bar beside
 * 9-f's threshold tick (SelfTraceMarks in NextThreshold.jsx).
 *
 * Display only, and the device's alone: no server, no save, no log, no
 * ranking row. The wall is dealt again every run (the seed carries the run
 * id), so a mark is the player's own hand, never where this run's wall is;
 * the words say so (「지난번」, never 「벽」).
 *
 * Kept as `{ v: 1, runs: [{ id, at: { nodeId: [heat, "c" | "b"] } }] }`,
 * newest run last, RUNS_KEPT runs. A run is the run id the window's seed was
 * dealt under (actCardGate.runOfSeed): NEW GAME+ and 초기화 both start a new
 * one, so both show the run before -- a reset keeps this key, as it keeps
 * the cards the last season picked (pastPicks.js). A window walked away from
 * leaves nothing, and a table the story cashes for the player leaves nothing.
 * The online save does not carry it: it is one device's hands.
 *
 * A table between cases (사이 이야기, sideRun.js) leaves nothing and shows
 * nothing: its seed is `side:${runId}:...`, so every story would read as one
 * run, "side", and hold a slot of RUNS_KEPT for good (review of 2026-12-02,
 * 중간 2). `traceRunOf` gives no run for it, and a stored "side" run is dropped.
 */
export const RUNS_KEPT = 3;
/** How many runs before this one the bar shows, newest first. */
export const RUNS_SHOWN = 2;
const TABLES_KEPT = 400;
const ID = /^[A-Za-z0-9_.:-]{1,80}$/;

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** What a table between cases deals its seeds under (sideRun.js `sideWindowSeed`). */
const SIDE_RUN = "side";

/** The run a window's seed was dealt under (actCardGate.runOfSeed), or null for a table between cases. */
export function traceRunOf(seed) {
  const id = String(seed ?? "").split(":")[0];
  return id && id !== SIDE_RUN ? id : null;
}

function readMark(value) {
  if (!Array.isArray(value)) return null;
  const [heat, kind] = value;
  if (typeof heat !== "number" || !Number.isFinite(heat) || (kind !== "c" && kind !== "b")) return null;
  return [Math.max(0, Math.min(GAUGE_MAX, Math.round(heat))), kind];
}

/** The stored record's runs, the damaged parts left out. */
export function normalizeSelfTrace(value) {
  const runs = isPlainObject(value) && Array.isArray(value.runs) ? value.runs : [];
  return runs
    .filter((run) => isPlainObject(run) && typeof run.id === "string" && ID.test(run.id) && run.id !== SIDE_RUN && isPlainObject(run.at))
    .map((run) => ({
      id: run.id,
      at: Object.fromEntries(
        Object.entries(run.at)
          .filter(([nodeId]) => ID.test(nodeId))
          .map(([nodeId, mark]) => [nodeId, readMark(mark)])
          .filter(([, mark]) => mark)
          .slice(-TABLES_KEPT),
      ),
    }))
    .slice(-RUNS_KEPT);
}

function readRuns() {
  try {
    return normalizeSelfTrace(JSON.parse(readStoredValue(SELF_TRACE_KEY, "null")));
  } catch {
    return [];
  }
}

/**
 * The marks of the runs before `runId` on table `nodeId`, newest first, as
 * `{ heat, kind: "cash" | "bust", ago }` (`ago` 1 is the newest run before
 * that closed this table). A run that never closed it is passed over before
 * the count, so it neither pushes the last hand out nor dims it to 「그전」.
 * None on a first run.
 */
export function readSelfTrace({ runId, nodeId }) {
  if (!runId || !nodeId) return [];
  return readRuns()
    .filter((run) => run.id !== runId && run.at[nodeId])
    .reverse()
    .slice(0, RUNS_SHOWN)
    .map((run, index) => {
      const mark = run.at[nodeId];
      return { heat: mark[0], kind: mark[1] === "b" ? "bust" : "cash", ago: index + 1 };
    });
}

/**
 * Notes how this run closed table `nodeId`: a cash at `gauge`, or a BUST at
 * `gauge` (the wall's heat for a push into it). A window walked away from
 * (`cause` "abandon") or still live notes nothing. Returns whether it wrote.
 */
export function noteSelfTrace({ runId, nodeId, status, cause, gauge }) {
  if (!runId || runId === SIDE_RUN || !ID.test(runId) || !nodeId || !ID.test(nodeId)) return false;
  if ((status !== "cashed" && status !== "bust") || cause === "abandon" || typeof gauge !== "number" || !Number.isFinite(gauge)) return false;
  const runs = readRuns();
  const mark = readMark([gauge, status === "bust" ? "b" : "c"]);
  let run = runs.find((item) => item.id === runId);
  if (!run) {
    run = { id: runId, at: {} };
    runs.push(run);
  }
  const { [nodeId]: _old, ...rest } = run.at;
  run.at = { ...rest, [nodeId]: mark };
  return writeStoredValue(SELF_TRACE_KEY, JSON.stringify({ v: 1, runs: normalizeSelfTrace({ runs }) }));
}
