/**
 * Server checks, phase 3, step B0 (the user's Q-F1 of 2026-12-04): the pot
 * multiplier a window says it was cashed at (`threshold.potMultiplier`,
 * useChoiceCommit) set beside the one its replay comes to. REPORT ONLY.
 *
 * Why. The settlement recheck reads that number as written when it works out
 * a skilled cash's share of the harm (settlementRecheck.js, `halveSkilledHarm`:
 * half at ×32, a quarter at ×64, an eighth since RULES_MARK 35), and the window
 * replay compares the heat but not the multiplier (windowReplay.js
 * `compareReplay`). A row that cashed at heat 50 and wrote ×64 with the harm
 * cut to match passed both.
 *
 * How. The engine has one rule for it (resolveWindow): a cash pays
 * `getMultiplier(gauge)` at the heat the window closed on, anything else pays
 * 0. That function is called here on the replayed window; no second formula.
 * The replay may sit REPLAY_GAUGE_TOLERANCE of heat either side of the window
 * as it was played (the record's clock is rounded), and the multiplier only
 * rises with heat, so the logged number agrees when it lies between the
 * multipliers at the two ends of that span.
 *
 * What it does not do. It adds no mark: MULTIPLIER_FINDING is not among the
 * checker's marks (rankingRecheck.js RECHECK_MARKS, verify-ranking-rows.mjs
 * DB_MARKS / HIDE_MARKS), is never written to a ranking row and hides nothing.
 * It reads the rows on its own and returns its own tally, so recheckRun's
 * result -- the object the marks, the hide switch's count and the hall of fame
 * read -- is not touched. It may be joined to `window-off-replay` only after
 * 14 nights of reports with no honest window named (earliest 2026-12-18), by
 * the owner's word (docs/work-status.md).
 *
 * Not comparable, counted and never a difference:
 *   rules-mark     a run whose rows carry no ranked table mark, or different
 *                  ones (`getRunTableMark`): this engine cannot replay it.
 *   no-record      a window with no replay record (a build before the record,
 *                  a save resumed without a trail).
 *   unreplayable   a record that does not hold together (`replayWindow`).
 *   no-multiplier  an entry that logs no number there.
 * A window the player walked away from is never replayed, and needs none: the
 * engine settles it as a bust, so it is compared with 0.
 */
import { CASE_SEQUENCE } from "./gameCases.js";
import { getMultiplier } from "./gauntlet/gauntletEngine.js";
import { REPLAY_GAUGE_TOLERANCE, replayWindow } from "./gauntlet/windowReplay.js";
import { getRunTableMark, rowRules, WINDOW_RECORD_KEY } from "./rankingRecheck.js";

/** The finding's name in the report. Not a mark: nothing writes it to a row. */
export const MULTIPLIER_FINDING = "multiplier-differs";

/** Why a window was not compared, in the order the report lists them. */
export const NOT_COMPARABLE = Object.freeze(["rules-mark", "no-record", "unreplayable", "no-multiplier"]);

/** How many runs the report names at most. */
export const MULTIPLIER_EXAMPLES = 5;

/** A public run tag as the server deals it (hall_of_fame: `^[A-Z0-9]{1,8}$`); anything else is not printed. */
const RUN_TAG = /^[A-Z0-9]{1,8}$/;

/**
 * The multipliers a replayed window can have been settled at, lowest and
 * highest: the engine's own `getMultiplier` at the two ends of the replay's
 * tolerance for a cash, 0 for anything else (resolveWindow).
 */
export function lockedMultiplierSpan(window, tolerance = REPLAY_GAUGE_TOLERANCE) {
  if (window?.status !== "cashed") return [0, 0];
  return [getMultiplier(window.gauge - tolerance), getMultiplier(window.gauge + tolerance)];
}

const emptyTally = () => ({ compared: 0, agree: 0, differ: 0, notComparable: Object.fromEntries(NOT_COMPARABLE.map((reason) => [reason, 0])), findings: [] });

/**
 * One case row's windows. `comparable` false counts every window as
 * `rules-mark` without replaying it. Returns the tally and, for each window
 * that differs, its place in the log, the logged number and the replay's span.
 */
export function recheckCaseMultipliers(row, { comparable = true, rules = null, recordKey = WINDOW_RECORD_KEY } = {}) {
  const tally = emptyTally();
  const log = Array.isArray(row?.decision_log) ? row.decision_log : [];
  const caseRules = comparable ? (rules ?? rowRules(row)) : null;
  log.forEach((entry, index) => {
    const threshold = entry?.threshold;
    if (!threshold) return;
    const skip = (reason) => {
      tally.notComparable[reason] += 1;
    };
    if (!comparable) return skip("rules-mark");
    const logged = threshold.potMultiplier;
    if (typeof logged !== "number" || !Number.isFinite(logged)) return skip("no-multiplier");
    let span = [0, 0];
    if (threshold.cause !== "abandon") {
      if (!entry[recordKey]) return skip("no-record");
      const { window, problem } = replayWindow(entry[recordKey], caseRules);
      if (problem) return skip("unreplayable");
      span = lockedMultiplierSpan(window);
    }
    tally.compared += 1;
    if (logged >= span[0] && logged <= span[1]) tally.agree += 1;
    else {
      tally.differ += 1;
      tally.findings.push({ caseId: row.case_id, index, logged, low: span[0], high: span[1] });
    }
  });
  return tally;
}

/** One run's rows (its `season-final` row left aside), every case in season order, as one tally. */
export function recheckRunMultipliers(rows = []) {
  const order = (row) => {
    const at = CASE_SEQUENCE.indexOf(row.case_id);
    return at < 0 ? CASE_SEQUENCE.length : at;
  };
  const cases = rows.filter((row) => row && row.case_id !== "season-final").sort((a, b) => order(a) - order(b));
  const comparable = getRunTableMark(cases) !== null;
  const tally = emptyTally();
  for (const row of cases) {
    const found = recheckCaseMultipliers(row, { comparable });
    tally.compared += found.compared;
    tally.agree += found.agree;
    tally.differ += found.differ;
    for (const reason of NOT_COMPARABLE) tally.notComparable[reason] += found.notComparable[reason];
    tally.findings.push(...found.findings);
  }
  return tally;
}

/**
 * The night's lines for the Job Summary, from each run's tally (`runs`:
 * `{ runTag, ...recheckRunMultipliers }`). The counts, then at most `examples`
 * runs that differ, each by its public tag (or its place among the runs read
 * when the row has no tag of that shape) with how many of its windows differ
 * and the first one's case (one of CASE_SEQUENCE, or it is not printed), place
 * and numbers. No run id, no name, no text off a row.
 */
export function formatMultiplierReport(runs, { examples = MULTIPLIER_EXAMPLES } = {}) {
  const sum = (pick) => runs.reduce((total, run) => total + pick(run), 0);
  const skipped = NOT_COMPARABLE.map((reason) => [reason, sum((run) => run.notComparable[reason])]);
  const notComparable = skipped.reduce((total, [, count]) => total + count, 0);
  const why = skipped.filter(([, count]) => count).map(([reason, count]) => `${reason} ${count}`).join(", ");
  const lines = [
    `Locked multiplier (B0, report only -- writes no mark, hides nothing): compared ${sum((run) => run.compared)}, agree ${sum((run) => run.agree)}, differ ${sum((run) => run.differ)}, not comparable ${notComparable}${why ? ` (${why})` : ""}`,
  ];
  const differing = runs.map((run, place) => ({ run, place })).filter(({ run }) => run.findings.length);
  for (const { run, place } of differing.slice(0, Math.max(0, examples))) {
    const [first] = run.findings;
    const name = typeof run.runTag === "string" && RUN_TAG.test(run.runTag) ? `RUN ${run.runTag}` : `run ${place + 1}`;
    const replayed = first.low === first.high ? `x${first.low}` : `x${first.low}~x${first.high}`;
    lines.push(`  ${MULTIPLIER_FINDING} ${name}: ${run.findings.length} windows, first ${CASE_SEQUENCE.includes(first.caseId) ? first.caseId : "case ?"} #${first.index} logged x${first.logged}, replay ${replayed}`);
  }
  if (differing.length > examples) lines.push(`  ... and ${differing.length - Math.max(0, examples)} more runs`);
  return lines;
}
