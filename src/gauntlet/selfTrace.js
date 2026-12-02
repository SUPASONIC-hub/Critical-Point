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
 */
export const RUNS_KEPT = 3;
/** How many runs before this one the bar shows, newest first. */
export const RUNS_SHOWN = 2;
const TABLES_KEPT = 400;
const ID = /^[A-Za-z0-9_.:-]{1,80}$/;

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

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
    .filter((run) => isPlainObject(run) && typeof run.id === "string" && ID.test(run.id) && isPlainObject(run.at))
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
 * `{ heat, kind: "cash" | "bust", ago }` (`ago` 1 is the run just before).
 * None on a first run.
 */
export function readSelfTrace({ runId, nodeId }) {
  if (!runId || !nodeId) return [];
  return readRuns()
    .filter((run) => run.id !== runId)
    .reverse()
    .slice(0, RUNS_SHOWN)
    .map((run, index) => {
      const mark = run.at[nodeId];
      return mark ? { heat: mark[0], kind: mark[1] === "b" ? "bust" : "cash", ago: index + 1 } : null;
    })
    .filter(Boolean);
}

/**
 * Notes how this run closed table `nodeId`: a cash at `gauge`, or a BUST at
 * `gauge` (the wall's heat for a push into it). A window walked away from
 * (`cause` "abandon") or still live notes nothing. Returns whether it wrote.
 */
export function noteSelfTrace({ runId, nodeId, status, cause, gauge }) {
  if (!runId || !ID.test(runId) || !nodeId || !ID.test(nodeId)) return false;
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
